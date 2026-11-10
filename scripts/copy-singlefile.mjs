import { copyFile, mkdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const source = new URL("../dist/index.html", import.meta.url);
const destination = new URL("../古舟渡海_交互课件.html", import.meta.url);
const info = await stat(source);

if (!info.isFile()) {
  throw new Error("Vite did not produce dist/index.html");
}

await mkdir(new URL("../dist", import.meta.url), { recursive: true });
await copyFile(source, destination);
console.log(`Single-file courseware: ${fileURLToPath(destination)} (${info.size} bytes)`);
