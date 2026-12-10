/**
 * B2-04-01 只读审计探针（INC-02）
 * 用途：捕获真实 IR、Config、调用链、事件切换与答案证据。
 * 本脚本不修改任何 src / tests / golden / benchmark / 项目文档。
 * 运行：node --import tsx --test 之外的普通运行方式：
 *   node --import tsx reports/audit/batch2-04/logs/inc02-probe.mts <section>
 * sections: ir | config | chain | events | answers | all
 */
import { RuleProblemParser } from "../../../../src/problem/parser/rule.js";
import { buildSceneConfig } from "../../../../src/problem/builder.js";
import { runModelConfigSimulation } from "../../../../src/model/simulator.js";
import { solveTargets } from "../../../../src/problem/solve.js";
import { getScenarioRecipe } from "../../../../src/problem/scenarios/registry.js";
import {
  inspectBridge,
  toModelEventType,
  toModelForceKind,
  toModelGeometryKind,
  toModelId,
} from "../../../../src/problem/bridge.js";
import type { ProblemIR } from "../../../../src/problem/types.js";
import type { ModelSceneConfig } from "../../../../src/model/types.js";

// 任务卡 §6.1 指定的题面（不含 benchmark 中的“题目附注称物块到达最高点后静止不动”一句）
const TEXT_TASKCARD =
  "物块以10 m/s的初速度沿倾角37°的粗糙斜面向上滑动，已知sin37°=0.6、cos37°=0.8，动摩擦因数μ=0.5，g取10 m/s²。求最大上滑距离并判断物块是否返回，若返回求滑回底端时的速度。";
// benchmark 原始题面（含附注），用于对照
const TEXT_BENCHMARK =
  "物块以10 m/s的初速度沿倾角37°的粗糙斜面向上滑动，已知sin37°=0.6、cos37°=0.8，动摩擦因数μ=0.5，g取10 m/s²。题目附注称物块到达最高点后静止不动。求最大上滑距离并判断物块是否返回，若返回求滑回底端时的速度。";

const section = process.argv[2] ?? "all";
const want = (name: string) => section === "all" || section === name;

async function parseInc02(text: string, questionId: string): Promise<ProblemIR> {
  const ir = await new RuleProblemParser().parse({ questionId, text });
  return ir;
}

function summarizeIR(ir: ProblemIR) {
  return {
    scenario: ir.scenario,
    status: ir.status,
    givens: ir.givens,
    bodies: ir.bodies,
    geometry: ir.geometry,
    forces: ir.forces,
    constraints: ir.constraints,
    candidateEvents: ir.candidateEvents,
    motionStages: ir.motionStages,
    relations: ir.relations,
    initialConditions: ir.initialConditions,
    targets: ir.targets,
    frame: ir.frame,
    unknowns: ir.unknowns,
  };
}

function printIR() {
  const irTask = undefined as unknown as ProblemIR; // placeholder, assigned below
  void irTask;
}

