/** ProblemIR → ModelSceneConfig 构建期错误 */
export class ProblemBuildError extends Error {
  constructor(
    message: string,
    public readonly reason:
      | "unsupported_scenario"
      | "missing_parameter"
      | "invalid_geometry"
      // B2-03 INC-01：输出映射与力类型不被支持时，不能用 invalid_geometry 掩盖。
      | "unsupported_target"
      | "unsupported_force"
      | "unsupported_event",
  ) {
    super(message);
    this.name = "ProblemBuildError";
  }
}
