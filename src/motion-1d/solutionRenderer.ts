import { EVENT_LABELS, math, mathHtml, MOTION_STATE_LABELS, sig } from "./notation.js";
import type { Motion1DTeachingViewModel } from "./types.js";

function escapeText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function step(order: string, title: string, conclusion: string, formulas: string[], explanation: string): string {
  return `<li class="solution-step">
    <div class="solution-step__head"><span class="solution-step__order">${order}</span><h4>${title}</h4></div>
    <p class="solution-step__conclusion">${escapeText(conclusion)}</p>
    <div class="solution-step__formulas">${formulas.join("")}</div>
    <p class="solution-step__explanation">${escapeText(explanation)}</p>
  </li>`;
}

export function renderMotion1DSolution(vm: Motion1DTeachingViewModel): string {
  const { config, result, state } = vm;
  const initialState = result.frames[0];
  const finalFrame = result.frames[result.frames.length - 1];
  const event = result.events[0];
  const initialFormula = mathHtml(
    math(
      "m1d-sol-position",
      `x(t)=x_0+v_0 t+\\frac{1}{2}a t^2`,
      "位置等于初始位置加初速度乘时间再加二分之一加速度乘时间平方",
      "display",
    ),
  );
  const velocityFormula = mathHtml(
    math(
      "m1d-sol-velocity",
      `v(t)=v_0+a t`,
      "速度等于初速度加加速度乘时间",
      "display",
    ),
  );
  const distanceFormula = mathHtml(
    math(
      "m1d-sol-distance",
      `s=|x(t_{stop})-x_0|+|x(T)-x(t_{stop})|`,
      "发生内部反转时，路程等于反转前后两段位移绝对值之和",
      "display",
    ),
  );
  const eventText = event
    ? `${EVENT_LABELS[event.type]}：t=${sig(event.timeS)} s，x=${sig(event.positionM)} m`
    : result.derived.stopTimeS !== null
      ? `速度过零发生在边界 t=${sig(result.derived.stopTimeS)} s，不记录为内部反转`
      : "区间内无速度过零与方向反转";

  return `<div class="solution-panel">
    <div class="solution-panel__header">
      <h3>规范运动过程说明</h3>
      <p>当前时刻 t≈${sig(state.timeS)} s，所有读数与图像游标同源。</p>
      <p class="solution-panel__event" id="motion1dCurrentEvent">${escapeText(event && Math.abs(event.timeS - state.timeS) <= 1e-9 ? `当前事件：${eventText}` : "当前事件：无（当前时刻未命中事件）")}</p>
    </div>
    <ol class="solution-step-list">
      ${step("1", "确定初始状态", `x₀=${sig(config.initialPositionM)} m，v₀=${sig(config.initialVelocityMS)} m/s，a=${sig(config.accelerationMS2)} m/s²。初始为${MOTION_STATE_LABELS[initialState.motionState]}。`, [initialFormula, velocityFormula], "先固定正方向与初始条件，再判断运动方向和速率变化。")}
      ${step("2", "判断速率增减", `当前为${MOTION_STATE_LABELS[state.motionState]}，速率=${sig(state.speedMS)} m/s。`, [], "速率增减由 v 与 a 的符号关系决定，不能只看加速度正负。")}
      ${step("3", "识别速度过零与反转", eventText, event ? [mathHtml(math("m1d-sol-stop", `v(t_{stop})=0`, "方向反转时速度过零", "display"))] : [], "区间端点速度为零只表示瞬时静止或结束边界，不计为内部反转。")}
      ${step("4", "区分位移与路程", `位移 Δx=${sig(result.summary.displacementM)} m；路程 s=${sig(result.summary.distanceM)} m。`, [distanceFormula], "路程是轨迹累计长度，方向反转时必须分段相加，不能直接用位移绝对值替代。")}
      ${step("5", "汇总结束状态", `末态 x=${sig(finalFrame.positionM)} m，v=${sig(finalFrame.velocityMS)} m/s，运动状态为${MOTION_STATE_LABELS[finalFrame.motionState]}。`, [], "")}
    </ol>
    <div class="event-summary"><h4>关键事件</h4><p>${escapeText(eventText)}</p></div>
  </div>`;
}
