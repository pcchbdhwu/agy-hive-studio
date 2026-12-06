/**
 * agy-hive-studio v6.1.0 — Real `hive.snapshot/2` -> Monet Cotton-Atelier + Commander Digest Adapter.
 *
 * Responsibilities:
 * 1. Humanize session title, mission goal, member role titles (distinct 4-char Chinese),
 *    responsibilities, bubbles (6–14 CJK chars), and timeline events via `humanizer.mjs`.
 * 2. Segment `snapshot.board` into collaboration waves (`第1轮..第N轮`, max 6 tabs).
 * 3. Group non-coordinator, non-`monitor-*` spotlight workers (up to 14) into 1–3 balanced
 *    horizontal rows of `2..5` seats (NEVER emitting a lonely `1席` row when total >= 2),
 *    with 100% complete natural Chinese department captions.
 * 4. Build the Pinned Mission Cockpit (4-stage pipeline, honest core progress excluding passive
 *    watchdogs, live focus headline) and Member Roster (`全员分工`) view models.
 */
import {
  getChibiAuraClass,
  pickChibiAvatarKey,
} from "./chibi-avatars.mjs";
import {
  cleanHumanText,
  deriveMissionCockpit,
  extractMetricsChips,
  humanizeDeptTitle,
  humanizeMemberBubble,
  humanizePostEvent,
  humanizeRoleTitle,
  humanizeSessionTitle,
  humanizeTaskScope,
} from "./humanizer.mjs";
import {
  formatDetailLines,
  isRoutineWatchdogNoise,
} from "./stream-formatter.mjs";

const MONITOR_RE = /^monitor(-\d+)?$/i;
const MAX_WAVES = 6;
const MAX_SPOTLIGHT_WORKERS = 14;
const MAX_PER_DEPT_ROW = 5;
const MAX_DEPT_ROWS = 3;
const MAX_CHAT_ITEMS_PER_WAVE = 18;

export function stripEllipsisAndChoppedTail(raw) {
  return cleanHumanText(raw);
}

function computeMemberTotalTokens(m) {
  if (!m || !m.tokens) return 0;
  return (m.tokens.input || 0) + (m.tokens.output || 0) + (m.tokens.cacheRead || 0);
}

function avatarKeyToSpriteKey(avatarKey, member) {
  const av = String(avatarKey || "").toLowerCase();
  if (av.includes("antigravity") || av.includes("gemini")) return "gemini";
  if (av.includes("claude")) return "claude";
  if (av.includes("codex")) return "codex";
  if (av.includes("dsh")) return "dsh";
  if (av.includes("pi")) return "pi";

  const mod = String((member && (member.model || member.family || member.name)) || "").toLowerCase();
  if (mod.includes("opus") || mod.includes("claude")) return "claude";
  if (mod.includes("codex") || mod.includes("sol") || mod.includes("astra")) return "codex";
  if (mod.includes("dsh")) return "dsh";
  if (mod.includes("pi")) return "pi";
  return "gemini";
}

function isDispatchPost(post) {
  if (!post) return false;
  const raw = String(post.fullText || post.text || "").trim();
  if (post.kind === "brief") return true;
  if (/^@[a-zA-Z0-9_-]+\s+\[(?:claim|task|review-request|rework|fix|redo)\]/i.test(raw)) return true;
  if (/^@[a-zA-Z0-9_-]+\s+(?:@[a-zA-Z0-9_-]+\s+)?(?:—\s*)?You are\b/i.test(raw)) return true;
  if (/^(?:@[a-zA-Z0-9_-]+\s+)*【分工】/.test(raw)) return true;
  return false;
}

