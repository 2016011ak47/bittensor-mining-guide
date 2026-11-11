import { readFile, writeFile } from "node:fs/promises";
import https from "node:https";
import { basename, join, resolve } from "node:path";
import process from "node:process";

const args = process.argv.slice(2);

function takeOption(name) {
  const index = args.indexOf(name);
  if (index < 0) return [];
  const values = [];
  for (let cursor = index + 1; cursor < args.length && !args[cursor].startsWith("--"); cursor += 1) {
    values.push(args[cursor]);
  }
  return values;
}

const round = takeOption("--round")[0] ?? "latest";
const contentPaths = takeOption("--content").map((file) => resolve(file));
const interactionPaths = takeOption("--interaction").map((file) => resolve(file));
const revisionPaths = takeOption("--revision").map((file) => resolve(file));
const imagePaths = takeOption("--image").map((file) => resolve(file));
const focus = takeOption("--focus").join(" ").trim();
const outputDir = resolve(takeOption("--output")[0] ?? join(process.env.TEMP ?? ".", "hakka-doubao-review"));
const apiKey = process.env.ARK_API_KEY?.trim();

if (!apiKey) throw new Error("ARK_API_KEY is required; provide it through the process environment.");
if (contentPaths.length === 0 || interactionPaths.length === 0) {
  throw new Error("At least one --content and one --interaction document are required.");
}

async function readDocuments(paths, title) {
  const sections = [];
  for (const path of paths) {
    sections.push(`## ${title}：${basename(path)}\n\n${await readFile(path, "utf8")}`);
  }
  return sections.join("\n\n");
}

async function imagePart(path) {
  const bytes = await readFile(path);
  const extension = path.toLowerCase().endsWith(".jpg") || path.toLowerCase().endsWith(".jpeg") ? "jpeg" : "png";
  return {
    type: "image_url",
    image_url: { url: `data:image/${extension};base64,${bytes.toString("base64")}` },
  };
}

const systemPrompt = `你是《古舟渡海》历史交互课件的严格终审员。你要同时审核史料边界、教学逻辑、交互叙事、沉浸场景设计和无障碍使用。

审核标准：
1. 这不是普通网页长文，也不是 VR 头显内容。它是“网页版沉浸式历史课件”：全屏场景、可拖动全景、热点调查、证据档案和剧情推进必须形成一条清楚的动作—证据—理解链。
2. 章节叙述必须服务于“我正在场景里调查什么”，不能只是把说明文贴在场景旁边。旁白、任务、热点、反馈和结局要互相承接。
3. 用户必须始终知道：我在哪里、为什么看这里、这个动作发现了什么、材料能证明什么、下一步做什么。
4. 互动不能为了点击而点击。每条路线和职业选择都要产生可读的反馈，不能只是装饰按钮。
5. 真实人物、虚构复合人物、宗族记忆、时代背景和艺术复原必须分开。没有证据的船期、口岸、职业、个人经历、家庭事件不得写成既成事实。
6. 分类与时间线必须能由前文材料完成，不得泄露答案，错误反馈不得扣分或阻断流程。
7. 历史创伤、战争和歧视不得游戏化；不得强化“出洋必然致富”等单一叙事。
8. 单路线结局只能总结本次路线；另一路线要标为对照，不得把个人路线拔高为群体结论。
9. 只提出能在附件中定位的具体问题。不要把审美偏好、可选优化或已经解决的问题误报为新缺陷；若重开旧问题，必须引用当前附件证据。

分级：
- P0：会导致事实误导、流程阻断或无法完成审核目标。
- P1：明显损害交互叙事、史料可信度或教学理解，发布前必须改。
- P2：明确违反既定交互要求或造成可复现困惑，发布前应改。
- P3：不影响通过的轻微润色，可在发布后处理。

结论规则：
- 有任何 P0 或 P1：verdict 为 BLOCK。
- 没有 P0/P1，但有 P2：verdict 为 REVISE。
- 只有 P3 或完全没有问题：verdict 为 PASS。
- 只有所有明确要求均达标时才可 PASS。

重点复核上一轮 F4-01：默认或关闭旁白时，底部字幕应显示调查进度和当前任务；只有旁白真实播放时显示旁白文本；播放自然结束或关闭后应自动回到进度与任务。

请只返回合法 JSON，不要使用 Markdown 代码围栏：
{
  "verdict": "PASS|REVISE|BLOCK",
  "summary": "一句话结论",
  "counts": {"P0": 0, "P1": 0, "P2": 0, "P3": 0},
  "findings": [
    {
      "id": "F5-01",
      "category": "史料|交互叙事|场景逻辑|教学|伦理|无障碍",
      "severity": "P0|P1|P2|P3",
      "location": "章节/界面/文案位置",
      "issue": "具体问题",
      "evidence": "附件中的直接证据",
      "fix": "最小可执行修法",
      "needs_source": false
    }
  ],
  "resolved_from_previous": ["明确确认已解决的问题"],
  "strengths": ["达到标准的方面"],
  "must_fix_before_publish": ["必须修项"],
  "pass_criteria_remaining": ["距离 PASS 还差什么"]
}`;

