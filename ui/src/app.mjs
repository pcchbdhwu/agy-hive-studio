/**
 * agy-hive-studio v6.1.0 — 无冗余莫奈棉浆画境 × 指挥官中文进度舱
 * Live MCP App (`@modelcontextprotocol/ext-apps`) + Native 2x Retina Silk-Laminar WebGL2 Stage.
 */
import { App } from "@modelcontextprotocol/ext-apps";
import { humanizeSessionTitle } from "./humanizer.mjs";
import { snapshotToWavesView, stripEllipsisAndChoppedTail } from "./snapshot-waves-adapter.mjs";

const VALID_VIEWS = new Set(["split", "lounge", "chat"]);
const VALID_TABS = new Set(["roster", "timeline"]);

// Minimal Standard Schema v1 validator required by @modelcontextprotocol/ext-apps for non-spec host extensions
const PASSTHROUGH_SCHEMA = {
  "~standard": {
    version: 1,
    vendor: "agy-hive-studio",
    validate: (value) => ({ value }),
  },
};

const SPRITES = (typeof window !== "undefined" && (window.__HIVE_SPRITES__ || window.Q_COMPANY_V7_SPRITES))
  || { sofas: {}, portraits: {}, calibration: {} };
const WASHES = (typeof window !== "undefined" && (window.__HIVE_WASHES__ || window.Q_COMPANY_HUAJING_WASHES))
  || {};
const PLATES = (typeof window !== "undefined" && (window.__HIVE_PLATES__ || window.Q_COMPANY_V9_PLATES))
  || {};
const ASSETS = (typeof window !== "undefined" && window.__HIVE_ASSETS__) || {};

const params = new URLSearchParams(window.location.search);

function normalizeViewParam(raw) {
  if (raw === "stage") return "lounge";
  if (VALID_VIEWS.has(raw)) return raw;
  return null;
}

function normalizeTabParam(raw) {
  if (VALID_TABS.has(raw)) return raw;
  return null;
}

// v6.1.0: Default to "split" (融合) on BOTH wide (65/35) AND narrow aux_pane (stacked top/bottom)
function defaultViewForViewport() {
  return "split";
}

