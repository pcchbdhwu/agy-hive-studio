/**
 * agy-hive-studio v6.1.0 — Zero-Token Chinese Semantic Humanizer Engine (`humanizer.mjs`)
 *
 * Pure deterministic JS (zero external deps, zero fetch, zero ellipsis "..." / "…").
 * Turns any past or live /swarm snapshot (English, Chinese, or mixed) into natural,
 * plain Chinese readable within 2 seconds:
 *   Priority 0: Native Chinese protocol prefixes (`【分工】`, `【进展】`, `【审查】`, `【收官】`).
 *   Priority 1: Already-Chinese prose (`>= 38%` CJK ratio) preserved & de-noised directly.
 *   Priority 2: General-purpose semantic English/code-to-Chinese translator with
 *               evidence-backed metric chips and distinct 4-char studio role titles.
 */
import {
  extractRelayFinalSpeech,
  extractTargetHandle,
  sanitizeCleanText,
  stripMarkdownAndPaths,
  trimOnBoundary,
} from "./stream-formatter.mjs";

const MONITOR_RE = /^monitor(-\d+)?$/i;
const CJK_CHAR_RE = /[\u4e00-\u9fff]/g;
const LATIN_CHAR_RE = /[A-Za-z]/g;

/* ==================== 0. CORE TEXT SANITIZATION & CJK RATIO ==================== */
export function cleanHumanText(raw) {
  let s = sanitizeCleanText(String(raw || ""))
    .replace(/\.{2,}|…+/g, " ")
    .replace(/蜂王主脑/g, "主控统筹")
    .replace(/蜂巢建造/g, "系统构建")
    .replace(/协作工蜂/g, "研发主创")
    .replace(/巧手匠蜂/g, "界面精雕")
    .replace(/研发工蜂/g, "模块研发")
    .replace(/辅助蜂员/g, "专项协作")
    .replace(/等待蜂群汇报/g, "等待团队汇报")
    .replace(/蜂王/g, "主控")
    .replace(/工蜂/g, "专员")
    .replace(/蜂巢/g, "画案")
    .replace(/蜂群/g, "协作团队")
    .replace(/^[零一二三四五六七八九]{2}专员$/g, "方案主创")
    .replace(/\s+/g, " ")
    .trim();
  // Remove chopped 1-char enumeration tails like "统一 /designer 技能构建、审"
  s = s.replace(/[、·/]\s*[\u4e00-\u9fff]$/u, "").trim();
  s = s.replace(/[,;:+&/\\·—–\-、\s]+$/g, "").trim();
  return s;
}

export function cjkRatio(text) {
  const s = String(text || "")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/[A-Za-z]:\\[^\s`"'<>|*?)]+/g, " ")
    .replace(/`[^`]*`/g, " ");
  const cjk = (s.match(CJK_CHAR_RE) || []).length;
  const latin = (s.match(LATIN_CHAR_RE) || []).length;
  const total = cjk + latin;
  if (total === 0) return 0;
  return cjk / total;
}

function visualUnits(str) {
  let u = 0;
  for (const ch of String(str || "")) {
    u += /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch) ? 1 : 0.55;
  }
  return u;
}

/* ==================== 1. ROLE TITLES (DISTINCT 4-CHAR CHINESE, ZERO BEE WORDS) ==================== */
const EXACT_HANDLE_ROLES = [
  { re: /^coordinator$/i, title: "主控统筹" },
  { re: /^monitor-\d+$/i, title: "轮值哨兵" },
  { re: /^monitor$/i, title: "巡检哨兵" },
  { re: /^designer[-_]skill$/i, title: "技能架构" },
  { re: /^library[-_]healer$/i, title: "素材修复" },
  { re: /^gallery[-_]workbench$/i, title: "画廊工坊" },
  { re: /^opus[-_]verifier$/i, title: "独立终审" },
  { re: /^verifier$/i, title: "独立终审" },
  { re: /^neon[-_]inventory$/i, title: "资产盘点" },
  { re: /^neon[-_]taste[-_]portrait$/i, title: "审美画像" },
  { re: /^opus[-_]architect-2$/i, title: "二期总师" },
  { re: /^opus[-_]architect$/i, title: "架构总师" },
  { re: /^curator[-_]hunter$/i, title: "精品策展" },
  { re: /^neon[-_]explorer$/i, title: "素材深研" },
  { re: /^hydrogen[-_]relay$/i, title: "外审中继" },
  { re: /^alpha[-_]lead/i, title: "东方总师" },
  { re: /^beta[-_]lead/i, title: "现代总师" },
  { re: /^(?:ma[-_])?relay[-_]astra|astra[-_]relay/i, title: "终审特派" },
  { re: /^(?:ma[-_])?relay[-_](?:lead[-_])?sol|sol[-_]relay/i, title: "攻坚主程" },
  { re: /^(?:ma[-_])?relay[-_]dsh[-_]bili/i, title: "端侧推理" },
  { re: /^(?:ma[-_])?relay[-_]dsh[-_]ts/i, title: "网络推理" },
  { re: /^(?:ma[-_])?relay[-_]dsh|dsh[-_]relay/i, title: "推理专员" },
  { re: /^(?:ma[-_])?relay[-_]pi|pi[-_]relay/i, title: "校验专员" },
  { re: /^ma[-_]relay$/i, title: "外援调度" },
  { re: /^arch[-_]neon$/i, title: "交叉架构" },
  { re: /^arch[-_]opus$/i, title: "主架构师" },
  { re: /^config[-_]gdrive[-_]auditor$/i, title: "配置盘点" },
  { re: /^ops[-_]cleaner$/i, title: "环境清理" },
  { re: /^systems[-_]auditor$/i, title: "系统审计" },
  { re: /^token[-_]explorer$/i, title: "用量探查" },
  { re: /^ledger[-_]archive$/i, title: "周账归档" },
  { re: /^ledger[-_]orb$/i, title: "桌面账本" },
  { re: /^q[-_]ui[-_]artisan$/i, title: "软萌精雕" },
  { re: /^q[-_]opus[-_]critic$/i, title: "视觉监制" },
  { re: /^opus[-_]critic$/i, title: "审美总监" },
  { re: /^macos[-_]chibi[-_]shipper$/i, title: "集成交付" },
  { re: /^macos[-_]live[-_]verifier$/i, title: "像素终审" },
];

const SERIES_ALPHA_ROLES = ["东方主创", "东方版式", "东方纹样", "东方色彩", "东方器物", "东方印章"];
const SERIES_BETA_ROLES = ["现代主创", "现代版式", "现代图形", "现代色彩", "现代动势", "现代标识"];

const SEMANTIC_ROLE_RULES = [
  { re: /skill|plugin|pack/i, title: "技能架构" },
  { re: /gallery|workbench/i, title: "画廊工坊" },
  { re: /heal|repair|patch|fix/i, title: "素材修复" },
  { re: /inventor|catalog|asset/i, title: "资产盘点" },
  { re: /portrait|taste|dna|aesthetic/i, title: "审美画像" },
  { re: /curat|hunter|harvest|material/i, title: "精品策展" },
  { re: /verif|sloplint|gate|final/i, title: "独立终审" },
  { re: /audit|critic|review/i, title: "质量审计" },
  { re: /architect|planner|contract/i, title: "架构总师" },
  { re: /explor|research|forensic|scout/i, title: "深度调研" },
  { re: /astra|codex|sol|relay/i, title: "外审中继" },
  { re: /shipper|release|deploy|integrat/i, title: "集成交付" },
  { re: /artisan|ui|front|canvas|web|layout/i, title: "界面精雕" },
  { re: /emblem|flag|stamp|visual|art/i, title: "视觉主创" },
  { re: /ppt|slide|deck|eva/i, title: "演示主创" },
  { re: /ledger|quota|token|archive|weekly/i, title: "账本归档" },
  { re: /clean|ops|maintain/i, title: "运维治理" },
  { re: /test|qa|probe|bench/i, title: "验证测试" },
  { re: /doc|write|note|summary/i, title: "文档撰稿" },
];

const DISTINCT_ROLE_FALLBACKS = [
  "核心研发",
  "方案主创",
  "模块研发",
  "专项设计",
  "系统校核",
  "联调专员",
  "视觉专员",
  "交互专员",
  "管线专员",
  "数据专员",
  "质检专员",
  "动效专员",
  "版式专员",
  "文档专员",
  "性能专员",
  "架构专员",
  "重构专员",
  "验证专员",
  "策展专员",
  "巡航专员",
];

function claimUniqueTitle(candidates, usedTitles) {
  if (!usedTitles) return candidates[0] || "核心研发";
  for (const c of candidates) {
    const clean = cleanHumanText(c);
    if (clean && !usedTitles.has(clean)) {
      usedTitles.add(clean);
      return clean;
    }
  }
  for (const fb of DISTINCT_ROLE_FALLBACKS) {
    if (!usedTitles.has(fb)) {
      usedTitles.add(fb);
      return fb;
    }
  }
  const base = cleanHumanText(candidates[0] || "研发专员").slice(0, 3);
  for (let i = 2; i <= 40; i++) {
    const numbered = `${base}${i}`;
    if (!usedTitles.has(numbered)) {
      usedTitles.add(numbered);
      return numbered;
    }
  }
  return candidates[0] || "核心研发";
}

