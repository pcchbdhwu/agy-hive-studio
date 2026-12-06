/**
 * Zero-dependency read-only reader for Antigravity local /swarm artifacts.
 * Implements Snapshot v2 (HIVE_V2_CONTRACT §3–§4, additive over v1).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const UUID_RE = /^[0-9a-f-]{36}$/;
const TAG_RE = /\[([a-zA-Z0-9_-]+)\]/;
const MENTION_RE = /@([a-zA-Z0-9_-]+)/g;
const VERDICT_RE = /VERDICT:\s*(PASS|REWORK|BLOCK)\b/i;
const ASTRA_MODEL_RE = /\b(gpt-6(?:\.2)?-astra)\b/;
const ABS_PATH_RE = /(?:[A-Za-z]:[\\/]|\/(?:tmp|var|Users|home|opt|private|mnt|root|app|workspace|srv)\/)[^\s`"'<>|*?]+?\.[A-Za-z0-9]{1,10}\b/g;
const COMPLETION_TAG_RE = /\[(done|contract|verdict|review|report|accepted|amend[^\]]*)\]/i;
const VERDICT_PASS_RE = /VERDICT:\s*PASS\b/i;
const MONITOR_RE = /^monitor(-\d+)?$/i;
const CJK_RE = /[\u4e00-\u9fff]/g;
const CJK_UNIT_RE = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/;

const MAX_BOARD_POSTS = 60;
const MAX_POST_TEXT = 280;
const MAX_FULL_POST_TEXT = 1000;
const MAX_SNAPSHOT_BYTES = 256 * 1024;
const MAX_FILES_PER_MEMBER = 5;
const MAX_FILES_PER_POST = 3;

const transcriptTokenCache = new Map();

const ROLE_RULES = [
  { re: /^q-.*artisan|q[-_]ui|clay|bento/i, title: "软萌精雕" },
  { re: /^q-.*critic|q[-_]opus/i, title: "视觉监制" },
  { re: /chibi[-_]shipper|shipper/i, title: "集成交付" },
  { re: /live[-_]verifier|sloplint/i, title: "像素终审" },
  { re: /minimal[-_]macos|macos/i, title: "原生画布" },
  { re: /minimal[-_]grok|grok/i, title: "极简界面" },
  { re: /opus[-_]director|director/i, title: "艺术总监" },
  { re: /avatar[-_]scout/i, title: "形象寻材" },
  { re: /taste[-_]scout/i, title: "品味寻访" },
  { re: /critic|taste|\bart\b|art[-_]|aesthetic/i, title: "审美总监" },
  { re: /astra|relay|verdict|gate/i, title: "外部终审" },
  { re: /audit|verif|review/i, title: "系统审计" },
  { re: /token|usage|quota/i, title: "用量探查" },
  { re: /archive|weekly/i, title: "周账归档" },
  { re: /ledger|orb/i, title: "桌面账本" },
  { re: /artisan|\bui\b|visual|front/i, title: "界面工匠" },
  { re: /build|impl|hive|craft/i, title: "蜂巢建造" },
  { re: /archi(?!ve)|planner|design|opus/i, title: "架构总师" },
  { re: /skill|plugin|pack/i, title: "技能封装" },
  { re: /explor|research|deep|scout/i, title: "深潜探索" },
  { re: /hydrogen|probe|fast|flash/i, title: "极速探针" },
  { re: /^monitor-\d+$/i, title: "轮值哨兵" },
  { re: /monitor|watch|sentinel/i, title: "巡检哨兵" },
];

const FALLBACK_TITLES = [
  "协作工蜂",
  "巧手匠蜂",
  "联调专员",
  "校核专员",
  "研发工蜂",
  "辅助蜂员",
  "版式专员",
  "前端专员",
  "验证专员",
  "管线专员",
  "采集专员",
  "编排专员",
  "交互专员",
  "图表专员",
  "文档专员",
  "性能专员",
  "动效专员",
  "质检专员",
  "数据专员",
  "构图专员",
  "色彩专员",
  "排版专员",
  "重构专员",
  "巡航专员",
];

const CJK_DIGITS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

function fallbackIndexedTitle(idx) {
  const n = Math.max(1, Math.min(99, idx));
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return `${CJK_DIGITS[tens]}${CJK_DIGITS[ones]}专员`;
}

export function mapFamily(modelId) {
  if (typeof modelId !== "string" || !modelId.trim()) return "其他";
  const m = modelId.trim().toLowerCase();
  if (m.startsWith("gemini-4-carbon")) return "Carbon";
  if (m.startsWith("claude-opus")) return "Opus 5.5";
  if (m.startsWith("gemini-4-neon-high") || m.startsWith("gemini-4-neon-xhigh")) return "Neon High";
  if (m.startsWith("gemini-4-neon")) return "Neon";
  if (m.startsWith("gemini-4-hydrogen")) return "Hydrogen";
  return "其他";
}

export function deriveState(member) {
  if (!member || typeof member !== "object") return "UNKNOWN";
  if (member.killed === true) return "killed";
  if (member.wake_mode === "working") return "working";
  const lastRead = member.last_read_seq;
  const waitSince = member.wait_since;
  if (typeof lastRead === "number" && typeof waitSince === "number") {
    if (lastRead > waitSince) return "working";
    if (lastRead === waitSince) return "waiting";
  }
  return "UNKNOWN";
}

function collectTitleCandidates(member) {
  if (!member || typeof member !== "object") return ["协作工蜂"];
  if (member.role === "coordinator") return ["蜂王主脑"];
  const name = typeof member.name === "string" ? member.name : "";
  const model = typeof member.model === "string" ? member.model : "";
  const task = typeof member.task === "string" ? member.task : "";

  const candidates = [];
  const push = (t) => {
    if (t && t.length === 4 && !candidates.includes(t)) candidates.push(t);
  };

  for (const rule of ROLE_RULES) {
    if (rule.re.test(name)) push(rule.title);
  }
  const combined = `${model} ${task}`;
  for (const rule of ROLE_RULES) {
    if (rule.re.test(combined)) push(rule.title);
  }
  const cjkChars = task.match(CJK_RE);
  if (cjkChars && cjkChars.length >= 4) {
    push(cjkChars.slice(0, 4).join(""));
  }
  for (const fb of FALLBACK_TITLES) push(fb);
  return candidates;
}

export function deriveTitleZh(member, usedTitles = null) {
  const candidates = collectTitleCandidates(member);
  if (!usedTitles) return candidates[0] || "协作工蜂";
  for (const c of candidates) {
    if (!usedTitles.has(c)) {
      usedTitles.add(c);
      return c;
    }
  }
  for (let i = 1; i <= 99; i++) {
    const indexed = fallbackIndexedTitle(i);
    if (!usedTitles.has(indexed)) {
      usedTitles.add(indexed);
      return indexed;
    }
  }
  return candidates[0] || "协作工蜂";
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isAssignmentPostFor(post, memberName) {
  if (!post || typeof post.text !== "string" || post.agent === memberName) return false;
  const esc = escapeRegExp(memberName);
  if (post.kind === "brief") {
    return new RegExp(`^@${esc}(?![a-zA-Z0-9_-])`).test(post.text.trim());
  }
  return new RegExp(
    `(?:^|\\r?\\n)\\s*@${esc}(?![a-zA-Z0-9_-])\\s+\\[(?:claim|prune|rework|review-request|task|fix|redo)\\]`,
    "i",
  ).test(post.text);
}

function safeStat(filePath) {
  try {
    return fs.statSync(filePath);
  } catch (err) {
    if (err && (err.code === "ENOENT" || err.code === "ENOTDIR")) return null;
    throw err;
  }
}

function readJsonFile(filePath, warnings, warnCode) {
  const st = safeStat(filePath);
  if (!st || !st.isFile()) {
    if (warnCode) warnings.push(warnCode);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    warnings.push(`${warnCode || "JSON_ERROR"}:${err.name}`);
    return null;
  }
}

function readBoardJsonl(filePath, warnings) {
  const st = safeStat(filePath);
  if (!st || !st.isFile()) {
    warnings.push("MISSING_BOARD_JSONL");
    return [];
  }
  const raw = fs.readFileSync(filePath, "utf8");
  const posts = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj === "object" && typeof obj.seq === "number") {
        posts.push(obj);
      }
    } catch {
      warnings.push("BOARD_MALFORMED_LINE");
    }
  }
  return posts;
}

function extractMentions(text) {
  if (typeof text !== "string") return [];
  const seen = new Set();
  for (const m of text.matchAll(MENTION_RE)) {
    seen.add(m[1]);
  }
  return [...seen];
}

function extractTag(text) {
  if (typeof text !== "string") return null;
  const m = text.match(TAG_RE);
  return m ? m[1] : null;
}

function formatFileSizeLabel(bytes) {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 512) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${Math.max(1, Math.round(bytes))} B`;
}

const BLOCKED_FILE_EXT_RE = /\.(?:exe|dll|sys|bat|cmd|lock|pid|tmp|log)$/i;
const BLOCKED_FILE_NAME_RE = /^(?:stdout\.jsonl|stderr\.jsonl|transcript\.jsonl|transcript_full\.jsonl|board\.jsonl|members\.json|roster\.json|relay_dispatch\.py|executor\.py)$/i;
const BLOCKED_PATH_SEG_RE = /(?:\\appdata\\local\\programs\\|\\appdata\\roaming\\|\\\.ma-native-executor\\|\\\.codex-work\\|\\node_modules\\|\\tools\\native-executor\\|\\\.system_generated\\(?:logs|swarm|tasks|steps)\\)/i;

function isNonDeliverableSystemPath(candidate) {
  if (!candidate || typeof candidate !== "string") return true;
  const norm = candidate.replace(/\//g, "\\");
  if (BLOCKED_FILE_EXT_RE.test(norm)) return true;
  if (BLOCKED_PATH_SEG_RE.test(norm)) return true;
  const base = path.win32.basename(norm);
  if (BLOCKED_FILE_NAME_RE.test(base)) return true;
  return false;
}

function extractVerifiedFiles(text, maxCount = MAX_FILES_PER_MEMBER) {
  if (typeof text !== "string") return [];
  const found = [];
  const seen = new Set();
  for (const m of text.matchAll(ABS_PATH_RE)) {
    const candidate = m[0].replace(/[.,;:)\]]+$/, "");
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    if (isNonDeliverableSystemPath(candidate)) continue;
    const st = safeStat(candidate);
    if (st && st.isFile()) {
      found.push(candidate);
      if (found.length >= maxCount) break;
    }
  }
  return found;
}

function extractVerifiedFileObjects(text, maxCount = MAX_FILES_PER_POST) {
  const paths = extractVerifiedFiles(text, maxCount);
  return paths.map((fp) => {
    const st = safeStat(fp);
    return {
      path: fp,
      name: path.basename(fp),
      sizeLabel: st ? formatFileSizeLabel(st.size) : "",
    };
  });
}

function parseTimeShort(rawTime) {
  if (typeof rawTime !== "string" || !rawTime.trim()) return "";
  const s = rawTime.trim();
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) {
      const hh = String(d.getHours()).padStart(2, "0");
      const mm = String(d.getMinutes()).padStart(2, "0");
      return `${hh}:${mm}`;
    }
  }
  const m = s.match(/(\d{2}:\d{2})(?::\d{2})?/);
  return m ? m[1] : "";
}

function extractPostVerdict(post) {
  if (!post || typeof post.text !== "string") return null;
  if (post.kind === "brief") return null;
  const trimmed = post.text.trim();
  if (/^@[a-zA-Z0-9_-]+\s+You are\b/i.test(trimmed)) return null;
  const unquoted = trimmed.replace(/`[^`]*`/g, " ");
  const vMatch = unquoted.match(VERDICT_RE);
  if (vMatch) return vMatch[1].toUpperCase();
  if (/\[rework\]/i.test(unquoted)) return "REWORK";
  if (/\[block(?:ed)?\]/i.test(unquoted)) return "BLOCK";
  if (/\[(verdict|accepted)\]/i.test(unquoted) && /\bPASS\b|通过/i.test(unquoted)) return "PASS";
  if (
    /(?:verif|audit|critic|sloplint|astra|gate)/i.test(post.agent || "")
    && /\[(done|review|verdict|accepted)\]/i.test(unquoted)
    && /\bPASS\b|通过|allPass:\s*true/i.test(unquoted)
  ) {
    return "PASS";
  }
  return null;
}

function stripEllipsisChars(str) {
  if (typeof str !== "string") return "";
  return str
    .replace(/([A-Za-z0-9])\.\.\.([A-Za-z0-9])/g, "$1–$2")
    .replace(/\u2026+/g, "")
    .replace(/\.{3,}/g, "");
}

function visualUnits(str) {
  let u = 0;
  for (const ch of str) {
    u += CJK_UNIT_RE.test(ch) ? 1 : 0.55;
  }
  return u;
}

export function conciseTitle(rawTitle, maxUnits = 15) {
  let s = stripEllipsisChars(String(rawTitle || ""))
    .replace(/\s*\(Swarm[^)]*\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return "当前协作会话";
  if (visualUnits(s) <= maxUnits) return s;

  // Remove parenthetical remarks when long
  s = s.replace(/\s*[（(][^）)]*[）)]/g, " ").replace(/\s+/g, " ").trim();
  if (visualUnits(s) <= maxUnits) return s;

  // Split on primary subtitle delimiters (: / ： / — / ｜)
  const subParts = s.split(/\s*(?::|：|—|–|\||｜)\s*/).filter(Boolean);
  if (subParts.length > 1 && visualUnits(subParts[0]) >= 3.5) {
    s = subParts[0].trim();
    if (visualUnits(s) <= maxUnits) return s;
  }

  // If joined by " + " or " 与 " or ", ", prefer clean primary subject when concise
  const conjParts = s.split(/\s*(?:\+|与|,|，)\s*/).filter(Boolean);
  if (conjParts.length >= 2 && visualUnits(conjParts[0]) >= 6 && visualUnits(conjParts[0]) <= maxUnits) {
    return conjParts[0].trim();
  }

  // Tokenize by CJK chars and whole ASCII words so we never chop mid-word
  const tokens = s.match(/[\u2e80-\u9fff\uf900-\ufaff]|[^\s\u2e80-\u9fff\uf900-\ufaff]+|\s+/g) || [];
  let acc = "";
  let u = 0;
  for (const tok of tokens) {
    const tu = visualUnits(tok);
    if (u + tu > maxUnits) break;
    acc += tok;
    u += tu;
  }
  let out = acc
    .trim()
    .replace(/\s+\b(?:to|for|and|with|in|of|on|by|the|a|an|&)$/i, "")
    .replace(/[,;:+&/\\·—–\-\s]+$/g, "")
    .replace(/(?:与|和|及|的|之)$/u, "")
    .trim();

  if (!out) {
    out = stripEllipsisChars(s.slice(0, Math.max(4, Math.floor(maxUnits)))).trim();
  }
  return out;
}