function clampInt(raw, min, max, fallback) {
  if (raw === null || raw === undefined || raw === "") return fallback;
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

const explicitView = normalizeViewParam(params.get("view"));
let userLockedView = Boolean(explicitView);

const state = {
  view: explicitView || defaultViewForViewport(),
  folioTab: normalizeTabParam(params.get("tab")) || "roster",
  realm: clampInt(params.get("realm"), 0, 1, 0),
  bubbles: params.get("bubbles") === "all" ? "all" : "focus",
  silkPaused: params.get("flow") === "paused",
  wave: 0,
  userSelectedWave: params.has("wave"),
  highlightedAgent: null,
};

let currentSnapshot = null;
let currentConvView = snapshotToWavesView(null);
let swarmList = Array.isArray(window.__HIVE_EMBEDDED_SWARMS__) ? window.__HIVE_EMBEDDED_SWARMS__.filter(Boolean) : [];
let requestedConversationId = params.get("session") || null;

let mcpApp = null;
let mcpConnected = false;
let pollTimer = null;
let inFlight = false;
let consecutiveUnchanged = 0;
let activeDialogContext = null;

function stripEllipsis(text) {
  return stripEllipsisAndChoppedTail(text);
}

function getEmbeddedSnapshotsMap() {
  return (typeof window !== "undefined" && window.__HIVE_EMBEDDED_SNAPSHOTS_BY_ID__) || null;
}

function syncUrl() {
  try {
    const next = new URL(window.location.href);
    if (currentSnapshot && currentSnapshot.swarmId) {
      next.searchParams.set("session", currentSnapshot.swarmId);
    }
    next.searchParams.set("wave", String(state.wave));
    next.searchParams.set("view", state.view);
    next.searchParams.set("bubbles", state.bubbles);
    if (state.folioTab !== "roster") {
      next.searchParams.set("tab", state.folioTab);
    } else {
      next.searchParams.delete("tab");
    }
    if (state.realm !== 0) {
      next.searchParams.set("realm", String(state.realm));
    } else {
      next.searchParams.delete("realm");
    }
    if (state.silkPaused) {
      next.searchParams.set("flow", "paused");
    } else {
      next.searchParams.delete("flow");
    }
    window.history.replaceState(null, "", next.toString());
  } catch {
    // Safe no-op under opaque MCP iframe origins or file:/// restrictions
  }
}

/* ==================== SILK-LAMINAR SPLIT-HORIZON ATELIER STAGE ==================== */
const silkCanvas = document.getElementById("silk-canvas");
const loungePane = document.getElementById("lounge-pane");
const loungeScroll = document.getElementById("lounge-scroll");
const silkPauseBtn = document.getElementById("silk-pause-btn");
const silkPauseText = document.getElementById("silk-pause-text");
const silkPauseGlyph = document.getElementById("silk-pause-glyph");
const bubblesToggleBtn = document.getElementById("bubbles-toggle-btn");

document.documentElement.dataset.view = state.view;
document.documentElement.dataset.realm = String(state.realm);
document.documentElement.dataset.bubbles = state.bubbles;
document.documentElement.dataset.silk = state.silkPaused ? "paused" : "flowing";
document.documentElement.dataset.folioTab = state.folioTab;

const SilkStageCtor = typeof window !== "undefined" ? window.SilkLaminarStage : null;
const silkStage = SilkStageCtor
  ? new SilkStageCtor({
      canvas: silkCanvas,
      container: loungePane,
      stageMode: 1,
      initialRealmIndex: state.realm,
      realms: [
        {
          id: "monet-atelier",
          src: PLATES.tpMonetF02 || "",
          flowSpeed: 0.048,
          skyAmp: 0.026,
          groundAmp: 0.0020,
          horizonY: 0.415,
          paperBase: [0.961, 0.937, 0.894],
          sunlightTint: [1.0, 0.96, 0.86],
        },
        {
          id: "turner-sunset",
          src: PLATES.turnerSunset || "",
          flowSpeed: 0.046,
          skyAmp: 0.025,
          groundAmp: 0.0020,
          horizonY: 0.415,
          paperBase: [0.965, 0.933, 0.886],
          sunlightTint: [1.0, 0.91, 0.74],
        },
      ],
    })
  : null;

function syncStageChromeUI() {
  document.documentElement.dataset.view = state.view;
  document.documentElement.dataset.realm = String(state.realm);
  document.documentElement.dataset.bubbles = state.bubbles;
  document.documentElement.dataset.silk = state.silkPaused ? "paused" : "flowing";
  document.documentElement.dataset.folioTab = state.folioTab;

  document.querySelectorAll(".realm-btn").forEach((btn) => {
    const idx = Number.parseInt(btn.dataset.realmIdx || "0", 10);
    btn.setAttribute("aria-pressed", idx === state.realm ? "true" : "false");
  });

  if (bubblesToggleBtn) {
    const isAll = state.bubbles === "all";
    bubblesToggleBtn.textContent = isAll ? "全员轻语" : "焦点轻语";
    bubblesToggleBtn.setAttribute("aria-pressed", isAll ? "true" : "false");
  }

  if (silkPauseBtn && silkPauseText && silkPauseGlyph) {
    const isFlowing = !state.silkPaused;
    silkPauseBtn.setAttribute("aria-pressed", isFlowing ? "true" : "false");
    if (isFlowing) {
      silkPauseText.textContent = "定格";
      silkPauseGlyph.textContent = "✦";
      silkPauseBtn.title = "点击定格海天流彩动画";
    } else {
      silkPauseText.textContent = "流动";
      silkPauseGlyph.textContent = "▸";
      silkPauseBtn.title = "点击恢复海天流彩动画";
    }
  }

  syncFolioTabsUI();
}

function syncFolioTabsUI() {
  const rosterPanel = document.getElementById("roster-panel");
  const timelinePanel = document.getElementById("timeline-panel");
  const rosterBtn = document.getElementById("tab-btn-roster");
  const timelineBtn = document.getElementById("tab-btn-timeline");

  const isRoster = state.folioTab !== "timeline";
  if (rosterBtn) rosterBtn.setAttribute("aria-selected", isRoster ? "true" : "false");
  if (timelineBtn) timelineBtn.setAttribute("aria-selected", !isRoster ? "true" : "false");
  if (rosterPanel) rosterPanel.hidden = !isRoster;
  if (timelinePanel) timelinePanel.hidden = isRoster;
}

/* ==================== CHARACTER SPRITE, PORTRAIT & WASH RESOLVERS ==================== */
function resolveSpriteKey(memberOrAgentName, membersMap) {
  if (!memberOrAgentName) return "gemini";
  if (typeof memberOrAgentName === "string") {
    if (memberOrAgentName === "coordinator") return "gemini";
    if (membersMap && membersMap.has(memberOrAgentName)) {
      return resolveSpriteKey(membersMap.get(memberOrAgentName));
    }
    const lower = memberOrAgentName.toLowerCase();
    if (lower.includes("opus") || lower.includes("claude")) return "claude";
    if (lower.includes("sol") || lower.includes("astra") || lower.includes("codex")) return "codex";
    if (lower.includes("dsh")) return "dsh";
    if (lower.includes("pi")) return "pi";
    return "gemini";
  }

  const m = memberOrAgentName;
  if (m.spriteKey && SPRITES.sofas && SPRITES.sofas[m.spriteKey]) return m.spriteKey;

  const av = String(m.avatarKey || "").toLowerCase();
  if (av.includes("antigravity") || av.includes("gemini")) return "gemini";
  if (av.includes("claude")) return "claude";
  if (av.includes("codex")) return "codex";
  if (av.includes("dsh")) return "dsh";
  if (av.includes("pi")) return "pi";

  const mod = String(m.model || m.family || m.name || "").toLowerCase();
  if (mod.includes("opus") || mod.includes("claude")) return "claude";
  if (mod.includes("codex") || mod.includes("sol") || mod.includes("astra")) return "codex";
  if (mod.includes("dsh")) return "dsh";
  if (mod.includes("pi")) return "pi";
  return "gemini";
}

function resolvePortraitUri(memberObj, spriteKey) {
  if (SPRITES.portraits && SPRITES.portraits[spriteKey]) {
    return SPRITES.portraits[spriteKey];
  }
  const avKey = memberObj && memberObj.avatarKey;
  if (avKey && ASSETS[avKey]) return ASSETS[avKey];
  return ASSETS["antigravity-floating"] || "";
}

function resolveWashUri(spriteKey, isCoordinator) {
  if (isCoordinator || spriteKey === "gemini" || spriteKey === "dsh") {
    return WASHES.periwinkleCloud || WASHES.apricotCeladon || "";
  }
  return WASHES.apricotCeladon || WASHES.periwinkleCloud || "";
}

/* ==================== CJK ORPHAN LOCK & TEXT HELPERS ==================== */
function appendLockedCjkText(container, text) {
  const str = stripEllipsis(text || "");
  const m = str.match(/^([\s\S]*?)([\u4e00-\u9fff]{2}[。！？；）”」》]?)$/);
  if (m && m[1].length >= 4) {
    container.appendChild(document.createTextNode(m[1]));
    const lock = document.createElement("span");
    lock.className = "cjk-tail-lock";
    lock.textContent = m[2];
    container.appendChild(lock);
  } else {
    container.appendChild(document.createTextNode(str));
  }
}

function resolveSeatDotStatus(m) {
  if (m.isWarn || m.status === "aborted") return "warn";
  if (m.status === "working" || m.state === "working" || m.lifecycle === "working") return "working";
  if (m.status === "completed") return "done";
  return "waiting";
}

function pickDeptFocusIndex(members) {
  if (!Array.isArray(members) || !members.length) return -1;
  const workIdx = members.findIndex((m) => m.status === "working");
  if (workIdx !== -1) return workIdx;
  const leadIdx = members.findIndex((m) => {
    const nm = String(m.name || m.id || "").toLowerCase();
    const rl = String(m.studioRole || "");
    return nm.includes("lead") || nm.includes("director") || rl.includes("总师") || rl.includes("终审");
  });
  if (leadIdx !== -1) return leadIdx;
  const warnIdx = members.findIndex((m) => m.isWarn);
  if (warnIdx !== -1) return warnIdx;
  const fileIdx = members.findIndex((m) => m.deskFile && m.deskFile.name);
  if (fileIdx !== -1) return fileIdx;
  return 0;
}

function formatDeptCaption(dept) {
  const rawName = stripEllipsis(String(dept.name || "核心研发与协作").replace(/[部席]$/, "").trim());
  const count = Array.isArray(dept.members) ? dept.members.length : 0;
  return `${rawName} · ${count}席`;
}

function resolveDeptTone(dept, idx) {
  const id = String(dept.id || "").toLowerCase();
  const tone = String(dept.tone || "").toLowerCase();
  if (id.includes("alpha") || id.includes("active") || tone === "amber") return "alpha";
  if (id.includes("beta") || id.includes("build") || tone === "cobalt") return "beta";
  if (id.includes("ma") || id.includes("review") || tone === "mint") return "ma";
  return ["alpha", "beta", "ma"][idx % 3];
}

function formatShortFileSlip(deskFile) {
  if (!deskFile || !deskFile.name) return "手稿";
  const nm = stripEllipsis(deskFile.name);
  if (nm.length <= 12) return nm;
  if (nm.endsWith("_DNA.md")) return "DNA.md";
  const extMatch = nm.match(/(\.[a-z0-9]{1,5})$/i);
  const ext = extMatch ? extMatch[1] : "";
  const stem = ext ? nm.slice(0, -ext.length) : nm;
  const parts = stem.split(/[_-]/).filter(Boolean);
  const tail = parts.length ? parts[parts.length - 1] : stem.slice(0, 8);
  const candidate = tail + ext;
  return candidate.length <= 14 ? candidate : stripEllipsis(deskFile.sizeLabel || "产物");
}

function formatCleanProseFragment(prose) {
  const frag = document.createDocumentFragment();
  const cleaned = stripEllipsis(prose || "");
  const linkRe = /\[([^\]]+)\]\(([^)]+)\)/g;
  let lastIndex = 0;
  let match;

  while ((match = linkRe.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      frag.appendChild(document.createTextNode(cleaned.slice(lastIndex, match.index)));
    }
    const chip = document.createElement("span");
    chip.className = "chat-inline-file";
    chip.textContent = stripEllipsis(match[1]);
    chip.title = stripEllipsis(match[2]);
    frag.appendChild(chip);
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < cleaned.length) {
    appendLockedCjkText(frag, cleaned.slice(lastIndex));
  }
  return frag;
}

/* ==================== DELIVERABLE FILE OPENING (toggle-aux-pane + Dialog Fallback) ==================== */
const dialogEl = document.getElementById("studio-dialog");
const dialogCloseBtn = document.getElementById("dialog-close-btn");
const dialogFileBox = document.getElementById("dialog-file-box");
const dialogFileStatus = document.getElementById("dialog-file-status");

if (dialogEl && !("closedBy" in HTMLDialogElement.prototype)) {
  dialogEl.addEventListener("click", (event) => {
    if (event.target !== dialogEl) return;
    const rect = dialogEl.getBoundingClientRect();
    const inside =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!inside) dialogEl.close();
  });
}

