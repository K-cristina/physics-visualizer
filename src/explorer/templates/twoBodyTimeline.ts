/**
 * 教学模板：双体时间轴（TPL-TWO-BODY-TIMELINE-001）。
 *
 * 模板只依赖 SolveResult 的统一查询面，不认识 SliderPlank 任何类型。
 * 换一个能力（只要它能产出同样形状的 series/derived/sceneState），
 * 本模板无需改动即可渲染 —— 这是“不再为每道题单独写一套管线”的关键。
 */

import type {
  ChartSpec,
  PlaybackSnapshot,
  Readout,
  SolveResult,
  SolutionStep,
  TeachingTemplate,
  TeachingViewModel,
} from "../contracts.js";

export const TWO_BODY_TEMPLATE_ID = "TPL-TWO-BODY-TIMELINE-001";
export const TWO_BODY_SCENE_RENDERER_ID = "SCN-TWO-BODY-HORIZONTAL-001";

function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs !== 0 && (abs < 0.01 || abs >= 10000)) return value.toExponential(2);
  return value.toFixed(digits).replace(/\.?0+$/, "");
}

function phaseLabelOf(sceneState: Record<string, number | string>): string {
  const stage = sceneState.stage;
  if (stage === "sliding") return "相对滑动，滑块减速、木板加速";
  if (stage === "common") return "已达共同速度，相对静止";
  if (stage === "initial-common") return "初始即共速，无相对滑动";
  return "阶段未知";
}

function buildReadouts(
  result: SolveResult,
  sceneState: Record<string, number | string>,
  timeS: number,
): Readout[] {
  const blockV = Number(sceneState.blockVelocityMS ?? 0);
  const plankV = Number(sceneState.plankVelocityMS ?? 0);
  return [
    {
      key: "time",
      symbol: "t",
      label: "时刻",
      valueText: fmt(timeS),
      unit: "s",
      tone: "neutral",
    },
    {
      key: "blockVelocity",
      symbol: "v_1",
      label: "滑块速度",
      valueText: fmt(blockV),
      unit: "m/s",
      tone: "velocity",
    },
    {
      key: "plankVelocity",
      symbol: "v_2",
      label: "木板速度",
      valueText: fmt(plankV),
      unit: "m/s",
      tone: "velocity",
    },
    {
      key: "relativeVelocity",
      symbol: "v_1-v_2",
      label: "相对速度",
      valueText: fmt(blockV - plankV),
      unit: "m/s",
      tone: "velocity",
    },
    {
      key: "friction",
      symbol: "f",
      label: "摩擦力",
      valueText: fmt(Number(sceneState.frictionMagnitudeN ?? 0)),
      unit: "N",
      tone: "acceleration",
    },
  ];
}

function buildCharts(result: SolveResult): ChartSpec[] {
  const velocitySeries = result.series.filter(
    (item) => item.seriesId === "blockVelocity" || item.seriesId === "plankVelocity",
  );
  const relativeSeries = result.series.filter(
    (item) => item.seriesId === "relativeDisplacement",
  );
  const eventTimesS = result.events.map((event) => event.timeS);
  return [
    {
      chartId: "velocity",
      title: "v-t 速度—时间",
      yLabel: "v / (m/s)",
      series: velocitySeries.map((item) => ({ label: item.label, points: item.points })),
      eventTimesS,
    },
    {
      chartId: "relative",
      title: "Δs-t 相对位移—时间",
      yLabel: "Δs / m",
      series: relativeSeries.map((item) => ({ label: item.label, points: item.points })),
      eventTimesS,
    },
  ];
}

function buildSolutionSteps(result: SolveResult): SolutionStep[] {
  const get = (key: string): number =>
    result.derived.find((item) => item.key === key)?.value ?? 0;
  const friction = get("frictionForceN");
  const commonTime = get("commonTimeS");
  const commonVelocity = get("commonVelocityMS");
  const relativeDisplacement = get("relativeDisplacementM");
  const heat = get("energyDissipatedJ");

  return [
    {
      stepId: "object",
      title: "1. 确定研究对象与过程",
      body:
        "取滑块与木板为研究对象。木板初速度为零，滑块相对木板向右滑动，两物体之间出现滑动摩擦力；" +
        "系统在水平方向不受外力，动量守恒。过程终点是两者首次达到共同速度。",
      formulas: [],
    },
    {
      stepId: "force",
      title: "2. 受力与加速度",
      body:
        "滑块受向左的滑动摩擦力，做匀减速运动；木板受向右的滑动摩擦力，做匀加速运动。" +
        "两者摩擦力大小相等、方向相反。",
      formulas: [
        "f=\\mu m g",
        "a_1=-\\frac{f}{m}=-\\mu g",
        "a_2=\\frac{f}{M}=\\frac{\\mu m g}{M}",
      ],
    },
    {
      stepId: "momentum",
      title: "3. 用动量守恒求共同速度",
      body:
        "系统水平方向合外力为零，动量守恒。设共同速度为 v，由初态到共速列式。",
      formulas: ["m v_0=(m+M)v", "v=\\frac{m v_0}{m+M}"],
    },
    {
      stepId: "time",
      title: "4. 求共速时刻与相对位移",
      body:
        "共速时刻也可由相对运动直接得到：相对加速度为 a₁-a₂，相对初速度为 v₀，" +
        "相对速度减到零的时刻即为共速时刻。相对位移等于摩擦力做功对应的相对路程。",
      formulas: [
        "t_c=\\frac{v_0}{\\left|a_1-a_2\\right|}=\\frac{M v_0}{\\mu g (m+M)}",
        "\\Delta s=\\frac{M v_0^2}{2\\mu g (m+M)}",
      ],
    },
    {
      stepId: "energy",
      title: "5. 能量核对",
      body:
        "系统机械能的减少量等于一对滑动摩擦力做功之和，即摩擦生热 f·Δs。可用它复核上面的结果。",
      formulas: ["Q=f\\,\\Delta s=\\frac{1}{2}m v_0^2-\\frac{1}{2}(m+M)v^2"],
    },
  ];
}

export function buildTwoBodyTimelineTemplate(): TeachingTemplate {
  return {
    templateId: TWO_BODY_TEMPLATE_ID,
    label: "双体时间轴教学模板",
    capabilityIds: [],
    buildViewModel(result: SolveResult, snapshot: PlaybackSnapshot): TeachingViewModel {
      const timeS = Math.max(0, Math.min(snapshot.timeS, result.durationS));
      const sceneState = result.sceneStateAt(timeS);
      const currentEvents = result.events.filter(
        (event) => Math.abs(event.timeS - timeS) <= 1e-9,
      );
      return {
        specId: "",
        capabilityId: result.capabilityId,
        templateId: TWO_BODY_TEMPLATE_ID,
        sceneRendererId: TWO_BODY_SCENE_RENDERER_ID,
        timeS,
        durationS: result.durationS,
        playing: snapshot.playing,
        speed: snapshot.speed,
        phaseLabel: phaseLabelOf(sceneState),
        currentEvents,
        readouts: buildReadouts(result, sceneState, timeS),
        derived: result.derived,
        charts: buildCharts(result),
        solutionSteps: buildSolutionSteps(result),
        sceneState,
      };
    },
  };
}
