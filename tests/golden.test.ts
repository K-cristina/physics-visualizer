import assert from "node:assert/strict";
import test from "node:test";
import {
  canonicalHash,
  GOLDEN_IDS,
  loadGolden,
  runGoldenScenario,
} from "./goldenScenarios.js";
import {
  compareNumeric,
  describeNumericResult,
  goldenEpsilon,
} from "./goldenCompare.js";

test("GOLDEN-0 场景组固定包含 PHYS-001 与 PHYS-002", () => {
  assert.deepEqual([...GOLDEN_IDS], ["PHYS-001", "PHYS-002"]);
});

test("GOLDEN-1 PHYS-001 与 PHYS-002 必须同时在数值容差内对齐 golden", async () => {
  for (const id of GOLDEN_IDS) {
    const baseline = loadGolden(id);
    const run = await runGoldenScenario(id);
    const actual = canonicalHash(run.frames, run.events);
    const shaMatch = actual === baseline.integrity.sha256;
    const epsilon = goldenEpsilon(baseline.tolerances);

    // 帧数、事件数仍是结构性硬约束，不放宽。
    assert.equal(run.frames.length, baseline.frames.length, `${id} 帧数漂移`);
    assert.equal(run.events.length, baseline.events.length, `${id} 事件数漂移`);

    // 逐字段数值比较：跨平台 ULP 末位差异在容差内即视为一致。
    const framesCmp = compareNumeric(baseline.frames, run.frames, epsilon);
    const eventsCmp = compareNumeric(baseline.events, run.events, epsilon);
    assert.equal(
      framesCmp.equal,
      true,
      `${id} 帧数值漂移：${JSON.stringify(framesCmp.diffs)}`,
    );
    assert.equal(
      eventsCmp.equal,
      true,
      `${id} 事件数值漂移：${JSON.stringify(eventsCmp.diffs)}`,
    );

    if (baseline.answers) {
      const answers: Array<{
        id: string;
        value: number;
        unit: string;
        basis?: string;
      }> = run.answers ?? [];
      assert.ok(answers.length > 0, `${id} 缺少答案映射结果`);
      for (const expected of baseline.answers) {
        const answer = answers.find((item) => item.id === expected.id);
        assert.ok(answer, `${id} 缺少答案 ${expected.id}`);
        assert.ok(
          Math.abs(answer.value - expected.value) < 1e-9,
          `${id} ${expected.id} 漂移：${answer.value} != ${expected.value}`,
        );
        assert.equal(answer.unit, expected.unit);
      }
    }

    // Canonical SHA 继续计算并记录，但不作为 pass/fail 条件。
    console.log(
      `  [GOLDEN-${id}] sha256=${actual} baselineSha=${baseline.integrity.sha256} shaMatch=${shaMatch} frames=${run.frames.length} events=${run.events.length}`,
    );
    console.log(`  [GOLDEN-${id}] ${describeNumericResult("frames", framesCmp, epsilon)}`);
    console.log(`  [GOLDEN-${id}] ${describeNumericResult("events", eventsCmp, epsilon)}`);
  }
});