function segmentBoardIntoChunks(rawBoard) {
  const nonWatchdog = (rawBoard || []).filter((p) => p && !isRoutineWatchdogNoise(p));
  const posts = nonWatchdog.length > 0 ? nonWatchdog : (rawBoard || []).filter(Boolean);
  if (posts.length === 0) return [[]];

  const rawChunks = [];
  let cur = [];
  let seenOutcome = false;

  for (const p of posts) {
    const dispatch = isDispatchPost(p);
    if (dispatch && seenOutcome && cur.length >= 3) {
      rawChunks.push(cur);
      cur = [p];
      seenOutcome = false;
    } else {
      cur.push(p);
      if (!dispatch) seenOutcome = true;
    }
  }
  if (cur.length > 0) rawChunks.push(cur);

  const balanced = [];
  for (const ch of rawChunks) {
    if (ch.length <= 18) {
      balanced.push(ch);
      continue;
    }
    const targetParts = Math.min(4, Math.ceil(ch.length / 13));
    const idealLen = Math.ceil(ch.length / targetParts);
    let start = 0;
    while (start < ch.length) {
      if (ch.length - start <= idealLen + 4) {
        balanced.push(ch.slice(start));
        break;
      }
      let cut = start + idealLen;
      for (let off = 0; off <= 3; off++) {
        for (const cand of [cut + off, cut - off]) {
          if (cand > start + 4 && cand < ch.length - 3) {
            const p = ch[cand];
            if (p.agent === "coordinator" || isDispatchPost(p) || /lead|director|architect/i.test(p.agent || "")) {
              cut = cand;
              off = 99;
              break;
            }
          }
        }
      }
      balanced.push(ch.slice(start, cut));
      start = cut;
    }
  }

  const merged = [];
  for (const ch of balanced) {
    if (merged.length > 0 && ch.length < 2) {
      merged[merged.length - 1].push(...ch);
    } else {
      merged.push([...ch]);
    }
  }

  while (merged.length > MAX_WAVES) {
    let bestIdx = 0;
    let bestSum = Infinity;
    for (let i = 0; i < merged.length - 2; i++) {
      const sum = merged[i].length + merged[i + 1].length;
      if (sum < bestSum) {
        bestSum = sum;
        bestIdx = i;
      }
    }
    merged.splice(bestIdx, 2, [...merged[bestIdx], ...merged[bestIdx + 1]]);
  }

  return merged.length > 0 ? merged : [[]];
}

function deriveRoundSubtitle(chunk, waveIdx, totalWaves, snapshot) {
  if (!chunk || chunk.length === 0) return "画案就绪待命";
  const joinedAgents = chunk.map((p) => p.agent || "").join(" ");
  const hasPass = chunk.some((p) => p.verdict === "PASS" || /\[(accepted|verdict)\]/i.test(p.text || ""));
  const hasRework = chunk.some((p) => p.verdict === "REWORK" || /\[rework\]/i.test(p.text || ""));
  const dispatchCount = chunk.filter((p) => isDispatchPost(p)).length;

  if (/alpha-/i.test(joinedAgents) && /beta-/i.test(joinedAgents)) {
    if (waveIdx === totalWaves - 1 && hasPass) return "三大工作室终审收官";
    if (hasRework || waveIdx > 0) return "多工作室竞标精修";
    return "三大工作室并行启幕";
  }
  if (waveIdx === totalWaves - 1) {
    if (snapshot && snapshot.counts && snapshot.counts.working > 0) return "实况并行攻坚";
    if (hasPass) return "独立终审与交付收口";
    return "最新阶段成果汇交";
  }
  if (waveIdx === 0 && dispatchCount >= Math.ceil(chunk.length * 0.4)) {
    return "架构定调与分组派工";
  }
  if (hasRework) return "交叉审查与返工精修";
  if (dispatchCount >= 3) return "新一轮分工与推进";
  return "核心模块协同推进";
}

function computeTimeRange(chunk) {
  const times = (chunk || []).map((p) => cleanHumanText(p.timeShort || "")).filter(Boolean);
  if (times.length === 0) return "";
  const first = times[0];
  const last = times[times.length - 1];
  return first === last ? first : `${first}–${last}`;
}

function buildFileObjectFromPath(fp) {
  if (!fp || typeof fp !== "string") return null;
  const parts = fp.split(/[\\/]/).filter(Boolean);
  const name = parts.length ? parts[parts.length - 1] : "交付手稿";
  return { path: fp, name: cleanHumanText(name), sizeLabel: "" };
}

function collectMemberDeliverables(rawMember, latestPostObj) {
  const seen = new Set();
  const out = [];
  const pushFile = (f) => {
    if (!f) return;
    const obj = typeof f === "string"
      ? buildFileObjectFromPath(f)
      : {
          path: f.path || "",
          name: cleanHumanText(f.name || "交付手稿"),
          sizeLabel: cleanHumanText(f.sizeLabel || ""),
        };
    if (!obj || !obj.name) return;
    const key = obj.path || obj.name;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(obj);
  };
  if (latestPostObj && Array.isArray(latestPostObj.files)) {
    latestPostObj.files.forEach(pushFile);
  }
  if (Array.isArray(rawMember && rawMember.files)) {
    rawMember.files.forEach(pushFile);
  }
  return out.slice(0, 3);
}

function resolveMemberStatusBadge(rawMember, isWarn) {
  if (isWarn) return { label: "待返工", tone: "warn" };
  const status = String((rawMember && rawMember.status) || "waiting");
  if (status === "completed") return { label: "已交付", tone: "done" };
  if (status === "working") return { label: "施工中", tone: "working" };
  if (status === "aborted") return { label: "已中止", tone: "warn" };
  return { label: "待命", tone: "waiting" };
}

