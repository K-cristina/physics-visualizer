/**
 * LLM 题面解析器
 *
 * 与规则版实现同一个 `ProblemParser` 接口，下游只消费 ProblemIR，
 * 因此"规则版 → LLM 版"是可替换的，页面可以在两者之间切换。
 *
 * 设计要点：
 *  1. 传输层可注入（`LlmTransport`）：测试用 mock，浏览器用 fetch，
 *     将来换成别的供应商也只改 transport，不动解析逻辑；
 *  2. 模型只负责"抽出事实"（ProblemExtraction），场景骨架由 assembleProblemIR
 *     统一装配，避免模型编造约束/几何这类它不该决定的字段；
 *  3. 模型输出一律当作不可信输入：先抠 JSON、再逐字段做运行时校验，
 *     单位走确定性换算表，最后仍要过 validateProblemIR。
 */
import type { AssumptionIR, ProblemIR, Quantity, SIUnit, TargetIR } from "../types.js";
import { assembleProblemIR, type ProblemExtraction } from "./assemble.js";
import { requirementOf, SUPPORTED_SCENARIOS, targetSpecsOf } from "./catalog.js";
import {
  allQuantityHints,
  getScenarioRecipe,
  supportedScenarioIds,
} from "../scenarios/registry.js";
import { ProblemParseError, type ParseRequest, type ProblemParser } from "./types.js";
import { cleanUnit, normalizeUnit } from "./units.js";

export interface LlmRequest {
  system: string;
  user: string;
  /**
   * 图片，元素为 data URL（data:image/png;base64,...）。
   * 仅在模型支持视觉输入时有意义；没有图片时保持纯文本请求。
   */
  images?: readonly string[];
}

/** 可注入的传输层：输入提示词，返回模型原始文本 */
export type LlmTransport = (request: LlmRequest) => Promise<string>;

export interface LlmParserOptions {
  transport: LlmTransport;
  /** 覆盖默认系统提示词（调试用）；设置后走单阶段，完全按给出的提示词调用一次 */
  systemPrompt?: string;
  /** 默认两阶段：先分类场景，再按该 recipe 定向抽取；false 保留旧的单阶段行为 */
  twoStage?: boolean;
}

/** 与 OpenAI Chat Completions 兼容的最小请求体 */
export interface FetchTransportOptions {
  endpoint: string;
  apiKey?: string;
  model: string;
  temperature?: number;
  /** 超时毫秒，默认 30s */
  timeoutMs?: number;
  /** 注入 fetch 便于测试 */
  fetchImpl?: typeof fetch;
}

const IMAGE_DATA_URL = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

/** 页面与测试共用：判断一个字符串是否是模型可接受的图片 data URL */
export function isImageDataUrl(value: unknown): value is string {
  return typeof value === "string" && IMAGE_DATA_URL.test(value);
}

/** 把图片 data URL 转成 OpenAI 兼容的 image_url content part */
export function buildUserContent(user: string, images: readonly string[] | undefined) {
  if (!images || images.length === 0) return user;
  return [
    { type: "text", text: user },
    ...images.map((url) => ({ type: "image_url", image_url: { url } })),
  ];
}

