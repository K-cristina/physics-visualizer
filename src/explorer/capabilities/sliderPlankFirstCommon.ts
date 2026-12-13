/**
 * 能力适配器：把现有 PHYS-SLIDER-PLANK-001 解析 Solver 接入统一契约。
 *
 * 关键约束：本文件只 **调用** src/slider-plank/ 的公开函数，不修改、不复制其实现。
 * 参数锁死（m=1、M=2、μk=0.3、g=9.8、木板初速 0）来自既有
 * validateSliderPlankConfig，属于能力的真实适用边界，必须如实声明，
 * 不得在适配器里绕过校验去“扩展”能力。
 */

import { deriveSliderPlank, stateAt, checkConservation } from "../../slider-plank/solver.js";
import { locateFirstCommonVelocity } from "../../slider-plank/events.js";
import { validateSliderPlankConfig } from "../../slider-plank/config.js";
import type { SliderPlankConfig } from "../../slider-plank/types.js";
import type {
  ApplicabilityRule,
  CapabilityDefinition,
  CapabilitySolveOutcome,
  DerivedItem,
  InvariantCheck,
  ProblemSpec,
  SolveResult,
} from "../contracts.js";

export const SLIDER_PLANK_CAPABILITY_ID = "CAP-MECH03-TWO-BODY-COMMON-VELOCITY-001";

const MODEL_VERSION = "slider-plank-relative-motion-analytic-v1";

/** 与 src/slider-plank/config.ts 的 validateSliderPlankConfig 逐项对应。 */
const APPLICABILITY: ApplicabilityRule[] = [
  { key: "blockMassKg", equals: 1, label: "滑块质量固定为 1 kg" },
  { key: "plankMassKg", equals: 2, label: "木板质量固定为 2 kg" },
  { key: "kineticFrictionCoefficient", equals: 0.3, label: "动摩擦因数固定为 0.3" },
  { key: "gravityMS2", equals: 9.8, label: "重力加速度固定为 9.8 m/s²" },
  { key: "initialPlankVelocityMS", equals: 0, label: "木板初速度固定为 0" },
  { key: "initialBlockVelocityMS", min: 0, max: 10, label: "滑块初速度范围 0–10 m/s，步长 0.1" },
];

const EXCLUDED = [
  "存在第二个滑块或第三个物体",
  "木板初速度不为 0（对向或同向初速）",
  "存在外力、弹簧、绳或滑轮",
  "接触面倾斜或存在第二接触面",
  "需要求共速之后的后续运动（本能力止于首次共速）",
];

function quantityValue(spec: ProblemSpec, key: string): number | null {
  const quantity = spec.quantities.find((item) => item.key === key);
  if (!quantity || !Number.isFinite(quantity.value)) return null;
  return quantity.value;
}

function sampleSeries(
  config: SliderPlankConfig,
  durationS: number,
  samples = 121,
): SolveResult["series"] {
  const points = (pick: (t: number) => number) =>
    Array.from({ length: samples }, (_, index) => {
      const timeS = durationS === 0 ? 0 : (durationS * index) / (samples - 1);
      return { timeS, value: pick(timeS) };
    });

  return [
    {
      seriesId: "blockVelocity",
      label: "滑块速度 v₁",
      unit: "m/s",
      points: points((t) => stateAt(config, t).blockVelocityMS),
    },
    {
      seriesId: "plankVelocity",
      label: "木板速度 v₂",
      unit: "m/s",
      points: points((t) => stateAt(config, t).plankVelocityMS),
    },
    {
      seriesId: "relativeDisplacement",
      label: "相对位移 Δs",
      unit: "m",
      points: points((t) => stateAt(config, t).relativePositionM),
    },
  ];
}

function buildDerived(config: SliderPlankConfig): DerivedItem[] {
  const derived = deriveSliderPlank(config);
  return [
    {
      key: "frictionForceN",
      symbol: "f",
      label: "滑动摩擦力",
      value: derived.frictionForceN,
      unit: "N",
      exact: true,
    },
    {
      key: "commonTimeS",
      symbol: "t_c",
      label: "首次共速时刻",
      value: derived.commonTimeS,
      unit: "s",
      exact: true,
    },
    {
      key: "commonVelocityMS",
      symbol: "v_共",
      label: "共同速度",
      value: derived.commonVelocityMS,
      unit: "m/s",
      exact: true,
    },
    {
      key: "relativeDisplacementM",
      symbol: "Δs",
      label: "相对滑动距离",
      value: derived.relativeDisplacementM,
      unit: "m",
      exact: true,
    },
    {
      key: "energyDissipatedJ",
      symbol: "Q",
      label: "摩擦生热",
      value: derived.energyDissipatedJ,
      unit: "J",
      exact: true,
    },
  ];
}

function buildInvariants(config: SliderPlankConfig): InvariantCheck[] {
  const conservation = checkConservation(config);
  return [
    {
      checkId: "momentum",
      label: "动量守恒",
      error: conservation.momentumError,
      tolerance: 1e-9,
      passed: conservation.momentumError <= 1e-9,
    },
    {
      checkId: "energy",
      label: "机械能减少量 = 摩擦生热",
      error: conservation.energyError,
      tolerance: 1e-9,
      passed: conservation.energyError <= 1e-9,
    },
  ];
}

