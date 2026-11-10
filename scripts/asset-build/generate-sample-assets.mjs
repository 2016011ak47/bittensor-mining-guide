import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const panoramaPath = resolve(root, "assets/panoramas/songkou-sample.jpg");
const previewPath = resolve(root, "assets/illustrations/songkou-preview.svg");
const audioPath = resolve(root, "assets/audio/bgm/songkou-sample.mp3");
const width = 2048;
const height = 1024;

function encode(args, input, output) {
  const result = spawnSync("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y", ...args, output,
  ], { input, maxBuffer: 4 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.toString("utf8"));
}

function createPanorama() {
  const pixels = Buffer.alloc(width * height * 3);
  const horizon = 552;
  const clamp = (value) => Math.max(0, Math.min(255, Math.round(value)));
  const mix = (a, b, amount) => a + (b - a) * amount;
  const setPixel = (x, y, color, alpha = 1) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const index = (y * width + x) * 3;
    for (let channel = 0; channel < 3; channel++) {
      pixels[index + channel] = clamp(mix(pixels[index + channel], color[channel], alpha));
    }
  };
  const ridge = (x, layer) => {
    const angle = Math.PI * 2 * x / width;
    if (layer === 0) return 360 + 42 * Math.sin(angle * 3 + 0.8) + 24 * Math.sin(angle * 7 + 2.1) + 13 * Math.cos(angle * 13);
    if (layer === 1) return 430 + 38 * Math.sin(angle * 4 + 2.7) + 22 * Math.sin(angle * 9 + 0.4) + 10 * Math.cos(angle * 17);
    return 495 + 24 * Math.sin(angle * 5 + 1.4) + 13 * Math.sin(angle * 11 + 2.8);
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let color;
      if (y < horizon) {
        const t = Math.min(1, y / horizon);
        color = [mix(35, 205, t), mix(57, 159, t), mix(76, 119, t)];
        const sunDistance = Math.hypot((x - 1390) / 1.15, y - 248);
        const glow = Math.max(0, 1 - sunDistance / 270);
        color = color.map((value, channel) => mix(value, [244, 199, 125][channel], glow * 0.48));
        if (sunDistance < 66) color = [247, 211, 146];
        const haze = Math.max(0, 1 - Math.abs(y - 475) / 160) * 0.22;
        color = color.map((value, channel) => mix(value, [204, 181, 148][channel], haze));
        if (y > ridge(x, 0)) color = [104, 119, 112];
        if (y > ridge(x, 1)) color = [76, 99, 93];
        if (y > ridge(x, 2)) color = [54, 80, 76];
      } else {
        const t = (y - horizon) / (height - horizon);
        color = [mix(70, 24, t), mix(105, 57, t), mix(107, 63, t)];
        const wave = Math.sin(y * 0.31 + Math.sin(x * 0.018) * 2.2) * Math.sin(x * 0.009 + y * 0.025);
        const ripple = Math.max(0, wave - 0.45) * (1 - t) * 27;
        color = color.map((value) => value + ripple);
        const reflectionWidth = 48 + (y - horizon) * 0.24;
        const reflection = Math.max(0, 1 - Math.abs(x - 1390) / reflectionWidth);
        const broken = Math.max(0, Math.sin(y * 0.22 + x * 0.014));
        color = color.map((value, channel) => mix(value, [196, 153, 93][channel], reflection * broken * 0.29));
      }
      const grain = Math.sin(x * 12.9898 + y * 78.233) * 1.6;
      setPixel(x, y, color.map((value) => value + grain));
    }
  }

  function rectangle(left, top, right, bottom, color, alpha = 1) {
    for (let y = Math.max(0, Math.floor(top)); y < Math.min(height, Math.ceil(bottom)); y++) {
      for (let x = Math.max(0, Math.floor(left)); x < Math.min(width, Math.ceil(right)); x++) setPixel(x, y, color, alpha);
    }
  }

  function polygon(points, color, alpha = 1) {
    const left = Math.max(0, Math.floor(Math.min(...points.map(([x]) => x))));
    const right = Math.min(width - 1, Math.ceil(Math.max(...points.map(([x]) => x))));
    const top = Math.max(0, Math.floor(Math.min(...points.map(([, y]) => y))));
    const bottom = Math.min(height - 1, Math.ceil(Math.max(...points.map(([, y]) => y))));
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        let inside = false;
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
          const [xi, yi] = points[i];
          const [xj, yj] = points[j];
          if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) setPixel(x, y, color, alpha);
      }
    }
  }

  function ellipse(cx, cy, rx, ry, color, alpha = 1) {
    for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(height - 1, Math.ceil(cy + ry)); y++) {
      for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(width - 1, Math.ceil(cx + rx)); x++) {
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) setPixel(x, y, color, alpha);
      }
    }
  }

  function line(x1, y1, x2, y2, thickness, color, alpha = 1) {
    const left = Math.max(0, Math.floor(Math.min(x1, x2) - thickness));
    const right = Math.min(width - 1, Math.ceil(Math.max(x1, x2) + thickness));
    const top = Math.max(0, Math.floor(Math.min(y1, y2) - thickness));
    const bottom = Math.min(height - 1, Math.ceil(Math.max(y1, y2) + thickness));
    const lengthSquared = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / lengthSquared));
        if (Math.hypot(x - (x1 + t * (x2 - x1)), y - (y1 + t * (y2 - y1))) <= thickness / 2) setPixel(x, y, color, alpha);
      }
    }
  }

  function building(x, base, w, h, variant) {
    const top = base - h;
    const wall = variant % 2 ? [156, 137, 105] : [177, 153, 113];
    rectangle(x, top + 28, x + w, base, wall);
    rectangle(x + 7, top + 34, x + 15, base, [107, 103, 85], 0.45);
    polygon([[x - 18, top + 30], [x + 14, top], [x + w - 12, top], [x + w + 20, top + 30], [x + w + 8, top + 40], [x - 8, top + 40]], [49, 61, 60]);
    line(x - 12, top + 31, x + w + 14, top + 31, 5, [116, 105, 79]);
    for (let tx = x + 10; tx < x + w; tx += 18) line(tx, top + 7, tx + 6, top + 28, 2, [91, 87, 69], 0.7);
    const floors = h > 145 ? 2 : 1;
    for (let floor = 0; floor < floors; floor++) {
      const wy = top + 55 + floor * 57;
      for (let wx = x + 23; wx < x + w - 20; wx += 42) {
        rectangle(wx, wy, wx + 20, wy + 32, [40, 58, 57]);
        rectangle(wx + 9, wy, wx + 11, wy + 32, [116, 104, 75]);
        rectangle(wx, wy + 14, wx + 20, wy + 16, [116, 104, 75]);
      }
    }
    rectangle(x - 3, base - 48, x + w + 3, base - 42, [69, 77, 68]);
    for (let px = x + 5; px < x + w; px += 39) rectangle(px, base - 43, px + 7, base + 10, [78, 81, 67]);
    rectangle(x - 8, base + 7, x + w + 8, base + 15, [54, 67, 61]);
  }

  building(35, 536, 178, 151, 0);
  building(204, 548, 154, 184, 1);
  building(351, 551, 202, 137, 2);
  building(1512, 542, 184, 150, 1);
  building(1685, 550, 164, 190, 0);
  building(1838, 552, 186, 143, 2);

  for (const [x, y] of [[75, 562], [263, 571], [436, 566], [1580, 559], [1760, 570], [1922, 568]]) {
    ellipse(x, y, 70, 9, [30, 56, 54], 0.35);
  }

  polygon([[1190, 629], [1425, 630], [1695, 1024], [1170, 1024]], [91, 75, 53]);
  polygon([[1190, 629], [1425, 630], [1437, 650], [1184, 649]], [135, 108, 72]);
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const y = 651 + t * t * 373;
    const left = 1184 - t * 14;
    const right = 1437 + t * 258;
    line(left, y, right, y, 3 + t * 4, [45, 52, 45], 0.75);
  }
  line(1210, 641, 1200, 1024, 6, [151, 117, 72], 0.65);
  line(1398, 641, 1622, 1024, 6, [151, 117, 72], 0.65);
  for (const [x, y, length] of [[1192, 634, 134], [1420, 635, 139], [1190, 793, 177], [1552, 829, 190]]) {
    rectangle(x, y - 8, x + 13, y + length, [53, 57, 45]);
    ellipse(x + 6, y - 8, 10, 4, [148, 117, 74]);
  }

  ellipse(947, 745, 194, 24, [24, 52, 55], 0.32);
  polygon([[760, 675], [1118, 675], [1071, 723], [829, 731], [786, 709]], [48, 53, 45]);
  polygon([[779, 675], [1100, 675], [1080, 690], [803, 695]], [125, 93, 54]);
  line(798, 704, 1081, 696, 4, [155, 114, 63], 0.75);
  rectangle(866, 617, 1017, 676, [83, 72, 51]);
  polygon([[846, 620], [880, 590], [1000, 590], [1038, 620]], [51, 59, 51]);
  for (let x = 874; x <= 1000; x += 31) rectangle(x, 626, x + 20, 667, [38, 52, 49]);
  line(941, 590, 941, 464, 5, [65, 62, 47]);
  line(941, 477, 1067, 598, 2, [72, 70, 53]);
  polygon([[947, 484], [1054, 592], [950, 565]], [159, 143, 104], 0.76);
  line(1080, 672, 1150, 602, 5, [102, 85, 54]);

  for (const [x, y, scale] of [[1248, 611, 1], [1358, 614, 0.9], [819, 651, 0.85]]) {
    ellipse(x, y - 32 * scale, 8 * scale, 9 * scale, [34, 46, 43]);
    polygon([[x - 8 * scale, y - 23 * scale], [x + 8 * scale, y - 23 * scale], [x + 12 * scale, y + 16 * scale], [x - 11 * scale, y + 16 * scale]], [40, 51, 45]);
    line(x - 5 * scale, y + 13 * scale, x - 8 * scale, y + 35 * scale, 4 * scale, [35, 46, 41]);
    line(x + 5 * scale, y + 13 * scale, x + 9 * scale, y + 35 * scale, 4 * scale, [35, 46, 41]);
  }

  return Buffer.concat([Buffer.from(`P6\n${width} ${height}\n255\n`), pixels]);
}

