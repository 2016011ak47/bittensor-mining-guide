import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import process from "node:process";

const inputPath = resolve(process.argv[2] ?? "");
const outputPath = resolve(process.argv[3] ?? "");
if (!process.argv[2] || !process.argv[3]) throw new Error("Usage: node patch-classic-highschool.mjs <input.html> <output.html>");

const source = await readFile(inputPath, "utf8");
const enhancement = await readFile(resolve("scripts/classic-immersion-enhancement.js"), "utf8");
const oldLabel = "族谱直证";
const newLabel = "文献记载·宗族记忆";
const occurrences = source.split(oldLabel).length - 1;
if (occurrences !== 1) throw new Error(`Expected exactly one classic evidence label, found ${occurrences}`);

const oldSourceAnchor = '<a class="source-pill" href="${s.url}" target="_blank" rel="noopener noreferrer">';
const newSourceAnchor = '<a class="source-pill" href="${s.url}" title="${ye(s.title)}" aria-label="${ye(s.title)}" target="_blank" rel="noopener noreferrer">';
const oldSourceText = "${ye(s.short)} · ${ye(s.date)}";
const newSourceText = "${ye(n)} · ${ye(s.short)} · ${ye(s.date)}";
if (source.split(oldSourceAnchor).length - 1 !== 1) throw new Error("Expected exactly one classic source pill template");
if (source.split(oldSourceText).length - 1 !== 1) throw new Error("Expected exactly one classic source text template");

const patched = source
  .replace(oldLabel, newLabel)
  .replace(oldSourceAnchor, newSourceAnchor)
  .replace(oldSourceText, newSourceText)
  .replace("</body>", `<script>${enhancement}</script></body>`);
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, patched, "utf8");
console.log(JSON.stringify({ inputPath, outputPath, replaced: oldLabel, with: newLabel }, null, 2));
