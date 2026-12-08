/**
 * 题目驱动的页面装配（P3 展示层）
 *
 * 链路：题面文本 → ProblemIR → ModelSceneConfig → 引擎 → 问项答案 + 事件表。
 * 物理量全部来自引擎，页面只负责格式化与绘制，不再写死 PHYS-001。
 */
import { runModelConfigSimulation } from "../model/simulator.js";
import { legacySceneToModelConfig } from "../model/adapters.js";
import { buildScene } from "../scene/sceneConfig.js";
import type { ModelSimulationResult } from "../model/types.js";
import {
  ProblemBuildError,
  ProblemParseError,
  RuleProblemParser,
  buildSceneConfig,
  formatAnswers,
  formatValue,
  resolveAnswerFormat,
  solveTargets,
  type ProblemIR,
  type TargetAnswer,
} from "../problem/index.js";
import {
  DEFAULT_MODEL_LAYERS,
  buildModelViewTransform,
  drawModelFrame,
  drawModelGeometry,
  drawModelScene,
  type ModelLayerOptions,
} from "./modelScene.js";import { ModelPlaybackController } from "./modelPlayback.js";
import { formatEventRow, renderEventTableHtml } from "./eventTable.js";
import {
  eventLabel,
  stageLabel,
  uniqueEventTypes,
} from "./labels.js";

const DEFAULT_TEXT =
  "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8\\mathrm{m}，小球初速度 v_0=2\\mathrm{m/s}，不计空气阻力，g=10\\mathrm{m/s^2}。求：（1）小球在空中运动的时间；（2）小球落地点到抛出点的水平距离；（3）小球落地瞬间的速度大小。";

function must<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`找不到元素 ${selector}`);
  return element;
}

function fmt(value: number, digits = 6): string {
  if (!Number.isFinite(value)) return "—";
  if (Math.abs(value) < 0.5 * 10 ** -digits) return "0";
  return value.toFixed(digits);
}

/** 事件时刻的加速度模长 |a|：优先取同刻帧，退化为该时刻插值 */
function accelerationMagnitudeAt(
  result: ModelSimulationResult,
  time: number,
): number | null {
  const frame = result.frames.find((item) => Math.abs(item.time - time) < 1e-12);
  const acceleration = frame?.body.acceleration;
  if (!acceleration) return null;
  return Math.hypot(acceleration.x, acceleration.y);
}

export interface ProblemPageHandle {
  controller: ModelPlaybackController | null;
  ir: ProblemIR | null;
  answers: TargetAnswer[];
}