if (dialogCloseBtn) {
  dialogCloseBtn.addEventListener("click", () => {
    if (dialogEl && dialogEl.open) dialogEl.close();
  });
}

if (dialogFileBox) {
  dialogFileBox.addEventListener("click", () => {
    if (activeDialogContext && activeDialogContext.fileObj) {
      openDeliverableFile(activeDialogContext.member, activeDialogContext.fileObj, true);
    }
  });
}

async function openDeliverableFile(member, fileObj, fromDialog = false) {
  const absPath = fileObj && fileObj.path ? String(fileObj.path).trim() : "";
  if (absPath && mcpApp && mcpConnected) {
    const uri = "file:///" + absPath.replace(/\\/g, "/").replace(/^\/+/, "");
    try {
      const res = await mcpApp.request(
        {
          method: "com.google.antigravity/toggle-aux-pane",
          params: { tabType: "fileView", uri },
        },
        PASSTHROUGH_SCHEMA,
      );
      if (!res || !res.isError) {
        if (fromDialog && dialogFileStatus) {
          dialogFileStatus.textContent = "已在右侧辅助面板打开该文件";
        }
        return;
      }
    } catch {
      // Graceful fallback to manuscript dialog below
    }
  }

  if (fromDialog) {
    if (dialogFileStatus) {
      dialogFileStatus.textContent = absPath
        ? "当前视图无侧边辅助栏，已展示完整路径供查阅"
        : "手稿摘要已归档于下方";
    }
    return;
  }

  openArtifactDialog(member, fileObj);
}

function openArtifactDialog(member, fileObj, customBodyText = "") {
  if (!dialogEl) return;
  activeDialogContext = { member, fileObj };
  const spriteKey = resolveSpriteKey(member);
  const avatarEl = document.getElementById("dialog-avatar");
  const titleEl = document.getElementById("studio-dialog-title");
  const subEl = document.getElementById("studio-dialog-subtitle");
  const fileNameEl = document.getElementById("dialog-file-name");
  const filePathEl = document.getElementById("dialog-file-path");
  const postBox = document.getElementById("dialog-post-box");

  const portraitUri = resolvePortraitUri(member, spriteKey);
  if (avatarEl && portraitUri) {
    avatarEl.src = portraitUri;
  }
  if (titleEl) {
    titleEl.textContent = stripEllipsis(member.displayName || member.name || "成员详情");
  }
  if (subEl) {
    const handle = member.rawHandle ? `@${member.rawHandle}` : "";
    const status = stripEllipsis(member.statusLabelZh || "");
    const model = stripEllipsis(member.family || member.model || "");
    subEl.textContent = [handle, status, model].filter(Boolean).join(" · ");
  }

  if (dialogFileStatus) dialogFileStatus.textContent = "";

  if (fileObj && fileObj.name && dialogFileBox && fileNameEl && filePathEl) {
    dialogFileBox.hidden = false;
    const cleanName = stripEllipsis(fileObj.name);
    const cleanSize = fileObj.sizeLabel ? ` (${stripEllipsis(fileObj.sizeLabel)})` : "";
    fileNameEl.textContent = `📜 ${cleanName}${cleanSize}`;
    filePathEl.textContent = stripEllipsis(fileObj.path || "");
  } else if (dialogFileBox) {
    dialogFileBox.hidden = true;
  }

  if (postBox) {
    if (customBodyText) {
      postBox.textContent = stripEllipsis(customBodyText);
    } else {
      const lines = [];
      if (member.taskScopeZh) lines.push(`负责：${stripEllipsis(member.taskScopeZh)}`);
      if (member.latestOutcomeZh) lines.push(`进展：${stripEllipsis(member.latestOutcomeZh)}`);
      if (Array.isArray(member.rawDetailLines) && member.rawDetailLines.length > 0) {
        lines.push("", "原始技术回执：", ...member.rawDetailLines.map((l) => stripEllipsis(l)));
      }
      postBox.textContent = lines.join("\n") || "已完成当前阶段协作任务。";
    }
  }

  if (!dialogEl.open) {
    dialogEl.showModal();
  }
}

/* ==================== COTTON-ATELIER SEAT DOM BUILDER ==================== */
function createSeatElement(member, isCoordinator, isFocusBubble) {
  const seatId = member.id || member.name || "member";
  const spriteKey = resolveSpriteKey(member);
  const sofaUri = (SPRITES.sofas && SPRITES.sofas[spriteKey]) || "";
  const washUri = resolveWashUri(spriteKey, isCoordinator);
  const roleLabel = stripEllipsis(member.displayName || member.studioRole || "核心研发");
  const rawHandle = member.rawHandle || member.name || seatId;

  const article = document.createElement("article");
  article.className =
    "member-seat" +
    (isCoordinator ? " is-coordinator-seat" : "") +
    (isFocusBubble ? " is-focus-bubble" : "");
  article.dataset.memberSeat = seatId;
  article.dataset.spriteKey = spriteKey;
  article.tabIndex = 0;
  article.title = `${roleLabel} (@${rawHandle}) · ${stripEllipsis(member.statusLabelZh || "")}`;
  if (state.highlightedAgent === seatId) {
    article.classList.add("is-highlighted");
  }

  const speechSlot = document.createElement("div");
  speechSlot.className = "huajing-speech-slot";

  const speech = document.createElement("div");
  speech.className = "huajing-speech" + (member.isWarn ? " is-warn" : "");
  appendLockedCjkText(speech, member.bubbleSpeech || "阶段进展已同步");
  speechSlot.appendChild(speech);

  const fig = document.createElement("div");
  fig.className = "sofa-figure";

  const wash = document.createElement("div");
  wash.className = "seat-impasto-wash";
  wash.setAttribute("aria-hidden", "true");
  if (washUri) {
    wash.style.backgroundImage = `url("${washUri}")`;
  }

  const shadow = document.createElement("div");
  shadow.className = "sofa-contact-shadow";
  shadow.setAttribute("aria-hidden", "true");

  const img = document.createElement("img");
  img.className = "sofa-sprite-img";
  img.src = sofaUri;
  img.alt = `${roleLabel} 专属沙发`;

  fig.appendChild(wash);
  fig.appendChild(shadow);
  fig.appendChild(img);

  const baseTags = document.createElement("div");
  baseTags.className = "seat-base-tags";

  const nameTag = document.createElement("span");
  nameTag.className = "linen-name-tag";
  nameTag.title = `@${rawHandle}`;

  const dot = document.createElement("span");
  dot.className = "seat-status-dot";
  dot.dataset.status = resolveSeatDotStatus(member);

  const nameText = document.createElement("span");
  nameText.textContent = roleLabel;

  nameTag.appendChild(dot);
  nameTag.appendChild(nameText);
  baseTags.appendChild(nameTag);

  article.appendChild(speechSlot);
  article.appendChild(fig);
  article.appendChild(baseTags);

  article.addEventListener("click", () => {
    focusAgentAcrossStageAndFolio(seatId, member, "stage");
  });
  article.addEventListener("keydown", (ev) => {
    if (ev.target !== article) return;
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      focusAgentAcrossStageAndFolio(seatId, member, "stage");
    }
  });

  return article;
}

