import katex from "katex";
import { buildProblemSpec, renderExplorerHtml, runExplorer } from "./spike.js";
import type { PhotoIntake } from "./spike.js";

/**
 * 架构验证页入口：只做装配，不含物理计算。
 * 该页面用于目视核对“照片输入 → ProblemSpec → 能力路由 → 求解 → ViewModel → HTML”这条链路。
 */

const DEMO_INTAKE: PhotoIntake = {
  intakeId: "WQ-DEMO-01",
  statementText:
    "质量 1 kg 的滑块以 5 m/s 的初速度滑上静止在光滑水平面上、质量 2 kg 的木板，滑块与木板间的动摩擦因数为 0.3，g 取 9.8 m/s²。求两者首次达到共同速度的时刻与共同速度。",
  mechanismId: "MECH-03",
  quantities: [
    {
      key: "blockMassKg",
      symbol: "m",
      value: 1,
      unit: "kg",
      evidence: { evidenceId: "EV-1", sourceType: "ocr", description: "题干“质量 1 kg 的滑块”" },
    },
    {
      key: "plankMassKg",
      symbol: "M",
      value: 2,
      unit: "kg",
      evidence: { evidenceId: "EV-2", sourceType: "ocr", description: "题干“质量 2 kg 的木板”" },
    },
    {
      key: "kineticFrictionCoefficient",
      symbol: "\\mu",
      value: 0.3,
      unit: "",
      evidence: { evidenceId: "EV-3", sourceType: "formula_recognition", description: "题干“动摩擦因数为 0.3”" },
    },
    {
      key: "gravityMS2",
      symbol: "g",
      value: 9.8,
      unit: "m/s^2",
      evidence: { evidenceId: "EV-4", sourceType: "model_inference", description: "题干给出 g 取 9.8 m/s²" },
    },
    {
      key: "initialBlockVelocityMS",
      symbol: "v_0",
      value: 5,
      unit: "m/s",
      evidence: { evidenceId: "EV-5", sourceType: "ocr", description: "题干“以 5 m/s 的初速度”" },
    },
    {
      key: "initialPlankVelocityMS",
      symbol: "v_{20}",
      value: 0,
      unit: "m/s",
      evidence: { evidenceId: "EV-6", sourceType: "diagram_interpretation", description: "题干“静止的木板”" },
    },
  ],
  targets: [
    { key: "commonTimeS", symbol: "t_c", unit: "s", description: "首次共速时刻" },
    { key: "commonVelocityMS", symbol: "v", unit: "m/s", description: "共同速度" },
  ],
  assumptions: [{ key: "groundSmooth", label: "木板与地面间光滑", confirmed: true }],
  ambiguities: [],
  createdAt: new Date().toISOString(),
};

export function mountExplorerSpike(root: ParentNode = document): void {
  const host = root.querySelector<HTMLElement>("#explorerRoot");
  const slider = root.querySelector<HTMLInputElement>("#explorerTime");
  const output = root.querySelector<HTMLElement>("#explorerTimeOut");
  const gate = root.querySelector<HTMLElement>("#explorerGate");
  if (!host || !slider || !output || !gate) return;

  const spec = buildProblemSpec(DEMO_INTAKE);
  const initial = runExplorer(spec, 0);
  if (initial.outcome.status !== "rendered") {
    gate.textContent = `已拒绝：${initial.outcome.reasonCode} —— ${initial.outcome.explanation}`;
    return;
  }

  const duration = initial.outcome.vm.durationS;
  slider.max = String(duration);
  slider.step = String(duration / 200);

  /** 公式统一走 KaTeX；渲染失败时保留 LaTeX 原文，不丢内容。 */
  const typesetFormulas = (): void => {
    const nodes = Array.from(host.querySelectorAll<HTMLElement>(".formula[data-latex]"));
    for (const node of nodes) {
      const source = node.dataset.latex ?? "";
      try {
        node.innerHTML = katex.renderToString(source, {
          throwOnError: true,
          strict: "error",
          trust: false,
          output: "htmlAndMathml",
          displayMode: false,
        });
        node.classList.add("formula--math");
      } catch {
        node.textContent = source;
      }
    }
  };

  const paint = (): void => {
    const timeS = Number(slider.value);
    const run = runExplorer(spec, timeS);
    if (run.outcome.status !== "rendered") return;
    host.innerHTML = renderExplorerHtml(run.outcome.vm);
    typesetFormulas();
    output.textContent = `${timeS.toFixed(3)} s`;
  };

  slider.addEventListener("input", paint);
  paint();
}

mountExplorerSpike();