export function humanizeRoleTitle(member, usedTitles = null) {
  if (!member) return "核心研发";
  const name = String(member.name || member.id || "").trim();
  const role = String(member.role || "").toLowerCase();
  const task = String(member.task || "");
  const model = String(member.model || "");
  const titleZh = cleanHumanText(member.titleZh || "");

  if (role === "coordinator" || name === "coordinator") {
    return claimUniqueTitle(["主控统筹"], usedTitles);
  }

  const candidates = [];
  const push = (t) => {
    const c = cleanHumanText(t);
    if (c && !candidates.includes(c)) candidates.push(c);
  };

  // Alpha / Beta numbered designers
  const alphaNum = name.match(/^alpha[-_]d(\d+)$/i);
  if (alphaNum) {
    const idx = Math.max(0, Number.parseInt(alphaNum[1], 10) - 1);
    push(SERIES_ALPHA_ROLES[idx % SERIES_ALPHA_ROLES.length]);
  }
  const betaNum = name.match(/^beta[-_]d(\d+)$/i);
  if (betaNum) {
    const idx = Math.max(0, Number.parseInt(betaNum[1], 10) - 1);
    push(SERIES_BETA_ROLES[idx % SERIES_BETA_ROLES.length]);
  }

  // Exact handle rules
  for (const r of EXACT_HANDLE_ROLES) {
    if (r.re.test(name)) push(r.title);
  }

  // Semantic rules on handle first, then task
  for (const r of SEMANTIC_ROLE_RULES) {
    if (r.re.test(name)) push(r.title);
  }
  for (const r of SEMANTIC_ROLE_RULES) {
    if (r.re.test(task)) push(r.title);
  }

  // Fallback to cleaned titleZh if it's non-generic and bee-free
  if (
    titleZh &&
    titleZh.length >= 2 &&
    titleZh.length <= 5 &&
    !/^(?:协作专员|研发专员|方案主创|专项协作|模块研发|系统构建)$/.test(titleZh) &&
    !/^[零一二三四五六七八九]{2}专员$/.test(titleZh)
  ) {
    push(titleZh);
  }

  // Model hint fallback
  if (/opus|claude/i.test(model)) push("架构顾问");
  if (/astra|sol|codex/i.test(model)) push("外审专员");
  if (/hydrogen/i.test(model)) push("敏捷探针");

  for (const fb of DISTINCT_ROLE_FALLBACKS) push(fb);
  return claimUniqueTitle(candidates, usedTitles);
}

/* ==================== 2. SESSION TITLE & MISSION GOAL ==================== */
const ENGLISH_PHRASE_DICT = [
  [/\bUnified\s+\/designer\b/gi, "统一 /designer 设计技能"],
  [/\b\/designer\s+v3\b/gi, "/designer v3 技能体系"],
  [/\b100x\s+Zero-AI-Flavor\s+Designer\s+Upgrade\b/gi, "/designer 零AI味深度升级"],
  [/\b50\+\s+5-Star\s+Curation\b/gi, "50+ 五分人工素材精选"],
  [/\b60\+\s+(?:verified\s+)?5\/5-star\s+human-artist\s+(?:assets|references|works)\b/gi, "60+ 件五分真人高审美作品"],
  [/\bOlympic-Craft\s+Emblem\s*&\s*Dual-Flag\s+Competition\b/gi, "奥林匹克徽章与双旗视觉竞标"],
  [/\bMultimodal\s+Capture\s+to\s+Notebook\s+Pipeline\b/gi, "多模态采集与 Notebook 归档管线"],
  [/\bOrb\s+Weekly\s+Quota\s+Only\b/gi, "Orb 周额度监控看板"],
  [/\bMA\s+v3\s+Orb\s+Restore\b/gi, "MA v3 Orb 恢复与联调"],
  [/\bBJTU\s+Campus\s+Wi-Fi\s+RF\s*&\s*Proxy\s+Diagnostics\b/gi, "校园网 Wi-Fi 射频与代理诊断"],
  [/\bTastePrint\s+LifeHack\s+Sprint\b/gi, "TastePrint 交互工艺冲刺"],
  [/\bBooster\s+S2\s+v9\.3\s+Zero-Blunder\s+Edition\b/gi, "Booster S2 v9.3 零失误三方核验"],
  [/\bR34\s+Next-Stage\s+4-Domain\s+Broad\s+Material\s+Harvest\b/gi, "R34 四领域审美素材广域采集"],
  [/\bGallery\s+v2\b/gi, "画廊工作台 v2"],
  [/\bfix\s+library\s+gaps\b/gi, "无损修复审美素材库缺口"],
  [/\bupgrade\s+Gallery\s+v2\b/gi, "升级画廊工作台 v2"],
  [/\bCreate\s+unified\s+\/designer\b/gi, "构建统一 /designer 设计技能"],
  [/\bDistill\s+every\s+library\s+asset,?\s+author,?\s+and\s+toolchain\s+into\s+\/designer\s+v3\.?/gi, "蒸馏沉淀素材库全部作品、作者与工具链至 /designer v3"],
  [/\bShip\s+Swarm\s+Studio\s+v6(?:\.\d+)?\b/gi, "交付群聊看板 Swarm Studio v6"],
  [/\bBuild\s+Monet\s+Atelier\s+UI\b/gi, "构建莫奈棉浆画案界面"],
  [/\bReview\s+architecture\b/gi, "审查系统架构与规范"],
  [/\bLibrary\s+Forensics\b/gi, "素材库溯源审计"],
  [/\b5-Star\s+Curation\b/gi, "五分精品策展"],
  [/\bMulti-Family\s+Architecture\b/gi, "跨模型族架构设计"],
  [/\bNon-destructive\b/gi, "无损"],
  [/\bIndependent\s+verification\b/gi, "独立终审复核"],
  [/\bFinal\s+independent\s+verification\b/gi, "最终独立复核"],
  [/\bDOM\s+geometry\b/gi, "DOM 几何校验"],
  [/\bplaceholder\s+wrapping\b/gi, "占位符换行"],
  [/\bplaceholder\b/gi, "输入框占位符"],
  [/\bsurgical\s+(?:fixes|refinements|patches)\b/gi, "精准修复"],
  [/\bedge-case\s+patches\b/gi, "边缘场景补丁"],
  [/\bUnit\s*&\s*Integration\s+Suites?\b/gi, "单测与集成测试套件"],
  [/\bPlaywright\s+download\s+test\b/gi, "Playwright 导出下载测试"],
  [/\bAI[- ]flavor\b/gi, "AI 味"],
  [/\bCONTRACT\.md\b/g, "技术契约"],
  [/\btoolchains?\b/gi, "工具链"],
  [/\bauthors?\b/gi, "原作者"],
  [/\bdirections?\b/gi, "进化方向"],
  [/\bgates?\b/gi, "质量门禁"],
  [/\bthreads?\b/gi, "协作产线"],
  [/\btracks?\b/gi, "条产线"],
];

function applyDictionaryTranslation(text) {
  let s = cleanHumanText(text);
  for (const [re, rep] of ENGLISH_PHRASE_DICT) {
    s = s.replace(re, rep);
  }
  return s.replace(/\s+/g, " ").trim();
}

export function humanizeSessionTitle(snapshotOrTitle) {
  let raw = "";
  if (typeof snapshotOrTitle === "string") {
    raw = snapshotOrTitle;
  } else if (snapshotOrTitle && typeof snapshotOrTitle === "object") {
    // Prefer full `title` over potentially mid-word chopped `displayTitle`!
    raw = snapshotOrTitle.title || snapshotOrTitle.displayTitle || snapshotOrTitle.capsuleTitle || "";
  }
  raw = cleanHumanText(raw).replace(/\s*\(Swarm[^)]*\)/gi, "").trim();
  if (!raw) return "协作画案";

  // High-signal Chinese titles: trim gracefully at clean clause boundaries without chopping mid-word
  if (/Ultramode\s+\/designer\s+100×?\s+零AI味/i.test(raw)) {
    return "/designer 零AI味升级与素材深挖";
  }
  if (/统一\s*\/designer\s*技能构建/.test(raw)) {
    return "统一 /designer 技能构建";
  }
  if (/方案B\s*macOS纯净画布/i.test(raw)) {
    return "方案B macOS纯净画布与头像合入";
  }
  if (/Stage\s+A.*Stage\s+B.*协同锻造/i.test(raw)) {
    return "Stage A/B 协同锻造与审查";
  }

  let translated = applyDictionaryTranslation(raw);
  // Strip parenthetical English suffixes like "(Alpha 5 + Beta 5 + MA)"
  translated = translated
    .replace(/\s*\((?:Alpha\s+\d+[^)]*|Swarm[^)]*)\)/gi, "")
    .replace(/\s*—\s*3-Way\s+Cross-Verified/i, "")
    .replace(/:\s*Interactive\s+Craft.*$/i, "")
    .replace(/\s+to\s+Google\s+Drive$/i, "")
    .replace(/,\s*Blockers\s*&\s*Multisim$/i, "与 Multisim 联调")
    .trim();

  if (cjkRatio(translated) >= 0.3) {
    if (visualUnits(translated) <= 18) return translated;
    // Split on primary conjunction or delimiter cleanly
    const parts = translated.split(/\s*(?:[:：—–|｜+]|与(?=\s*\d)|,\s*)\s*/).filter(Boolean);
    if (parts[0] && visualUnits(parts[0]) >= 5 && visualUnits(parts[0]) <= 18) {
      return parts[0].trim();
    }
    return trimOnBoundary(translated, 20);
  }

  // Pure English fallback
  const wordMap = {
    create: "构建",
    build: "构建",
    fix: "修复",
    upgrade: "升级",
    audit: "审计",
    review: "审查",
    test: "测试",
    verify: "验证",
    design: "设计",
    skill: "技能",
    studio: "工作室",
    swarm: "协作",
    pipeline: "管线",
    dashboard: "看板",
    workbench: "工作台",
    library: "素材库",
    refactor: "重构",
    migration: "迁移",
    synthetic: "合成",
    integration: "集成",
    suite: "套件",
    full: "全套",
  };
  const words = translated.split(/[\s:–—-]+/).filter(Boolean);
  const mapped = [];
  for (const w of words) {
    const lw = w.toLowerCase().replace(/[^a-z0-9/.-]/g, "");
    if (wordMap[lw]) {
      mapped.push(wordMap[lw]);
    } else if (/^\/?[a-z0-9][a-z0-9._/-]{0,12}$/i.test(w) && !/^(?:the|and|for|with|from|into|of|to|on|in|a|an|only)$/i.test(lw)) {
      mapped.push(w);
    }
    if (mapped.length >= 6) break;
  }
  const joined = cleanHumanText(mapped.join(" "));
  return joined || cleanHumanText(trimOnBoundary(translated, 22)) || "协作画案";
}