function readTranscriptTokens(brainDir, conversationId) {
  if (typeof conversationId !== "string" || !UUID_RE.test(conversationId)) return null;
  const transcriptPath = path.join(brainDir, conversationId, ".system_generated", "logs", "transcript.jsonl");
  const st = safeStat(transcriptPath);
  if (!st || !st.isFile()) return null;

  const cacheKey = `${transcriptPath}|${st.size}|${Math.trunc(st.mtimeMs)}`;
  if (transcriptTokenCache.has(cacheKey)) {
    return transcriptTokenCache.get(cacheKey);
  }

  let input = 0;
  let output = 0;
  let cacheRead = 0;
  let hasUsage = false;

  const raw = fs.readFileSync(transcriptPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let obj;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (!obj || typeof obj !== "object") continue;
    const usage = obj.usage && typeof obj.usage === "object" ? obj.usage : obj;
    const inVal = usage.input_tokens ?? usage.inputTokens;
    const outVal = usage.output_tokens ?? usage.outputTokens;
    const cacheVal = usage.cache_read_tokens ?? usage.cached_input_tokens ?? usage.cacheReadTokens;
    if (typeof inVal === "number" && Number.isFinite(inVal)) {
      input += inVal;
      hasUsage = true;
    }
    if (typeof outVal === "number" && Number.isFinite(outVal)) {
      output += outVal;
      hasUsage = true;
    }
    if (typeof cacheVal === "number" && Number.isFinite(cacheVal)) {
      cacheRead += cacheVal;
      hasUsage = true;
    }
  }

  const result = hasUsage ? { input, output, cacheRead } : null;
  transcriptTokenCache.set(cacheKey, result);
  return result;
}