function decorateSeatMember(rawMember, latestPostObj, orderIndex, roleMap, memberByName, allBoardPosts) {
  const isCoordinator = rawMember.role === "coordinator" || rawMember.name === "coordinator";
  const avatarKey = pickChibiAvatarKey(rawMember, rawMember.name, true);
  const auraClass = getChibiAuraClass(avatarKey);
  const spriteKey = avatarKeyToSpriteKey(avatarKey, rawMember);

  const roleTitleZh = roleMap.get(rawMember.name) || humanizeRoleTitle(rawMember);
  const taskScopeZh = humanizeTaskScope(rawMember, allBoardPosts);
  const deliverables = collectMemberDeliverables(rawMember, latestPostObj);
  const deskFile = deliverables.length > 0 ? deliverables[0] : null;

  const latestHumanEvent = latestPostObj
    ? humanizePostEvent(latestPostObj, memberByName, roleMap)
    : null;

  const rawPostStr = String(
    (latestPostObj && (latestPostObj.fullText || latestPostObj.text)) || rawMember.lastPost || "",
  );
  const isTimedOutOrFailed =
    !isCoordinator &&
    /\b(?:timed?\s*out|failed)\b|\[blocked\]|\[rejected\]/i.test(rawPostStr) &&
    rawMember.status !== "completed";

  const bubbleZh = isTimedOutOrFailed
    ? "任务超时待接力处理"
    : humanizeMemberBubble(rawMember, latestPostObj, latestHumanEvent);

  let latestOutcomeZh = "";
  if (rawMember.status === "working" && !latestPostObj) {
    latestOutcomeZh = `正在推进：${taskScopeZh}`;
  } else if (rawMember.status === "waiting" && !latestPostObj && !isCoordinator) {
    latestOutcomeZh = `已领任务待命，即将启动：${taskScopeZh}`;
  } else if (latestHumanEvent && latestHumanEvent.humanSummaryZh) {
    latestOutcomeZh = latestHumanEvent.humanSummaryZh;
  } else if (rawMember.status === "completed") {
    latestOutcomeZh = `已完成「${roleTitleZh}」职责项并通过验证交付`;
  } else if (rawMember.status === "aborted") {
    latestOutcomeZh = "该席位已提前结束，未产生最终交付回执";
  } else if (isCoordinator) {
    latestOutcomeZh = "正在统筹全员任务进度，实时跟踪各席位交付与复核状态";
  } else {
    latestOutcomeZh = "就绪待命中，等待主控派发或上游交接";
  }

  const metrics = latestHumanEvent && latestHumanEvent.metrics && latestHumanEvent.metrics.length
    ? latestHumanEvent.metrics
    : extractMetricsChips(rawPostStr);

  const rawDetailLines = rawPostStr
    ? formatDetailLines(rawPostStr, 10).map((l) => cleanHumanText(l)).filter(Boolean)
    : [];

  const statusBadge = resolveMemberStatusBadge(rawMember, isTimedOutOrFailed);

  return {
    id: rawMember.name,
    name: rawMember.name,
    rawHandle: rawMember.name,
    role: isCoordinator ? "coordinator" : "worker",
    displayName: roleTitleZh,
    studioRole: roleTitleZh,
    titleZh: roleTitleZh,
    taskScopeZh,
    latestOutcomeZh: cleanHumanText(latestOutcomeZh),
    activityZh: cleanHumanText(bubbleZh),
    statusLabelZh: statusBadge.label,
    statusTone: statusBadge.tone,
    isWarn: isTimedOutOrFailed,
    metrics,
    rawDetailLines,
    deliverables,
    family: rawMember.family || "",
    model: rawMember.model || "",
    state: rawMember.state || rawMember.lifecycle || "waiting",
    lifecycle: rawMember.lifecycle || rawMember.state || "waiting",
    status: rawMember.status || "waiting",
    done: Boolean(rawMember.done),
    lastSeq: latestPostObj ? latestPostObj.seq : (rawMember.lastSeq ?? null),
    lastPost: cleanHumanText(latestOutcomeZh),
    bubbleSpeech: cleanHumanText(bubbleZh),
    files: Array.isArray(rawMember.files) ? rawMember.files : [],
    tokens: rawMember.tokens || null,
    hitRate: rawMember.hitRate ?? null,
    avatarKey,
    auraClass,
    spriteKey,
    deskFile,
    orderIndex,
  };
}

