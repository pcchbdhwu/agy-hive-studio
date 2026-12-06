# `agy-hive-studio` — 群聊看板 (Swarm Studio v6.1.0) 中文说明

[English Root Specification (`README.md`)](../README.md) | [机器全量上下文 (`llms-full.txt`)](../llms-full.txt)

面向 **Google Antigravity `/swarm` 多智能体团队** 的零依赖原生内嵌 MCP App 可视化看板（支持**右侧辅助栏 `aux_pane`、左侧全局栏 `global`、对话内嵌 `inline`** 三端打开），融合 **WebGL2 莫奈棉浆海天画境** 与 **零 Token 中文指挥官进度舱**，附带 `google-model-mastery` 官方模型提效技能包。

## 一行命令安装

```bash
# 方式 1：Antigravity 官方插件命令
agy plugin install https://github.com/pcchbdhwu/agy-hive-studio

# 方式 2：跨平台 npx 一键安装至 ~/.gemini/config/plugins/agy-hive-studio
npx github:pcchbdhwu/agy-hive-studio

# 方式 3：安装内置技能包（skills.sh 生态）
npx skills add pcchbdhwu/agy-hive-studio
```

## 核心特性与安全边界

- **零第三方依赖**：纯 Node.js 20+ 标准库实现（`0` 个 `node_modules`、无需 `npm install`、零本地监听端口）。
- **100% 离线自包含画境（`ui/dist/app.html`）**：严格遵守 `default-src 'none'` 安全隔离，内嵌 `SilkLaminarStage` WebGL2 着色器与 WOFF2 字体，零运行时联网请求。
- **零 Token 中文语义转译（`humanizer.mjs`）**：自动识别 `【分工】/【进展】/【审查】/【收官】` 标签及英文回执，提炼四阶段里程碑（`分工规划 → 并行施工 → 交叉审查 → 验收交付`）与诚实核心进度条（自动剔除被动巡检 `monitor-*` 哨兵干扰）。
- **严格只读与隐私保护**：对 `<appDataDir>/brain/<conversationId>/.system_generated/swarm/` 严格只读；仅汇总整数 Token 计数，绝不读取或回传对话正文。

## 自测验证

```bash
node --test tests/test-swarm-hive.mjs
```
