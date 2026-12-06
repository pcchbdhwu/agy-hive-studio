/**
 * agy-hive-studio v3.2 — POP MART / Apple Arcade 3D Soft-Clay Skep Beehive SVG Renderer.
 * - Unified SVG diorama stack:
 *     skep clay bell body (with 4 stacked curved clay-roll grooves extending into upper shoulders)
 *     -> warm elliptical dome contact shadow (blur 6px)
 *     -> 100% OPAQUE q-hive-dome.webp (zero ghost mask fade!)
 *     -> 3D glossy jelly teardrop honey valance (8 varied teardrops + dark rim + white tip speculars)
 *        lapping 9px IN FRONT OF the dome base so the dome sits genuinely sunk in liquid honey!
 *     -> wide-mode upper skep shoulder 3D props (q-honeypot-icon left + q-comb-icon right)
 *     -> hex-conforming working glow -> carved 3D alcoves -> individualized Q-bees -> labels & pills.
 */

const SVG_NS = "http://www.w3.org/2000/svg";
const SQRT3 = Math.sqrt(3);

export const STATUS_DISPLAY = {
  completed: {
    glyph: "✓",
    text: "✓ 已酿好",
    short: "已酿好",
    pillBg: "#E5F4DB",
    pillBorder: "#BADB9E",
    pillInk: "#2B6112",
  },
  working: {
    glyph: "●",
    text: "● 忙碌中",
    short: "忙碌中",
    pillBg: "#FFE4AD",
    pillBorder: "#F0B44A",
    pillInk: "#8F3F02",
  },
  waiting: {
    glyph: "○",
    text: "○ 待命中",
    short: "待命中",
    pillBg: "#F7EBDA",
    pillBorder: "#E4CFAF",
    pillInk: "#664624",
  },
  aborted: {
    glyph: "✕",
    text: "✕ 已中止",
    short: "已中止",
    pillBg: "#EAE0D0",
    pillBorder: "#D0C2AC",
    pillInk: "#5A4A3A",
  },
  unknown: {
    glyph: "?",
    text: "? 待同步",
    short: "待同步",
    pillBg: "#EAE0D0",
    pillBorder: "#D0C2AC",
    pillInk: "#5A4A3A",
  },
};

const STATUS_RANK = {
  working: 0,
  waiting: 1,
  completed: 2,
  aborted: 3,
  unknown: 4,
};

const SCHOLAR_TITLES = new Set(["审美总监", "外部终审", "系统审计", "架构总师", "视觉监制"]);
const ARTIST_TITLES = new Set(["界面工匠", "蜂巢建造", "技能封装", "软萌精雕"]);

export function pickBeeSpriteKey(member) {
  if (!member || typeof member !== "object") return "qHarvest";
  if (member.role === "coordinator") return "qQueen";
  if (member.status === "working") return "qBusy";
  if (member.status === "waiting") return "qSleepy";

  const title = member.titleZh || "";
  const name = member.name || "";
  if (SCHOLAR_TITLES.has(title) || /critic|astra|audit|architect|opus|review/i.test(name)) {
    return "qScholar";
  }
  if (ARTIST_TITLES.has(title) || /artisan|builder|skill|\bui\b|craft/i.test(name)) {
    return "qArtist";
  }
  return "qHarvest";
}

export function orderMembersForHive(members) {
  const list = Array.isArray(members) ? [...members] : [];
  const queen = list.find((m) => m.role === "coordinator") || null;
  const others = list.filter((m) => m !== queen);
  others.sort((a, b) => {
    const ra = STATUS_RANK[a.status] ?? 4;
    const rb = STATUS_RANK[b.status] ?? 4;
    if (ra !== rb) return ra - rb;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });
  const ordered = queen ? [queen, ...others] : others;
  return ordered.map((m, idx) => ({
    ...m,
    seat: String(idx + 1).padStart(2, "0"),
  }));
}

export function bindButtonKeys(node, activate) {
  node.addEventListener("click", activate);
  node.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      activate();
    } else if (ev.key === " ") {
      ev.preventDefault();
    }
  });
  node.addEventListener("keyup", (ev) => {
    if (ev.key === " ") {
      ev.preventDefault();
      activate();
    }
  });
}

function el(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(node);
  return node;
}

export function roundedHexPath(cx, cy, r, cornerRatio = 0.22) {
  const verts = [];
  for (let i = 0; i < 6; i++) {
    const a = (60 * i * Math.PI) / 180;
    verts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const prev = verts[(i + 5) % 6];
    const curr = verts[i];
    const next = verts[(i + 1) % 6];
    const inX = curr.x + (prev.x - curr.x) * cornerRatio;
    const inY = curr.y + (prev.y - curr.y) * cornerRatio;
    const outX = curr.x + (next.x - curr.x) * cornerRatio;
    const outY = curr.y + (next.y - curr.y) * cornerRatio;
    if (i === 0) parts.push(`M ${inX.toFixed(1)} ${inY.toFixed(1)}`);
    else parts.push(`L ${inX.toFixed(1)} ${inY.toFixed(1)}`);
    parts.push(`Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${outX.toFixed(1)} ${outY.toFixed(1)}`);
  }
  parts.push("Z");
  return parts.join(" ");
}

function buildPortraitSlots(count, cols) {
  if (cols === 4) {
    // col 0 & 2 at stagger 0 -> bottom-left cell sits 0.5*dy higher, opening a cozy corner pocket for lush daisies!
    // Queen at col 2 (top center-right peak), working bee at col 1 (heart), waiting at col 0.
    const colOrder = [2, 1, 0, 3];
    const staggerFor = (col) => (col % 2 === 1 ? 0.5 : 0);
    const slots = [];
    let row = 0;
    while (slots.length < count) {
      for (const col of colOrder) {
        if (slots.length >= count) break;
        slots.push({ col, row, stagger: staggerFor(col) });
      }
      row += 1;
    }
    return slots;
  }

  const midCol = Math.floor(cols / 2);
  const staggerFor = (col) => (Math.abs(col - midCol) % 2 === 1 ? 0.5 : 0);
  const radialCols = [midCol];
  for (let d = 1; d < cols; d++) {
    if (midCol - d >= 0) radialCols.push(midCol - d);
    if (midCol + d < cols) radialCols.push(midCol + d);
  }
  const slots = [];
  let row = 0;
  while (slots.length < count) {
    for (const col of radialCols) {
      if (slots.length >= count) break;
      slots.push({ col, row, stagger: staggerFor(col) });
    }
    row += 1;
  }
  return slots;
}