function computeHitRate(tokens) {
  if (!tokens) return null;
  const denom = (tokens.input || 0) + (tokens.cacheRead || 0);
  if (denom <= 0) return null;
  return Math.round(((tokens.cacheRead || 0) / denom) * 1000) / 10;
}

export function listSwarms(appDataDir, limit = 8) {
  const brainDir = path.join(appDataDir, "brain");
  const dirStat = safeStat(brainDir);
  if (!dirStat || !dirStat.isDirectory()) return [];

  const items = [];
  for (const entry of fs.readdirSync(brainDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !UUID_RE.test(entry.name)) continue;
    const swarmDir = path.join(brainDir, entry.name, ".system_generated", "swarm");
    const membersPath = path.join(swarmDir, "members.json");
    const boardPath = path.join(swarmDir, "board.jsonl");
    const mStat = safeStat(membersPath);
    const bStat = safeStat(boardPath);
    if (!mStat || !mStat.isFile()) continue;

    const mtimeMs = Math.max(mStat.mtimeMs, bStat && bStat.isFile() ? bStat.mtimeMs : 0);
    let doc = null;
    try {
      doc = JSON.parse(fs.readFileSync(membersPath, "utf8"));
    } catch {
      doc = null;
    }
    const rawMembers = doc && doc.members && typeof doc.members === "object" ? doc.members : {};
    const entries = Object.values(rawMembers);
    const live = entries.some((m) => m && m.killed !== true && m.role !== "coordinator");
    const rawTitle = (doc && typeof doc.title === "string" && doc.title.trim()) || `蜂群 ${entry.name.slice(0, 8)}`;
    const cleanTitle = stripEllipsisChars(rawTitle).trim() || `蜂群 ${entry.name.slice(0, 8)}`;
    items.push({
      id: entry.name,
      title: cleanTitle,
      displayTitle: conciseTitle(cleanTitle, 20),
      capsuleTitle: conciseTitle(cleanTitle, 15),
      members: entries.length,
      live,
      mtime: new Date(mtimeMs).toISOString(),
      mtimeMs,
    });
  }

  items.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return items.slice(0, Math.max(1, Math.min(20, Number(limit) || 8)));
}