export function mountProblemPage(): ProblemPageHandle {
  const canvas = must<HTMLCanvasElement>("#scene");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法获取 2D 绘图上下文");

  const textarea = must<HTMLTextAreaElement>("#problem-text");
  const solveButton = must<HTMLButtonElement>("#solve");
  const statusBox = must<HTMLDivElement>("#status");
  const answersBox = must<HTMLDivElement>("#answers");
  const eventsBox = must<HTMLDivElement>("#events");
  const readout = must<HTMLDivElement>("#readout");
  const markers = must<HTMLDivElement>("#markers");
  const seekButtons = must<HTMLDivElement>("#seekButtons");
  const timeline = must<HTMLInputElement>("#timeline");
  const toggleButton = must<HTMLButtonElement>("#toggle");
  const speedSelect = must<HTMLSelectElement>("#speed");

  textarea.value = DEFAULT_TEXT;

  const parser = new RuleProblemParser();
  const layers: ModelLayerOptions = { ...DEFAULT_MODEL_LAYERS };

  let ir: ProblemIR | null = null;
  let result: ModelSimulationResult | null = null;
  let controller: ModelPlaybackController | null = null;
  let currentConfig: ReturnType<typeof buildSceneConfig> | null = null;
  let view: ReturnType<typeof buildModelViewTransform> | null = null;
  let answers: TargetAnswer[] = [];

  function clearCanvas(): void {
    ctx!.clearRect(0, 0, canvas.width, canvas.height);
  }

  function showStatus(kind: "ok" | "warn" | "error", html: string): void {
    statusBox.className = `status status-${kind}`;
    statusBox.innerHTML = html;
  }

  function currentFormat() {
    return ir
      ? resolveAnswerFormat(ir)
      : { significantDigits: 2, source: "inferred" as const, note: "默认 2 位有效数字" };
  }

  /** 中间过程（事件表、读数）按阅卷习惯比最终答案多保留一位 */
  function intermediateFormat() {
    const base = currentFormat();
    return { ...base, significantDigits: base.significantDigits + 1 };
  }

  function renderAnswers(): void {
    // PHYS-001 这类无题面的场景没有问项，标题不应空挂着
    const heading = document.querySelector<HTMLElement>("#answersHeading");
    if (heading) heading.style.display = answers.length === 0 ? "none" : "";

    if (answers.length === 0) {
      answersBox.innerHTML = "";
      return;
    }
    const format = currentFormat();
    const formatted = formatAnswers(answers, format);

    answersBox.innerHTML = `
      <div class="format-note">
        答案格式：${format.note}；单位必写。除得尽用小数，除不尽用最简分式或最简根式（如 √20 → 2√5）。
      </div>
      <table class="grid">
        <thead><tr><th>问项</th><th>答案</th><th>小数值（参考）</th><th>取值依据</th></tr></thead>
        <tbody>
          ${formatted
            .map((item) => {
              // 参考小数与精确文本一致时（如 0.4）不加 ≈
              const reference =
                item.formatted.approximate === item.formatted.value
                  ? item.formatted.approximate
                  : `≈ ${item.formatted.approximate}`;
              return `<tr>
                <td>${item.label}</td>
                <td class="answer"><b>${item.formatted.relation} ${item.formatted.value}</b> ${item.formatted.unit}</td>
                <td class="muted">${reference}</td>
                <td class="muted">${item.basis}</td>
              </tr>`;
            })
            .join("")}
        </tbody>
      </table>`;
  }

  /**
   * 事件表：与最终答案共用同一套精确形式规则。
   * 除得尽用小数，除不尽用最简分式/最简根式，确实无法精确表达才退回小数近似。
   * 只有"中间过程多保留一位有效数字"这一点与答案表不同。
   */
  function renderEvents(): void {
    if (!result || result.events.length === 0) {
      eventsBox.innerHTML = "";
      return;
    }
    const format = intermediateFormat();

    const rows = result.events.map((event) =>
      formatEventRow(
        {
          type: event.type,
          label: eventLabel(event.type),
          time: event.time,
          position: event.position,
          speed: Math.hypot(event.velocity.x, event.velocity.y),
          acceleration: accelerationMagnitudeAt(result!, event.time),
        },
        format,
      ),
    );

    eventsBox.innerHTML = renderEventTableHtml(
      rows,
      `事件表：${format.note}（中间过程，比最终答案多保留一位）。` +
        `能写成最简分式/根式的给 <b>=</b>（如 4√5/7）；` +
        `数值积分得不到整齐解析式的量用 <b>≈</b>。`,
    );
  }

  function renderMarkers(): void {
    markers.innerHTML = "";
    if (!controller || !result) return;
    for (const event of result.events) {
      const marker = document.createElement("div");
      marker.className = "marker";
      const percent = (event.time / controller.duration) * 100;
      marker.style.left = `${percent}%`;
      // 末端标签会溢出面板，改为向左排布
      if (percent > 70) marker.classList.add("marker-end");
      marker.dataset.label = eventLabel(event.type);
      marker.title = `${eventLabel(event.type)} @ ${fmt(event.time)} s`;
      marker.addEventListener("click", () => {
        controller!.seekToEvent(event.type);
        render();
      });
      markers.appendChild(marker);
    }
  }

  /**
   * 事件跳转按钮按实际事件动态生成。
   * 不同场景事件集合不同（抛体只有 LANDING，PHYS-001 是入弧/脱离/撞回/滑回），
   * 不能写死任何一个。
   */
  function renderSeekButtons(): void {
    seekButtons.innerHTML = "";
    if (!controller || !result) return;

    // 按实际事件类型生成，不假设任何特定事件存在
    for (const type of uniqueEventTypes(result.events)) {
      const button = document.createElement("button");
      button.textContent = eventLabel(type);
      const first = result.events.find((event) => event.type === type);
      button.title = `跳到 ${eventLabel(type)} @ ${fmt(first?.time ?? 0)} s`;
      button.addEventListener("click", () => {
        controller!.seekToEvent(type);
        render();
      });
      seekButtons.appendChild(button);
    }
  }

  function updateReadout(time: number): void {
    if (!controller) return;
    const snapshot = controller.snapshot();
    const frame = snapshot.frame;
    const speed = Math.hypot(frame.velocity.x, frame.velocity.y);
    const accel = Math.hypot(frame.acceleration.x, frame.acceleration.y);
    const normal = frame.forces.normal
      ? Math.hypot(frame.forces.normal.x, frame.forces.normal.y)
      : 0;
    const gravity = frame.forces.gravity
      ? Math.hypot(frame.forces.gravity.x, frame.forces.gravity.y)
      : 0;

    // 读数属于中间过程，按阅卷习惯比最终答案多保留一位
    const intermediate = intermediateFormat();
    const f = (value: number): string => formatValue(value, intermediate).value;

    readout.innerHTML = `
      <div>阶段：<b>${stageLabel(frame.stageId)}</b>　时间：<b>${f(time)} s</b>　帧号：<b>${snapshot.frameIndex}</b></div>
      <div>位置：(${f(frame.position.x)}, ${f(frame.position.y)}) m　速度：(${f(frame.velocity.x)}, ${f(frame.velocity.y)}) m/s，|v| = <b>${f(speed)}</b> m/s</div>
      <div>加速度：(${f(frame.acceleration.x)}, ${f(frame.acceleration.y)}) m/s²，|a| = <b>${f(accel)}</b> m/s²　支持力 N = ${f(normal)} N　重力 = ${f(gravity)} N</div>
      <div class="muted" style="font-size:12px">读数为中间过程，比最终答案多保留一位</div>
    `;
  }

  function render(): void {
    clearCanvas();
    // ir 只用于答案映射，PHYS-001 这类无题面的场景可以没有
    if (!controller || !result || !currentConfig || !view) {
      drawEmptyState();
      return;
    }
    drawModelFrame(ctx!, canvas, view, currentConfig);
    drawModelGeometry(ctx!, canvas, view, currentConfig, result.events);
    drawModelScene(
      ctx!,
      canvas,
      view,
      result,
      controller.snapshot().frame,
      controller.snapshot().frameIndex,
      layers,
      result.events,
    );
    updateReadout(controller.snapshot().time);
    timeline.value = controller.snapshot().time.toString();
    toggleButton.textContent = controller.snapshot().playing ? "暂停" : "播放";
  }

  function drawEmptyState(): void {
    ctx!.fillStyle = "#8f959e";
    ctx!.font = "14px system-ui";
    ctx!.fillText("输入题面后点击「解析并求解」", 24, 32);
  }

  function resetView(): void {
    answers = [];
    answersBox.innerHTML = "";
    eventsBox.innerHTML = "";
    markers.innerHTML = "";
    ir = null;
    result = null;
    controller = null;
    currentConfig = null;
    renderAnswers();
    renderEvents();
  }

  /** 把任意 ModelSceneConfig 交给新管线渲染：题目场景与 PHYS-001 共用同一路径 */
  function applyConfig(
    config: ReturnType<typeof buildSceneConfig>,
    options: { ir?: ProblemIR | null; answers?: TargetAnswer[] } = {},
  ): void {
    currentConfig = config;
    ir = options.ir ?? null;

    const simulation = runModelConfigSimulation(config, { dt: 0.001 });
    result = simulation;
    controller = new ModelPlaybackController(simulation);
    view = buildModelViewTransform(config, simulation, {
      width: canvas.width,
      height: canvas.height,
    });
    answers = options.answers ?? [];

    timeline.max = controller.duration.toString();
    timeline.step = simulation.meta.dt.toString();
    timeline.value = "0";

    renderAnswers();
    renderEvents();
    renderMarkers();
    renderSeekButtons();
    render();
  }

  function solve(): void {
    resetView();

    const text = textarea.value;
    parser
      .parse({ questionId: "PHYS-002", text })
      .then((parsed) => {
        ir = parsed;

        if (parsed.status !== "ready_for_simulation") {
          const required = parsed.unknowns.filter((u) => u.importance === "required");
          showStatus(
            "warn",
            `<b>信息不完整，暂不能求解</b>（status = ${parsed.status}）<br>` +
              required
                .map((u) => `· ${u.field}：${u.questionToUser ?? u.reason}`)
                .join("<br>"),
          );
          render();
          return;
        }

        try {
          const config = buildSceneConfig(parsed);
          const answersOfScene = solveTargets(
            parsed,
            config.outputs ?? [],
            runModelConfigSimulation(config, { dt: 0.001 }),
          );
          applyConfig(config, { ir: parsed, answers: answersOfScene });
          showStatus(
            "ok",
            `解析成功：<b>${parsed.scenario.kind}</b>　参数 ${parsed.givens.length} 个　问项 ${parsed.targets.length} 个　` +
              `仿真 ${result!.frames.length} 帧 / ${result!.events.length} 事件`,
          );
        } catch (error) {
          const message =
            error instanceof ProblemBuildError || error instanceof Error
              ? error.message
              : String(error);
          showStatus("error", `<b>构建或仿真失败</b><br>${message}`);
          render();
        }
      })
      .catch((error: unknown) => {
        if (error instanceof ProblemParseError) {
          showStatus("error", `<b>题面解析失败</b>（${error.reason}）<br>${error.message}`);
        } else {
          showStatus(
            "error",
            `<b>未预期错误</b><br>${error instanceof Error ? error.message : String(error)}`,
          );
        }
        render();
      });
  }

  /**
   * 临时入口：把 PHYS-001 场景交给新渲染管线，用于和 legacy 页面比对。
   * 物理内核完全相同（都是 runModelConfigSimulation），只有渲染路径不同。
   */
  function loadPhys001(): void {
    resetView();
    try {
      const config = legacySceneToModelConfig(buildScene());
      applyConfig(config, { ir: null, answers: [] });
      showStatus(
        "ok",
        `<b>PHYS-001 · 新渲染管线</b>　阶段 ${config.stageGraph.map((s) => s.id).join(" → ")}<br>` +
          `仿真 ${result!.frames.length} 帧 / ${result!.events.length} 事件　` +
          `几何 ${config.geometry.map((g) => g.id).join("、")}<br>` +
          `<span class="muted">与 <a href="./index.html">legacy 页面</a> 共用同一物理内核，仅渲染路径不同</span>`,
      );
    } catch (error) {
      showStatus(
        "error",
        `<b>PHYS-001 渲染失败</b><br>${error instanceof Error ? error.message : String(error)}`,
      );
      render();
    }
  }

  solveButton.addEventListener("click", solve);
  must<HTMLButtonElement>("#loadPhys001").addEventListener("click", loadPhys001);

  toggleButton.addEventListener("click", () => {
    controller?.toggle();
    render();
  });
  must<HTMLButtonElement>("#reset").addEventListener("click", () => {
    controller?.reset();
    render();
  });
  must<HTMLButtonElement>("#stepBack").addEventListener("click", () => {
    controller?.step(-1);
    render();
  });
  must<HTMLButtonElement>("#stepForward").addEventListener("click", () => {
    controller?.step(1);
    render();
  });
  speedSelect.addEventListener("change", (event) => {
    controller?.setSpeed(Number((event.target as HTMLSelectElement).value));
  });
  timeline.addEventListener("input", () => {
    controller?.pause();
    controller?.seek(Number(timeline.value));
    render();
  });

  function bindLayer(selector: string, key: keyof ModelLayerOptions): void {
    must<HTMLInputElement>(selector).addEventListener("change", (event) => {
      layers[key] = (event.target as HTMLInputElement).checked;
      render();
    });
  }
  bindLayer("#layerTrail", "trail");
  bindLayer("#layerVelocity", "velocity");
  bindLayer("#layerAcceleration", "acceleration");
  bindLayer("#layerForces", "forces");

  let last = performance.now();
  function loop(now: number): void {
    const delta = Math.min(0.1, (now - last) / 1000);
    last = now;
    controller?.tick(delta);
    render();
    requestAnimationFrame(loop);
  }

  render();
  requestAnimationFrame(loop);
  // 默认题面预填，打开即可看到完整链路；?scene=phys001 直接看 PHYS-001 新管线渲染
  const params = new URLSearchParams(window.location.search);
  if (params.get("scene") === "phys001") loadPhys001();
  else solve();

  return {
    get controller() {
      return controller;
    },
    get ir() {
      return ir;
    },
    get answers() {
      return answers;
    },
  };
}