function formatWaveChatItems(chunk, memberByName, roleMap) {
  const total = chunk.length;
  const hiddenEarlierCount = total > MAX_CHAT_ITEMS_PER_WAVE ? total - MAX_CHAT_ITEMS_PER_WAVE : 0;
  const visiblePosts = hiddenEarlierCount > 0 ? chunk.slice(-MAX_CHAT_ITEMS_PER_WAVE) : chunk;

  const chatItems = visiblePosts.map((p) => {
    const ev = humanizePostEvent(p, memberByName, roleMap);
    const detailLines = formatDetailLines(ev.rawText || "", 10)
      .map((l) => cleanHumanText(l))
      .filter(Boolean);

    return {
      seq: ev.seq,
      agent: ev.agent,
      agentRoleZh: ev.agentRoleZh,
      isCoordinator: ev.isCoordinator,
      timeShort: ev.timeShort,
      renderKind: ev.actionKind === "verify_pass" || ev.actionKind === "signoff" ? "verdict-pass" : ev.actionKind === "dispatch" ? "brief" : "outcome",
      actionKind: ev.actionKind,
      actionLabelZh: ev.actionLabelZh,
      actionTone: ev.actionTone,
      target: ev.target,
      targetRoleZh: ev.targetRoleZh,
      prose: ev.humanSummaryZh,
      metrics: ev.metrics,
      disclosureLabel: detailLines.length > 0 ? "查看原始技术回执" : null,
      detailLines,
      files: ev.files,
    };
  });

  return { chatItems, hiddenEarlierCount };
}

function isLeadMember(m) {
  const nm = String(m.name || "").toLowerCase();
  const rl = String(m.studioRole || "");
  return /(?:lead|director|architect|chief|head)/i.test(nm) || /(?:总师|总监|统筹)/.test(rl);
}

function sortRowMembersForDisplay(members) {
  return [...members].sort((a, b) => {
    const workDiff = (b.status === "working" ? 1 : 0) - (a.status === "working" ? 1 : 0);
    if (workDiff !== 0) return workDiff;
    const leadDiff = (isLeadMember(b) ? 1 : 0) - (isLeadMember(a) ? 1 : 0);
    if (leadDiff !== 0) return leadDiff;
    const seqDiff = (b.lastSeq ?? -1) - (a.lastSeq ?? -1);
    if (seqDiff !== 0) return seqDiff;
    return String(a.name).localeCompare(String(b.name));
  });
}

/**
 * Rebalance departments so:
 * 1. At most 3 rows and at most 5 seats per row (fits 100% single screen on 1440x960).
 * 2. ZERO lonely `1席` rows whenever total spotlight workers >= 2!
 * 3. Every department name is 100% complete natural Chinese via `humanizeDeptTitle`.
 */
function enforceBalancedRows(rawDepts) {
  const tones = ["amber", "cobalt", "mint"];

  let depts = rawDepts
    .filter((d) => Array.isArray(d.members) && d.members.length > 0)
    .slice(0, MAX_DEPT_ROWS)
    .map((d, i) => ({
      id: d.id || `dept-${i + 1}`,
      rawName: d.name || "",
      tone: d.tone || tones[i % tones.length],
      members: [...d.members],
    }));

  // 1. Spill overflow from any row > MAX_PER_DEPT_ROW (5)
  const overflow = [];
  for (const d of depts) {
    if (d.members.length > MAX_PER_DEPT_ROW) {
      overflow.push(...d.members.splice(MAX_PER_DEPT_ROW));
    }
  }
  for (const item of overflow) {
    let placed = false;
    for (const d of depts) {
      if (d.members.length < MAX_PER_DEPT_ROW) {
        d.members.push(item);
        placed = true;
        break;
      }
    }
    if (!placed && depts.length < MAX_DEPT_ROWS) {
      const idx = depts.length;
      depts.push({
        id: `dept-spill-${idx + 1}`,
        rawName: "",
        tone: tones[idx % tones.length],
        members: [item],
      });
    }
  }

  // 2. Eliminate ANY lonely 1-seat row when total seats >= 2!
  const totalSeats = depts.reduce((sum, d) => sum + d.members.length, 0);
  if (totalSeats >= 2 && depts.length > 1) {
    let guard = 0;
    while (guard++ < 8) {
      const singleIdx = depts.findIndex((d) => d.members.length === 1);
      if (singleIdx === -1 || depts.length <= 1) break;

      // Option A: merge into another row that has < 5 capacity
      let mergeTarget = -1;
      let minLen = Infinity;
      for (let i = 0; i < depts.length; i++) {
        if (i === singleIdx) continue;
        if (depts[i].members.length < MAX_PER_DEPT_ROW && depts[i].members.length < minLen) {
          minLen = depts[i].members.length;
          mergeTarget = i;
        }
      }
      if (mergeTarget !== -1) {
        depts[mergeTarget].members.push(...depts[singleIdx].members);
        depts.splice(singleIdx, 1);
        continue;
      }

      // Option B: all other rows are full (5 seats) — borrow 1 seat from the largest row so 5+1 -> 4+2
      let donorIdx = -1;
      let maxLen = 0;
      for (let i = 0; i < depts.length; i++) {
        if (i === singleIdx) continue;
        if (depts[i].members.length > maxLen) {
          maxLen = depts[i].members.length;
          donorIdx = i;
        }
      }
      if (donorIdx !== -1 && maxLen >= 3) {
        const moved = depts[donorIdx].members.pop();
        if (moved) depts[singleIdx].members.push(moved);
      } else {
        break;
      }
    }
  }

  return depts.map((d, i) => {
    const sorted = sortRowMembersForDisplay(d.members.slice(0, MAX_PER_DEPT_ROW));
    return {
      id: d.id || `dept-${i + 1}`,
      name: humanizeDeptTitle(d.rawName, sorted, i),
      tone: d.tone || tones[i % tones.length],
      members: sorted,
    };
  });
}

