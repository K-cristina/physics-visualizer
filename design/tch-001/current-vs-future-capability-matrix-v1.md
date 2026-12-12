# TCH-001 Current vs Future Capability Matrix v1.0

- Issue: #41
- Status: source-based capability mapping; product-owner review pending
- Source baseline: repository main at commit `13a95c3b936470d1b4db6bc0f33f09059c5865cd`
- Scope: PHYS-FRICTION-001 teaching flow only
- No implementation authorized

## 1. Capability status definitions

- **Current / verified in source:** current main source or current product documentation explicitly identifies the capability.
- **Present as module, not confirmed user-visible:** source module exists, but current page assembly does not demonstrate it is mounted.
- **Research/evaluation only:** can be performed by a human facilitator or external study instrument; not a current product feature.
- **Future proposal:** not implemented or not authorized by this task.
- **Unknown:** insufficient inspected evidence.

A historical report or design proposal is not proof of a current runtime capability.

## 2. Existing product capabilities

| Teaching need | Current capability / evidence | Status | TCH-001 use |
|---|---|---|---|
| Fixed friction scenario | `friction.html`, `src/friction/casePage.ts`, `src/friction/config.ts` | Current / verified in source | Use as the single anchor case |
| Dynamic physical scene | Canvas renderer in `src/friction/renderer.ts`; page contains `#frictionScene` | Current / verified in source | Stage 2 observation |
| Playback and time control | `FrictionPlaybackController`; play/pause/reset/step/seek/speed/time line | Current / verified in source | Student observes the same physical process over time |
| Critical-event navigation | `seekSlip` control and exact event time in friction workbench | Current / verified in source | Stage 5 transition focus |
| Synchronized B/C readouts | `selectTeachingViewModel()` and shared snapshot in `casePage.ts` | Current / verified in source | Use current state, forces and motion readings |
| Five physical quantity charts | `src/friction/chartSeries.ts` and chart renderer; chart disclosure is collapsed by default in `friction.html` | Current / verified in source | Auxiliary representation; not a mandatory first interaction |
| Critical-point two-sided data | Chart series use explicit left/right point side; friction and acceleration jumps are preserved | Current / verified in source | Stage 5 must show boundary/right-limit distinction |
| Five-step solution model | `src/friction/solutionSteps.ts`, S1–S5; `casePage.ts` imports `buildSolutionSteps()` | Current / verified in source | Main existing explanation asset for Stage 4 |
| Single shared time state across A–E | `casePage.ts` takes one snapshot and derives one ViewModel for render/update | Current / verified in source | Preserve synchronization; do not invent a second clock |
| Separate six-step causal model | `src/friction/causalExplanation.ts` exports E1–E6 | Present as module, not confirmed user-visible | Can inform teaching language; do not claim it is mounted |
| Page assembly | `casePage.ts` currently imports `buildSolutionSteps()` and `renderSolutionHtmlFromModel()`; no import of `buildCausalExplanation()` | Current / verified in source | Five-step S1–S5 is the current user-facing solution path; E1–E6 remains separate |
| Student-submitted question intake | `wrong-question.html` / `src/problem-solving/**` per WQ-01 report | Narrow intake/preview exists; not a complete solving pipeline | Do not claim general question solving; the friction demo remains fixed case |
| Text parsing for friction pilot | WQ-01 report documents a deterministic narrow parser and adapter preview | Limited, confirmed by report; exact current merged state should be checked before use | Not a teaching-flow interaction and not evidence of generic problem understanding |
| Student response capture | No response input in current `friction.html` for prediction/post-task/transfer | Not current | Research instrument only unless separately approved |
| Parameter editing | Fixed parameter summary; no edit controls | Explicitly not current / Phase 1 non-goal | Do not add mass slider or force editor |
| Student accounts, saved progress, adaptive path | Current MVP documentation says not implemented | Not current | Out of scope |
| AI tutor / automated adaptive feedback | No evidence in inspected current MVP source | Not current / out of scope | Do not design as a dependency |

## 3. Teaching-stage support matrix

