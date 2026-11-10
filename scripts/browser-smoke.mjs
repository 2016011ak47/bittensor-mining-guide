import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";

const chromePath = process.env.CHROME_PATH ?? "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe";
const profile = await mkdtemp(join(tmpdir(), "guzhou-offline-smoke-"));
const endpoint = "http://127.0.0.1:9333";
const target = resolve(process.argv[2] ?? "古舟渡海_交互课件.html");
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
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
      if (response.ok) return;
    } catch {
      // Chrome is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Chrome did not expose the debugging endpoint");
}

try {
  await waitForChrome();
  const result = spawn(process.execPath, ["scripts/smoke.mjs", endpoint, target], {
    stdio: "inherit",
    windowsHide: true,
  });
  const code = await new Promise((resolveExit) => result.on("exit", resolveExit));
  if (code !== 0) process.exitCode = Number(code) || 1;
} finally {
  chrome.kill();
  await new Promise((resolveExit) => {
    const timer = setTimeout(resolveExit, 2_000);
    chrome.once("exit", () => {
      clearTimeout(timer);
      resolveExit();
    });
  });
  await rm(profile, { recursive: true, force: true });
}
