import { EVENT_LABELS, PHASE_LABELS, SCENE_LABELS, sig } from "./notation.js";
import { sameTime } from "./numeric.js";
import { stateAt } from "./solver.js";
import type {
  MotionVerticalPlaybackSnapshot,
  MotionVerticalResult,
  MotionVerticalTeachingViewModel,
} from "./types.js";

export function selectMotionVerticalViewModel(
  result: MotionVerticalResult,
  snapshot: MotionVerticalPlaybackSnapshot,
): MotionVerticalTeachingViewModel {
  const state = stateAt(result.config, snapshot.timeS);
  const currentEvents = result.events.filter((event) =>
    sameTime(event.timeS, state.timeS, result.derived.durationS),
  );

  const top = result.events.find((event) => event.type === "MAX_HEIGHT");
  const returned = result.events.find((event) => event.type === "RETURN_TO_INITIAL_HEIGHT");
  const ground = result.events.find((event) => event.type === "GROUND_IMPACT");
  const overlap = Boolean(
    returned && ground && sameTime(returned.timeS, ground.timeS, result.derived.durationS),
  );

  const parts =
    result.config.scene === "FREE_FALL"
      ? [
          `从 ${sig(result.config.initialHeightM)} m 静止释放`,
          `T=${sig(result.derived.durationS)} s 到达地面并终止`,
        ]
      : [
          `t=0 以 v₀=${sig(result.config.initialVelocityMS)} m/s 向上抛出`,
          top
            ? `${sig(top.timeS)} s 到达最高点，速度为零但加速度仍向下`
            : "当前场景无最高点事件",
          returned
            ? `${sig(returned.timeS)} s 再次经过初始高度${overlap ? "，并与地面到达同时发生" : ""}`
            : "未记录返回初始高度事件",
          ground ? `${sig(ground.timeS)} s 到达地面并终止` : "未记录地面事件",
        ];

  const phaseDescription = `当前阶段：${PHASE_LABELS[state.phase]}；速度 ${sig(state.velocityMS)} m/s，加速度 ${sig(state.accelerationMS2)} m/s²，加速度方向始终向下。`;

  return {
    config: result.config,
    result,
    state,
    snapshot,
    currentEvents,
    phaseDescription,
    intervalDescription: `${SCENE_LABELS[result.config.scene]}：${parts.join("；")}。`,
  };
}

export function currentEventLine(vm: MotionVerticalTeachingViewModel): string {
  if (!vm.currentEvents.length) return "当前事件：无（当前时刻未命中事件）";
  const labels = vm.currentEvents.map((event) => EVENT_LABELS[event.type]);
  if (labels.includes("返回初始高度") && labels.includes("到达地面")) {
    return "当前事件：返回初始高度并到达地面（同一终止节点）";
  }
  const unique = labels.filter((label, index, all) => all.indexOf(label) === index);
  const details = vm.currentEvents
    .map((event) => `t≈${sig(event.timeS)} s，y≈${sig(event.heightM)} m`)
    .join("；");
  return `当前事件：${unique.join("、")}（${details}）`;
}
