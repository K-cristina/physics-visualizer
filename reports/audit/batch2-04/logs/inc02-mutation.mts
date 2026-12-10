/**
 * B2-04-01 只读审计 mutation 探针（INC-02）
 * 验证：改 geometry/gravity/friction id 后 Config 引用是否同步；theta/sin/cos 一致性；mu 边界；v0 变化。
 * 不修改任何生产代码/测试/基线。
 */
import { RuleProblemParser } from "../../../../src/problem/parser/rule.js";
import { buildSceneConfig, ProblemBuildError } from "../../../../src/problem/builder.js";
import type { ProblemIR } from "../../../../src/problem/types.js";

const TEXT =
  "物块以10 m/s的初速度沿倾角37°的粗糙斜面向上滑动，已知sin37°=0.6、cos37°=0.8，动摩擦因数μ=0.5，g取10 m/s²。求最大上滑距离并判断物块是否返回，若返回求滑回底端时的速度。";

async function base(): Promise<ProblemIR> {
  const ir = await new RuleProblemParser().parse({ questionId: "INC-02-MUT", text: TEXT });
  return JSON.parse(JSON.stringify(ir)) as ProblemIR;
}

function attempt(name: string, fn: () => void) {
  try {
    fn();
    console.log(`${name}: OK`);
  } catch (error) {
    if (error instanceof ProblemBuildError) {
      console.log(`${name}: ProblemBuildError reason=${error.reason} msg=${error.message}`);
    } else {
      console.log(`${name}: OTHER_ERROR ${String(error)}`);
    }
  }
}

async function main() {
  // M1: 修改 IR geometry.incline 的 id
  {
    const ir = await base();
    ir.geometry[0].id = "rampX";
    attempt("M1-geometry-id", () => {
      const c = buildSceneConfig(ir);
      console.log(
        "config.geometry ids=" +
          JSON.stringify(c.geometry.map((g) => g.id)) +
          " stageGeometry=" +
          JSON.stringify(c.stageGraph.map((s) => s.geometryId)) +
          " forceGeometry=" +
          JSON.stringify(c.forces.map((f) => f.geometryId)) +
          " eventGeometry=" +
          JSON.stringify(c.events.map((e) => e.geometryId)),
      );
    });
  }
  // M2: 修改 gravity force id
  {
    const ir = await base();
    const g = ir.forces.find((f) => f.type === "gravity")!;
    g.id = "myGravity";
    attempt("M2-gravity-id", () => {
      const c = buildSceneConfig(ir);
      console.log("config.forceIds=" + JSON.stringify(c.forces.map((f) => f.id)) + " stageForceIds=" + JSON.stringify(c.stageGraph.map((s) => s.forceIds)));
    });
  }
  // M3: 修改 friction force id
  {
    const ir = await base();
    const f = ir.forces.find((x) => x.type === "friction")!;
    f.id = "myFriction";
    attempt("M3-friction-id", () => {
      const c = buildSceneConfig(ir);
      console.log("config.forceIds=" + JSON.stringify(c.forces.map((x) => x.id)) + " stageForceIds=" + JSON.stringify(c.stageGraph.map((s) => s.forceIds)));
    });
  }
  // M4: theta/sin/cos 一致性：sin_theta 改 0.5、cos 留 0.8、theta 留 37
  {
    const ir = await base();
    ir.givens.find((g) => g.id === "sin_theta")!.value = 0.5;
    attempt("M4-sin-conflict", () => {
      const c = buildSceneConfig(ir);
      console.log("slopeAngle=" + (c.geometry[0] as { slopeAngle?: number }).slopeAngle + " (theta still 37, sin_theta=0.5 -> asin=0.5236)");
    });
  }
  // M5: cos_theta 冲突（theta=37,sin=0.6,cos 改为 0.9）
  {
    const ir = await base();
    ir.givens.find((g) => g.id === "cos_theta")!.value = 0.9;
    attempt("M5-cos-conflict", () => {
      const c = buildSceneConfig(ir);
      console.log("slopeAngle=" + (c.geometry[0] as { slopeAngle?: number }).slopeAngle + " (cos_theta=0.9 被忽略?)");
    });
  }
  // M6: mu 边界 sinθ<=μcosθ（mu=1.0, sin=0.6,cos=0.8 -> 0.6<=0.8）
  {
    const ir = await base();
    ir.givens.find((g) => g.id === "mu")!.value = 1.0;
    attempt("M6-mu-boundary", () => {
      const c = buildSceneConfig(ir);
      console.log("built with mu=1.0 forces=" + JSON.stringify(c.forces.map((f) => f.coefficient)));
    });
  }
  // M7: v0 变化 -> q.v 与 max distance 派生
  {
    const ir = await base();
    ir.givens.find((g) => g.id === "v0")!.value = 5;
    attempt("M7-v0-change", () => {
      const c = buildSceneConfig(ir);
      console.log("initial.q=" + JSON.stringify(c.initial.q) + " initial.velocity=" + JSON.stringify(c.initial.body.velocity));
    });
  }
  // M8: 追加 friction 重复 force
  {
    const ir = await base();
    ir.forces.push({ id: "force.friction2", type: "friction", targetObject: "block", sourceType: "physical_model" });
    attempt("M8-extra-force", () => {
      const c = buildSceneConfig(ir);
      console.log("built config forces=" + JSON.stringify(c.forces.map((f) => f.id)));
    });
  }
  // M9: 删除 gravity force
  {
    const ir = await base();
    ir.forces = ir.forces.filter((f) => f.type !== "gravity");
    attempt("M9-missing-gravity", () => {
      const c = buildSceneConfig(ir);
      console.log("built config forces=" + JSON.stringify(c.forces.map((f) => f.id)));
    });
  }
  // M10: 追加 turning_point candidate event
  {
    const ir = await base();
    ir.candidateEvents.push({ id: "event.turn", type: "turning_point", objectId: "block", sourceType: "inferred", verification: "pending_physics" });
    attempt("M10-turning-point-candidate", () => {
      const c = buildSceneConfig(ir);
      console.log("config.events=" + JSON.stringify(c.events.map((e) => e.id)));
    });
  }
  // M11: 追加 reach_position candidate event
  {
    const ir = await base();
    ir.candidateEvents.push({ id: "event.reach", type: "reach_position", objectId: "block", sourceType: "inferred", verification: "pending_physics" });
    attempt("M11-reach-position-candidate", () => {
      const c = buildSceneConfig(ir);
      console.log("config.events=" + JSON.stringify(c.events.map((e) => e.id)));
    });
  }
  // M12: 追加未知 target
  {
    const ir = await base();
    ir.targets.push({ id: "unknown_xyz", label: "?", unit: "m" });
    attempt("M12-unknown-target", () => {
      const c = buildSceneConfig(ir);
      console.log("config.outputs=" + JSON.stringify((c.outputs ?? []).map((o) => o.id)));
    });
  }
  // M13: 重复 target
  {
    const ir = await base();
    ir.targets.push({ ...ir.targets[0] });
    attempt("M13-duplicate-target", () => {
      const c = buildSceneConfig(ir);
      console.log("config.outputs=" + JSON.stringify((c.outputs ?? []).map((o) => o.id)));
    });
  }
}

main().catch((error) => {
  console.error("MUTATION-PROBE-FAILED");
  console.error(error);
  process.exitCode = 1;
});
