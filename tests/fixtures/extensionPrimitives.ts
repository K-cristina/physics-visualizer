/**
 * 测试用扩展原语：模拟"新增原语 = 新增文件 + 启动处一次 import"。
 * 本文件被 primitiveRegistry.test.ts 顶部 import 一次，四个 register* 调用即完成注册；
 * 内核的 forces / constraints / motions / events 文件不需要任何改动。
 */
import { registerConstraintFactory } from "../../src/model/constraints.js";
import { registerEventModel } from "../../src/model/events.js";
import { registerForceFactory } from "../../src/model/forces.js";
import { registerMotionModel } from "../../src/model/motions.js";
import type {
  ModelConstraintDef,
  ModelConstraintModel,
  ModelEventModel,
  ModelForceDef,
  ModelForceModel,
  ModelMotionModel,
  ModelPhysicsState,
  ModelSceneConfig,
  ModelVec2,
} from "../../src/model/types.js";

export const TEST_MOTION_ID = "motion.test_uniform";
export const TEST_FORCE_KIND = "test_force";
export const TEST_CONSTRAINT_KIND = "test_constraint";
export const TEST_EVENT_ID = "event.test_reach";

/** 匀速直线运动：x(t) = x0 + v·t，用来证明扩展运动模型能进主循环。 */
export const testUniformMotion: ModelMotionModel = {
  id: TEST_MOTION_ID,
  coords: ["x", "v"],
  initialize(state: ModelPhysicsState): Record<string, number> {
    return { x: state.body.position.x, v: state.body.velocity.x };
  },
  derivative(q: Record<string, number>): Record<string, number> {
    return { x: q.v ?? 0, v: 0 };
  },
  integrate(q: Record<string, number>, ctx, h: number) {
    const nextQ = { x: (q.x ?? 0) + (q.v ?? 0) * h, v: q.v ?? 0 };
    return {
      q: nextQ,
      state: {
        ...ctx.state,
        q: nextQ,
        body: {
          ...ctx.state.body,
          position: { x: nextQ.x, y: ctx.state.body.position.y },
          velocity: { x: nextQ.v, y: 0 },
          acceleration: { x: 0, y: 0 },
        },
        forces: {},
        scalars: {},
      },
    };
  },
  toWorld(q: Record<string, number>, ctx): ModelPhysicsState {
    return {
      ...ctx.state,
      body: {
        ...ctx.state.body,
        position: { x: q.x ?? 0, y: ctx.state.body.position.y },
        velocity: { x: q.v ?? 0, y: 0 },
        acceleration: { x: 0, y: 0 },
      },
    };
  },
};

registerMotionModel(testUniformMotion);

registerForceFactory(TEST_FORCE_KIND, (def: ModelForceDef): ModelForceModel => ({
  id: def.id,
  kind: TEST_FORCE_KIND as ModelForceDef["kind"],
  dependsOn: def.dependsOn,
  evaluate: (): ModelVec2 => ({ x: 1, y: 0 }),
}));

registerConstraintFactory(
  TEST_CONSTRAINT_KIND,
  (def: ModelConstraintDef): ModelConstraintModel => ({
    id: def.id,
    kind: TEST_CONSTRAINT_KIND as ModelConstraintDef["kind"],
    side: def.side,
    toWorld: () => ({ x: 0, y: 0 }),
    tangentAt: () => ({ x: 1, y: 0 }),
    normalAt: () => ({ x: 0, y: 1 }),
    reaction: () => ({ x: 0, y: 0 }),
    residual: () => 0,
    isWithinDomain: () => true,
  }),
);

registerEventModel({
  id: TEST_EVENT_ID,
  type: "TEST_REACH",
  priority: 5,
  fromStages: ["uniform"],
  guard: () => true,
  condition: (ctx) => ctx.state.body.position.x >= 0.05,
  locate(probe, h) {
    let lo = 0;
    let hi = h;
    for (let i = 0; i < 20; i += 1) {
      const mid = (lo + hi) / 2;
      if (probe.hasEvent(probe.integrate(mid))) hi = mid;
      else lo = mid;
    }
    return hi;
  },
  action: () => ({ stageId: "stop" }),
  estimateTime: () => Number.POSITIVE_INFINITY,
} satisfies ModelEventModel);

/** 扩展运动模型可直接构造场景；不需要改 simulator。 */
export function testScene(): ModelSceneConfig {
  const body = {
    id: "probe",
    mass: 1,
    position: { x: 0, y: 0 },
    velocity: { x: 2, y: 0 },
    acceleration: { x: 0, y: 0 },
  };
  return {
    id: "test-extensions",
    units: "SI",
    frame: {
      id: "world-xy-y-up",
      origin: { x: 0, y: 0 },
      basis: { x: { x: 1, y: 0 }, y: { x: 0, y: 1 } },
      gravityDirection: { x: 0, y: -1 },
      plane: "horizontal",
      gravityInPlane: false,
      units: { length: "m", mass: "kg", time: "s", angle: "rad", force: "N", energy: "J" },
      anchorReason: "测试扩展原语",
      ambiguous: false,
    },
    environment: { gravity: 0, airResistance: false, groundY: -1000 },
    bodies: [body],
    geometry: [],
    forces: [],
    constraints: [],
    initial: {
      stageId: "uniform",
      body: { ...body, position: { ...body.position }, velocity: { ...body.velocity } },
      q: { x: 0, v: 2 },
      activeConstraints: [],
    },
    stageGraph: [
      {
        id: "uniform",
        motionId: TEST_MOTION_ID,
        forceIds: [],
        constraintIds: [],
        eventIds: [TEST_EVENT_ID],
      },
      {
        id: "stop",
        motionId: TEST_MOTION_ID,
        forceIds: [],
        constraintIds: [],
        eventIds: [],
        terminal: true,
      },
    ],
    events: [
      {
        id: TEST_EVENT_ID,
        type: "TEST_REACH",
        priority: 5,
        fromStages: ["uniform"],
      },
    ],
    outputs: [],
  };
}
