/**
 * Always-on codync-orb Chibi Character Avatar, Signature Aura & Desk Prop Mapping for Swarm Studio v5.0.0.
 * Eliminates white-hair same-face collisions by pairing each character with a high-contrast signature aura pad
 * and deterministic specialist rotation across numbered/team workers.
 */

export const CHIBI_KEYS = [
  "antigravity-floating",
  "claude-floating",
  "codex-floating",
  "dsh-floating",
  "dsh-typing-concept",
  "piagent-floating",
];

const SPECIALIST_CYCLE = [
  "claude-floating",
  "dsh-typing-concept",
  "piagent-floating",
  "codex-floating",
];

const STUDIO_ROLE_REMAP = {
  "蜂王主脑": "总调度",
  "蜂巢建造": "系统构建",
  "协作工蜂": "研发主创",
  "巧手匠蜂": "界面精雕",
  "研发工蜂": "模块实现",
  "辅助蜂员": "专项协作",
};

const INDEXED_FALLBACK_RE = /^[零一二三四五六七八九]{2}专员$/;

export function cleanStudioRole(member, fallbackName = "") {
  if (!member && !fallbackName) return "团队主创";
  if (member && member.role === "coordinator") return "总调度";
  const name = String((member && member.name) || fallbackName || "").toLowerCase();
  const task = String((member && member.task) || "").toLowerCase();
  const raw = typeof (member && member.titleZh) === "string" ? member.titleZh.trim() : "";

  if (STUDIO_ROLE_REMAP[raw]) return STUDIO_ROLE_REMAP[raw];

  if (!raw || INDEXED_FALLBACK_RE.test(raw)) {
    if (/astra|sol|codex/i.test(name)) return "外部主创";
    if (/dsh/i.test(name)) return "工程专员";
    if (/\bpi\b|pi[-_]|[-_]pi\b/i.test(name)) return "探索专员";
    if (/opus|claude|curator|critic|director/i.test(name)) return "艺术总监";
    if (/emblem|flag|stamp|art|taste|oil/i.test(`${name} ${task}`)) return "视觉主创";
    if (/ppt|slide|deck|eva/i.test(`${name} ${task}`)) return "演示主创";
    if (/audit|verif|gate|review/i.test(`${name} ${task}`)) return "独立终审";
    if (/scout|explor|research/i.test(`${name} ${task}`)) return "调研寻材";
    if (/^monitor/i.test(name)) return "巡检值守";
    return "方案主创";
  }

  return raw;
}

export function cleanAuthorDisplayName(agentName, member) {
  const raw = String(agentName || (member && member.name) || "member").trim();
  if (raw === "coordinator" || (member && member.role === "coordinator")) {
    return "主控调度";
  }
  return raw.replace(/^@/, "");
}

