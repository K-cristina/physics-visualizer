import assert from "node:assert/strict";
import test from "node:test";
import {
  LlmProblemParser,
  ParserChain,
  RuleProblemParser,
  buildUserContent,
  createFetchTransport,
  isImageDataUrl,
  type LlmRequest,
} from "../src/problem/index.js";

const TEXT =
  "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8\\mathrm{m}，小球初速度 v_0=2\\mathrm{m/s}，不计空气阻力，g=10\\mathrm{m/s^2}。求：（1）小球在空中运动的时间；（2）小球落地点到抛出点的水平距离；（3）小球落地瞬间的速度大小。";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";
const JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
const WEBP = "data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAA";

const VALID_JSON = JSON.stringify({
  scenarioKind: "projectile.horizontal_launch",
  givens: [
    { id: "h", label: "桌面离地高度", value: 0.8, unit: "m" },
    { id: "v0", label: "小球初速度", value: 2, unit: "m/s" },
    { id: "g", label: "重力加速度", value: 10, unit: "m/s^2" },
  ],
  targets: [{ id: "flight_time" }, { id: "horizontal_range" }, { id: "impact_speed" }],
  assumptions: [{ field: "no_air_resistance", value: true, reason: "不计空气阻力" }],
  confidence: 0.9,
  evidence: ["水平抛出"],
  warnings: [],
});

test("P5-1 图片 data URL 校验：支持 png/jpeg/webp/gif，拒绝路径与普通文本", () => {
  assert.equal(isImageDataUrl(PNG), true);
  assert.equal(isImageDataUrl(JPEG), true);
  assert.equal(isImageDataUrl(WEBP), true);
  assert.equal(
    isImageDataUrl("data:image/gif;base64,R0lGODlhAQABAAAA"),
    true,
  );

  for (const bad of [
    "/tmp/photo.png",
    "https://example.com/a.png",
    "data:text/plain;base64,YWJj",
    "data:image/png;base64,!!not-base64!!",
    "",
  ]) {
    assert.equal(isImageDataUrl(bad), false, `${bad} 不应被当作图片`);
  }
  console.log("  [P5-1] 只接受 image/* 的 base64 data URL");
});

test("P5-2 多模态 content part：无图片时保持纯文本，有图片时追加 image_url", () => {
  assert.equal(buildUserContent(TEXT, undefined), TEXT);
  assert.equal(buildUserContent(TEXT, []), TEXT);

  const parts = buildUserContent(TEXT, [PNG, JPEG]) as Array<Record<string, unknown>>;
  assert.equal(parts.length, 3);
  assert.deepEqual(parts[0], { type: "text", text: TEXT });
  assert.deepEqual(parts[1], { type: "image_url", image_url: { url: PNG } });
  assert.deepEqual(parts[2], { type: "image_url", image_url: { url: JPEG } });
  console.log(`  [P5-2] 2 张图片 → 1 个 text part + 2 个 image_url part`);
});

test("P5-3 LLM 解析器把图片透传给 transport", async () => {
  const captured: { request: LlmRequest | null } = { request: null };
  const parser = new LlmProblemParser({
    transport: async (request) => {
      captured.request = request;
      return VALID_JSON;
    },
  });

  const ir = await parser.parse({ questionId: "P5-3", text: TEXT, images: [PNG] });

  assert.equal(ir.status, "ready_for_simulation");
  assert.ok(captured.request, "transport 应被调用");
  assert.equal(captured.request!.system.includes("文字与图片冲突时以文字为准"), true);
  assert.deepEqual(captured.request!.images, [PNG]);
  assert.equal(captured.request!.user, TEXT);
  console.log("  [P5-3] 图片透传成功，提示词含图片优先级规则");
});

test("P5-4 没有文字只有图片时允许解析（user 用兜底提示）", async () => {
  const captured: { user: string } = { user: "" };
  const parser = new LlmProblemParser({
    transport: async (request) => {
      captured.user = request.user;
      return VALID_JSON;
    },
  });

  const ir = await parser.parse({ questionId: "P5-4", text: "", images: [PNG] });
  assert.equal(ir.status, "ready_for_simulation");
  assert.equal(captured.user, "请从图片中抽取题面信息");
  console.log("  [P5-4] 纯图片输入 → user = 请从图片中抽取题面信息");
});