function findLatestSwarmId(brainDir) {
  const dirStat = safeStat(brainDir);
  if (!dirStat || !dirStat.isDirectory()) return null;
  let bestId = null;
  let bestMtime = -1;
  for (const entry of fs.readdirSync(brainDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !UUID_RE.test(entry.name)) continue;
    const boardPath = path.join(brainDir, entry.name, ".system_generated", "swarm", "board.jsonl");
    const st = safeStat(boardPath);
    if (st && st.isFile() && st.mtimeMs > bestMtime) {
      bestMtime = st.mtimeMs;
      bestId = entry.name;
    }
  }
  return bestId;
}

function computeEtag(swarmDir) {
  const hash = crypto.createHash("sha256");
  for (const name of ["board.jsonl", "members.json", "plan.json"]) {
    const st = safeStat(path.join(swarmDir, name));
    hash.update(`${name}:${st ? `${st.size}:${Math.trunc(st.mtimeMs)}` : "MISSING"};`);
  }
  return hash.digest("hex").slice(0, 16);
}

export function truncateText(text, limit) {
  if (typeof text !== "string") return "";
  const clean = stripEllipsisChars(text).replace(/\s+/g, " ").trim();
  if (clean.length <= limit) return clean;
  let cut = clean.slice(0, limit);
  if (/[A-Za-z0-9_/-]/.test(clean[limit - 1] || "") && /[A-Za-z0-9_/-]/.test(clean[limit] || "")) {
    const lastSpace = cut.lastIndexOf(" ");
    if (lastSpace >= limit - 24 && lastSpace > 0) {
      cut = cut.slice(0, lastSpace);
    }
  }
  return cut.replace(/[,;:/\\+·—–\-\s]+$/g, "").trim();
}