/* ==================== BIDIRECTIONAL STAGE <-> ROSTER <-> TIMELINE SYNC ==================== */
function focusAgentAcrossStageAndFolio(agentId, member, originPane) {
  state.highlightedAgent = state.highlightedAgent === agentId ? null : agentId;

  let matchedSeatEl = null;
  document.querySelectorAll(".member-seat").forEach((el) => {
    const isMatch = el.dataset.memberSeat === state.highlightedAgent;
    el.classList.toggle("is-highlighted", isMatch);
    if (isMatch && !matchedSeatEl) matchedSeatEl = el;
  });

  let matchedCardEl = null;
  document.querySelectorAll(".member-brief-card").forEach((card) => {
    const isMatch = card.dataset.agent === state.highlightedAgent;
    card.classList.toggle("is-highlighted", isMatch);
    if (isMatch && !matchedCardEl) matchedCardEl = card;
  });

  let firstChatMatch = null;
  document.querySelectorAll(".chat-row").forEach((row) => {
    const isMatch =
      state.highlightedAgent &&
      (row.dataset.agent === state.highlightedAgent || row.dataset.target === state.highlightedAgent);
    row.classList.toggle("is-highlighted", Boolean(isMatch));
    if (isMatch && !firstChatMatch) firstChatMatch = row;
  });

  if ((originPane === "roster" || originPane === "chat") && matchedSeatEl && state.view !== "chat") {
    matchedSeatEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
  } else if (originPane === "stage" && state.view !== "lounge") {
    if (state.folioTab === "roster" && matchedCardEl) {
      matchedCardEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else if (state.folioTab === "timeline" && firstChatMatch) {
      firstChatMatch.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  } else if (originPane === "stage" && state.highlightedAgent && member && state.view === "lounge") {
    openArtifactDialog(member, member.deskFile || null);
  }
}

/* ==================== POPOVER SESSION SWITCHER ==================== */
const convBtn = document.getElementById("conv-switcher-btn");
const convPopover = document.getElementById("conv-popover");

function positionConvPopover() {
  if (!convBtn || !convPopover) return;
  const r = convBtn.getBoundingClientRect();
  const popW = Math.min(340, window.innerWidth - 20);
  const left = Math.max(10, Math.min(r.left, window.innerWidth - popW - 10));
  const top = Math.max(42, Math.round(r.bottom + 6));
  convPopover.style.left = `${Math.round(left)}px`;
  convPopover.style.top = `${top}px`;
}

function closeConvPopover() {
  if (!convPopover) return;
  if (typeof convPopover.hidePopover === "function" && convPopover.matches(":popover-open")) {
    convPopover.hidePopover();
  } else {
    convPopover.classList.remove(":popover-open");
  }
}

function renderConvPopover() {
  if (!convPopover) return;
  convPopover.textContent = "";

  const heading = document.createElement("div");
  heading.className = "conv-popover-heading";
  heading.textContent = "切换协作项目会话";
  convPopover.appendChild(heading);

  const items = swarmList.length > 0
    ? swarmList.filter(Boolean)
    : (currentSnapshot && currentSnapshot.swarmId
        ? [{
            id: currentSnapshot.swarmId,
            displayTitle: currentConvView.convTitle,
            title: currentConvView.fullTitle,
            members: Array.isArray(currentSnapshot.members) ? currentSnapshot.members.length : 1,
            live: (currentSnapshot.counts && currentSnapshot.counts.working > 0) || false,
          }]
        : []);

  if (items.length === 0) {
    const emptyDiv = document.createElement("div");
    emptyDiv.className = "conv-option-sub";
    emptyDiv.style.padding = "8px";
    emptyDiv.textContent = "当前暂无可切换的历史协作会话";
    convPopover.appendChild(emptyDiv);
    return;
  }

  items.forEach((sw) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "conv-option-btn";
    const isCurrent = currentSnapshot && sw.id === currentSnapshot.swarmId;
    if (isCurrent) {
      btn.setAttribute("aria-current", "true");
    }

    const main = document.createElement("div");
    main.className = "conv-option-main";

    const cleanTitle = humanizeSessionTitle(sw);
    const title = document.createElement("span");
    title.className = "conv-option-title";
    title.textContent = stripEllipsis(cleanTitle);

    const sub = document.createElement("span");
    sub.className = "conv-option-sub";
    sub.textContent = sw.id ? `会话 ${String(sw.id).slice(0, 8)}` : "";

    main.appendChild(title);
    main.appendChild(sub);

    const badge = document.createElement("span");
    badge.className = "conv-option-badge";
    const mCount = typeof sw.members === "number" ? sw.members : 0;
    badge.textContent = sw.live ? `活跃 · ${mCount}席` : `${mCount}席`;

    btn.appendChild(main);
    btn.appendChild(badge);

    btn.addEventListener("click", () => {
      closeConvPopover();
      if (sw.id && (!currentSnapshot || sw.id !== currentSnapshot.swarmId)) {
        switchSession(sw.id);
      }
      if (convBtn) convBtn.focus();
    });

    convPopover.appendChild(btn);
  });
}

/* ==================== RENDER TOPBAR, MONET STAGE, COCKPIT, ROSTER & TIMELINE ==================== */
function selectWave(idx) {
  const waves = currentConvView.waves || [];
  state.wave = Math.min(Math.max(0, idx), Math.max(0, waves.length - 1));
  state.userSelectedWave = true;
  state.highlightedAgent = null;
  if (loungeScroll) loungeScroll.scrollTop = 0;
  syncUrl();
  renderAll();
}

function selectFolioTab(tab) {
  if (!VALID_TABS.has(tab) || state.folioTab === tab) return;
  state.folioTab = tab;
  document.documentElement.dataset.folioTab = state.folioTab;
  syncFolioTabsUI();
  syncUrl();
}

function renderTopBar() {
  const titleEl = document.getElementById("conv-current-title");
  if (titleEl) {
    titleEl.textContent = stripEllipsis(currentConvView.convTitle || "群聊看板");
  }

  const dotEl = document.getElementById("topbar-status-dot");
  if (dotEl && currentConvView.cockpit) {
    dotEl.dataset.tone = currentConvView.cockpit.statusTone || "waiting";
  }

  const waves = Array.isArray(currentConvView.waves) ? currentConvView.waves : [];
  const waveTabsEl = document.getElementById("wave-tabs");
  if (waveTabsEl) {
    waveTabsEl.textContent = "";
    waves.forEach((w, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.role = "tab";
      btn.className = "hairline-btn wave-tab-btn";
      btn.textContent = stripEllipsis(w.tabLabel || `第${w.waveNum || idx + 1}轮`);
      btn.setAttribute("aria-selected", idx === state.wave ? "true" : "false");
      btn.addEventListener("click", () => {
        selectWave(idx);
        const nextBtns = document.querySelectorAll("#wave-tabs .wave-tab-btn");
        if (nextBtns[idx]) nextBtns[idx].focus();
      });
      waveTabsEl.appendChild(btn);
    });
  }

  document.querySelectorAll(".view-btn").forEach((btn) => {
    const mode = btn.dataset.viewMode;
    btn.setAttribute("aria-pressed", mode === state.view ? "true" : "false");
  });

  syncStageChromeUI();
}

function renderLounge(wave) {
  const coordSanctuary = document.getElementById("coordinator-sanctuary");
  const deptsFlow = document.getElementById("departments-flow");
  if (!coordSanctuary || !deptsFlow || !wave) return;

  coordSanctuary.textContent = "";
  deptsFlow.textContent = "";

  const coordData = Object.assign(
    { id: "coordinator", name: "coordinator", rawHandle: "coordinator", displayName: "主控统筹", avatarKey: "antigravity-floating" },
    wave.coordinator || {},
  );
  coordData.id = coordData.id || coordData.name || "coordinator";
  coordSanctuary.appendChild(createSeatElement(coordData, true, true));

  const depts = Array.isArray(wave.departments) ? wave.departments : [];
  let workerFocusRemaining = 3;

  depts.forEach((dept, deptIdx) => {
    if (!dept.members || !dept.members.length) return;

    const tone = resolveDeptTone(dept, deptIdx);
    const section = document.createElement("section");
    section.className = "dept-clearing";
    section.dataset.deptTone = tone;
    const captionText = formatDeptCaption(dept);
    section.setAttribute("aria-label", captionText);

    const ribbon = document.createElement("div");
    ribbon.className = "gallery-caption-ribbon";

    const lineLeft = document.createElement("span");
    lineLeft.className = "caption-hairline is-left";
    lineLeft.setAttribute("aria-hidden", "true");

    const badge = document.createElement("div");
    badge.className = "gallery-caption-badge";

    const dot = document.createElement("span");
    dot.className = "dept-pigment-dot";
    dot.setAttribute("aria-hidden", "true");

    const label = document.createElement("span");
    label.textContent = captionText;

    badge.appendChild(dot);
    badge.appendChild(label);

    const lineRight = document.createElement("span");
    lineRight.className = "caption-hairline is-right";
    lineRight.setAttribute("aria-hidden", "true");

    ribbon.appendChild(lineLeft);
    ribbon.appendChild(badge);
    ribbon.appendChild(lineRight);

    const grid = document.createElement("div");
    grid.className = "dept-cloud-grid";

    const focusIdx = workerFocusRemaining > 0 ? pickDeptFocusIndex(dept.members) : -1;
    if (focusIdx !== -1) workerFocusRemaining--;

    dept.members.forEach((m, mIdx) => {
      const normalized = Object.assign({}, m, { id: m.id || m.name });
      grid.appendChild(createSeatElement(normalized, false, mIdx === focusIdx));
    });

    section.appendChild(ribbon);
    section.appendChild(grid);
    deptsFlow.appendChild(section);
  });
}

function renderMissionCockpit(wave) {
  const cockpit = currentConvView.cockpit;
  if (!cockpit) return;

  const titleEl = document.getElementById("cockpit-title");
  const pillEl = document.getElementById("cockpit-status-pill");
  const goalEl = document.getElementById("cockpit-goal");
  const barEl = document.getElementById("cockpit-progressbar");
  const fillEl = document.getElementById("cockpit-progress-fill");
  const countsEl = document.getElementById("cockpit-counts");
  const pctEl = document.getElementById("cockpit-pct");
  const stepperEl = document.getElementById("milestone-stepper");
  const focusStripEl = document.getElementById("cockpit-focus-strip");
  const focusPrefixEl = document.getElementById("cockpit-focus-prefix");
  const focusTextEl = document.getElementById("cockpit-focus-text");
  const rosterBtn = document.getElementById("tab-btn-roster");
  const timelineBtn = document.getElementById("tab-btn-timeline");

  if (titleEl) titleEl.textContent = stripEllipsis(cockpit.titleZh || currentConvView.convTitle || "群聊看板");
  if (pillEl) {
    pillEl.dataset.tone = cockpit.statusTone || "waiting";
    pillEl.textContent = cockpit.coreTotal > 0 && cockpit.statusTone === "done"
      ? `${stripEllipsis(cockpit.statusBadgeZh)} ${cockpit.corePct}%`
      : stripEllipsis(cockpit.statusBadgeZh || "待命中");
  }
  if (goalEl) {
    goalEl.textContent = `目标：${stripEllipsis(cockpit.goalZh || "协同推进团队目标")}`;
  }

  const pct = Math.max(0, Math.min(100, Number(cockpit.corePct) || 0));
  if (barEl) barEl.setAttribute("aria-valuenow", String(pct));
  if (fillEl) fillEl.style.width = `${pct}%`;
  if (countsEl) countsEl.textContent = stripEllipsis(cockpit.countsLineZh || "");
  if (pctEl) pctEl.textContent = `${pct}%`;

  if (stepperEl) {
    stepperEl.textContent = "";
    const stages = Array.isArray(cockpit.stages) ? cockpit.stages : [];
    stages.forEach((st, idx) => {
      const li = document.createElement("li");
      li.className = "milestone-step";
      li.dataset.state = st.state || "pending";

      const dot = document.createElement("span");
      dot.className = "milestone-dot";
      dot.setAttribute("aria-hidden", "true");
      dot.textContent = st.state === "done" ? "✓" : st.state === "active" ? "●" : String(idx + 1);

      const lbl = document.createElement("span");
      lbl.textContent = stripEllipsis(st.label || "");

      li.appendChild(dot);
      li.appendChild(lbl);
      stepperEl.appendChild(li);

      if (idx < stages.length - 1) {
        const conn = document.createElement("li");
        conn.className = "milestone-connector" + (st.state === "done" ? " is-done" : "");
        conn.setAttribute("aria-hidden", "true");
        stepperEl.appendChild(conn);
      }
    });
  }

  if (focusStripEl) focusStripEl.dataset.tone = cockpit.statusTone || "waiting";
  if (focusPrefixEl) focusPrefixEl.textContent = `${stripEllipsis(cockpit.liveFocusPrefixZh || "当前动态")}：`;
  if (focusTextEl) {
    focusTextEl.textContent = "";
    appendLockedCjkText(focusTextEl, cockpit.liveFocusZh || "");
  }

  const rosterCount = Array.isArray(wave && wave.members) ? wave.members.length : 0;
  const timelineCount = Array.isArray(wave && wave.chatItems) ? wave.chatItems.length : 0;
  if (rosterBtn) rosterBtn.textContent = `全员分工 · ${rosterCount}`;
  if (timelineBtn) timelineBtn.textContent = `中文进展流 · ${timelineCount}`;
}

function buildMetricsChipRow(metrics) {
  if (!Array.isArray(metrics) || metrics.length === 0) return null;
  const wrap = document.createElement("div");
  wrap.className = "metrics-chip-row";
  metrics.slice(0, 3).forEach((m) => {
    const chip = document.createElement("span");
    chip.className = "metric-chip";
    chip.dataset.tone = m.tone || "neutral";
    chip.textContent = stripEllipsis(m.label || "");
    wrap.appendChild(chip);
  });
  return wrap;
}

function buildRawReceiptDetails(detailLines, labelText = "查看原始技术回执") {
  if (!Array.isArray(detailLines) || detailLines.length === 0) return null;
  const details = document.createElement("details");
  details.className = "raw-log-details";
  details.addEventListener("click", (ev) => ev.stopPropagation());

  const summary = document.createElement("summary");
  const caret = document.createElement("span");
  caret.className = "summary-caret";
  caret.textContent = "▸";
  const labelSpan = document.createElement("span");
  labelSpan.textContent = stripEllipsis(labelText);
  summary.appendChild(caret);
  summary.appendChild(labelSpan);

  const sheet = document.createElement("div");
  sheet.className = "raw-log-sheet";
  detailLines.forEach((line) => {
    const lineDiv = document.createElement("div");
    lineDiv.textContent = stripEllipsis(line);
    sheet.appendChild(lineDiv);
  });

  details.appendChild(summary);
  details.appendChild(sheet);
  return details;
}

function renderRosterTab(wave) {
  const listEl = document.getElementById("roster-list");
  if (!listEl || !wave) return;
  listEl.textContent = "";

  const members = Array.isArray(wave.members) ? wave.members.filter(Boolean) : [];
  members.forEach((member) => {
    const agentId = member.id || member.name;
    const isCoord = member.role === "coordinator" || agentId === "coordinator";
    const spriteKey = resolveSpriteKey(member);

    const card = document.createElement("article");
    card.className = "member-brief-card" + (isCoord ? " is-coord-card" : "");
    card.dataset.agent = agentId;
    card.tabIndex = 0;
    if (state.highlightedAgent === agentId) {
      card.classList.add("is-highlighted");
    }

    const head = document.createElement("div");
    head.className = "brief-card-head";

    const idGroup = document.createElement("div");
    idGroup.className = "brief-card-id";

    const avatar = document.createElement("img");
    avatar.className = "roster-avatar";
    avatar.width = 32;
    avatar.height = 32;
    avatar.src = resolvePortraitUri(member, spriteKey);
    avatar.alt = stripEllipsis(member.displayName || agentId);

    const names = document.createElement("div");
    names.className = "brief-card-names";

    const roleSpan = document.createElement("span");
    roleSpan.className = "brief-role-name";
    roleSpan.textContent = stripEllipsis(member.displayName || agentId);

    const handleSpan = document.createElement("span");
    handleSpan.className = "brief-raw-handle";
    handleSpan.textContent = `@${member.rawHandle || agentId}`;

    names.appendChild(roleSpan);
    names.appendChild(handleSpan);
    idGroup.appendChild(avatar);
    idGroup.appendChild(names);

    const statusTag = document.createElement("span");
    statusTag.className = "brief-status-tag";
    statusTag.dataset.tone = member.statusTone || "waiting";
    statusTag.textContent = stripEllipsis(member.statusLabelZh || "待命");

    head.appendChild(idGroup);
    head.appendChild(statusTag);
    card.appendChild(head);

    const linesWrap = document.createElement("div");
    linesWrap.className = "brief-lines";

    const scopeLine = document.createElement("div");
    scopeLine.className = "brief-line";
    const scopeKey = document.createElement("span");
    scopeKey.className = "brief-key";
    scopeKey.textContent = "负责";
    const scopeVal = document.createElement("span");
    scopeVal.className = "brief-val is-scope";
    appendLockedCjkText(scopeVal, member.taskScopeZh || "参与本轮核心协作交付");
    scopeLine.appendChild(scopeKey);
    scopeLine.appendChild(scopeVal);
    linesWrap.appendChild(scopeLine);

    const outLine = document.createElement("div");
    outLine.className = "brief-line";
    const outKey = document.createElement("span");
    outKey.className = "brief-key";
    outKey.textContent = "进展";
    const outVal = document.createElement("span");
    outVal.className = "brief-val";
    appendLockedCjkText(outVal, member.latestOutcomeZh || "就绪待命中");
    outLine.appendChild(outKey);
    outLine.appendChild(outVal);
    linesWrap.appendChild(outLine);

    card.appendChild(linesWrap);

    const chipsRow = buildMetricsChipRow(member.metrics);
    if (chipsRow) card.appendChild(chipsRow);

    if (Array.isArray(member.deliverables) && member.deliverables.length > 0) {
      const filesWrap = document.createElement("div");
      filesWrap.className = "card-files-list";
      member.deliverables.forEach((f) => {
        const fBtn = document.createElement("button");
        fBtn.type = "button";
        fBtn.className = "parchment-file-slip";
        const fName = stripEllipsis(f.name || "产物");
        const fSize = f.sizeLabel ? ` · ${stripEllipsis(f.sizeLabel)}` : "";
        fBtn.textContent = `📜 ${fName}${fSize}`;
        fBtn.title = `打开文件：${stripEllipsis(f.path || fName)}`;
        fBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          openDeliverableFile(member, f, false);
        });
        filesWrap.appendChild(fBtn);
      });
      card.appendChild(filesWrap);
    }

    const detailsEl = buildRawReceiptDetails(member.rawDetailLines, "查看原始技术回执");
    if (detailsEl) card.appendChild(detailsEl);

    card.addEventListener("click", () => {
      focusAgentAcrossStageAndFolio(agentId, member, "roster");
    });
    card.addEventListener("keydown", (ev) => {
      if (ev.target === card && (ev.key === "Enter" || ev.key === " ")) {
        ev.preventDefault();
        focusAgentAcrossStageAndFolio(agentId, member, "roster");
      }
    });

    listEl.appendChild(card);
  });

  if (wave.overflowWorkersCount > 0) {
    const rosterNote = document.createElement("button");
    rosterNote.type = "button";
    rosterNote.className = "chat-roster-note";
    rosterNote.textContent = `画境聚焦当前 ${wave.members.length} 席 · 另有 ${wave.overflowWorkersCount} 位前期归档成员（点击查阅）`;
    rosterNote.addEventListener("click", () => {
      const namesList = (wave.overflowWorkerNames || []).join("、");
      openArtifactDialog(
        wave.coordinator || { name: "coordinator", displayName: "主控统筹", statusLabelZh: "全员花名册" },
        null,
        `当前画境与分工列表聚焦最新活跃 ${wave.members.length} 席。\n\n其余 ${wave.overflowWorkersCount} 位前期轮次归档成员：\n${namesList}`,
      );
    });
    listEl.appendChild(rosterNote);
  }

  const watchdogs = Array.isArray(currentConvView.watchdogs) ? currentConvView.watchdogs : [];
  if (watchdogs.length > 0) {
    const wd = document.createElement("div");
    wd.className = "roster-watchdog-footer";
    const handles = watchdogs.map((w) => `@${w.name}`).join("、");
    wd.textContent = `后台静默值守：${watchdogs.length} 位巡检哨兵（${handles}）`;
    listEl.appendChild(wd);
  }
}