export function createFetchTransport(
  options: FetchTransportOptions,
): LlmTransport {
  const doFetch = options.fetchImpl ?? fetch;

  return async ({ system, user, images }) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 30_000);

    try {
      const response = await doFetch(options.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(options.apiKey ? { Authorization: `Bearer ${options.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: options.model,
          temperature: options.temperature ?? 0,
          messages: [
            { role: "system", content: system },
            { role: "user", content: buildUserContent(user, images) },
          ],
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new ProblemParseError(
          `模型接口返回 ${response.status}：${detail.slice(0, 200)}`,
          "parse_failed",
        );
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = payload.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) {
        throw new ProblemParseError("模型返回内容为空", "parse_failed");
      }
      return content;
    } catch (error) {
      if (error instanceof ProblemParseError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new ProblemParseError("模型接口超时", "parse_failed");
      }
      throw new ProblemParseError(
        `调用模型失败：${error instanceof Error ? error.message : String(error)}`,
        "parse_failed",
      );
    } finally {
      clearTimeout(timer);
    }
  };
}

/**
 * 阶段一提示词：只做场景分类，短小且不含任何参数/问项词表。
 * 场景数量增长时，分类成本保持 O(描述长度)，不会把全部词表塞进上下文。
 */
export function buildClassificationPrompt(): string {
  const scenarioLines = supportedScenarioIds()
    .map((id) => {
      const capability = getScenarioRecipe(id)?.capability;
      return capability
        ? `    - ${id}（${capability.description}）`
        : `    - ${id}`;
    })
    .join("\n");
  return [
    "你是高中物理题场景分类器。只输出一个 JSON 对象，不要 Markdown，不要解释。",
    '格式：{"scenarioKind":"<场景 id>"}',
    "可选场景：",
    scenarioLines,
    "若题目不属于任何场景，选最接近的一个；场景 id 必须逐字照抄。",
    "若同时附上题面截图：文字与图片冲突时以文字为准，图片只用于判断几何关系。",
  ].join("\n");
}

/**
 * 阶段二提示词：只加载目标场景的抽取契约与词表。
 * 替代原先"一次枚举全部场景"的长提示，避免近百场景时分类不稳、提示词过长。
 */
export function buildExtractionPrompt(scenarioId: string): string {
  const capability = getScenarioRecipe(scenarioId)?.capability;
  const targetSpecs = capability?.targetSpecs ?? [];
  const givens = capability?.requiredGivens.join(" / ") ?? "";
  const assumptions = capability?.requiredAssumptions.join(" / ") ?? "";
  const targets = targetSpecs
    .map((t) => `    - ${t.id}（${t.label}，单位 ${t.unit}）`)
    .join("\n");
  const exampleHint = capability?.ruleHints.quantities[0];
  const exampleTarget = targetSpecs[0]?.id ?? "";
  const exampleAssumption = capability?.requiredAssumptions[0] ?? "";

  return [
    "你是高中物理题目的结构化抽取器。只做抽取，不做解题，不编造题目里没有的数据。",
    "",
    "输出必须是单个 JSON 对象，不要 Markdown 代码块，不要任何解释文字。",
    "JSON 结构：",
    "{",
    `  "scenarioKind": "${scenarioId}",`,
    `  "givens": [{ "id": "${exampleHint?.id ?? ""}", "label": "${exampleHint?.label ?? ""}", "value": 0.8, "unit": "${exampleHint?.fallbackUnit ?? "m"}",`,
    '               "rawValue": 80, "rawUnit": "cm", "sourceText": "题面原文片段" }],',
    `  "targets": [{ "id": "${exampleTarget}" }],`,
    `  "assumptions": [{ "field": "${exampleAssumption}", "value": true,`,
    '                    "reason": "题面中的依据" }],',
    '  "answerFormat": { "significantDigits": 2 },',
    '  "confidence": 0.0,',
    '  "evidence": ["原文片段"],',
    '  "warnings": []',
    "}",
    "",
    "规则：",
    `1. 本场景为 ${capability?.description ?? scenarioId}，必须抽取的已知量：${givens}；假设字段：${assumptions}。`,
    "   题面没给的量不要出现在 givens 里，交给下游提问，不要猜默认值。",
    "2. value/unit 用国际单位。若原文是 cm 等非 SI 单位，",
    "   value 填换算后的 SI 数值，rawValue/rawUnit 保留原文数值与单位。",
    "3. targets 只能从下面的词表里选，id 必须完全一致，不要自造：",
    targets,
    "4. assumptions 的 field 只能用本场景列出的字段名，value 用 true/false。",
    "5. answerFormat 只在题目明确写了“保留 N 位有效数字”“保留 N 位小数”时才给，",
    "   否则整个字段省略。",
    "6. confidence 为 0~1，表示你对本次抽取的把握；evidence 填判定依据的原文片段。",
    "7. 若同时附上题面截图：文字与图片冲突时以文字为准，图片只用于补充几何关系与图示。",
  ].join("\n");
}

/**
 * 单阶段完整提示词（调试/兼容入口）：枚举全部场景，词表来自首个场景。
 * 产品默认走两阶段；此函数保留供既有测试与外部集成使用。
 */
export function buildSystemPrompt(): string {
  const ids = [...SUPPORTED_SCENARIOS];
  const primaryId = ids[0];
  const requirement = primaryId ? requirementOf(primaryId) : { givens: [], targets: [], assumptions: [] };
  const targetSpecs = primaryId ? targetSpecsOf(primaryId) : [];

  const scenarioLines = ids
    .map((id) => {
      const capability = getScenarioRecipe(id)?.capability;
      return capability
        ? `    - ${id}（${capability.description}；必抽已知量：${capability.requiredGivens.join(" / ")}；问项：${capability.requiredTargets.join(" / ")}）`
        : `    - ${id}`;
    })
    .join("\n");
  const targets = targetSpecs
    .map((t) => `    - ${t.id}（${t.label}，单位 ${t.unit}）`)
    .join("\n");
  const givens = requirement.givens.join(" / ");
  const assumptions = requirement.assumptions.join(" / ");
  const primary = primaryId ? getScenarioRecipe(primaryId) : undefined;
  const exampleHint = primary?.capability.ruleHints.quantities[0];
  const exampleTarget = targetSpecs[0]?.id ?? "";
  const exampleAssumption = requirement.assumptions[0] ?? "";

  return [
    "你是高中物理题目的结构化抽取器。只做抽取，不做解题，不编造题目里没有的数据。",
    "",
    "输出必须是单个 JSON 对象，不要 Markdown 代码块，不要任何解释文字。",
    "JSON 结构：",
    "{",
    `  "scenarioKind": "${ids.join('" | "')}",`,
    `  "givens": [{ "id": "${exampleHint?.id ?? ""}", "label": "${exampleHint?.label ?? ""}", "value": 0.8, "unit": "${exampleHint?.fallbackUnit ?? "m"}",`,
    '               "rawValue": 80, "rawUnit": "cm", "sourceText": "题面原文片段" }],',
    `  "targets": [{ "id": "${exampleTarget}" }],`,
    `  "assumptions": [{ "field": "${exampleAssumption}", "value": true,`,
    '                    "reason": "题面中的依据" }],',
    '  "answerFormat": { "significantDigits": 2 },',
    '  "confidence": 0.0,',
    '  "evidence": ["原文片段"],',
    '  "warnings": []',
    "}",
    "",
    "规则：",
    "1. 已支持的场景如下，scenarioKind 必须逐字照抄，不要自造：",
    scenarioLines,
    `2. 以 ${primary?.capability.description ?? "首个场景"} 为例，必须抽取的已知量：${givens}；假设字段：${assumptions}。`,
    "   题面没给的量不要出现在 givens 里，交给下游提问，不要猜默认值。",
    "3. value/unit 用国际单位（m、m/s、m/s^2）。若原文是 cm 等非 SI 单位，",
    "   value 填换算后的 SI 数值，rawValue/rawUnit 保留原文数值与单位。",
    "4. targets 只能从下面的词表里选，id 必须完全一致，不要自造：",
    targets,
    "5. assumptions 的 field 只能用场景列出的字段名，value 用 true/false。",
    "6. answerFormat 只在题目明确写了“保留 N 位有效数字”“保留 N 位小数”时才给，",
    "   否则整个字段省略。",
    "7. confidence 为 0~1，表示你对本次抽取的把握；evidence 填判定依据的原文片段。",
    "8. 若题目不属于上述场景，scenarioKind 填你判断的类型，givens 可以留空数组；下游会报不支持。",
    "9. 若同时附上题面截图：文字与图片冲突时以文字为准，图片只用于补充几何关系与图示。",
  ].join("\n");
}

/** 分类阶段输出：兼容完整 extraction payload（旧 mock / 单阶段模型输出）。 */
function scenarioKindOf(raw: string): string {
  const payload = extractJsonObject(raw);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new ProblemParseError("场景分类结果不是 JSON 对象", "parse_failed");
  }
  const kind = (payload as Record<string, unknown>).scenarioKind;
  if (typeof kind !== "string" || !kind.trim()) {
    throw new ProblemParseError("场景分类结果缺少 scenarioKind", "parse_failed");
  }
  if (!(SUPPORTED_SCENARIOS as readonly string[]).includes(kind)) {
    throw new ProblemParseError(
      `当前不支持场景 ${kind}，已支持：${SUPPORTED_SCENARIOS.join("、")}`,
      "unsupported_scenario",
    );
  }
  return kind;
}

/** 从模型输出里抠出 JSON 对象：容忍 ```json 围栏与前后解释文字 */
export function extractJsonObject(raw: string): unknown {
  const text = raw.trim();

  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidate = fenced ? fenced[1].trim() : text;

  const start = candidate.indexOf("{");
  if (start < 0) {
    throw new ProblemParseError("模型输出中没有 JSON 对象", "parse_failed");
  }

  // 从左花括号开始做括号配对，跳过字符串内的括号
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < candidate.length; i += 1) {
    const char = candidate[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        const slice = candidate.slice(start, i + 1);
        try {
          return JSON.parse(slice);
        } catch (error) {
          throw new ProblemParseError(
            `模型输出的 JSON 无法解析：${error instanceof Error ? error.message : String(error)}`,
            "parse_failed",
          );
        }
      }
    }
  }

  throw new ProblemParseError("模型输出的 JSON 不完整", "parse_failed");
}

function asRecord(value: unknown, where: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ProblemParseError(`${where} 必须是对象`, "parse_failed");
  }
  return value as Record<string, unknown>;
}

function asString(value: unknown, where: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new ProblemParseError(`${where} 必须是非空字符串`, "parse_failed");
  }
  return value.trim();
}

function asFiniteNumber(value: unknown, where: string): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) {
    throw new ProblemParseError(`${where} 必须是数字`, "parse_failed");
  }
  return num;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

/** 已知量的单位默认值：从注册表派生，模型没给 unit 时按参数语义兜底 */
const GIVEN_FALLBACK_UNITS: Record<string, SIUnit> = Object.fromEntries(
  allQuantityHints().map((hint) => [hint.id, hint.fallbackUnit]),
);

function parseGiven(raw: unknown, index: number): Quantity {
  const where = `givens[${index}]`;
  const record = asRecord(raw, where);
  const id = asString(record.id, `${where}.id`);
  const fallback = GIVEN_FALLBACK_UNITS[id];
  if (!fallback) {
    throw new ProblemParseError(
      `${where}.id = "${id}" 不是本场景认识的已知量`,
      "parse_failed",
    );
  }

  const rawUnit = cleanUnit(
    typeof record.rawUnit === "string" ? record.rawUnit : undefined,
  );
  const unitText =
    typeof record.unit === "string" ? record.unit : rawUnit;

  // 优先用原文数值 + 原文单位做确定性换算，其次才信任模型给的 SI 值
  let siValue: number;
  let siUnit: SIUnit;
  let rawValue: number;
  if (record.rawValue !== undefined && rawUnit) {
    rawValue = asFiniteNumber(record.rawValue, `${where}.rawValue`);
    const normalized = normalizeUnit(rawValue, rawUnit, fallback);
    siValue = normalized.value;
    siUnit = normalized.unit;
  } else {
    const given = asFiniteNumber(record.value, `${where}.value`);
    const normalized = normalizeUnit(given, unitText, fallback);
    siValue = normalized.recognized ? normalized.value : given;
    siUnit = normalized.recognized ? normalized.unit : fallback;
    rawValue = siValue;
  }

  return {
    id,
    label:
      typeof record.label === "string" && record.label.trim()
        ? record.label.trim()
        : id,
    value: siValue,
    unit: siUnit,
    rawValue,
    rawUnit: rawUnit ?? siUnit,
    sourceType: "explicit",
    sourceText:
      typeof record.sourceText === "string" ? record.sourceText : "LLM 抽取",
    confidence: 1,
  };
}

function parseTarget(value: unknown, scenario: string, index: number): TargetIR {
  const where = `targets[${index}]`;
  const record = asRecord(value, where);
  const id = asString(record.id, `${where}.id`);

  const spec = targetSpecsOf(scenario).find((item) => item.id === id);
  if (!spec) {
    throw new ProblemParseError(
      `${where}.id = "${id}" 不在问项词表内`,
      "parse_failed",
    );
  }
  // 标签与单位一律以词表为准，避免模型把单位写错导致下游换算失败
  return { id: spec.id, label: spec.label, unit: spec.unit };
}

function parseAssumption(value: unknown, index: number): AssumptionIR {
  const where = `assumptions[${index}]`;
  const record = asRecord(value, where);
  return {
    field: asString(record.field, `${where}.field`),
    value:
      typeof record.value === "number" || typeof record.value === "boolean"
        ? record.value
        : String(record.value ?? ""),
    reason:
      typeof record.reason === "string" ? record.reason : "模型抽取",
    sourceType: "inferred",
  };
}

/** 把模型 JSON 转成受控的 ProblemExtraction；任何越界都抛 ProblemParseError */
export function toExtraction(payload: unknown, rawText: string): ProblemExtraction {
  const record = asRecord(payload, "模型输出");

  const scenarioKind = asString(record.scenarioKind, "scenarioKind");
  if (!(SUPPORTED_SCENARIOS as readonly string[]).includes(scenarioKind)) {
    throw new ProblemParseError(
      `当前不支持场景 ${scenarioKind}，已支持：${SUPPORTED_SCENARIOS.join("、")}`,
      "unsupported_scenario",
    );
  }

  const givensRaw = record.givens;
  if (!Array.isArray(givensRaw) || givensRaw.length === 0) {
    throw new ProblemParseError("模型未抽取到任何已知量", "no_parameters");
  }
  const givens = givensRaw.map(parseGiven);

  const targetsRaw = Array.isArray(record.targets) ? record.targets : [];
  const targets = targetsRaw.map((item, index) =>
    parseTarget(item, scenarioKind, index),
  );

  const assumptionsRaw = Array.isArray(record.assumptions)
    ? record.assumptions
    : [];
  const assumptions = assumptionsRaw.map(parseAssumption);

  let answerFormat: ProblemExtraction["answerFormat"];
  if (record.answerFormat !== undefined && record.answerFormat !== null) {
    const format = asRecord(record.answerFormat, "answerFormat");
    const significantDigits =
      format.significantDigits === undefined
        ? undefined
        : asFiniteNumber(format.significantDigits, "answerFormat.significantDigits");
    const decimalPlaces =
      format.decimalPlaces === undefined
        ? undefined
        : asFiniteNumber(format.decimalPlaces, "answerFormat.decimalPlaces");
    if (significantDigits !== undefined || decimalPlaces !== undefined) {
      answerFormat = {
        ...(significantDigits !== undefined ? { significantDigits } : {}),
        ...(decimalPlaces !== undefined ? { decimalPlaces } : {}),
      };
    }
  }

  const warnings = asStringArray(record.warnings);
  if (targets.length === 0) warnings.push("模型未识别出问项");

  const confidenceRaw =
    record.confidence === undefined ? 0.7 : asFiniteNumber(record.confidence, "confidence");

  return {
    scenarioKind,
    givens,
    targets,
    assumptions,
    answerFormat,
    confidence: Math.min(1, Math.max(0, confidenceRaw)),
    evidence: asStringArray(record.evidence),
    warnings,
    parser: "llm",
  };
}

export class LlmProblemParser implements ProblemParser {
  readonly kind = "llm" as const;

  constructor(private readonly options: LlmParserOptions) {}

  async parse(request: ParseRequest): Promise<ProblemIR> {
    const text = request.text?.trim();
    if (!text && !(request.images && request.images.length > 0)) {
      throw new ProblemParseError("题面文本与图片均为空", "invalid_text");
    }

    // 图片一律校验，避免把任意字符串（如文件路径）发给模型
    const images = request.images ?? [];
    for (const image of images) {
      if (!isImageDataUrl(image)) {
        throw new ProblemParseError(
          "图片必须是 data:image/...;base64,... 格式",
          "invalid_text",
        );
      }
    }

    // text 为空字符串时也要兜底（?? 只挡 undefined/null）
    const requestOf = (system: string): LlmRequest => ({
      system,
      user: text || "请从图片中抽取题面信息",
      ...(images.length > 0 ? { images } : {}),
    });
    const call = (system: string): Promise<string> =>
      this.options.transport(requestOf(system));

    let extraction: ProblemExtraction;
    if (this.options.systemPrompt !== undefined) {
      const raw = await call(this.options.systemPrompt);
      extraction = toExtraction(extractJsonObject(raw), text);
    } else if (this.options.twoStage === false) {
      const raw = await call(buildSystemPrompt());
      extraction = toExtraction(extractJsonObject(raw), text);
    } else {
      // 阶段一：短提示只判场景；阶段二：只加载该 recipe 的词表与契约。
      const scenarioKind = scenarioKindOf(await call(buildClassificationPrompt()));
      const raw = await call(buildExtractionPrompt(scenarioKind));
      extraction = toExtraction(extractJsonObject(raw), text);
    }

    try {
      return assembleProblemIR(request, extraction);
    } catch (error) {
      throw new ProblemParseError(
        `装配场景失败：${error instanceof Error ? error.message : String(error)}`,
        "parse_failed",
      );
    }
  }
}
