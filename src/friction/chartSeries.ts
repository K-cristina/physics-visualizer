import { toTeachingBoundary, toTeachingReadings } from "./teachingViewModel.js";
import type {
  FrictionEventType,
  FrictionStage,
  FrictionTeachingBoundary,
  FrictionTeachingReadings,
  FrictionTeachingViewModel,
  FrictionThresholdFrame,
  FrictionThresholdResult,
} from "./types.js";

/**
 * 五条曲线的强类型数据层（P1-02）。
 *
 * 职责边界：
 * - 采样点只读取 result.frames，不在本模块重算物理；
 * - 任意时刻游标委托 P1-01 的 toTeachingReadings / toTeachingBoundary；
 * - 临界双值读取事件帧的 slipRightLimit，side 显式标记，不依赖排序。
 * 本模块不含计时器、播放状态或第二套求解器。
 */

export type FrictionChartSeriesId =
  | "force-applied"
  | "force-friction"
  | "acceleration"
  | "velocity"
  | "position";

/** normal 为普通采样点；left/right 仅用于临界事件同一横坐标的双值点。 */
export type FrictionChartPointSide = "normal" | "left" | "right";

export interface FrictionChartSeriesMeta {
  id: FrictionChartSeriesId;
  /** 中文名称 */
  name: string;
  /** 中文图题（含符号） */
  title: string;
  /** 物理量符号 */
  symbol: string;
  /** SI 单位，始终展示 */
  unit: string;
  /** 物理意义 */
  meaning: string;
}

export const FRICTION_CHART_SERIES_META: readonly FrictionChartSeriesMeta[] = [
  {
    id: "force-applied",
    name: "拉力",
    title: "拉力 F–t",
    symbol: "F",
    unit: "N",
    meaning: "外加水平拉力",
  },
  {
    id: "force-friction",
    name: "摩擦力",
    title: "摩擦力 f–t",
    symbol: "f",
    unit: "N",
    meaning: "摩擦力大小",
  },
  {
    id: "acceleration",
    name: "加速度",
    title: "加速度 a–t",
    symbol: "a",
    unit: "m/s²",
    meaning: "水平加速度",
  },
  {
    id: "velocity",
    name: "速度",
    title: "速度 v–t",
    symbol: "v",
    unit: "m/s",
    meaning: "水平速度",
  },
  {
    id: "position",
    name: "位置",
    title: "位置 x–t",
    symbol: "x",
    unit: "m",
    meaning: "相对初始位置的位移",
  },
] as const;

export const FRICTION_CHART_SERIES_IDS: readonly FrictionChartSeriesId[] =
  FRICTION_CHART_SERIES_META.map((meta) => meta.id);

export interface FrictionNumericDomain {
  min: number;
  max: number;
}

export interface FrictionChartPoint {
  time: number;
  value: number;
  side: FrictionChartPointSide;
  stage: FrictionStage;
  isEventBoundary: boolean;
}

export interface FrictionChartSeries extends FrictionChartSeriesMeta {
  points: FrictionChartPoint[];
  /** 本曲线独立纵轴范围，不与其他量纲共享 */
  yDomain: FrictionNumericDomain;
  /** 临界点是否存在真实跳变（由左右双值比较得出） */
  hasEventJump: boolean;
}

export interface FrictionChartSeriesSet {
  /** 五图共用横轴：标准案例为 0–4 s */
  timeDomain: FrictionNumericDomain;
  criticalTime: number;
  series: FrictionChartSeries[];
}

export interface FrictionChartEventMarker {
  id: string;
  type: FrictionEventType;
  time: number;
  label: string;
  /** 临界静止侧（left）读数，按曲线 ID 索引 */
  left: Record<FrictionChartSeriesId, number>;
  /** 临界滑动侧右极限（right）读数，按曲线 ID 索引 */
  right: Record<FrictionChartSeriesId, number>;
  /** 存在真实跳变的曲线 ID；本案例为 f-t 与 a-t */
  jumpSeriesIds: FrictionChartSeriesId[];
}