function renderTimelineTab(wave, scrollToBottom = false) {
  const waveTabsEl = document.getElementById("timeline-wave-tabs");
  const waveMetaEl = document.getElementById("timeline-wave-meta");
  const timelinePanel = document.getElementById("timeline-panel");
  const streamInner = document.getElementById("chat-stream-inner");
  if (!streamInner || !wave) return;

  const waves = Array.isArray(currentConvView.waves) ? currentConvView.waves : [];
  if (waveTabsEl) {
    waveTabsEl.textContent = "";
    waves.forEach((w, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.role = "tab";
      btn.className = "timeline-wave-btn";
      btn.textContent = stripEllipsis(w.tabLabel || `第${w.waveNum || idx + 1}轮`);
      btn.setAttribute("aria-selected", idx === state.wave ? "true" : "false");
      btn.addEventListener("click", () => selectWave(idx));
      waveTabsEl.appendChild(btn);
    });
  }

  if (waveMetaEl) {
    const subParts = [];
    if (wave.timeRange) subParts.push(`时段 ${stripEllipsis(wave.timeRange)}`);
    subParts.push(`${(wave.chatItems || []).length} 条进展`);
    waveMetaEl.textContent = subParts.join(" · ");
  }

  streamInner.textContent = "";

  const membersMap = new Map();
  if (wave.coordinator) membersMap.set(wave.coordinator.name || "coordinator", wave.coordinator);
  (wave.members || []).forEach((m) => {
    if (m && m.name) membersMap.set(m.name, m);
  });

  if (wave.hiddenEarlierCount > 0) {
    const banner = document.createElement("div");
    banner.className = "chat-earlier-banner";
    banner.textContent = `已收纳本轮早期 ${wave.hiddenEarlierCount} 条过程记录 · 当前展示核心节点`;
    streamInner.appendChild(banner);
  }

  const items = Array.isArray(wave.chatItems) ? wave.chatItems : [];
  items.forEach((item) => {
    const isCoord = Boolean(item.isCoordinator || item.agent === "coordinator");
    const agentName = item.agent || (isCoord ? "coordinator" : "worker");
    const roleNameZh = stripEllipsis(item.agentRoleZh || (isCoord ? "主控统筹" : agentName));
    const memberObj = membersMap.get(agentName) || {
      id: agentName,
      name: agentName,
      rawHandle: agentName,
      displayName: roleNameZh,
    };
    const spriteKey = isCoord ? "gemini" : resolveSpriteKey(agentName, membersMap);

    const row = document.createElement("div");
    row.className = "chat-row " + (isCoord ? "is-coord" : "is-worker");
    row.dataset.agent = agentName;
    if (item.target) row.dataset.target = item.target;
    if (
      state.highlightedAgent &&
      (agentName === state.highlightedAgent || item.target === state.highlightedAgent)
    ) {
      row.classList.add("is-highlighted");
    }

    const avatar = document.createElement("img");
    avatar.className = "chat-avatar chibi-avatar";
    avatar.width = 34;
    avatar.height = 34;
    avatar.dataset.chibiKey = memberObj.avatarKey || spriteKey;
    avatar.src = resolvePortraitUri(memberObj, spriteKey);
    avatar.alt = roleNameZh;

    const col = document.createElement("div");
    col.className = "chat-col";

    const senderLine = document.createElement("div");
    senderLine.className = "chat-sender-line";

    const senderSpan = document.createElement("span");
    senderSpan.className = "chat-sender-name";
    senderSpan.textContent = roleNameZh;
    senderSpan.title = `@${agentName}`;
    senderLine.appendChild(senderSpan);

    if (item.targetRoleZh || item.target) {
      const targetChip = document.createElement("span");
      targetChip.className = "chat-target-badge";
      targetChip.textContent = `→ ${stripEllipsis(item.targetRoleZh || item.target)}`;
      if (item.target) targetChip.title = `@${item.target}`;
      senderLine.appendChild(targetChip);
    }

    if (item.actionLabelZh) {
      const actionBadge = document.createElement("span");
      actionBadge.className = "action-badge";
      actionBadge.dataset.tone = item.actionTone || "muted";
      actionBadge.textContent = stripEllipsis(item.actionLabelZh);
      senderLine.appendChild(actionBadge);
    }

    if (item.timeShort) {
      const timeSpan = document.createElement("span");
      timeSpan.className = "chat-time";
      timeSpan.textContent = stripEllipsis(item.timeShort);
      senderLine.appendChild(timeSpan);
    }

    const bubble = document.createElement("div");
    bubble.className = "chat-bubble";

    const proseP = document.createElement("p");
    proseP.className = "chat-prose";
    proseP.appendChild(formatCleanProseFragment(item.prose || ""));
    bubble.appendChild(proseP);

    const chipsRow = buildMetricsChipRow(item.metrics);
    if (chipsRow) bubble.appendChild(chipsRow);

    if (Array.isArray(item.files) && item.files.length) {
      const filesWrap = document.createElement("div");
      filesWrap.className = "chat-files-list";
      item.files.forEach((f) => {
        const fBtn = document.createElement("button");
        fBtn.type = "button";
        fBtn.className = "parchment-file-slip";
        const fName = stripEllipsis(f.name || "附件");
        const fSize = f.sizeLabel ? ` · ${stripEllipsis(f.sizeLabel)}` : "";
        fBtn.textContent = `📜 ${fName}${fSize}`;
        fBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          openDeliverableFile(memberObj, f, false);
        });
        filesWrap.appendChild(fBtn);
      });
      bubble.appendChild(filesWrap);
    }

    const detailsEl = buildRawReceiptDetails(item.detailLines, item.disclosureLabel || "查看原始技术回执");
    if (detailsEl) bubble.appendChild(detailsEl);

    col.appendChild(senderLine);
    col.appendChild(bubble);

    row.appendChild(avatar);
    row.appendChild(col);

    row.tabIndex = 0;
    row.addEventListener("click", () => {
      const focusKey = isCoord && item.target ? item.target : agentName;
      focusAgentAcrossStageAndFolio(focusKey, memberObj, "chat");
    });
    row.addEventListener("keydown", (ev) => {
      if (ev.target === row && (ev.key === "Enter" || ev.key === " ")) {
        ev.preventDefault();
        const focusKey = isCoord && item.target ? item.target : agentName;
        focusAgentAcrossStageAndFolio(focusKey, memberObj, "chat");
      }
    });

    streamInner.appendChild(row);
  });

  if (scrollToBottom && timelinePanel && !timelinePanel.hidden) {
    timelinePanel.scrollTop = timelinePanel.scrollHeight;
  }
}

