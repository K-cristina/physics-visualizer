import assert from "node:assert/strict";
import test from "node:test";
import { createMotionPursuitConfig } from "../src/motion-pursuit/config.js";
import { detectMotionPursuitEvents } from "../src/motion-pursuit/events.js";
import { generateMotionPursuitResult } from "../src/motion-pursuit/frames.js";

function close(actual: number, expected: number, label: string): void {
  assert.ok(Math.abs(actual - expected) <= 1e-9, `${label}: expected ${expected}, got ${actual}`);
}

test("EV-01 非相遇点的相对速度零点产生距离极大事件", () => {
  const config = createMotionPursuitConfig({
    finalTimeS: 4,
    bodyA: { positionM: 0, velocityMS: 0, accelerationMS2: 0 },
    bodyB: { positionM: 10, velocityMS: 4, accelerationMS2: -2 },
  });
  const detection = detectMotionPursuitEvents(config);
  const maximum = detection.events.find((event) => event.type === "DISTANCE_MAXIMUM");
  assert.ok(maximum);
  close(maximum.timeS, 2, "距离极大时刻");
  close(maximum.distanceM, 14, "距离极大值");
  assert.equal(detection.events.some((event) => event.type === "MEETING"), false);
});

test("EV-02 相切式相遇关联相遇、同速与距离极小且同刻不重复", () => {
  const config = createMotionPursuitConfig({
    finalTimeS: 2,
    bodyA: { positionM: 0, velocityMS: 0, accelerationMS2: 0 },
    bodyB: { positionM: 1, velocityMS: -2, accelerationMS2: 2 },
  });
  const detection = detectMotionPursuitEvents(config);
  const atOne = detection.events.filter((event) => Math.abs(event.timeS - 1) < 1e-9);
  assert.equal(atOne.length, 3);
  const meeting = atOne.find((event) => event.type === "MEETING");
  const velocity = atOne.find((event) => event.type === "RELATIVE_VELOCITY_ZERO");
  const minimum = atOne.find((event) => event.type === "DISTANCE_MINIMUM");
  assert.ok(meeting && velocity && minimum);
  assert.ok(minimum.relatedEventIds.includes(meeting.id));
  assert.ok(minimum.relatedEventIds.includes(velocity.id));
});

test("EV-03 两次相遇分别记录且中间距离极大", () => {
  const config = createMotionPursuitConfig({
    finalTimeS: 4,
    bodyA: { positionM: 0, velocityMS: 0, accelerationMS2: 0 },
    bodyB: { positionM: 3, velocityMS: -4, accelerationMS2: 2 },
  });
  const detection = detectMotionPursuitEvents(config);
  const meetings = detection.events.filter((event) => event.type === "MEETING");
  assert.deepEqual(meetings.map((event) => event.timeS), [1, 3]);
  const maximum = detection.events.find((event) => event.type === "DISTANCE_MAXIMUM");
  assert.ok(maximum);
  close(maximum.timeS, 2, "中间距离极大时刻");
  close(maximum.distanceM, 1, "中间距离极大值");
});

test("EV-04 闭区间端点根保留并标记边界，不生成重复内部极值事件", () => {
  const left = createMotionPursuitConfig({
    finalTimeS: 3,
    bodyA: { positionM: 0, velocityMS: 1, accelerationMS2: 0 },
    bodyB: { positionM: 0, velocityMS: -1, accelerationMS2: 0 },
  });
  const leftDetection = detectMotionPursuitEvents(left);
  const leftMeetings = leftDetection.events.filter((event) => event.type === "MEETING");
  assert.equal(leftMeetings.length, 1);
  assert.equal(leftMeetings[0].boundary, "start");
  assert.equal(
    leftDetection.events.filter((event) => event.type === "DISTANCE_MINIMUM").length,
    0,
  );
  assert.equal(leftDetection.boundaryCandidates.some((candidate) => candidate.boundary === "start"), true);

  const right = createMotionPursuitConfig({
    finalTimeS: 4,
    bodyA: { positionM: 0, velocityMS: 0, accelerationMS2: 0 },
    bodyB: { positionM: 8, velocityMS: -2, accelerationMS2: 0 },
  });
  const rightDetection = detectMotionPursuitEvents(right);
  const rightMeetings = rightDetection.events.filter((event) => event.type === "MEETING");
  assert.equal(rightMeetings.length, 1);
  assert.equal(rightMeetings[0].boundary, "end");
  assert.equal(rightDetection.boundaryCandidates.some((candidate) => candidate.boundary === "end"), true);
});

test("EV-05 持续重合与恒定间距不生成无限离散事件", () => {
  const coincidence = createMotionPursuitConfig({
    finalTimeS: 5,
    bodyA: { positionM: 2, velocityMS: 1, accelerationMS2: 0 },
    bodyB: { positionM: 2, velocityMS: 1, accelerationMS2: 0 },
  });
  const coincidenceDetection = detectMotionPursuitEvents(coincidence);
  assert.equal(coincidenceDetection.events.length, 0);
  assert.equal(coincidenceDetection.continuousStates[0].type, "CONTINUOUS_COINCIDENCE");

  const constant = createMotionPursuitConfig({
    finalTimeS: 4,
    bodyA: { positionM: 0, velocityMS: 2, accelerationMS2: 1 },
    bodyB: { positionM: 5, velocityMS: 2, accelerationMS2: 1 },
  });
  const constantDetection = detectMotionPursuitEvents(constant);
  assert.equal(constantDetection.events.length, 0);
  assert.equal(constantDetection.continuousStates[0].type, "CONSTANT_SEPARATION");
});

test("EV-06 区间外相对速度零点不生成事件", () => {
  const config = createMotionPursuitConfig({
    finalTimeS: 3,
    bodyA: { positionM: 0, velocityMS: 0, accelerationMS2: 0 },
    bodyB: { positionM: 5, velocityMS: 2, accelerationMS2: 2 },
  });
  const detection = detectMotionPursuitEvents(config);
  assert.equal(detection.events.length, 0);
  assert.equal(detection.continuousStates.length, 0);
});

test("EV-07 同一时刻的根只生成一个事件，帧事件边界不重复", () => {
  const config = createMotionPursuitConfig({
    finalTimeS: 2,
    bodyA: { positionM: 0, velocityMS: 0, accelerationMS2: 0 },
    bodyB: { positionM: 1, velocityMS: -2, accelerationMS2: 2 },
  });
  const result = generateMotionPursuitResult(config);
  const meetingIds = result.events.filter((event) => event.type === "MEETING").map((event) => event.id);
  assert.equal(new Set(meetingIds).size, 1);
  const boundaryFrames = result.frames.filter((frame) => frame.eventIds.includes(meetingIds[0]));
  assert.equal(boundaryFrames.length, 1);
});
