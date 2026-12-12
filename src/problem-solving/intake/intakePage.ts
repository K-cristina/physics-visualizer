import { buildFrictionAdapterPreview } from "../solving/frictionAdapterPreview.js";
import {
  parseFrictionPilot,
  type AssumptionKey,
  type ConfirmableFieldKey,
  type ConfirmableValue,
  type FrictionPilotConfirmation,
  type FrictionPilotUnderstanding,
} from "../understanding/frictionPilotParser.js";
import {
  INITIAL_INTAKE_UI_STATE,
  reduceIntakeUiState,
  type IntakeUiState,
  type IntakeUiEvent,
} from "./intakePageState.js";
import {
  mapWrongQuestionIntakeToCase,
  validateWrongQuestionIntake,
  type WrongQuestionIntake,
} from "./wrongQuestionIntake.js";

const STATE_LABELS: Record<IntakeUiState["state"], string> = {
  empty: "待输入",
  invalid_input: "输入无效",
  analyzing: "本地分析中",
  needs_confirmation: "需要确认",
  supported_preview: "已生成适配预览",
  unsupported: "不支持的场景",
  failed: "分析失败",
  editing: "编辑中（旧结果已失效）",
};

function must<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`找不到元素 ${selector}`);
  return element;
}

function fieldElement(root: ParentNode, key: ConfirmableFieldKey): HTMLInputElement | HTMLSelectElement | null {
  return root.querySelector<HTMLInputElement | HTMLSelectElement>(
    `[data-field-key="${key}"]`,
  );
}

function readIntake(root: ParentNode): WrongQuestionIntake {
  const value = (selector: string): string =>
    must<HTMLInputElement | HTMLTextAreaElement>(root, selector).value;
  return {
    inputId: "input-wq-001",
    questionText: value("#questionText"),
    confusionText: value("#confusionText"),
    attemptedAnswer: value("#attemptedAnswer"),
    expectedAnswer: value("#expectedAnswer"),
    sourceLabel: value("#sourceLabel"),
  };
}

function appendTextList(container: HTMLElement, values: string[]): void {
  const list = document.createElement("ul");
  for (const text of values) {
    const item = document.createElement("li");
    item.textContent = text;
    list.appendChild(item);
  }
  container.appendChild(list);
}

function renderConfirmationFields(
  root: ParentNode,
  container: HTMLElement,
  understanding: FrictionPilotUnderstanding,
): void {
  const fieldKeys = understanding.blockingFields.filter(
    (key): key is ConfirmableFieldKey => !key.startsWith("assumption."),
  );

  for (const key of fieldKeys) {
    const wrapper = document.createElement("label");
    wrapper.className = "confirm-field";
    const parsed = understanding.fields[key];
    const label = document.createElement("span");
    label.textContent = `${parsed?.label ?? key}${parsed?.unit ? `（${parsed.unit}）` : ""}`;
    wrapper.appendChild(label);

    let control: HTMLInputElement | HTMLSelectElement;
    if (key === "forceDirection" || key === "surface") {
      const select = document.createElement("select");
      select.dataset.fieldKey = key;
      const option = document.createElement("option");
      option.value = key === "forceDirection" ? "right" : "horizontal_rough";
      option.textContent = key === "forceDirection" ? "水平向右" : "粗糙水平面";
      select.appendChild(option);
      control = select;
    } else {
      const input = document.createElement("input");
      input.type = "number";
      input.step = "any";
      input.dataset.fieldKey = key;
      if (typeof parsed?.value === "number") input.value = String(parsed.value);
      control = input;
    }
    wrapper.appendChild(control);
    container.appendChild(wrapper);
  }

  if (fieldKeys.length === 0) {
    const note = document.createElement("p");
    note.textContent = "所有题目条件均已识别，请确认下方固定模型假设。";
    container.appendChild(note);
  }
}

function renderAssumptions(
  root: ParentNode,
  container: HTMLElement,
  understanding: FrictionPilotUnderstanding,
): void {
  for (const assumption of understanding.assumptions) {
    const label = document.createElement("label");
    label.className = "assumption";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.dataset.assumptionKey = assumption.key;
    checkbox.checked = assumption.confirmed;
    label.appendChild(checkbox);
    label.append(` ${assumption.label}（值为 ${assumption.value} ${assumption.unit}）`);
    container.appendChild(label);
  }
}

function collectConfirmation(
  root: ParentNode,
  understanding: FrictionPilotUnderstanding,
): FrictionPilotConfirmation {
  const values: Partial<Record<ConfirmableFieldKey, ConfirmableValue>> = {};
  for (const key of understanding.blockingFields) {
    if (key.startsWith("assumption.")) continue;
    const fieldKey = key as ConfirmableFieldKey;
    const control = fieldElement(root, fieldKey);
    if (!control) continue;
    if (fieldKey === "forceDirection" || fieldKey === "surface") {
      values[fieldKey] = control.value as ConfirmableValue;
      continue;
    }
    if (control.value.trim() === "") continue;
    const parsed = Number(control.value);
    if (Number.isFinite(parsed)) values[fieldKey] = parsed;
  }

  const assumptions: Partial<Record<AssumptionKey, boolean>> = {};
  for (const assumption of understanding.assumptions) {
    const checkbox = root.querySelector<HTMLInputElement>(
      `[data-assumption-key="${assumption.key}"]`,
    );
    assumptions[assumption.key] = checkbox?.checked === true;
  }
  return { values, assumptions };
}

