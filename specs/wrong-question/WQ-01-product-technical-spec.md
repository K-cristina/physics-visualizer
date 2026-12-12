# WQ-01：首个错题讲解场景的产品与技术规格（可执行版）

- Project: Physics Visualizer
- Phase: Phase 1 / Learning Value Validation
- Version: 1.0.0
- Status: approved_for_implementation
- Baseline: DEV-01 merged result on `docs/lv-001-01-technical-spec` at `79d49b6491575d3bd0158fe67fc919d3cc0acf7a`
- Scope: text intake + deterministic understanding + supported-scope gate + FrictionThresholdConfig adapter request
- This task does not implement solving, verification, or final explanation generation.

## 1. Repository audit findings

The executable contract is narrower than the v0.1 proposal:

1. `src/friction/solver.ts` exports `deriveFriction(config)`, `pullForce(config, t)`, `stageAt(config, t)`, `stateAt(config, t)`, and `slipRightState(config)`. It does not export a generic solver service or accept a `FrictionCaseRequest`.
2. `src/friction/frames.ts` exports `generateFrames(config)` and `generateResult(config)`. The actual solver input is `FrictionThresholdConfig` from `src/friction/types.ts`.
3. Required config fields are `mass`, `gravity`, `staticFrictionCoefficient`, `kineticFrictionCoefficient`, `forceGrowthRate`, `initialPosition`, `initialVelocity`, `startTime`, `endTime`, and `sampleInterval`.
4. `validateFrictionConfig` requires positive finite mass/gravity/growth rate, `μs > μk >= 0`, and fixed `initialPosition=0`, `initialVelocity=0`, `startTime=0`. The canonical window is 0–4 s and sample interval is 1/60 s.
5. `generateResult` is a deterministic case runner, not a generic mechanism registry. WQ-01 must not call it; WQ-02 owns solver integration.
6. DEV-01's `ProblemInput` currently requires `media` with schema `minItems: 1`, while the product decision for WQ-01 is text-first. The current contract therefore cannot represent a text-only question without fabricating media. This is a real contract blocker and must be corrected in this task.
7. `ProblemSolvingCase` supports `input.studentQuestion`, `statement.knownConditions`, `statement.unknownTargets`, `statement.constraints`, `statement.ambiguities`, `knowledgeMapping`, `stages`, `evidence`, `errors`, and `extensions`. WQ-01 must map to these fields, not create a competing aggregate contract.

## 2. Product objective

A student enters a question they have already attempted and describes the part they do not understand. The app preserves the original wording, extracts only the supported friction model's conditions, asks the student to confirm uncertain fields, and produces a typed adapter request only when all required conditions are confirmed and in scope.

The first implementation uses a deterministic, explicitly bounded parser and a confirmation form. No LLM/OCR/provider is introduced. Unrecognized wording must result in confirmation or unsupported status, never a guessed solver request.

## 3. Standard pilot question and answer

### Question WQ-FRICTION-001

A 1.0 kg block is initially at rest on a rough horizontal surface. The coefficients of maximum static friction and kinetic friction are 0.40 and 0.30. A horizontal force directed to the right increases uniformly according to F(t)=2t N. Take g=9.8 m/s², x(0)=0 and v(0)=0. Determine the time when motion begins, the friction force before and after the transition, the acceleration after motion begins, and the motion during 0–4 s.

### Golden answer

- Normal force: N=mg=9.8 N.
- Maximum static friction: fs,max=μsN=3.92 N.
- Critical time: tc=fs,max/2=1.96 s.
- For 0≤t≤1.96 s: fs(t)=2t N; a=v=x=0.
- For t>1.96 s: fk=μkN=2.94 N; a(t)=(2t-2.94)/1.0 m/s².
- At t=1.96 s, the current state is the static-side event frame: fs=3.92 N and a=0. The sliding-side right limit is fk=2.94 N and a(tc+)=0.98 m/s².
- At t=4 s: a=5.06 m/s², v=6.1608 m/s, x=4.869072 m.

The last values are regression targets for the existing PHYS-FRICTION-001 baseline, not new formulas to implement in WQ-01.

## 4. Input contract

### UI fields

Required:
- `questionText`: original question text.
- `confusionText`: student's own description of the confusing step.

Optional:
- `attemptedAnswer`: student's attempt; context only, never authoritative.
- `expectedAnswer`: reference answer supplied by student; context only, never authoritative.
- `sourceLabel`: e.g. textbook, worksheet, exam.

No image/PDF upload, account, cloud persistence, or history in this task.

### App-level intake DTO

```ts
export interface WrongQuestionIntake {
  inputId: string;
  questionText: string;
  confusionText: string;
  attemptedAnswer?: string;
  expectedAnswer?: string;
  sourceLabel?: string;
}
```

### Mapping to ProblemSolvingCase