export interface FrictionChartCursor {
  /** 与 P1-01 ViewModel.readings.time / snapshot.time 严格一致 */
  time: number;
  side: FrictionTeachingBoundary["side"];
  isCriticalBoundary: boolean;
  criticalTime: number;
  /** 当前精确读数（来自 P1-01 selector，非图表插值） */
  values: Record<FrictionChartSeriesId, number>;
  /** tc 滑动侧右极限；非临界时刻也保留供对照，其时间恒为 criticalTime */
  criticalRightValues: Record<FrictionChartSeriesId, number> | null;
}

type RightLimit = NonNullable<FrictionThresholdFrame["slipRightLimit"]>;

const TIME_EPS = 1e-9;
const VALUE_EPS = 1e-9;
const Y_PADDING_RATIO = 0.1;

type FrameValueReader = (frame: FrictionThresholdFrame) => number;
type RightValueReader = (right: RightLimit) => number;

/** 左值（普通采样点与临界静止侧）一律读取事件帧/采样帧原值。 */
const LEFT_READERS: Record<FrictionChartSeriesId, FrameValueReader> = {
  "force-applied": (frame) => frame.appliedForceMagnitude,
  "force-friction": (frame) => frame.frictionMagnitude,
  acceleration: (frame) => frame.acceleration.x,
  velocity: (frame) => frame.velocity.x,
  position: (frame) => frame.position.x,
};

/** 右值来自事件帧 slipRightLimit，绝不通过跨阶段插值生成。 */
const RIGHT_READERS: Record<FrictionChartSeriesId, RightValueReader> = {
  "force-applied": (right) => Math.hypot(right.appliedForce.x, right.appliedForce.y),
  "force-friction": (right) => right.friction.magnitude,
  acceleration: (right) => right.acceleration.x,
  velocity: (right) => right.velocity.x,
  position: (right) => right.position.x,
};

function makeSeriesRecord(
  read: (id: FrictionChartSeriesId) => number,
): Record<FrictionChartSeriesId, number> {
  const record = {} as Record<FrictionChartSeriesId, number>;
  for (const id of FRICTION_CHART_SERIES_IDS) {
    record[id] = read(id);
  }
  return record;
}

function buildPoints(
  result: FrictionThresholdResult,
  id: FrictionChartSeriesId,
): FrictionChartPoint[] {
  const readLeft = LEFT_READERS[id];
  const readRight = RIGHT_READERS[id];
  const points: FrictionChartPoint[] = [];

  for (const frame of result.frames) {
    if (frame.isEventBoundary) {
      points.push({
        time: frame.time,
        value: readLeft(frame),
        side: "left",
        stage: frame.stage,
        isEventBoundary: true,
      });
      const right = frame.slipRightLimit;
      if (right) {
        points.push({
          time: frame.time,
          value: readRight(right),
          side: "right",
          stage: right.stage,
          isEventBoundary: true,
        });
      }
      continue;
    }

    points.push({
      time: frame.time,
      value: readLeft(frame),
      side: "normal",
      stage: frame.stage,
      isEventBoundary: false,
    });
  }
  return points;
}

/** 纵轴范围按本曲线自身数值派生（含 0 基线），不同量纲互不共享。 */
function computeYDomain(points: readonly FrictionChartPoint[]): FrictionNumericDomain {
  let min = Infinity;
  let max = -Infinity;
  for (const point of points) {
    min = Math.min(min, point.value);
    max = Math.max(max, point.value);
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { min: 0, max: 1 };
  }
  min = Math.min(0, min);
  max = Math.max(0, max);
  if (max - min <= VALUE_EPS) max = min + 1;
  return { min, max: max + (max - min) * Y_PADDING_RATIO };
}

function hasEventJump(points: readonly FrictionChartPoint[]): boolean {
  const left = points.find((point) => point.side === "left");
  const right = points.find((point) => point.side === "right");
  return Boolean(
    left && right && Math.abs(left.value - right.value) > VALUE_EPS,
  );
}

