import { frameAt, frameIndexAt } from "./frames.js";
import type {
  SliderPlankEventType,
  SliderPlankPlaybackSnapshot,
  SliderPlankResult,
} from "./types.js";

export class SliderPlankPlaybackController {
  private timeS = 0;
  private playing = false;
  private speed = 1;
  private readonly allowedSpeeds: number[];

  constructor(
    private readonly result: SliderPlankResult,
    allowedSpeeds: number[] = [0.5, 1, 2],
  ) {
    this.allowedSpeeds = [...allowedSpeeds];
  }

  get duration(): number {
    return this.result.derived.durationS;
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  play(): void {
    if (this.duration <= 1e-9) return;
    if (this.timeS >= this.duration) this.timeS = 0;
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
    this.timeS = 0;
    this.playing = false;
  }

  step(direction: 1 | -1): void {
    const frames = this.result.frames;
    const current = frameIndexAt(this.result, this.timeS);
    const target = Math.min(frames.length - 1, Math.max(0, current + direction));
    this.timeS = frames[target].timeS;
    this.playing = false;
  }

  seek(timeS: number): void {
    if (!Number.isFinite(timeS)) return;
    this.timeS = this.clamp(timeS);
  }

  seekToEvent(type: SliderPlankEventType): void {
    if (type !== "FIRST_COMMON_VELOCITY") throw new Error(`找不到事件 ${type}`);
    const event = this.result.events[0];
    if (!event) {
      this.timeS = 0;
      this.playing = false;
      return;
    }
    this.timeS = this.clamp(event.timeS);
    this.playing = false;
  }

  setSpeed(speed: number): void {
    if (!this.allowedSpeeds.includes(speed)) {
      throw new Error(`播放速度只能是 ${this.allowedSpeeds.join("、")}`);
    }
    this.speed = speed;
  }

  tick(realDeltaSeconds: number): void {
    if (!this.playing || this.duration <= 1e-9) return;
    this.timeS = this.clamp(this.timeS + Math.max(0, realDeltaSeconds) * this.speed);
    if (this.timeS >= this.duration) this.playing = false;
  }

  snapshot(): SliderPlankPlaybackSnapshot {
    return {
      timeS: this.timeS,
      playing: this.playing,
      speed: this.speed,
      frame: frameAt(this.result, this.timeS),
      frameIndex: frameIndexAt(this.result, this.timeS),
    };
  }

  private clamp(timeS: number): number {
    return Math.max(0, Math.min(this.duration, timeS));
  }
}