- `input.studentQuestion` = original questionText, unchanged.
- `input.media` = empty array for text-only input.
- Add optional `input.studentContext` to the formal contract with `confusionText`, optional `attemptedAnswer`, `expectedAnswer`, and `sourceLabel`.
- `evidence` contains one `user_input` record for the original question and separate evidence records for student context when present.
- Parsed values go into `statement.knownConditions` or `statement.constraints`, each with `status`, `unit`, and `sourceEvidenceIds`.
- Targets go into `statement.unknownTargets`.
- Unresolved important conditions go into `statement.ambiguities` with `blocking: true`.
- Student context must not be written into computedResult, derivation, or verification.
- Keep the raw question and student context unchanged. Corrections create new evidence; never overwrite original evidence.

### Required contract amendment

Update `specs/problem-solving-case.schema.json` and `src/problem-solving/contracts/types.ts`:
- Permit `input.media: []`.
- Add optional `input.studentContext` with the fields above.
- Add a conditional requirement: at least one of non-empty `studentQuestion` or non-empty `media` must be present.
- Keep `inputId` and `media` required for backward compatibility.
- Add positive and negative schema tests for text-only, media-only, both, and neither.
- Do not change schemaVersion in this task; this is a compatible relaxation plus optional field. Document the change in the implementation report.

## 5. Problem understanding: deterministic pilot parser

No LLM is available or authorized in WQ-01. Implement a deterministic parser for a narrow grammar. It must extract numeric tokens with explicit units and supported aliases only.

Recognized concepts:
- mass: patterns such as `质量为 1 kg`, `质量 1.0 千克`, `m=1kg`.
- static coefficient: `最大静摩擦因数为 0.4`, `静摩擦因数 μs=0.4`.
- kinetic coefficient: `动摩擦因数为 0.3`, `μk=0.3`.
- gravity: `重力加速度 g=9.8 m/s²`, `取 g=9.8`.
- force growth: explicit linear expression `F(t)=2t N` or equivalent `拉力大小随时间按 2 N/s 均匀增加`.
- force direction: explicit `水平向右` or `向右`.
- initial state: explicit `初始静止` / `初速度为 0`; `初始位置为 0` if stated.
- time window: explicit 0–4 s or default canonical window 0–4 s only when the problem asks for the canonical case walkthrough. The default must be disclosed as an app assumption, not attributed to the student.

Parser rules:
1. Preserve the original text exactly.
2. Extract a value only when one supported pattern matches unambiguously.
3. Store all extracted numeric values with units and evidence references.
4. A missing required field is not silently defaulted, except canonical app-controlled values x0=0, v0=0, t0=0, duration=4 s and sampleInterval=1/60 s when the UI explicitly labels them as fixed model assumptions and the student confirms them.
5. Conflicting matches, unsupported units, unsupported force functions, or ambiguous directions create blocking ambiguity.
6. Never parse values from attemptedAnswer or expectedAnswer as question conditions.
7. If parser coverage is insufficient, show a bounded structured confirmation form. Do not invent an interpretation.

## 6. Supported solver applicability gate

The output is an adapter request matching the existing `FrictionThresholdConfig`, not a new solver API.

Supported only when all conditions are confirmed:
- one block / one object;
- rough horizontal surface;
- horizontal applied force directed right;
- force is F(t)=k·t with k>0 and zero intercept;
- initial position and velocity are zero;
- start time is zero;
- mass>0, gravity>0, μs>μk≥0, k>0;
- critical time tc=μs·m·g/k is strictly inside the 0–4 s window for this pilot (tc<4);
- no additional external forces, incline, pulley, spring, second body, changing normal force, reverse motion, or force removal.

Reject μs=μk because the existing `validateFrictionConfig` explicitly rejects equality. Reject tc≥4 in this task because the current frame generator always inserts the event frame and is not specified for an event outside the canonical window. Do not change the solver to accommodate it.

### Adapter DTO

```ts
import type { FrictionThresholdConfig } from "../../friction/types.js";

export interface FrictionAdapterPreview {
  status: "supported" | "needs_confirmation" | "unsupported";
  config?: FrictionThresholdConfig;
  assumptions: string[];
  reasonCode?: string;
  explanation: string;
  blockingFields: string[];
}
```

Construct the exact existing config shape:
- mass: parsed kg value
- gravity: parsed m/s² value
- staticFrictionCoefficient
- kineticFrictionCoefficient
- forceGrowthRate: parsed N/s
- initialPosition: 0
- initialVelocity: 0
- startTime: 0
- endTime: 4
- sampleInterval: 1/60

Call `validateFrictionConfig` on the constructed config as a final applicability guard. WQ-01 may import the validator but must not call `generateResult`, `stateAt`, or any solver function. WQ-02 owns solver execution and result mapping.

## 7. Flow and states

```text
student input
  -> input validation
  -> ProblemSolvingCase received
  -> deterministic parse
  -> ProblemStatement
  -> blocking ambiguity?
       yes -> needs_clarification + confirmation UI
       no  -> supported-scope gate
                unsupported -> unable_to_solve + stable error code
                supported -> FrictionAdapterPreview
  -> WQ-01 complete; no solve is executed
```