function createPreview() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" role="img" aria-labelledby="title desc">
  <title id="title">松口水路场景示意</title>
  <desc id="desc">原创艺术复原插画：晨雾中的梅江、骑楼、木码头与篷船，不是历史照片。</desc>
  <defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#263e50"/><stop offset=".7" stop-color="#c8996f"/><stop offset="1" stop-color="#d9b17d"/></linearGradient>
    <linearGradient id="water" x2="0" y2="1"><stop stop-color="#52777a"/><stop offset="1" stop-color="#183c47"/></linearGradient>
    <radialGradient id="sun"><stop stop-color="#f7d792"/><stop offset="1" stop-color="#f7d792" stop-opacity="0"/></radialGradient>
    <linearGradient id="mist" x2="0" y2="1"><stop stop-color="#d9c7a5" stop-opacity="0"/><stop offset=".5" stop-color="#d9c7a5" stop-opacity=".35"/><stop offset="1" stop-color="#d9c7a5" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="1200" height="370" fill="url(#sky)"/>
  <circle cx="825" cy="145" r="145" fill="url(#sun)"/><circle cx="825" cy="145" r="37" fill="#f3d292"/>
  <path d="M0 245 100 180 190 227 310 133 430 228 545 167 670 234 790 175 930 229 1060 157 1200 228V370H0Z" fill="#6b7b70"/>
  <path d="M0 282 120 231 230 282 370 210 500 285 650 234 790 290 930 223 1080 277 1200 238V380H0Z" fill="#4d695f"/>
  <path d="M0 318 150 280 270 321 420 275 580 328 760 283 920 323 1080 282 1200 311V382H0Z" fill="#35564e"/>
  <rect y="330" width="1200" height="345" fill="url(#water)"/>
  <rect y="280" width="1200" height="115" fill="url(#mist)"/>
  <g stroke="#bca278" stroke-opacity=".3" stroke-width="3">
    <path d="M15 409h145m58 25h170m-310 49h210m390-67h190m-102 59h220m-65 61h236M390 573h235M35 613h210"/>
  </g>
  <g fill="#aa9069" stroke="#4c574c" stroke-width="4">
    <path d="M30 242h140v109H30Z"/><path d="M180 220h135v133H180Z"/><path d="M327 259h155v96H327Z"/>
    <path d="M925 249h135v105H925Z"/><path d="M1070 227h115v128h-115Z"/>
  </g>
  <g fill="#344b48">
    <path d="m17 244 38-31h99l31 31Z"/><path d="m166 222 35-35h99l30 35Z"/><path d="m314 261 40-30h114l29 30Z"/>
    <path d="m911 251 35-32h102l27 32Z"/><path d="m1057 229 30-35h83l29 35Z"/>
    <path d="M52 265h25v34H52Zm50 0h25v34h-25Zm101-20h24v34h-24Zm48 0h24v34h-24Zm101 35h26v31h-26Zm55 0h26v31h-26Zm546-12h25v33h-25Zm52 0h25v33h-25Zm87-20h23v34h-23Zm43 0h23v34h-23Z"/>
  </g>
  <g fill="#5b5742"><path d="M27 326h148v12H27Zm150 0h143v12H177Zm146 0h164v12H323Zm597 0h145v12H920Zm145 0h125v12h-125Z"/></g>
  <path d="m710 369 142 1 151 305H690Z" fill="#6f5b3e"/>
  <g stroke="#342f28" stroke-width="4" opacity=".7"><path d="M704 401h166m-174 35h187m-194 43h209m-218 55h233m-244 73h265m-273 88h290"/></g>
  <g fill="#3e4336"><path d="M707 359h9v103h-9Zm140 0h9v107h-9ZM700 471h12v132h-12Zm198 20h12v139h-12Z"/></g>
  <ellipse cx="552" cy="446" rx="119" ry="15" fill="#153d43" opacity=".45"/>
  <path d="m438 397 212 1-29 31-147 5-25-17Z" fill="#343c33"/>
  <path d="m449 397 190 1-13 12H460Z" fill="#9a7044"/>
  <path d="M498 363h101v36H498Z" fill="#62583f"/>
  <path d="m484 364 28-24h75l27 24Z" fill="#303f38"/>
  <path d="M512 370h22v25h-22Zm40 0h22v25h-22Z" fill="#213d39"/>
  <path d="M550 340V263m0 9 82 75" fill="none" stroke="#4f4b37" stroke-width="4"/>
  <path d="m556 281 69 63-69-17Z" fill="#b19d73" opacity=".8"/>
  <g fill="#263d38"><circle cx="745" cy="348" r="6"/><path d="m738 355 14-1 5 30h-23Z"/><circle cx="812" cy="350" r="6"/><path d="m806 356 13-1 4 29h-21Z"/></g>
  <rect x="34" y="34" width="330" height="83" rx="8" fill="#172f37" opacity=".82"/>
  <text x="58" y="72" fill="#f0dfbd" font-size="29" font-family="system-ui, sans-serif" letter-spacing="3">松口水路 · 场景示意</text>
  <text x="59" y="99" fill="#c8b997" font-size="16" font-family="system-ui, sans-serif" letter-spacing="2">艺术复原 · 非历史照片</text>
  <rect x="10" y="10" width="1180" height="655" rx="3" fill="none" stroke="#d2b47c" stroke-opacity=".45" stroke-width="2"/>
