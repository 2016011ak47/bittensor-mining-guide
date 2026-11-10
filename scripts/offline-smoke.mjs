import { readFile, readdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import process from "node:process";

const HTML_BUDGET = 30 * 1024 * 1024;
const PANORAMA_BUDGET = 2 * 1024 * 1024;
const defaultHtmlPath = fileURLToPath(new URL("../古舟渡海_交互课件.html", import.meta.url));
const distHtmlPath = fileURLToPath(new URL("../dist/index.html", import.meta.url));
const panoramaDirectory = fileURLToPath(new URL("../assets/panoramas", import.meta.url));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function externalReferences(html) {
  const failures = [];
  const resourcePattern = /<(script|img|audio|video|source|track|iframe)\b[^>]*?\bsrc\s*=\s*("([^"]*)"|'([^']*)')[^>]*>/gi;
  for (const match of html.matchAll(resourcePattern)) {
    const value = match[3] ?? match[4] ?? "";
    if (!/^(?:data:|blob:)/i.test(value)) failures.push(`${match[1]} src=${value}`);
  }

  const linkPattern = /<link\b[^>]*?\bhref\s*=\s*("([^"]*)"|'([^']*)')[^>]*>/gi;
  for (const match of html.matchAll(linkPattern)) {
    const value = match[2] ?? match[3] ?? "";
    if (!/^(?:data:|#)/i.test(value)) failures.push(`link href=${value}`);
  }

  const cssSources = [
    ...[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((match) => match[1]),
    ...[...html.matchAll(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map((match) => match[1] ?? match[2] ?? ""),
  ];
  const cssUrlPattern = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"\s]+))\s*\)/gi;
  for (const css of cssSources) {
    for (const match of css.matchAll(cssUrlPattern)) {
      const value = match[1] ?? match[2] ?? match[3] ?? "";
      if (!/^(?:data:|blob:|#)/i.test(value)) failures.push(`CSS url(${value})`);
    }
  }
  return failures;
}

export async function verifyOfflineRelease(htmlPath = defaultHtmlPath) {
  const html = await readFile(htmlPath, "utf8");
  const htmlInfo = await stat(htmlPath);
  assert(htmlInfo.size < HTML_BUDGET, `HTML exceeds 30 MB: ${htmlInfo.size} bytes`);
  assert(!/<script\b[^>]*\bsrc\s*=/i.test(html), "External script remains in final HTML");
  assert(!/<link\b[^>]*\brel\s*=\s*["']?stylesheet/i.test(html), "External stylesheet remains in final HTML");

  const external = externalReferences(html);
  assert(external.length === 0, `External resource references: ${external.join(", ")}`);
  assert(/data:image\/jpeg;base64,/i.test(html), "Inline JPEG panorama is missing");
  assert(/data:image\/svg\+xml/i.test(html), "Inline SVG preview is missing");
  assert(/data:audio\/mpeg;base64,/i.test(html), "Inline sample audio is missing");
  assert(/window\.pannellum\s*=/.test(html), "Inline Pannellum runtime is missing");
  assert(!/\bTHREE\b|src\/three\/|three\.module|AudioContext|speechSynthesis/.test(html), "Legacy Three, synthesized audio, or speech runtime remains");

  const distHtml = await readFile(distHtmlPath);
  const rootHtml = await readFile(htmlPath);
  assert(distHtml.equals(rootHtml), "dist/index.html and the root deliverable differ");

  const panoramas = [];
  for (const entry of await readdir(panoramaDirectory, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const info = await stat(new URL(entry.name, `file://${panoramaDirectory.replaceAll("\\", "/")}/`));
    assert(info.size < PANORAMA_BUDGET, `Panorama exceeds 2 MB: ${entry.name} (${info.size} bytes)`);
    panoramas.push({ name: entry.name, bytes: info.size });
  }
  assert(panoramas.length > 0, "No panorama assets found");

  return {
    html: htmlPath,
    htmlBytes: htmlInfo.size,
    htmlBudgetBytes: HTML_BUDGET,
    panoramas,
    panoramaBudgetBytes: PANORAMA_BUDGET,
    externalResourceReferences: external.length,
    rootMatchesDist: true,
  };
}

const invokedPath = process.argv[1] ? fileURLToPath(new URL(`file://${process.argv[1].replaceAll("\\", "/")}`)) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  const result = await verifyOfflineRelease(process.argv[2] ? fileURLToPath(new URL(`file://${process.argv[2].replaceAll("\\", "/")}`)) : defaultHtmlPath);
  console.log(JSON.stringify(result, null, 2));
}