/**
 * Mounts the standalone WQ-01 intake page. All state transitions are local and
 * synchronous; there are no loading timers, persistence calls, or solver calls.
 */
export function mountWrongQuestionPage(root: ParentNode = document): () => IntakeUiState {
  const form = must<HTMLFormElement>(root, "#wrongQuestionForm");
  const result = must<HTMLElement>(root, "#intakeResult");
  const stateLabel = must<HTMLElement>(root, "#intakeStateLabel");
  const messages = must<HTMLElement>(root, "#intakeMessages");
  const invalidFields = must<HTMLElement>(root, "#invalidFields");
  const confirmPanel = must<HTMLElement>(root, "#confirmPanel");
  const confirmFields = must<HTMLElement>(root, "#confirmFields");
  const assumptionFields = must<HTMLElement>(root, "#assumptionFields");
  const confirmButton = must<HTMLButtonElement>(root, "#confirmButton");
  const resultDetails = must<HTMLElement>(root, "#resultDetails");
  const reasonCode = must<HTMLElement>(root, "#reasonCode");
  const resetButton = must<HTMLButtonElement>(root, "#intakeReset");

  let current = INITIAL_INTAKE_UI_STATE;

  function dispatch(event: IntakeUiEvent): void {
    current = reduceIntakeUiState(current, event);
    render();
  }

  function render(): void {
    result.dataset.state = current.state;
    stateLabel.textContent = STATE_LABELS[current.state];
    messages.textContent = current.message;

    invalidFields.replaceChildren();
    if (current.state === "invalid_input") {
      for (const item of current.issues) {
        const line = document.createElement("div");
        line.textContent = `${item.field}: ${item.message}`;
        invalidFields.appendChild(line);
      }
    }

    confirmPanel.hidden = current.state !== "needs_confirmation";
    confirmFields.replaceChildren();
    assumptionFields.replaceChildren();
    if (current.state === "needs_confirmation" && current.understanding) {
      renderConfirmationFields(root, confirmFields, current.understanding);
      renderAssumptions(root, assumptionFields, current.understanding);
    }

    resultDetails.replaceChildren();
    reasonCode.textContent = "";
    if (current.preview && ["supported_preview", "unsupported", "failed"].includes(current.state)) {
      reasonCode.textContent = current.preview.reasonCode ?? "";
      if (current.preview.config) {
        const heading = document.createElement("h3");
        heading.textContent = "FrictionThresholdConfig 预览";
        const pre = document.createElement("pre");
        pre.textContent = JSON.stringify(current.preview.config, null, 2);
        resultDetails.append(heading, pre);
      }
      const assumptionsHeading = document.createElement("h3");
      assumptionsHeading.textContent = "适用假设";
      resultDetails.appendChild(assumptionsHeading);
      appendTextList(resultDetails, current.preview.assumptions);
    }
  }

  function analyze(intake: WrongQuestionIntake, confirmation?: FrictionPilotConfirmation): void {
    dispatch({ type: "SUBMIT_START", intake, confirmation });
    try {
      const mapped = mapWrongQuestionIntakeToCase(intake);
      if (!mapped.ok) {
        dispatch({ type: "SUBMIT_INVALID", intake, issues: mapped.issues });
        return;
      }
      const understanding = parseFrictionPilot(mapped.value, confirmation);
      const preview = buildFrictionAdapterPreview(understanding);
      dispatch({
        type: "ANALYSIS_RESULT",
        intake,
        confirmation,
        value: understanding.case,
        understanding,
        preview,
      });
    } catch (error) {
      dispatch({
        type: "FAIL",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  form.addEventListener("input", (event) => {
    const target = event.target as HTMLElement | null;
    dispatch({ type: "EDIT", field: target?.id });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const intake = readIntake(root);
    const validation = validateWrongQuestionIntake(intake);
    if (!validation.valid) {
      dispatch({ type: "SUBMIT_INVALID", intake, issues: validation.issues });
      return;
    }
    analyze(intake);
  });

  confirmButton.addEventListener("click", () => {
    if (!current.intake || !current.understanding) {
      dispatch({ type: "FAIL", message: "没有可确认的解析结果。" });
      return;
    }
    analyze(current.intake, collectConfirmation(root, current.understanding));
  });

  resetButton.addEventListener("click", () => {
    form.reset();
    dispatch({ type: "RESET" });
  });

  render();
  return () => current;
}