UI states:
- empty
- invalid_input
- analyzing
- needs_confirmation
- supported_preview
- unsupported
- failed
- editing (editing invalidates previous parse and preview)

No fake loading timers. State changes are driven by actual synchronous local parsing.

## 8. Files and implementation boundaries

Expected additions:
- `src/problem-solving/intake/wrongQuestionIntake.ts`
- `src/problem-solving/understanding/frictionPilotParser.ts`
- `src/problem-solving/solving/frictionAdapterPreview.ts`
- one dedicated intake page and its CSS/HTML integration, following the existing static-app routing pattern after inspecting `index.html`, `friction.html`, and `src/main.ts`.
- tests for DTO mapping, parser, applicability gate, and schema amendment.
- task report under `reports/problem-solving/WQ-01-report.md`.

Allowed modifications:
- `src/problem-solving/contracts/types.ts`
- `specs/problem-solving-case.schema.json`
- `src/problem-solving/intake/**`
- `src/problem-solving/understanding/**`
- `src/problem-solving/solving/**` (adapter preview only)
- `tests/**` relevant to WQ-01
- `specs/tasks/WQ-01-001.json`
- `reports/problem-solving/WQ-01-report.md`
- minimal entry-point/navigation files needed to expose the intake page.

Forbidden:
- `src/model/**`, `src/physics/**`, `src/render/**`
- `src/friction/solver.ts`, `src/friction/frames.ts`, `src/friction/types.ts`, `src/friction/config.ts`
- PHYS-001 or PHYS-FRICTION-001 Golden fixtures
- OCR/LLM/provider integration
- upload, persistence, auth, history
- new dependencies
- generic parser/framework abstractions
- solver invocation or solution presentation implementation

## 9. Test matrix

Positive:
- canonical question extracts m=1 kg, g=9.8 m/s², μs=.4, μk=.3, k=2 N/s, right direction.
- canonical assumptions are shown and explicitly confirmed.
- valid supported values produce a config accepted by `validateFrictionConfig`.
- optional student attempt/reference answer remain context only.
- original text is byte-for-byte preserved.

Negative:
- blank question or confusion text.
- conflicting mass/coefficient matches.
- unsupported units.
- missing mass or either coefficient.
- missing/ambiguous force direction.
- force function with non-zero intercept, quadratic term, or non-linear form.
- incline, multiple bodies, spring, pulley, extra force, changing normal force.
- μs≤μk.
- tc≥4 s.
- unconfirmed required field attempts to produce config.
- neither studentQuestion nor media present in ProblemInput schema.

Boundary:
- tc just below 4 s is accepted only if all other config validations pass.
- tc exactly 4 s is unsupported.
- tc above 4 s is unsupported.
- μk=0 is accepted if μs>0 and all other checks pass.
- μs=μk is rejected in accordance with current config validator.
- input edits invalidate prior parse/confirmation.
- no solver function is called from WQ-01.

## 10. Acceptance criteria

- AC-01 text-only ProblemInput validates without fake media.
- AC-02 media-only legacy input remains valid.
- AC-03 neither text nor media is rejected.
- AC-04 studentContext is typed and schema-validated.
- AC-05 raw question and student context are preserved.
- AC-06 deterministic parser extracts only supported unambiguous patterns.
- AC-07 all extracted fields have evidence references and units where numeric.
- AC-08 blocking ambiguity prevents adapter config generation.
- AC-09 unsupported scenarios return stable reason codes and never create config.
- AC-10 supported scenario returns exact FrictionThresholdConfig accepted by validateFrictionConfig.
- AC-11 WQ-01 does not call generateResult/stateAt/solver; WQ-02 owns solving.
- AC-12 UI handles empty, invalid, analyzing, confirmation, supported, unsupported, failed, and editing states.
- AC-13 PHYS-001 and PHYS-FRICTION-001 Golden files unchanged.
- AC-14 typecheck, full tests, task-spec validation, build all pass.
- AC-15 no new dependencies and no changes to forbidden physics modules.

## 11. Verification commands

```bash
npm ci
npm run typecheck
npm test
npm run validate:task-specs
npm run build
git diff --check
git diff --exit-code <base>...HEAD -- tests/golden fixtures/friction
git diff --exit-code <base>...HEAD -- src/model src/physics src/render src/friction/solver.ts src/friction/frames.ts src/friction/types.ts src/friction/config.ts
```

All commands must be run and their real outputs recorded. A historical test report is not evidence for this branch.

## 12. Execution handoff and stop conditions

The Coding Agent must:
1. inspect current files and verify this task's baseline commit;
2. produce a file-level plan before editing;
3. implement only the authorized paths;
4. run all verification commands;
5. report every changed file, test result, Golden comparison and deviation;
6. stop if actual exports, schema constraints, or app entry-point structure differ from this specification.

No expansion to other mechanisms. No merge authorization is included. Independent Reviewer approval is required before merge.