function groupSpotlightIntoDepartments(spotlightSeats, threads) {
  if (spotlightSeats.length === 0) return [];
  if (spotlightSeats.length === 1) {
    return enforceBalancedRows([
      { id: "dept-core", name: "核心协作主创", tone: "amber", members: spotlightSeats },
    ]);
  }

  // 1. Multi-studio Alpha / Beta / MA competition pattern (e.g. Olympic-Craft Emblem)
  const alpha = spotlightSeats.filter((m) => /^alpha[-_]/i.test(m.name));
  const beta = spotlightSeats.filter((m) => /^beta[-_]/i.test(m.name));
  if (alpha.length >= 2 && beta.length >= 2) {
    const rest = spotlightSeats.filter((m) => !/^alpha[-_]/i.test(m.name) && !/^beta[-_]/i.test(m.name));
    return enforceBalancedRows([
      { id: "dept-alpha", name: "Alpha 东方视觉", tone: "amber", members: alpha },
      { id: "dept-beta", name: "Beta 现代设计", tone: "cobalt", members: beta },
      { id: "dept-ma", name: "MA 外部特遣", tone: "mint", members: rest },
    ]);
  }

  // 2. Check explicit `plan.json` threads ONLY when every matched thread has >= 2 members AND high coverage
  const validThreads = Array.isArray(threads)
    ? threads.filter((t) => Array.isArray(t.members) && t.members.length >= 2)
    : [];

  if (validThreads.length >= 2) {
    const assigned = new Set();
    const tones = ["amber", "cobalt", "mint"];
    const threadBuckets = validThreads.slice(0, MAX_DEPT_ROWS).map((t, idx) => {
      const allow = new Set(t.members);
      const matched = spotlightSeats.filter((s) => allow.has(s.name) && !assigned.has(s.name));
      matched.forEach((s) => assigned.add(s.name));
      return {
        id: t.id || `dept-thread-${idx + 1}`,
        name: t.title || "",
        tone: tones[idx % tones.length],
        members: matched,
      };
    }).filter((b) => b.members.length > 0);

    const hasSingleThread = threadBuckets.some((b) => b.members.length === 1);
    const leftovers = spotlightSeats.filter((s) => !assigned.has(s.name));

    // Only keep explicit thread grouping if zero single-member threads AND leftovers fit cleanly without overflowing
    if (!hasSingleThread && threadBuckets.length >= 1 && leftovers.length <= MAX_PER_DEPT_ROW) {
      if (leftovers.length >= 2 && threadBuckets.length < MAX_DEPT_ROWS) {
        threadBuckets.push({
          id: "dept-extra",
          name: "",
          tone: tones[threadBuckets.length % tones.length],
          members: leftovers,
        });
        return enforceBalancedRows(threadBuckets);
      }
      if (leftovers.length === 0) {
        return enforceBalancedRows(threadBuckets);
      }
    }

    // If current-phase threads form a crisp 2..5 member front-wave while leftovers are earlier-phase workers (e.g. 4 + 7 = 11),
    // put the thread members cleanly in Row 1 and split earlier workers semantically across Rows 2 & 3!
    const currentPhaseMembers = threadBuckets.flatMap((b) => b.members);
    if (currentPhaseMembers.length >= 2 && currentPhaseMembers.length <= MAX_PER_DEPT_ROW && leftovers.length >= 4) {
      const earlierBuild = [];
      const earlierArch = [];
      for (const s of leftovers) {
        const sig = `${s.name} ${s.studioRole}`.toLowerCase();
        if (/(?:verif|audit|critic|gate|review|architect|inventor|portrait|taste|research|explor|总师|终审|盘点|画像|审计)/i.test(sig)) {
          earlierArch.push(s);
        } else {
          earlierBuild.push(s);
        }
      }
      return enforceBalancedRows([
        { id: "dept-active", name: "本轮攻坚与策展", tone: "amber", members: currentPhaseMembers },
        { id: "dept-build", name: "核心研发与修复", tone: "cobalt", members: earlierBuild },
        { id: "dept-review", name: "架构调研与终审", tone: "mint", members: earlierArch },
      ]);
    }
  }

  // 3. Semantic & activity-aware balanced grouping (2–5 seats per row, NEVER 1-seat row!)
  if (spotlightSeats.length <= 4) {
    return enforceBalancedRows([
      { id: "dept-core", name: "核心研发与协作", tone: "amber", members: spotlightSeats },
    ]);
  }

  // If there is a distinct active wave (working/waiting) alongside earlier completed workers (e.g. 4 active + 7 completed)
  const activeWave = spotlightSeats.filter((s) => s.status === "working" || s.status === "waiting");
  const finishedWave = spotlightSeats.filter((s) => s.status !== "working" && s.status !== "waiting");

  if (activeWave.length >= 2 && activeWave.length <= 5 && finishedWave.length >= 4) {
    const finishedBuild = [];
    const finishedArchReview = [];
    for (const s of finishedWave) {
      const sig = `${s.name} ${s.studioRole}`.toLowerCase();
      if (/(?:verif|audit|critic|gate|review|architect|inventor|portrait|taste|research|explor|总师|终审|盘点|画像|审计)/i.test(sig)) {
        finishedArchReview.push(s);
      } else {
        finishedBuild.push(s);
      }
    }
    return enforceBalancedRows([
      { id: "dept-active", name: "本轮攻坚与策展", tone: "amber", members: activeWave },
      { id: "dept-build", name: "核心研发与修复", tone: "cobalt", members: finishedBuild },
      { id: "dept-review", name: "架构调研与终审", tone: "mint", members: finishedArchReview },
    ]);
  }

  // General semantic split into 2 or 3 balanced rows (Core Build / Arch & Research / Review & External)
  const bucketBuild = [];
  const bucketArchReview = [];
  const bucketExternal = [];

  for (const s of spotlightSeats) {
    const sig = `${s.name} ${s.studioRole} ${s.model}`.toLowerCase();
    if (/(?:relay|astra|sol|dsh|pi|external|外审|中继|特派)/i.test(sig)) {
      bucketExternal.push(s);
    } else if (/(?:verif|audit|critic|gate|review|architect|inventor|portrait|taste|explor|curat|scout|research|总师|终审|盘点|画像|策展|深研|审计)/i.test(sig)) {
      bucketArchReview.push(s);
    } else {
      bucketBuild.push(s);
    }
  }

  const rawRows = [];
  if (bucketBuild.length) rawRows.push({ id: "dept-build", name: "核心研发与修复", tone: "amber", members: bucketBuild });
  if (bucketArchReview.length) rawRows.push({ id: "dept-arch", name: "架构调研与终审", tone: "cobalt", members: bucketArchReview });
  if (bucketExternal.length) rawRows.push({ id: "dept-ext", name: "外部协作与门禁", tone: "mint", members: bucketExternal });

  // If everything landed in 1 bucket > 5 seats, split evenly into 2 balanced rows
  if (rawRows.length === 1 && rawRows[0].members.length > MAX_PER_DEPT_ROW) {
    const all = rawRows[0].members;
    const half = Math.ceil(all.length / 2);
    return enforceBalancedRows([
      { id: "dept-build", name: "核心研发与修复", tone: "amber", members: all.slice(0, half) },
      { id: "dept-arch", name: "架构调研与终审", tone: "cobalt", members: all.slice(half) },
    ]);
  }

  return enforceBalancedRows(rawRows);
}