export function humanizeGoal(snapshot) {
  if (!snapshot || typeof snapshot !== "object") {
    return "等待启动团队协作会话，开启后将自动同步分工与中文进度";
  }
  const goalObj = snapshot.goal && typeof snapshot.goal === "object" ? snapshot.goal : null;
  const line = cleanHumanText((goalObj && goalObj.line) || "");
  const gTitle = cleanHumanText((goalObj && goalObj.title) || "");
  const sTitle = cleanHumanText(snapshot.title || "");

  // Priority 1: Already Chinese goal line
  if (line && cjkRatio(line) >= 0.38) {
    return trimOnBoundary(line, 68);
  }

  const combined = `${gTitle} ${line} ${sTitle}`.trim();

  // High-clarity domain goals
  if (/100x.*Zero-AI-Flavor|Distill every library asset/i.test(combined)) {
    return "蒸馏沉淀素材库全部作品、作者与工具链至 /designer v3，深挖 50+ 五分真人高审美素材，彻底去除 AI 味";
  }
  if (/Create unified \/designer.*fix library gaps.*Gallery v2/i.test(combined)) {
    return "构建统一 /designer 设计技能，无损修复审美素材库并升级画廊工作台";
  }
  if (/Olympic-Craft|24-Agent Province-Wide EVA & Emblem Studio/i.test(combined)) {
    return "开展东方青花、现代奥林匹克与外部专家三工作室并行竞标，交付全套高分团徽、印章与双旗方案";
  }
  if (/Orb Weekly Quota Only/i.test(combined)) {
    return "聚焦桌面 Orb 周额度可视化与账号手动切换，清理旧版员工监控并完成全量回归验收";
  }
  if (/Multimodal Capture to Notebook/i.test(combined)) {
    return "打通外部多模态内容采集、视觉解析与 Notebook 知识库自动归档管线";
  }
  if (/MA v3 Orb Restore/i.test(combined)) {
    return "恢复 Orb 原生额度面板与手工切号能力，打通 Multisim 联调并封堵旧派工入口";
  }
  if (/BJTU Campus Wi-Fi/i.test(combined)) {
    return "诊断校园网 Wi-Fi 射频信号与代理链路瓶颈，输出可执行的网络稳态调优方案";
  }
  if (/TastePrint LifeHack Sprint/i.test(combined)) {
    return "推进 TastePrint 交互工艺、整全提示词编译与竞赛级离线展示包冲刺交付";
  }

  // General English goal translation
  const source = line || gTitle || sTitle;
  if (!source) return "协同推进本轮团队研发、审查与高质量交付";
  const translated = applyDictionaryTranslation(source);
  if (cjkRatio(translated) >= 0.35) {
    return trimOnBoundary(translated, 68);
  }
  const cleanTitle = humanizeSessionTitle(snapshot);
  return `围绕「${cleanTitle}」开展多角色并行研发、交叉复核与高质量交付`;
}

/* ==================== 3. DEPARTMENT / THREAD CAPTIONS (100% CHINESE, NEVER TRUNCATED ENGLISH) ==================== */
export function humanizeDeptTitle(rawTitle, members = [], idx = 0) {
  const raw = cleanHumanText(String(rawTitle || "").replace(/^Line\s+[A-Z0-9]+\s*[·:：-]\s*/i, ""));

  if (/alpha/i.test(raw)) return "Alpha 东方视觉";
  if (/beta/i.test(raw)) return "Beta 现代设计";
  if (/\bma\b|外部特遣|外部专家/i.test(raw)) return "MA 外部特遣";
  if (/Library Forensics|5-Star Curation/i.test(raw)) return "素材溯源与五分策展";
  if (/Multi-Family Architecture|Gates/i.test(raw)) return "跨族架构与门禁审查";
  if (/Unified \/desig/i.test(raw)) return "技能核心与规范构建";
  if (/Non-destructiv|library/i.test(raw)) return "素材库无损修复";
  if (/Gallery/i.test(raw)) return "画廊工作台升级";
  if (/Province-Wide EVA PPT/i.test(raw)) return "省域演示方案组";
  if (/Zero-AI Emblem/i.test(raw)) return "徽章印章与团旗组";

  // Already clean Chinese?
  if (raw && cjkRatio(raw) >= 0.5 && raw.length >= 3 && raw.length <= 14) {
    return raw.replace(/[部席]$/, "").trim();
  }

  // Derive semantically from member list!
  const names = (members || []).map((m) => String(m.name || "").toLowerCase()).join(" ");
  const hasWorking = (members || []).some((m) => m.status === "working");
  const allCompleted = (members || []).length > 0 && (members || []).every((m) => m.status === "completed");

  if (/alpha-/.test(names)) return "Alpha 东方视觉";
  if (/beta-/.test(names)) return "Beta 现代设计";
  if (/relay|astra|sol|dsh|pi/.test(names) && !/designer|gallery/.test(names)) return "外部协作与门禁";
  if (hasWorking && /curator|explorer|architect-2|hydrogen/.test(names)) return "本轮攻坚与策展";
  if (/designer-skill|gallery-workbench|library-healer/.test(names)) return "核心研发与修复";
  if (/inventory|taste-portrait|opus-architect|verifier/.test(names)) return "架构调研与终审";
  if (allCompleted && idx > 0) return idx === 1 ? "架构调研与终审" : "前期交付专员组";

  const defaults = ["核心研发与修复", "架构调研与终审", "专项协作与验证"];
  return defaults[idx % defaults.length];
}

/* ==================== 4. EVIDENCE-BACKED METRICS CHIPS (MAX 3, ZERO FABRICATION) ==================== */
export function extractMetricsChips(rawText) {
  const raw = String(rawText || "");
  if (!raw.trim()) return [];
  const chips = [];
  const push = (label, tone = "neutral") => {
    const clean = cleanHumanText(label);
    if (!clean || chips.some((c) => c.label === clean)) return;
    chips.push({ label: clean, tone });
  };

  // Specific test suites (strictly require pass evidence and n === m for green sage tone!)
  const skillTest = raw.match(/test_designer_skill\.py[^\n]{0,40}?(\d+)\s*\/\s*(\d+)\s*(ok|pass(?:ed)?|通过|fail(?:ed)?)/i);
  if (skillTest) {
    const ok = Number(skillTest[1]) === Number(skillTest[2]) && Number(skillTest[2]) > 0 && !/fail/i.test(skillTest[3]);
    push(`${skillTest[1]}/${skillTest[2]} 技能测试`, ok ? "sage" : "coral");
  }

  const galleryTest = raw.match(/test_gallery\.py[^\n]{0,40}?(\d+)\s*\/\s*(\d+)\s*(ok|pass(?:ed)?|通过|fail(?:ed)?)/i);
  if (galleryTest) {
    const ok = Number(galleryTest[1]) === Number(galleryTest[2]) && Number(galleryTest[2]) > 0 && !/fail/i.test(galleryTest[3]);
    push(`${galleryTest[1]}/${galleryTest[2]} 画廊测试`, ok ? "sage" : "coral");
  }

  // Generic n/n passed tests if specific ones didn't cover (require n === m > 0 for pass)
  if (chips.length < 2) {
    const genericRatio = raw.match(/\b(\d{1,3})\s*\/\s*(\d{1,3})\s*(?:passed|ok|accepted|spot-checked|全员通关|过审)/i);
    if (genericRatio && Number(genericRatio[1]) === Number(genericRatio[2]) && Number(genericRatio[2]) > 0) {
      const ctx = genericRatio[0].toLowerCase();
      const suffix = ctx.includes("spot-checked") ? "核验一致" : ctx.includes("accepted") || ctx.includes("过审") ? "高分过审" : "测试通过";
      push(`${genericRatio[1]}/${genericRatio[2]} ${suffix}`, "sage");
    }
  }

  // All N tracks PASS / studios complete (require explicit pass/complete evidence without rejection!)
  const tracksPass = raw.match(/(?:(?:100%\s*PASS|PASS|accepted|complete(?:d)?|verified)[^\n]{0,36}(?:all\s+(\d+)\s+(?:tracks|competing\s+studios))|(?:all\s+(\d+)\s+(?:tracks|competing\s+studios))[^\n]{0,36}(?:PASS|accepted|complete(?:d)?|verified)|全部\s*(\d+)\s*(?:条产线(?:全部|100%)?通过|个工作室(?:全部)?收官))/i);
  if (tracksPass && !/\[rejected\]|VERDICT:\s*(?:REWORK|BLOCK)/i.test(raw)) {
    const n = tracksPass[1] || tracksPass[2] || tracksPass[3];
    const isStudio = /studio|工作室/i.test(tracksPass[0]);
    push(isStudio ? `${n} 工作室收官` : `${n} 条产线全过`, "sage");
  }

  // Astra Max / VERDICT
  if (/Astra\s+Max[\s\S]{0,80}VERDICT:\s*PASS/i.test(raw)) {
    push("Astra Max 通过", "sage");
  } else if (/VERDICT:\s*PASS\b/i.test(raw)) {
    push("终审通过", "sage");
  } else if (/VERDICT:\s*REWORK\b/i.test(raw)) {
    push("要求返工", "coral");
  } else if (/VERDICT:\s*BLOCK\b/i.test(raw)) {
    push("门禁拦截", "coral");
  } else if (/\[rejected\]/i.test(raw)) {
    push("拦截 1 项待修", "coral");
  }

  // Zero violations / findings / blockers / clip / skipped (guard against describing loopholes in old gates!)
  const isLoopholeContext = /\b(?:loophole|pass\s+with\s+0\s+violations|structural\s+gaps|misses\s+chinese)\b/i.test(raw);
  if (!isLoopholeContext && (/\b0\s+violations?\b|零违规/i.test(raw))) push("0 项违规", "sage");
  if (!isLoopholeContext && (/\b0\s+(?:findings?|issues?|blockers?)\b|zero\s+blockers/i.test(raw))) push("0 项问题", "sage");
  if (/\b0\s+clip\b|zero\s+clipping/i.test(raw)) push("0 处裁切", "sage");
  if (/\b0\s+skipped\b/i.test(raw)) push("0 项跳过", "sage");
  if (/\b0\s+parse\s+errors?\b/i.test(raw)) push("0 解析报错", "sage");

  // Library forensics & 5-star curation counts
  const worksM = raw.match(/\b([\d,]{3,6})\s+unique\s+work\s+URLs/i);
  if (worksM) push(`${worksM[1]} 件作品`, "cerulean");
  const authorsM = raw.match(/\b(\d{2,5})\s+unique\s+authors?/i);
  if (authorsM) push(`${authorsM[1]} 位作者`, "cerulean");
  const deliveredWorksM = raw.match(/Delivered\s+(\d+)\s+verified\s+5\/5-star/i);
  if (deliveredWorksM) push(`${deliveredWorksM[1]} 件五分素材`, "sage");
  const clustersM = raw.match(/across\s+(\d+)\s+aesthetic\s+clusters/i);
  if (clustersM) push(`${clustersM[1]} 大审美簇`, "cerulean");
  const flagshipM = raw.match(/\+\s*(\d+)\s+R\d+\s+flagship/i);
  if (flagshipM) push(`${flagshipM[1]} 件旗舰`, "amber");

  // Ratings like 4.81–4.94/5 or 4.88/5
  const ratingRange = raw.match(/(\d\.\d{1,2})\s*[–-]\s*(\d\.\d{1,2})\s*\/\s*5/);
  if (ratingRange) {
    push(`评分 ${ratingRange[1]}–${ratingRange[2]}★`, "amber");
  } else {
    const singleRating = raw.match(/\b([45]\.\d{1,2})\s*\/\s*5\b/);
    if (singleRating) push(`评分 ${singleRating[1]}★`, "amber");
  }

  // Counted surgical fixes (A1, A2, ...)
  if (chips.length < 3) {
    const aCodes = raw.match(/\bA\d{1,2}\b/g);
    if (aCodes) {
      const uniq = new Set(aCodes);
      if (uniq.size >= 2) push(`${uniq.size} 项修复`, "cerulean");
    } else {
      const fixNum = raw.match(/\b(?:all\s+)?(\d+)\s+(?:surgical\s+refinements|fixes|patches|项精修|项外科)/i);
      if (fixNum) push(`${fixNum[1]} 项精修`, "cerulean");
    }
  }

  // Timeout indicator
  const timeoutMatch = raw.match(/timed?\s*out(?:\s+after\s+(\d+(?:\.\d+)?)s|\s*（(\d+)s）)?/i);
  if (timeoutMatch) {
    const sec = timeoutMatch[1] || timeoutMatch[2];
    push(sec ? `超时 ${Math.round(Number(sec))}s` : "执行超时", "coral");
  }

  return chips.slice(0, 3);
}