export function buildSliderPlankCapability(): CapabilityDefinition {
  return {
    capabilityId: SLIDER_PLANK_CAPABILITY_ID,
    mechanismId: "MECH-03",
    label: "滑块—木板首次共速",
    modelVersion: MODEL_VERSION,
    solverKind: "analytic",
    // 既有 Solver 有完整单元测试与浏览器验收，但参数锁死、且无独立物理审查记录。
    implementationStatus: "solver_verified",
    applicability: APPLICABILITY,
    excludedConditions: EXCLUDED,
    testEvidenceRefs: [
      "tests/sliderPlankSolver.test.ts",
      "tests/sliderPlankViewModel.test.ts",
      "tests/e2e/sliderPlankWorkbench.spec.mjs",
    ],
    independentReviewRef: null,
    templateId: "TPL-TWO-BODY-TIMELINE-001",
    sceneRendererId: "SCN-TWO-BODY-HORIZONTAL-001",
    solve(spec: ProblemSpec): CapabilitySolveOutcome {
      const blocking = spec.ambiguities.filter((item) => item.blocking);
      if (blocking.length > 0) {
        return {
          status: "rejected",
          reasonCode: "BLOCKING_AMBIGUITY",
          explanation: `存在阻断型歧义，不能进入确定性求解：${blocking
            .map((item) => item.description)
            .join("；")}`,
          blockingFields: blocking.map((item) => item.ambiguityId),
        };
      }

      const blockMassKg = quantityValue(spec, "blockMassKg");
      const plankMassKg = quantityValue(spec, "plankMassKg");
      const kineticFrictionCoefficient = quantityValue(spec, "kineticFrictionCoefficient");
      const gravityMS2 = quantityValue(spec, "gravityMS2");
      const initialBlockVelocityMS = quantityValue(spec, "initialBlockVelocityMS");
      const initialPlankVelocityMS = quantityValue(spec, "initialPlankVelocityMS");

      const missing = [
        ["blockMassKg", blockMassKg],
        ["plankMassKg", plankMassKg],
        ["kineticFrictionCoefficient", kineticFrictionCoefficient],
        ["gravityMS2", gravityMS2],
        ["initialBlockVelocityMS", initialBlockVelocityMS],
        ["initialPlankVelocityMS", initialPlankVelocityMS],
      ]
        .filter(([, value]) => value === null)
        .map(([key]) => String(key));

      if (missing.length > 0) {
        return {
          status: "rejected",
          reasonCode: "MISSING_QUANTITY",
          explanation: `缺少必需条件：${missing.join("、")}；不能进入求解。`,
          blockingFields: missing,
        };
      }

      const config: SliderPlankConfig = {
        blockMassKg: blockMassKg as number,
        plankMassKg: plankMassKg as number,
        kineticFrictionCoefficient: kineticFrictionCoefficient as number,
        gravityMS2: gravityMS2 as number,
        initialBlockVelocityMS: initialBlockVelocityMS as number,
        initialBlockPositionM: quantityValue(spec, "initialBlockPositionM") ?? 0,
        initialPlankPositionM: quantityValue(spec, "initialPlankPositionM") ?? 0,
        initialPlankVelocityMS: initialPlankVelocityMS as number,
        startTimeS: 0,
        sampleIntervalS: 1 / 60,
      };

      // 现有 Solver 自带参数锁死校验；不通过即说明题目超出本能力适用域。
      try {
        validateSliderPlankConfig(config);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          status: "rejected",
          reasonCode: "OUT_OF_APPLICABILITY",
          explanation: `题目超出本能力适用条件：${message}`,
          blockingFields: [],
        };
      }

      const derived = deriveSliderPlank(config);
      if (!Number.isFinite(derived.commonTimeS) || derived.commonTimeS < 0) {
        return {
          status: "rejected",
          reasonCode: "SOLVE_FAILED",
          explanation: "求解得到的共速时刻非有限非负值，结果不可用。",
          blockingFields: [],
        };
      }

      const event = locateFirstCommonVelocity(config);
      const events = event
        ? [
            {
              eventId: event.id,
              type: event.type,
              label: "首次共速",
              timeS: event.timeS,
              readouts: [
                { symbol: "v_共", value: event.velocityMS, unit: "m/s" },
                { symbol: "Δs", value: event.relativeDisplacementM, unit: "m" },
              ],
            },
          ]
        : [];

      const result: SolveResult = {
        capabilityId: SLIDER_PLANK_CAPABILITY_ID,
        modelVersion: MODEL_VERSION,
        durationS: derived.commonTimeS,
        events,
        derived: buildDerived(config),
        invariants: buildInvariants(config),
        series: sampleSeries(config, derived.commonTimeS),
        sceneStateAt(timeS: number) {
          const state = stateAt(config, timeS);
          return {
            blockPositionM: state.blockPositionM,
            blockVelocityMS: state.blockVelocityMS,
            blockAccelerationMS2: state.blockAccelerationMS2,
            plankPositionM: state.plankPositionM,
            plankVelocityMS: state.plankVelocityMS,
            plankAccelerationMS2: state.plankAccelerationMS2,
            relativePositionM: state.relativePositionM,
            relativeVelocityMS: state.relativeVelocityMS,
            frictionMagnitudeN: state.frictionMagnitudeN,
            stage: state.stage,
          };
        },
      };

      return { status: "solved", result };
    },
  };
}
