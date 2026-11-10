import { readFile, readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import process from "node:process";

const HTML_BUDGET = 30 * 1024 * 1024;
const PANORAMA_BUDGET = 2 * 1024 * 1024;
const defaultHtmlPath = fileURLToPath(new URL("../古舟渡海_交互课件.html", import.meta.url));
const distHtmlPath = fileURLToPath(new URL("../dist/index.html", import.meta.url));
const panoramaDirectory = fileURLToPath(new URL("../assets/panoramas", import.meta.url));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function stripComments(source) {
  let output = "";
  let quote = null;
  for (let index = 0; index < source.length;) {
    if (quote) {
      const character = source[index];
      output += character;
      index += 1;
      if (character === "\\" && index < source.length) {
        output += source[index];
        index += 1;
      } else if (character === quote) {
        quote = null;
      }
      continue;
    }
    if (source.startsWith("<!--", index)) {
      const end = source.indexOf("-->", index + 4);
      index = end < 0 ? source.length : end + 3;
      continue;
    }
    if (source.startsWith("/*", index)) {
      const end = source.indexOf("*/", index + 2);
      index = end < 0 ? source.length : end + 2;
      continue;
    }
    if (source.startsWith("//", index)) {
      const end = source.indexOf("\n", index + 2);
      index = end < 0 ? source.length : end;
      continue;
    }
    const character = source[index];
    if (character === '"' || character === "'" || character === "`") quote = character;
    output += character;
    index += 1;
  }
  return output;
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

function decodeBase64(payload, mime) {
  assert(payload.length > 0, `Empty base64 payload for ${mime}`);
  assert(payload.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(payload), `Invalid base64 payload for ${mime}`);
  const bytes = Buffer.from(payload, "base64");
  assert(bytes.length > 0, `Decoded payload is empty for ${mime}`);
  assert(
    bytes.toString("base64").replace(/=+$/, "") === payload.replace(/=+$/, ""),
    `Non-canonical base64 payload for ${mime}`,
  );
  return bytes;
}

function validateDataResource(match) {
  const mime = match[1].toLowerCase();
  const parameters = match[2].toLowerCase();
  const payload = match[3];
  const isBase64 = parameters.split(";").includes("base64");
  const bytes = isBase64 ? decodeBase64(payload, mime) : null;
  let text = isBase64 ? bytes.toString("utf8") : "";
  if (!isBase64) {
    try {
      text = decodeURIComponent(payload);
    } catch (error) {
      if (mime === "image/svg+xml") return null;
      throw error;
    }
  }

  if (mime === "image/jpeg") {
    assert(bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff, "Invalid JPEG start signature");
    assert(bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9, "Invalid JPEG end signature");
  } else if (mime === "image/svg+xml") {
    if (!text.includes("松口水路场景示意")) return null;
    assert(/<svg\b/i.test(text) && (/<\/svg\s*>/i.test(text) || /\/>/.test(text)), "Invalid SVG document payload");
  } else if (mime === "audio/mpeg") {
    const id3 = bytes.length >= 10 && bytes.subarray(0, 3).toString("ascii") === "ID3";
    const frame = bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
    assert(id3 || frame, "Invalid MPEG audio signature");
  } else {
    assert(text.length > 0, `Empty data URI payload for ${mime}`);
  }
  return mime;
}

export function verifyHtml(source) {
  const html = stripComments(source);
  assert(!/<script\b[^>]*\bsrc\s*=/i.test(html), "External script remains in final HTML");
  assert(!/<link\b[^>]*\brel\s*=\s*["']?stylesheet/i.test(html), "External stylesheet remains in final HTML");
  const external = externalReferences(html);
  assert(external.length === 0, `External resource references: ${external.join(", ")}`);

  const resourcePattern = /data:([a-z0-9.+-]+\/[a-z0-9.+-]+)((?:;[a-z0-9.+-]+(?:=[^;,\s"'`<>]*)?)*),([^\s"'`<>]*)/gi;
  const resources = [...html.matchAll(resourcePattern)].map(validateDataResource).filter(Boolean);
  const count = (mime) => resources.filter((resource) => resource === mime).length;
  assert(count("image/jpeg") > 0, "Valid inline JPEG panorama is missing");
  assert(count("image/svg+xml") > 0, "Valid inline SVG preview is missing");
  assert(count("audio/mpeg") > 0, "Valid inline sample audio is missing");

  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((match) => match[1]).join("\n");
  assert(/window\.pannellum\s*=/.test(scripts), "Inline Pannellum runtime is missing from executable script");
  assert(!/\bTHREE\b|src\/three\/|three\.module|AudioContext|speechSynthesis/.test(html), "Legacy Three, synthesized audio, or speech runtime remains");
  return { jpeg: count("image/jpeg"), svg: count("image/svg+xml"), mpeg: count("audio/mpeg") };
}

export async function verifyOfflineRelease(htmlPath = defaultHtmlPath) {
  const html = await readFile(htmlPath, "utf8");
  const htmlInfo = await stat(htmlPath);
  assert(htmlInfo.size < HTML_BUDGET, `HTML exceeds 30 MB: ${htmlInfo.size} bytes`);
  const inlineResources = verifyHtml(html);

  const distHtml = await readFile(distHtmlPath);
  const rootHtml = await readFile(htmlPath);
  assert(distHtml.equals(rootHtml), "dist/index.html and the root deliverable differ");

  const panoramas = [];
  for (const entry of await readdir(panoramaDirectory, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const info = await stat(join(panoramaDirectory, entry.name));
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
    externalResourceReferences: 0,
    inlineResources,
    rootMatchesDist: true,
  };
}

export function runOfflineSmokeSelfTest() {
  const jpegUri = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64")}`;
  const mpegUri = `data:audio/mpeg;base64,${Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0]).toString("base64")}`;
  const svgUri = `data:image/svg+xml,${encodeURIComponent("<svg xmlns=\"http://www.w3.org/2000/svg\"><title>松口水路场景示意</title></svg>")}`;
  const valid = `<script>window.pannellum = {}; const jpeg = "${jpegUri}"; const mpeg = "${mpegUri}"; const svg = "${svgUri}";</script>`;
  verifyHtml(valid);

  const invalidMpeg = `data:audio/mpeg;base64,${Buffer.from("not-mpeg-audio").toString("base64")}`;
  const invalidJpeg = `data:image/jpeg;base64,${Buffer.from("not-a-jpeg").toString("base64")}`;
  const cases = {
    "comment-only markers": `<!-- ${valid} --> /* ${valid} */ // ${valid}`,
    "empty base64": valid.replace(jpegUri, "data:image/jpeg;base64,"),
    "illegal base64": valid.replace(jpegUri, "data:image/jpeg;base64,%%%="),
    "corrupt JPEG": valid.replace(jpegUri, invalidJpeg),
    "corrupt MPEG": valid.replace(mpegUri, invalidMpeg),
  };
  for (const [name, html] of Object.entries(cases)) {
    let failed = false;
    try {
      verifyHtml(html);
    } catch {
      failed = true;
    }
    assert(failed, `Negative fixture was accepted: ${name}`);
  }
  return { positive: "valid resources", negative: Object.keys(cases) };
}

const invokedPath = process.argv[1] ? fileURLToPath(pathToFileURL(resolve(process.argv[1]))) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === "--self-test") {
    console.log(JSON.stringify(runOfflineSmokeSelfTest(), null, 2));
  } else {
    const htmlPath = process.argv[2] ? fileURLToPath(pathToFileURL(resolve(process.argv[2]))) : defaultHtmlPath;
    const result = await verifyOfflineRelease(htmlPath);
    console.log(JSON.stringify(result, null, 2));
  }
}
