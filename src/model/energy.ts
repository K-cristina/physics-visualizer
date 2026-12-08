import type { ModelPhysicsState, ModelSceneConfig, ModelSimulationResult } from "./types.js";

export interface EnergySample {
  time: number;
  kinetic: number;
  gravitational: number;
  spring: number;
  total: number;
}

export interface EnergyReport {
  samples: EnergySample[];
  initial: number;
  final: number;
  maxDrift: number;
  tolerance: number;
  conserved: boolean;
}

function massOf(state: ModelPhysicsState, config: ModelSceneConfig): number {
  if (state.body.mass > 0) return state.body.mass;
  return config.bodies[0]?.mass ?? 1;
}

export function energyOf(
  state: ModelPhysicsState,
  config: ModelSceneConfig,
): EnergySample {
  const mass = massOf(state, config);
  const speed = Math.hypot(state.body.velocity.x, state.body.velocity.y);
  const kinetic = 0.5 * mass * speed * speed;
  const gravitational =
    mass * config.environment.gravity * (state.body.position.y - config.environment.groundY);
  const spring = state.scalars.springEnergy ?? 0;
  return {
    time: state.time,
    kinetic,
    gravitational,
    spring,
    total: kinetic + gravitational + spring,
  };
}

/** 横切校验器：只读求解结果，不参与求解，也不写入被 golden 哈希的 frames/events。 */
export function analyzeEnergy(
  result: ModelSimulationResult,
  config: ModelSceneConfig,
  tolerance = 1e-5,
): EnergyReport {
  const samples = result.frames.map((state) => energyOf(state, config));
  if (samples.length === 0) {
    return {
      samples,
      initial: 0,
      final: 0,
      maxDrift: 0,
      tolerance,
      conserved: true,
    };
  }

  const initial = samples[0].total;
  const maxDrift = samples.reduce(
    (max, sample) => Math.max(max, Math.abs(sample.total - initial)),
    0,
  );
  return {
    samples,
    initial,
    final: samples[samples.length - 1].total,
    maxDrift,
    tolerance,
    conserved: maxDrift <= tolerance,
  };
}
