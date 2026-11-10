import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";

const chromePath = process.env.CHROME_PATH ?? "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe";
const profile = await mkdtemp(join(tmpdir(), "guzhou-offline-smoke-"));
const target = resolve(process.argv[2] ?? "古舟渡海_交互课件.html");
const pause = (ms) => new Promise((resolvePause) => setTimeout(resolvePause, ms));

const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    "--no-sandbox",
    "--no-first-run",
    "--remote-debugging-address=127.0.0.1",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: "ignore", windowsHide: true },
);
let chromeError = null;
let chromeExit = null;
chrome.once("error", (error) => { chromeError = error; });
chrome.once("exit", (code, signal) => { chromeExit = { code, signal }; });

async function waitForChrome() {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (chromeError) throw new Error(`Failed to launch Chrome: ${chromeError.message}`, { cause: chromeError });
    if (chromeExit) throw new Error(`Chrome exited before startup: ${JSON.stringify(chromeExit)}`);
    try {
      const portFile = await readFile(join(profile, "DevToolsActivePort"), "utf8");
      const [port] = portFile.trim().split(/\r?\n/);
      if (!/^\d+$/.test(port)) throw new Error("Invalid DevToolsActivePort");
      const endpoint = `http://127.0.0.1:${port}`;
      const response = await fetch(`${endpoint}/json/version`, { signal: AbortSignal.timeout(1_000) });
      if (response.ok) return endpoint;
    } catch (error) {
      if (chromeError || chromeExit) continue;
      if (error instanceof SyntaxError) throw error;
    }
    await pause(200);
  }
  throw new Error("Chrome did not expose its private debugging endpoint within 20 seconds");
}

async function runSmoke(endpoint) {
  const child = spawn(process.execPath, ["scripts/smoke.mjs", endpoint, target], {
    stdio: "inherit",
    windowsHide: true,
  });
  await new Promise((resolveExit, reject) => {
    child.once("error", (error) => reject(new Error(`Failed to start offline smoke: ${error.message}`, { cause: error })));
    child.once("exit", (code, signal) => {
      if (code === 0) resolveExit();
      else reject(new Error(`Offline smoke failed (code=${code ?? "null"}, signal=${signal ?? "null"})`));
    });
  });
}

async function waitForChromeExit(timeout) {
  if (chromeExit) return;
  await new Promise((resolveExit, reject) => {
    const timer = setTimeout(() => {
      chrome.off("exit", onExit);
      reject(new Error(`Chrome process ${chrome.pid} did not exit within ${timeout} ms`));
    }, timeout);
    const onExit = () => {
      clearTimeout(timer);
      resolveExit();
    };
    chrome.once("exit", onExit);
  });
}

async function terminateChrome() {
  if (chromeError && !chrome.pid) return;
  if (chromeExit) return;

  if (process.platform === "win32") {
    const killer = spawn("taskkill", ["/PID", String(chrome.pid), "/T", "/F"], {
      stdio: "pipe",
      windowsHide: true,
    });
    let output = "";
    killer.stdout.on("data", (chunk) => { output += chunk; });
    killer.stderr.on("data", (chunk) => { output += chunk; });
    const killError = await new Promise((resolveKill) => {
      const timer = setTimeout(() => {
        killer.kill();
        resolveKill(new Error("taskkill did not finish within 10 seconds"));
      }, 10_000);
      killer.once("error", (error) => {
        clearTimeout(timer);
        resolveKill(error);
      });
      killer.once("exit", (code, signal) => {
        clearTimeout(timer);
        resolveKill(code === 0 ? null : new Error(`taskkill failed (code=${code ?? "null"}, signal=${signal ?? "null"}): ${output.trim()}`));
      });
    });
    try {
      await waitForChromeExit(10_000);
    } catch (exitError) {
      if (killError) throw new AggregateError([killError, exitError], "Failed to terminate Chrome process tree");
      throw exitError;
    }
    return;
  }

  chrome.kill("SIGTERM");
  try {
    await waitForChromeExit(5_000);
  } catch {
    chrome.kill("SIGKILL");
    await waitForChromeExit(5_000);
  }
}

async function terminateProfileProcesses() {
  if (process.platform !== "win32") return;
  const script = `
    $profilePath = $env:GUZHOU_SMOKE_PROFILE
    $matching = @(Get-CimInstance Win32_Process | Where-Object {
      $_.CommandLine -and $_.CommandLine.IndexOf($profilePath, [System.StringComparison]::OrdinalIgnoreCase) -ge 0
    })
    foreach ($item in $matching) { Stop-Process -Id $item.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Milliseconds 200
    $remaining = @(Get-CimInstance Win32_Process | Where-Object {
      $_.CommandLine -and $_.CommandLine.IndexOf($profilePath, [System.StringComparison]::OrdinalIgnoreCase) -ge 0
    })
    if ($remaining.Count -gt 0) {
      Write-Error ("Chrome profile processes still running: " + ($remaining.ProcessId -join ","))
      exit 1
    }
  `;
  const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
    env: { ...process.env, GUZHOU_SMOKE_PROFILE: profile },
    stdio: "pipe",
    windowsHide: true,
  });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  const failure = await new Promise((resolveExit) => {
    const timer = setTimeout(() => {
      child.kill();
      resolveExit(new Error("Chrome profile process cleanup did not finish within 10 seconds"));
    }, 10_000);
    child.once("error", (error) => {
      clearTimeout(timer);
      resolveExit(error);
    });
    child.once("exit", (code, signal) => {
      clearTimeout(timer);
      resolveExit(code === 0 ? null : new Error(`Chrome profile process cleanup failed (code=${code ?? "null"}, signal=${signal ?? "null"}): ${output.trim()}`));
    });
  });
  if (failure) throw failure;
}

async function removeProfileWithRetry() {
  const attempts = 10;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await rm(profile, { recursive: true, force: true });
      return;
    } catch (error) {
      if (attempt === attempts) {
        throw new Error(`Failed to remove temporary Chrome profile ${profile} after ${attempts} attempts: ${error.message}`, { cause: error });
      }
      await pause(Math.min(100 * 2 ** (attempt - 1), 1_000));
    }
  }
}

try {
  const endpoint = await waitForChrome();
  await runSmoke(endpoint);
} catch (error) {
  console.error(error.stack ?? error);
  process.exitCode = 1;
} finally {
  try {
    await terminateChrome();
    await terminateProfileProcesses();
    await removeProfileWithRetry();
  } catch (error) {
    console.error(`Offline smoke cleanup failed: ${error.stack ?? error}`);
    process.exitCode = 1;
  }
}