/** 构建五条曲线的结构化序列（采样帧 + 临界左右双值）。 */
export function buildFrictionChartSeries(
  result: FrictionThresholdResult,
): FrictionChartSeriesSet {
  const series = FRICTION_CHART_SERIES_META.map((meta) => {
    const points = buildPoints(result, meta.id);
    return {
      ...meta,
      points,
      yDomain: computeYDomain(points),
      hasEventJump: hasEventJump(points),
    };
  });

  return {
    timeDomain: {
      min: result.config.startTime,
      max: result.config.endTime,
    },
    criticalTime: result.derived.criticalTime,
    series,
  };
}

export function getFrictionChartSeries(
  set: FrictionChartSeriesSet,
  id: FrictionChartSeriesId,
): FrictionChartSeries {
  const found = set.series.find((item) => item.id === id);
  if (!found) throw new Error(`找不到曲线 ${id}`);
  return found;
}

/** 返回临界事件的左右双值；事件帧缺失时视为数据完整性错误。 */
export function getFrictionChartEvents(
  result: FrictionThresholdResult,
): FrictionChartEventMarker[] {
  const markers: FrictionChartEventMarker[] = [];

  for (const event of result.events) {
    const eventFrame = result.frames.find(
      (frame) =>
        frame.isEventBoundary && Math.abs(frame.time - event.time) <= TIME_EPS,
    );
    const right = eventFrame?.slipRightLimit;
    if (!eventFrame || !right) {
      throw new Error(
        `临界事件 ${event.id} 缺少事件帧或 slipRightLimit，无法构建曲线左右双值`,
      );
    }

    const left = makeSeriesRecord((id) => LEFT_READERS[id](eventFrame));
    const rightValues = makeSeriesRecord((id) => RIGHT_READERS[id](right));
    const jumpSeriesIds = FRICTION_CHART_SERIES_IDS.filter(
      (id) => Math.abs(left[id] - rightValues[id]) > VALUE_EPS,
    );

    markers.push({
      id: event.id,
      type: event.type,
      time: event.time,
      label: `${event.type} @ ${event.time.toFixed(3)} s`,
      left,
      right: rightValues,
      jumpSeriesIds,
    });
  }

  return markers;
}

function cursorFromP1Data(
  result: FrictionThresholdResult,
  readings: FrictionTeachingReadings,
  boundary: FrictionTeachingBoundary,
): FrictionChartCursor {
  const values: Record<FrictionChartSeriesId, number> = {
    "force-applied": readings.appliedForce,
    "force-friction": readings.friction,
    acceleration: readings.acceleration,
    velocity: readings.velocity,
    position: readings.position,
  };

  // 拉力在临界点连续，右极限的拉力即 criticalPull（来自案例结果派生量）。
  const criticalRightValues = boundary.rightLimit
    ? ({
        "force-applied": result.derived.criticalPull,
        "force-friction": boundary.rightLimit.friction,
        acceleration: boundary.rightLimit.acceleration,
        velocity: boundary.rightLimit.velocity,
        position: boundary.rightLimit.position,
      } satisfies Record<FrictionChartSeriesId, number>)
    : null;

  return {
    time: readings.time,
    side: boundary.side,
    isCriticalBoundary: boundary.isCriticalBoundary,
    criticalTime: boundary.criticalTime,
    values,
    criticalRightValues,
  };
}

/** 任意时刻游标读数：数值全部来自 P1-01 的精确读数与边界语义。 */
export function getFrictionChartCursor(
  result: FrictionThresholdResult,
  time: number,
): FrictionChartCursor {
  return cursorFromP1Data(
    result,
    toTeachingReadings(result, time),
    toTeachingBoundary(result, time),
  );
}

/** 从 P1-01 ViewModel 直接投影游标，保证游标时间与 snapshot.time 同源。 */
export function getFrictionChartCursorFromViewModel(
  result: FrictionThresholdResult,
  viewModel: FrictionTeachingViewModel,
): FrictionChartCursor {
  return cursorFromP1Data(result, viewModel.readings, viewModel.boundary);
}