function layoutPortrait(ordered, containerWidth, viewportHeight) {
  let cols = 3;
  if (containerWidth >= 680) cols = 5;
  else if (ordered.length >= 13) cols = 4;

  const outerPad = containerWidth <= 450 ? 16 : 24;
  const Wc = Math.max(300, containerWidth - outerPad);
  const g = cols === 4 ? (containerWidth <= 450 ? 3.5 : 4.5) : 5;
  const skepSidePad = cols === 4 ? (containerWidth <= 450 ? 16 : 20) : 24;

  const spanFactor = 2 + (cols - 1) * 1.5;
  const slots = buildPortraitSlots(ordered.length, cols);
  let maxYUnit = 1;
  for (const s of slots) {
    const bot = s.row + s.stagger + 1;
    if (bot > maxYUnit) maxYUnit = bot;
  }

  const rawRw = (Wc - skepSidePad * 2 - (cols - 1) * g) / spanFactor;

  // Compute exact dome protrusion & tray allowance so houseBottom + 96 <= viewportH holds with generous margin!
  const vh = viewportHeight || 980;
  const headerEst = containerWidth <= 440 ? 168 : 158;
  const domeEstW = Math.round(Math.max(154, (Wc - 20) * 0.41));
  const domeProtrude = Math.round(domeEstW * 0.942 * 0.71); // 29% sunk into skep top -> 71% above skep crest
  const topArchPad = 44;
  const botBasePad = 28;
  const trayAdd = 28; // thick 30px wooden disc + scalloped moss overlapping skep by 14px
  const bentoPeekTarget = 114;
  const availCombH = Math.max(326, vh - headerEst - domeProtrude - topArchPad - botBasePad - trayAdd - bentoPeekTarget);
  const rawRh = (availCombH - (maxYUnit - 1) * g) / (maxYUnit * SQRT3);

  let R = Math.min(rawRw, rawRh);
  if (cols === 4) R = Math.max(54, Math.min(62, Math.floor(R)));
  else if (cols === 5) R = Math.max(58, Math.min(66, Math.floor(R)));
  else R = Math.max(64, Math.min(80, Math.floor(R)));

  const dx = 1.5 * R + g;
  const dy = SQRT3 * R + g;
  const combW = 2 * R + (cols - 1) * dx;
  const svgW = Math.ceil(Math.min(Wc, combW + skepSidePad * 2));
  const skepVisibleW = svgW - 18;
  const domeW = Math.round(Math.max(152, skepVisibleW * 0.41));
  const domeH = Math.round(domeW * (441 / 468));
  const domeSink = Math.min(Math.round(domeH * 0.29), topArchPad - 4);
  const skepTopY = Math.max(20, domeH - domeSink);

  const offsetX = (svgW - combW) / 2 + R;
  const offsetY = skepTopY + topArchPad + (SQRT3 * R) / 2;

  const nodes = ordered.map((m, i) => {
    const s = slots[i];
    return {
      member: m,
      col: s.col,
      row: s.row,
      x: offsetX + s.col * dx,
      y: offsetY + (s.row + s.stagger) * dy,
      r: R,
      isQueen: m.role === "coordinator",
    };
  });

  const maxNodeY = nodes.reduce((acc, n) => Math.max(acc, n.y + (SQRT3 * n.r) / 2), 180);
  const svgH = Math.ceil(maxNodeY + botBasePad);
  return { svgW, svgH, R, nodes, mode: "portrait", cols, skepTopY, topArchPad, domeW, domeH, domeSink };
}

function generateRadialCoords(count) {
  const base = [
    [0, 0],
    [0, -1], [-1, 0], [1, -1], [-1, 1], [1, 0], [0, 1],
    [-2, 1], [2, -1],
    [-2, 2], [2, 0],
    [-1, 2], [1, 1],
    [0, 2],
    [-2, 3], [2, 1],
    [-2, 0], [2, -2],
    [-1, -1], [1, -2],
  ];
  const used = new Set(base.map(([q, r]) => `${q},${r}`));
  const coords = [...base];
  let ring = 3;
  while (coords.length < count) {
    for (let q = -ring; q <= ring; q++) {
      for (let r = -ring; r <= ring; r++) {
        const s = -q - r;
        if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) !== ring) continue;
        const k = `${q},${r}`;
        if (!used.has(k)) {
          used.add(k);
          coords.push([q, r]);
        }
      }
    }
    ring += 1;
  }
  return coords.slice(0, count);
}

