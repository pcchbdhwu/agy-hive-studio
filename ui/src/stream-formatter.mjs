/**
 * Clean Anti-Slop Live Stream & Miniature Studio Stage Formatter for Swarm Studio v5.0.0.
 * - Extracts human `- final:` speech from relay_dispatch.py logs (zero raw task_id / effective_model / exit_code leak).
 * - Strips embedded CLI command lines (`python.exe -B ...`, `--reasoning-effort ...`) from main bubble prose.
 * - Silences routine `monitor-*` watchdog pings by default so chat bubbles stay 100% meaningful.
 * - Builds the Miniature Chibi Studio Stage workstation model (`buildStudioStageModel`).
 */
import {
  cleanAuthorDisplayName,
  cleanStudioRole,
  getChibiAuraClass,
  pickChibiAvatarKey,
  pickDeskProp,
} from "./chibi-avatars.mjs";

const FALSE_MENTIONS = new Set([
  "2x", "1x", "3x", "4x", "500", "420", "960", "1440",
  "modelcontextprotocol", "starting-style", "media", "keyframes",
  "import", "supports", "mention", "all",
]);

const BRACKET_SLOP_RE = /\[(AGY|ASTRA|SOL|DSH|PI|CODEX|运行中|通过)\]/gi;
const BUZZWORD_SLOP_RE = /\b(GOVERNANCE|DOSSIER|PARADIGM|SYNERGY|SYNTHESIZE INFORMATION|POWERED BY)\b/gi;
const MONITOR_NAME_RE = /^monitor(-\d+)?$/i;

export function sanitizeCleanText(str) {
  if (typeof str !== "string") return "";
  return str
    .replace(/([A-Za-z0-9])\.\.\.([A-Za-z0-9])/g, "$1–$2")
    .replace(/\u2026+/g, "")
    .replace(/\.{3,}/g, "")
    .replace(BRACKET_SLOP_RE, "$1")
    .replace(BUZZWORD_SLOP_RE, "")
    .trim();
}

export function escHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Prevent 1-char CJK orphan wraps cleanly via invisible Word Joiner (U+2060).
 */
export function lockCjkOrphan(text) {
  const s = sanitizeCleanText(String(text || ""));
  if (s.length < 5) return escHtml(s);
  return escHtml(s.replace(/([\u4e00-\u9fa5A-Za-z0-9])([\u4e00-\u9fa5][。！？；：）”」】]?)$/u, "$1\u2060$2"));
}

function balanceParens(str) {
  let s = str;
  const openAscii = (s.match(/\(/g) || []).length;
  const closeAscii = (s.match(/\)/g) || []).length;
  if (openAscii > closeAscii) {
    const lastOpen = s.lastIndexOf("(");
    if (lastOpen >= 8) {
      const inner = s.slice(lastOpen + 1).trim();
      s = inner.length >= 4 && inner.length <= 28 ? `${s})` : s.slice(0, lastOpen).trim();
    } else {
      s = `${s})`;
    }
  }
  const openCjk = (s.match(/（/g) || []).length;
  const closeCjk = (s.match(/）/g) || []).length;
  if (openCjk > closeCjk) {
    const lastOpen = s.lastIndexOf("（");
    if (lastOpen >= 6) {
      const inner = s.slice(lastOpen + 1).trim();
      s = inner.length >= 3 && inner.length <= 24 ? `${s}）` : s.slice(0, lastOpen).trim();
    } else {
      s = `${s}）`;
    }
  }
  return s.replace(/\(\s*\)|（\s*）/g, "").replace(/[,;::：/\\+·—–\-\s]+$/g, "").trim();
}

