import {
  approximate,
  exactDecimal,
  exactDivide,
  exactInteger,
  exactMultiply,
  exactSubtract,
  exactAdd,
  type ExactValue,
} from "./exactValue.js";
import type { FrictionTeachingViewModel } from "./types.js";

/**
 * PHYS-FRICTION-001 精确表达来源映射（P2-004-003）。
 *
 * 所有 exact 值只来自 ViewModel 中已声明的解析参数/教学读数，经过受控十进制
 * 构造与符号算术派生；不从动画帧或任意 IEEE-754 浮点反推分数/根式。
 * solver 数值仍由 ViewModel 提供，本模块只做展示层精确化，不重算物理。
 */
export interface ExactFrictionCase {
  readonly mass: ExactValue;
  readonly gravity: ExactValue;
  readonly staticCoefficient: ExactValue;
  readonly kineticCoefficient: ExactValue;
  readonly forceGrowthRate: ExactValue;
  readonly startTime: ExactValue;
  readonly endTime: ExactValue;
  readonly normalForce: ExactValue;
  readonly maxStaticFriction: ExactValue;
  readonly kineticFriction: ExactValue;
  readonly criticalTime: ExactValue;
  readonly rightAcceleration: ExactValue;
  readonly endpointAppliedForce: ExactValue;
  readonly endpointAcceleration: ExactValue;
  readonly endpointVelocity: ExactValue;
  readonly endpointPosition: ExactValue;
}

const PARAMETER_DECIMAL_PLACES = 6;
const DISPLAY_DECIMAL_PLACES = 3;
const TIME_EPS = 1e-9;

function parameter(value: number): ExactValue {
  return exactDecimal(value, PARAMETER_DECIMAL_PLACES, "parameter");
}

function near(a: number, b: number): boolean {
  return Math.abs(a - b) <= TIME_EPS;
}

function squared(value: ExactValue): ExactValue {
  return exactMultiply(value, value);
}

/** 仅使用 vm.parameters 的显式十进制来源，推导本案例固定关键量的精确表达。 */
export function buildExactFrictionCase(vm: FrictionTeachingViewModel): ExactFrictionCase {
  const mass = parameter(vm.parameters.mass);
  const gravity = parameter(vm.parameters.gravity);
  const staticCoefficient = parameter(vm.parameters.staticFrictionCoefficient);
  const kineticCoefficient = parameter(vm.parameters.kineticFrictionCoefficient);
  const forceGrowthRate = parameter(vm.parameters.forceGrowthRate);
  const startTime = parameter(vm.parameters.startTime);
  const endTime = parameter(vm.parameters.endTime);

  const normalForce = exactMultiply(mass, gravity);
  const maxStaticFriction = exactMultiply(normalForce, staticCoefficient);
  const kineticFriction = exactMultiply(normalForce, kineticCoefficient);
  const criticalTime = exactDivide(maxStaticFriction, forceGrowthRate);
  const rightAcceleration = exactDivide(
    exactSubtract(maxStaticFriction, kineticFriction),
    mass,
  );

  // 滑动阶段令 τ = t − tc：a(τ) = (k/m)τ + a(tc+)，
  // v(τ) = (k/2m)τ² + a(tc+)τ，x(τ) = (k/6m)τ³ + [a(tc+)/2]τ²。
  // 这是符号公式求值，不是从 solver 浮点猜精确形式。
  const tau = exactSubtract(endTime, criticalTime);
  const halfKOverMass = exactDivide(forceGrowthRate, exactMultiply(exactInteger(2, "derived-symbolic"), mass));
  const sixthKOverMass = exactDivide(forceGrowthRate, exactMultiply(exactInteger(6, "derived-symbolic"), mass));
  const endpointAppliedForce = exactMultiply(forceGrowthRate, endTime);
  const endpointAcceleration = exactDivide(
    exactSubtract(endpointAppliedForce, kineticFriction),
    mass,
  );
  const endpointVelocity = exactAdd(
    exactMultiply(halfKOverMass, squared(tau)),
    exactMultiply(rightAcceleration, tau),
  );
  const endpointPosition = exactAdd(
    exactMultiply(sixthKOverMass, exactMultiply(squared(tau), tau)),
    exactMultiply(exactDivide(rightAcceleration, exactInteger(2, "derived-symbolic")), squared(tau)),
  );

  return {
    mass,
    gravity,
    staticCoefficient,
    kineticCoefficient,
    forceGrowthRate,
    startTime,
    endTime,
    normalForce,
    maxStaticFriction,
    kineticFriction,
    criticalTime,
    rightAcceleration,
    endpointAppliedForce,
    endpointAcceleration,
    endpointVelocity,
    endpointPosition,
  };
}

export interface CaseDisplayValues {
  readonly time: ExactValue;
  readonly position: ExactValue;
  readonly velocity: ExactValue;
  readonly acceleration: ExactValue;
  readonly appliedForce: ExactValue;
  readonly friction: ExactValue;
  readonly normalForce: ExactValue;
  readonly gravity: ExactValue;
  readonly staticFriction: ExactValue;
  readonly staticAcceleration: ExactValue;
  readonly slidingFriction: ExactValue;
  readonly slidingAcceleration: ExactValue;
}

function solverApproximate(value: number): ExactValue {
  return approximate(value, DISPLAY_DECIMAL_PLACES, "solver-approximate");
}

/** B/C 与边界统一展示值：可证明的解析点用 exact，其余 solver 读数显式标近似。 */
export function caseDisplayValues(
  vm: FrictionTeachingViewModel,
  exactCase: ExactFrictionCase,
): CaseDisplayValues {
  const r = vm.readings;
  const zero = exactInteger(0, "analytic-reading");
  const atStart = near(vm.time, vm.parameters.startTime);
  const atEnd = near(vm.time, vm.parameters.endTime);
  const atCritical = vm.boundary.isCriticalBoundary;

  const time = atCritical
    ? exactCase.criticalTime
    : atStart
      ? exactCase.startTime
      : atEnd
        ? exactCase.endTime
        : solverApproximate(vm.time);

  const base = {
    time,
    normalForce: exactCase.normalForce,
    gravity: exactCase.normalForce,
    staticFriction: exactCase.maxStaticFriction,
    staticAcceleration: zero,
    slidingFriction: exactCase.kineticFriction,
    slidingAcceleration: exactCase.rightAcceleration,
  };

  if (r.stage === "static") {
    if (atCritical) {
      return {
        ...base,
        position: zero,
        velocity: zero,
        acceleration: zero,
        appliedForce: exactCase.maxStaticFriction,
        friction: exactCase.maxStaticFriction,
      };
    }
    if (atStart) {
      return {
        ...base,
        position: zero,
        velocity: zero,
        acceleration: zero,
        appliedForce: zero,
        friction: zero,
      };
    }
    const appliedForce = solverApproximate(r.appliedForce);
    return {
      ...base,
      position: zero,
      velocity: zero,
      acceleration: zero,
      appliedForce,
      friction: appliedForce,
    };
  }

  if (atEnd) {
    return {
      ...base,
      position: exactCase.endpointPosition,
      velocity: exactCase.endpointVelocity,
      acceleration: exactCase.endpointAcceleration,
      appliedForce: exactCase.endpointAppliedForce,
      friction: exactCase.kineticFriction,
    };
  }

  return {
    ...base,
    position: solverApproximate(r.position),
    velocity: solverApproximate(r.velocity),
    acceleration: solverApproximate(r.acceleration),
    appliedForce: solverApproximate(r.appliedForce),
    friction: exactCase.kineticFriction,
  };
}