const userText = [
  `这是第 ${round} 轮终审。附件是当前内容包、交互场景说明、最近修订说明和线上截图。`,
  "如果较早的内容包与最新修订说明存在文字冲突，以较新的修订说明为当前状态；不要把已经在最新修订中明确改正的旧字段重复列为新问题。",
  await readDocuments(contentPaths, "内容包"),
  await readDocuments(interactionPaths, "交互场景说明"),
  revisionPaths.length > 0 ? await readDocuments(revisionPaths, "修订说明") : "",
  focus ? `本轮专项要求：${focus}` : "",
  "请重点判断章节叙述是否符合可交互场景，而不只是检查史实。",
].filter(Boolean).join("\n\n");

const userContent = [{ type: "text", text: userText }];
for (const path of imagePaths) {
  userContent.push({ type: "text", text: `截图文件：${basename(path)}` });
  userContent.push(await imagePart(path));
}

const requestBody = JSON.stringify({
  model: "doubao-seed-2-1-pro-260915",
  messages: [
    { role: "system", content: systemPrompt },
    { role: "user", content: userContent },
  ],
  temperature: 0.1,
  max_tokens: 8_000,
  response_format: { type: "json_object" },
});

const { statusCode, rawText } = await new Promise((resolveRequest, rejectRequest) => {
  const request = https.request("https://ark.cn-beijing.volces.com/api/v3/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(requestBody),
    },
  }, (response) => {
    const chunks = [];
    response.on("data", (chunk) => chunks.push(chunk));
    response.on("end", () => resolveRequest({
      statusCode: response.statusCode ?? 0,
      rawText: Buffer.concat(chunks).toString("utf8"),
    }));
  });
  request.setTimeout(600_000, () => request.destroy(new Error("Doubao request timed out after 600 seconds")));
  request.on("error", rejectRequest);
  request.end(requestBody);
});

if (statusCode < 200 || statusCode >= 300) {
  throw new Error(`Doubao request failed (${statusCode}): ${rawText.slice(0, 2_000)}`);
}

const payload = JSON.parse(rawText);
const content = payload.choices?.[0]?.message?.content;
if (typeof content !== "string" || content.trim() === "") {
  throw new Error("Doubao returned no review content.");
}

const normalized = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
const review = JSON.parse(normalized);
const rawPath = join(outputDir, `doubao-hakka-scene-review-r${round}-raw.json`);
const reviewPath = join(outputDir, `doubao-hakka-scene-review-r${round}.json`);
await writeFile(rawPath, JSON.stringify(payload, null, 2), "utf8");
await writeFile(reviewPath, JSON.stringify(review, null, 2), "utf8");

console.log(JSON.stringify({
  verdict: review.verdict,
  summary: review.summary,
  counts: review.counts,
  must_fix_before_publish: review.must_fix_before_publish,
  reviewPath,
}, null, 2));