function truncateMultiline(text, limit = MAX_FULL_POST_TEXT) {
  if (typeof text !== "string") return "";
  const clean = stripEllipsisChars(text)
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (clean.length <= limit) return clean;
  let cut = clean.slice(0, limit);
  const lastNl = cut.lastIndexOf("\n");
  if (lastNl >= limit - 120 && lastNl > 0) {
    cut = cut.slice(0, lastNl);
  } else if (/[A-Za-z0-9_/-]/.test(clean[limit - 1] || "") && /[A-Za-z0-9_/-]/.test(clean[limit] || "")) {
    const lastSpace = cut.lastIndexOf(" ");
    if (lastSpace >= limit - 32 && lastSpace > 0) {
      cut = cut.slice(0, lastSpace);
    }
  }
  return cut.replace(/[,;:/\\+·—–\-\s]+$/g, "").trim();
}

function computeMemberDone(memberName, posts, info, anyWorkerWorking) {
  if (MONITOR_RE.test(memberName) && info && info.killed === true && (info.last_read_seq || 0) > 0) {
    return true;
  }

  if (info && info.role === "coordinator") {
    let lastCoordPost = null;
    for (const p of posts) {
      if (p.agent === memberName) lastCoordPost = p;
    }
    if (info.killed === true) {
      return posts.some((p) => p.agent === memberName && typeof p.text === "string" && p.text.includes("[done]"));
    }
    return Boolean(lastCoordPost && typeof lastCoordPost.text === "string" && lastCoordPost.text.includes("[done]") && !anyWorkerWorking);
  }

  let lastAssignSeq = -1;
  let lastCompletionSeq = -1;
  for (const p of posts) {
    if (p.agent === memberName) {
      if (typeof p.text === "string" && (COMPLETION_TAG_RE.test(p.text) || VERDICT_PASS_RE.test(p.text))) {
        lastCompletionSeq = p.seq;
      }
    } else if (isAssignmentPostFor(p, memberName)) {
      lastAssignSeq = p.seq;
    }
  }
  if (lastCompletionSeq < 0) return false;
  return lastCompletionSeq > lastAssignSeq;
}