/* ==================== 5. MEMBER RESPONSIBILITY SCOPE (EVERY MEMBER HAS SPECIFIC CHINESE SCOPE) ==================== */
function findBriefForMember(memberName, boardPosts) {
  if (!memberName || !Array.isArray(boardPosts)) return null;
  for (let i = boardPosts.length - 1; i >= 0; i--) {
    const p = boardPosts[i];
    if (!p) continue;
    const raw = String(p.fullText || p.text || "").trim();
    if (p.kind === "brief" || new RegExp(`^@${memberName}(?![a-zA-Z0-9_-])\\s+(?:You are|\\[task\\])`, "i").test(raw)) {
      if (raw.startsWith(`@${memberName}`) || (Array.isArray(p.mentions) && p.mentions[0] === memberName)) {
        return raw;
      }
    }
  }
  return null;
}

export function humanizeTaskScope(member, boardPosts = []) {
  if (!member) return "参与当前协作任务与交付验证";
  const name = String(member.name || member.id || "").trim();
  const role = String(member.role || "").toLowerCase();
  const rawTask = cleanHumanText(member.task || "");
  const lastPost = String(member.lastPost || "");
  const filesStr = (Array.isArray(member.files) ? member.files : [])
    .map((f) => (typeof f === "string" ? f : f && (f.name || f.path) || ""))
    .join(" ");

  if (role === "coordinator" || name === "coordinator") {
    return "统筹全员任务拆解与分工节奏，把控交叉复核、返工收口与最终拍板";
  }
  if (MONITOR_RE.test(name)) {
    return "后台静默值守监控团队响应节奏，仅在任务停滞超时时发帖唤醒";
  }

  // Priority 1: Already-Chinese explicit task
  if (rawTask && cjkRatio(rawTask) >= 0.4 && rawTask.length >= 6) {
    return trimOnBoundary(stripMarkdownAndPaths(rawTask), 54);
  }

  // Exact handle matches ALWAYS take priority over content matches!
  if (/^curator[-_]hunter$/i.test(name)) {
    return "多平台深挖并精选 60+ 件五分真人设计师作品，沉淀作者溯源与工具链清单";
  }
  if (/^neon[-_]explorer$/i.test(name)) {
    return "全量提取素材库外链并溯源原作者与制作工具链，提出 3 条正交升级方向";
  }
  if (/^opus[-_]architect-2$/i.test(name)) {
    return "深度诊断 /designer 残余 AI 味根因，冻结技术契约并牵头跨模型族评审";
  }
  if (/^hydrogen[-_]relay$/i.test(name)) {
    return "调度外部 Codex 6.2 Sol 基线诊断与 Astra Max 独立终审门禁";
  }
  if (/^designer[-_]skill$/i.test(name)) {
    return "构建统一 /designer 技能入口、DOM 几何校验门禁与精简角色卡";
  }
  if (/^gallery[-_]workbench$/i.test(name)) {
    return "升级审美画廊工作台 v2，完善中文检索、素材导出与自动化回归测试";
  }
  if (/^library[-_]healer$/i.test(name)) {
    return "无损修复审美素材库索引缺口与风格配方映射，补全资产元数据";
  }
  if (/^opus[-_]verifier$/i.test(name) || /^verifier$/i.test(name)) {
    return "独立复核全部研发产线，执行实机截图验收、单测复跑与终审放行";
  }
  if (/^neon[-_]inventory$/i.test(name)) {
    return "全量只读盘点审美素材库各轮次资产与缺口，产出统计脚本与盘点台账";
  }
  if (/^neon[-_]taste[-_]portrait$/i.test(name)) {
    return "提炼用户历次审美反馈与偏好 DNA，沉淀个人审美画像与结构化台账";
  }
  if (/^opus[-_]architect$/i.test(name)) {
    return "剖析角色卡与运行链路 AI 味根因，设计统一 /designer 技能顶层架构";
  }
  if (/^alpha[-_]lead/i.test(name)) {
    return "统领东方青花器物视觉工作室，制定共享美学宪法并把关 4 套团徽与双旗终审";
  }
  if (/^beta[-_]lead/i.test(name)) {
    return "统领现代奥林匹克图形工作室，制定动势美学规范并把关 4 套竞标方案终审";
  }
  if (/^alpha[-_]d(\d+)$/i.test(name)) {
    const n = name.match(/(\d+)$/)[1];
    return `主创东方青花工作室方案 A${n}，交付纯矢量团徽、35mm 印章、双旗与展板`;
  }
  if (/^beta[-_]d(\d+)$/i.test(name)) {
    const n = name.match(/(\d+)$/)[1];
    return `主创现代奥林匹克工作室方案 B${n}，交付纯矢量团徽、印章、双旗与 1:1 复检`;
  }
  if (/relay[-_]astra|astra[-_]relay/i.test(name)) {
    return "调度外部 Astra Max 执行高强度独立审查、视觉终审与极限攻坚";
  }
  if (/relay[-_](?:lead[-_])?sol/i.test(name)) {
    return "调度外部 Codex 6.2 Sol 攻坚高复杂度工程模块、单测修复与构建验证";
  }
  if (/relay[-_]dsh/i.test(name)) {
    return "通过外部 DSH 引擎执行专项排查、代码分析与并行验证任务";
  }
  if (/relay[-_]pi/i.test(name)) {
    return "通过外部 Pi 引擎执行快速只读核查与交叉对照验证";
  }
  if (/config[-_]gdrive[-_]auditor/i.test(name)) {
    return "盘点本地与云端陈旧配置及文档清单，梳理退役与保留边界";
  }
  if (/ops[-_]cleaner/i.test(name)) {
    return "在独立 worktree 中清理退役代码与冗余脚本，确保迁移干净可逆";
  }
  if (/arch[-_]neon|arch[-_]opus/i.test(name)) {
    return "执行跨模型家族架构交叉评议，核验核心设计决策与边界隐患";
  }
  if (/^macos[-_]live[-_]verifier$/i.test(name)) {
    return "执行单测套件与实机 @2x 像素级视觉终审门禁，确保零溢出零缺陷";
  }
  if (/^macos[-_]chibi[-_]shipper$/i.test(name)) {
    return "负责方案 B 纯净画布与小角色头像集成合入、单文件打包与热重载验证";
  }
  if (/^minimal[-_]macos$/i.test(name)) {
    return "主创 macOS 极简原生画布方案与多端响应式视觉排版";
  }
  if (/^minimal[-_]grok$/i.test(name)) {
    return "主创高密度极简对话画布竞品方案与流式排版原型";
  }

  // Content-based scope fallback when handle is generic
  const briefText = findBriefForMember(name, boardPosts) || "";
  const ctx = `${name} ${rawTask} ${briefText.slice(0, 260)} ${lastPost.slice(0, 260)} ${filesStr}`;

  if (/Curate 60\+ verified 5\/5-star/i.test(ctx)) {
    return "多平台深挖并精选 60+ 件五分真人设计师作品，沉淀作者溯源与工具链清单";
  }
  if (/Extract all library links, trace authors/i.test(ctx)) {
    return "全量提取素材库外链并溯源原作者与制作工具链，提出 3 条正交升级方向";
  }
  if (/Diagnose AI-flavor gaps, freeze CONTRACT/i.test(ctx)) {
    return "深度诊断 /designer 残余 AI 味根因，冻结技术契约并牵头跨模型族评审";
  }
  if (/Dispatch external Codex 6\.2 Sol baseline/i.test(ctx)) {
    return "调度外部 Codex 6.2 Sol 基线诊断与 Astra Max 独立终审门禁";
  }
  if (/Build Monet Atelier UI/i.test(ctx)) {
    return "构建莫奈棉浆画案交互界面与组件排版";
  }
  if (/Review architecture/i.test(ctx)) {
    return "审查核心系统架构、契约一致性与边界风险";
  }

  // General English task translation
  if (rawTask) {
    const translated = applyDictionaryTranslation(stripMarkdownAndPaths(rawTask));
    if (cjkRatio(translated) >= 0.35) {
      return trimOnBoundary(translated, 52);
    }
    if (/build|implement|create|write|develop|code/i.test(rawTask)) {
      return `负责核心模块开发与自测交付（${trimOnBoundary(translated, 28)}）`;
    }
    if (/review|audit|verify|check|inspect|test/i.test(rawTask)) {
      return `负责独立审查与质量门禁核验（${trimOnBoundary(translated, 28)}）`;
    }
    if (/fix|patch|heal|repair|clean/i.test(rawTask)) {
      return `负责缺陷精准修复与回归验证（${trimOnBoundary(translated, 28)}）`;
    }
    if (/resume|finish|complete/i.test(rawTask)) {
      return `负责续跑收尾任务、测试核验与最终构建`;
    }
  }

  // Fallback by semantic role category
  if (/verif|audit|critic|review|gate/i.test(name)) return "负责独立复核产出质量、核验测试结果与把关放行";
  if (/architect|plan|design/i.test(name)) return "负责系统架构规划、接口契约冻结与疑难攻关指导";
  if (/explor|research|scout|curat/i.test(name)) return "负责前沿方案调研、素材深挖与多源证据汇总";
  if (/shipper|clean|ops/i.test(name)) return "负责产物集成打包、环境清理与最终上线前验收";
  if (/relay|astra|sol|dsh|pi/i.test(name)) return "负责外部异构引擎调度、结果回读与交叉验证";
  return "负责专项模块研发、自测验证与阶段成果交付";
}