function deterministicNameIndex(name) {
  const s = String(name || "");
  const trailingNum = s.match(/(\d+)$/);
  if (trailingNum) {
    const n = parseInt(trailingNum[1], 10);
    if (Number.isFinite(n)) return Math.abs(n);
  }
  const trailingAlpha = s.match(/[-_]([a-z])$/i);
  if (trailingAlpha) {
    return Math.abs(trailingAlpha[1].toLowerCase().charCodeAt(0) - 97);
  }
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/**
 * Deterministic chibi portrait key mapping:
 * - Coordinator exclusively owns `antigravity-floating` (silver-star crown girl)
 * - Claude / Opus / Curator / Critic -> `claude-floating` (amber-orange curls)
 * - Codex / Astra / Sol / Audit -> `codex-floating` (white dragon horns on dark graphite pad)
 * - DSH / UI / Builder -> `dsh-typing-concept` (working/desk) or `dsh-floating` (sapphire whale girl)
 * - Pi / Scout / Research -> `piagent-floating` (emerald-mint monocle girl)
 * - Numbered/team workers cycle deterministically across all 4 distinct specialists!
 */
export function pickChibiAvatarKey(member, overrideAgentName = "", forStageDesk = false) {
  const name = String((member && member.name) || overrideAgentName || "").toLowerCase();
  const model = String((member && member.model) || "").toLowerCase();
  const role = String((member && member.role) || "").toLowerCase();
  const status = String((member && member.status) || "").toLowerCase();
  const task = String((member && member.task) || "").toLowerCase();

  if (role === "coordinator" || name === "coordinator") {
    return "antigravity-floating";
  }
  if (/^monitor/i.test(name)) {
    return "dsh-typing-concept";
  }
  if (model.includes("claude") || /(?:opus|claude|curator|director|critic)/i.test(name)) {
    return "claude-floating";
  }
  if (/(?:codex|astra|sol|gpt)/i.test(name) || /(?:codex|astra|sol|gpt)/i.test(model)) {
    return "codex-floating";
  }
  if (/(?:dsh|deepseek)/i.test(name) || /(?:dsh|deepseek)/i.test(model)) {
    return status === "working" || forStageDesk ? "dsh-typing-concept" : "dsh-floating";
  }
  if (/(?:\bpi\b|pi[-_]|[-_]pi\b|piagent)/i.test(name) || /(?:\bpi\b|piagent)/i.test(model)) {
    return "piagent-floating";
  }

  // Numbered series (e.g. alpha-d1..4, beta-d1..4, prov-ppt-1..10, prov-emblem-1..8, dir-a..d)
  // cycle across all 4 vibrant specialists so adjacent desks/bubbles NEVER collide!
  if (/(?:[-_]\d+|[-_][a-f])$/i.test(name)) {
    const picked = SPECIALIST_CYCLE[deterministicNameIndex(name) % SPECIALIST_CYCLE.length];
    if (picked === "dsh-typing-concept" && status !== "working" && !forStageDesk) {
      return "dsh-floating";
    }
    return picked;
  }

  const combined = `${name} ${task}`;
  if (/(?:scout|explor|research|taste|curat|archive|token)/i.test(combined)) {
    return "piagent-floating";
  }
  if (/(?:verif|gate|audit|sloplint|review)/i.test(combined)) {
    return "codex-floating";
  }
  if (/(?:fe|ui|build|artisan|shipper|impl|ledger|macos|grok|ppt|skill)/i.test(combined)) {
    return status === "working" || forStageDesk ? "dsh-typing-concept" : "dsh-floating";
  }

  return SPECIALIST_CYCLE[deterministicNameIndex(name) % SPECIALIST_CYCLE.length];
}

/**
 * Signature background aura class so white-haired `codex-floating` (on deep graphite #232732)
 * NEVER collides visually with `antigravity-floating` (on sky-indigo #DCE8FF)!
 */
export function getChibiAuraClass(avatarKey) {
  switch (avatarKey) {
    case "antigravity-floating":
      return "aura-sky";
    case "codex-floating":
      return "aura-graphite";
    case "claude-floating":
      return "aura-apricot";
    case "dsh-floating":
    case "dsh-typing-concept":
      return "aura-cobalt";
    case "piagent-floating":
      return "aura-mint";
    default:
      return "aura-sky";
  }
}

export function pickDeskProp(member, avatarKey = "") {
  const name = String((member && member.name) || "").toLowerCase();
  const task = String((member && member.task) || "").toLowerCase();
  if ((member && member.role === "coordinator") || name === "coordinator") return "crown";
  if (/(?:audit|verif|critic|gate|sloplint|review)/i.test(`${name} ${task}`)) return "stamp";
  if (/(?:emblem|flag|ppt|ui|visual|artisan|taste|macos|grok|alpha|beta|prov)/i.test(`${name} ${task}`)) return "palette";
  if (/(?:scout|explor|research|token|archive)/i.test(`${name} ${task}`) || avatarKey === "piagent-floating") return "compass";
  return "laptop";
}

export function getChibiDataUri(assets, key) {
  if (!assets || typeof assets !== "object") return "";
  return assets[key] || assets["antigravity-floating"] || "";
}

/**
 * Pick up to maxShown members for the top-right avatar stack,
 * prioritizing active/coordinator members and distinct chibi character faces.
 */
export function selectDiverseStackMembers(members, maxShown = 4) {
  if (!Array.isArray(members) || members.length === 0) return [];
  const rank = (m) => {
    if (m.role === "coordinator") return 0;
    if (m.status === "working") return 1;
    if (m.status === "waiting" && !/^monitor/i.test(m.name || "")) return 2;
    if (m.status === "completed" && !/^monitor/i.test(m.name || "")) return 3;
    return 4;
  };
  const sorted = [...members].sort((a, b) => {
    const dr = rank(a) - rank(b);
    if (dr !== 0) return dr;
    return (b.lastSeq || 0) - (a.lastSeq || 0);
  });

  const picked = [];
  const seenKeys = new Set();
  for (const m of sorted) {
    if (picked.length >= maxShown) break;
    const baseKey = pickChibiAvatarKey(m).replace("-typing-concept", "-floating");
    if (!seenKeys.has(baseKey)) {
      seenKeys.add(baseKey);
      picked.push(m);
    }
  }
  for (const m of sorted) {
    if (picked.length >= maxShown) break;
    if (!picked.includes(m)) picked.push(m);
  }
  return picked;
}
