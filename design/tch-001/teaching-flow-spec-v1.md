# TCH-001 Teaching Flow Specification v1.0

- Project: Physics Visualizer
- Issue: WS-04 / TCH-001 / #41
- Mode: Design
- Status: Draft for independent review; not yet product-owner accepted
- Scope: PHYS-FRICTION-001 only
- Mechanism mapping: provisional pending WS-02 review
- Benchmark mapping: provisional pending WS-03 benchmark publication
- Implementation authorization: none

## 1. Purpose and decision baseline

Define a technology-independent learning sequence for explaining the transition from static friction to sliding friction. The product's current Phase 1 priority is **A: help the student understand the complete physical process and resolve the confusion in the problem they brought**. Prediction and transfer are evaluation activities, not authorization to implement a general interactive reasoning system (B/C).

The seven stages below describe the instructional logic. They are **not seven mandatory screens** and must not become an unrelated exercise burden. The student's real question/confusion is the entry point. Pre-task evidence is collected before explanation when an evaluation is being run; in ordinary use it should be captured from the student's stated confusion, not imposed as a gate. Post-task and transfer are optional evaluation activities and are not prerequisites for receiving an explanation.

## 2. Traceable source baseline

| Source | Version / state | Use in this specification |
|---|---|---|
| `docs/product/northstar.md` | STR-001 approved | A → B → C value progression; transfer is later, not first-use gate |
| `docs/product/current-mvp.md` | main baseline | Product entry is a student's own confusing problem; current runnable product is a fixed-case workbench |
| `research/friction-model/PHYS-FRICTION-001.md` | standard case defined | Physical mechanism, parameters, phases, causal chain |
| `research/friction-model/PHYS-FRICTION-001.expected.json` | standard numerical baseline | Seven checkpoints and critical-boundary convention |
| `research/friction-model/PHYS-FRICTION-001.acceptance.md` | T01–T10 expected criteria | Physics and display correctness requirements |
| `specs/design/PHYS-FRICTION-001-P1-TEACHING-DESIGN-01.md` | P1 design baseline | A–E channels, five-chart semantics, fixed parameters, non-goals |
| `src/friction/solutionSteps.ts` | current main source | Five-step user-facing solution model S1–S5 |
| `src/friction/causalExplanation.ts` | current main source | Separate six-step causal explanation model E1–E6 |
| `research/usr-001/error-taxonomy-candidate-v1.md` | candidate, no sessions | Candidate error codes only; not validated student findings |
| Issue #40 / PHY-QA-001 | execution card only | Benchmark dataset expected; no published benchmark artifact/review evidence found |
| Issue #39 / MAP-001 | existing map v0.3, review in progress | Mechanism IDs are provisional until review ledger resolves status |

### Evidence-state rules

- **Observed/project fact:** directly stated in current repository source or executable structure.
- **Candidate:** a design hypothesis, proposed prompt, or unvalidated mapping.
- **Validated:** only after the relevant independent review or student evidence exists.
- No student learning efficacy is claimed by this document.

## 3. Case contract

### 3.1 Standard scenario

A 1 kg block is initially at rest on a rough horizontal surface. A horizontal pull to the right increases linearly with time:

`F(t)=kt=2t\,N`

Fixed test assumptions:

| Parameter | Value |
|---|---:|
| m | 1 kg |
| g | 9.8 m/s² |
| μs | 0.4 |
| μk | 0.3 |
| k | 2 N/s |
| x₀, v₀ | 0, 0 |
| Observation window | 0–4 s |

Derived values:

- N = mg = 9.8 N
- f_s,max = μsN = 3.92 N
- f_k = μkN = 2.94 N
- t_c = f_s,max/k = 1.96 s
- a(t_c+) = 0.98 m/s²

The friction coefficients are idealized test assumptions, not measured properties of a named material.

### 3.2 State and boundary semantics

- For 0 ≤ t ≤ 1.96 s, the object remains at rest and static friction adjusts to balance the pull: f_s=F(t), with 0≤f_s≤f_s,max.
- At t=1.96 s, the displayed boundary frame uses the static-side convention: f=3.92 N and a=0.
- Immediately after the boundary, the sliding-side right limit is f_k=2.94 N and a=0.98 m/s².
- For t>1.96 s, the object slides right; kinetic friction acts left; the net horizontal force is F−f_k and acceleration is (F−f_k)/m.
- Friction and acceleration have a discontinuity at the transition in this idealized model. Do not smooth or interpolate across the jump.
- Position and velocity remain continuous at the transition.

The exact checkpoint values are governed by `PHYS-FRICTION-001.expected.json`; do not duplicate or redefine them in another source of truth.

### 3.3 Mechanism and benchmark IDs