function buildEmptyWavesView() {
  const calmCoord = {
    id: "coordinator",
    name: "coordinator",
    rawHandle: "coordinator",
    role: "coordinator",
    displayName: "主控统筹",
    studioRole: "主控统筹",
    titleZh: "主控统筹",
    taskScopeZh: "统筹全员任务拆解与分工节奏，把控审查与最终交付",
    latestOutcomeZh: "当前未检测到活跃的团队协作会话，画案已就绪待命",
    activityZh: "画案就绪等待启幕",
    statusLabelZh: "待命",
    statusTone: "waiting",
    isWarn: false,
    metrics: [],
    rawDetailLines: [],
    deliverables: [],
    family: "Antigravity",
    model: "",
    state: "waiting",
    lifecycle: "waiting",
    status: "waiting",
    done: false,
    lastSeq: null,
    lastPost: "当前未检测到活跃的团队协作会话",
    bubbleSpeech: "画案就绪等待启幕",
    files: [],
    tokens: null,
    hitRate: null,
    avatarKey: "antigravity-floating",
    auraClass: "aura-sky",
    spriteKey: "gemini",
    deskFile: null,
    orderIndex: 0,
  };

  const cockpit = deriveMissionCockpit(null, [], [calmCoord], [], new Map([["coordinator", "主控统筹"]]));

  return {
    convId: "empty",
    convTitle: "暂无活跃会话",
    fullTitle: "当前未检测到活跃协作会话",
    goalZh: cockpit.goalZh,
    cockpit,
    roster: [calmCoord],
    watchdogs: [],
    overflowWorkersCount: 0,
    overflowWorkerNames: [],
    totalNonMonitorWorkers: 0,
    waves: [
      {
        waveId: "wave-1",
        waveNum: 1,
        tabLabel: "实况全览",
        waveTitle: "实况全览 · 待命画案",
        timeRange: "",
        progress: { done: 0, total: 0 },
        coordinator: calmCoord,
        departments: [],
        members: [calmCoord],
        overflowWorkersCount: 0,
        overflowWorkerNames: [],
        chatItems: [
          {
            seq: 1,
            agent: "coordinator",
            agentRoleZh: "主控统筹",
            isCoordinator: true,
            timeShort: "",
            renderKind: "outcome",
            actionKind: "update",
            actionLabelZh: "协同同步",
            actionTone: "muted",
            target: null,
            targetRoleZh: null,
            prose: "当前未检测到活跃的团队协作会话。启动 /swarm 后，团队成员分工、莫奈棉浆席位与中文进展流将自动同步显影。",
            metrics: [],
            disclosureLabel: null,
            detailLines: [],
            files: [],
          },
        ],
        hiddenEarlierCount: 0,
      },
    ],
  };
}

