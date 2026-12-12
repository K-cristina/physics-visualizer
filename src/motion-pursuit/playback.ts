import { clampTime, nearlyEqualTime } from "./numeric.js";
import { frameIndexAt } from "./frames.js";
import type {
  MotionPursuitPlaybackSnapshot,
  MotionPursuitResult,
} from "./types.js";

export class MotionPursuitPlaybackController {
  private timeS: number;
  private playing = false;
  private speed = 1;

  constructor(private readonly result: MotionPursuitResult) {
    this.timeS = result.config.initialTimeS;
  }

  snapshot(): MotionPursuitPlaybackSnapshot {
    return {
      timeS: this.timeS,
      frameIndex: frameIndexAt(this.result, this.timeS),
      playing: this.playing,
      speed: this.speed,
    };
  }

  toggle(): void {
    this.playing = !this.playing;
  }

  pause(): void {
    this.playing = false;
  }

  reset(): void {
    this.timeS = this.result.config.initialTimeS;
    this.playing = false;
  }

  setSpeed(speed: number): void {
    if (!Number.isFinite(speed) || speed <= 0) throw new Error("播放速度必须为正有限数");
    this.speed = speed;
  }

  seek(timeS: number): void {
    if (!Number.isFinite(timeS)) return;
    this.timeS = clampTime(timeS, this.result.config.initialTimeS, this.result.config.finalTimeS);
  }

  step(direction: -1 | 1): void {
    const frames = this.result.frames;
    const current = frameIndexAt(this.result, this.timeS);
    const next = Math.max(0, Math.min(frames.length - 1, current + direction));
    this.timeS = frames[next].timeS;
    this.playing = false;
  }

  seekToEvent(eventId: string): void {
    const event = this.result.events.find((item) => item.id === eventId);
    if (!event) throw new Error(`找不到事件 ${eventId}`);
    this.timeS = event.timeS;
    this.playing = false;
  }

  seekToFirstMeeting(): void {
    const meeting = this.result.events.find((event) => event.type === "MEETING");
    if (!meeting) throw new Error("当前案例没有相遇事件");
    this.seekToEvent(meeting.id);
  }

  tick(deltaSeconds: number): void {
    if (!this.playing || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;
    const next = this.timeS + deltaSeconds * this.speed;
    const final = this.result.config.finalTimeS;
    this.timeS = next >= final ? final : next;
    if (this.timeS >= final || nearlyEqualTime(this.timeS, final, this.result.config.initialTimeS, final)) {
      this.timeS = final;
      this.playing = false;
    }
  }
}
