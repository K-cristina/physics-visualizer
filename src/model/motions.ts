import type { PhysicsScene } from "../scene/types.js";
import type { StageVars } from "../physics/types.js";
import {
  inclineAcceleration,
  initializeIncline,
  integrateIncline,
} from "../physics/stages/incline.js";
import {
  initializeCircular,
  integrateCircular,
} from "../physics/stages/circular.js";
import {
  initializeProjectile,
  integrateProjectile,
} from "../physics/stages/projectile.js";
import {
  legacyStateToModelState,
  modelStateToLegacyState,
} from "./adapters.js";
import type {
  ModelContext,
  ModelMotionModel,
  ModelPhysicsState,
  ModelSceneConfig,
} from "./types.js";

function requireLegacyScene(scene: ModelSceneConfig): PhysicsScene {
  if (!scene.legacyScene) throw new Error("模型场景缺少 legacyScene，无法复用现有积分器");
  return scene.legacyScene;
}

function qFromVars(vars: StageVars): Record<string, number> {
  switch ("s" in vars ? "incline" : "theta" in vars ? "circular" : "projectile") {
    case "incline": {
      const v = vars as { s: number; v: number };
      return { s: v.s, v: v.v };
    }
    case "circular": {
      const v = vars as { theta: number; v: number; dir: 1 | -1; N: number };
      return { theta: v.theta, v: v.v, dir: v.dir, N: v.N };
    }
    default: {
      const v = vars as {
        t: number;
        x0: number;
        y0: number;
        vx0: number;
        vy0: number;
      };
      return { t: v.t, x0: v.x0, y0: v.y0, vx0: v.vx0, vy0: v.vy0 };
    }
  }
}

function varsFromQ(stageId: string, q: Record<string, number>): StageVars {
  if (stageId === "incline") {
    return { s: q.s ?? 0, v: q.v ?? 0 };
  }
  if (stageId === "circular") {
    return {
      theta: q.theta ?? 0,
      v: q.v ?? 0,
      dir: q.dir === -1 ? -1 : 1,
      N: q.N ?? 0,
    };
  }
  return {
    t: q.t ?? 0,
    x0: q.x0 ?? 0,
    y0: q.y0 ?? 0,
    vx0: q.vx0 ?? 0,
    vy0: q.vy0 ?? 0,
  };
}

function integrateWith(
  ctx: ModelContext,
  q: Record<string, number>,
  h: number,
  integrate: (scene: PhysicsScene, vars: never, state: ReturnType<typeof modelStateToLegacyState>, step: number) => { vars: StageVars; state: ReturnType<typeof modelStateToLegacyState> },
): { q: Record<string, number>; state: ModelPhysicsState } {
  const legacyScene = requireLegacyScene(ctx.scene);
  const legacyState = modelStateToLegacyState(ctx.state);
  const vars = varsFromQ(ctx.state.stageId, q);
  const result = integrate(legacyScene, vars as never, legacyState, h);
  const state = legacyStateToModelState(
    result.state,
    result.vars,
    ctx.state.body.id,
    legacyScene.object.mass,
  );
  return { q: qFromVars(result.vars), state };
}

export const inclineMotionModel: ModelMotionModel = {
  id: "motion.incline",
  coords: ["s", "v"],
  initialize(state: ModelPhysicsState, scene: ModelSceneConfig): Record<string, number> {
    const legacyScene = requireLegacyScene(scene);
    const vars = initializeIncline(legacyScene, modelStateToLegacyState(state));
    return qFromVars(vars);
  },
  derivative(q: Record<string, number>, ctx: ModelContext): Record<string, number> {
    const legacyScene = requireLegacyScene(ctx.scene);
    return { s: q.v ?? 0, v: inclineAcceleration(legacyScene, (q.v ?? 0) >= 0 ? 1 : -1) };
  },
  integrate(q: Record<string, number>, ctx: ModelContext, h: number) {
    return integrateWith(ctx, q, h, (scene, vars, state, step) =>
      integrateIncline(scene, vars, state, step),
    );
  },
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelPhysicsState {
    return this.integrate(q, ctx, 0).state;
  },
};

export const circularMotionModel: ModelMotionModel = {
  id: "motion.circular",
  coords: ["theta", "v", "dir", "N"],
  initialize(state: ModelPhysicsState, scene: ModelSceneConfig): Record<string, number> {
    const legacyScene = requireLegacyScene(scene);
    const vars = initializeCircular(legacyScene, modelStateToLegacyState(state));
    return qFromVars(vars);
  },
  derivative(q: Record<string, number>, ctx: ModelContext): Record<string, number> {
    const legacyScene = requireLegacyScene(ctx.scene);
    const dir = q.dir === -1 ? -1 : 1;
    return {
      theta: (dir * (q.v ?? 0)) / legacyScene.circularTrack.radius,
      v: -dir * legacyScene.gravity * Math.cos(q.theta ?? 0),
    };
  },
  integrate(q: Record<string, number>, ctx: ModelContext, h: number) {
    return integrateWith(ctx, q, h, (scene, vars, state, step) =>
      integrateCircular(scene, vars, state, step),
    );
  },
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelPhysicsState {
    return this.integrate(q, ctx, 0).state;
  },
};

export const projectileMotionModel: ModelMotionModel = {
  id: "motion.projectile",
  coords: ["t", "x0", "y0", "vx0", "vy0"],
  initialize(state: ModelPhysicsState): Record<string, number> {
    return qFromVars(initializeProjectile(modelStateToLegacyState(state)));
  },
  derivative(q: Record<string, number>, ctx: ModelContext): Record<string, number> {
    return {
      t: 1,
      x0: 0,
      y0: 0,
      vx0: 0,
      vy0: -ctx.scene.environment.gravity,
    };
  },
  integrate(q: Record<string, number>, ctx: ModelContext, h: number) {
    return integrateWith(ctx, q, h, (scene, vars, state, step) =>
      integrateProjectile(scene, vars, state, step),
    );
  },
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelPhysicsState {
    return this.integrate(q, ctx, 0).state;
  },
};

export const settledMotionModel: ModelMotionModel = {
  id: "motion.none",
  coords: [],
  initialize(): Record<string, number> {
    return {};
  },
  derivative(): Record<string, number> {
    return {};
  },
  integrate(_q: Record<string, number>, ctx: ModelContext) {
    return { q: {}, state: ctx.state };
  },
  toWorld(_q: Record<string, number>, ctx: ModelContext): ModelPhysicsState {
    return ctx.state;
  },
};

export interface ModelMotionRegistry {
  get(id: string): ModelMotionModel | undefined;
  forStage(stageId: string): ModelMotionModel;
}

export function createMotionRegistry(scene: ModelSceneConfig): ModelMotionRegistry {
  const models = new Map<string, ModelMotionModel>([
    [inclineMotionModel.id, inclineMotionModel],
    [circularMotionModel.id, circularMotionModel],
    [projectileMotionModel.id, projectileMotionModel],
    [settledMotionModel.id, settledMotionModel],
  ]);

  return {
    get(id: string): ModelMotionModel | undefined {
      return models.get(id);
    },
    forStage(stageId: string): ModelMotionModel {
      const stage = scene.stageGraph.find((item) => item.id === stageId);
      if (!stage) throw new Error(`阶段 ${stageId} 不在 stageGraph 中`);
      const model = models.get(stage.motionId);
      if (!model) throw new Error(`运动模型 ${stage.motionId} 未注册`);
      return model;
    },
  };
}