/**
 * Convert a `hive.snapshot/2` payload into a complete v6.1.0 Monet Atelier + Commander Digest view model.
 */
export function snapshotToWavesView(snapshot) {
  if (!snapshot || !snapshot.swarmId || !Array.isArray(snapshot.members) || snapshot.members.length === 0) {
    return buildEmptyWavesView();
  }

  const rawMembers = snapshot.members.filter((m) => m && typeof m === "object");
  if (rawMembers.length === 0) {
    return buildEmptyWavesView();
  }
  const rawBoard = Array.isArray(snapshot.board) ? snapshot.board.filter((b) => b && typeof b === "object") : [];
  const rawThreads = Array.isArray(snapshot.threads) ? snapshot.threads.filter((t) => t && typeof t === "object") : [];

  const convTitle = humanizeSessionTitle(snapshot);
  const fullTitle = cleanHumanText(snapshot.title || convTitle) || convTitle;

  const memberByName = new Map(rawMembers.map((m) => [m.name, m]));

  // Assign 100% distinct 4-char Chinese role titles across the entire swarm!
  const usedTitles = new Set();
  const roleMap = new Map();
  // Assign coordinator first, then active/spotlight workers in priority order so active seats always get the crispest role names
  const orderedForRoles = [...rawMembers].sort((a, b) => {
    if (a.role === "coordinator" || a.name === "coordinator") return -1;
    if (b.role === "coordinator" || b.name === "coordinator") return 1;
    const wDiff = (b.status === "working" ? 1 : 0) - (a.status === "working" ? 1 : 0);
    if (wDiff !== 0) return wDiff;
    return (b.lastSeq ?? -1) - (a.lastSeq ?? -1);
  });
  for (const m of orderedForRoles) {
    roleMap.set(m.name, humanizeRoleTitle(m, usedTitles));
  }

  const rawCoord = rawMembers.find((m) => m.role === "coordinator" || m.name === "coordinator") || {
    name: "coordinator",
    role: "coordinator",
    activityZh: "统筹全局协作进度",
    state: "waiting",
    lifecycle: "waiting",
    status: "waiting",
  };

  const watchdogs = rawMembers
    .filter((m) => m && MONITOR_RE.test(m.name || ""))
    .map((m) => ({
      name: m.name,
      roleTitleZh: roleMap.get(m.name) || "巡检哨兵",
      status: m.status || "waiting",
    }));

  const eligibleWorkers = rawMembers.filter(
    (m) => m && m.role !== "coordinator" && m.name !== "coordinator" && !MONITOR_RE.test(m.name || ""),
  );

  const chunks = segmentBoardIntoChunks(rawBoard);
  const totalWaves = chunks.length;

  const globalLastPostByAgent = new Map();
  for (const p of rawBoard) {
    if (p && p.agent && !isRoutineWatchdogNoise(p)) {
      globalLastPostByAgent.set(p.agent, p);
    }
  }

  const allHumanPosts = rawBoard
    .filter((p) => p && !isRoutineWatchdogNoise(p))
    .map((p) => humanizePostEvent(p, memberByName, roleMap));

  let cumulativePosts = [];
  const waves = chunks.map((chunk, waveIdx) => {
    const isLatestWave = waveIdx === totalWaves - 1;
    cumulativePosts = cumulativePosts.concat(chunk);

    const wavePostByAgent = new Map();
    const waveActiveSet = new Set();
    for (const p of cumulativePosts) {
      if (p && p.agent && !isRoutineWatchdogNoise(p)) {
        wavePostByAgent.set(p.agent, p);
      }
    }
    for (const p of chunk) {
      if (!p) continue;
      if (p.agent) waveActiveSet.add(p.agent);
      if (Array.isArray(p.mentions)) {
        p.mentions.forEach((m) => waveActiveSet.add(m));
      }
    }

    const statusRank = (m) => {
      if (m.status === "working") return 0;
      if (m.status === "waiting") return 1;
      if (m.status === "completed") return 2;
      return 3;
    };

    const sortedWorkers = [...eligibleWorkers].sort((a, b) => {
      if (isLatestWave) {
        const sr = statusRank(a) - statusRank(b);
        if (sr !== 0) return sr;
      } else {
        const inA = waveActiveSet.has(a.name) ? 1 : 0;
        const inB = waveActiveSet.has(b.name) ? 1 : 0;
        if (inB !== inA) return inB - inA;
        const sr = statusRank(a) - statusRank(b);
        if (sr !== 0) return sr;
      }
      const seqA = a.lastSeq ?? -1;
      const seqB = b.lastSeq ?? -1;
      if (seqB !== seqA) return seqB - seqA;
      const tokDiff = computeMemberTotalTokens(b) - computeMemberTotalTokens(a);
      if (tokDiff !== 0) return tokDiff;
      return String(a.name).localeCompare(String(b.name));
    });

    const chosenRaw = sortedWorkers.slice(0, MAX_SPOTLIGHT_WORKERS);
    const overflowWorkersCount = Math.max(0, eligibleWorkers.length - chosenRaw.length);
    const overflowWorkerNames = sortedWorkers.slice(MAX_SPOTLIGHT_WORKERS).map((m) => roleMap.get(m.name) || m.name);

    const coordPost = wavePostByAgent.get("coordinator") || globalLastPostByAgent.get("coordinator") || null;
    const coordinator = decorateSeatMember(rawCoord, coordPost, 0, roleMap, memberByName, rawBoard);

    const spotlightSeats = chosenRaw.map((m, idx) => {
      const postObj = wavePostByAgent.get(m.name) || globalLastPostByAgent.get(m.name) || null;
      return decorateSeatMember(m, postObj, idx + 1, roleMap, memberByName, rawBoard);
    });

    const departments = groupSpotlightIntoDepartments(spotlightSeats, rawThreads);
    const { chatItems, hiddenEarlierCount } = formatWaveChatItems(chunk, memberByName, roleMap);

    if (chatItems.length === 0) {
      chatItems.push({
        seq: 1,
        agent: "coordinator",
        agentRoleZh: "主控统筹",
        isCoordinator: true,
        timeShort: "",
        renderKind: "outcome",
        actionKind: "update",
        actionLabelZh: "协同同步",
        actionTone: "muted",
        target: null,
        targetRoleZh: null,
        prose: "团队成员已就绪，正在同步最新协作分工与进展。",
        metrics: [],
        disclosureLabel: null,
        detailLines: [],
        files: [],
      });
    }

    const tabLabel = totalWaves === 1 ? "实况全览" : `第${waveIdx + 1}轮`;
    const waveTitle = totalWaves === 1
      ? `实况全览 · ${convTitle}`
      : `第 ${waveIdx + 1} 轮 · ${deriveRoundSubtitle(chunk, waveIdx, totalWaves, snapshot)}`;

    return {
      waveId: `wave-${waveIdx + 1}`,
      waveNum: waveIdx + 1,
      tabLabel,
      waveTitle,
      timeRange: computeTimeRange(chunk),
      progress: snapshot.progress || { done: 0, total: eligibleWorkers.length },
      coordinator,
      departments,
      members: [coordinator, ...spotlightSeats],
      overflowWorkersCount,
      overflowWorkerNames,
      chatItems,
      hiddenEarlierCount,
    };
  });

  const latestWave = waves[waves.length - 1];
  // Build honest core roster & cockpit over ALL eligible workers (or spotlight if >14? No: core progress is over eligibleWorkers!)
  const allDecoratedCore = eligibleWorkers.map((m, idx) => {
    const postObj = globalLastPostByAgent.get(m.name) || null;
    return decorateSeatMember(m, postObj, idx + 1, roleMap, memberByName, rawBoard);
  });
  const cockpit = deriveMissionCockpit(snapshot, allDecoratedCore, rawMembers, allHumanPosts, roleMap);

  return {
    convId: snapshot.swarmId,
    convTitle,
    fullTitle,
    goalZh: cockpit.goalZh,
    cockpit,
    roster: latestWave ? latestWave.members : [],
    watchdogs,
    summaryZh: cockpit.liveFocusZh,
    progress: { done: cockpit.coreDone, total: cockpit.coreTotal, pct: cockpit.corePct },
    counts: snapshot.counts || { completed: 0, working: 0, waiting: 0, aborted: 0, unknown: 0 },
    overflowWorkersCount: latestWave ? latestWave.overflowWorkersCount : 0,
    overflowWorkerNames: latestWave ? latestWave.overflowWorkerNames : [],
    totalNonMonitorWorkers: eligibleWorkers.length,
    waves,
  };
}
