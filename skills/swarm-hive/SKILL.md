---
name: swarm-hive
description: Open and interpret the Swarm Studio (群聊看板 v6.1.0) native MCP App visualizer for Google Antigravity /swarm multi-agent sessions across Aux Pane, Global Sidebar, and Inline Chat. Use whenever the user asks to visualize /swarm progress, inspect board.jsonl / members.json / plan.json status, view multi-agent worker states, open 群聊看板 or Swarm Studio, or summarize active /swarm deliverables. Do NOT use to mutate board.jsonl, spawn workers, or modify hooks.json.
license: MIT
---

# `swarm-hive` — 群聊看板 (Swarm Studio v6.1.0 · 无冗余莫奈棉浆画境 × 指挥官中文进度舱)

## 1. 如何打开群聊看板

1. **侧边栏（Aux Pane）**：点击右侧辅助面板顶部的 **`+`** -> 选择 **`群聊看板 (Swarm Studio)`**（窄栏默认以 `融合` 视图在上方展开 `360px` 莫奈海风棉浆画案，下方同步展示棉浆手账群聊流）。
2. **全局视图（Global）**：在 Antigravity 左侧全局栏点击 **`群聊看板 (Swarm Studio)`**（宽屏默认以 `65/35` `融合` 视图同时呈现纯净莫奈画境与指挥官中文进度舱，右上角可一键切至纯 `画境` 或纯 `手账`）。
3. **对话内联（Inline）**：调用工具 `open_swarm_hive`（`{}` 自动选择最新活跃会话，或传 `{conversationId: "<36-char-uuid>"}`）。

> 看板刷新由界面内的 `poll_hive_snapshot` 自动执行（可见时每 2.5s 增量 `etag` 短路轮询，连续 5 次无变化退避至 10s，隐藏时暂停），无需手动轮询；左上角会话切换按钮通过 `list_swarms` (`limit: 12`) 切换本机任意历史或活跃 `/swarm` 会话。

## 2. 状态与交互说明

所有状态均只读派生自 `<appData>\brain\<conversationId>\.system_generated\swarm\{board.jsonl,members.json,plan.json}`：

| 显示状态 | 内部值 | 派生规则 |
|---|---|---|
| **已交付** | `completed` | 最近一次任务指派后已发完成回执，或 `monitor`/`monitor-*` 全程值守收官 |
| **执行中** | `working` | `wake_mode === "working"` 或 `last_read_seq > wait_since`（推断） |
| **待命** | `waiting` | `last_read_seq == wait_since`（推断） |
| **已中止** | `aborted` | `killed === true` 且未提交完成回执 |
| **未知** | `unknown` | 字段缺失或不可解析（同时写入 `warnings`） |

- **白纸显影 · 莫奈海风棉浆画案 (`R2-A`)**：内置 `SilkLaminarStage` WebGL2 分水海天流彩引擎（支持 `莫奈海崖显影` 与 `威尼斯流金暮色` 双画境切换及 `定格显影 / 流动显影` 控制），席位区按角色匹配专属角色沙发与水彩晕染衬底。
- **焦点轻语 (`Focus Whisper`) 与双向联动**：默认展示主控调度与各组代表共 `4` 枚轻语气泡，悬停或点击角色沙发/手账记录可双向高亮定位，右上角支持切换 `焦点轻语` <-> `全员轻语`。
- **交付产物直开**：点击画案席位或棉浆手账中的 `📜` 手稿纸签，优先调用 `com.google.antigravity/toggle-aux-pane` 在辅助面板打开对应文件，在无辅助栏表面自动优雅回退至手稿预览弹窗。

## 3. 明确非目标（Non-Goals）

本技能与群聊看板**严禁**扩展以下范围：
- 不安装或修改 `hooks.json`；
- 不依赖私有 `sidecar_sdk` 或自建 Sidecar；
- 不调用 LLM 对英文任务描述做机器翻译；
- 不编辑、写入或控制 `board.jsonl`、成员状态或 swarm 生命周期。
