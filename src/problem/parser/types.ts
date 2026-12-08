import type { ParserKind, ProblemIR } from "../types.js";

/** 一次解析请求。images 为后续图片输入预留，规则版不使用。 */
export interface ParseRequest {
  questionId: string;
  text: string;
  images?: string[];
}

/**
 * 可替换的题面解析器接口。
 * 规则版与后续 LLM 版实现同一接口，下游只消费 ProblemIR。
 */
export interface ProblemParser {
  readonly kind: ParserKind;
  parse(request: ParseRequest): Promise<ProblemIR>;
}

export class ProblemParseError extends Error {
  constructor(
    message: string,
    public readonly reason:
      | "unsupported_scenario"
      | "no_parameters"
      | "invalid_text"
      | "parse_failed",
  ) {
    super(message);
    this.name = "ProblemParseError";
  }
}