export function trimOnBoundary(text, maxChars) {
  const s = sanitizeCleanText(text).replace(/\s+/g, " ").trim();
  if (s.length <= maxChars) return balanceParens(s);

  const slice = s.slice(0, maxChars);
  const minCut = Math.floor(maxChars * 0.45);
  let bestPunct = -1;
  for (const ch of ["。", "！", "？", "；", ". ", "! ", "? ", "; ", " — ", "，"]) {
    const idx = slice.lastIndexOf(ch);
    if (idx >= minCut) {
      const endPos = ch === "。" || ch === "！" || ch === "？" || ch === "! " || ch === "? " ? idx + 1 : idx;
      if (endPos > bestPunct) bestPunct = endPos;
    }
  }
  if (bestPunct >= minCut) {
    const candidate = slice.slice(0, bestPunct).replace(/[,;:/\\+&·—–\-\s]+$/g, "").trim();
    return balanceParens(candidate);
  }

  let cut = slice;
  if (/[A-Za-z0-9_/-]/.test(s[maxChars - 1] || "") && /[A-Za-z0-9_/-]/.test(s[maxChars] || "")) {
    const sp = cut.lastIndexOf(" ");
    if (sp >= maxChars - 24 && sp > 0) {
      cut = cut.slice(0, sp);
    }
  }
  cut = cut
    .replace(/\s+\b(?:at|in|to|for|with|and|or|of|on|by|from|the|a|an)$/i, "")
    .replace(/[,;::：/\\+&·—–\-(\[（【\s]+$/g, "")
    .trim();
  return balanceParens(cut);
}

/**
 * Extract genuine human `- final:` speech from `relay_dispatch.py --board-summary` posts!
 */
export function extractRelayFinalSpeech(raw) {
  if (typeof raw !== "string") return null;
  const m = raw.match(/(?:^|\n)\s*-\s*final:\s*([\s\S]+)$/i);
  if (!m || !m[1]) return null;
  const cleaned = m[1]
    .replace(/`?COMMON_RULES_READ\s*=\s*OK`?[。.,，;；:\s]*/gi, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length >= 6 ? cleaned : null;
}

/**
 * Strip machine CLI flags, relay plumbing lines, UUIDs, and Windows paths from visible speech bubbles.
 */
export function stripMarkdownAndPaths(raw) {
  let s = sanitizeCleanText(raw);
  // Remove embedded CLI command blocks (e.g. `C:\...\python.exe -B ... relay_dispatch.py ...`)
  s = s.replace(/`?[^\n`]*?(?:python(?:\.exe)?|node(?:\.exe)?|pwsh(?:\.exe)?)\s+[^\n`]*?(?:relay_dispatch\.py|--reasoning-effort|--timeout-s|--prompt-file)[^\n`]*`?/gi, " ");
  // Remove mateam Relay metadata lines
  s = s.replace(/\*\*Relay [^*]+\*\*\s*-\s*[^\n]*?(?:writable|read-only)\b[^\n]*/gi, " ");
  s = s.replace(/(?:^|\n|\s)-\s*(?:task_id|task_root|effective_model|exit_code|elapsed_s|stdout_path|output_files):\s*[^\n]*/gi, " ");
  s = s.replace(/`?COMMON_RULES_READ\s*=\s*OK`?[。.,，;；:\s]*/gi, " ");
  // Remove execution-parameter parentheticals (WaitMsBeforeAsync, session UUIDs, etc.)
  s = s.replace(/\(\s*`?[0-9a-f]{8}-[0-9a-f-]{27}`?\s*\)/gi, " ");
  s = s.replace(/\([^)]*(?:WaitMsBeforeAsync|NotificationTimeoutSeconds|--reasoning-effort)[^)]*\)/gi, " ");
  // Strip prepositions + Windows paths cleanly
  s = s.replace(/\b(?:at|in|to|from|into|inside)\s+`?(?:[A-Za-z]:\\|\.[A-Za-z0-9_-]+\\)[^\s`"'<>|*?)]+`?/gi, " ");
  s = s.replace(/`?[A-Za-z]:\\[^\s`"'<>|*?)]+`?/g, " ");
  s = s.replace(/`?\.[A-Za-z0-9_-]+\\[^\s`"'<>|*?)]+`?/g, " ");
  s = s.replace(/\(\s*[,+;/\s]*\)/g, " ");
  s = s
    .replace(/#{1,6}\s+/g, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/`/g, "")
    .replace(/\[(?:done|contract|report|accepted|review|verdict|rework|stall|blocked|claim|task|review-request|prune|fix|redo)\]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s;
}

export function formatDetailLines(rawText, maxLines = 12) {
  const cleaned = sanitizeCleanText(rawText || "")
    .replace(/\r\n/g, "\n")
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```\w*\n?/g, "").trim());

  const rawLines = cleaned.split("\n");
  const out = [];
  for (const line of rawLines) {
    let l = line
      .replace(/^\s*#{1,6}\s+/, "")
      .replace(/^\s*[-*•>]\s+/, "")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/`/g, "")
      .replace(/^(?:@[a-zA-Z0-9_-]+\s+)+/, "")
      .replace(/^\[(?:done|contract|report|accepted|review|verdict|rework|stall|blocked|claim|task|review-request)\]\s*/i, "")
      .replace(/[A-Za-z]:\\[^\s`"'<>|*?)]+/g, (m) => m.split("\\").pop() || m)
      .trim();
    l = l
      .replace(/[^\n]*?(?:python(?:\.exe)?|node(?:\.exe)?|pwsh(?:\.exe)?)\s+[^\n]*?relay_dispatch\.py[^\n]*/gi, "")
      .replace(/^(?:effective_model|exit_code|elapsed_s):\s*/i, (m) => {
        const key = m.toLowerCase();
        if (key.startsWith("effective_model")) return "调用模型：";
        if (key.startsWith("exit_code")) return "退出状态：";
        return "执行耗时：";
      })
      .trim();
    l = sanitizeCleanText(l);
    if (!l) continue;
    if (/^(?:task_id|task_root|stdout_path):/i.test(l)) continue;

    if (l.length > 130) {
      const sentences = l.split(/(?<=[。！？；])\s*|\.\s+(?=[A-Z0-9])/).map((x) => x.trim()).filter(Boolean);
      for (const sent of sentences) {
        out.push(trimOnBoundary(sent, 240));
        if (out.length >= maxLines) break;
      }
    } else {
      out.push(trimOnBoundary(l, 220));
    }
    if (out.length >= maxLines) break;
  }
  return out;
}

export function extractTargetHandle(post, memberByName) {
  const raw = String(post.fullText || post.text || "").trim();
  const lead = raw.match(/^@([a-zA-Z0-9_-]+)/);
  if (lead && !FALSE_MENTIONS.has(lead[1].toLowerCase())) {
    return lead[1];
  }
  if (Array.isArray(post.mentions)) {
    for (const m of post.mentions) {
      if (m && m !== post.agent && !FALSE_MENTIONS.has(m.toLowerCase())) {
        if (!memberByName || memberByName.size === 0 || memberByName.has(m)) {
          return m;
        }
      }
    }
  }
  return "team";
}

export function summarizeBriefClause(post, targetHandle, memberByName) {
  const member = memberByName ? memberByName.get(targetHandle) : null;
  if (member && typeof member.task === "string" && member.task.trim()) {
    const cleanTask = stripMarkdownAndPaths(member.task);
    if (cleanTask.length >= 6) {
      return trimOnBoundary(cleanTask, 64);
    }
  }

  const raw = sanitizeCleanText(post.fullText || post.text || "");
  let body = raw
    .replace(/`+/g, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/^(?:@[a-zA-Z0-9_-]+\s+)+/, "")
    .replace(/^\[(?:claim|task|review-request|fix|redo)\]\s*/i, "")
    .replace(/^You are\s+@?[a-zA-Z0-9_-]+(?:\s*\([^)]*\))?,?\s*/i, "");

  body = stripMarkdownAndPaths(body);
  body = body.split(/\s+(?:You own\b|Exact Implementation Scope|Task:|Scope:|Context\s*[—-])/i)[0] || body;
  const summary = trimOnBoundary(body, 64);
  return summary || "执行模块研发与验证交付";
}

export function summarizeOutcomeProse(post, maxChars = 140) {
  const raw = sanitizeCleanText((post && (post.fullText || post.text)) || "");

  // 1. Priority: if this is a relay_dispatch.py summary containing `- final:`, use that clean speech!
  const relayFinal = extractRelayFinalSpeech(raw);
  if (relayFinal) {
    return trimOnBoundary(relayFinal, maxChars);
  }

  let s = raw
    .replace(/^(?:@[a-zA-Z0-9_-]+\s+)+/, "")
    .replace(/^\*\*\[(?:accepted|done|verdict|review)\]\s*/i, "")
    .replace(/^\[(?:done|contract|report|accepted|review|verdict)\]\s*/i, "");

  s = stripMarkdownAndPaths(s);

  const listSplit = s.split(/(?:[:：]\s*(?:-\s+|\d+\.\s+)|\s+###\s+)/);
  if (listSplit[0] && listSplit[0].trim().length >= 10) {
    s = listSplit[0].trim();
  }

  if (s.length > 96) {
    const colonMatch = s.match(/^((?:[^():：]|\([^()]*\)|（[^（）]*）){20,138})(?::\s+|\s*：\s*)(?![0-9]{2}\b)/);
    if (colonMatch && colonMatch[1]) {
      s = colonMatch[1].trim();
    }
  }

  if (s.length > 112) {
    s = s
      .replace(/\s+—\s+(?:(?![!?。！？])[^—]){20,}?\s+—\s+/g, " ")
      .replace(/\s*\([^()]{18,}\)/g, "")
      .replace(/\s*（[^（）]{16,}）/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  s = s.replace(/[:：]\s*$/, "").trim();
  const out = trimOnBoundary(s, maxChars);
  if (out && out.length >= 4) return out;
  if (post && Array.isArray(post.files) && post.files.length > 0) {
    return `已完成研发验证并归档 ${post.files.length} 项交付产物。`;
  }
  return "已完成当前阶段协作任务并同步回执。";
}

function extractVerdictPoints(post) {
  const raw = String((post && (post.fullText || post.text)) || "");
  const relayFinal = extractRelayFinalSpeech(raw);
  if (relayFinal) {
    return [trimOnBoundary(relayFinal, 80)];
  }
  const lines = formatDetailLines(raw, 8);
  const points = [];
  for (const l of lines) {
    if (/^Relay\s+/i.test(l)) continue;
    if (/^(?:effective_model|exit_code|elapsed_s|output_files):/i.test(l)) continue;
    if (/^(?:Verified Artifacts|Deliverables)$/i.test(l)) continue;
    if (/^VERDICT:\s*PASS$/i.test(l)) continue;
    let clean = l
      .replace(/^VERDICT:\s*PASS\s*[—\-·:]?\s*/i, "")
      .replace(/^(?:@[a-zA-Z0-9_-]+\s+)+/, "")
      .replace(/^\[(?:done|accepted|verdict|review)\]\s*/i, "")
      .replace(/^\d+\.\s+/, "")
      .replace(/\s*\((?:node|pwsh|python)\b[^)]*\)?/gi, "")
      .trim();
    clean = trimOnBoundary(clean, 58);
    if (clean && clean.length >= 4) {
      points.push(clean);
    }
    if (points.length >= 3) break;
  }
  if (points.length === 0) {
    points.push("全部定量门禁与视觉审计项均已核验通过。");
  }
  return points;
}

function resolvePostThread(post, threads) {
  if (!Array.isArray(threads) || threads.length === 0) return null;
  for (const t of threads) {
    const set = new Set(Array.isArray(t.members) ? t.members : []);
    if (set.has(post.agent)) return t.id;
    if (Array.isArray(post.mentions) && post.mentions.some((m) => set.has(m))) {
      return t.id;
    }
  }
  return null;
}

export function isRoutineWatchdogNoise(post) {
  if (!post) return false;
  const agent = String(post.agent || "");
  const raw = String(post.fullText || post.text || "").trim();
  if (MONITOR_NAME_RE.test(agent)) return true;
  if (/^@monitor(?:-\d+)?\b/i.test(raw)) return true;
  return false;
}

/**
 * Build concise 1-2 line pointed speech-bubble callout for a character on the Miniature Studio Stage.
 */
function buildStageCallout(member, lastPostObj) {
  if (lastPostObj) {
    let prose = summarizeOutcomeProse(lastPostObj, 42);
    prose = prose
      .replace(/(?:并\s*\d*|以及|与|和|且)$/u, "")
      .replace(/[,;::：/\\+·—–\-\s]+$/g, "")
      .trim();
    if (prose && prose.length >= 5) {
      return prose;
    }
  }
  if (member && typeof member.activityZh === "string" && member.activityZh.trim()) {
    return sanitizeCleanText(member.activityZh.trim());
  }
  if (member && member.role === "coordinator") {
    return "统筹各组工位进度与终审收口";
  }
  return "工位就绪，协同推进当前交付";
}

/**
 * Build the Miniature Chibi Studio Stage model (`desks`, `extraCount`, `statusHeadline`, `threads`).
 */
export function buildStudioStageModel(snapshot, opts = {}) {
  const { maxDesks = 4, threadFilter = "all", memberFilter = null } = opts;
  const members = Array.isArray(snapshot && snapshot.members) ? snapshot.members : [];
  const threads = Array.isArray(snapshot && snapshot.threads) ? snapshot.threads : [];
  const board = Array.isArray(snapshot && snapshot.board) ? snapshot.board : [];

  const lastPostByAgent = new Map();
  for (const p of board) {
    if (!p || !p.agent || isRoutineWatchdogNoise(p)) continue;
    lastPostByAgent.set(p.agent, p);
  }

  let pool = members.filter((m) => m && !MONITOR_NAME_RE.test(m.name || ""));
  if (threadFilter !== "all") {
    const activeThread = threads.find((t) => t.id === threadFilter);
    if (activeThread && Array.isArray(activeThread.members)) {
      const allow = new Set(["coordinator", ...activeThread.members]);
      const scoped = pool.filter((m) => allow.has(m.name));
      if (scoped.length > 0) pool = scoped;
    }
  }

  const rankMember = (m) => {
    if (m.role === "coordinator") return 0;
    if (memberFilter && m.name === memberFilter) return 1;
    if (m.status === "working") return 2;
    if (m.status === "waiting") return 3;
    if (m.status === "completed") return 4;
    return 5;
  };

  const sorted = [...pool].sort((a, b) => {
    const dr = rankMember(a) - rankMember(b);
    if (dr !== 0) return dr;
    const seqA = (lastPostByAgent.get(a.name)?.seq ?? a.lastSeq ?? -1);
    const seqB = (lastPostByAgent.get(b.name)?.seq ?? b.lastSeq ?? -1);
    if (seqB !== seqA) return seqB - seqA;
    return String(a.name).localeCompare(String(b.name));
  });

  // Pick Coordinator + diverse chibi specialists first so the stage looks vibrant & varied!
  const chosen = [];
  const usedAvatars = new Set();
  for (const m of sorted) {
    if (chosen.length >= maxDesks) break;
    const key = pickChibiAvatarKey(m, m.name, true);
    const baseKey = key.replace("-typing-concept", "-floating");
    if (m.role === "coordinator" || (memberFilter && m.name === memberFilter) || !usedAvatars.has(baseKey)) {
      usedAvatars.add(baseKey);
      chosen.push(m);
    }
  }
  for (const m of sorted) {
    if (chosen.length >= maxDesks) break;
    if (!chosen.includes(m)) chosen.push(m);
  }

  const desks = chosen.map((m) => {
    const avatarKey = pickChibiAvatarKey(m, m.name, true);
    const auraClass = getChibiAuraClass(avatarKey);
    const prop = pickDeskProp(m, avatarKey);
    const lastPostObj = lastPostByAgent.get(m.name) || null;
    const latestFile = lastPostObj && Array.isArray(lastPostObj.files) && lastPostObj.files.length > 0
      ? lastPostObj.files[0]
      : null;

    return {
      name: m.name,
      displayName: cleanAuthorDisplayName(m.name, m),
      studioRole: cleanStudioRole(m, m.name),
      isCoordinator: m.role === "coordinator",
      status: m.status || "waiting",
      avatarKey,
      auraClass,
      prop,
      speechText: buildStageCallout(m, lastPostObj),
      latestFile,
      isSelected: memberFilter === m.name,
    };
  });

  const nonMonitorTotal = members.filter((m) => !MONITOR_NAME_RE.test(m.name || "")).length;
  const extraMembersCount = Math.max(0, nonMonitorTotal - desks.length);

  return {
    desks,
    extraMembersCount,
    threads,
  };
}

export function formatBoardStream(snapshot, opts = {}) {
  const { threadFilter = "all", memberFilter = null, showAllHistory = false } = opts;
  const members = Array.isArray(snapshot && snapshot.members) ? snapshot.members : [];
  const threads = Array.isArray(snapshot && snapshot.threads) ? snapshot.threads : [];
  const rawBoard = Array.isArray(snapshot && snapshot.board) ? snapshot.board : [];
  const memberByName = new Map(members.map((m) => [m.name, m]));

  const latestDoneSeqByAgent = new Map();
  const hasReworkAfterSeq = (agent, seq) => rawBoard.some(
    (later) => later.seq > seq
      && (later.verdict === "REWORK" || /\[rework\]/i.test(later.text || ""))
      && Array.isArray(later.mentions)
      && later.mentions.includes(agent),
  );
  for (const p of rawBoard) {
    if (/\[(done|contract|report|accepted)\]/i.test(p.text || "")) {
      latestDoneSeqByAgent.set(p.agent, p.seq);
    }
  }

  const annotated = rawBoard.map((p) => ({
    ...p,
    threadId: resolvePostThread(p, threads),
  }));

  let silencedWatchdogCount = 0;
  const filtered = annotated.filter((p) => {
    if (!memberFilter && !showAllHistory && isRoutineWatchdogNoise(p)) {
      silencedWatchdogCount += 1;
      return false;
    }
    if (memberFilter && p.agent !== memberFilter && !(Array.isArray(p.mentions) && p.mentions.includes(memberFilter))) {
      return false;
    }
    if (threadFilter !== "all" && p.threadId !== threadFilter) {
      return false;
    }
    return true;
  });

  const MAX_DEFAULT_ITEMS = 8;
  const hiddenEarlierCount = !showAllHistory && filtered.length > MAX_DEFAULT_ITEMS
    ? filtered.length - MAX_DEFAULT_ITEMS
    : 0;
  const windowed = hiddenEarlierCount > 0 ? filtered.slice(-MAX_DEFAULT_ITEMS) : filtered;

  let finalPassSeq = null;
  for (let i = windowed.length - 1; i >= 0; i--) {
    const p = windowed[i];
    if (p.verdict === "PASS") {
      const superseded = windowed.slice(i + 1).some((later) => later.verdict === "REWORK" || later.verdict === "BLOCK");
      if (!superseded) {
        finalPassSeq = p.seq;
      }
      break;
    }
  }

  const items = windowed.map((p) => {
    const raw = String(p.fullText || p.text || "").trim();
    const detailLines = formatDetailLines(raw, 10);
    const files = Array.isArray(p.files) ? p.files.slice(0, 3) : [];
    const isCoordinator = p.agent === "coordinator" || (memberByName.get(p.agent)?.role === "coordinator");

    const isBrief = p.kind === "brief"
      || /^@[a-zA-Z0-9_-]+\s+\[(?:claim|task|review-request)\]/i.test(raw)
      || /^@[a-zA-Z0-9_-]+\s+You are\b/i.test(raw);

    if (isBrief) {
      const target = extractTargetHandle(p, memberByName);
      const summary = summarizeBriefClause(p, target, memberByName);
      return {
        seq: p.seq,
        agent: p.agent,
        isCoordinator,
        timeShort: p.timeShort || "",
        renderKind: "brief",
        target,
        prose: summary,
        disclosureLabel: detailLines.length > 1 ? "查看派工指令明细" : null,
        detailLines: detailLines.length > 1 ? detailLines : [],
        files: [],
      };
    }

    if (p.seq === finalPassSeq) {
      return {
        seq: p.seq,
        agent: p.agent,
        isCoordinator,
        timeShort: p.timeShort || "",
        renderKind: "verdict-pass",
        verdictTitle: "独立终审通过",
        points: extractVerdictPoints(p),
        files,
      };
    }

    const isStall = /\[stall\]/i.test(raw) || MONITOR_NAME_RE.test(p.agent || "");
    const isRework = p.verdict === "REWORK" || /\[rework\]/i.test(raw);
    const isBlocked = p.verdict === "BLOCK" || /\[block(?:ed)?\]/i.test(raw);
    const isOutcomeTag = /\[(done|contract|report|accepted|review|verdict)\]/i.test(raw);
    const isSupersededDone = isOutcomeTag
      && latestDoneSeqByAgent.get(p.agent) !== p.seq
      && hasReworkAfterSeq(p.agent, p.seq);

    if (isRework || isStall || isBlocked || isSupersededDone) {
      const shortLead = isRework
        ? summarizeOutcomeProse(p, 84)
        : isBlocked
          ? summarizeOutcomeProse(p, 84)
          : isStall
            ? "巡检提醒：等待目标成员响应当前节点任务。"
            : summarizeOutcomeProse(p, 78);
      const label = isRework
        ? "展开审校返工明细"
        : isStall
          ? "展开巡检记录"
          : isBlocked
            ? "展开阻塞排查详情"
            : "展开历史阶段回执";
      return {
        seq: p.seq,
        agent: p.agent,
        isCoordinator,
        timeShort: p.timeShort || "",
        renderKind: "outcome",
        prose: shortLead,
        disclosureLabel: detailLines.length > 1 ? label : null,
        detailLines: detailLines.length > 1 ? detailLines : [],
        files: isSupersededDone ? [] : files,
      };
    }

    const prose = summarizeOutcomeProse(p, 144);
    const cleanFullFlat = stripMarkdownAndPaths(
      raw.replace(/^(?:@[a-zA-Z0-9_-]+\s+)+/, "").replace(/^\[[^\]]+\]\s*/, ""),
    );
    const hasRelayMeta = /(?:^|\n)\s*-\s*(?:effective_model|exit_code|elapsed_s):/i.test(raw);
    const hasMoreDetail = (cleanFullFlat.length > prose.length + 22 || hasRelayMeta) && detailLines.length >= 2;
    const leadTarget = extractTargetHandle(p, memberByName);
    const showTarget = leadTarget && leadTarget !== "team" && leadTarget !== "coordinator" && raw.startsWith("@");

    return {
      seq: p.seq,
      agent: p.agent,
      isCoordinator,
      timeShort: p.timeShort || "",
      renderKind: "outcome",
      target: showTarget ? leadTarget : null,
      prose,
      disclosureLabel: hasMoreDetail ? (hasRelayMeta ? "展开运行回执明细" : "展开完整回执") : null,
      detailLines: hasMoreDetail ? detailLines : [],
      files,
    };
  });

  const workingMembers = members.filter((m) => {
    if (m.status !== "working" || MONITOR_NAME_RE.test(m.name || "")) return false;
    if (memberFilter && m.name !== memberFilter) return false;
    if (threadFilter !== "all") {
      const t = threads.find((th) => th.id === threadFilter);
      if (t && Array.isArray(t.members) && !t.members.includes(m.name)) return false;
    }
    return true;
  });

  const shownWorking = workingMembers.slice(0, 3);
  const liveTail = shownWorking.map((m, i) => ({
    seq: `live-${m.name}-${i}`,
    agent: m.name,
    isCoordinator: m.role === "coordinator",
    timeShort: "忙碌中",
    renderKind: "live-working",
    activityText: sanitizeCleanText(m.activityZh || "正在推进当前工位任务"),
  }));

  const extraWorkingCount = Math.max(0, workingMembers.length - shownWorking.length);

  return {
    items,
    liveTail,
    extraWorkingCount,
    hiddenEarlierCount,
    silencedWatchdogCount,
    totalFilteredCount: filtered.length,
  };
}
