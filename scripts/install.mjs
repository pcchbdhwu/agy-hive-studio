#!/usr/bin/env node
/**
 * Zero-dependency local installer for agy-hive-studio.
 * Copies plugin files into ~/.gemini/config/plugins/agy-hive-studio (or --target <dir>).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = path.resolve(HERE, "..");

const args = process.argv.slice(2);
if (args.includes("-h") || args.includes("--help")) {
  console.log("Usage: npx github:pcchbdhwu/agy-hive-studio [--target <plugins-dir>]");
  process.exit(0);
}

const targetIdx = args.indexOf("--target");
const baseDir = targetIdx !== -1 && args[targetIdx + 1]
  ? path.resolve(args[targetIdx + 1])
  : path.join(os.homedir(), ".gemini", "config", "plugins");

const destDir = path.join(baseDir, "agy-hive-studio");
const COPY_ITEMS = [
  "plugin.json",
  "mcp_config.json",
  "LICENSE",
  "README.md",
  "assets",
  "server",
  "skills",
  "rules",
  "ui",
];

fs.mkdirSync(destDir, { recursive: true });
for (const item of COPY_ITEMS) {
  const src = path.join(SRC_ROOT, item);
  if (fs.existsSync(src)) {
    fs.cpSync(src, path.join(destDir, item), { recursive: true, force: true });
  }
}

console.log(`Installed agy-hive-studio v6.1.0 -> ${destDir}`);
console.log("Reload or restart Google Antigravity to open '群聊看板 (Swarm Studio)' in Aux Pane, Global Sidebar, or Inline Chat.");