export function deriveStatus(lifecycle, done, isKilled) {
  if (done) return "completed";
  if (isKilled) return "aborted";
  if (lifecycle === "working") return "working";
  if (lifecycle === "waiting") return "waiting";
  return "unknown";
}

function deriveActivityZh({ name, role, status, task, lastPost, files, hasPendingMention, isMonitorComplete }) {
  if (isMonitorComplete) return "已全程值守零卡死";

  if (status === "completed") {
    const text = lastPost || "";
    const vMatch = text.match(VERDICT_RE);
    if (vMatch) {
      const v = vMatch[1].toUpperCase();
      if (v === "PASS") return "已出终审意见：通过";
      if (v === "REWORK") return "已出终审意见：返工";
      if (v === "BLOCK") return "已出终审意见：拦截";
    }
    if (/\[contract\]/i.test(text)) return "已交付视觉契约文档";
    if (/\[review\]/i.test(text)) return "已完成架构审查意见";
    if (/\[verdict\]/i.test(text)) return "已完成独立终审裁决";
    if (files.length >= 2) return `已交付 ${files.length} 个产出文件`;
    if (files.length === 1) {
      const ext = path.extname(files[0]).toLowerCase();
      if (ext === ".md") return "已交付核心方案文档";
      if (ext === ".html") return "已交付单文件交互页";
      if (ext === ".mjs" || ext === ".js" || ext === ".py" || ext === ".ts") return "已交付核心实现代码";
      if (ext === ".png" || ext === ".jpg" || ext === ".webp") return "已交付高清视觉截图";
      if (ext === ".json") return "已交付结构化清单件";
      return "已交付目标产物文件";
    }
    if (/test|pass|单测|验证/i.test(text)) return "已通过本轮验证测试";
    if (/skill|plugin|技能/i.test(text)) return "已完成技能封装交付";
    if (/ledger|token|账本|archive|归档/i.test(text)) return "已完成账本归档交付";
    return "已完成本轮任务交付";
  }

  if (status === "working") {
    if (role === "coordinator") return "正在统筹全员任务进度";
    const src = `${task || ""} ${name || ""}`;
    if (/contract|契约|design|视觉|ui|hive|beehive|macos|grok|shipper/i.test(src)) return "正在构建纯净交互界面";
    if (/review|audit|critic|verif|sloplint|终审|审查/i.test(src)) return "正在审查核心改动项";
    if (/test|check|probe|验证|探针/i.test(src)) return "正在运行实机探测验证";
    if (/archive|ledger|token|账本|归档/i.test(src)) return "正在整理账本归档数据";
    if (/explor|research|调研|探索/i.test(src)) return "正在调研方案与证据";
    if (/skill|plugin|技能/i.test(src)) return "正在封装插件技能文件";
    return "正在执行当前协作任务";
  }

  if (status === "waiting") {
    if (role === "coordinator") return "统筹全局等待蜂群汇报";
    if (hasPendingMention) return "已收到新任务待启动";
    return "当前待命等待下轮派活";
  }

  if (status === "aborted") {
    return "任务未交付即提前退场";
  }

  return "状态未知暂缺运行信号";
}

function buildSummaryZh(counts, gate) {
  const parts = [];
  if (counts.working > 0) parts.push(`${counts.working} 只在干活`);
  if (counts.completed > 0) parts.push(`${counts.completed} 只已完成`);
  if (counts.waiting > 0 && counts.working === 0) parts.push(`${counts.waiting} 只待命中`);
  if (gate && gate.lastVerdict && !gate.isStale) {
    const v = gate.lastVerdict.toUpperCase();
    if (v === "PASS") parts.push("最近终审：通过");
    else if (v === "REWORK") parts.push("最近终审：要求返工");
    else if (v === "BLOCK") parts.push("最近终审：已拦截");
  }
  if (counts.aborted > 0) parts.push(`${counts.aborted} 只已中止`);
  return parts.length ? parts.join("，") : "当前暂无活跃成员";
}

