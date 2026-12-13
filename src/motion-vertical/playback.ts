import { frameIndexAt } from "./frames.js";
import { clampToRange } from "./numeric.js";
import type { MotionVerticalPlaybackSnapshot, MotionVerticalResult } from "./types.js";

export class MotionVerticalPlaybackController {
  private result: MotionVerticalResult;
  private timeS = 0;
  private playing = false;
  private speed = 1;

  constructor(result: MotionVerticalResult) {
    this.result = result;
  }

  snapshot(): MotionVerticalPlaybackSnapshot {
    return {
      timeS: this.timeS,
      playing: this.playing,
      speed: this.speed,
      frameIndex: frameIndexAt(this.result, this.timeS),
    };
  }

  toggle(): void {
    if (this.result.derived.durationS <= 0) return;
    if (!this.playing && this.timeS >= this.result.derived.durationS) this.timeS = 0;
    this.playing = !this.playing;
  }

  pause(): void {
    this.playing = false;
  }

  reset(): void {
    this.timeS = 0;
    this.playing = false;
  }

  setSpeed(speed: number): void {
    if (!Number.isFinite(speed) || speed <= 0) throw new Error("播放速度必须为正有限数值");
    this.speed = speed;
  }

  seek(timeS: number): void {
    if (!Number.isFinite(timeS)) throw new Error("定位时间必须是有限数值");
    this.timeS = clampToRange(timeS, 0, this.result.derived.durationS);
  }

  step(direction: -1 | 1): void {
    const stepSize = this.result.derived.durationS / 200 || 0;
    this.seek(this.timeS + direction * stepSize);
  }

  seekToEvent(eventId: string): void {
    const event = this.result.events.find((item) => item.id === eventId);
    if (!event) throw new Error(`找不到事件 ${eventId}`);
    this.playing = false;
    this.seek(event.timeS);
  }

  tick(deltaSeconds: number): void {
    if (!this.playing || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;
    const next = this.timeS + deltaSeconds * this.speed;
    const durationS = this.result.derived.durationS;
    if (next >= durationS) {
      this.timeS = durationS;
      this.playing = false;
      return;
    }
    this.timeS = next;
  }
}
