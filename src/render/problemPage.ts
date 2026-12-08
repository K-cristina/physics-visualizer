/**
 * 题目驱动的页面装配（P3 展示层）
 *
 * 链路：题面文本 → ProblemIR → ModelSceneConfig → 引擎 → 问项答案 + 事件表。
 * 物理量全部来自引擎，页面只负责格式化与绘制，不再写死 PHYS-001。
 */
import { runModelConfigSimulation } from "../model/simulator.js";
import type { ModelSimulationResult } from "../model/types.js";
import {
  ProblemBuildError,
  ProblemParseError,
  RuleProblemParser,
  buildSceneConfig,
  solveTargets,
  type ProblemIR,
  type TargetAnswer,
} from "../problem/index.js";
import {
  DEFAULT_MODEL_LAYERS,
  buildModelViewTransform,
  drawModelFrame,
  drawModelScene,
  type ModelLayerOptions,
} from "./modelScene.js";
import { ModelPlaybackController } from "./modelPlayback.js";

const STAGE_LABELS: Record<string, string> = {
  projectile: "抛体运动",
  landed: "已落地",
  incline: "斜面下滑",
  circular: "圆弧运动",
  settled: "已静止",
};

const EVENT_LABELS: Record<string, string> = {
  LANDING: "落地",
  ENTER_CIRCULAR_TRACK: "入弧",
  DETACH_TRACK: "脱离",
  RECONTACT_TRACK: "撞回",
  EXIT_TRACK_END: "滑回终点",
};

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

function fmtShort(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return "—";
  if (Math.abs(value) < 0.5 * 10 ** -digits) return "0";
  return Number(value.toFixed(digits)).toString();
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

  function renderAnswers(): void {
    if (answers.length === 0) {
      answersBox.innerHTML = "";
      return;
    }
    answersBox.innerHTML = `
      <table class="grid">
        <thead><tr><th>问项</th><th>结果</th><th>取值依据</th></tr></thead>
        <tbody>
          ${answers
            .map(
              (item) => `<tr>
                <td>${item.label}</td>
                <td><b>${fmt(item.value)}</b> ${item.unit}</td>
                <td class="muted">${item.basis}</td>
              </tr>`,
            )
            .join("")}
        </tbody>
      </table>`;
  }

  function renderEvents(): void {
    if (!result || result.events.length === 0) {
      eventsBox.innerHTML = "";
      return;
    }
    eventsBox.innerHTML = `
      <table class="grid">
        <thead>
          <tr><th>事件</th><th>时刻 / s</th><th>坐标 / m</th><th>|v| / (m/s)</th><th>|a| / (m/s²)</th></tr>
        </thead>
        <tbody>
          ${result.events
            .map((event) => {
              const speed = Math.hypot(event.velocity.x, event.velocity.y);
              const accel = accelerationMagnitudeAt(result!, event.time);
              return `<tr>
                <td>${EVENT_LABELS[event.type] ?? event.type}</td>
                <td>${fmt(event.time)}</td>
                <td>(${fmtShort(event.position.x)}, ${fmtShort(event.position.y)})</td>
                <td>${fmt(speed)}</td>
                <td>${accel === null ? "—" : fmt(accel)}</td>
              </tr>`;
            })
            .join("")}
        </tbody>
      </table>`;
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
      marker.dataset.label = EVENT_LABELS[event.type] ?? event.type;
      marker.title = `${EVENT_LABELS[event.type] ?? event.type} @ ${fmt(event.time)} s`;
      marker.addEventListener("click", () => {
        controller!.seekToEvent(event.type);
        render();
      });
      markers.appendChild(marker);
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
    readout.innerHTML = `
      <div>阶段：<b>${STAGE_LABELS[frame.stageId] ?? frame.stageId}</b>　时间：<b>${fmt(time)} s</b>　帧号：<b>${snapshot.frameIndex}</b></div>
      <div>位置：(${fmt(frame.position.x)}, ${fmt(frame.position.y)}) m　速度：(${fmt(frame.velocity.x)}, ${fmt(frame.velocity.y)}) m/s，|v| = <b>${fmt(speed)}</b> m/s</div>
      <div>加速度：(${fmt(frame.acceleration.x)}, ${fmt(frame.acceleration.y)}) m/s²，|a| = <b>${fmt(accel)}</b> m/s²　支持力 N = ${fmt(normal)} N　重力 = ${fmt(gravity)} N</div>
    `;
  }

  function render(): void {
    clearCanvas();
    if (!controller || !result || !ir || !currentConfig || !view) {
      drawEmptyState();
      return;
    }
    drawModelFrame(ctx!, canvas, view, currentConfig);
    drawModelScene(
      ctx!,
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

  function solve(): void {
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
          currentConfig = config;
          const simulation = runModelConfigSimulation(config, { dt: 0.001 });
          result = simulation;
          controller = new ModelPlaybackController(simulation);
          view = buildModelViewTransform(config, simulation, {
            width: canvas.width,
            height: canvas.height,
          });
          answers = solveTargets(parsed, config.outputs ?? [], simulation);

          timeline.max = controller.duration.toString();
          timeline.step = simulation.meta.dt.toString();
          timeline.value = "0";

          showStatus(
            "ok",
            `解析成功：<b>${parsed.scenario.kind}</b>　参数 ${parsed.givens.length} 个　问项 ${parsed.targets.length} 个　` +
              `仿真 ${simulation.frames.length} 帧 / ${simulation.events.length} 事件`,
          );
          renderAnswers();
          renderEvents();
          renderMarkers();
          render();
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

  solveButton.addEventListener("click", solve);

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
  must<HTMLButtonElement>("#seekLanding").addEventListener("click", () => {
    controller?.seekToEvent("LANDING");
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
  // 默认题面预填，打开即可看到完整链路，无需先点按钮
  solve();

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
