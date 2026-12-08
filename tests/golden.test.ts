import assert from "node:assert/strict";
import test from "node:test";
import {
  canonicalHash,
  GOLDEN_IDS,
  loadGolden,
  runGoldenScenario,
} from "./goldenScenarios.js";

test("GOLDEN-0 场景组固定包含 PHYS-001 与 PHYS-002", () => {
  assert.deepEqual([...GOLDEN_IDS], ["PHYS-001", "PHYS-002"]);
});

test("GOLDEN-1 PHYS-001 与 PHYS-002 必须同时逐字节对齐 golden", async () => {
  for (const id of GOLDEN_IDS) {
    const baseline = loadGolden(id);
    const run = await runGoldenScenario(id);
    const actual = canonicalHash(run.frames, run.events);

    assert.equal(
      actual,
      baseline.integrity.sha256,
      `${id} canonical SHA 漂移：${actual}`,
    );
    assert.equal(run.frames.length, baseline.frames.length, `${id} 帧数漂移`);
    assert.equal(run.events.length, baseline.events.length, `${id} 事件数漂移`);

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

    console.log(
      `  [GOLDEN-${id}] sha256=${actual} frames=${run.frames.length} events=${run.events.length}`,
    );
  }
});
