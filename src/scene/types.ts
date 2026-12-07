export interface Vector2 {
  x: number;
  y: number;
}

export interface InclineConfig {
  length: number;
  angle: number;
  friction: number;
}

export interface CircularTrackConfig {
  radius: number;
  center: Vector2;
  startAngle: number;
  direction: 1 | -1;
  endAngle?: number;
}

export interface EnvironmentConfig {
  airResistance: boolean;
  groundY: number;
}

export interface DerivedGeometry {
  inclineStart: Vector2;
  inclineEnd: Vector2;
  entryTangent: Vector2;
  slopeNormal: Vector2;
  displayEndAngle: number;
}

export interface PhysicsScene {
  id: string;
  gravity: number;
  object: { id: string; mass: number };
  incline: InclineConfig;
  circularTrack: CircularTrackConfig;
  environment: EnvironmentConfig;
  initial: { speed: number };
  derived: DerivedGeometry;
}

export interface ViewTransform {
  scale: number;
  origin: Vector2;
  toScreen(point: Vector2): Vector2;
}

export interface StaticDrawPlan {
  view: ViewTransform;
  incline: { from: Vector2; to: Vector2 };
  arc: {
    center: Vector2;
    radiusPx: number;
    startCanvasAngle: number;
    endCanvasAngle: number;
    anticlockwise: boolean;
  };
  groundScreenY: number;
  objectStart: Vector2;
  axes: { origin: Vector2; xEnd: Vector2; yEnd: Vector2 };
  labels: { point: Vector2; text: string }[];
}
