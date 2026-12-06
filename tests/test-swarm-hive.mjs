/**
 * K1 (synthetic fixture unit tests for Snapshot v2 + v6 snapshotToWavesView adapter, monitor-*, conciseTitle, zero ellipsis),
 * K2 (live stdio MCP probe incl. v6.1.0 server version, list_swarms, open_swarm_hive, poll_hive_snapshot),
 * K3 (single-file v6.1.0 R2-A Monet Cotton-Atelier HTML check < 4.0 MiB, 0 external http(s), 0 inputs/selects,
 *     embedded SilkLaminarStage, __HIVE_SPRITES__, __HIVE_PLATES__, __HIVE_ASSETS__, WOFF2 data fonts).
 * Run: node --test tests/test-swarm-hive.mjs
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  conciseTitle,
  deriveState,
  deriveStatus,
  deriveTitleZh,
  listSwarms,
  mapFamily,
  readSnapshot,
  truncateText,
} from "../server/swarm-reader.mjs";
import {
  deriveMissionCockpit,
  extractMetricsChips,
  humanizeGoal,
  humanizePostEvent,
  humanizeRoleTitle,
} from "../ui/src/humanizer.mjs";
import { snapshotToWavesView } from "../ui/src/snapshot-waves-adapter.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(HERE, "..");
const SERVER_PATH = path.join(PLUGIN_ROOT, "server", "hive-mcp-server.mjs");
const APP_HTML_PATH = path.join(PLUGIN_ROOT, "ui", "dist", "app.html");

function makeLargeTempSwarm() {
  const convId = "33333333-4444-5555-6666-777777777777";
  const workerId = "cccccccc-dddd-eeee-ffff-000000000001";
  const members = {
    coordinator: { conversation_id: convId, role: "coordinator", applied_model: "gemini-4-carbon-high", killed: false, last_read_seq: 15, wait_since: 15 },
    "systems-auditor": { conversation_id: workerId, role: "worker", applied_model: "claude-opus-5-5-high", killed: true, last_read_seq: 12, wait_since: 12 },
    "opus-architect": { conversation_id: workerId, role: "worker", applied_model: "claude-opus-5-5-high", killed: false, last_read_seq: 12, wait_since: 12 },
    "astra-relay": { conversation_id: workerId, role: "worker", applied_model: "gemini-4-hydrogen-low", killed: false, last_read_seq: 15, wait_since: 15 },
    "opus-critic": { conversation_id: workerId, role: "worker", applied_model: "claude-opus-5-5-high", killed: false, last_read_seq: 12, wait_since: 12 },
    "token-explorer": { conversation_id: workerId, role: "worker", applied_model: "gemini-4-neon-high", killed: false, last_read_seq: 12, wait_since: 12 },
    "ledger-archive": { conversation_id: workerId, role: "worker", applied_model: "gemini-4-neon-high", killed: false, last_read_seq: 12, wait_since: 12 },
    "ledger-orb": { conversation_id: workerId, role: "worker", applied_model: "gemini-4-neon-high", killed: false, last_read_seq: 12, wait_since: 12 },
    "hive-v2-artisan": { conversation_id: workerId, role: "worker", applied_model: "gemini-4-neon-high", killed: false, last_read_seq: 12, wait_since: 12 },
    "neon-builder": { conversation_id: workerId, role: "worker", applied_model: "gemini-4-neon-medium", killed: false, last_read_seq: 12, wait_since: 12 },
    "neon-skill": { conversation_id: workerId, role: "worker", applied_model: "gemini-4-neon-medium", killed: false, last_read_seq: 12, wait_since: 12 },
    "neon-explorer": { conversation_id: workerId, role: "worker", applied_model: "gemini-4-neon-high", killed: false, last_read_seq: 12, wait_since: 12 },
    "hydrogen-fast": { conversation_id: workerId, role: "worker", applied_model: "gemini-4-hydrogen-low", killed: false, last_read_seq: 12, wait_since: 12 },
    monitor: { conversation_id: workerId, role: "worker", applied_model: "gemini-4-carbon-high", killed: true, last_read_seq: 15, wait_since: 15 },
  };
  const posts = [
    { seq: 1, agent: "coordinator", kind: "brief", time: "2026-12-05 10:00:00", text: "@systems-auditor @opus-architect @astra-relay Kickoff architecture & verification" },
    { seq: 2, agent: "systems-auditor", time: "2026-12-05 10:03:00", text: "@coordinator [done] Completed system audit with 0 regressions" },
    { seq: 3, agent: "opus-architect", time: "2026-12-05 10:04:00", text: "@coordinator [done] Delivered contract specification" },
    { seq: 4, agent: "astra-relay", time: "2026-12-05 10:06:00", text: "**Relay astra-max** - codex / gpt-6.2-astra / effort=max\nVERDICT: PASS — 0 findings" },
  ];
  return makeTempSwarm({ convId, members, posts });
}

function makeTempSwarm(opts = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hive-v6-test-"));
  const convId = opts.convId || "11111111-2222-3333-4444-555555555555";
  const workerConvId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
  const noTokConvId = "bbbbbbbb-cccc-dddd-eeee-ffffffffffff";
  const swarmDir = path.join(root, "brain", convId, ".system_generated", "swarm");
  const logDir = path.join(root, "brain", workerConvId, ".system_generated", "logs");
  fs.mkdirSync(swarmDir, { recursive: true });
  fs.mkdirSync(logDir, { recursive: true });

  const sampleArtifactPath = path.join(root, "deliverable-note.md");
  fs.writeFileSync(sampleArtifactPath, "# Sample Deliverable\n".repeat(120), "utf8");

  const members = opts.members || {
    coordinator: { conversation_id: convId, role: "coordinator", applied_model: "gemini-4-carbon-high", killed: false, last_read_seq: 9, wait_since: 9 },
    "worker-done-killed": { conversation_id: workerConvId, role: "worker", applied_model: "gemini-4-neon-medium", killed: true, last_read_seq: 4, wait_since: 4 },
    "worker-thanks": { conversation_id: workerConvId, role: "worker", applied_model: "claude-opus-5-5-high", killed: false, last_read_seq: 6, wait_since: 6 },
    "worker-rework": { conversation_id: workerConvId, role: "worker", applied_model: "gemini-4-neon-high", killed: false, wake_mode: "working", last_read_seq: 8, wait_since: 5 },
    "worker-aborted": { conversation_id: noTokConvId, role: "worker", applied_model: "gemini-4-hydrogen-low", killed: true, last_read_seq: 2, wait_since: 2 },
    monitor: { conversation_id: noTokConvId, role: "worker", applied_model: "gemini-4-carbon-high", killed: true, last_read_seq: 8, wait_since: 8 },
    "monitor-2": { conversation_id: noTokConvId, role: "worker", applied_model: "gemini-4-carbon-high", killed: true, last_read_seq: 9, wait_since: 9 },
    "worker-unk": { conversation_id: noTokConvId, role: "worker", applied_model: "custom-model", killed: false },
  };
  fs.writeFileSync(path.join(swarmDir, "members.json"), JSON.stringify({ title: "Synthetic Swarm Studio v6: Full Integration Suite", members }), "utf8");

  if (!opts.omitPlan) {
    fs.writeFileSync(path.join(swarmDir, "plan.json"), JSON.stringify({
      goal: { title: "Goal", line: "Ship Swarm Studio v6" },
      tasks: {
        "worker-rework": "Build Monet Atelier UI",
        "worker-thanks": "Review architecture",
      },
      threads: [{ id: "t1", title: "主研发线", goal: "Build", tasks: ["worker-done-killed", "worker-rework"] }],
    }), "utf8");
  }

  const posts = opts.posts || [
    { seq: 1, agent: "coordinator", kind: "brief", time: "2026-12-04 19:01:12", text: "@worker-done-killed Build initial module" },
    { seq: 2, agent: "worker-done-killed", time: "2026-12-04 19:05:44", text: `@coordinator [done] finished module cleanly at ${sampleArtifactPath}` },
    { seq: 3, agent: "coordinator", kind: "brief", time: "2026-12-04 19:06:00", text: "@worker-thanks Review PR" },
    { seq: 4, agent: "worker-thanks", time: "2026-12-04 19:08:30", text: "@coordinator [review] approved with zero blockers" },
    { seq: 5, agent: "coordinator", time: "2026-12-04 19:09:00", text: "Thanks @worker-thanks and @worker-done-killed great job!" },
    { seq: 6, agent: "coordinator", kind: "brief", time: "2026-12-04 19:10:00", text: "@worker-rework Build widget" },
    { seq: 7, agent: "worker-rework", time: "2026-12-04 19:12:00", text: "@coordinator [done] v1 widget..." },
    { seq: 8, agent: "coordinator", time: "2026-12-04 19:14:00", text: "@worker-rework [rework] fix one layout edge case" },
    { seq: 9, agent: "astra-relay", time: "2026-12-04 19:16:05", text: "**Relay astra-max** - codex / gpt-6.2-astra / effort=max\nVERDICT: PASS — 0 findings" },
  ];
  fs.writeFileSync(path.join(swarmDir, "board.jsonl"), posts.map((p) => JSON.stringify(p)).join("\n") + "\n", "utf8");

  const sentinel = "TOP_SECRET_TRANSCRIPT_SENTINEL_XYZ987";
  fs.writeFileSync(path.join(logDir, "transcript.jsonl"), [
    JSON.stringify({ input_tokens: 1200, output_tokens: 300, cache_read_tokens: 800, content: sentinel, thinking: sentinel }),
    JSON.stringify({ input_tokens: 500, output_tokens: 100, cache_read_tokens: 200, content: sentinel }),
  ].join("\n") + "\n", "utf8");

  return { root, convId, sentinel, sampleArtifactPath, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}

function createRpcClient(proc) {
  const rl = readline.createInterface({ input: proc.stdout, crlfDelay: Infinity });
  const pending = new Map();
  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const msg = JSON.parse(trimmed);
    if (pending.has(msg.id)) {
      const resolve = pending.get(msg.id);
      pending.delete(msg.id);
      resolve(msg);
    }
  });
  return (id, method, params = {}) => new Promise((resolve, reject) => {
    pending.set(id, resolve);
    proc.once("error", reject);
    proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}

describe("K1 — swarm-reader + v6 snapshotToWavesView adapter synthetic fixtures", () => {
  it("resolves killed+done -> completed, monitor & monitor-2 -> completed, board enrichment (kind, timeShort, files, verdict), and zero ellipsis", () => {
    const fx = makeTempSwarm();
    try {
      const snap = readSnapshot(fx.root, { conversationId: fx.convId });
      assert.equal(snap.schema, "hive.snapshot/2");
      assert.equal(snap.displayTitle, "Synthetic Swarm Studio v6");
      const byName = Object.fromEntries(snap.members.map((m) => [m.name, m]));

      assert.equal(byName["worker-done-killed"].lifecycle, "killed");
      assert.equal(byName["worker-done-killed"].done, true);
      assert.equal(byName["worker-done-killed"].status, "completed");

      assert.equal(byName["worker-thanks"].done, true);
      assert.equal(byName["worker-thanks"].status, "completed");

      assert.equal(byName["worker-rework"].done, false);
      assert.equal(byName["worker-rework"].status, "working");

      assert.equal(byName["worker-aborted"].done, false);
      assert.equal(byName["worker-aborted"].status, "aborted");
      assert.equal(byName["worker-aborted"].tokens, null);
      assert.equal(byName["worker-aborted"].hitRate, null);

      assert.equal(byName["monitor"].status, "completed");
      assert.equal(byName["monitor-2"].status, "completed");
      assert.ok(byName["monitor"].activityZh.includes("全程值守零卡死"));
      assert.ok(byName["monitor-2"].activityZh.includes("全程值守零卡死"));

      assert.equal(byName["worker-unk"].status, "unknown");
      assert.equal(byName["worker-unk"].hitRate, null);

      assert.deepEqual(byName["worker-done-killed"].tokens, { input: 1700, output: 400, cacheRead: 1000 });
      assert.equal(byName["worker-done-killed"].hitRate, 37);

      assert.deepEqual(snap.progress, { done: 4, total: 7, pct: 57 });

      const p1 = snap.board.find((b) => b.seq === 1);
      assert.equal(p1.kind, "brief");
      assert.equal(p1.timeShort, "19:01");
      assert.equal(p1.verdict, null);

      const p2 = snap.board.find((b) => b.seq === 2);
      assert.equal(p2.timeShort, "19:05");
      assert.equal(p2.files.length, 1);
      assert.equal(p2.files[0].name, "deliverable-note.md");
      assert.ok(p2.files[0].sizeLabel.endsWith("KB"));

      const p8 = snap.board.find((b) => b.seq === 8);
      assert.equal(p8.verdict, "REWORK");

      const p9 = snap.board.find((b) => b.seq === 9);
      assert.equal(p9.verdict, "PASS");

      const truncated = truncateText("Alpha beta gamma delta epsilon zeta eta theta...", 24);
      assert.ok(!truncated.includes("…") && !truncated.includes("..."));
      const concise = conciseTitle("TastePrint LifeHack Sprint: Interactive Craft, Holistic Prompt & Contest Pack...");
      assert.ok(!concise.includes("…") && !concise.includes("..."));

      for (const b of snap.board) {
        assert.ok(!b.text.includes("…") && !b.text.includes("..."), `ellipsis in board text: ${b.text}`);
      }

      for (const m of snap.members) {
        assert.equal(m.titleZh.length, 4, `titleZh not 4 chars for ${m.name}: ${m.titleZh}`);
        assert.ok(m.activityZh.length >= 8 && m.activityZh.length <= 12, `activityZh len out of 8..12 for ${m.name}: "${m.activityZh}" (${m.activityZh.length})`);
        assert.ok(!m.activityZh.includes("…") && !m.activityZh.includes("..."), `ellipsis in activityZh: ${m.activityZh}`);
      }

      assert.equal(snap.gate.lastVerdict, "PASS");
      assert.equal(snap.gate.model, "gpt-6.2-astra");
      assert.ok(!JSON.stringify(snap).includes(fx.sentinel), "transcript sentinel leaked!");

      const list = listSwarms(fx.root, 8);
      assert.equal(list.length, 1);
      assert.equal(list[0].id, fx.convId);
      assert.ok(list[0].displayTitle && !list[0].displayTitle.includes("…"));

      const second = readSnapshot(fx.root, { conversationId: fx.convId, etag: snap.etag });
      assert.deepEqual(second, { unchanged: true, etag: snap.etag });
    } finally {
      fx.cleanup();
    }
  });

  it("maps snapshotToWavesView cleanly: empty state, <=3 depts, 2..5 seats/row, <=14 spotlight workers, and zero CLI/relay plumbing leak", () => {
    const emptyView = snapshotToWavesView(null);
    assert.equal(emptyView.waves.length, 1);
    assert.equal(emptyView.waves[0].tabLabel, "实况全览");
    assert.equal(emptyView.waves[0].coordinator.bubbleSpeech, "画案就绪等待启幕");
    assert.equal(emptyView.cockpit.stages.length, 4);

    // 22-worker swarm with relay_dispatch.py logs -> capped at 1 + 14 = 15 stage seats across <= 3 rows (<= 5 each)
    const manyMembers = [
      { name: "coordinator", role: "coordinator", titleZh: "蜂王主脑", activityZh: "统筹全局等待蜂群汇报", state: "waiting", status: "waiting", lastSeq: 30 },
      { name: "monitor", role: "worker", titleZh: "巡检哨兵", activityZh: "已全程值守零卡死", state: "killed", status: "completed", lastSeq: 29 },
      ...Array.from({ length: 20 }, (_, i) => ({
        name: `worker-${i + 1}`,
        role: "worker",
        titleZh: "协作工蜂",
        activityZh: "已完成本轮任务交付",
        model: i % 3 === 0 ? "claude-opus-5-5-high" : "gemini-4-neon-high",
        state: i === 0 ? "working" : "killed",
        status: i === 0 ? "working" : "completed",
        lastSeq: i + 1,
        tokens: { input: 1000 * (i + 1), output: 200, cacheRead: 500 },
      })),
    ];
    const board = [
      { seq: 1, agent: "coordinator", kind: "brief", timeShort: "20:00", text: "@worker-1 Build UI" },
      {
        seq: 2,
        agent: "worker-20",
        timeShort: "20:05",
        text: "python.exe relay_dispatch.py --reasoning-effort high\n- effective_model: gpt-6.2-astra\n- exit_code: 0\n- final: 已完成莫奈海风棉浆画案全部视觉门禁核验。",
        fullText: "python.exe relay_dispatch.py --reasoning-effort high\n- effective_model: gpt-6.2-astra\n- exit_code: 0\n- final: 已完成莫奈海风棉浆画案全部视觉门禁核验。",
      },
    ];
    const adapted = snapshotToWavesView({
      schema: "hive.snapshot/2",
      swarmId: "22222222-3333-4444-5555-666666666666",
      title: "统一 /designer 技能构建、审",
      displayTitle: "统一 /designer 技能构建、审",
      progress: { done: 19, total: 21, pct: 90 },
      counts: { completed: 19, working: 1, waiting: 1, aborted: 0, unknown: 0 },
      members: manyMembers,
      threads: [],
      board,
    });

    assert.equal(adapted.convTitle, "统一 /designer 技能构建");
    const latestWave = adapted.waves[adapted.waves.length - 1];
    assert.equal(latestWave.members.length, 15, "stage must cap at Coordinator + 14 spotlight workers");
    assert.equal(latestWave.overflowWorkersCount, 6, "20 eligible workers - 14 spotlight = 6 overflow");
    assert.ok(latestWave.departments.length >= 1 && latestWave.departments.length <= 3);
    for (const d of latestWave.departments) {
      assert.ok(d.members.length >= 2 && d.members.length <= 5, `dept ${d.name} out of 2..5 seats: ${d.members.length}`);
    }
    const serialized = JSON.stringify(latestWave.chatItems);
    assert.ok(!serialized.includes("relay_dispatch.py"), "leaked relay_dispatch.py into chatItems");
    assert.ok(!serialized.includes("effective_model:"), "leaked effective_model into chatItems");
    assert.ok(serialized.includes("已完成莫奈海风棉浆画案全部视觉门禁核验"));
  });

  it("humanizer.mjs v6.1.0: handles 【进展】/【分工】/【审查】/【收官】 protocol, balanced 2..5 rows from 1+1+2 threads, and synthetic snapshot with zero raw English slugs", () => {
    // 1. Priority 0: Native Chinese protocol tags
    const protoBrief = humanizePostEvent({
      seq: 1,
      agent: "coordinator",
      text: "@designer-skill 【分工】构建统一 /designer 入口与几何校验门禁",
      timeShort: "12:00",
    });
    assert.equal(protoBrief.actionKind, "dispatch");
    assert.equal(protoBrief.actionLabelZh, "派发任务");
    assert.ok(protoBrief.humanSummaryZh.includes("构建统一 /designer 入口与几何校验门禁"));

    const protoProgress = humanizePostEvent({
      seq: 2,
      agent: "designer-skill",
      text: "@coordinator 【进展】已修完多行框占位符换行逻辑，11/11 技能测试全绿",
      timeShort: "12:05",
    });
    assert.equal(protoProgress.actionKind, "deliver");
    assert.equal(protoProgress.actionLabelZh, "提交成果");
    assert.ok(protoProgress.humanSummaryZh.includes("已修完多行框占位符换行逻辑"));

    const protoReview = humanizePostEvent({
      seq: 3,
      agent: "opus-verifier",
      text: "@coordinator 【审查】三线独立复核全部通过，0 项违规",
      timeShort: "12:08",
    });
    assert.equal(protoReview.actionKind, "verify_pass");
    assert.equal(protoReview.actionLabelZh, "复核通过");

    const protoSignoff = humanizePostEvent({
      seq: 4,
      agent: "coordinator",
      text: "【收官】全部产线已验收交付，零遗留阻塞项",
      timeShort: "12:10",
    });
    assert.equal(protoSignoff.actionKind, "signoff");
    assert.equal(protoSignoff.actionLabelZh, "阶段收官");

    // 2. Synthetic session with 1+1+2 single-member threads + 7 completed core workers + 1 passive monitor
    const syntheticDesigner = {
      schema: "hive.snapshot/2",
      swarmId: "44444444-0000-0000-0000-000000000000",
      title: "统一 /designer 技能构建、审美素材库无损修复与画廊升级",
      displayTitle: "统一 /designer 技能构建、审",
      goal: { title: "Goal", line: "Create unified /designer, fix library gaps, upgrade Gallery v2" },
      progress: { done: 7, total: 8, pct: 88 },
      counts: { completed: 7, working: 0, waiting: 2, aborted: 0, unknown: 0 },
      threads: [
        { id: "t1", title: "Unified /designer Skill", members: ["designer-skill"] },
        { id: "t2", title: "Non-destructive Library Healing", members: ["library-healer"] },
        { id: "t3", title: "Gallery v2 Performance & UI", members: ["gallery-workbench", "opus-verifier"] },
      ],
      members: [
        { name: "coordinator", role: "coordinator", status: "waiting", lastSeq: 59 },
        { name: "monitor", role: "worker", status: "waiting", lastSeq: 4 },
        { name: "designer-skill", role: "worker", status: "completed", lastSeq: 56, task: null },
        { name: "library-healer", role: "worker", status: "completed", lastSeq: 42, task: null },
        { name: "gallery-workbench", role: "worker", status: "completed", lastSeq: 51, task: null },
        { name: "opus-verifier", role: "worker", status: "completed", lastSeq: 57, task: null },
        { name: "neon-inventory", role: "worker", status: "completed", lastSeq: 20, task: null },
        { name: "neon-taste-portrait", role: "worker", status: "completed", lastSeq: 21, task: null },
        { name: "opus-architect", role: "worker", status: "completed", lastSeq: 22, task: null },
      ],
      board: [
        { seq: 20, agent: "neon-inventory", timeShort: "04:20", text: "@coordinator [done] Completed Cycle-2 surgical fixes (A1, A2, A8, A11, A16) across scripts/audit_library.py" },
        { seq: 21, agent: "neon-taste-portrait", timeShort: "04:21", text: "@coordinator [done] Completed Cycle-2 surgical fixes (A3, A4, A7, A12, A15) across scripts/extract_feedback.py" },
        { seq: 22, agent: "opus-architect", timeShort: "04:22", text: "@coordinator [done] Completed Cycle-2 surgical fixes (A5, A7, A8, A9, A13, A14) across scripts/count_role_cards.py" },
        { seq: 54, agent: "opus-verifier", timeShort: "16:52", text: "@coordinator [done] [rejected] `#51` (`gallery-workbench`) is **100% ACCEPTED** EXCEPT `dom_geometry_runner.mjs` CJK `<textarea>` placeholder" },
        { seq: 56, agent: "designer-skill", timeShort: "16:55", text: "@opus-verifier [done] Applied #54/#55 CJK `<textarea>` placeholder wrapping fix" },
        { seq: 57, agent: "opus-verifier", timeShort: "16:58", verdict: "PASS", text: "@coordinator [done] [accepted] Final independent verification **100% PASS** across all 3 tracks: test_designer_skill.py 11/11 OK, test_gallery.py 21/21 OK (0 skipped)" },
        { seq: 59, agent: "coordinator", timeShort: "18:48", verdict: "PASS", text: "[done] All P7 edge-case patches verified: check-code PASS (0 violations), test_designer_skill.py 11/11 OK, test_gallery.py 21/21 OK, Astra Max VERDICT: PASS — 0 findings" },
      ],
    };

    const synView = snapshotToWavesView(syntheticDesigner);
    assert.equal(synView.convTitle, "统一 /designer 技能构建");
    assert.equal(synView.cockpit.goalZh, "构建统一 /designer 设计技能，无损修复审美素材库并升级画廊工作台");
    assert.equal(synView.cockpit.coreDone, 7);
    assert.equal(synView.cockpit.coreTotal, 7);
    assert.equal(synView.cockpit.corePct, 100);
    assert.equal(synView.cockpit.watchdogCount, 1);
    assert.deepEqual(
      synView.cockpit.stages.map((s) => `${s.id}:${s.state}`),
      ["plan:done", "build:done", "review:done", "ship:done"],
    );
    const synLatest = synView.waves[synView.waves.length - 1];
    assert.ok(synLatest.departments.length >= 2 && synLatest.departments.length <= 3);
    for (const d of synLatest.departments) {
      assert.ok(d.members.length >= 2 && d.members.length <= 5, `lonely or oversized dept: ${d.name} (${d.members.length})`);
      assert.ok(!/Unified \/desig|Non-destructiv|Gallery v2 Per/i.test(d.name), `raw English dept leaked: ${d.name}`);
    }
    const synVisibleText = JSON.stringify({
      convTitle: synView.convTitle,
      cockpit: synView.cockpit,
      depts: synLatest.departments.map((d) => ({ name: d.name, seats: d.members.map((m) => [m.displayName, m.bubbleSpeech, m.taskScopeZh, m.latestOutcomeZh]) })),
      chat: synLatest.chatItems.map((c) => [c.agentRoleZh, c.actionLabelZh, c.prose]),
    });
    for (const bad of ["CJK <", "Unified /desig", "Non-destructiv", "Completed Cycle-2", "Final independent", "蜂王", "工蜂", "蜂巢", "...", "…"]) {
      assert.ok(!synVisibleText.includes(bad), `forbidden string "${bad}" leaked into v6.1.0 humanized view`);
    }

    // Verify extractMetricsChips & humanizeRoleTitle directly
    const chips = extractMetricsChips("test_designer_skill.py 11/11 OK, test_gallery.py 21/21 OK, Astra Max VERDICT: PASS — 0 findings");
    assert.ok(chips.length >= 2 && chips.length <= 3);
    assert.equal(humanizeRoleTitle({ name: "designer-skill" }), "技能架构");
    assert.equal(humanizeGoal({ goal: { line: "Create unified /designer, fix library gaps, upgrade Gallery v2" } }), "构建统一 /designer 设计技能，无损修复审美素材库并升级画廊工作台");
  });

  it("maps preset worker names to distinct 4-char Chinese role titles and guarantees 100% unique titles on 14-member swarm", () => {
    const cases = [
      [{ name: "coordinator", role: "coordinator" }, "蜂王主脑"],
      [{ name: "opus-critic", role: "worker", model: "claude-opus-5-5-high" }, "审美总监"],
      [{ name: "astra-relay", role: "worker", model: "gemini-4-hydrogen-low" }, "外部终审"],
      [{ name: "systems-auditor", role: "worker", model: "claude-opus-5-5-high" }, "系统审计"],
      [{ name: "token-explorer", role: "worker", model: "gemini-4-neon-high" }, "用量探查"],
      [{ name: "ledger-archive", role: "worker", model: "gemini-4-neon-high" }, "周账归档"],
      [{ name: "ledger-orb", role: "worker", model: "gemini-4-neon-high" }, "桌面账本"],
      [{ name: "hive-v2-artisan", role: "worker", model: "gemini-4-neon-high" }, "界面工匠"],
      [{ name: "q-ui-artisan", role: "worker", model: "gemini-4-neon-high" }, "软萌精雕"],
      [{ name: "q-opus-critic", role: "worker", model: "claude-opus-5-5-high" }, "视觉监制"],
      [{ name: "neon-builder", role: "worker", model: "gemini-4-neon-medium" }, "蜂巢建造"],
      [{ name: "opus-architect", role: "worker", model: "claude-opus-5-5-high" }, "架构总师"],
      [{ name: "neon-skill", role: "worker", model: "gemini-4-neon-medium" }, "技能封装"],
      [{ name: "neon-explorer", role: "worker", model: "gemini-4-neon-high" }, "深潜探索"],
      [{ name: "hydrogen-fast", role: "worker", model: "gemini-4-hydrogen-low" }, "极速探针"],
      [{ name: "monitor", role: "worker", model: "gemini-4-carbon-high" }, "巡检哨兵"],
      [{ name: "monitor-2", role: "worker", model: "gemini-4-carbon-high" }, "轮值哨兵"],
      [{ name: "macos-chibi-shipper", role: "worker", model: "gemini-4-carbon-high" }, "集成交付"],
      [{ name: "macos-live-verifier", role: "worker", model: "gemini-4-neon-high" }, "像素终审"],
      [{ name: "custom-99", role: "worker", model: "unknown", task: "清理历史日志数据" }, "清理历史"],
      [{ name: "custom-en", role: "worker", model: "unknown", task: "misc job" }, "协作工蜂"],
    ];
    for (const [input, expected] of cases) {
      const got = deriveTitleZh(input);
      assert.equal(got, expected, `${input.name} -> expected ${expected}, got ${got}`);
      assert.equal(got.length, 4);
    }

    const fx = makeLargeTempSwarm();
    try {
      const liveSnap = readSnapshot(fx.root, { conversationId: fx.convId });
      const titles = liveSnap.members.map((m) => m.titleZh);
      const unique = new Set(titles);
      assert.equal(unique.size, liveSnap.members.length, `duplicate titleZh found in swarm: ${JSON.stringify(titles)}`);
      for (const t of titles) assert.equal(t.length, 4);
      assert.ok(!liveSnap.summaryZh.includes("终审待返工"), `stale verdict leaked into summaryZh: ${liveSnap.summaryZh}`);
    } finally {
      fx.cleanup();
    }
  });

  it("handles [review-request] re-assignment and stale vs fresh gate verdicts cleanly", () => {
    const fx = makeTempSwarm({
      posts: [
        { seq: 1, agent: "coordinator", kind: "brief", text: "@worker-thanks Review v1" },
        { seq: 2, agent: "worker-thanks", text: "@coordinator [done] approved v1" },
        { seq: 3, agent: "astra-relay", text: "**Relay astra-max** - codex / gpt-6.2-astra\nVERDICT: REWORK" },
        { seq: 4, agent: "worker-done-killed", text: "@coordinator [done] fixed rework items" },
        { seq: 5, agent: "coordinator", text: "@worker-thanks [review-request] check v2" },
      ],
    });
    try {
      const snap = readSnapshot(fx.root, { conversationId: fx.convId });
      const byName = Object.fromEntries(snap.members.map((m) => [m.name, m]));
      assert.equal(byName["worker-thanks"].done, false, "[review-request] must reset done until next reply");
      assert.equal(byName["worker-thanks"].status, "waiting");
      assert.equal(snap.gate.isStale, true, "gate before worker [done] must be marked stale");
      assert.ok(!snap.summaryZh.includes("返工"), `stale REWORK should be omitted from summaryZh: ${snap.summaryZh}`);
    } finally {
      fx.cleanup();
    }
  });

  it("rejects INVALID_CONVERSATION_ID and handles missing plan.json", () => {
    const fx = makeTempSwarm({ omitPlan: true });
    try {
      assert.throws(() => readSnapshot(fx.root, { conversationId: "../bad" }), (err) => err.code === "INVALID_CONVERSATION_ID");
      const snap = readSnapshot(fx.root, { conversationId: fx.convId });
      assert.equal(snap.goal, null);
      assert.ok(snap.warnings.includes("MISSING_PLAN_JSON"));
    } finally {
      fx.cleanup();
    }
  });

  it("caps 5000-post board serialization under 256 KB", () => {
    const bigPosts = Array.from({ length: 5000 }, (_, i) => ({
      seq: i + 1,
      agent: "coordinator",
      text: `@worker-rework post #${i + 1} ${"x".repeat(400)}`,
    }));
    const fx = makeTempSwarm({ posts: bigPosts });
    try {
      const snap = readSnapshot(fx.root, { conversationId: fx.convId });
      assert.equal(snap.board.length, 60);
      assert.ok(Buffer.byteLength(JSON.stringify(snap), "utf8") <= 256 * 1024);
    } finally {
      fx.cleanup();
    }
  });

  it("maps family prefixes and deriveState/deriveStatus helpers cleanly", () => {
    assert.equal(mapFamily("gemini-4-neon-high"), "Neon High");
    assert.equal(mapFamily("gemini-4-neon-xhigh"), "Neon High");
    assert.equal(mapFamily("gemini-4-neon-medium"), "Neon");
    assert.equal(mapFamily("gemini-4-hydrogen-low"), "Hydrogen");
    assert.equal(deriveState({ killed: true, last_read_seq: 9, wait_since: 1 }), "killed");
    assert.equal(deriveStatus("killed", true, true), "completed");
    assert.equal(deriveStatus("killed", false, true), "aborted");
  });
});

describe("K2 & K3 — live stdio MCP probe and single-file HTML v6.1.0 Monet Atelier × Commander Digest invariants", () => {
  it("passes K3 single-file v6.1.0 HTML check (<4.0 MiB, split default, zero plaque/brand clutter, 0 external http(s), 0 inputs/selects, SilkLaminarStage, sprites/plates/assets, WOFF2 fonts)", () => {
    const html = fs.readFileSync(APP_HTML_PATH, "utf8");
    const bytes = Buffer.byteLength(html, "utf8");
    assert.ok(bytes > 500_000 && bytes < 4.0 * 1024 * 1024, `unexpected app.html size: ${bytes} (must be < 4.0 MiB)`);
    assert.ok(html.includes('<meta name="color-scheme" content="light">'), "missing light color-scheme meta");
    assert.ok(html.includes('data-view="split"'), "v6.1.0 must default to split view");
    assert.ok(!html.includes("atelier-sky-plaque"), "forbidden decorative .atelier-sky-plaque must be removed in v6.1.0");
    assert.ok(!html.includes("brand-signature"), "forbidden redundant .brand-signature must be removed in v6.1.0");
    assert.ok(html.includes('id="folio-tabs"'), "missing #folio-tabs 2-tab Commander Digest switcher");
    assert.ok(html.includes('id="roster-panel"'), "missing #roster-panel tab");
    assert.ok(html.includes('id="timeline-panel"'), "missing #timeline-panel tab");
    assert.ok(html.includes('id="milestone-stepper"'), "missing 4-stage #milestone-stepper");

    // All 6 codync-orb chibi character WebP avatars embedded in __HIVE_ASSETS__
    for (const key of [
      "antigravity-floating",
      "claude-floating",
      "codex-floating",
      "dsh-floating",
      "dsh-typing-concept",
      "piagent-floating",
    ]) {
      assert.ok(html.includes(`"${key}":"data:image/webp;base64,`), `missing embedded chibi avatar: ${key}`);
    }

    // R2-A Monet Cotton-Atelier globals, fonts, and engine hooks
    assert.ok(html.includes("SilkLaminarStage"), "missing embedded SilkLaminarStage WebGL2 engine");
    assert.ok(html.includes("window.__HIVE_SPRITES__="), "missing window.__HIVE_SPRITES__");
    assert.ok(html.includes("window.__HIVE_WASHES__="), "missing window.__HIVE_WASHES__");
    assert.ok(html.includes("window.__HIVE_PLATES__="), "missing window.__HIVE_PLATES__");
    assert.ok(html.includes("window.__HIVE_ASSETS__="), "missing window.__HIVE_ASSETS__");
    assert.ok(html.includes("tpMonetF02"), "missing tpMonetF02 Monet plate");
    assert.ok(html.includes("turnerSunset"), "missing turnerSunset Turner plate");
    assert.ok(html.includes("data:font/woff2;base64,"), "missing inlined WOFF2 data font");
    assert.ok(html.includes("#F5EFE4") || html.includes("#f5efe4"), "missing R2-A cotton paper #F5EFE4 token");
    assert.ok(html.includes('id="silk-canvas"'), "missing #silk-canvas element");
    assert.ok(html.includes('id="conv-popover"'), "missing #conv-popover switcher");
    assert.ok(html.includes('id="studio-dialog"'), "missing #studio-dialog manuscript modal");

    // Zero inputs, textareas, selects, external URLs, bad fonts, or CSS ellipsis
    assert.equal(/<(input|textarea|select|video)\b/i.test(html), false, "forbidden <input>, <textarea>, <select>, or <video> tag found!");
    assert.ok(!html.includes("HiveDisplaySerif"), "legacy serif font should not appear");
    assert.ok(!html.includes("Consolas"), "monospace Consolas font should not appear");
    assert.ok(!html.includes("Courier New"), "Courier New should not appear");
    assert.ok(!html.includes("text-overflow:ellipsis"), "forbidden text-overflow:ellipsis found in CSS!");
    assert.ok(!html.includes("-webkit-line-clamp"), "forbidden -webkit-line-clamp found in CSS!");
    assert.equal(/\b(?:src|href)\s*=\s*["']https?:\/\//i.test(html), false, "external http(s) src/href found!");
  });

  it("passes K2 stdio probe on synthetic 14-member swarm (v6.1.0 Swarm Studio titles, tools/list, resources/read, warm poll <=40ms)", async () => {
    const fx = makeLargeTempSwarm();
    const proc = spawn(process.execPath, [SERVER_PATH], {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, HIVE_APP_DATA_DIR: fx.root },
    });
    const send = createRpcClient(proc);
    try {
      const init = await send(1, "initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "k2", version: "6.1" } });
      assert.ok(init.result.capabilities.tools);
      assert.ok(init.result.capabilities.resources);
      assert.equal(init.result.serverInfo.version, "6.1.0");

      const tools = await send(2, "tools/list");
      const openTool = tools.result.tools.find((t) => t.name === "open_swarm_hive");
      const pollTool = tools.result.tools.find((t) => t.name === "poll_hive_snapshot");
      const listTool = tools.result.tools.find((t) => t.name === "list_swarms");
      assert.ok(openTool && pollTool && listTool);
      assert.equal(openTool._meta.ui.resourceUri, "ui://swarm-hive/app.html");
      assert.equal(openTool._meta["com.google.antigravity/ui"].entrypoints[0].title, "群聊看板 (Swarm Studio)");
      assert.deepEqual(pollTool._meta.ui.visibility, ["app"]);
      assert.deepEqual(listTool._meta.ui.visibility, ["app"]);

      const res = await send(3, "resources/read", { uri: "ui://swarm-hive/app.html" });
      const content = res.result.contents[0];
      assert.equal(content.mimeType, "text/html;profile=mcp-app");
      assert.ok(Buffer.byteLength(content.text, "utf8") < 4.5 * 1024 * 1024);

      const listRes = await send(4, "tools/call", { name: "list_swarms", arguments: { limit: 12 } });
      const swarms = listRes.result.structuredContent.swarms;
      assert.ok(Array.isArray(swarms) && swarms.length >= 1);
      for (let i = 1; i < swarms.length; i++) {
        assert.ok(swarms[i - 1].mtimeMs >= swarms[i].mtimeMs, "list_swarms not sorted desc by mtimeMs");
      }

      const cold = await send(5, "tools/call", { name: "poll_hive_snapshot", arguments: { conversationId: fx.convId } });
      const snap = cold.result.structuredContent;
      assert.equal(snap.schema, "hive.snapshot/2");
      assert.ok(snap.members.length >= 13, `expected >=13 members, got ${snap.members.length}`);
      const sysAud = snap.members.find((m) => m.name === "systems-auditor");
      assert.ok(sysAud && sysAud.lifecycle === "killed" && sysAud.status === "completed", "systems-auditor must be lifecycle=killed, status=completed");
      const opusArch = snap.members.find((m) => m.name === "opus-architect");
      assert.ok(opusArch && opusArch.status === "completed", "opus-architect must be completed");
      const astra = snap.members.find((m) => m.name === "astra-relay");
      assert.ok(astra && astra.status === "completed", "astra-relay must be completed");
      assert.ok(snap.gate.lastVerdict !== null, "gate.lastVerdict must be non-null");

      const t0 = performance.now();
      const warm = await send(6, "tools/call", { name: "poll_hive_snapshot", arguments: { conversationId: fx.convId, etag: snap.etag } });
      const warmMs = performance.now() - t0;
      assert.equal(warm.result.structuredContent.unchanged, true);
      assert.ok(warmMs <= 40, `warm poll took ${warmMs.toFixed(1)}ms (>40ms)`);
    } finally {
      proc.kill();
      fx.cleanup();
    }
  });
});