function layoutWide(ordered, stageWidth, viewportHeight) {
  const g = 6;
  const coords = generateRadialCoords(ordered.length);
  const unitPts = coords.map(([q, r]) => ({
    ux: 1.5 * q,
    uy: SQRT3 * (r + q * 0.5),
  }));

  let minUx = Infinity, maxUx = -Infinity, minUy = Infinity, maxUy = -Infinity;
  for (const p of unitPts) {
    if (p.ux < minUx) minUx = p.ux;
    if (p.ux > maxUx) maxUx = p.ux;
    if (p.uy < minUy) minUy = p.uy;
    if (p.uy > maxUy) maxUy = p.uy;
  }

  const spanX = (maxUx - minUx) + 2;
  const spanY = (maxUy - minUy) + SQRT3;

  const vh = viewportHeight || 960;
  const topArchPad = vh <= 920 ? 54 : 60;
  const botBasePad = 36;
  const availW = Math.max(520, stageWidth - 52);
  // Reserve comfortable room for Header (~132px) + opaque dome + topArchPad + botBasePad + 32px tray + top/bot breathing margin
  const availH = Math.max(350, vh - (vh <= 920 ? 440 : 454));

  const RfitW = (availW - 4 * g - 96) / spanX;
  const RfitH = (availH - 4 * g) / spanY;
  const R = Math.max(62, Math.min(75, Math.floor(Math.min(RfitW, RfitH))));

  const dx = 1.5 * R + g;
  const dy = SQRT3 * R + g;
  const rawPts = coords.map(([q, r]) => ({
    x: dx * q,
    y: dy * (r + q * 0.5),
  }));

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of rawPts) {
    if (p.x - R < minX) minX = p.x - R;
    if (p.x + R > maxX) maxX = p.x + R;
    if (p.y - (SQRT3 * R) / 2 < minY) minY = p.y - (SQRT3 * R) / 2;
    if (p.y + (SQRT3 * R) / 2 > maxY) maxY = p.y + (SQRT3 * R) / 2;
  }

  const sidePad = 52;
  const svgW = Math.ceil(maxX - minX + sidePad * 2);
  const skepVisibleW = svgW - 18;
  const domeW = Math.round(Math.max(210, skepVisibleW * 0.406));
  const domeH = Math.round(domeW * (441 / 468));
  const domeSink = Math.min(Math.round(domeH * 0.29), topArchPad - 2);
  const skepTopY = Math.max(24, domeH - domeSink);

  const svgH = Math.ceil(skepTopY + (maxY - minY) + topArchPad + botBasePad);
  const shiftX = sidePad - minX;
  const shiftY = skepTopY + topArchPad - minY;

  const nodes = ordered.map((m, i) => ({
    member: m,
    x: rawPts[i].x + shiftX,
    y: rawPts[i].y + shiftY,
    r: R,
    isQueen: m.role === "coordinator",
  }));

  return { svgW, svgH, R, nodes, mode: "wide", cols: 0, skepTopY, topArchPad, domeW, domeH, domeSink };
}

/**
 * True plump 3D Skep/Bell Beehive dome silhouette starting at y = skepTopY down to svgH - 4.
 */
function buildSkepPath(w, skepTopY, h, mode) {
  const m = 6;
  const left = m + 3;
  const right = w - m - 3;
  const top = skepTopY;
  const bot = h - 4;
  const bodyH = bot - top;
  const midX = w / 2;

  const shoulderY = top + Math.round(bodyH * (mode === "wide" ? 0.30 : 0.145));
  const bellyY = top + Math.round(bodyH * 0.62);
  const baseCurveY = bot - 34;
  const bellyOut = mode === "wide" ? 9 : 5;

  return [
    `M ${(left + 32).toFixed(1)} ${bot.toFixed(1)}`,
    `Q ${left.toFixed(1)} ${bot.toFixed(1)} ${left.toFixed(1)} ${baseCurveY.toFixed(1)}`,
    `C ${(left - bellyOut).toFixed(1)} ${bellyY.toFixed(1)}, ${(left - 2).toFixed(1)} ${(shoulderY + 42).toFixed(1)}, ${(left + 10).toFixed(1)} ${shoulderY.toFixed(1)}`,
    `C ${(left + 22).toFixed(1)} ${(top + 14).toFixed(1)}, ${(midX - w * 0.25).toFixed(1)} ${top.toFixed(1)}, ${midX.toFixed(1)} ${top.toFixed(1)}`,
    `C ${(midX + w * 0.25).toFixed(1)} ${top.toFixed(1)}, ${(right - 22).toFixed(1)} ${(top + 14).toFixed(1)}, ${(right - 10).toFixed(1)} ${shoulderY.toFixed(1)}`,
    `C ${(right + 2).toFixed(1)} ${(shoulderY + 42).toFixed(1)}, ${(right + bellyOut).toFixed(1)} ${bellyY.toFixed(1)}, ${right.toFixed(1)} ${baseCurveY.toFixed(1)}`,
    `Q ${right.toFixed(1)} ${bot.toFixed(1)} ${(right - 32).toFixed(1)} ${bot.toFixed(1)}`,
    "Z",
  ].join(" ");
}

/**
 * 3D Glossy Jelly Teardrop Honey Valance:
 * - Laps 9px IN FRONT OF the opaque dome's bottom roll so the dome sits nested inside warm liquid honey!
 * - 8 distinct organic teardrop drips of varying lengths (12–32px) with specular highlight dots near each tip!
 */