- Primary mechanism: `MECH-03` — contact, friction and constraint transition.
- Supporting mechanism: `MECH-02` — interaction, forces and motion state.
- Mapping status: **provisional**. The current mechanism map labels definitions/mappings candidate, while the crosswalk contains some reviewed edges. WS-02 must resolve this source-status inconsistency before TCH mappings are promoted.
- Case ID: `PHYS-FRICTION-001`.
- Benchmark item IDs: **TBD**. WS-03 Issue #40 has an execution card, but no benchmark dataset or independently reviewed item IDs were available in the inspected main branch. Do not invent IDs.

## 4. Learning outcomes

At the end of the explanation, a student should be able to:

| Outcome ID | Observable learning outcome | Evidence |
|---|---|---|
| LO-01 | Identify the block as the analyzed system and identify the relevant forces | Verbal explanation or force diagram identifies weight, normal force, pull and friction acting on the block |
| LO-02 | Explain why the block remains at rest while the pull increases | States that static friction adjusts to balance the pull and horizontal net force remains zero |
| LO-03 | Explain the limit of static friction | States that static friction is variable up to a maximum, not always equal to that maximum |
| LO-04 | Identify the transition condition | Relates the onset of sliding to the pull reaching the maximum static-friction limit and exceeding the static-friction capacity |
| LO-05 | Explain the post-transition state | Distinguishes kinetic friction from static friction and explains the non-zero net force and rightward acceleration |
| LO-06 | Reconstruct the complete causal sequence | Connects changing pull → adaptive static friction → threshold → sliding friction → net force → acceleration |
| LO-07 | Apply the mechanism to a changed condition | Independently adapts the threshold reasoning to a near-transfer case; evaluation only, not current product functionality |

LO-01–LO-06 define the primary Phase 1 learning target. LO-07 is a later evaluation signal, not a required product session step.

## 5. Seven-stage instructional flow

| Stage | Learning objective | Student action | System / facilitator response | Observable evidence | Feedback principle |
|---|---|---|---|---|---|
| 1. Pre-task | Capture the student's starting model and actual confusion | State what is unclear; before seeing an explanation, describe or sketch what they think happens | In ordinary use, preserve the student's stated confusion. In a study, present the neutral baseline prompt without hints | Initial explanation, sketch, prediction, stated unknowns | Do not teach or signal correctness before baseline evidence is captured |
| 2. Observe | Build a coherent scene and temporal overview | Watch the fixed case and follow the object's state, force directions and time | Present the existing A scene and synchronized B/C readings; keep controls understandable | Identifies the object, surface, force directions and at-rest/sliding phases | Direct attention to relevant changes; do not equate watching with understanding |
| 3. Pause & predict | Make the student's current mental model observable | At a selected pause before the threshold, predict whether the object moves and what friction does | In evaluation, record the answer before revealing the next segment. In ordinary use, this is an optional check, not a gate | Prediction plus reason, not just a selected outcome | Ask for a reason; do not mark a guess as understanding |
| 4. Explain | Connect forces, equations and state evolution | Explain why the block remains at rest and how the forces relate | Present the existing five-step solution model S1–S5, with current values from the shared ViewModel | Correct force identification, balance relation, and distinction between variable static friction and its maximum | Explain the cause behind each equation; avoid merely repeating labels |
| 5. Identify transition | Understand the critical condition and the change in governing friction regime | State what is special about t=1.96 s and compare the static-side boundary with the sliding-side right limit | Highlight the event and explicitly show left/boundary and right-limit values separately | Correctly states f_s,max=3.92 N, t_c=1.96 s, boundary a=0, right-limit f_k=2.94 N and a=0.98 m/s² | Preserve discontinuity; do not smooth the jump or merge the two sides |
| 6. Post-task | Check independent explanation of the original case | Without replaying the demo, reconstruct the stages and explain why the state changes | In a study or explicit learning check, collect the answer without hints before giving corrective feedback | Causal-chain completeness and accurate transition reasoning | Score reasoning separately from final numeric answers; no answer leakage during measurement |
| 7. Transfer | Check whether the mechanism can be reused under a changed condition | Solve a structurally similar problem with a changed mass and explain what changes and what stays the same | Use a separate evaluation prompt; do not expose parameter editing in the current product | Independently updates normal force, maximum static friction, critical time and post-transition reasoning | Treat as near-transfer evidence only; verify the prompt with a physics reviewer before field use |

### 5.1 Ordinary product use versus research use

The seven stages are a design model, not a forced funnel.

- **Ordinary product use:** the student arrives with a real question/confusion; capture it, provide the relevant explanation, make the physical process clear, and let the student leave when the confusion is resolved.
- **Research/evaluation use:** capture an unaided pre-task, show the exact current demo, collect an independent post-exposure explanation, then run a separately validated near-transfer task.
- Never require a student to complete a transfer exercise before receiving the explanation they came for.
- Never present research prompts as current product controls unless a separately approved implementation task authorizes them.

## 6. Explanation content contract

The explanation must connect the current five-step solution model to the physical causal chain.