/* ==================== 6. POST EVENT CLASSIFICATION & HUMAN CHINESE NARRATIVE ==================== */
const ACTION_META = {
  signoff: { label: "阶段收官", tone: "sage" },
  verify_pass: { label: "复核通过", tone: "sage" },
  reject: { label: "审查驳回", tone: "coral" },
  rework: { label: "指派返工", tone: "coral" },
  review: { label: "发起复核", tone: "amber" },
  dispatch: { label: "派发任务", tone: "cerulean" },
  deliver: { label: "提交成果", tone: "cerulean" },
  update: { label: "协同同步", tone: "muted" },
};

function classifyActionKind(post, raw) {
  const trimmed = String(raw || "").trim();
  const isCoord = post && post.agent === "coordinator";

  // Priority 0: Native Chinese protocol tags
  const protoMatch = trimmed.match(/^(?:@[a-zA-Z0-9_-]+\s+)*【(分工|进展|审查|收官)】/);
  if (protoMatch) {
    const tag = protoMatch[1];
    if (tag === "分工") return "dispatch";
    if (tag === "收官") return "signoff";
    if (tag === "审查") {
      if (/驳回|拦截|返工|未通过/.test(trimmed)) return "reject";
      if (/通过|放行|合入/.test(trimmed)) return "verify_pass";
      return "review";
    }
    return "deliver";
  }

  if (post && post.kind === "brief") return "dispatch";
  if (/^\[decision\]/i.test(trimmed)) return "dispatch";
  if (/^@[a-zA-Z0-9_-]+\s+(?:@[a-zA-Z0-9_-]+\s+)?(?:—\s*)?You are\b/i.test(trimmed)) return "dispatch";
  if (/^@[a-zA-Z0-9_-]+\s+\[(?:claim|task)\]/i.test(trimmed)) return "dispatch";

  if (/\[rejected\]/i.test(trimmed)) return "reject";
  if (/\[blocked\]|\[failed\]/i.test(trimmed) || (post && post.verdict === "BLOCK")) return "reject";
  if (/\bVERDICT:\s*(?:REWORK|BLOCK)\b/i.test(trimmed)) return "reject";

  if (/\[rework\]|\[prune\]|\[fix\]|\[redo\]/i.test(trimmed) || (post && post.verdict === "REWORK")) {
    return "rework";
  }

  if (
    /\[review(?:-request)?\]/i.test(trimmed) &&
    !/approved|100%\s*PASS|通过|zero blockers/i.test(trimmed)
  ) {
    return "review";
  }
  if (isCoord && /\bsign-off\s+on\b|\bCross-verify\b/i.test(trimmed)) return "review";

  if (
    (post && post.verdict === "PASS") ||
    /\[accepted\]/i.test(trimmed) ||
    /\b100%\s*PASS\b/i.test(trimmed) ||
    /\bVERDICT:\s*PASS\b/i.test(trimmed) ||
    /approved\s+with\s+zero\s+blockers/i.test(trimmed)
  ) {
    if (isCoord && /All\s+P7\s+edge-case|Final\s+summary|All\s+\d+\s+competing\s+studios|All\s+production\s+tracks/i.test(trimmed)) {
      return "signoff";
    }
    return "verify_pass";
  }

  if (
    isCoord &&
    (/\[done\]/i.test(trimmed) || /\bFinal\s+summary\b|\bAll\s+\d+\s+competing\s+studios\s+complete\b/i.test(trimmed))
  ) {
    return "signoff";
  }

  if (
    /\[(?:done|contract|report)\]/i.test(trimmed) ||
    /\b(?:Applied|Completed|Shipped|Wrote|Fixed|Pruned)\b/i.test(trimmed) ||
    /\bready\b/i.test(trimmed)
  ) {
    return "deliver";
  }

  return "update";
}

function resolveRoleLabel(handle, roleMap) {
  if (!handle || handle === "team" || handle === "all") return "";
  if (handle === "coordinator") return "主控统筹";
  if (roleMap && roleMap.has(handle)) return roleMap.get(handle);
  return humanizeRoleTitle({ name: handle });
}