function buildTeardropValance(w, skepTopY, domeBottomY, mode) {
  // Base shelf line runs cleanly right across the lower 10px of the dome (lapping in front of it, keeping dome daisies crisp!)
  const bandY = Math.max(skepTopY + 14, domeBottomY - 10);
  // 8 varied teardrop drips (xFrac, widthPx, lengthPx) — shorter near center cells, lusher on outer shoulders!
  const drips = mode === "wide"
    ? [
        { xf: 0.11, hw: 11, len: 24 },
        { xf: 0.20, hw: 13, len: 34 },
        { xf: 0.31, hw: 10, len: 18 },
        { xf: 0.42, hw: 9, len: 12 },
        { xf: 0.56, hw: 9, len: 13 },
        { xf: 0.69, hw: 11, len: 20 },
        { xf: 0.80, hw: 13, len: 32 },
        { xf: 0.89, hw: 10, len: 22 },
      ]
    : [
        { xf: 0.09, hw: 8, len: 18 },
        { xf: 0.19, hw: 10, len: 28 },
        { xf: 0.31, hw: 8, len: 14 },
        { xf: 0.43, hw: 7, len: 12 },
        { xf: 0.57, hw: 8, len: 15 },
        { xf: 0.69, hw: 8, len: 13 },
        { xf: 0.81, hw: 10, len: 26 },
        { xf: 0.91, hw: 8, len: 17 },
      ];

  // Build path from top-right -> bottom-right -> teardrop scallops right-to-left -> top-left
  const parts = [
    `M -8 ${(skepTopY - 6).toFixed(1)}`,
    `L ${(w + 8).toFixed(1)} ${(skepTopY - 6).toFixed(1)}`,
    `L ${(w + 8).toFixed(1)} ${(bandY + 5).toFixed(1)}`,
  ];

  // Traverse drips right-to-left for smooth organic teardrop bulbs
  const sorted = [...drips].sort((a, b) => b.xf - a.xf);
  const tips = [];
  for (let i = 0; i < sorted.length; i++) {
    const d = sorted[i];
    const cx = w * d.xf;
    const tipY = bandY + d.len;
    const rightNeckX = cx + d.hw;
    const leftNeckX = cx - d.hw;
    const neckY = bandY + 4;

    if (i === 0) {
      parts.push(`Q ${((w + rightNeckX) / 2).toFixed(1)} ${(neckY - 2).toFixed(1)} ${rightNeckX.toFixed(1)} ${neckY.toFixed(1)}`);
    } else {
      const prevLeft = w * sorted[i - 1].xf - sorted[i - 1].hw;
      const midX = (prevLeft + rightNeckX) / 2;
      parts.push(`Q ${midX.toFixed(1)} ${(neckY - 4).toFixed(1)} ${rightNeckX.toFixed(1)} ${neckY.toFixed(1)}`);
    }

    // Teardrop bulb: pinches slightly at neck, swells plumply at bottom tip!
    parts.push(
      `C ${(cx + d.hw * 0.55).toFixed(1)} ${(neckY + d.len * 0.48).toFixed(1)}, ${(cx + d.hw * 0.92).toFixed(1)} ${(tipY - 1).toFixed(1)}, ${cx.toFixed(1)} ${tipY.toFixed(1)}`,
      `C ${(cx - d.hw * 0.92).toFixed(1)} ${(tipY - 1).toFixed(1)}, ${(cx - d.hw * 0.55).toFixed(1)} ${(neckY + d.len * 0.48).toFixed(1)}, ${leftNeckX.toFixed(1)} ${neckY.toFixed(1)}`,
    );

    tips.push({ cx, tipY, hw: d.hw, len: d.len });
  }

  parts.push(`Q ${(w * 0.03).toFixed(1)} ${(bandY + 1).toFixed(1)} -8 ${(bandY + 5).toFixed(1)}`, "Z");
  return { d: parts.join(" "), tips, bandY };
}

