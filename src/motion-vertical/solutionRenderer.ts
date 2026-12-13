import {
  eventSummaryText,
  math,
  mathHtml,
  PHASE_LABELS,
  SCENE_LABELS,
  sig,
} from "./notation.js";
import { sameTime } from "./numeric.js";
import { currentEventLine } from "./teachingViewModel.js";
import type { MotionVerticalTeachingViewModel } from "./types.js";

function escapeText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function step(
  order: string,
  title: string,
  conclusion: string,
  formulas: string[],
  explanation: string,
): string {
  return `<li class="solution-step">
    <div class="solution-step__head"><span class="solution-step__order">${order}</span><h4>${title}</h4></div>
    <p class="solution-step__conclusion">${escapeText(conclusion)}</p>
    <div class="solution-step__formulas">${formulas.join("")}</div>
    <p class="solution-step__explanation">${escapeText(explanation)}</p>
  </li>`;
}

export function renderMotionVerticalSolution(
  vm: MotionVerticalTeachingViewModel,
): string {
  const { config, result, state } = vm;
  const derived = result.derived;
  const isFreeFall = config.scene === "FREE_FALL";
  const top = result.events.find((event) => event.type === "MAX_HEIGHT");
  const ground = result.events.find((event) => event.type === "GROUND_IMPACT");
  const returned = result.events.find((event) => event.type === "RETURN_TO_INITIAL_HEIGHT");
  const overlap = Boolean(
    returned &&
      ground &&
      sameTime(returned.timeS, ground.timeS, result.derived.durationS),
  );

  const modelFormula = mathHtml(
    math(
      "vertical-sol-height",
      isFreeFall
        ? `y(t)=y_0-\\frac{1}{2}g t^2`
        : `y(t)=y_0+v_0 t-\\frac{1}{2}g t^2`,
      "高度等于初始高度加初速度与时间的乘积再减去二分之一重力加速度与时间平方的乘积",
      "display",
    ),
  );
  const velocityFormula = mathHtml(
    math(
      "vertical-sol-velocity",
      isFreeFall ? `v(t)=-g t` : `v(t)=v_0-g t`,
      "速度等于初速度减去重力加速度与时间的乘积",
      "display",
    ),
  );
  const accelerationFormula = mathHtml(
    math(
      "vertical-sol-acceleration",
      `a(t)=-g`,
      "加速度恒为负的重力加速度，即方向始终向下",
      "display",
    ),
  );

  const topFormulas = isFreeFall
    ? []
    : [
        mathHtml(
          math(
            "vertical-sol-top-time",
            `t_{\\mathrm{top}}=\\frac{v_0}{g}`,
            "最高点时间等于初速度除以重力加速度大小",
            "display",
          ),
        ),
        mathHtml(
          math(
            "vertical-sol-top-height",
            `y_{\\mathrm{top}}=y_0+\\frac{v_0^2}{2g}`,
            "最高点高度等于初始高度加初速度平方除以二倍重力加速度",
            "display",
          ),
        ),
      ];

  const durationFormula = mathHtml(
    math(
      "vertical-sol-duration",
      isFreeFall
        ? `T=\\sqrt{\\frac{2(y_0-y_{\\mathrm{ground}})}{g}}`
        : `T=\\frac{v_0+\\sqrt{v_0^2+2g(y_0-y_{\\mathrm{ground}})}}{g}`,
      "地面到达时间由解析模型正根确定",
      "display",
    ),
  );
  const returnFormula = isFreeFall
    ? ""
    : mathHtml(
        math(
          "vertical-sol-return",
          `t_{\\mathrm{return}}=\\frac{2v_0}{g}`,
          "返回初始高度的时间等于二倍初速度除以重力加速度大小",
          "display",
        ),
      );

  const topConclusion = isFreeFall
    ? "自由落体从初始高度开始下落，初始高度即运动区间内的最高位置；不生成最高点事件。"
    : top
      ? `最高点：t≈${sig(top.timeS)} s，y≈${sig(top.heightM)} m；此处 v=0，但加速度仍向下，a=${sig(-config.gravityMS2)} m/s²。`
      : "当前场景未记录最高点事件。";
  const returnConclusion = isFreeFall
    ? "自由落体没有返回初始高度的上升过程，不生成返回事件。"
    : overlap
      ? `返回初始高度与地面到达重合于 t≈${sig(ground?.timeS ?? 0)} s，界面呈现为“返回初始高度并到达地面”的单一终止节点。`
      : returned
        ? `下降侧再次经过初始高度的时刻为 t≈${sig(returned.timeS)} s，早于地面到达时刻。`
        : "未记录返回初始高度事件。";

  const eventText = eventSummaryText(result.events);
  const currentLine = currentEventLine(vm);

  return `<div class="solution-panel">
    <div class="solution-panel__header">
      <h3>规范运动过程说明</h3>
      <p>当前时刻 t≈${sig(state.timeS)} s，所有读数、事件、图像游标与说明同源。</p>
      <p class="solution-panel__event" id="motionVerticalCurrentEvent">${escapeText(currentLine)}</p>
    </div>
    <ol class="solution-step-list">
      ${step(
        "1",
        "确定场景与解析模型",
        `${SCENE_LABELS[config.scene]}：y₀≈${sig(config.initialHeightM)} m，y_ground≈${sig(config.groundHeightM)} m，g≈${sig(config.gravityMS2)} m/s²，v₀≈${sig(config.initialVelocityMS)} m/s。`,
        [modelFormula, velocityFormula, accelerationFormula],
        "取竖直向上为正方向，重力加速度恒为 -g；地面是不可穿透的终止边界。",
      )}
      ${step(
        "2",
        "判断当前运动状态",
        `${PHASE_LABELS[state.phase]}；当前 v≈${sig(state.velocityMS)} m/s，a≈${sig(state.accelerationMS2)} m/s²。`,
        [],
        "速度方向决定向上或向下；加速度始终向下。最高点速度为零，但加速度不为零。",
      )}
      ${step(
        "3",
        "确定最高点",
        topConclusion,
        topFormulas,
        "最高点由 v(t)=0 求得；不能因为速度为零而认为物体不受重力。",
      )}
      ${step(
        "4",
        "确定终止时刻与返回事件",
        `地面到达时间 T≈${sig(derived.durationS)} s；${returnConclusion}`,
        [durationFormula, ...(returnFormula ? [returnFormula] : [])],
        "地面到达时间取二次方程正根；t=0 的初始位置不算返回事件。",
      )}
      ${step(
        "5",
        "汇总结束状态",
        `终止位置 y≈${sig(result.summary.finalHeightM)} m，终止速度 v≈${sig(result.summary.finalVelocityMS)} m/s；到达地面后停止，不模拟反弹。`,
        [],
        "终点状态由解析模型在 T 处求得，播放严格终止于 T。",
      )}
    </ol>
    <div class="event-summary"><h4>关键事件</h4><p>${escapeText(eventText)}</p></div>
    <div class="event-summary event-summary--merge"><h4>重合事件处理</h4><p>${escapeText(overlap ? "返回初始高度与到达地面共用同一时刻与位置；保留两个事件语义，但只呈现一个终止节点。" : "当前配置未发生终止事件重合。")}</p></div>
  </div>`;
}
