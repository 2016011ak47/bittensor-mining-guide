import { spawn } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";

const chromePath = "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe";
const profile = await mkdtemp(join(tmpdir(), "guzhou-smoke-"));
const endpoint = "http://127.0.0.1:9333";

const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--no-first-run",
    "--remote-debugging-port=9333",
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: "ignore", windowsHide: true },
);

async function waitForChrome() {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${endpoint}/json/version`);
      if (response.ok) {
        return;
      }
    } catch {
      // Chrome is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Chrome did not expose the debugging endpoint");
}

try {
  await waitForChrome();
  const result = spawn(
    process.execPath,
    [
      "scripts/smoke.mjs",
      endpoint,
      ...process.argv.slice(2),
    ],
    { stdio: "inherit", windowsHide: true },
  );
  const code = await new Promise((resolve) => result.on("exit", resolve));
  if (code !== 0) {
    process.exitCode = Number(code) || 1;
  }
} finally {
  chrome.kill();
}
