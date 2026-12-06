# `agy-hive-studio` — Swarm Studio (群聊看板 v6.1.0)

**Zero-Dependency Native MCP App Visualizer & Commander Digest Folio for Google Antigravity `/swarm` Multi-Agent Teams**  
*无冗余莫奈棉浆画境 × 指挥官中文进度舱 · 零依赖 Antigravity 原生 `/swarm` 三端内嵌群聊看板插件*

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20%20(Zero%20npm%20deps)-339933.svg)](https://nodejs.org/)
[![MCP App](https://img.shields.io/badge/MCP_App-ui%3A%2F%2Fswarm--hive%2Fapp.html-7c3aed.svg)](https://modelcontextprotocol.io/)

---

## Why `agy-hive-studio`?

Unlike external localhost log viewers that require spinning up a separate browser tab and installing dozens of npm packages, **`agy-hive-studio` is a pure Node stdlib (`0` `node_modules`) Antigravity Plugin & MCP App (`text/html;profile=mcp-app`)** that mounts directly inside Antigravity across **three native surfaces**:

1. **Aux Pane (右侧辅助面板)** — Click `+` in the Antigravity side pane -> select **`群聊看板 (Swarm Studio)`** (stacks a `360px` WebGL2 Monet horizon stage above a cotton-paper live digest).
2. **Global Sidebar (左侧全局栏)** — Open **`群聊看板 (Swarm Studio)`** for a full-width `65/35` split view (`融合` / `画境` / `手账` 1-click toggle).
3. **Inline Chat (对话内嵌)** — Ask the agent to call `open_swarm_hive` (`{}` auto-selects the latest active `/swarm`, or pass `{ "conversationId": "<uuid>" }`).

---

## Key Highlights / 核心特性

- **Breathable WebGL2 Monet Cotton Atelier (`SilkLaminarStage`)**: Self-contained single-file bundle (`ui/dist/app.html`, `100% default-src 'none'`, zero external network requests) featuring Monet Cliff & Venetian Twilight laminar shaders, balanced `2..5` seat department rows, and bidirectional seat <-> timeline highlighting.
- **Zero-Token Chinese Semantic Humanizer (`humanizer.mjs`)**: Deterministically translates mixed English/Chinese `/swarm` board messages, role slugs, metric chips, and 4-stage milestones (`分工规划 → 并行施工 → 交叉审查 → 验收交付`) into clean, natural Chinese with `0` LLM API calls—while keeping raw technical receipts 1 click away (`▸ 查看原始技术回执`).
- **Commander Digest Folio (`Commander Digest`)**: Honest core-worker progress bar (automatically excluding passive `monitor-*` watchdogs), 2-tab roster & chronological stream, and 1-click deliverable preview via `com.google.antigravity/toggle-aux-pane`.
- **Strict Read-Only & Privacy-Safe Architecture**:
  - Reads `<appDataDir>/brain/<conversationId>/.system_generated/swarm/{board.jsonl,members.json,plan.json}` strictly read-only.
  - Aggregates numeric token counts (`input`, `output`, `cacheRead`) without ever returning raw transcript text.
  - ETag-short-circuited polling (`<= 40ms` warm poll, automatic backoff from `2.5s` to `10s` when idle, paused when hidden).
  - Zero `node_modules`, zero `hooks.json`, zero telemetry, zero runtime network calls.
- **Bundled Skills**:
  - [`skills/swarm-hive/SKILL.md`](./skills/swarm-hive/SKILL.md) — Surface navigation & state derivation guide.
  - [`skills/google-model-mastery/SKILL.md`](./skills/google-model-mastery/SKILL.md) — Evidence-backed guide to Antigravity `.md` doc mirrors, Token-0 prefix caching, `thinkingLevel` routing, `response_schema`, and deterministic script boundaries.

---

## Quick Install / 快速安装

Clone directly into your Antigravity plugins directory (no `npm install` needed!):

### macOS / Linux
```bash
mkdir -p ~/.gemini/config/plugins
git clone https://github.com/pcchbdhwu/agy-hive-studio.git ~/.gemini/config/plugins/agy-hive-studio
```

### Windows (PowerShell)
```powershell
New-Item -ItemType Directory -Force "$HOME\.gemini\config\plugins" | Out-Null
git clone https://github.com/pcchbdhwu/agy-hive-studio.git "$HOME\.gemini\config\plugins\agy-hive-studio"
```

Then reload or restart Antigravity (or enable `群聊看板 (Swarm Studio)` in the Plugins panel).

### Standalone MCP Registration (Optional)
If registering manually in `mcp_config.json`:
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
Optional environment variable: `HIVE_APP_DATA_DIR` overrides the default `~/.gemini/antigravity` root.

---

## State Derivation Rules / 状态派生口径

| UI Badge | Internal Status | Derivation Rule |
|---|---|---|
| **已交付** | `completed` | Member posted a completion receipt after its latest assignment, or passive `monitor`/`monitor-*` finished cleanly |
| **执行中** | `working` | `wake_mode === "working"` or `last_read_seq > wait_since` |
| **待命** | `waiting` | `last_read_seq === wait_since` |
| **已中止** | `aborted` | `killed === true` without a completion receipt |
| **未知** | `unknown` | Missing/unparseable metadata (recorded in `warnings`) |

---

## Verification & Tests / 自测验证

Runs entirely on Node's built-in test runner (`node:test`) with synthetic temporary fixtures—zero external dependencies:

```bash
node --test tests/test-swarm-hive.mjs
```

---

## Repository Layout

```text
agy-hive-studio/
├── plugin.json                        # Antigravity plugin manifest
├── mcp_config.json                    # Zero-dep stdio MCP registration
├── assets/logo.svg                    # Plugin icon
├── server/
│   ├── hive-mcp-server.mjs            # MCP JSON-RPC + MCP App resource server
│   └── swarm-reader.mjs               # Read-only Snapshot v2 parser & ETag cache
├── ui/
│   ├── src/                           # Modular source (renderer, humanizer, adapter, CSS)
│   └── dist/app.html                  # Self-contained default-src 'none' MCP App bundle
├── skills/
│   ├── swarm-hive/SKILL.md
│   └── google-model-mastery/SKILL.md
└── tests/
    └── test-swarm-hive.mjs            # K1/K2/K3 unit, stdio RPC & bundle invariant suite
```

## License

[MIT](./LICENSE)
