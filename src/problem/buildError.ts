/** ProblemIR → ModelSceneConfig 构建期错误 */
export class ProblemBuildError extends Error {
  constructor(
    message: string,
    public readonly reason:
      | "unsupported_scenario"
      | "missing_parameter"
      | "invalid_geometry",
  ) {
    super(message);
    this.name = "ProblemBuildError";
  }
}
