import { frameAtCase, frameIndexAtCase } from "./frames.js";
import type {
  FrictionEventType,
  FrictionPlaybackSnapshot,
  FrictionThresholdFrame,
  FrictionThresholdResult,
} from "./types.js";

/**
 * 案例专用播放控制器。
 * 接口语义对齐旧 PlaybackController（play/pause/reset/step/seek/seekToEvent/
 * tick/snapshot/duration/events），但类型完全独立，不触碰旧枚举。
 */
export class FrictionPlaybackController {
  private time = 0;
  private playing = false;
  private speed = 1;
  private readonly allowedSpeeds: number[];

  constructor(
    private readonly result: FrictionThresholdResult,
    allowedSpeeds: number[] = [0.5, 1, 2],
  ) {
    this.allowedSpeeds = [...allowedSpeeds];
  }

  get duration(): number {
    return this.result.config.endTime - this.result.config.startTime;
  }

  get events(): FrictionThresholdResult["events"] {
    return this.result.events;
  }

  get isPlaying(): boolean {
    return this.playing;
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

  /**
   * 单步：以当前帧索引为基准前进/后退一帧，时间直接取目标帧的时间。
   * 刻意不对 time 做 Math.round(t / dt) * dt 二次取整——那会在精确事件帧
   * （tc=1.96 不在 1/60 网格上）跳转后把索引重新对齐到网格并跳过事件帧。
   */
  step(direction: 1 | -1): void {
    const frames = this.result.frames;
    const currentIndex = frameIndexAtCase(this.result, this.time);
    const targetIndex = Math.min(
      frames.length - 1,
      Math.max(0, currentIndex + direction),
    );
    this.time = frames[targetIndex].time;
    this.playing = false;
  }

  seek(time: number): void {
    this.time = this.clamp(time);
  }

  seekToEvent(type: FrictionEventType): void {
    const event = this.result.events.find((item) => item.type === type);
    if (!event) throw new Error(`找不到事件 ${type}`);
    // 关键：直接停在精确 tc，而非最近的采样帧。
    this.time = this.clamp(event.time);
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

  currentFrame(): FrictionThresholdFrame {
    return frameAtCase(this.result, this.time);
  }

  snapshot(): FrictionPlaybackSnapshot {
    return {
      time: this.time,
      playing: this.playing,
      speed: this.speed,
      frame: frameAtCase(this.result, this.time),
      frameIndex: frameIndexAtCase(this.result, this.time),
    };
  }

  private clamp(time: number): number {
    return Math.min(this.duration, Math.max(0, time));
  }
}
