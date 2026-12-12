/**
 * Independent physics reconstruction for MVP-B.
 *
 * This module intentionally has no runtime or type dependency on the production
 * friction solver. It derives expected values from Newton's second law and
 * explicit integration from the sliding-side initial condition. The production
 * solver output is only an observation to be compared against these values.
 */

export interface IndependentFrictionModel {
  mass: number;
  gravity: number;
  staticFrictionCoefficient: number;
  kineticFrictionCoefficient: number;
  forceGrowthRate: number;
  initialPosition: number;
  initialVelocity: number;
  startTime: number;
  endTime: number;
}

export interface IndependentFrictionExpectations {
  normalForce: number;
  maxStaticFriction: number;
  kineticFriction: number;
  criticalTime: number;
  criticalAppliedForce: number;
  rightLimitAcceleration: number;
  appliedForceAt: (time: number) => number;
  staticFrictionAt: (time: number) => number;
  accelerationAt: (time: number) => number;
  velocityAt: (time: number) => number;
  positionAt: (time: number) => number;
}

/**
 * Vertical balance gives N=mg. Incipient slip is reached when the growing
 * horizontal pull equals the limiting static friction. After slip starts,
 * Newton's second law gives a(t)=(kt-fk)/m. Velocity and position are obtained
 * by integrating a(t) and v(t) from the sliding right-limit boundary.
 */
export function deriveIndependentFrictionExpectations(
  model: IndependentFrictionModel,
): IndependentFrictionExpectations {
  const normalForce = model.mass * model.gravity;
  const maxStaticFriction = model.staticFrictionCoefficient * normalForce;
  const kineticFriction = model.kineticFrictionCoefficient * normalForce;
  const criticalTime = maxStaticFriction / model.forceGrowthRate;
  const criticalAppliedForce = model.forceGrowthRate * criticalTime;
  const rightLimitAcceleration = (criticalAppliedForce - kineticFriction) / model.mass;

  const appliedForceAt = (time: number): number => model.forceGrowthRate * time;
  const staticFrictionAt = (time: number): number => appliedForceAt(time);

  const accelerationAt = (time: number): number =>
    (appliedForceAt(time) - kineticFriction) / model.mass;

  const velocityAt = (time: number): number => {
    if (time <= criticalTime) return model.initialVelocity;
    const duration = time - criticalTime;
    // Integral of (k*s - fk)/m from tc to t, plus the right-limit velocity.
    return (
      model.initialVelocity +
      (model.forceGrowthRate / (2 * model.mass)) * (time * time - criticalTime * criticalTime) -
      (kineticFriction / model.mass) * duration
    );
  };

  const positionAt = (time: number): number => {
    if (time <= criticalTime) {
      return model.initialPosition + model.initialVelocity * (time - model.startTime);
    }
    const duration = time - criticalTime;
    // Integral of v(s) from tc to t, plus the right-limit position.
    return (
      model.initialPosition +
      model.initialVelocity * duration +
      (model.forceGrowthRate / (6 * model.mass)) *
        (time * time * time - criticalTime * criticalTime * criticalTime) -
      ((model.forceGrowthRate * criticalTime * criticalTime) / (2 * model.mass)) * duration -
      (kineticFriction / (2 * model.mass)) * duration * duration
    );
  };

  return {
    normalForce,
    maxStaticFriction,
    kineticFriction,
    criticalTime,
    criticalAppliedForce,
    rightLimitAcceleration,
    appliedForceAt,
    staticFrictionAt,
    accelerationAt,
    velocityAt,
    positionAt,
  };
}
