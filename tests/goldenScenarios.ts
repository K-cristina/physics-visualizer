import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { runModelConfigSimulation } from "../src/model/simulator.js";
import { simulate } from "../src/legacy/simulator.js";
import { buildScene } from "../src/scene/sceneConfig.js";
import { buildSceneConfig, solveTargets } from "../src/problem/index.js";
import { RuleProblemParser } from "../src/problem/parser/rule.js";

export const PHYS002_TEXT =
  "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8\\mathrm{m}，小球初速度 v_0=2\\mathrm{m/s}，不计空气阻力，g=10\\mathrm{m/s^2}。求：（1）小球在空中运动的时间；（2）小球落地点到抛出点的水平距离；（3）小球落地瞬间的速度大小。";

export const GOLDEN_IDS = ["PHYS-001", "PHYS-002"] as const;
export type GoldenId = (typeof GOLDEN_IDS)[number];

export interface GoldenBaseline {
  schemaVersion: number;
  sceneId: string;
  questionId: string | null;
  tolerances?: {
    goldenNumericEpsilon?: number;
  };
  integrity: {
    algorithm: string;
    hashInput: string;
    sha256: string;
  };
  frames: unknown[];
  events: unknown[];
  answers?: Array<{
    id: string;
    label?: string;
    value: number;
    unit: string;
    basis?: string;
  }>;
}

export interface GoldenRun {
  frames: unknown[];
  events: unknown[];
  answers?: Array<{ id: string; value: number; unit: string; basis?: string }>;
}

export function loadGolden(id: GoldenId): GoldenBaseline {
  const path = new URL(`./golden/${id}-baseline.json`, import.meta.url);
  return JSON.parse(readFileSync(path, "utf8")) as GoldenBaseline;
}

export function canonicalHash(frames: unknown, events: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify({ frames, events }))
    .digest("hex");
}

export async function runGoldenScenario(id: GoldenId): Promise<GoldenRun> {
  if (id === "PHYS-001") {
    const result = simulate(buildScene(), { dt: 0.001 });
    return { frames: result.frames, events: result.events };
  }

  const ir = await new RuleProblemParser().parse({
    questionId: "PHYS-002",
    text: PHYS002_TEXT,
  });
  const config = buildSceneConfig(ir);
  const result = runModelConfigSimulation(config, { dt: 0.001 });
  const answers = solveTargets(ir, config.outputs ?? [], result).map((answer) => ({
    id: answer.id,
    value: answer.value,
    unit: answer.unit,
    basis: answer.basis,
  }));
  return { frames: result.frames, events: result.events, answers };
}