function buildDefs(defs, skepPathD, domeX, domeY, domeW, domeH) {
  const skepClip = el("clipPath", { id: "skepBodyClip" }, defs);
  el("path", { d: skepPathD }, skepClip);

  // Clean 100% opaque clip for q-hive-dome.webp (trims ONLY the 3px ground-shadow fringe at very bottom — ZERO transparency fade!)
  const domeClip = el("clipPath", { id: "domeOpaqueClip" }, defs);
  el("rect", {
    x: (domeX - 2).toFixed(1),
    y: (domeY - 2).toFixed(1),
    width: (domeW + 4).toFixed(1),
    height: (domeH - 3).toFixed(1),
    rx: "20",
    ry: "20",
  }, domeClip);

  // Sculpted 3D Skep clay body gradient
  const skepGrad = el("linearGradient", { id: "skepClayGrad", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
  el("stop", { offset: "0%", "stop-color": "#FBE7AD" }, skepGrad);
  el("stop", { offset: "38%", "stop-color": "#F2CF7B" }, skepGrad);
  el("stop", { offset: "78%", "stop-color": "#E9BC5B" }, skepGrad);
  el("stop", { offset: "100%", "stop-color": "#DEA540" }, skepGrad);

  // Subtle side cylindrical 3D clay volume shading
  const skepSide = el("linearGradient", { id: "skepSideShade", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
  el("stop", { offset: "0%", "stop-color": "#B86E16", "stop-opacity": "0.14" }, skepSide);
  el("stop", { offset: "16%", "stop-color": "#FFF6D6", "stop-opacity": "0.16" }, skepSide);
  el("stop", { offset: "50%", "stop-color": "#FFFDF4", "stop-opacity": "0.12" }, skepSide);
  el("stop", { offset: "84%", "stop-color": "#FFF6D6", "stop-opacity": "0.12" }, skepSide);
  el("stop", { offset: "100%", "stop-color": "#B86E16", "stop-opacity": "0.16" }, skepSide);

  // Glossy 3D Jelly Honey Valance Gradient (#FAD06C -> #F4AD35 -> #DF8619)
  const dripGrad = el("linearGradient", { id: "honeyValanceGrad", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
  el("stop", { offset: "0%", "stop-color": "#FAD06C" }, dripGrad);
  el("stop", { offset: "52%", "stop-color": "#F4AD35" }, dripGrad);
  el("stop", { offset: "100%", "stop-color": "#DF8619" }, dripGrad);

  // Warm ambient shadow under sculpted skep
  const skepDrop = el("filter", { id: "skepDropShadow", x: "-10%", y: "-6%", width: "120%", height: "118%" }, defs);
  el("feDropShadow", {
    dx: "0",
    dy: "9",
    stdDeviation: "9",
    "flood-color": "#9A6218",
    "flood-opacity": "0.15",
  }, skepDrop);

  // Warm contact shadow blur directly beneath the opaque dome (blur 6px)
  const domeShadowFilter = el("filter", { id: "domeShadowBlur", x: "-30%", y: "-60%", width: "160%", height: "220%" }, defs);
  el("feGaussianBlur", { in: "SourceGraphic", stdDeviation: "6" }, domeShadowFilter);

  // Subtle warm drop-shadow for wide shoulder 3D props
  const propShadow = el("filter", { id: "shoulderPropDrop", x: "-25%", y: "-20%", width: "150%", height: "150%" }, defs);
  el("feDropShadow", {
    dx: "0",
    dy: "4",
    stdDeviation: "3.5",
    "flood-color": "#8E5210",
    "flood-opacity": "0.24",
  }, propShadow);

  // Soft 3D drop shadow under glossy honey valance drips
  const valanceShadow = el("filter", { id: "valanceDrop", x: "-8%", y: "-10%", width: "116%", height: "135%" }, defs);
  el("feDropShadow", {
    dx: "0",
    dy: "3",
    stdDeviation: "2.2",
    "flood-color": "#9E5308",
    "flood-opacity": "0.24",
  }, valanceShadow);

  // Alcove cavity gradients
  const gCompleted = el("linearGradient", { id: "alcoveCompleted", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
  el("stop", { offset: "0%", "stop-color": "#E6B45E" }, gCompleted);
  el("stop", { offset: "24%", "stop-color": "#F7DFAC" }, gCompleted);
  el("stop", { offset: "62%", "stop-color": "#FEF4DF" }, gCompleted);
  el("stop", { offset: "100%", "stop-color": "#FFFDF8" }, gCompleted);

  const gWorking = el("linearGradient", { id: "alcoveWorking", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
  el("stop", { offset: "0%", "stop-color": "#FFEBA8" }, gWorking);
  el("stop", { offset: "46%", "stop-color": "#FFD36A" }, gWorking);
  el("stop", { offset: "100%", "stop-color": "#FFF5D2" }, gWorking);

  const gQueen = el("linearGradient", { id: "alcoveQueen", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
  el("stop", { offset: "0%", "stop-color": "#EBB95E" }, gQueen);
  el("stop", { offset: "26%", "stop-color": "#FCE8B8" }, gQueen);
  el("stop", { offset: "68%", "stop-color": "#FFF8E4" }, gQueen);
  el("stop", { offset: "100%", "stop-color": "#FFFDF8" }, gQueen);

  const gWaiting = el("linearGradient", { id: "alcoveWaiting", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
  el("stop", { offset: "0%", "stop-color": "#EFC986" }, gWaiting);
  el("stop", { offset: "28%", "stop-color": "#F7E1B6" }, gWaiting);
  el("stop", { offset: "70%", "stop-color": "#FDF2DC" }, gWaiting);
  el("stop", { offset: "100%", "stop-color": "#FFF9EE" }, gWaiting);

  const gAborted = el("linearGradient", { id: "alcoveAborted", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
  el("stop", { offset: "0%", "stop-color": "#DACDBB" }, gAborted);
  el("stop", { offset: "35%", "stop-color": "#EFE6D8" }, gAborted);
  el("stop", { offset: "100%", "stop-color": "#FAF6EE" }, gAborted);

  const gCeiling = el("linearGradient", { id: "alcoveCeilingShadow", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
  el("stop", { offset: "0%", "stop-color": "#C47E1E", "stop-opacity": "0.14" }, gCeiling);
  el("stop", { offset: "28%", "stop-color": "#D49234", "stop-opacity": "0.03" }, gCeiling);
  el("stop", { offset: "48%", "stop-color": "#FFFFFF", "stop-opacity": "0" }, gCeiling);

  const workGlow = el("filter", { id: "workingHexGlow", x: "-45%", y: "-45%", width: "190%", height: "190%" }, defs);
  el("feGaussianBlur", { in: "SourceGraphic", stdDeviation: "6.5", result: "blur" }, workGlow);

  const beeContact = el("radialGradient", { id: "beeContactShadow", cx: "50%", cy: "50%", r: "50%" }, defs);
  el("stop", { offset: "0%", "stop-color": "#965C18", "stop-opacity": "0.24" }, beeContact);
  el("stop", { offset: "62%", "stop-color": "#965C18", "stop-opacity": "0.10" }, beeContact);
  el("stop", { offset: "100%", "stop-color": "#965C18", "stop-opacity": "0" }, beeContact);

  const gDrop = el("radialGradient", { id: "honeyDropGrad", cx: "35%", cy: "30%", r: "65%" }, defs);
  el("stop", { offset: "0%", "stop-color": "#FFF6C9" }, gDrop);
  el("stop", { offset: "45%", "stop-color": "#FFB830" }, gDrop);
  el("stop", { offset: "100%", "stop-color": "#D9740A" }, gDrop);
}

export function renderHiveSvg(container, snapshot, opts) {
  const {
    containerWidth = 500,
    viewportHeight = 980,
    selectedName = null,
    hoveredName = null,
    assets = {},
    onSelect,
    onHover,
  } = opts || {};

  const ordered = orderMembersForHive(snapshot.members || []);
  if (ordered.length === 0) {
    container.innerHTML = "";
    const empty = document.createElement("p");
    empty.className = "hive-empty-note";
    empty.textContent = "当前没有可展示的蜂群成员";
    container.appendChild(empty);
    return { R: 64, ordered: [], mode: containerWidth < 960 ? "portrait" : "wide", skepW: 360 };
  }

  const isWide = containerWidth >= 960;
  const stageW = isWide ? Math.floor(containerWidth * 0.64) - 24 : containerWidth;
  const layout = isWide
    ? layoutWide(ordered, stageW, viewportHeight)
    : layoutPortrait(ordered, containerWidth, viewportHeight);

  const { svgW, svgH, R, nodes, mode, skepTopY, domeW, domeH, domeSink } = layout;
  container.innerHTML = "";

  const skepVisibleW = svgW - 18;
  const houseEl = document.getElementById("beehive-house");
  if (houseEl) {
    houseEl.style.setProperty("--skep-w", `${skepVisibleW}px`);
  }

  const domeX = (svgW - domeW) / 2;
  const domeY = skepTopY + domeSink - domeH;
  const domeBottomY = domeY + domeH - 3;
  const skepPathD = buildSkepPath(svgW, skepTopY, svgH, mode);

  const svg = el("svg", {
    viewBox: `0 0 ${svgW} ${svgH}`,
    width: svgW,
    height: svgH,
    "data-hex-radius": R,
    "data-layout-mode": mode,
    role: "img",
    "aria-label": `3D 奶油大蜂窝屋 共 ${ordered.length} 只小蜜蜂`,
  }, container);

  const defs = el("defs", {}, svg);
  buildDefs(defs, skepPathD, domeX, domeY, domeW, domeH);

  // ==================== LAYER 0a: SCULPTED 3D SKEP CLAY BODY + STACKED GROOVES ====================
  const layerSkep = el("g", { class: "layer-skep" }, svg);
  el("path", {
    d: skepPathD,
    fill: "url(#skepClayGrad)",
    stroke: "#FDF2CF",
    "stroke-width": "2.6",
    filter: "url(#skepDropShadow)",
    class: "skep-shell-path",
  }, layerSkep);

  const skepInterior = el("g", { "clip-path": "url(#skepBodyClip)", "pointer-events": "none" }, layerSkep);
  el("rect", { x: 0, y: skepTopY - 4, width: svgW, height: svgH - skepTopY + 8, fill: "url(#skepSideShade)" }, skepInterior);

  // 4 curved horizontal stacked clay-roll grooves extending up through the upper shoulders!
  const bodyH = svgH - skepTopY;
  for (const frac of [0.16, 0.36, 0.58, 0.80]) {
    const gy = skepTopY + bodyH * frac;
    const dip = mode === "wide" ? 18 : 13;
    const grooveD = `M -6 ${gy.toFixed(1)} Q ${(svgW / 2).toFixed(1)} ${(gy + dip).toFixed(1)} ${(svgW + 6).toFixed(1)} ${gy.toFixed(1)}`;
    el("path", {
      d: grooveD,
      fill: "none",
      stroke: "rgba(168, 104, 20, 0.17)",
      "stroke-width": "3.2",
    }, skepInterior);
    const hlD = `M -6 ${(gy + 3.2).toFixed(1)} Q ${(svgW / 2).toFixed(1)} ${(gy + dip + 3.2).toFixed(1)} ${(svgW + 6).toFixed(1)} ${(gy + 3.2).toFixed(1)}`;
    el("path", {
      d: hlD,
      fill: "none",
      stroke: "rgba(255, 252, 236, 0.44)",
      "stroke-width": "2.2",
    }, skepInterior);
  }

  // ==================== LAYER 0b & 0c: WARM DOME CONTACT SHADOW + 100% OPAQUE DOME ====================
  el("ellipse", {
    cx: (svgW / 2).toFixed(1),
    cy: (domeBottomY - 2).toFixed(1),
    rx: (domeW * 0.35).toFixed(1),
    ry: "8",
    fill: "rgba(150, 92, 24, 0.28)",
    filter: "url(#domeShadowBlur)",
    "pointer-events": "none",
  }, layerSkep);

  if (assets.qHiveDome) {
    el("image", {
      id: "hive-dome-svg",
      href: assets.qHiveDome,
      x: domeX.toFixed(1),
      y: domeY.toFixed(1),
      width: domeW.toFixed(1),
      height: domeH.toFixed(1),
      preserveAspectRatio: "xMidYMid meet",
      "clip-path": "url(#domeOpaqueClip)",
      class: "hive-dome-svg-img",
      "pointer-events": "none",
    }, layerSkep);
  }

  // ==================== LAYER 0d: 3D GLOSSY TEARDROP HONEY VALANCE IN FRONT OF DOME BASE ====================
  const valanceG = el("g", { "clip-path": "url(#skepBodyClip)", "pointer-events": "none" }, layerSkep);
  const { d: valanceD, tips } = buildTeardropValance(svgW, skepTopY, domeBottomY, mode);

  el("path", {
    d: valanceD,
    fill: "url(#honeyValanceGrad)",
    stroke: "#C7741A",
    "stroke-width": "1.3",
    "stroke-linejoin": "round",
    filter: "url(#valanceDrop)",
    opacity: "0.96",
  }, valanceG);

  // Crisp 2px inner top specular highlight ribbon along the skep crown curve
  el("path", {
    d: `M ${(svgW * 0.10).toFixed(1)} ${(skepTopY + 14).toFixed(1)} Q ${(svgW * 0.5).toFixed(1)} ${(skepTopY + 2).toFixed(1)} ${(svgW * 0.90).toFixed(1)} ${(skepTopY + 14).toFixed(1)}`,
    fill: "none",
    stroke: "rgba(255, 255, 255, 0.58)",
    "stroke-width": "2.2",
    "stroke-linecap": "round",
  }, valanceG);

  // Glossy 3px white specular highlight oval near EVERY teardrop drip tip!
  for (const t of tips) {
    el("ellipse", {
      cx: (t.cx - t.hw * 0.22).toFixed(1),
      cy: (t.tipY - Math.min(5.5, t.len * 0.28)).toFixed(1),
      rx: Math.max(1.5, t.hw * 0.18).toFixed(1),
      ry: Math.max(2.2, t.hw * 0.28).toFixed(1),
      fill: "rgba(255, 255, 255, 0.80)",
    }, valanceG);
  }

  // Soft cream inner rim highlight around entire skep bell silhouette
  el("path", {
    d: skepPathD,
    fill: "none",
    stroke: "rgba(255, 252, 238, 0.68)",
    "stroke-width": "4.0",
  }, skepInterior);

  // ==================== LAYER 0e: WIDE-MODE UPPER SKEP SHOULDER 3D ORNAMENTS ====================
  if (mode === "wide") {
    const layerShoulders = el("g", { class: "layer-shoulder-props", "pointer-events": "none" }, svg);
    // Left upper shoulder: q-honeypot-icon.webp (~44px, -8deg tilt)
    if (assets.qHoneypotIcon) {
      const szL = 44;
      const pxL = svgW * 0.145 - szL / 2;
      const pyL = skepTopY + bodyH * 0.215 - szL / 2;
      const cxL = pxL + szL / 2;
      const cyL = pyL + szL / 2;
      el("image", {
        href: assets.qHoneypotIcon,
        x: pxL.toFixed(1),
        y: pyL.toFixed(1),
        width: szL,
        height: szL,
        preserveAspectRatio: "xMidYMid meet",
        transform: `rotate(-9 ${cxL.toFixed(1)} ${cyL.toFixed(1)})`,
        filter: "url(#shoulderPropDrop)",
        class: "shoulder-prop-img",
        "data-prop": "shoulder-left",
      }, layerShoulders);
    }
    // Right upper shoulder: q-comb-icon.webp (~46px, +12deg tilt, q_concept_b signature ornament!)
    if (assets.qCombIcon) {
      const szR = 46;
      const pxR = svgW * 0.855 - szR / 2;
      const pyR = skepTopY + bodyH * 0.215 - szR / 2;
      const cxR = pxR + szR / 2;
      const cyR = pyR + szR / 2;
      el("image", {
        href: assets.qCombIcon,
        x: pxR.toFixed(1),
        y: pyR.toFixed(1),
        width: szR,
        height: szR,
        preserveAspectRatio: "xMidYMid meet",
        transform: `rotate(12 ${cxR.toFixed(1)} ${cyR.toFixed(1)})`,
        filter: "url(#shoulderPropDrop)",
        class: "shoulder-prop-img",
        "data-prop": "shoulder-right",
      }, layerShoulders);
    }
  }

  // ==================== LAYER 1–3: HEX GLOW, CARVED 3D ALCOVES, INDIVIDUALIZED Q-BEES & LABELS ====================
  const layerAura = el("g", { class: "layer-aura" }, svg);
  const layerCells = el("g", { class: "layer-cells" }, svg);
  const layerLabels = el("g", { class: "layer-labels" }, svg);

  const spriteSeenCount = new Map();
  const tiltPattern = [0, 3.2, -3.4, 2.6, -2.8, 3.5, -2.2];

  nodes.forEach((n, idx) => {
    const m = n.member;
    const st = m.status || "unknown";
    const stInfo = STATUS_DISPLAY[st] || STATUS_DISPLAY.unknown;
    const cellId = `cell-${idx}`;

    if (st === "working") {
      el("path", {
        d: roundedHexPath(n.x, n.y, n.r + 2.0, 0.22),
        fill: "#FFC24B",
        opacity: "0.78",
        filter: "url(#workingHexGlow)",
        class: "working-halo-pulse",
      }, layerAura);
    }

    const wrapCls = [
      "hive-cell-wrap",
      `st-${st}`,
      n.isQueen ? "is-queen" : "",
      selectedName === m.name ? "is-selected" : "",
      hoveredName === m.name ? "is-hovered" : "",
    ].filter(Boolean).join(" ");

    const g = el("g", {
      class: wrapCls,
      "data-member": m.name,
      "data-status": st,
      tabindex: "0",
      role: "button",
      "aria-label": `${m.seat}号 ${m.titleZh}，${stInfo.short}，${m.activityZh}`,
    }, layerCells);

    const titleNode = el("title", {}, g);
    titleNode.textContent = `${m.seat} ${m.titleZh}（@${m.name}）：${stInfo.short}，${m.activityZh}`;

    bindButtonKeys(g, () => onSelect && onSelect(m.name));
    g.addEventListener("mouseenter", () => onHover && onHover(m.name));
    g.addEventListener("mouseleave", () => onHover && onHover(null));

    el("path", {
      d: roundedHexPath(n.x, n.y, n.r + 2.8, 0.22),
      class: "cell-focus-ring",
    }, g);

    el("path", {
      d: roundedHexPath(n.x, n.y + 1.6, n.r, 0.22),
      fill: "rgba(154, 92, 16, 0.20)",
      "pointer-events": "none",
    }, g);

    el("path", {
      d: roundedHexPath(n.x, n.y, n.r, 0.22),
      class: "cell-hex",
      "data-cell-id": cellId,
      "data-cx": n.x.toFixed(1),
      "data-cy": n.y.toFixed(1),
      "data-r": n.r.toFixed(1),
      fill: st === "working" ? "#FFF2C4" : "#FFF5D8",
      stroke: st === "working" ? "#FFF8DA" : "#FFF9E8",
      "stroke-width": st === "working" ? "2.2" : "1.6",
    }, g);

    const cavityR = n.r - 2.3;
    const cavityPath = roundedHexPath(n.x, n.y, cavityR, 0.22);
    let cavityFill = "url(#alcoveCompleted)";
    if (n.isQueen) cavityFill = "url(#alcoveQueen)";
    else if (st === "working") cavityFill = "url(#alcoveWorking)";
    else if (st === "waiting") cavityFill = "url(#alcoveWaiting)";
    else if (st === "aborted" || st === "unknown") cavityFill = "url(#alcoveAborted)";

    el("path", {
      d: cavityPath,
      fill: cavityFill,
      stroke: st === "working"
        ? "#E89216"
        : (st === "aborted" ? "rgba(128, 108, 86, 0.55)" : "rgba(182, 122, 36, 0.30)"),
      "stroke-width": st === "working" ? "2.0" : "1.1",
      "stroke-dasharray": st === "aborted" ? "5 4" : null,
      class: "cell-cavity",
    }, g);

    el("path", {
      d: cavityPath,
      fill: "url(#alcoveCeilingShadow)",
      "pointer-events": "none",
    }, g);

    if (n.isQueen) {
      el("path", {
        d: roundedHexPath(n.x, n.y, n.r - 4.6, 0.22),
        fill: "none",
        stroke: "#D48814",
        "stroke-width": "1.5",
        opacity: "0.86",
        "pointer-events": "none",
      }, g);
      el("path", {
        d: roundedHexPath(n.x, n.y, n.r - 7.2, 0.22),
        fill: "none",
        stroke: "#FFF5D6",
        "stroke-width": "1.1",
        opacity: "0.90",
        "pointer-events": "none",
      }, g);
    }

    el("ellipse", {
      cx: n.x.toFixed(1),
      cy: (n.y + n.r * 0.075).toFixed(1),
      rx: (n.r * 0.27).toFixed(1),
      ry: (n.r * 0.045).toFixed(1),
      fill: "url(#beeContactShadow)",
      "pointer-events": "none",
    }, g);

    const spriteKey = pickBeeSpriteKey(m);
    const repeatIdx = spriteSeenCount.get(spriteKey) || 0;
    spriteSeenCount.set(spriteKey, repeatIdx + 1);

    const spriteHref = assets[spriteKey] || assets.qHarvest || "";
    if (spriteHref) {
      const beeSize = n.r * (n.isQueen ? 0.86 : (st === "working" ? 0.86 : 0.80));
      const bx = n.x - beeSize / 2;
      const by = n.y - n.r * 0.72 + (n.r * 0.82 - beeSize) * 0.5;
      const beeCenterX = n.x;
      const beeCenterY = by + beeSize / 2;

      const mirror = repeatIdx % 2 === 1 ? -1 : 1;
      const tilt = repeatIdx === 0 ? 0 : tiltPattern[repeatIdx % tiltPattern.length];
      const yShift = repeatIdx === 0 ? 0 : ((repeatIdx % 3) - 1) * 1.1;

      const poseTransform = repeatIdx > 0
        ? `translate(${beeCenterX.toFixed(1)} ${(beeCenterY + yShift).toFixed(1)}) rotate(${tilt}) scale(${mirror} 1) translate(${(-beeCenterX).toFixed(1)} ${(-beeCenterY).toFixed(1)})`
        : null;

      const beeWrap = el("g", {
        class: st === "working" ? "q-bee-bounce" : "q-bee-rest",
        "pointer-events": "none",
      }, g);

      const beePoseG = el("g", { transform: poseTransform }, beeWrap);
      el("image", {
        href: spriteHref,
        x: bx.toFixed(1),
        y: by.toFixed(1),
        width: beeSize.toFixed(1),
        height: beeSize.toFixed(1),
        preserveAspectRatio: "xMidYMid meet",
        opacity: st === "aborted" ? "0.62" : "1",
        class: "cell-bee-sprite",
        "data-parent-cell": cellId,
      }, beePoseG);

      if (st === "working") {
        const dropG = el("g", { class: "honey-droplets", "pointer-events": "none" }, g);
        el("circle", {
          cx: (n.x + n.r * 0.46).toFixed(1),
          cy: (n.y - n.r * 0.34).toFixed(1),
          r: Math.max(2.6, n.r * 0.048).toFixed(1),
          fill: "url(#honeyDropGrad)",
          stroke: "rgba(255,255,255,0.72)",
          "stroke-width": "0.7",
        }, dropG);
        el("circle", {
          cx: (n.x + n.r * 0.53).toFixed(1),
          cy: (n.y - n.r * 0.16).toFixed(1),
          r: Math.max(2.0, n.r * 0.034).toFixed(1),
          fill: "url(#honeyDropGrad)",
          stroke: "rgba(255,255,255,0.65)",
          "stroke-width": "0.6",
        }, dropG);
      }
    }

    const seatX = n.x - n.r * 0.49;
    const seatY = n.y - n.r * 0.43;
    const seatDotR = Math.max(7.2, Math.min(10.0, n.r * 0.132));
    el("circle", {
      cx: seatX.toFixed(1),
      cy: seatY.toFixed(1),
      r: seatDotR.toFixed(1),
      fill: "rgba(255, 250, 238, 0.88)",
      stroke: "rgba(182, 122, 42, 0.24)",
      "stroke-width": "0.85",
      "pointer-events": "none",
    }, layerLabels);

    const seatTxt = el("text", {
      x: seatX.toFixed(1),
      y: (seatY + 0.5).toFixed(1),
      "text-anchor": "middle",
      "dominant-baseline": "central",
      fill: "#7D4E1E",
      "font-size": n.r >= 72 ? "9.5" : (n.r >= 60 ? "8.5" : "8"),
      class: "hive-label cell-label-seat",
      "data-parent-cell": cellId,
    }, layerLabels);
    seatTxt.textContent = m.seat;

    const roleFontSize = n.r >= 74 ? 14.5 : (n.r >= 64 ? 13 : 12);
    const roleTxt = el("text", {
      x: n.x.toFixed(1),
      y: (n.y + n.r * 0.34).toFixed(1),
      "text-anchor": "middle",
      fill: "#462A16",
      "font-size": roleFontSize,
      class: "hive-label cell-label-role",
      "data-parent-cell": cellId,
    }, layerLabels);
    roleTxt.textContent = m.titleZh || "协作工蜂";

    const pillH = n.r >= 74 ? 17 : (n.r >= 62 ? 15.5 : 14);
    const pillW = Math.max(46, Math.min(64, Math.round(n.r * 0.82)));
    const pillY = n.y + n.r * 0.58 - pillH / 2;
    el("rect", {
      x: (n.x - pillW / 2).toFixed(1),
      y: pillY.toFixed(1),
      width: pillW.toFixed(1),
      height: pillH.toFixed(1),
      rx: (pillH / 2).toFixed(1),
      ry: (pillH / 2).toFixed(1),
      fill: stInfo.pillBg,
      stroke: stInfo.pillBorder,
      "stroke-width": "0.9",
      class: "cell-status-pill",
      "data-parent-cell": cellId,
      "pointer-events": "none",
    }, layerLabels);

    const stFontSize = n.r >= 74 ? 10.5 : (n.r >= 62 ? 9.5 : 8.5);
    const stTxt = el("text", {
      x: n.x.toFixed(1),
      y: (pillY + pillH / 2 + 0.4).toFixed(1),
      "text-anchor": "middle",
      "dominant-baseline": "central",
      fill: stInfo.pillInk,
      "font-size": stFontSize,
      class: "hive-label cell-label-status",
      "data-parent-cell": cellId,
    }, layerLabels);
    stTxt.textContent = stInfo.text;
  });

  return { R, ordered, mode, skepW: skepVisibleW };
}
