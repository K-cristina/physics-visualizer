import assert from "node:assert/strict";
import test from "node:test";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import {
  buildProxyRequest,
  createApiServer,
  handleChat,
} from "../src/server/api.js";

function responseMock(): {
  res: ServerResponse;
  result: () => Promise<{ status: number; body: string }>;
} {
  let status = 200;
  let body = "";
  const res = {
    writeHead(next: number) {
      status = next;
      return { end: () => undefined };
    },
    end(chunk?: string) {
      body = chunk ?? "";
      return res;
    },
  } as unknown as import("node:http").ServerResponse;

  return {
    res,
    result: async () => ({ status, body }),
  };
}

const BODY = {
  system: "sys prompt",
  user: "题目文本",
  images: ["data:image/png;base64,iVBORw0KGgo="],
};

test("P5-10 代理请求：Key 只进 Authorization，模型由环境变量决定", () => {
  const { url, init } = buildProxyRequest(
    {
      endpoint: "https://upstream.example/v1/chat/completions",
      apiKey: "sk-secret",
      model: "env-model",
    },
    BODY,
  );

  assert.equal(url, "https://upstream.example/v1/chat/completions");
  const headers = init.headers as Record<string, string>;
  assert.equal(headers.Authorization, "Bearer sk-secret");
  assert.equal(headers["Content-Type"], "application/json");

  const payload = JSON.parse(String(init.body)) as {
    model: string;
    messages: Array<{ role: string; content: unknown }>;
  };
  assert.equal(payload.model, "env-model");
  assert.deepEqual(payload.messages[0], { role: "system", content: "sys prompt" });

  const parts = payload.messages[1].content as Array<Record<string, unknown>>;
  assert.equal(parts.length, 2);
  assert.deepEqual(parts[1], {
    type: "image_url",
    image_url: { url: BODY.images[0] },
  });
  console.log("  [P5-10] Key 只出现在 Authorization 头，model 由 env 提供");
});

test("P5-11 未配置上游时返回 503，不把请求发出去", async () => {
  let called = false;
  const { res, result } = responseMock();
  await handleChat(
    res,
    {},
    JSON.stringify(BODY),
    (async () => {
      called = true;
      throw new Error("不应调用");
    }) as typeof fetch,
  );

  const outcome = await result();
  assert.equal(outcome.status, 503);
  assert.match(JSON.parse(outcome.body).error, /LLM_ENDPOINT/);
  assert.equal(called, false);
  console.log("  [P5-11] 缺配置 → 503，未调用上游");
});

test("P5-12 非法 JSON 返回 400", async () => {
  const { res, result } = responseMock();
  await handleChat(
    res,
    { endpoint: "https://x", model: "m" },
    "not json",
    fetch,
  );
  assert.equal((await result()).status, 400);
  console.log("  [P5-12] 非法 JSON → 400");
});

test("P5-13 上游失败返回 502 并带原因", async () => {
  const { res, result } = responseMock();
  await handleChat(
    res,
    { endpoint: "https://x", model: "m" },
    JSON.stringify(BODY),
    (async () => {
      throw new Error("连接拒绝");
    }) as typeof fetch,
  );

  const outcome = await result();
  assert.equal(outcome.status, 502);
  assert.match(JSON.parse(outcome.body).error, /连接拒绝/);
  console.log("  [P5-13] 上游异常 → 502");
});

test("P5-14 端到端：本地 mock 上游 + 真实 HTTP 代理 + 图片透传", async () => {
  let upstreamBody: Record<string, unknown> | null = null;
  let upstreamAuth: string | undefined;

  const upstream = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      upstreamBody = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<
        string,
        unknown
      >;
      upstreamAuth = req.headers.authorization;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({ choices: [{ message: { content: "模型输出" } }] }),
      );
    });
  });
  await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const upstreamPort = (upstream.address() as AddressInfo).port;

  const api = createApiServer({
    root: process.cwd(),
    env: {
      endpoint: `http://127.0.0.1:${upstreamPort}/v1/chat/completions`,
      apiKey: "sk-e2e",
      model: "e2e-model",
    },
  });
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  const apiPort = (api.address() as AddressInfo).port;

  try {
    const response = await fetch(`http://127.0.0.1:${apiPort}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(BODY),
    });
    const payload = (await response.json()) as {
      choices: Array<{ message: { content: string } }>;
    };

    assert.equal(response.status, 200);
    assert.equal(payload.choices[0].message.content, "模型输出");
    assert.equal(upstreamAuth, "Bearer sk-e2e");

    const messages = upstreamBody!.messages as Array<{
      role: string;
      content: unknown;
    }>;
    const parts = messages[1].content as Array<Record<string, unknown>>;
    assert.equal(parts.length, 2);
    assert.deepEqual(parts[1], {
      type: "image_url",
      image_url: { url: BODY.images[0] },
    });
    console.log("  [P5-14] 代理 → 上游链路打通，图片与 Key 均正确");
  } finally {
    await new Promise<void>((resolve) => api.close(() => resolve()));
    await new Promise<void>((resolve) => upstream.close(() => resolve()));
  }
});

test("P5-15 静态托管：/problem.html 可访问，目录穿越被拒绝", async () => {
  const api = createApiServer({
    root: process.cwd(),
    env: {},
  });
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  const port = (api.address() as AddressInfo).port;

  try {
    const page = await fetch(`http://127.0.0.1:${port}/problem.html`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type") ?? "", /text\/html/);
    assert.match(await page.text(), /题面截图/);

    const traversal = await fetch(`http://127.0.0.1:${port}/../../etc/passwd`);
    assert.ok(traversal.status === 403 || traversal.status === 404);
    console.log("  [P5-15] 静态页面可访问，路径穿越被拒绝");
  } finally {
    await new Promise<void>((resolve) => api.close(() => resolve()));
  }
});
