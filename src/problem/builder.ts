/**
 * ProblemIR → ModelSceneConfig
 *
 * Builder 现在只是薄入口：按 scenario.kind 从注册表取 recipe，由 recipe 构建。
 * 这样模型层已有的能力不会因为 Builder 里堆 if-else 而被丢掉。
 */
import type { ModelSceneConfig } from "../model/types.js";
import { ProblemBuildError } from "./buildError.js";
import { inspectBridge } from "./bridge.js";
import { getScenarioRecipe, supportedScenarioIds } from "./scenarios/registry.js";
import type { ProblemIR } from "./types.js";

export { ProblemBuildError } from "./buildError.js";

/**
 * 把已解析、已补齐参数的 ProblemIR 转成可执行场景配置。
 * 不做参数兜底：缺参直接抛 ProblemBuildError，由调用方先走补参流程。
 */
export function buildSceneConfig(ir: ProblemIR): ModelSceneConfig {
  const recipe = getScenarioRecipe(ir.scenario.kind);
  if (!recipe) {
    throw new ProblemBuildError(
      `当前 Builder 不支持场景 ${ir.scenario.kind}，已注册：${supportedScenarioIds().join("、")}`,
      "unsupported_scenario",
    );
  }
  const bridge = inspectBridge(ir);
  if (!bridge.ok) {
    throw new ProblemBuildError(
      `IR 声明无法翻译：${bridge.issues.join("；")}`,
      "invalid_geometry",
    );
  }
  return recipe.build(ir);
}