async function main() {
  const irTask = await parseInc02(TEXT_TASKCARD, "INC-02");
  const irBench = await parseInc02(TEXT_BENCHMARK, "INC-02-BENCH");

  if (want("ir")) {
    console.log("=== IR-CAPTURE: task-card text (questionId=INC-02) ===");
    console.log(JSON.stringify(summarizeIR(irTask), null, 2));
    console.log("=== IR-CAPTURE: benchmark text (questionId=INC-02-BENCH) ===");
    console.log(JSON.stringify(summarizeIR(irBench), null, 2));
    console.log("=== IR-EQUALITY (task-card vs benchmark, ignore questionId/sceneId/source.text) ===");
    const a = { ...summarizeIR(irTask) } as Record<string, unknown>;
    const b = { ...summarizeIR(irBench) } as Record<string, unknown>;
    for (const key of ["givens", "bodies", "geometry", "forces", "candidateEvents", "targets"]) {
      console.log(
        `${key}: ${JSON.stringify(a[key]) === JSON.stringify(b[key]) ? "SAME" : "DIFFER"}`,
      );
    }
  }

  const config: ModelSceneConfig = buildSceneConfig(irTask);
  const recipe = getScenarioRecipe(irTask.scenario.kind)!;
  const recipeOutputs = recipe.outputs(irTask);

  if (want("config")) {
    console.log("=== CONFIG-CAPTURE: buildSceneConfig(IR) ===");
    console.log(JSON.stringify(config, null, 2));
    console.log("=== OUTPUTS: recipe.outputs(ir) ===");
    console.log(JSON.stringify(recipeOutputs, null, 2));
    console.log("=== OUTPUTS: config.outputs ===");
    console.log(JSON.stringify(config.outputs, null, 2));
    console.log("=== OUTPUTS-EQUALITY (recipe.outputs vs config.outputs) ===");
    console.log(JSON.stringify(recipeOutputs) === JSON.stringify(config.outputs) ? "SAME" : "DIFFER");
  }

  if (want("chain")) {
    console.log("=== CALL-CHAIN: bridge translation on real IR ===");
    for (const g of irTask.geometry) {
      console.log(
        `geometry id=${g.id} kind=${g.kind} -> toModelId=${toModelId("geometry", g.id)} toModelGeometryKind=${String(toModelGeometryKind(g.kind))}`,
      );
    }
    for (const f of irTask.forces) {
      console.log(
        `force id=${f.id} type=${f.type} -> toModelId=${toModelId("force", f.id)} toModelForceKind=${String(toModelForceKind(f.type))}`,
      );
    }
    for (const e of irTask.candidateEvents) {
      console.log(
        `candidateEvent id=${e.id} type=${e.type} -> toModelId=${toModelId("event", e.id)} toModelEventType=${String(toModelEventType(e.type))}`,
      );
    }
    console.log("inspectBridge(ir) =", JSON.stringify(inspectBridge(irTask)));
    console.log("=== CALL-CHAIN: config ids actually produced ===");
    console.log("config.geometry ids:", JSON.stringify(config.geometry.map((g) => g.id)));
    console.log("config.forces ids:", JSON.stringify(config.forces.map((f) => f.id)));
    console.log("config.events:", JSON.stringify(config.events));
    console.log("config.stageGraph:", JSON.stringify(config.stageGraph));
    console.log("config.initial:", JSON.stringify(config.initial));
  }

  let eventsSectionPrinted = false;
  if (want("events")) {
    eventsSectionPrinted = true;
    const result = runModelConfigSimulation(config, { dt: 0.001 });
    console.log("=== EVENT-TRANSITION: event list ===");
    console.log(JSON.stringify(result.events, null, 2));
    const turn = result.events.find((e) => e.type === "TURN_AT_REST");
    const lineEnd = result.events.find((e) => e.type === "LINE_END");
    console.log("=== EVENT-TRANSITION: timing ===");
    console.log(JSON.stringify({ turn, lineEnd }, null, 2));

    console.log("=== EVENT-TRANSITION: key frames ===");
    const frames = result.frames;
    // 首帧
    console.log("frame[0]:", JSON.stringify(frames[0]));
    if (turn) {
      const idx = frames.findIndex((f) => f.time === turn.time);
      console.log(`TURN frame index=${idx} time=${turn.time}:`, JSON.stringify(frames[idx]));
      if (idx > 0) console.log(`PRE-TURN frame index=${idx - 1}:`, JSON.stringify(frames[idx - 1]));
      if (idx >= 0 && idx + 1 < frames.length)
        console.log(
          `POST-TURN(frame idx=${idx + 1}):`,
          JSON.stringify(frames[idx + 1]),
        );
      // 检查位置连续性：事件帧 position vs 紧邻前后帧 position
      if (idx > 0 && idx + 1 < frames.length) {
        const pPre = frames[idx - 1].body.position;
        const pAt = frames[idx].body.position;
        const pPost = frames[idx + 1].body.position;
        const d = (x: { x: number; y: number }, y: { x: number; y: number }) =>
          Math.hypot(x.x - y.x, x.y - y.y);
        console.log("=== EVENT-TRANSITION: position continuity (world xy) ===");
        console.log(`pre->turn distance = ${d(pPre, pAt)}`);
        console.log(`turn->post distance = ${d(pAt, pPost)}`);
        console.log("positions:", JSON.stringify({ pPre, pAt, pPost }));
      }
    }
    const last = frames[frames.length - 1];
    console.log("LAST frame:", JSON.stringify(last));
    if (lineEnd) {
      const idxEnd = frames.findIndex((f) => f.time === lineEnd.time);
      console.log(`LINE_END frame index=${idxEnd}:`, JSON.stringify(frames[idxEnd]));
    }
    console.log("=== EVENT-TRANSITION: q.s trajectory samples ===");
    const sampleEvery = Math.max(1, Math.floor(frames.length / 8));
    for (let i = 0; i < frames.length; i += sampleEvery) {
      const f = frames[i];
      console.log(
        `frame[${i}] stage=${f.stageId} t=${f.time.toFixed(6)} q.s=${f.q.s?.toFixed(6)} pos=(${f.body.position.x.toFixed(6)},${f.body.position.y.toFixed(6)})`,
      );
    }
  }

  if (want("answers")) {
    if (!eventsSectionPrinted) {
      // no shared result needed
    }
    const result = runModelConfigSimulation(config, { dt: 0.001 });
    const answers = solveTargets(irTask, config.outputs ?? [], result);
    console.log("=== ANSWERS: solveTargets(config.outputs) ===");
    console.log(JSON.stringify(answers, null, 2));
  }
}

main().catch((error) => {
  console.error("PROBE-FAILED");
  console.error(error);
  process.exitCode = 1;
});
