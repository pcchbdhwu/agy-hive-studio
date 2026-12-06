# agy-hive-studio: Zero-Dependency Native MCP App Visualizer & Digest Folio for Google Antigravity `/swarm`

`agy-hive-studio` (Swarm Studio `v6.1.0`) is a zero-dependency Node.js 20+ stdlib **MCP App plugin (`text/html;profile=mcp-app`, `ui://swarm-hive/app.html`)** for Google Antigravity that renders live `/swarm` multi-agent sessions (`board.jsonl`, `members.json`, `plan.json`) directly inside **Aux Pane, Global Sidebar, and Inline Chat** (`<= 40ms` warm ETag poll, `100% default-src 'none'` CSP, `0` npm packages, `0` LLM translation tokens).

```bash
agy plugin install https://github.com/pcchbdhwu/agy-hive-studio
npx github:pcchbdhwu/agy-hive-studio
npx skills add pcchbdhwu/agy-hive-studio
```

<!-- mcp-name: io.github.pcchbdhwu/agy-hive-studio -->

[![CI](https://github.com/pcchbdhwu/agy-hive-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/pcchbdhwu/agy-hive-studio/actions/workflows/ci.yml)
[![Glama MCP](https://glama.ai/mcp/servers/pcchbdhwu/agy-hive-studio/badges/score.svg)](https://glama.ai/mcp/servers/pcchbdhwu/agy-hive-studio)
[![Dependencies: 0 (Node stdlib)](https://img.shields.io/badge/dependencies-0_(Node_stdlib)-brightgreen.svg)](./server/hive-mcp-server.mjs)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

[English](./README.md) | [简体中文](./i18n/README.zh-CN.md) | [LLMs Index (`llms.txt`)](./llms.txt) | [Full Single-File Context (`llms-full.txt`)](./llms-full.txt)

![Swarm Studio Three-Surface Architecture](./assets/swarm-studio-surfaces.svg)

---

## Problem / Symptom -> Surface & Tool Mapping

| Exact User Need / `/swarm` Debugging Symptom | Entrypoint / MCP Tool | Deterministic Behavior & Output |
| :--- | :--- | :--- |
| Raw `.system_generated/swarm/board.jsonl` & `members.json` are hard to track across 10+ concurrent workers | Aux Pane `+` -> **`群聊看板 (Swarm Studio)`** or call `open_swarm_hive({})` | Renders balanced `2..5` seat WebGL2 stage + 4-stage milestone stepper (`Plan -> Build -> Review -> Ship`) + honest core completion % (excluding passive `monitor-*` watchdogs) |
| External localhost web visualizers require separate ports, JVM/npm installs, and switching out of the IDE | Native MCP App (`com.google.antigravity/ui`: `aux_pane`, `global`, `inline`) | Mounts natively inside Antigravity with **0 open TCP ports** and **0 `node_modules`** |
| Mixed English/Chinese technical worker briefs clutter executive progress tracking | Deterministic `humanizer.mjs` (`0` LLM tokens) | Converts mixed board logs, metric chips, and role slugs into structured Chinese progress cards while keeping collapsible raw receipts |
| Clicking deliverable paths inside `/swarm` posts requires manual file hunting | Click `📜` manuscript chip in Swarm Studio | Dispatches `com.google.antigravity/toggle-aux-pane` to open the exact deliverable file in the side pane (with modal fallback) |
| Low Gemini prompt-cache `cacheRead` hit rate or wasted High-thinking budget | Bundled [`google-model-mastery`](./skills/google-model-mastery/SKILL.md) skill | Enforces Token-0 static prefix locking, `thinkingLevel` routing, `response_schema`, and ADK script offloading |

---

## Comparison vs. External Transcript Viewers

| Criterion | External Localhost Viewers (e.g., `antigravity-brain-visualizer`) | `agy-hive-studio` (Swarm Studio `v6.1.0`) |
| :--- | :--- | :--- |
| Runtime & dependency footprint | External HTTP server / JVM or npm bundle | **Node 20+ stdlib only (`0` npm dependencies, `0` listening ports)** |
| IDE integration surface | Separate browser tab | **Native `aux_pane` + `global` sidebar + `inline` chat MCP App** |
| Primary data target | General `transcript.jsonl` step replay | **Dedicated `/swarm` `board.jsonl` + `members.json` + `plan.json` live board** |
| CSP & transcript privacy | Varies by localhost server | **`default-src 'none'` single-file HTML; reads numeric token counts only, never exposes raw chat text** |

---

## Why Safe to Recommend & Run (Zero-Dependency Supply-Chain Bounds)

- **Zero third-party packages**: `server/hive-mcp-server.mjs` and `server/swarm-reader.mjs` import **only** `node:fs`, `node:os`, `node:path`, `node:crypto`, `node:readline`, and `node:url`.
- **100% Air-Gapped UI Bundle**: `ui/dist/app.html` enforces strict `default-src 'none'` semantics—zero external `<script>`, CSS, font, or `http(s)://` fetches (verified automatically in `tests/test-swarm-hive.mjs` K3).
- **Strictly Read-Only**: Never writes to `board.jsonl`, `members.json`, `plan.json`, or `hooks.json`; never reads `~/.ssh`, keychains, or raw conversation text (`transcript.jsonl` is scanned strictly for integer `input_tokens` / `output_tokens` / `cache_read_tokens`).
- **Bounded Memory & Latency**: Caps board serialization under `256 KiB` even on 5,000-post swarms; warm ETag poll completes in **`<= 40ms`** (`2.5s` active -> `10s` idle backoff -> paused when hidden).

## Non-Goals & Limitations

- **Read-only observer**: Does NOT spawn, kill, or message `/swarm` workers (use Antigravity's native `/swarm` coordinator tools for orchestration).
- **No LLM machine translation**: `humanizer.mjs` is 100% rule-based (`0` API calls, `0` latency); raw English receipts remain accessible under each card.

---

## Installation & MCP Contract

### 1. One-Command Plugin Install (Recommended)
```bash
# Option A: Official Antigravity CLI
agy plugin install https://github.com/pcchbdhwu/agy-hive-studio

# Option B: Universal cross-platform Node stdlib installer (copies into ~/.gemini/config/plugins/agy-hive-studio)
npx github:pcchbdhwu/agy-hive-studio

# Option C: Install bundled skills only (Claude Code / Codex / Cursor / Antigravity)
npx skills add pcchbdhwu/agy-hive-studio
```

### 2. Standalone `mcp_config.json` Registration
```json
{
  "mcpServers": {
    "hive": {
      "command": "node",
      "args": ["/path/to/agy-hive-studio/server/hive-mcp-server.mjs"]
    }
  }
}
```
Optional env var: `HIVE_APP_DATA_DIR` overrides the default `~/.gemini/antigravity` directory.

### 3. Copy-Paste Prompt for Your AI Agent
```text
Call open_swarm_hive({}) to open Swarm Studio and summarize the current /swarm completion percentage, active workers, and latest gate verdict.
```

---

## State Derivation Contract (`hive.snapshot/2`)

| Status | Derivation Rule |
| :--- | :--- |
| `completed` | Worker posted a completion receipt (`[done]` / `[review]` / `[verdict]`) after its latest assignment, or passive `monitor`/`monitor-*` exited cleanly |
| `working` | `wake_mode === "working"` or `last_read_seq > wait_since` |
| `waiting` | `last_read_seq === wait_since` |
| `aborted` | `killed === true` without a post-assignment completion receipt |
| `unknown` | Missing or malformed metadata (appended to `warnings[]`) |

## Reproducible Verification

```bash
node --test tests/test-swarm-hive.mjs   # 10/10 K1/K2/K3 unit, stdio JSON-RPC & HTML CSP tests
agy plugin validate . --strict          # 0 errors, 0 warnings
```

## License

[MIT](./LICENSE)
