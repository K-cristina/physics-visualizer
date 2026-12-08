/**
 * 基于 ModelSimulationResult 的播放控制
 *
 * 与 legacy PlaybackController 行为一致（暂停/逐帧/拖动/倍速/跳到事件），
 * 但事件用字符串类型，帧用 ModelRenderState。
 */
import type { ModelSimulationEvent, ModelSimulationResult } from "../model/types.js";
import {
  modelDuration,
  modelFrameAt,
  modelFrameIndexAt,
  type ModelRenderState,
} from "./modelFrame.js";

export interface ModelPlaybackSnapshot {
  time: number;
  playing: boolean;
  speed: number;
  frame: ModelRenderState;
  frameIndex: number;
}

const DEFAULT_SPEEDS = [0.5, 1, 2];

export class ModelPlaybackController {
  private time = 0;
  private playing = false;
  private speed = 1;
  private readonly dt: number;
  private readonly allowedSpeeds: number[];
  private readonly durationValue: number;

  constructor(
    private readonly result: ModelSimulationResult,
    allowedSpeeds: number[] = DEFAULT_SPEEDS,
  ) {
    this.dt = result.meta.dt;
    this.allowedSpeeds = [...allowedSpeeds];
    this.durationValue = modelDuration(result);
  }

  get duration(): number {
    return this.durationValue;
  }

  get events(): ModelSimulationEvent[] {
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
    const grid = Math.round(this.time / this.dt) * this.dt;
    this.time = this.clamp(grid + direction * this.dt);
    this.playing = false;
  }

  seek(time: number): void {
    this.time = this.clamp(time);
  }

  /** 跳到指定类型事件；不存在则抛错，避免静默停在原地 */
  seekToEvent(type: string, order: "first" | "last" = "first"): void {
    const matched = this.result.events.filter((item) => item.type === type);
    if (matched.length === 0) throw new Error(`找不到事件 ${type}`);
    const event = order === "last" ? matched[matched.length - 1] : matched[0];
    this.time = event.time;
    this.playing = false;
  }

  setSpeed(speed: number): void {
    if (!this.allowedSpeeds.includes(speed)) {
      throw new Error(`播放速度只能是 ${this.allowedSpeeds.join("、")}`);
    }
    this.speed = speed;
  }

  tick(realDeltaSeconds: number): void {
    if (!this.playing) return;
    this.time = this.clamp(this.time + realDeltaSeconds * this.speed);
    if (this.time >= this.duration) this.playing = false;
  }

  snapshot(): ModelPlaybackSnapshot {
    return {
      time: this.time,
      playing: this.playing,
      speed: this.speed,
      frame: modelFrameAt(this.result, this.time),
      frameIndex: modelFrameIndexAt(this.result, this.time),
    };
  }

  private clamp(time: number): number {
    return Math.min(this.duration, Math.max(0, time));
  }
}
