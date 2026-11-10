import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { extname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const assetsRoot = resolve(root, "assets");
const generatorPath = resolve(root, "scripts/asset-build/generate-sample-assets.mjs");
const expectedFiles = new Set([
  "panoramas/songkou-sample.jpg",
  "illustrations/songkou-preview.svg",
  "audio/bgm/songkou-sample.mp3",
  "PROVENANCE.md",
]);

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 0, `${command} ${args.join(" ")}\n${result.stderr || result.stdout}`);
  return result.stdout;
}

function collectFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? collectFiles(path) : [relative(assetsRoot, path).replaceAll("\\", "/")];
  });
}

for (const path of expectedFiles) {
  assert.ok(existsSync(resolve(assetsRoot, path)), `missing asset: ${path}`);
}
assert.deepEqual(new Set(collectFiles(assetsRoot)), expectedFiles, "assets must contain only the approved sample set");

const panoramaPath = resolve(assetsRoot, "panoramas/songkou-sample.jpg");
const previewPath = resolve(assetsRoot, "illustrations/songkou-preview.svg");
const audioPath = resolve(assetsRoot, "audio/bgm/songkou-sample.mp3");
const panoramaBytes = statSync(panoramaPath).size;
assert.ok(panoramaBytes < 2 * 1024 * 1024, `panorama is ${panoramaBytes} bytes, expected < 2 MiB`);

const panoramaInfo = JSON.parse(run("ffprobe", [
  "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name,width,height",
  "-of", "json", panoramaPath,
]));
assert.deepEqual(panoramaInfo.streams[0], { codec_name: "mjpeg", width: 2048, height: 1024 });

const preview = readFileSync(previewPath, "utf8");
assert.match(preview, /^<svg[^>]*viewBox="0 0 1200 675"/);
assert.match(preview, /艺术复原/);
assert.match(preview, /场景示意/);

const audioInfo = JSON.parse(run("ffprobe", [
  "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_name,sample_rate,channels,duration",
  "-of", "json", audioPath,
]));
assert.equal(audioInfo.streams[0].codec_name, "mp3");
assert.equal(audioInfo.streams[0].sample_rate, "32000");
assert.equal(audioInfo.streams[0].channels, 2);
assert.ok(Math.abs(Number(audioInfo.streams[0].duration) - 24) < 0.2, "sample BGM must be a 24-second loop");
run("ffmpeg", ["-v", "error", "-i", audioPath, "-f", "null", "-"]);

const generatorSource = readFileSync(generatorPath, "utf8");
assert.doesNotMatch(generatorSource, /process\.env|dotenv|API[_ ]?KEY|SECRET|TOKEN|\bfetch\s*\(|node:https?|\baxios\b/i);

const { build } = await import("vite");
const result = await build({
  root,
  configFile: false,
  logLevel: "silent",
  plugins: [{
    name: "sample-asset-inline-check",
    resolveId(id) {
      return id === "virtual:sample-assets" ? id : undefined;
    },
    load(id) {
      if (id !== "virtual:sample-assets") return undefined;
      return `
        import panorama from "/assets/panoramas/songkou-sample.jpg?url";
        import preview from "/assets/illustrations/songkou-preview.svg?url";
        import bgm from "/assets/audio/bgm/songkou-sample.mp3?url";
        globalThis.sampleAssets = [panorama, preview, bgm];
      `;
    },
  }],
  build: {
    write: false,
    assetsInlineLimit: 100_000_000,
    modulePreload: false,
    rollupOptions: { input: "virtual:sample-assets" },
  },
});
const outputs = Array.isArray(result) ? result : [result];
const bundles = outputs.flatMap((output) => output.output);
assert.ok(bundles.every((item) => item.type === "chunk"), "Vite emitted a separate asset instead of inlining it");
const bundledCode = bundles.map((item) => item.code).join("\n");
assert.match(bundledCode, /data:image\/jpeg;base64,/);
assert.match(bundledCode, /data:image\/svg\+xml;base64,/);
assert.match(bundledCode, /data:audio\/mpeg;base64,/);

console.log(JSON.stringify({
  panorama: { width: 2048, height: 1024, bytes: panoramaBytes },
  preview: { viewBox: "0 0 1200 675", bytes: statSync(previewPath).size },
  bgm: { codec: "mp3", seconds: 24, decoded: true, bytes: statSync(audioPath).size },
  viteInline: true,
  secretsAccess: false,
}, null, 2));
