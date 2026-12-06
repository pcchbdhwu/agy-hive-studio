---
name: google-model-mastery
description: Evidence-backed guide to Google Antigravity .md documentation mirrors (llms.txt), Gemini Token-0 static prefix caching, thinkingLevel / thinkingBudget effort routing, response_schema structured JSON outputs, and ADK deterministic-script vs LLM boundaries. Use whenever optimizing Gemini API or Antigravity prompts, debugging low cacheRead hit rates, configuring thinkingLevel tiers, enforcing strict JSON schemas, or offloading deterministic checks from LLMs to scripts.
license: MIT
---

# `google-model-mastery` — Google 官方模型与 Antigravity 提效守则

> Every API claim below cites an official Google URL (or is marked `UNVERIFIED`). Operational rules not enforced by an API schema are explicitly labelled **Heuristic**.

## 1. Antigravity 官方文档 `.md` 镜像直查

- **Official Index**: `https://antigravity.google/llms.txt` lists plain-Markdown `.md` mirrors of official Antigravity docs (CLI, plugins, MCP, sidecars, hooks, skills).
- **Heuristic**: Fetch the exact `.md` URL from `llms.txt` before guessing Antigravity config schemas or scraping heavy HTML pages; verify against local runtime files when a doc lags behind a release.

## 2. Token-0 静态前缀缓存锁 & 并行前 Warm-Up

- **Official API Basis**:
  - Gemini API Context Caching (implicit & explicit prefix caching): `https://ai.google.dev/gemini-api/docs/caching`
  - Reference patterns: `https://github.com/google-gemini/cookbook` and `https://github.com/GoogleCloudPlatform/generative-ai`
- **Heuristic — Token-0 Static Prefix Lock**:
  - Place immutable system instructions, tool declarations, frozen `CONTRACT.md`, and static reference excerpts at the **very beginning (Token 0)** of the prompt.
  - Keep dynamic timestamps, turn counters, `#seq` tails, and per-task diffs strictly at the **end**; mutating even 1 byte near Token 0 invalidates the downstream prefix cache.
- **Heuristic — Single-Call Warm-Up Before Fan-Out**:
  - Applies **only** to direct Gemini-API fan-out over a shared static prefix or `swarm add fork:"<member>"` workers (fresh `swarm add` workers start from distinct briefs and share no cacheable prefix). Run **1 lead call first** (or create an explicit cached content handle per `ai.google.dev/gemini-api/docs/caching`) before spawning peers. Verify with TokenLedger `cacheRead` on each worker's first turn.

## 3. `thinkingLevel` / 思考预算分层路由

- **Official API Basis**: Gemini Thinking configuration (`thinkingLevel` / `thinkingBudget`): `https://ai.google.dev/gemini-api/docs/thinking`
- **Heuristic — Tiered Effort Routing**:
  - **Low / Minimal**: deterministic formatting, schema extraction, log classification, relay wrapping (`Hydrogen-low`).
  - **Medium**: isolated single-module implementation against a frozen contract (`Neon-medium`).
  - **High / Max**: divergent architecture exploration, cross-module contract design, adversarial verification (`Neon-high`, `Carbon-high`, `Opus 5.5`, `Astra Max`).
  - Never pay High/Max thinking tokens on mechanical grep, file counting, or JSON formatting.

## 4. `response_schema` 结构化输出纪律

- **Official API Basis**: Gemini Structured Outputs (`response_mime_type="application/json"` + `response_schema`): `https://ai.google.dev/gemini-api/docs/structured-output` and `https://github.com/GoogleCloudPlatform/generative-ai`
- **Rule**: Whenever downstream code parses model output (verdicts, manifests, extraction batches), enforce a strict JSON schema or single-line machine grammar with explicit enum values and nullable fields (`null` / `UNKNOWN`, never fabricated `0` or `""`).
- **Heuristic**: Keep schemas flat and shallow; deep recursive or wide union schemas increase latency and validation drift.

## 5. 确定性脚本 vs LLM 推理边界 (`ADK` 分层)

- **Official Repo Basis**: Google Agent Development Kit (`google/adk-python`) separates deterministic workflow orchestration (`SequentialAgent` / `ParallelAgent` / Python tools) from `LlmAgent` reasoning: `https://github.com/google/adk-python`
- **Heuristic — Offload Determinism to Scripts**:
  - **Script / CLI (`0` LLM tokens)**: file hashing, diff hunk parsing, AST rule checks, JSONL aggregation, schema validation, repeatable test runs, archive mirroring.
  - **LLM Reasoning**: ambiguity resolution, architectural trade-offs, novel bug root-causing, cross-family adversarial review.
  - If a step can be expressed as a repeatable assertion with exit code `0/1/2/3`, run a stdlib script and pass only the compact receipt path back to the agent.