function parseGate(posts) {
  for (let i = posts.length - 1; i >= 0; i--) {
    const p = posts[i];
    if (typeof p.text !== "string" || !p.text.includes("Relay astra-max")) continue;
    const vMatch = p.text.match(VERDICT_RE);
    const mMatch = p.text.match(ASTRA_MODEL_RE);
    const gateSeq = p.seq;
    // Verdict is stale if workers have already posted [done] completions after it
    const hasLaterWorkerDone = posts.some(
      (later) => later.seq > gateSeq
        && later.agent !== "coordinator"
        && later.agent !== p.agent
        && typeof later.text === "string"
        && /\[done\]/i.test(later.text),
    );
    return {
      lastVerdict: vMatch ? vMatch[1].toUpperCase() : null,
      model: mMatch ? mMatch[1] : null,
      seq: gateSeq,
      isStale: hasLaterWorkerDone,
    };
  }
  return { lastVerdict: null, model: null, seq: null, isStale: false };
}

export function readSnapshot(appDataDir, opts = {}) {
  const { conversationId, etag: clientEtag } = opts || {};
  const brainDir = path.join(appDataDir, "brain");

  let swarmId = null;
  if (conversationId !== undefined && conversationId !== null && conversationId !== "") {
    if (typeof conversationId !== "string" || !UUID_RE.test(conversationId)) {
      const err = new Error(`Invalid conversationId: ${String(conversationId)}`);
      err.code = "INVALID_CONVERSATION_ID";
      throw err;
    }
    swarmId = conversationId;
  } else {
    swarmId = findLatestSwarmId(brainDir);
  }

  if (!swarmId) {
    return {
      schema: "hive.snapshot/2",
      etag: "empty",
      swarmId: null,
      title: "未检测到活跃协作会话",
      displayTitle: "未检测到活跃会话",
      goal: null,
      generatedAt: new Date().toISOString(),
      progress: { done: 0, total: 0, pct: 0 },
      counts: { completed: 0, working: 0, waiting: 0, aborted: 0, unknown: 0 },
      summaryZh: "当前未检测到活跃协作会话",
      members: [],
      threads: [],
      board: [],
      gate: { lastVerdict: null, model: null, seq: null },
      warnings: ["NO_SWARM_FOUND"],
    };
  }

  const swarmDir = path.join(brainDir, swarmId, ".system_generated", "swarm");
  const etag = computeEtag(swarmDir);
  if (clientEtag && clientEtag === etag) {
    return { unchanged: true, etag };
  }

  const warnings = [];
  const membersDoc = readJsonFile(path.join(swarmDir, "members.json"), warnings, "MISSING_MEMBERS_JSON");
  const planDoc = readJsonFile(path.join(swarmDir, "plan.json"), warnings, "MISSING_PLAN_JSON");
  const posts = readBoardJsonl(path.join(swarmDir, "board.jsonl"), warnings);

  const lastPostByAgent = new Map();
  const lastMentionSeqByAgent = new Map();
  for (const p of posts) {
    if (typeof p.agent === "string") lastPostByAgent.set(p.agent, p);
    for (const mName of extractMentions(p.text)) {
      if (mName !== p.agent) lastMentionSeqByAgent.set(mName, p.seq);
    }
  }

  const rawMembers = membersDoc && typeof membersDoc.members === "object" && membersDoc.members
    ? membersDoc.members
    : {};
  const planTasks = planDoc && typeof planDoc.tasks === "object" && planDoc.tasks ? planDoc.tasks : {};

  // Pre-check if any non-coordinator worker is currently working
  let anyWorkerWorking = false;
  for (const [name, info] of Object.entries(rawMembers)) {
    if (info && info.role !== "coordinator" && deriveState(info) === "working") {
      const done = computeMemberDone(name, posts, info, false);
      if (!done) anyWorkerWorking = true;
    }
  }

  const doneMap = new Map();
  const usedTitles = new Set();
  const counts = { completed: 0, working: 0, waiting: 0, aborted: 0, unknown: 0 };

  const members = Object.entries(rawMembers)
    .sort(([a], [b]) => (a === "coordinator" ? -1 : b === "coordinator" ? 1 : a.localeCompare(b)))
    .map(([name, info]) => {
      const model = (info && (info.applied_model || info.model || info.desired_model)) || "UNKNOWN";
      const role = info && info.role === "coordinator" ? "coordinator" : "worker";
      const lifecycle = deriveState(info);
      if (lifecycle === "UNKNOWN") warnings.push(`STATE_UNKNOWN:${name}`);
      const lp = lastPostByAgent.get(name) || null;
      const isMonitorComplete = MONITOR_RE.test(name) && info && info.killed === true && (info.last_read_seq || 0) > 0;
      const isDone = computeMemberDone(name, posts, info, anyWorkerWorking);
      const status = deriveStatus(lifecycle, isDone, Boolean(info && info.killed === true));
      doneMap.set(name, status === "completed");
      counts[status] = (counts[status] || 0) + 1;

      const task = typeof planTasks[name] === "string" ? planTasks[name] : null;
      const files = lp ? extractVerifiedFiles(lp.text) : [];
      const tokens = readTranscriptTokens(brainDir, info && info.conversation_id);
      const hitRate = computeHitRate(tokens);
      const titleZh = deriveTitleZh({ name, role, model, task }, usedTitles);
      const lastMentionSeq = lastMentionSeqByAgent.get(name) ?? -1;
      const hasPendingMention = lastMentionSeq > (lp ? lp.seq : -1);
      const activityZh = deriveActivityZh({
        name,
        role,
        status,
        task,
        lastPost: lp ? lp.text : null,
        files,
        hasPendingMention,
        isMonitorComplete,
      });

      return {
        name,
        role,
        titleZh,
        activityZh,
        family: mapFamily(model),
        model,
        state: lifecycle,
        lifecycle,
        status,
        done: isDone,
        task,
        lastSeq: lp ? lp.seq : null,
        lastPost: lp ? truncateText(lp.text, MAX_POST_TEXT) : null,
        files,
        tokens,
        hitRate,
      };
    });

  const nonCoord = members.filter((m) => m.role !== "coordinator");
  const doneWorkers = nonCoord.filter((m) => m.status === "completed").length;
  const progress = {
    done: doneWorkers,
    total: nonCoord.length,
    pct: nonCoord.length > 0 ? Math.round((doneWorkers / nonCoord.length) * 100) : 0,
  };

  const rawThreads = planDoc && Array.isArray(planDoc.threads) ? planDoc.threads : [];
  const threads = rawThreads.map((t, idx) => {
    const taskMembers = Array.isArray(t.tasks) ? t.tasks.filter((x) => typeof x === "string") : [];
    const doneCount = taskMembers.filter((m) => doneMap.get(m) === true).length;
    return {
      id: typeof t.id === "string" ? t.id : `thread-${idx + 1}`,
      title: typeof t.title === "string" ? t.title : `任务线 ${idx + 1}`,
      goal: typeof t.goal === "string" ? t.goal : "",
      members: taskMembers,
      done: doneCount,
      total: taskMembers.length,
    };
  });

  const board = posts.slice(-MAX_BOARD_POSTS).map((p) => ({
    seq: p.seq,
    agent: typeof p.agent === "string" ? p.agent : "UNKNOWN",
    kind: typeof p.kind === "string" ? p.kind : "",
    timeShort: parseTimeShort(p.time),
    mentions: extractMentions(p.text),
    tag: extractTag(p.text),
    verdict: extractPostVerdict(p),
    files: extractVerifiedFileObjects(p.text, MAX_FILES_PER_POST),
    text: truncateText(p.text, MAX_POST_TEXT),
    fullText: truncateMultiline(p.text, MAX_FULL_POST_TEXT),
  }));

  const goal = planDoc && planDoc.goal && typeof planDoc.goal === "object"
    ? {
        title: stripEllipsisChars(typeof planDoc.goal.title === "string" ? planDoc.goal.title : ""),
        line: stripEllipsisChars(typeof planDoc.goal.line === "string" ? planDoc.goal.line : ""),
      }
    : null;

  const gate = parseGate(posts);
  const summaryZh = buildSummaryZh(counts, gate);
  const rawTitle = (membersDoc && typeof membersDoc.title === "string" && membersDoc.title) || `蜂群 ${swarmId.slice(0, 8)}`;
  const cleanTitle = stripEllipsisChars(rawTitle).trim() || `蜂群 ${swarmId.slice(0, 8)}`;

  const snapshot = {
    schema: "hive.snapshot/2",
    etag,
    swarmId,
    title: cleanTitle,
    displayTitle: conciseTitle(cleanTitle, 15),
    goal,
    generatedAt: new Date().toISOString(),
    progress,
    counts,
    summaryZh,
    members,
    threads,
    board,
    gate,
    warnings: [...new Set(warnings)],
  };

  if (Buffer.byteLength(JSON.stringify(snapshot), "utf8") > MAX_SNAPSHOT_BYTES) {
    for (const item of snapshot.board) {
      delete item.fullText;
      if (Buffer.byteLength(JSON.stringify(snapshot), "utf8") <= MAX_SNAPSHOT_BYTES) break;
    }
  }
  while (Buffer.byteLength(JSON.stringify(snapshot), "utf8") > MAX_SNAPSHOT_BYTES && snapshot.board.length > 0) {
    snapshot.board.shift();
  }
  return snapshot;
}