| Stage | Existing support | Gap / constraint | Allowed TCH-001 treatment |
|---|---|---|---|
| 1. Pre-task | WQ-01 intake can capture text question/confusion in its narrow scope; USR-001 supplies a separate research prompt | No integrated student diagnostic or research response capture in friction workbench | Define prompts and evidence fields; do not claim a product quiz exists |
| 2. Observe | A scene, playback, B/C readouts and D charts | Fixed case only; chart is auxiliary and collapsed by default | Reuse current demo as-is; record exact build for research |
| 3. Pause & predict | Student can pause/seek the timeline | No student prediction input or answer capture | Use as a research/facilitator prompt only; no new UI |
| 4. Explain | S1–S5 current solution model | Current product is fixed friction case; not a general answer engine | Use existing solution content and specify pedagogical evidence |
| 5. Identify transition | Critical event navigation, two-sided chart data and boundary readouts | Must ensure student-facing explanation clearly labels static boundary vs sliding right limit | Use current event and values; test understanding separately |
| 6. Post-task | None in friction workbench | No independent response capture or scoring UI | Use human-administered test script |
| 7. Transfer | No parameter editing or new scenario selector | Product explicitly excludes parameter editing in Phase 1 | Use separate text task after demo; no runtime changes |

## 4. Important source discrepancy: five-step vs six-step explanation

Two different source assets exist:

- The current user-facing solution model is **S1–S5** in `src/friction/solutionSteps.ts`. `casePage.ts` imports and renders this model.
- A separate causal explanation module **E1–E6** exists in `src/friction/causalExplanation.ts`, but the current `casePage.ts` does not import or render it.

Therefore:
- TCH-001 uses S1–S5 as the current explanation capability.
- E1–E6 can be referenced as an existing design/module asset, but must be labeled “not confirmed user-visible”.
- Do not combine the two into an invented single seven- or eleven-step UI.
- Product owner should decide in a later design revision whether E1–E6 supplements, replaces or remains separate from S1–S5. No code change is authorized here.

## 5. Scope boundary

### Allowed within TCH-001
- Define teaching objectives and student actions.
- Define observation evidence and conceptual states.
- Define candidate feedback rules.
- Define human-administered pre/post/transfer test prompts.
- Map design steps to existing capabilities and known gaps.
- Record dependencies and unresolved product decisions.

### Not authorized
- Add prediction, answer-entry or feedback controls.
- Add mass/force sliders or parameter editing.
- Add student accounts, persistence, progress tracking or adaptive learning.
- Add an AI tutor or automated misconception classifier.
- Modify `friction.html`, `src/**`, tests, solvers or Golden files.
- Expand the friction model beyond the approved case.

## 6. Cross-workstream dependencies

| Workstream | Current evidence found | TCH-001 dependency / treatment |
|---|---|---|
| WS-01 / USR-001 / Issue #38 | Research protocol, interview guide, candidate taxonomy and evidence template published on branch `research/usr-001-student-learning-friction`, PR #46; explicitly no student sessions/findings | Use taxonomy as candidate vocabulary only; update feedback rules after real evidence |
| WS-02 / MAP-001 / Issue #39 | Existing mechanism map v0.3 and crosswalk v0.3; execution card asks for review ledger and unresolved-edge report; no final review package found in inspected issue comments | Keep `MECH-03` primary and `MECH-02` supporting mappings provisional; resolve inconsistent source statuses before promotion |
| WS-03 / PHY-QA-001 / Issue #40 | Execution card defines benchmark outputs; no benchmark dataset or item IDs found in inspected main branch or issue comments | Keep `PHYS-FRICTION-001` as case ID only; benchmark item IDs remain TBD; no unreviewed model answer is called expert-approved |
| WS-04 / TCH-001 / Issue #41 | Current deliverables | Publish five design artifacts and invite independent review |
| WS-05 / TECH-001 / Issue #42 | Execution card only; no research output inspected | No technical capability assumptions beyond current source |

## 7. Verification boundaries

This matrix is a source-based document review, not a fresh runtime test. It does not claim:
- the current HEAD passes build/test/E2E now;
- every visual detail is usable by students;
- the current explanation improves learning;
- the friction case generalizes to arbitrary friction problems;
- WQ-01 is a complete question-solving feature.

Any future runtime task must independently inspect current source, define exact files and tests, and obtain separate implementation authorization.

## 8. Human decisions required

1. Confirm the exact demo build to show in USR-001 sessions.
2. Decide the future relationship between S1–S5 and E1–E6.
3. Approve the transfer prompt after independent physics review.
4. Resolve WS-02 mapping status and WS-03 benchmark IDs when their deliverables arrive.
5. Decide whether TCH-001 v1.0 is accepted as the teaching-design baseline after independent review.

## 9. Status

Source review and capability mapping drafted. No runtime files changed. No learning outcome validated. Product-owner acceptance remains pending.