function renderAll(scrollToLatestChat = false) {
  document.documentElement.dataset.view = state.view;
  document.documentElement.dataset.bubbles = state.bubbles;
  document.documentElement.dataset.folioTab = state.folioTab;

  const waves = currentConvView.waves || [];
  state.wave = Math.min(Math.max(0, state.wave), Math.max(0, waves.length - 1));
  const wave = waves[state.wave];

  renderConvPopover();
  renderTopBar();
  renderLounge(wave);
  renderMissionCockpit(wave);
  renderRosterTab(wave);
  renderTimelineTab(wave, scrollToLatestChat);
  syncFolioTabsUI();

  if (silkStage) {
    silkStage.resize();
    silkStage.syncLoop();
  }
}

/* ==================== LIVE SNAPSHOT APPLICATION & MCP POLLING ==================== */
function applySnapshot(nextSnapshot, isSwitchOrInitial = false) {
  if (!nextSnapshot) return;
  if (nextSnapshot.unchanged) {
    consecutiveUnchanged += 1;
    return;
  }
  const prevSwarmId = currentSnapshot && currentSnapshot.swarmId;
  const isNewSession = isSwitchOrInitial || nextSnapshot.swarmId !== prevSwarmId;
  consecutiveUnchanged = 0;
  currentSnapshot = nextSnapshot;
  currentConvView = snapshotToWavesView(nextSnapshot);

  const waves = currentConvView.waves || [];
  if (isNewSession) {
    state.highlightedAgent = null;
    if (isSwitchOrInitial && state.userSelectedWave && params.has("wave")) {
      state.wave = clampInt(params.get("wave"), 0, Math.max(0, waves.length - 1), Math.max(0, waves.length - 1));
      state.userSelectedWave = false;
    } else {
      state.wave = Math.max(0, waves.length - 1);
      state.userSelectedWave = false;
    }
    if (loungeScroll) loungeScroll.scrollTop = 0;
  } else if (!state.userSelectedWave) {
    state.wave = Math.max(0, waves.length - 1);
  } else {
    state.wave = Math.min(state.wave, Math.max(0, waves.length - 1));
  }

  renderAll(isNewSession);
}