test("P5-5 文字与图片都为空报 invalid_text", async () => {
  const parser = new LlmProblemParser({ transport: async () => VALID_JSON });
  await assert.rejects(
    () => parser.parse({ questionId: "P5-5", text: "   ", images: [] }),
    (e: unknown) =>
      e instanceof Error && "reason" in e && e.reason === "invalid_text",
  );
  console.log("  [P5-5] 空输入 → invalid_text");
});

test("P5-6 非法图片格式在发请求前就被拒绝", async () => {
  let called = false;
  const parser = new LlmProblemParser({
    transport: async () => {
      called = true;
      return VALID_JSON;
    },
  });

  await assert.rejects(
    () =>
      parser.parse({
        questionId: "P5-6",
        text: TEXT,
        images: ["/tmp/photo.png"],
      }),
    (e: unknown) =>
      e instanceof Error && "reason" in e && e.reason === "invalid_text",
  );
  assert.equal(called, false, "非法图片不应发出模型请求");
  console.log("  [P5-6] 文件路径被拒，transport 未被调用");
});

test("P5-7 fetch transport 构造 OpenAI 兼容的多模态请求体", async () => {
  let sentBody: Record<string, unknown> | null = null;
  let sentHeaders: Record<string, string> | null = null;

  const fakeFetch = async (_url: string, init: RequestInit) => {
    sentBody = JSON.parse(String(init.body)) as Record<string, unknown>;
    sentHeaders = init.headers as Record<string, string>;
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: VALID_JSON } }] }),
      text: async () => "",
    } as Response;
  };

  const transport = createFetchTransport({
    endpoint: "https://example.com/v1/chat/completions",
    apiKey: "sk-test",
    model: "vision-model",
    fetchImpl: fakeFetch as typeof fetch,
  });

  const content = await transport({ system: "sys", user: TEXT, images: [PNG] });

  assert.equal(content, VALID_JSON);
  assert.equal(sentHeaders!["Authorization"], "Bearer sk-test");

  const body = sentBody!;
  assert.equal(body.model, "vision-model");
  const messages = body.messages as Array<{ role: string; content: unknown }>;
  assert.equal(messages.length, 2);
  assert.deepEqual(messages[0], { role: "system", content: "sys" });

  const userParts = messages[1].content as Array<Record<string, unknown>>;
  assert.equal(userParts.length, 2);
  assert.deepEqual(userParts[1], { type: "image_url", image_url: { url: PNG } });
  console.log("  [P5-7] 请求体含 image_url part，Authorization 头正确");
});

test("P5-8 规则版忽略图片，行为不变", async () => {
  const rule = new RuleProblemParser();
  const withImage = await rule.parse({
    questionId: "P5-8",
    text: TEXT,
    images: [PNG],
  });
  const without = await rule.parse({ questionId: "P5-8", text: TEXT });

  assert.equal(withImage.status, without.status);
  assert.deepEqual(
    withImage.givens.map((g) => g.value),
    without.givens.map((g) => g.value),
  );
  assert.equal(withImage.parseMeta.parser, "rule");
  console.log("  [P5-8] 规则版收到图片仍按纯文本解析，结果不变");
});

test("P5-9 回退链同样透传图片给 AI 解析器", async () => {
  let receivedImages: readonly string[] | undefined;
  const llm = new LlmProblemParser({
    transport: async (request) => {
      receivedImages = request.images;
      return VALID_JSON;
    },
  });
  const chain = new ParserChain([llm, new RuleProblemParser()]);

  const outcome = await chain.parseWithReport({
    questionId: "P5-9",
    text: TEXT,
    images: [WEBP],
  });

  assert.equal(outcome.used, "llm");
  assert.deepEqual(receivedImages, [WEBP]);
  console.log("  [P5-9] ParserChain 透传图片，used=llm");
});
