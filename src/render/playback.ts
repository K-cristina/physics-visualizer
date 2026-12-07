import type { SimulationEvent, SimulationResult } from "../physics/types.js";
import { frameAt, frameIndexAt, type RenderState } from "./frameInterpolation.js";

export interface PlaybackSnapshot {
  time: number;
  playing: boolean;
  speed: number;
  frame: RenderState;
  frameIndex: number;
}

export class PlaybackController {
  private time = 0;
  private playing = false;
  private speed = 1;
  private readonly dt: number;

  constructor(private readonly result: SimulationResult) {
    this.dt = result.meta.dt;
  }

  get duration(): number {
    return this.result.frames[this.result.frames.length - 1].time;
  }

  get events(): SimulationEvent[] {
    return this.result.events;
  }

  play(): void {
    if (this.time >= this.duration) this.time = 0;
    this.playing = true;
  }

  pause(): void {
    this.playing = false;
  }

  toggle(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  reset(): void {
    this.time = 0;
    this.playing = false;
  }

  step(direction: 1 | -1): void {
    const gridTime = Math.round(this.time / this.dt) * this.dt;
    this.time = this.clamp(gridTime + direction * this.dt);
    this.playing = false;
  }

  seek(time: number): void {
    this.time = this.clamp(time);
  }

  seekToEvent(type: SimulationEvent["type"]): void {
    const event = this.result.events.find((item) => item.type === type);
    if (!event) throw new Error(`找不到事件 ${type}`);
    this.time = event.time;
    this.playing = false;
  }

  setSpeed(speed: number): void {
    if (![0.5, 1, 2].includes(speed)) {
      throw new Error("播放速度只能是 0.5、1 或 2");
    }
    this.speed = speed;
  }

  tick(realDeltaSeconds: number): void {
    if (!this.playing) return;
    this.time = this.clamp(this.time + realDeltaSeconds * this.speed);
    if (this.time >= this.duration) this.playing = false;
  }

  snapshot(): PlaybackSnapshot {
    return {
      time: this.time,
      playing: this.playing,
      speed: this.speed,
      frame: frameAt(this.result, this.time),
      frameIndex: frameIndexAt(this.result, this.time),
    };
  }

  private clamp(time: number): number {
    return Math.min(this.duration, Math.max(0, time));
  }
}