let queuedSessionSwitch = null;
let pollEpoch = 0;

function scheduleNextPoll() {
  if (pollTimer) clearTimeout(pollTimer);
  if (document.hidden || !mcpApp || !mcpConnected) return;
  const delayMs = consecutiveUnchanged >= 5 ? 10000 : 2500;
  pollTimer = setTimeout(() => runPoll(), delayMs);
}

async function runPoll(forceConversationId) {
  if (document.hidden || !mcpApp || !mcpConnected) return;
  if (inFlight) {
    if (forceConversationId) queuedSessionSwitch = forceConversationId;
    return;
  }
  inFlight = true;
  const myEpoch = pollEpoch;
  try {
    const args = {};
    if (forceConversationId) {
      args.conversationId = forceConversationId;
    } else if (queuedSessionSwitch) {
      args.conversationId = queuedSessionSwitch;
      queuedSessionSwitch = null;
    } else if (currentSnapshot && currentSnapshot.swarmId && (!requestedConversationId || currentSnapshot.swarmId === requestedConversationId)) {
      args.conversationId = currentSnapshot.swarmId;
      if (currentSnapshot.etag) args.etag = currentSnapshot.etag;
    } else if (requestedConversationId) {
      args.conversationId = requestedConversationId;
    }
    const res = await mcpApp.callServerTool({ name: "poll_hive_snapshot", arguments: args });
    if (myEpoch !== pollEpoch) return;
    if (res && res.isError) {
      consecutiveUnchanged += 1;
    } else if (res && res.structuredContent) {
      applySnapshot(res.structuredContent, Boolean(forceConversationId));
    }
  } catch {
    consecutiveUnchanged += 1;
  } finally {
    inFlight = false;
    if (queuedSessionSwitch && !document.hidden && mcpApp && mcpConnected) {
      const nextTarget = queuedSessionSwitch;
      queuedSessionSwitch = null;
      runPoll(nextTarget);
      return;
    }
    scheduleNextPoll();
  }
}

