import type { ProblemSolvingCase } from "../contracts/types.js";
import type {
  FrictionPilotConfirmation,
  FrictionPilotUnderstanding,
} from "../understanding/frictionPilotParser.js";
import type { FrictionAdapterPreview } from "../solving/frictionAdapterPreview.js";
import type { IntakeIssue, WrongQuestionIntake } from "./wrongQuestionIntake.js";

export type IntakeViewState =
  | "empty"
  | "invalid_input"
  | "analyzing"
  | "needs_confirmation"
  | "supported_preview"
  | "unsupported"
  | "failed"
  | "editing";

export interface IntakeUiState {
  state: IntakeViewState;
  intake?: WrongQuestionIntake;
  confirmation?: FrictionPilotConfirmation;
  value?: ProblemSolvingCase;
  understanding?: FrictionPilotUnderstanding;
  preview?: FrictionAdapterPreview;
  message: string;
  issues: IntakeIssue[];
}

export type IntakeUiEvent =
  | { type: "EDIT"; field?: string }
  | { type: "SUBMIT_START"; intake: WrongQuestionIntake; confirmation?: FrictionPilotConfirmation }
  | { type: "SUBMIT_INVALID"; intake: WrongQuestionIntake; issues: IntakeIssue[] }
  | {
      type: "ANALYSIS_RESULT";
      intake: WrongQuestionIntake;
      confirmation?: FrictionPilotConfirmation;
      value: ProblemSolvingCase;
      understanding: FrictionPilotUnderstanding;
      preview: FrictionAdapterPreview;
    }
  | { type: "FAIL"; message: string }
  | { type: "RESET" };

export const INITIAL_INTAKE_UI_STATE: IntakeUiState = {
  state: "empty",
  message: "填写题目原文与疑问后开始分析。",
  issues: [],
};

/** Pure reducer: every transition is driven by an actual local event, never a timer. */
export function reduceIntakeUiState(
  current: IntakeUiState,
  event: IntakeUiEvent,
): IntakeUiState {
  switch (event.type) {
    case "EDIT":
      return {
        state: "editing",
        intake: current.intake,
        message: event.field
          ? `已修改「${event.field}」，之前的解析与预览已失效。`
          : "输入已修改，之前的解析与预览已失效。",
        issues: [],
      };
    case "SUBMIT_START":
      return {
        state: "analyzing",
        intake: event.intake,
        confirmation: event.confirmation,
        message: "正在本地确定性解析题目条件……",
        issues: [],
      };
    case "SUBMIT_INVALID":
      return {
        state: "invalid_input",
        intake: event.intake,
        issues: event.issues,
        message: "输入不合法，请修正标记字段后重试。",
      };
    case "ANALYSIS_RESULT": {
      const base: IntakeUiState = {
        state: "failed",
        intake: event.intake,
        confirmation: event.confirmation,
        value: event.value,
        understanding: event.understanding,
        preview: event.preview,
        message: "无法决定下一步状态。",
        issues: [],
      };
      if (event.preview.status === "needs_confirmation") {
        return { ...base, state: "needs_confirmation", message: event.preview.explanation };
      }
      if (event.preview.status === "supported") {
        return { ...base, state: "supported_preview", message: event.preview.explanation };
      }
      return { ...base, state: "unsupported", message: event.preview.explanation };
    }
    case "FAIL":
      return { ...current, state: "failed", message: event.message };
    case "RESET":
      return INITIAL_INTAKE_UI_STATE;
  }
}
