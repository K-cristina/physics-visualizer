/**
 * 解析器回退链
 *
 * LLM 解析更灵活，但会失败（网络、限流、输出不合规）。
 * 规则版虽只覆盖水平抛体，却是确定性的。链式组合让页面在
 * "AI 优先、规则兜底"之间取得可用性，并把每次尝试的原因暴露出来。
 */
import type { ParserKind, ProblemIR } from "../types.js";
import { ProblemParseError, type ParseRequest, type ProblemParser } from "./types.js";

export interface ChainAttempt {
  parser: ParserKind;
  ok: boolean;
  reason?: ProblemParseError["reason"] | "unknown";
  message?: string;
}

export interface ChainOutcome {
  ir: ProblemIR;
  /** 实际产出结果的那一个解析器 */
  used: ParserKind;
  attempts: ChainAttempt[];
}

export class ParserChain implements ProblemParser {
  readonly kind: ParserKind;

  constructor(private readonly parsers: readonly ProblemParser[]) {
    if (parsers.length === 0) throw new Error("解析器链不能为空");
    this.kind = parsers[0].kind;
  }

  /** 依次尝试，返回首个成功结果与全部尝试记录 */
  async parseWithReport(request: ParseRequest): Promise<ChainOutcome> {
    const attempts: ChainAttempt[] = [];

    for (const parser of this.parsers) {
      try {
        const ir = await parser.parse(request);
        attempts.push({ parser: parser.kind, ok: true });
        return { ir, used: parser.kind, attempts };
      } catch (error) {
        if (error instanceof ProblemParseError) {
          attempts.push({
            parser: parser.kind,
            ok: false,
            reason: error.reason,
            message: error.message,
          });
          continue;
        }
        attempts.push({
          parser: parser.kind,
          ok: false,
          reason: "unknown",
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    const detail = attempts
      .map((item) => `${item.parser}：${item.message ?? item.reason}`)
      .join("；");
    throw new ProblemParseError(`所有解析器均失败（${detail}）`, "parse_failed");
  }

  async parse(request: ParseRequest): Promise<ProblemIR> {
    return (await this.parseWithReport(request)).ir;
  }
}