async function fetchSwarmList() {
  if (!mcpApp || !mcpConnected) return;
  try {
    const res = await mcpApp.callServerTool({ name: "list_swarms", arguments: { limit: 12 } });
    if (res && res.structuredContent && Array.isArray(res.structuredContent.swarms)) {
      swarmList = res.structuredContent.swarms.filter(Boolean);
      renderConvPopover();
    }
  } catch {
    // Graceful fallback
  }
}

function switchSession(targetId) {
  if (!targetId) return;
  pollEpoch += 1;
  requestedConversationId = targetId;
  state.userSelectedWave = false;
  if (mcpApp && mcpConnected) {
    consecutiveUnchanged = 0;
    if (inFlight) {
      queuedSessionSwitch = targetId;
    } else {
      runPoll(targetId);
    }
    return;
  }
  const embeddedMap = getEmbeddedSnapshotsMap();
  if (embeddedMap && embeddedMap[targetId]) {
    applySnapshot(embeddedMap[targetId], true);
    syncUrl();
  }
}

/* ==================== HOST CONTEXT HANDLER ==================== */
function applyHostSurfaceContext(ctx) {
  if (ctx && ctx.containerDimensions && typeof ctx.containerDimensions.maxHeight === "number") {
    const targetH = Math.max(420, Math.min(760, Math.floor(ctx.containerDimensions.maxHeight)));
    document.documentElement.dataset.surface = "inline";
    document.documentElement.style.setProperty("--inline-frame-h", `${targetH}px`);
    if (!userLockedView) {
      state.view = "split";
      document.documentElement.dataset.view = state.view;
    }
    if (silkStage) silkStage.resize();
  }
}

/* ==================== UI EVENT WIRING ==================== */
function wireEvents() {
  document.querySelectorAll(".realm-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextIdx = clampInt(btn.dataset.realmIdx, 0, 1, 0);
      if (nextIdx === state.realm) return;
      state.realm = nextIdx;
      syncStageChromeUI();
      syncUrl();
      if (silkStage) silkStage.setRealm(nextIdx);
    });
  });

  if (bubblesToggleBtn) {
    bubblesToggleBtn.addEventListener("click", () => {
      state.bubbles = state.bubbles === "all" ? "focus" : "all";
      syncStageChromeUI();
      syncUrl();
    });
  }

  if (silkPauseBtn) {
    silkPauseBtn.addEventListener("click", () => {
      state.silkPaused = !state.silkPaused;
      if (silkStage) silkStage.setPaused(state.silkPaused);
      syncStageChromeUI();
      syncUrl();
    });
  }

  document.querySelectorAll(".folio-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextTab = btn.dataset.folioTab;
      if (nextTab) selectFolioTab(nextTab);
    });
  });

  document.querySelectorAll(".view-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.viewMode;
      if (!VALID_VIEWS.has(mode) || mode === state.view) return;
      state.view = mode;
      userLockedView = true;
      document.documentElement.dataset.view = mode;
      syncUrl();
      renderTopBar();
      if (silkStage) {
        silkStage.resize();
        silkStage.syncLoop();
        window.setTimeout(() => {
          silkStage.resize();
          silkStage.renderFrame(0);
        }, 40);
      }
    });
  });

  if (convBtn && convPopover) {
    convBtn.addEventListener("click", () => {
      if (typeof convPopover.togglePopover === "function") {
        if (convPopover.matches(":popover-open")) {
          convPopover.hidePopover();
        } else {
          fetchSwarmList();
          renderConvPopover();
          positionConvPopover();
          convPopover.showPopover();
          const curOpt = convPopover.querySelector('[aria-current="true"]');
          if (curOpt) curOpt.focus({ preventScroll: true });
        }
      } else {
        renderConvPopover();
        positionConvPopover();
        convPopover.classList.toggle(":popover-open");
      }
    });

    convPopover.addEventListener("toggle", (ev) => {
      const open = ev.newState === "open";
      convBtn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) positionConvPopover();
    });
  }

  window.addEventListener("resize", () => {
    if (!userLockedView) {
      const autoView = defaultViewForViewport();
      if (autoView !== state.view) {
        state.view = autoView;
        document.documentElement.dataset.view = autoView;
        renderTopBar();
      }
    }
    if (convPopover && convPopover.matches(":popover-open")) {
      positionConvPopover();
    }
    if (silkStage) {
      silkStage.resize();
      silkStage.syncLoop();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (pollTimer) clearTimeout(pollTimer);
    } else {
      scheduleNextPoll();
    }
  });
}

function waitForVisibleImages() {
  const imgs = Array.from(document.querySelectorAll("img")).filter(
    (im) => im.offsetParent !== null && im.getAttribute("src"),
  );
  return Promise.all(
    imgs.map((im) => {
      if (im.complete && im.naturalWidth > 0) return Promise.resolve();
      return new Promise((res) => {
        const timer = window.setTimeout(res, 2000);
        const done = () => {
          window.clearTimeout(timer);
          res();
        };
        im.addEventListener("load", done, { once: true });
        im.addEventListener("error", done, { once: true });
      });
    }),
  );
}

/* ==================== BOOTSTRAP ==================== */
async function bootstrap() {
  wireEvents();

  const embeddedMap = getEmbeddedSnapshotsMap();
  if (requestedConversationId && embeddedMap && embeddedMap[requestedConversationId]) {
    applySnapshot(embeddedMap[requestedConversationId], true);
  } else if (window.__HIVE_EMBEDDED_SNAPSHOT__) {
    applySnapshot(window.__HIVE_EMBEDDED_SNAPSHOT__, true);
  } else {
    renderAll(false);
  }

  const stageReadyPromise = (async () => {
    if (silkStage) {
      await silkStage.init();
      if (state.silkPaused) silkStage.setPaused(true);
      silkStage.resize();
      silkStage.renderFrame(0.02);
      silkStage.syncLoop();
    }
    await waitForVisibleImages();
  })();

  if (window.__HIVE_EMBEDDED_SNAPSHOT__ || (requestedConversationId && embeddedMap && embeddedMap[requestedConversationId])) {
    await stageReadyPromise;
    document.documentElement.dataset.ready = "1";
    return;
  }

  // Live MCP App SDK wiring: register ALL handlers BEFORE await app.connect()!
  const app = new App({ name: "agy-hive-studio", version: "6.1.0" });
  mcpApp = app;

  app.ontoolinput = ({ arguments: args }) => {
    if (args && typeof args.conversationId === "string" && args.conversationId.trim()) {
      requestedConversationId = args.conversationId.trim();
    }
  };

  app.ontoolresult = (result) => {
    if (result && result.structuredContent) {
      applySnapshot(result.structuredContent, true);
      document.documentElement.dataset.ready = "1";
    }
  };

  app.onhostcontextchanged = (ctx) => {
    applyHostSurfaceContext(ctx);
  };

  try {
    const connectTimeoutMs = window.parent === window ? 800 : 8000;
    const connectPromise = app.connect().then(async () => {
      if (!mcpConnected) {
        mcpConnected = true;
        applyHostSurfaceContext(app.getHostContext());
        await Promise.all([runPoll(requestedConversationId), fetchSwarmList()]);
      }
      return true;
    }).catch(() => false);
    await Promise.race([
      connectPromise,
      new Promise((resolve) => setTimeout(() => resolve(false), connectTimeoutMs)),
    ]);
  } catch {
    // Standalone open without MCP host
  } finally {
    await stageReadyPromise;
    document.documentElement.dataset.ready = "1";
  }
}

bootstrap();
