/**
 * 题目驱动的页面装配（P3 展示层）
 *
 * 链路：题面文本 → ProblemIR → ModelSceneConfig → 引擎 → 问项答案 + 事件表。
 * 物理量全部来自引擎，页面只负责格式化与绘制，不再写死 PHYS-001。
 */
import { runModelConfigSimulation } from "../model/simulator.js";
import { legacySceneToModelConfig } from "../legacy/adapters.js";
import { buildScene } from "../scene/sceneConfig.js";
import type { ModelSimulationResult } from "../model/types.js";
import {
  LlmProblemParser,
  ParserChain,
  ProblemBuildError,
  ProblemParseError,
  RuleProblemParser,
  applyUserCorrections,
  buildSceneConfig,
  buildUnknownFields,
  createFetchTransport,
  formatAnswers,
  formatValue,
  isImageDataUrl,
  parseUnknownInputs,
  resolveAnswerFormat,
  solveTargets,
  type ParseRequest,
  type ProblemIR,
  type ProblemParser,
  type TargetAnswer,
} from "../problem/index.js";
import {
  DEFAULT_MODEL_LAYERS,
  buildModelViewTransform,
  drawModelFrame,
  drawModelGeometry,
  drawModelScene,
  type ModelLayerOptions,
} from "./modelScene.js";
// 一次 import 完成内置几何 adapter 注册；新增几何不改渲染核心。
import "./geometryAdapters.js";
import { ModelPlaybackController } from "./modelPlayback.js";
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
  const correctionsBox = must<HTMLDivElement>("#corrections");
  const answersBox = must<HTMLDivElement>("#answers");
  const eventsBox = must<HTMLDivElement>("#events");
  const readout = must<HTMLDivElement>("#readout");
  const markers = must<HTMLDivElement>("#markers");
  const seekButtons = must<HTMLDivElement>("#seekButtons");
  const timeline = must<HTMLInputElement>("#timeline");
  const toggleButton = must<HTMLButtonElement>("#toggle");
  const speedSelect = must<HTMLSelectElement>("#speed");
  const parserSelect = must<HTMLSelectElement>("#parserKind");
  const llmSettingsBox = must<HTMLDivElement>("#llmSettings");
  const llmStatus = must<HTMLSpanElement>("#llmStatus");
  const llmEndpoint = must<HTMLInputElement>("#llmEndpoint");
  const llmKey = must<HTMLInputElement>("#llmKey");
  const llmModel = must<HTMLInputElement>("#llmModel");
  const imageInput = must<HTMLInputElement>("#problemImages");
  const imagePreview = must<HTMLDivElement>("#imagePreview");

  textarea.value = DEFAULT_TEXT;

  const ruleParser = new RuleProblemParser();
  const layers: ModelLayerOptions = { ...DEFAULT_MODEL_LAYERS };

  let ir: ProblemIR | null = null;
  let result: ModelSimulationResult | null = null;
  let controller: ModelPlaybackController | null = null;
  let currentConfig: ReturnType<typeof buildSceneConfig> | null = null;
  let view: ReturnType<typeof buildModelViewTransform> | null = null;
  let answers: TargetAnswer[] = [];
  /** 题面截图（data URL）。文字与图片冲突时以文字为准，见提示词第 8 条 */
  let selectedImages: string[] = [];

  /* ---------- AI 解析设置（只存本机 localStorage） ---------- */

  const LLM_STORAGE_KEY = "physics-visualizer.llm";

  interface LlmSettings {
    endpoint: string;
    apiKey: string;
    model: string;
  }

  function loadLlmSettings(): LlmSettings {
    const empty: LlmSettings = { endpoint: "", apiKey: "", model: "" };
    try {
      const raw = window.localStorage.getItem(LLM_STORAGE_KEY);
      if (!raw) return empty;
      const parsed = JSON.parse(raw) as Partial<LlmSettings>;
      return {
        endpoint: typeof parsed.endpoint === "string" ? parsed.endpoint : "",
        apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
        model: typeof parsed.model === "string" ? parsed.model : "",
      };
    } catch {
      return empty;
    }
  }

  function saveLlmSettings(settings: LlmSettings): void {
    try {
      window.localStorage.setItem(LLM_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // 隐私模式下 localStorage 可能不可写，忽略即可
    }
  }

  function refreshLlmStatus(): void {
    if (parserSelect.value === "proxy") {
      llmStatus.textContent = "后端代理：密钥由服务端保管";
      return;
    }
    const settings = loadLlmSettings();
    llmStatus.textContent =
      settings.endpoint && settings.model
        ? `已配置：${settings.model}`
        : "未配置接口，AI 解析不可用（将直接用规则解析）";
  }

  /**
   * 按当前选择构造解析器。
   * AI 模式一律挂上规则版兜底：模型失败时不能让页面直接不可用。
   */
  function buildParser(): ProblemParser {
    if (parserSelect.value === "rule") return ruleParser;

    // 后端代理：浏览器只发 /api/chat，密钥与模型由服务端环境变量决定
    if (parserSelect.value === "proxy") {
      return new ParserChain([
        new LlmProblemParser({
          transport: createFetchTransport({
            endpoint: "/api/chat",
            model: "server",
          }),
        }),
        ruleParser,
      ]);
    }

    const settings = loadLlmSettings();
    if (!settings.endpoint || !settings.model) return ruleParser;

    const llm = new LlmProblemParser({
      transport: createFetchTransport({
        endpoint: settings.endpoint,
        apiKey: settings.apiKey || undefined,
        model: settings.model,
      }),
    });
    return new ParserChain([llm, ruleParser]);
  }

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
    correctionsBox.innerHTML = "";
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

    const request: ParseRequest = {
      questionId: "PHYS-002",
      text: textarea.value,
      ...(selectedImages.length > 0 ? { images: selectedImages } : {}),
    };
    const activeParser = buildParser();

    const run = async (): Promise<void> => {
      if (activeParser instanceof ParserChain) {
        const outcome = await activeParser.parseWithReport(request);
        applyParsed(outcome.ir, outcome.used === "llm" ? "AI 解析" : "规则解析");

        const failed = outcome.attempts.filter((attempt) => !attempt.ok);
        if (failed.length > 0) {
          statusBox.innerHTML +=
            `<div class="muted" style="font-size:12px">AI 解析失败（${failed[0].reason}：` +
            `${failed[0].message ?? ""}），已回落到规则解析</div>`;
        }
        return;
      }

      applyParsed(await activeParser.parse(request), "解析");
    };

    run().catch((error: unknown) => {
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
   * 解析结果的统一分发：能算就直接算，缺参就出补参表单。
   * 补参后重新走一遍这里，因此两条路径共用同一段构建逻辑。
   */
  function applyParsed(parsed: ProblemIR, action: string): void {
    ir = parsed;

    if (parsed.status !== "ready_for_simulation") {
      showStatus(
        "warn",
        `<b>信息不完整，暂不能求解</b>（status = ${parsed.status}）<br>` +
          (parsed.unknowns.length > 0
            ? parsed.unknowns
                .map(
                  (u) =>
                    `· ${u.field}：${u.questionToUser ?? u.reason}` +
                    (u.importance === "required" ? "" : "（可选）"),
                )
                .join("<br>")
            : "未识别到可补充的参数"),
      );
      renderCorrections(parsed);
      render();
      return;
    }

    correctionsBox.innerHTML = "";

    try {
      const config = buildSceneConfig(parsed);
      const answersOfScene = solveTargets(
        parsed,
        config.outputs ?? [],
        runModelConfigSimulation(config, { dt: 0.001 }),
      );
      applyConfig(config, { ir: parsed, answers: answersOfScene });

      const revised =
        parsed.revisions && parsed.revisions.length > 0
          ? `　补参 ${parsed.revisions.length} 处`
          : "";
      showStatus(
        "ok",
        `${action}成功：<b>${parsed.scenario.kind}</b>　参数 ${parsed.givens.length} 个　` +
          `问项 ${parsed.targets.length} 个${revised}　` +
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
  }

  /**
   * 补参表单：把 unknowns 渲染成输入框，提交后调用 applyUserCorrections 重算。
   * 缺的参数一律显式询问，不替用户猜默认值。
   */
  function renderCorrections(source: ProblemIR): void {
    const fields = buildUnknownFields(source);
    if (fields.length === 0) {
      correctionsBox.innerHTML = "";
      return;
    }

    correctionsBox.innerHTML = `
      <div class="corrections">
        <h3>补齐参数</h3>
        <div class="hint">题面未给出以下参数，请按题目实际取值填入（SI 单位）。</div>
        ${fields
          .map(
            (field) => `
          <div class="field">
            <label for="fix-${field.id}">${field.label}${field.required ? "" : "（可选）"}</label>
            <input id="fix-${field.id}" data-field="${field.field}" type="text"
                   inputmode="decimal" placeholder="${field.question}" />
            <span class="unit">${field.unit ?? "（需注明单位）"}</span>
          </div>`,
          )
          .join("")}
        <div class="row">
          <button id="applyCorrections" class="primary">应用并求解</button>
        </div>
        <div class="error" id="correctionsError"></div>
      </div>`;

    const applyButton = correctionsBox.querySelector<HTMLButtonElement>("#applyCorrections");
    const errorBox = correctionsBox.querySelector<HTMLDivElement>("#correctionsError");
    const inputs = Array.from(
      correctionsBox.querySelectorAll<HTMLInputElement>("input[data-field]"),
    );

    applyButton?.addEventListener("click", () => {
      const values: Record<string, string> = {};
      for (const input of inputs) values[input.dataset.field!] = input.value;

      try {
        const corrections = parseUnknownInputs(fields, values);
        if (corrections.length === 0) {
          if (errorBox) errorBox.textContent = "请至少填写一个参数";
          return;
        }
        const updated = applyUserCorrections(source, corrections);
        applyParsed(updated, "补参后求解");
      } catch (error) {
        if (errorBox) {
          errorBox.textContent =
            error instanceof Error ? error.message : String(error);
        }
      }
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

  /* ---------- AI 设置面板 ---------- */

  const settings = loadLlmSettings();
  llmEndpoint.value = settings.endpoint;
  llmKey.value = settings.apiKey;
  llmModel.value = settings.model;
  refreshLlmStatus();

  must<HTMLButtonElement>("#toggleLlmSettings").addEventListener("click", () => {
    llmSettingsBox.hidden = !llmSettingsBox.hidden;
  });

  must<HTMLButtonElement>("#saveLlmSettings").addEventListener("click", () => {
    saveLlmSettings({
      endpoint: llmEndpoint.value.trim(),
      apiKey: llmKey.value.trim(),
      model: llmModel.value.trim(),
    });
    refreshLlmStatus();
    llmSettingsBox.hidden = true;
  });

  parserSelect.addEventListener("change", () => {
    if (parserSelect.value === "llm") {
      const current = loadLlmSettings();
      if (!current.endpoint || !current.model) llmSettingsBox.hidden = false;
    }
    refreshLlmStatus();
  });

  /* ---------- 题面截图 ---------- */

  function renderImagePreview(): void {
    imagePreview.innerHTML = selectedImages
      .map(
        (url, index) =>
          `<div class="thumb"><img src="${url}" alt="题面截图 ${index + 1}" />` +
          `<button type="button" data-index="${index}" title="移除这张">×</button></div>`,
      )
      .join("");

    for (const button of Array.from(
      imagePreview.querySelectorAll<HTMLButtonElement>("button[data-index]"),
    )) {
      button.addEventListener("click", () => {
        const index = Number(button.dataset.index);
        selectedImages = selectedImages.filter((_, i) => i !== index);
        renderImagePreview();
      });
    }
  }

  function readImageAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error ?? new Error("读取图片失败"));
      reader.readAsDataURL(file);
    });
  }

  imageInput.addEventListener("change", async () => {
    const files = Array.from(imageInput.files ?? []).filter((file) =>
      file.type.startsWith("image/"),
    );
    if (files.length === 0) return;

    try {
      const urls = await Promise.all(files.map(readImageAsDataUrl));
      const valid = urls.filter(isImageDataUrl);
      if (valid.length !== urls.length) {
        showStatus("warn", "有图片格式不受支持，已跳过；支持 PNG / JPEG / WebP / GIF");
      }
      selectedImages = [...selectedImages, ...valid];
      renderImagePreview();
    } catch (error) {
      showStatus(
        "error",
        `<b>读取图片失败</b><br>${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      imageInput.value = "";
    }
  });

  let last = performance.now();
  function loop(now: number): void {
    const delta = Math.min(0.1, (now - last) / 1000);
    last = now;
    controller?.tick(delta);
    render();
    requestAnimationFrame(loop);
  }

  const pageParams = new URLSearchParams(window.location.search);
  const sharedText = pageParams.get("q");
  if (sharedText) textarea.value = sharedText;

  render();
  requestAnimationFrame(loop);
  // 默认题面预填，打开即可看到完整链路；?scene=phys001 直接看 PHYS-001 新管线渲染
  if (pageParams.get("scene") === "phys001") loadPhys001();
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
