/**
 * 最小后端代理：让 API Key 只留在服务端
 *
 * 设计：
 *  - 前端仍用 createFetchTransport，但请求打到 /api/chat（同形状响应），
 *    解析、回退、校验逻辑全部留在浏览器，服务端只做鉴权转发；
 *  - Key / 模型 / 上游地址从环境变量读，绝不下发浏览器；
 *  - 同时托管静态文件，npm run serve 一条命令即可打开完整页面。
 *
 * 零新依赖：只用 node:http / node:fs 与 Node 内建 fetch。
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { buildUserContent } from "../problem/parser/llm.js";

export interface ProxyEnv {
  endpoint?: string;
  apiKey?: string;
  model?: string;
}

export interface ChatPayload {
  system?: unknown;
  user?: unknown;
  images?: unknown;
}

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

/** 构造上游请求；缺配置时抛错，由调用方映射成 503 */
export function buildProxyRequest(env: ProxyEnv, body: ChatPayload): {
  url: string;
  init: RequestInit;
} {
  if (!env.endpoint || !env.model) {
    throw new Error("服务端未配置 LLM_ENDPOINT / LLM_MODEL");
  }
  if (typeof body.system !== "string" || !body.system) {
    throw new Error("system 必须是非空字符串");
  }
  if (typeof body.user !== "string" || !body.user) {
    throw new Error("user 必须是非空字符串");
  }

  const images = Array.isArray(body.images)
    ? body.images.filter((item): item is string => typeof item === "string")
    : undefined;

  return {
    url: env.endpoint,
    init: {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(env.apiKey ? { Authorization: `Bearer ${env.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: env.model,
        temperature: 0,
        messages: [
          { role: "system", content: body.system },
          { role: "user", content: buildUserContent(body.user, images) },
        ],
      }),
    },
  };
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

/** 处理 /api/chat：把上游响原样回给前端（保持 OpenAI 形状） */
export async function handleChat(
  res: ServerResponse,
  env: ProxyEnv,
  rawBody: string,
  upstreamFetch: typeof fetch = fetch,
): Promise<void> {
  let body: ChatPayload;
  try {
    body = JSON.parse(rawBody) as ChatPayload;
  } catch {
    sendJson(res, 400, { error: "请求体不是合法 JSON" });
    return;
  }

  let request: ReturnType<typeof buildProxyRequest>;
  try {
    request = buildProxyRequest(env, body);
  } catch (error) {
    sendJson(res, 503, { error: error instanceof Error ? error.message : String(error) });
    return;
  }

  try {
    const response = await upstreamFetch(request.url, request.init);
    const text = await response.text();
    res.writeHead(response.status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(text);
  } catch (error) {
    sendJson(res, 502, {
      error: `调用上游模型失败：${error instanceof Error ? error.message : String(error)}`,
    });
  }
}

/** 静态文件：根目录限制在项目内，避免路径穿越 */
async function serveStatic(
  root: string,
  pathname: string,
  res: ServerResponse,
): Promise<void> {
  let path = normalize(decodeURIComponent(pathname));
  if (path.endsWith("/")) path += "index.html";

  const file = resolve(root, `.${path}`);
  if (file !== root && !file.startsWith(root + sep)) {
    res.writeHead(403).end();
    return;
  }

  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error("not a file");
    const body = await readFile(file);
    res.writeHead(200, {
      "Content-Type": CONTENT_TYPES[extname(file)] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(body);
  } catch {
    res.writeHead(404).end("Not Found");
  }
}

export function createApiServer(options: {
  root: string;
  env: ProxyEnv;
  upstreamFetch?: typeof fetch;
}) {
  const root = resolve(options.root);
  const upstreamFetch = options.upstreamFetch ?? fetch;

  return createServer((req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? "/", "http://localhost");

    if (url.pathname === "/api/chat" && req.method === "POST") {
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.on("end", () => {
        void handleChat(
          res,
          options.env,
          Buffer.concat(chunks).toString("utf8"),
          upstreamFetch,
        );
      });
      return;
    }

    void serveStatic(root, url.pathname, res);
  });
}

/** 直接运行时启动服务器 */
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop() ?? "")) {
  const port = Number(process.env.PORT ?? 8140);
  const root = resolve(process.cwd());
  const env: ProxyEnv = {
    endpoint: process.env.LLM_ENDPOINT,
    apiKey: process.env.LLM_API_KEY,
    model: process.env.LLM_MODEL,
  };
  createApiServer({ root, env }).listen(port, () => {
    console.log(`physics-visualizer: http://localhost:${port}/problem.html`);
    console.log(
      env.endpoint && env.model
        ? `AI 代理已配置：${env.model} → ${env.endpoint}`
        : "AI 代理未配置（请设置 LLM_ENDPOINT / LLM_MODEL / LLM_API_KEY）",
    );
  });
}
