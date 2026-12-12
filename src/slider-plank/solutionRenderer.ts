import { renderFormula } from "../friction/mathRenderer.js";
import type { MathFormula } from "../friction/types.js";
import type { SliderPlankTeachingViewModel } from "./types.js";

function formula(id: string, source: string, text: string, mode: "inline" | "display" = "display"): MathFormula {
  return { id, source, mode, accessibleText: text };
}

function n(value: number): string {
  return Number(value.toFixed(6)).toString();
}

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

interface Step {
  id: string;
  title: string;
  status: "prerequisite" | "focus" | "established" | "upcoming";
  conclusion: string;
  explanation: string;
  formulas: MathFormula[];
}

function buildSteps(vm: SliderPlankTeachingViewModel): Step[] {
  const p = vm.parameters;
  const d = vm.derived;
  const v0 = p.initialBlockVelocityMS;
  const initial = vm.isInitialCommon;
  const atEnd = vm.isAtFirstCommon || initial;
  const statusFor = (index: number): Step["status"] => {
    if (initial) return index === 0 ? "focus" : "established";
    if (atEnd) return index >= 3 ? "focus" : "established";
    return index <= 1 ? "established" : index === 2 ? "focus" : "upcoming";
  };

  const steps: Step[] = [
    {
      id: "S1",
      title: "系统与方向约定",
      status: statusFor(0),
      conclusion: `取滑块初速度方向为正；滑块 m=${n(p.blockMassKg)} kg，木板 M=${n(p.plankMassKg)} kg，地面光滑。`,
      explanation: "木板初速度为 0；本案例只模拟到首次共速。",
      formulas: [
        formula("sp-s1-init", String.raw`v_0 = ${n(v0)} \mathrm{m/s},\quad V_0 = 0`, `v0=${n(v0)} m/s，V0=0`),
      ],
    },
    {
      id: "S2",
      title: "相对滑动与摩擦",
      status: statusFor(1),
      conclusion: `滑块相对木板向右滑动，动摩擦力大小 ${n(d.frictionForceN)} N；滑块受力向左，木板受力向右。`,
      explanation: "摩擦力由 μk·m·g 给出，不是拉力随时间增长的摩擦力模型。",
      formulas: [
        formula(
          "sp-s2-force",
          String.raw`f_k = \mu_k m g = ${n(d.frictionForceN)} \mathrm{N}`,
          `fk=${n(d.frictionForceN)} N`,
        ),
      ],
    },
    {
      id: "S3",
      title: "双物体加速度",
      status: statusFor(2),
      conclusion: `滑块加速度 ${n(d.blockAccelerationMS2)} m/s²，木板加速度 ${n(d.plankAccelerationMS2)} m/s²。`,
      explanation: "分别对每个物体用牛顿第二定律；相对加速度等于两者之差。",
      formulas: [
        formula(
          "sp-s3-a",
          String.raw`a_m = -\mu_k g = ${n(d.blockAccelerationMS2)},\quad a_M = \frac{\mu_k m g}{M} = ${n(d.plankAccelerationMS2)} \mathrm{m/s^2}`,
          `am=${n(d.blockAccelerationMS2)} m/s²，aM=${n(d.plankAccelerationMS2)} m/s²`,
        ),
      ],
    },
    {
      id: "S4",
      title: "首次共速",
      status: statusFor(3),
      conclusion: initial
        ? "v0=0，滑块与木板初始已共速，tc=0，不生成滑动事件。"
        : `首次共速时间 ${n(d.commonTimeS)} s，共速速度 ${n(d.commonVelocityMS)} m/s。`,
      explanation: "令 v_m(t)=V_M(t)，或令相对速度降为零；共速后本案例停止推进。",
      formulas: [
        formula(
          "sp-s4-tc",
          String.raw`t_c = \frac{M v_0}{\mu_k g (M+m)} = ${n(d.commonTimeS)} \mathrm{s}`,
          `tc=${n(d.commonTimeS)} s`,
        ),
        formula(
          "sp-s4-vc",
          String.raw`v_c = \frac{m v_0}{M+m} = ${n(d.commonVelocityMS)} \mathrm{m/s}`,
          `vc=${n(d.commonVelocityMS)} m/s`,
        ),
      ],
    },
    {
      id: "S5",
      title: "相对位移与守恒",
      status: statusFor(4),
      conclusion: `滑块相对木板位移 ${n(d.relativeDisplacementM)} m；动量守恒，机械能减少量等于摩擦耗散功。`,
      explanation: "相对位移不是滑块对地位移；对地位移分别为块与板两条曲线。",
      formulas: [
        formula(
          "sp-s5-srel",
          String.raw`s_{rel} = \frac{M v_0^2}{2\mu_k g(M+m)} = ${n(d.relativeDisplacementM)} \mathrm{m}`,
          `s_rel=${n(d.relativeDisplacementM)} m`,
        ),
      ],
    },
  ];
  return steps;
}

export function renderSliderPlankSolution(vm: SliderPlankTeachingViewModel): string {
  const steps = buildSteps(vm)
    .map((step, index) => {
      const formulas = step.formulas
        .map((entry) => `<li>${renderFormula(entry).html}</li>`)
        .join("");
      return `<li class="solution-step solution-step--${step.status}" data-step="${index + 1}" data-status="${step.status}">
        <div class="solution-step__head">
          <span class="solution-step__order">${index + 1}</span>
          <h4 class="solution-step__title">${esc(step.title)}</h4>
          <span class="solution-step__status">${{ prerequisite: "前置分析", focus: "当前步骤", established: "已建立", upcoming: "后续分析" }[step.status]}</span>
        </div>
        <p class="solution-step__conclusion">${esc(step.conclusion)}</p>
        <ul class="solution-step__formulas">${formulas}</ul>
        <p class="solution-step__explanation">${esc(step.explanation)}</p>
      </li>`;
    })
    .join("");
  return `<section class="solution-panel" id="sliderPlankSolutionPanel" aria-label="规范解题过程">
    <header class="solution-panel__header"><h3>规范解题过程（相对运动五步）</h3></header>
    <ol class="solution-step-list">${steps}</ol>
  </section>`;
}