| Current solution step | Teaching purpose | Required content |
|---|---|---|
| S1 Research object and force analysis | Define system and forces | One block; weight, normal, pull, friction; vertical balance N=mg |
| S2 Static phase | Explain why the object remains at rest | f_s=F while static; 0≤f_s≤f_s,max; net horizontal force is zero |
| S3 Critical condition | Explain the threshold | f_s,max=μsN=3.92 N; t_c=1.96 s; boundary frame is static-side |
| S4 Sliding phase | Explain the friction regime change | f_k=μkN=2.94 N; friction opposes sliding direction |
| S5 Motion analysis | Explain the post-transition dynamics | F−f_k=ma; acceleration is rightward and increases as pull continues increasing |

The repository also contains a separate six-step causal model E1–E6. It must not be confused with the currently mounted five-step S1–S5 solution model. The current `casePage.ts` imports and renders `buildSolutionSteps()`; it does not import `buildCausalExplanation()`. Treat the six-step model as a separate existing source asset, not proof that it is currently visible to students.

## 7. Feedback and assessment principles

1. Separate the observed student response from the interpretation and from the feedback given.
2. During baseline and transfer measurement, use neutral prompts only; do not reveal the answer.
3. During instruction, respond to the specific reasoning gap, not with generic praise or a full solution dump.
4. Ask the student to connect representation to cause: force diagram ↔ equation ↔ time/phase ↔ motion.
5. For the critical point, always preserve static-side boundary and sliding-side right-limit semantics.
6. Do not infer understanding from animation completion, dwell time, confidence alone, or correct terminology without a reasoning path.
7. Error codes in USR-001 remain candidate labels until real, consented student sessions provide evidence.

Detailed mappings are in `feedback-rules-v1.md`.

## 8. Near-transfer task proposal (candidate)

**Prompt version:** TCH-001-TRANSFER-MASS-01 candidate

A 1.5 kg block is initially at rest on a rough horizontal surface. The same idealized coefficients apply: μs=0.4 and μk=0.3; g=9.8 m/s². A horizontal pull to the right increases as F(t)=2t N. Assume the same idealized friction model and observation window 0–4 s.

Ask the student to:
1. Predict whether the block remains at rest for the same length of time as the 1 kg case.
2. Determine the maximum static friction and critical time.
3. Explain the friction change after sliding begins.
4. Explain what remains the same in the causal mechanism and what changes because the mass changed.

Expected reference reasoning for reviewer use (not shown before the student responds):
- N=mg=14.7 N.
- f_s,max=μsN=5.88 N.
- t_c=5.88/2=2.94 s.
- f_k=μkN=4.41 N.
- At t=4 s, F=8 N and a=(8−4.41)/1.5≈2.3933 m/s².
- The mechanism is unchanged; the threshold and friction magnitudes change with normal force and mass under the stated assumptions.

**Status:** candidate. USR-001 protocol requires the research lead to independently verify physical consistency and final wording before field use. This proposal is not a validated benchmark item and has no WS-03 item ID.

## 9. Learning evidence and success measures

| Measure | What is assessed | What is not sufficient |
|---|---|---|
| Original-case causal explanation | Student independently connects all key stages and why each transition occurs | Repeating labels or replaying the animation |
| Static-friction reasoning | Explains adaptive static friction and its upper limit | Saying only “friction equals μN” |
| Transition reasoning | Correctly distinguishes the boundary frame and sliding-side right limit | Naming 1.96 s without explaining why |
| Post-transition reasoning | Identifies kinetic friction, net force and acceleration direction | Reporting a final velocity without setup |
| Near transfer | Independently updates reasoning after mass changes | Copying the original numerical answer |

No numerical pass threshold is assigned in v1.0. Scoring rubric and research procedure are specified in `student-test-script-v1.md`. Baselines and thresholds require evidence and product-owner review.

## 10. Explicit non-goals

- No parameter sliders, parameter editing or student-controlled force input.
- No new prediction UI or answer-entry controls.
- No general AI tutor, adaptive learning engine, accounts, progress tracking or personalized learning path.
- No new runtime code, UI implementation or solver changes.
- No expansion beyond PHYS-FRICTION-001.
- No claim that the current demo improves learning before student evidence exists.

## 11. Open decisions

| ID | Decision needed | Owner / dependency |
|---|---|---|
| OD-01 | Confirm WS-02 reviewed mechanism and curriculum-edge statuses | MAP-001 / Issue #39 |
| OD-02 | Assign stable benchmark item ID(s) and independent answer-review status | PHY-QA-001 / Issue #40 |
| OD-03 | Approve transfer prompt physics and wording for field use | Research lead / USR-001 |
| OD-04 | Confirm which build/version is the approved demo for student exposure | Product owner / USR-001 |
| OD-05 | Decide whether the separate E1–E6 causal module should replace, supplement or remain separate from S1–S5 in a future design revision | Product owner; no implementation authorized |
| OD-06 | Determine whether the current user-facing explanation resolves actual student confusion | Requires consented student sessions; USR-001 |

## 12. Change log

- v1.0: Initial TCH-001 teaching flow based on approved seven-stage design, current repository baseline and provisional WS-01/02/03 inputs.
