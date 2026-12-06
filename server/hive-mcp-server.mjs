/**
 * Zero-dependency MCP stdio JSON-RPC server for agy-hive-studio v6.1.0.
 * Read-only tools: open_swarm_hive, poll_hive_snapshot, list_swarms.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

import { listSwarms, readSnapshot } from "./swarm-reader.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_APP_HTML = path.resolve(HERE, "..", "ui", "dist", "app.html");
const DEFAULT_APP_DATA_DIR = process.env.HIVE_APP_DATA_DIR
  || path.join(os.homedir(), ".gemini", "antigravity");

const RESOURCE_URI = "ui://swarm-hive/app.html";
const RESOURCE_MIME = "text/html;profile=mcp-app";
const PROTOCOL_VERSION = "2025-03-26";

const TOOLS = [
  {
    name: "open_swarm_hive",
    description: "打开群聊看板 (Swarm Studio v6.1.0 · 无冗余莫奈棉浆画境 × 指挥官中文进度舱) 查看当前 /swarm 团队海天显影席位、全员中文分工、四阶段进度舱、中文进展流与交付产物。",
    inputSchema: {
      type: "object",
      properties: {
        conversationId: {
          type: "string",
          description: "可选：指定 36 位 swarm 会话 UUID；留空自动选择最新活跃协作会话。",
        },
      },
      additionalProperties: false,
    },
    _meta: {
      ui: {
        resourceUri: RESOURCE_URI,
      },
      "com.google.antigravity/ui": {
        entrypoints: [
          { type: "aux_pane", title: "群聊看板 (Swarm Studio)" },
          { type: "global", title: "群聊看板 (Swarm Studio)" },
        ],
      },
    },
  },
  {
    name: "poll_hive_snapshot",
    description: "应用内部轮询最新群聊看板 Snapshot v2（支持 etag 短路）。",
    inputSchema: {
      type: "object",
      properties: {
        conversationId: { type: "string" },
        etag: { type: "string" },
      },
      additionalProperties: false,
    },
    _meta: {
      ui: {
        visibility: ["app"],
      },
    },
  },
  {
    name: "list_swarms",
    description: "只读列出本机最近的 /swarm 会话列表，供群聊看板切换会话浮层使用。",
    inputSchema: {
      type: "object",
      properties: {
        limit: {
          type: "number",
          description: "最多返回条数（默认 12，最大 20）。",
        },
      },
      additionalProperties: false,
    },
    _meta: {
      ui: {
        visibility: ["app"],
      },
    },
  },
];

const RESOURCES = [
  {
    uri: RESOURCE_URI,
    name: "群聊看板 (Swarm Studio)",
    description: "无冗余莫奈棉浆画境 × 指挥官中文进度舱 (v6.1.0)",
    mimeType: RESOURCE_MIME,
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
];

function writeMessage(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

function writeResult(id, result) {
  writeMessage({ jsonrpc: "2.0", id, result });
}

function writeError(id, code, message) {
  writeMessage({ jsonrpc: "2.0", id, error: { code, message } });
}

function formatChineseSummary(snapshot) {
  if (!snapshot.swarmId) {
    return "群聊看板：当前未检测到活跃的 /swarm 会话。";
  }
  const pct = snapshot.progress ? snapshot.progress.pct : 0;
  return [
    `群聊看板｜${snapshot.displayTitle || snapshot.title}（完成率 ${pct}%）`,
    snapshot.summaryZh || `成员共 ${snapshot.members.length} 位`,
  ].join("\n");
}

function handleToolCall(id, params) {
  const name = params && params.name;
  const args = (params && params.arguments && typeof params.arguments === "object") ? params.arguments : {};

  if (name === "list_swarms") {
    try {
      const swarms = listSwarms(DEFAULT_APP_DATA_DIR, args.limit ?? 12);
      return writeResult(id, {
        content: [{ type: "text", text: `找到 ${swarms.length} 个历史/活跃蜂群` }],
        structuredContent: { swarms },
      });
    } catch (err) {
      return writeResult(id, {
        isError: true,
        content: [{ type: "text", text: `LIST_SWARMS_ERROR: ${err.message}` }],
      });
    }
  }

  if (name !== "open_swarm_hive" && name !== "poll_hive_snapshot") {
    return writeError(id, -32601, `Unknown tool: ${String(name)}`);
  }

  let snapshot;
  try {
    snapshot = readSnapshot(DEFAULT_APP_DATA_DIR, {
      conversationId: args.conversationId,
      etag: name === "poll_hive_snapshot" ? args.etag : undefined,
    });
  } catch (err) {
    const code = err && err.code === "INVALID_CONVERSATION_ID" ? "INVALID_CONVERSATION_ID" : "SNAPSHOT_READ_ERROR";
    return writeResult(id, {
      isError: true,
      content: [{ type: "text", text: `${code}: ${err.message}` }],
    });
  }

  if (name === "poll_hive_snapshot") {
    return writeResult(id, {
      content: [{ type: "text", text: snapshot.unchanged ? `unchanged:${snapshot.etag}` : `snapshot:${snapshot.etag}` }],
      structuredContent: snapshot,
    });
  }

  return writeResult(id, {
    content: [{ type: "text", text: formatChineseSummary(snapshot) }],
    structuredContent: snapshot,
  });
}

function handleResourceRead(id, params) {
  const uri = params && params.uri;
  if (uri !== RESOURCE_URI) {
    return writeError(id, -32602, `Unknown resource URI: ${String(uri)}`);
  }
  const htmlPath = process.env.HIVE_APP_HTML || DEFAULT_APP_HTML;
  let html;
  try {
    html = fs.readFileSync(htmlPath, "utf8");
  } catch (err) {
    return writeError(id, -32603, `Cannot read app HTML at ${htmlPath}: ${err.message}`);
  }
  return writeResult(id, {
    contents: [
      {
        uri: RESOURCE_URI,
        mimeType: RESOURCE_MIME,
        text: html,
        _meta: {
          ui: {
            prefersBorder: false,
          },
        },
      },
    ],
  });
}

function handleRequest(msg) {
  if (!msg || typeof msg !== "object") return;
  const { id, method, params } = msg;
  if (typeof method !== "string") return;

  if (id === undefined) {
    return;
  }

  switch (method) {
    case "initialize":
      return writeResult(id, {
        protocolVersion: (params && typeof params.protocolVersion === "string") ? params.protocolVersion : PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
          resources: { subscribe: false, listChanged: false },
        },
        serverInfo: {
          name: "agy-hive-studio-hive",
          version: "6.1.0",
        },
      });
    case "ping":
      return writeResult(id, {});
    case "tools/list":
      return writeResult(id, { tools: TOOLS });
    case "tools/call":
      return handleToolCall(id, params);
    case "resources/list":
      return writeResult(id, { resources: RESOURCES });
    case "resources/read":
      return handleResourceRead(id, params);
    default:
      return writeError(id, -32601, `Method not found: ${method}`);
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch (err) {
    writeError(null, -32700, `Parse error: ${err.message}`);
    return;
  }
  handleRequest(msg);
});