function buildChineseNarrative(post, raw, actionKind, targetHandle, targetRoleZh, memberByName) {
  const trimmed = String(raw || "").trim();

  // Priority 0: Native Chinese protocol `【分工】` / `【进展】` / `【审查】` / `【收官】`
  const proto = trimmed.match(/^(?:@[a-zA-Z0-9_-]+\s+)*【(?:分工|进展|审查|收官)】\s*([^\n]+)/);
  if (proto && proto[1]) {
    const headline = cleanHumanText(stripMarkdownAndPaths(proto[1]));
    if (headline.length >= 4) {
      return {
        summary: trimOnBoundary(headline, 120),
        bubble: buildShortBubbleFromChinese(headline),
      };
    }
  }

  // Extract relay `- final:` first if present
  const relayFinal = extractRelayFinalSpeech(trimmed);
  const effectiveRaw = relayFinal || trimmed;

  // Clean body stripped of leading mentions, bracket tags, paths, and CLI lines
  const stripped = cleanHumanText(
    stripMarkdownAndPaths(
      effectiveRaw
        .replace(/^(?:@[a-zA-Z0-9_-]+\s+)+/, "")
        .replace(/^\*\*?\[(?:done|accepted|rejected|rework|review|review-request|verdict|blocked|failed|prune|contract|report|claim|task|fix|redo)\]\*\*?\s*/gi, "")
        .replace(/^\[(?:done|accepted|rejected|rework|review|review-request|verdict|blocked|failed|prune|contract|report|claim|task|fix|redo)\]\s*/gi, ""),
    ),
  );

  // Priority 1: Already-Chinese prose (>= 38% CJK ratio, and not just a raw `timed out` wrapper)
  if (
    cjkRatio(stripped) >= 0.38 &&
    !/^(?:Applied|Completed|Final independent|All P7|All 3|Cross-verified|Phase-\d+\s+prestudy)/i.test(stripped)
  ) {
    let prose = stripped
      .replace(/\b(?:gallery|scripts|recipes|rounds|docs|src|ui)\\[^\s,，。；:：)]+/gi, "画廊展板")
      .replace(/\s*[:：]\s*1(?:\.\s*.*)?$/u, "")
      .replace(/^方案\s*([A-Z]\d+)\s*·?\s*/, "方案 $1 ")
      .replace(/Pass\s*(\d+)\s*surgical\s+overhaul\s+complete/i, "已完成第 $1 轮精修重构")
      .replace(/\b1:1\s*inspected/i, "1:1 实检复核")
      .replace(/\s+/g, " ")
      .trim();
    prose = trimOnBoundary(prose, 118);
    return {
      summary: prose,
      bubble: buildShortBubbleFromChinese(prose),
    };
  }

  // Priority 2: High-precision semantic translation for known & general English /swarm events
  const tLabel = targetRoleZh || "对应专员";

  // 2A. Dispatch / Brief / Decision posts
  if (actionKind === "dispatch") {
    if (/^\[decision\]/i.test(trimmed)) {
      if (/CONTRACT\.md/i.test(trimmed)) {
        return {
          summary: `主控已拍板综合升级路线，请${tLabel}汇总素材溯源、Codex 基线诊断与预研结论冻结 CONTRACT.md v1 技术契约`,
          bubble: "拍板路线 冻结技术契约",
        };
      }
      return {
        summary: targetRoleZh ? `主控已拍板推进方案，指派${targetRoleZh}执行下一阶段核心契约与落地` : "主控已拍板技术方向并下发下一阶段执行指令",
        bubble: targetRoleZh ? `拍板方案 交由${targetRoleZh}` : "拍板方向 推进下阶段",
      };
    }
    const targetMember = targetHandle && memberByName ? memberByName.get(targetHandle) : null;
    const scope = targetMember
      ? humanizeTaskScope(targetMember, [post])
      : humanizeTaskScope({ name: targetHandle || "", task: stripped }, [post]);
    return {
      summary: targetRoleZh ? `已向${targetRoleZh}派发任务：${scope}` : `已派发新阶段任务：${scope}`,
      bubble: targetRoleZh ? `派工${targetRoleZh}启动` : "派发本轮协同任务",
    };
  }

  // 2B. Specific high-signal patterns from real swarms (and general equivalents!)
  if (/\[rejected\]/i.test(trimmed) && /100%\s*ACCEPTED/i.test(trimmed)) {
    const hasTextarea = /textarea|dom_geometry_runner|CJK/i.test(trimmed);
    return {
      summary: hasTextarea
        ? "画廊工作台（#51）与 11/11 技能测试已 100% 验收通过，但拦截了 1 处待修：DOM 几何校验器需修正中文多行输入框占位符换行判定，修复后复验"
        : "已验收通过主线交付物，但审查拦截了 1 处边界问题，已退回精准修复后复核",
      bubble: "通过画廊 拦截1项待修",
    };
  }

  if (/CJK\s*[^a-z]*textarea[^a-z]*\s*placeholder\s*wrapping\s*fix/i.test(trimmed)) {
    if (actionKind === "rework") {
      return {
        summary: `指派${tLabel}修复 1 处中文多行输入框占位符换行判定逻辑（忽略可自然换行的中文字符，仅检测不可断英文长词）`,
        bubble: "指派修中文多行框换行",
      };
    }
    return {
      summary: "已修复 DOM 几何检查器中中文多行输入框（textarea）的占位符换行校验逻辑，已提交独立终审复核",
      bubble: "修好中文多行框换行",
    };
  }

  if (/P1\s+Library\s+Forensics|extract_all_library_links/i.test(trimmed)) {
    const filesM = trimmed.match(/`?(\d+)`?\s+files\s+scanned/i);
    const worksM = trimmed.match(/`?([\d,]+)`?\s+unique\s+work\s+URLs/i);
    const authorsM = trimmed.match(/`?(\d+)`?\s+unique\s+authors?/i);
    const detail = filesM && worksM && authorsM
      ? `：扫描 ${filesM[1]} 份文件（零解析报错），提取 ${worksM[1]} 件独立作品外链与 ${authorsM[1]} 位原作者工具链`
      : "，产出全量素材外链台账与 3 条正交进化方向";
    return {
      summary: `已完成素材库全量溯源与 3 条方向验证${detail}`,
      bubble: worksM ? `溯源 ${worksM[1].replace(/,/g, "")} 作品与作者` : "素材库溯源与方向完成",
    };
  }

  if (/Delivered\s+\d+\s+verified\s+5\/5-star/i.test(trimmed)) {
    const numM = trimmed.match(/Delivered\s+(\d+)\s+verified/i);
    const clM = trimmed.match(/across\s+(\d+)\s+aesthetic\s+clusters/i);
    const flM = trimmed.match(/\+\s*(\d+)\s+R\d+\s+flagship/i);
    const n = numM ? numM[1] : "60+";
    const cl = clM ? `，覆盖 ${clM[1]} 大审美簇` : "";
    const fl = flM ? `与 ${flM[1]} 件旗舰样板` : "";
    return {
      summary: `已多平台精选交付 ${n} 件五分真人零AI味作品${cl}${fl}，全部完成原作者与工具链核验`,
      bubble: `精选 ${n} 件五分真人素材`,
    };
  }

  if (/Final\s+independent\s+verification\s+\*?\*?100%\s*PASS/i.test(trimmed)) {
    const skM = trimmed.match(/test_designer_skill\.py[^\n]*?(\d+\/\d+)/i);
    const glM = trimmed.match(/test_gallery\.py[^\n]*?(\d+\/\d+)/i);
    const suiteNote = skM && glM
      ? `，技能测试 ${skM[1]} 与画廊测试 ${glM[1]} 零跳过全绿`
      : "，自动化测试零跳过全绿";
    return {
      summary: `全部 3 条研发产线（素材修复、画廊工坊、技能架构）独立复核 100% 通过${suiteNote}`,
      bubble: "三线独立复核全通过",
    };
  }

  if (/Relay\s+lead-sol[\s\S]*?state:\s*succeeded/i.test(trimmed)) {
    const durM = trimmed.match(/duration_s:\s*(\d+)/i);
    const durNote = durM ? `（耗时 ${durM[1]}s）` : "";
    if (/subject-specific art direction/i.test(trimmed)) {
      return {
        summary: `Codex 6.2 Sol 基线诊断已完成${durNote}：指出当前技能仅拦截通用 AI 瑕疵，最大提升点在于强制绑定题材专属美术指导并做可验证校验`,
        bubble: "Sol 基线诊断已完成",
      };
    }
    return {
      summary: `Codex 6.2 Sol 外部诊断与审查已完成${durNote}，详细结论已落盘可供架构评审参考`,
      bubble: "外部 Sol 诊断已完成",
    };
  }

  if (/Phase-\d+\s+prestudy\s+written|Top\s+\d+\s+Structural\s+Gaps/i.test(trimmed)) {
    const gapM = trimmed.match(/Top\s+(\d+)\s+Structural\s+Gaps/i);
    const n = gapM ? gapM[1] : "多";
    return {
      summary: `已完成 12 份 /designer 技能文件与基准图板的只读预研，锁定 ${n} 项核心 AI 味结构性漏洞（零圆角后台框、硬编码首轮模板与文案自夸漏检等）`,
      bubble: `预研锁定 ${n} 项结构漏洞`,
    };
  }

  if (/All\s+P7\s+edge-case\s+patches/i.test(trimmed)) {
    return {
      summary: "全部边缘场景补丁已通过静态检查（0 项违规）、11/11 技能单测、21/21 画廊单测与 Astra Max 独立终审（0 项问题）",
      bubble: "全线终审通过 0 遗留",
    };
  }

  if (/Phase-2\s+build\s+verified\s+by\s+opus-verifier/i.test(trimmed)) {
    return {
      summary: "二期构建已获独立终审全线放行，已生成交付走查报告并将边缘收口项同步给用户确认",
      bubble: "二期终审放行已同步",
    };
  }

  if (/Completed\s+#47\s*&\s*#50\s*rework|placeholder="搜编号或原话"/i.test(trimmed)) {
    if (actionKind === "rework") {
      return {
        summary: `指派${tLabel}确认画廊搜索框占位文案「搜编号或原话」零裁切落盘，并补齐 Playwright 导出下载自动化回归测试`,
        bubble: "指派修搜索框与下载测",
      };
    }
    return {
      summary: "已完成画廊搜索框占位符零裁切修复（「搜编号或原话」），并补齐 Playwright 导出下载测试与回归验证",
      bubble: "画廊搜索与下载测全过",
    };
  }

  if (/Completed\s+#48\s*\(`?placeholder_clip`?\s*hardening\)/i.test(trimmed)) {
    return {
      summary: "已加固 DOM 几何检查器的占位符裁切检测，并全部修完 Astra 复核提出的 4 项优先级问题",
      bubble: "加固几何检查与4项修复",
    };
  }

  if (/Completed\s+all\s+rework\s+items\s+from\s+#37/i.test(trimmed)) {
    return {
      summary: "已完成审美素材库与风格配方的全部返工精修项（覆盖配方映射与索引完整性校核）",
      bubble: "审美库与配方修复完成",
    };
  }

  if (/Completed\s+Cycle-2\s+surgical\s+fixes/i.test(trimmed)) {
    if (/audit_library/i.test(trimmed)) {
      return {
        summary: "已完成素材盘点脚本的第二轮精准修复（补齐源目录只读基线校验与统计台账），脚本零报错通过",
        bubble: "素材盘点二轮修复完成",
      };
    }
    if (/extract_feedback/i.test(trimmed)) {
      return {
        summary: "已完成审美反馈提取脚本与用户画像台账的第二轮精准修复，全部程序化断言通过",
        bubble: "审美画像二轮修复完成",
      };
    }
    if (/count_role_cards|role-card/i.test(trimmed)) {
      return {
        summary: "已完成角色卡字数统计脚本与技能架构诊断书的第二轮精准修复，全部核验指标对齐",
        bubble: "架构诊断二轮修复完成",
      };
    }
    return {
      summary: "已完成第二轮评审提出的全部精准修复项，并通过脚本复跑核验",
      bubble: "二轮精准修复已通过",
    };
  }

  if (/Completed\s+read-only\s+aesthetic\s+library\s+audit/i.test(trimmed)) {
    return {
      summary: "已完成 R27–R39 审美素材库只读全量盘点与缺口审计，产出统计 JSON 与盘点报告（脚本零报错）",
      bubble: "素材库盘点与审计完成",
    };
  }

  if (/Completed\s+read-only\s+User\s+Aesthetic\s+DNA/i.test(trimmed)) {
    return {
      summary: "已完成用户审美 DNA 提取与统一审美画像合成，沉淀完整反馈台账与可执行偏好准则",
      bubble: "审美画像与台账完成",
    };
  }

  if (/Completed\s+read-only\s+runtime\s+chain\s+dissection/i.test(trimmed)) {
    return {
      summary: "已完成全部角色卡的运行时链路剖析与 AI 味根因诊断，提出统一 /designer 技能架构蓝图",
      bubble: "角色卡架构诊断完成",
    };
  }

  if (/Cross-verified\s+#5/i.test(trimmed)) {
    return {
      summary: "已完成盘点报告、审美画像与外部 Codex 审计的三方交叉核验（25/25 抽检行号与统计总数完全一致）",
      bubble: "三方交叉核验 25/25 一致",
    };
  }

  if (/Pruned\s+R1\s+swallowed\s+exceptions/i.test(trimmed)) {
    return {
      summary: "已清除脚本中吞错的宽泛异常捕获，改为精准异常类型校验并复跑通过",
      bubble: "清除吞错异常复跑通过",
    };
  }

  if (/All\s+3\s+competing\s+studios\s+complete/i.test(trimmed)) {
    return {
      summary: "三大竞标工作室全部收官：东方工作室 4/4 高分过审（4.81–4.94/5），现代工作室 4/4 过审（4.76–4.91/5），外部专家组同步交付",
      bubble: "三工作室竞标全部收官",
    };
  }

  if (/All\s+(\d+)\s+surgical\s+refinements\s+from/i.test(trimmed)) {
    const n = trimmed.match(/All\s+(\d+)/i)[1];
    return {
      summary: `已按复核清单完成全部 ${n} 项精修重构，1:1 实检核验并重新导出全部交付文件`,
      bubble: `${n} 项精修 1:1 复检完成`,
    };
  }

  if (/All\s+3\s+tracks\s+independently\s+verified/i.test(trimmed)) {
    return {
      summary: "全部 3 条产线均已独立只读复核（含代码差异、红线审计与全量单测重跑，零跳过通过）",
      bubble: "三线独立复核零跳过",
    };
  }

  if (/All\s+production\s+tracks\s+installed\s+and\s+verified/i.test(trimmed)) {
    return {
      summary: "全部生产产线已完成安装落盘与全套自动化单测验证，正式交付收口",
      bubble: "全生产产线验收收口",
    };
  }

  if (/Final\s+summary\s+from\s+@coordinator/i.test(trimmed)) {
    return {
      summary: "主控已汇总本轮全部排查结论与验证结果，核心问题已解决并完成阶段收官",
      bubble: "本轮排查与修复收官",
    };
  }

  // Coordinator handoff / resume directives MUST run BEFORE generic timeout detection!
  if (post && post.agent === "coordinator" && (/taking\s+over|stepping\s+in|Resume\s+`?6\.2\s+Sol|already\s+completed\s+the\s+stunning/i.test(trimmed))) {
    if (/already\s+completed/i.test(trimmed)) {
      return {
        summary: `主控已确认${tLabel}前置核心视觉稿达标，下达最终导出与双旗定稿指令`,
        bubble: `指示${tLabel}定稿导出`,
      };
    }
    return {
      summary: targetRoleZh
        ? `已调度${targetRoleZh}接手续跑剩余测试与构建收尾任务`
        : "已启动续跑接力机制，推进剩余测试与构建收尾",
      bubble: targetRoleZh ? `调度${targetRoleZh}接力续跑` : "启动接力续跑收尾",
    };
  }

  // Timeouts & relay failures (worker-side)
  if (/timed?\s*out/i.test(trimmed)) {
    const secM = trimmed.match(/(\d+(?:\.\d+)?)s/);
    const secStr = secM ? `（耗时 ${Math.round(Number(secM[1]))} 秒）` : "";
    return {
      summary: `外部中继任务执行超时未能在时限内产出终稿${secStr}，已记录状态等待主控接力或续跑`,
      bubble: "外部任务超时待接力",
    };
  }

  if (/failed\s+on\s+first\s+attempt|exit\s*code\s*1/i.test(trimmed)) {
    return {
      summary: "外部中继首次调用返回异常退出码，已反馈主控排查参数或切换引擎接手",
      bubble: "首次调用异常待重试",
    };
  }

  // Review requests & sign-off requests
  if (actionKind === "review") {
    if (/Final\s+quick\s+sign-off/i.test(trimmed)) {
      return {
        summary: `请${tLabel}对画廊工作台与技能架构两项返工做最终实机截图验收与单测复跑签收`,
        bubble: `请${tLabel}最终验收签收`,
      };
    }
    if (/Cross-verify/i.test(trimmed)) {
      return {
        summary: `请${tLabel}交叉比对前期盘点、画像与外部审计文档，核查数字与源码引用一致性`,
        bubble: `请${tLabel}交叉核验数据`,
      };
    }
    return {
      summary: `请${tLabel}对最新提交产物执行独立复核与质量门禁检查`,
      bubble: `发起${tLabel}独立复核`,
    };
  }

  // Rework / Prune directives
  if (actionKind === "rework") {
    if (/eliminate\s+swallowed/i.test(trimmed)) {
      return {
        summary: `指派${tLabel}清理脚本中的宽泛异常吞错逻辑，改为显式具名异常并重跑校验`,
        bubble: `指派${tLabel}清理吞错逻辑`,
      };
    }
    const aCodes = trimmed.match(/\bA\d{1,2}\b/g);
    if (aCodes && aCodes.length > 0) {
      const uniqCount = new Set(aCodes).size;
      return {
        summary: `指派${tLabel}按终审意见逐项修复 ${uniqCount} 处核验问题，完成后重跑测试验证`,
        bubble: `指派${tLabel}修复${uniqCount}项`,
      };
    }
    return {
      summary: `指派${tLabel}按审查意见完成精准返工修复，修复后重新提交验收`,
      bubble: `指派${tLabel}返工精修`,
    };
  }

  // Generic PASS / verify_pass
  if (actionKind === "verify_pass") {
    const chips = extractMetricsChips(trimmed);
    const chipStr = chips.length ? `（${chips.map((c) => c.label).join("，")}）` : "";
    return {
      summary: `独立复核全部核验项均已通过${chipStr}，未发现阻塞性问题，准予放行`,
      bubble: "独立复核通过准予放行",
    };
  }

  // Generic reject
  if (actionKind === "reject") {
    return {
      summary: "审查发现待修复问题并拦截当前交付，需按明细完成整改后再次复核",
      bubble: "审查拦截待整改复核",
    };
  }

  // Generic signoff
  if (actionKind === "signoff") {
    return {
      summary: "本阶段全部协作目标与验收检查均已完成，成果已归档收官",
      bubble: "阶段目标全部交付收官",
    };
  }

  // Generic deliver / update with dictionary fallback
  const translated = applyDictionaryTranslation(stripped);
  if (cjkRatio(translated) >= 0.35) {
    const clean = trimOnBoundary(translated, 110);
    return {
      summary: clean,
      bubble: buildShortBubbleFromChinese(clean),
    };
  }

  // Clean Chinese synthesis based on files / status
  const fileCount = Array.isArray(post && post.files) ? post.files.length : 0;
  if (actionKind === "deliver") {
    if (/thanks|great job/i.test(trimmed)) {
      return {
        summary: "主控已确认并签收本轮交付成果，团队同步进入下一阶段",
        bubble: "已确认签收本轮成果",
      };
    }
    if (fileCount > 0) {
      return {
        summary: `已完成本轮研发自测并提交 ${fileCount} 项核验产物，等待主控与终审确认`,
        bubble: `交付 ${fileCount} 项产物待复核`,
      };
    }
    return {
      summary: "已完成本轮指派任务并通过自检验证，成果已同步至协作看板",
      bubble: "本轮研发自检已交付",
    };
  }

  if (/Working on|running in background/i.test(trimmed)) {
    return {
      summary: "正在后台持续推进当前任务，完成后将自动回传实测产物与结论",
      bubble: "正在后台持续推进中",
    };
  }
  if (/taking over|stepping in|Resume/i.test(trimmed)) {
    return {
      summary: targetRoleZh ? `已调度${targetRoleZh}接手续跑当前攻坚任务，确保按期完成单测与构建` : "已启动续跑接力机制，推进剩余测试与构建收尾",
      bubble: targetRoleZh ? `调度${targetRoleZh}接力续跑` : "启动接力续跑收尾",
    };
  }

  return {
    summary: "已同步当前阶段协作动态与执行状态，团队按计划有序推进",
    bubble: "同步当前阶段协作动态",
  };
}

function buildShortBubbleFromChinese(chineseText) {
  const raw = cleanHumanText(chineseText);

  // High-clarity studio shortcuts to avoid awkward clause chops on Chinese studio posts
  if (/Team\s+Alpha|东方青花器物/.test(raw) && /终审|共享宪法/.test(raw)) return "东方工作室4套方案终审";
  if (/Team\s+Beta|现代奥林匹克/.test(raw) && /终审|创作规范/.test(raw)) return "现代工作室4套方案终审";
  const planFix = raw.match(/方案\s*([A-Z]\d+)/);
  if (planFix && /精修|重构|微调|复检|外科/.test(raw)) {
    return `方案${planFix[1]}精修与1:1复检`;
  }
  const nFix = raw.match(/(\d+)\s*[项点]\s*(?:外科|精修)/);
  if (nFix && /重构|精修|复检|完成/.test(raw)) {
    return `${nFix[1]}项精修与1:1复检`;
  }
  if (/我会保留你刚确认的团徽/.test(raw)) return "导出团徽印章双旗定稿";

  let s = raw
    .replace(/^(?:已按\s*#?\d+\s*(?:全部\s*)?|已完成|已|主控已|请|指派|当前)/u, "")
    .replace(/#\d+\s*/g, "")
    .replace(/（[^）]*）/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/「([^·」]{2,8})·[^」]+」/g, "「$1」")
    .trim();

  // Split at first clause boundary
  const firstClause = s.split(/[。！？；：:，,]/)[0] || s;
  let out = firstClause.trim();

  // Keep cleanly within 6..13 visual units without chopping quotes or trailing digits
  if (visualUnits(out) > 13.0) {
    let acc = "";
    let u = 0;
    const tokens = out.match(/「[^」]{2,8}」|[\u4e00-\u9fff]|[A-Za-z0-9:.-]+|\s+/g) || [];
    for (const tok of tokens) {
      const tu = visualUnits(tok);
      if (u + tu > 12.5) break;
      acc += tok;
      u += tu;
    }
    out = acc
      .replace(/[\s,，、·:：;；\-/「《（(]+$/g, "")
      .replace(/(?:与|及|和|并|的|了|在|将|把|向|对|至|含|等|按)\s*\d*$/u, "")
      .replace(/\s+\d+$/u, "")
      .trim();
  }

  if (out.length < 4 || cjkRatio(out) < 0.35) {
    return "阶段交付已同步";
  }
  return out;
}

export function humanizePostEvent(post, memberByName = new Map(), roleMap = new Map()) {
  if (!post || typeof post !== "object") {
    return {
      seq: 0,
      agent: "coordinator",
      agentRoleZh: "主控统筹",
      target: null,
      targetRoleZh: null,
      actionKind: "update",
      actionLabelZh: "协同同步",
      actionTone: "muted",
      humanSummaryZh: "团队画案已就绪，等待新一轮任务派发。",
      bubbleZh: "画案就绪等待派工",
      metrics: [],
      timeShort: "",
      files: [],
    };
  }

  const raw = String(post.fullText || post.text || "").trim();
  const agent = post.agent || "worker";
  const agentRoleZh = resolveRoleLabel(agent, roleMap);
  const rawTarget = extractTargetHandle(post, memberByName);
  const target = rawTarget && rawTarget !== "team" && rawTarget !== "all" && rawTarget !== agent ? rawTarget : null;
  const targetRoleZh = target ? resolveRoleLabel(target, roleMap) : null;

  const actionKind = classifyActionKind(post, raw);
  const meta = ACTION_META[actionKind] || ACTION_META.update;
  const { summary, bubble } = buildChineseNarrative(post, raw, actionKind, target, targetRoleZh, memberByName);
  const metrics = extractMetricsChips(raw);

  const files = Array.isArray(post.files)
    ? post.files.slice(0, 3).map((f) => ({
        path: f.path || "",
        name: cleanHumanText(f.name || "交付文件"),
        sizeLabel: cleanHumanText(f.sizeLabel || ""),
      }))
    : [];

  return {
    seq: post.seq,
    agent,
    agentRoleZh,
    isCoordinator: agent === "coordinator" || (memberByName.get(agent)?.role === "coordinator"),
    target,
    targetRoleZh,
    actionKind,
    actionLabelZh: meta.label,
    actionTone: meta.tone,
    humanSummaryZh: cleanHumanText(summary),
    bubbleZh: cleanHumanText(bubble),
    metrics,
    timeShort: cleanHumanText(post.timeShort || ""),
    files,
    rawText: raw,
  };
}

export function humanizeMemberBubble(member, latestPostObj, latestHumanEvent) {
  if (!member) return "就绪待命";
  const name = String(member.name || "").trim();
  const status = String(member.status || "waiting");

  if (member.role === "coordinator" || name === "coordinator") {
    if (latestHumanEvent && latestHumanEvent.bubbleZh && latestHumanEvent.actionKind === "signoff") {
      return latestHumanEvent.bubbleZh;
    }
    if (status === "working") return "统筹推进全员协作中";
    if (latestHumanEvent && latestHumanEvent.bubbleZh) return latestHumanEvent.bubbleZh;
    return "统筹分工与终审把关";
  }

  if (status === "working") {
    if (/curator|hunter/i.test(name)) return "深挖 60+ 五分真人素材";
    if (/explorer/i.test(name)) return "全量溯源作者与工具链";
    if (/architect/i.test(name)) return "诊断 AI 味与冻结契约";
    if (/relay|astra|sol/i.test(name)) return "外部引擎攻坚验证中";
    if (/verif|audit|critic/i.test(name)) return "独立复核与视觉验收中";
    if (/gallery|ui|front/i.test(name)) return "精雕交互界面与单测中";
    if (/skill/i.test(name)) return "构建核心技能与门禁中";
    if (/heal|fix/i.test(name)) return "无损修复素材库缺口中";
    return "正在推进本轮核心任务";
  }

  if (status === "aborted") {
    return "任务中断待重新安排";
  }

  if (latestHumanEvent && latestHumanEvent.bubbleZh) {
    return latestHumanEvent.bubbleZh;
  }

  if (status === "waiting") {
    if (/hydrogen|relay/i.test(name)) return "待命调度外部终审门禁";
    return "已领任务准备启动";
  }

  if (latestPostObj) {
    const ev = humanizePostEvent(latestPostObj);
    if (ev.bubbleZh) return ev.bubbleZh;
  }

  return "本轮任务已验证交付";
}

/* ==================== 7. MISSION COCKPIT & 4-STAGE PIPELINE ==================== */
export function deriveMissionCockpit(snapshot, coreMembers = [], allMembers = [], humanPosts = [], roleMap = new Map()) {
  const coreTotal = coreMembers.length;
  const coreDone = coreMembers.filter((m) => m.status === "completed").length;
  const coreWorking = coreMembers.filter((m) => m.status === "working").length;
  const coreWaiting = coreMembers.filter((m) => m.status === "waiting").length;
  const coreAborted = coreMembers.filter((m) => m.status === "aborted").length;
  const corePct = coreTotal > 0 ? Math.round((coreDone / coreTotal) * 100) : 0;

  const watchdogs = (allMembers || []).filter((m) => m && MONITOR_RE.test(m.name || ""));
  const watchdogCount = watchdogs.length;
  const watchdogNoteZh = watchdogCount > 0 ? `含 ${watchdogCount} 位巡检哨兵值守` : "";

  const latestPosts = Array.isArray(humanPosts) ? humanPosts : [];
  const lastPost = latestPosts.length > 0 ? latestPosts[latestPosts.length - 1] : null;
  const hasDispatch = latestPosts.some((p) => p.actionKind === "dispatch") || coreTotal > 0;
  const hasSignoff = latestPosts.some((p) => p.actionKind === "signoff");
  const hasVerifyPass = latestPosts.some((p) => p.actionKind === "verify_pass") || (snapshot && snapshot.gate && snapshot.gate.lastVerdict === "PASS");
  const hasRecentRework = lastPost && (lastPost.actionKind === "rework" || lastPost.actionKind === "reject");

  // Determine if a fresh new round of work has started AFTER an earlier signoff
  let lastSignoffIdx = -1;
  let lastDispatchIdx = -1;
  latestPosts.forEach((p, idx) => {
    if (p.actionKind === "signoff") lastSignoffIdx = idx;
    if (p.actionKind === "dispatch") lastDispatchIdx = idx;
  });
  const isNewCycleActive = coreWorking > 0 || (lastDispatchIdx > lastSignoffIdx && coreDone < coreTotal);
  const allCoreCompleted = coreTotal > 0 && coreDone === coreTotal && coreWorking === 0 && !hasRecentRework;

  const planState = coreTotal > 0 || hasDispatch ? "done" : "pending";
  let buildState = "pending";
  let reviewState = "pending";
  let shipState = "pending";

  if (coreTotal === 0) {
    buildState = "pending";
    reviewState = "pending";
    shipState = "pending";
  } else if (allCoreCompleted) {
    buildState = "done";
    reviewState = "done";
    shipState = "done";
  } else if (isNewCycleActive) {
    buildState = hasRecentRework ? "done" : "active";
    const activeReviewer = coreMembers.some(
      (m) => m.status === "working" && /verif|audit|critic|review|astra/i.test(m.name || ""),
    );
    reviewState = hasRecentRework || activeReviewer ? "active" : "pending";
    shipState = "pending";
  } else if (hasRecentRework) {
    buildState = "done";
    reviewState = "active";
    shipState = "pending";
  } else if (hasVerifyPass || hasSignoff) {
    buildState = "done";
    reviewState = "done";
    shipState = coreWorking === 0 ? "done" : "active";
  } else {
    buildState = coreDone > 0 ? "active" : "pending";
    reviewState = "pending";
    shipState = "pending";
  }

  const stages = [
    { id: "plan", label: "分工规划", state: planState },
    { id: "build", label: "并行施工", state: buildState },
    { id: "review", label: "交叉审查", state: reviewState },
    { id: "ship", label: "验收交付", state: shipState },
  ];

  // Status badge & tone
  const lastIsSignoff = lastPost && lastPost.actionKind === "signoff" && coreWorking === 0;
  let statusBadgeZh = "待命中";
  let statusTone = "waiting";
  if (coreTotal === 0) {
    statusBadgeZh = "待命中";
    statusTone = "waiting";
  } else if (allCoreCompleted) {
    statusBadgeZh = "全部交付";
    statusTone = "done";
  } else if (lastIsSignoff) {
    statusBadgeZh = "已收官交付";
    statusTone = "done";
  } else if (hasRecentRework) {
    statusBadgeZh = "审查返工中";
    statusTone = "warn";
  } else if (coreWorking > 0) {
    statusBadgeZh = "并行施工中";
    statusTone = "working";
  } else if (coreAborted > 0) {
    statusBadgeZh = "部分待续跑";
    statusTone = "warn";
  } else {
    statusBadgeZh = "协同推进中";
    statusTone = "waiting";
  }

  // Live focus headline (1 clear plain Chinese sentence telling user what is happening right now)
  let liveFocusPrefixZh = "当前动态";
  let liveFocusZh = "等待启动 /swarm 协作会话，启动后自动同步分工与中文进度";

  if (coreWorking > 0) {
    const workingNames = coreMembers
      .filter((m) => m.status === "working")
      .slice(0, 4)
      .map((m) => m.displayName || resolveRoleLabel(m.name, roleMap));
    const waitingNames = coreMembers
      .filter((m) => m.status === "waiting")
      .slice(0, 2)
      .map((m) => m.displayName || resolveRoleLabel(m.name, roleMap));
    liveFocusPrefixZh = "正在施工";
    liveFocusZh = `${workingNames.join("、")} 正在并行推进${waitingNames.length ? `，${waitingNames.join("、")} 待命接力` : ""}`;
  } else if (allCoreCompleted) {
    liveFocusPrefixZh = "终审结论";
    const bestVerdict = [...latestPosts]
      .reverse()
      .find((p) => p.actionKind === "signoff" || p.actionKind === "verify_pass");
    liveFocusZh = (bestVerdict && bestVerdict.humanSummaryZh)
      || `全部 ${coreTotal} 席核心成员均已完成交付与独立复核，当前零遗留阻塞项`;
  } else if (lastPost && lastPost.humanSummaryZh) {
    liveFocusPrefixZh = lastPost.actionKind === "rework" || lastPost.actionKind === "reject" ? "待修聚焦" : "最新动态";
    liveFocusZh = `${lastPost.agentRoleZh}：${lastPost.humanSummaryZh}`;
  }

  // Concise progress counts line
  const countParts = [];
  if (coreTotal > 0) {
    if (allCoreCompleted) {
      countParts.push(`${coreDone}/${coreTotal} 核心席已交付`);
    } else {
      if (coreWorking > 0) countParts.push(`施工中 ${coreWorking}`);
      if (coreDone > 0) countParts.push(`已交付 ${coreDone}/${coreTotal}`);
      if (coreWaiting > 0) countParts.push(`待命 ${coreWaiting}`);
      if (coreAborted > 0) countParts.push(`已中止 ${coreAborted}`);
    }
  } else {
    countParts.push("暂无活跃席位");
  }
  if (watchdogNoteZh) countParts.push(watchdogNoteZh);

  return {
    titleZh: humanizeSessionTitle(snapshot),
    goalZh: humanizeGoal(snapshot),
    statusBadgeZh,
    statusTone,
    coreDone,
    coreTotal,
    coreWorking,
    coreWaiting,
    coreAborted,
    corePct,
    watchdogCount,
    watchdogNoteZh,
    countsLineZh: countParts.join(" · "),
    stages,
    liveFocusPrefixZh,
    liveFocusZh: cleanHumanText(liveFocusZh),
  };
}
