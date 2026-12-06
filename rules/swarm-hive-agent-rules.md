---
trigger: model_decision
description: Read-only usage and safety boundaries when opening or inspecting the Swarm Studio (agy-hive-studio) MCP App visualizer for Antigravity /swarm sessions.
---

# Swarm Studio Agent Operating Rules

## Surface & Tool Contract
- Call `open_swarm_hive` (`{}` for latest active `/swarm` session, or `{"conversationId": "<36-char-uuid>"}`) when the user asks to view `/swarm` progress, team board activity, or Swarm Studio (`群聊看板`).
- Internal tools `poll_hive_snapshot` and `list_swarms` have `visibility: ["app"]` and are polled automatically by the embedded UI via ETag delta checks (`<= 40ms` warm); do not poll them manually in a loop.

## Verification & Strict Boundaries
- Run verification suite: `node --test tests/test-swarm-hive.mjs` (`0` npm dependencies).
- Keep `<appDataDir>/brain/<conversationId>/.system_generated/swarm/{board.jsonl,members.json,plan.json}` strictly read-only; never mutate swarm state files or return raw conversation transcript text.
