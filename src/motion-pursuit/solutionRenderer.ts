import { EVENT_LABELS, math, mathHtml, sig } from "./notation.js";
import type { MotionPursuitTeachingViewModel } from "./types.js";

function step(
  order: string,
  title: string,
  status: string,
  conclusion: string,
  formulas: string[],
  explanation: string,
): string {
  return `<li class="solution-step solution-step--${status}">
    <div class="solution-step__head"><span class="solution-step__order">${order}</span><h4>${title}</h4><span class="solution-step__status">${status === "focus" ? "当前关注" : "已建立"}</span></div>
    <p class="solution-step__conclusion">${conclusion}</p>
    <div class="solution-step__formulas">${formulas.join("")}</div>
    <p class="solution-step__explanation">${explanation}</p>
  </li>`;
}

function escapeText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function currentEventText(vm: MotionPursuitTeachingViewModel): string {
  if (!vm.currentEvents.length) return "当前事件：无（当前时刻未命中事件）";
  const labels = vm.currentEvents
    .map((event) => EVENT_LABELS[event.type])
    .filter((label, index, all) => all.indexOf(label) === index);
  return `当前事件：${labels.join("、")}（t≈${sig(vm.state.timeS)} s）`;
}

export function renderMotionPursuitSolution(vm: MotionPursuitTeachingViewModel): string {
  const { config, result, state } = vm;
  const derived = result.derived;
  const meeting = result.events.filter((event) => event.type === "MEETING");
  const velocityZero = result.events.filter((event) => event.type === "RELATIVE_VELOCITY_ZERO");
  const extrema = result.events.filter(
    (event) => event.type === "DISTANCE_MINIMUM" || event.type === "DISTANCE_MAXIMUM",
  );
  const t0 = sig(config.initialTimeS);
  const t1 = sig(config.finalTimeS);
  const currentFocus = vm.currentEvents.length > 0 ? "focus" : "established";

  const relativeFormula = mathHtml(
    math(
      "mp-sol-relative-formula",
      `r(t)=x_B(t)-x_A(t)=${sig(derived.initialRelativePositionM)}+${sig(derived.initialRelativeVelocityMS)}(t-${t0})+\\frac{1}{2}(${sig(derived.relativeAccelerationMS2)})(t-${t0})^2`,
      `r(t) 等于 B 的位置减 A 的位置，初值 ${sig(derived.initialRelativePositionM)} 米，相对初速度 ${sig(derived.initialRelativeVelocityMS)} 米每秒，相对加速度 ${sig(derived.relativeAccelerationMS2)} 米每二次方秒`,
      "display",
    ),
  );
  const distanceFormula = mathHtml(
    math(
      "mp-sol-distance-formula",
      `d(t)=|r(t)|`,
      "实际距离 d(t) 等于有符号相对位置 r(t) 的绝对值",
      "display",
    ),
  );
  const meetingFormula = mathHtml(
    math(
      "mp-sol-meeting-formula",
      `${sig(derived.initialRelativePositionM)}+${sig(derived.initialRelativeVelocityMS)}(t-${t0})+\\frac{1}{2}(${sig(derived.relativeAccelerationMS2)})(t-${t0})^2=0`,
      "令相对位置为零求解相遇时刻，tau 等于 t 减 t0",
      "display",
    ),
  );
  const velocityFormula = mathHtml(
    math(
      "mp-sol-velocity-formula",
      `v_r(t)=${sig(derived.initialRelativeVelocityMS)}+(${sig(derived.relativeAccelerationMS2)})(t-${t0})`,
      "相对速度等于相对初速度加相对加速度乘时间增量",
      "display",
    ),
  );

  const meetingText = meeting.length
    ? meeting.map((event) => `${sig(event.timeS)} s（${EVENT_LABELS[event.type]}${event.boundary ? "，区间端点" : ""}）`).join("；")
    : result.continuousStates.length
      ? "全区间持续同速，按持续状态处理，不生成离散相遇事件"
      : "区间内无相遇";
  const velocityText = velocityZero.length
    ? velocityZero.map((event) => `${sig(event.timeS)} s`).join("；")
    : derived.hasConstantRelativeVelocity
      ? result.continuousStates.length
        ? "相对速度恒为零，按持续状态处理"
        : "相对速度在区间内不为零"
      : "区间内无相对速度零点";
  const extremumText = extrema.length
    ? extrema
        .map((event) => `${EVENT_LABELS[event.type]}：${sig(event.timeS)} s，d≈${sig(event.distanceM)} m`)
        .join("；")
    : "区间内无内部距离极值";

  return `<div class="solution-panel">
    <div class="solution-panel__header"><h3>规范解题过程</h3><p>当前时刻 t≈${sig(state.timeS)} s，先定相对量，再筛选事件。</p><p class="solution-panel__event" id="motionCurrentEvent">${escapeText(currentEventText(vm))}</p></div>
    <ol class="solution-step-list">
      ${step(
        "1",
        "建立相对运动模型",
        "established",
        `统一取 B 相对 A：r≈${sig(state.relativePositionM)} m，v_r≈${sig(state.relativeVelocityMS)} m/s，a_r≈${sig(state.relativeAccelerationMS2)} m/s²。`,
        [relativeFormula, distanceFormula],
        "有符号相对位置反映方向，实际距离取其绝对值；两者不能混用。",
      )}
      ${step(
        "2",
        "列相遇方程并筛选区间根",
        currentFocus,
        `相遇条件为 r=0。区间 [${t0}, ${t1}] 内结果：${escapeText(meetingText)}。`,
        [meetingFormula],
        "求根先在解析域完成，再按闭区间筛选；端点根保留并单独标记，重复根只记一次。",
      )}
      ${step(
        "3",
        "区分相对速度零点",
        velocityZero.length ? "focus" : "established",
        `相对速度为零发生在：${escapeText(velocityText)}。它与“位置相同”不是同一条件。`,
        [velocityFormula],
        "若相对速度恒为零，则按持续状态处理，不生成无限个离散事件。",
      )}
      ${step(
        "4",
        "判定实际距离极值",
        extrema.length ? "focus" : "established",
        `${escapeText(extremumText)}。`,
        [mathHtml(math("mp-sol-extremum-formula", "d(t)=|r(t)|,\\quad v_r(t)=0\\ (r\\neq 0)", "非相遇点距离极值候选满足相对速度为零且相对位置不为零", "display"))],
        "非相遇点需用相对速度零点判定；相遇点即使相对速度不为零，距离也取得零距离极小值。",
      )}
      ${step(
        "5",
        "汇总结论",
        "established",
        `当前距离 d≈${sig(state.distanceM)} m；全区间最小距离约 ${sig(result.summary.minDistanceM)} m，最大距离约 ${sig(result.summary.maxDistanceM)} m。`,
        [],
        "场景、读数、曲线、事件和本说明读取同一播放快照，避免时间不一致。",
      )}
    </ol>
  </div>`;
}