</svg>
`;
}

function loopFrequency(midi, duration) {
  return Math.round(440 * 2 ** ((midi - 69) / 12) * duration) / duration;
}

function createAudio() {
  const sampleRate = 32000;
  const duration = 24;
  const channels = 2;
  const frames = sampleRate * duration;
  const pcm = Buffer.alloc(frames * channels * 4);
  const melody = [62, 69, 67, 65, 64, 65, 67, 69, 65, 64, 62, 57, 60, 64, 65, 67, 69, 67, 65, 64, 62, 60, 57, 62];
  const frequencies = melody.map((note) => loopFrequency(note, duration));
  const drone = [38, 45, 50].map((note) => loopFrequency(note, duration));
  let state = 0x6d2b79f5;
  const noise = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    noise[i] = ((state >>> 0) / 2147483648 - 1) * 0.014;
  }
  for (let i = 0; i < frames; i++) {
    const time = i / sampleRate;
    const beat = Math.floor(time);
    const local = time - beat;
    const envelope = (1 - Math.exp(-70 * local)) * Math.exp(-4.6 * local);
    const frequency = frequencies[beat];
    const phase = 2 * Math.PI * frequency * local;
    const pluck = envelope * (Math.sin(phase) + 0.32 * Math.sin(2 * phase) + 0.13 * Math.sin(3 * phase)) * 0.18;
    const pad = drone.reduce((sum, f, index) => sum + Math.sin(2 * Math.PI * f * time + index * 0.7) * (0.042 - index * 0.008), 0);
    const phrase = 0.76 + 0.24 * Math.sin(2 * Math.PI * time / duration - Math.PI / 2) ** 2;
    const river = (noise[i] * 2 + noise[(i + frames - 1) % frames] + noise[(i + 1) % frames]) / 4;
    const pan = Math.sin(beat * 2.399963) * 0.32;
    const left = Math.tanh((pad + pluck * (1 - pan) + river) * phrase);
    const right = Math.tanh((pad * 0.94 + pluck * (1 + pan) + river * 0.9) * phrase);
    pcm.writeFloatLE(left, i * 8);
    pcm.writeFloatLE(right, i * 8 + 4);
  }
  return pcm;
}

for (const path of [panoramaPath, previewPath, audioPath]) mkdirSync(dirname(path), { recursive: true });
writeFileSync(previewPath, createPreview());
encode(["-f", "image2pipe", "-vcodec", "ppm", "-i", "pipe:0", "-frames:v", "1", "-q:v", "3", "-pix_fmt", "yuvj420p", "-threads", "1", "-map_metadata", "-1"], createPanorama(), panoramaPath);
encode(["-f", "f32le", "-ar", "32000", "-ac", "2", "-i", "pipe:0", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", "96k", "-compression_level", "2", "-threads", "1"], createAudio(), audioPath);
console.log("Generated Songkou panorama, static preview, and one 24-second sample BGM.");
