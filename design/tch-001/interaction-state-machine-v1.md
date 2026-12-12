# TCH-001 Interaction State Machine v1.0

- Issue: #41
- Status: conceptual design for review
- Scope: PHYS-FRICTION-001
- Implementation: not authorized; no runtime or UI changes

## 1. State-machine purpose

Describe the student's learning journey independently of page components, event handlers or framework. The states below are conceptual teaching states, not existing runtime states.

The ordinary product path is explanation-first around the student's own confusion. The full seven-stage sequence is used when a learning check or research session is explicitly running. No state should block access to the explanation merely because the student skipped a prediction or transfer task.

## 2. State definitions

| State ID | State | Entry condition | Student-visible purpose | Exit condition |
|---|---|---|---|---|
| T0 | ENTRY / CONFUSION_CAPTURED | Student arrives with a question or stated confusion; or a research session begins | Establish the problem and what is unclear | Confusion/context is recorded; research pre-task is completed before demo exposure |
| T1 | PRE_TASK_CAPTURED | Unaided initial explanation has been recorded, or ordinary-use confusion statement is available | Preserve the student's starting model | Start observation; ordinary use may proceed directly to explanation |
| T2 | OBSERVING | Student views the fixed PHYS-FRICTION-001 process | Observe scene, force/readout and state changes | Student pauses, reaches a planned checkpoint, or requests explanation |
| T3 | PREDICTION_RECORDED | A prediction checkpoint is explicitly invoked | Make the student's prediction and reasoning observable | Prediction is recorded before revealing the next segment; or prediction is skipped |
| T4 | EXPLANATION_AVAILABLE | Explanation is shown or requested | Understand forces, static phase, critical condition, sliding phase and motion | Student reviews explanation; may jump to transition details |
| T5 | TRANSITION_EXAMINED | Student reaches or selects the critical transition explanation | Compare static-side boundary with sliding-side right limit | Student can state or review the transition condition; no forced quiz |
| T6 | POST_RESPONSE_CAPTURED | An independent post-task is explicitly run | Measure explanation of the original case without replay/hints | Response is captured and scored, or task is skipped in ordinary use |
| T7 | TRANSFER_RESPONSE_CAPTURED | An approved near-transfer task is explicitly run | Measure whether reasoning adapts to a changed condition | Response is captured and scored, or task is skipped in ordinary use |
| T8 | COMPLETE | Required activity for the current mode is complete | End the learning/evaluation session | Exit |
| TP | PAUSED | Student pauses, leaves or a technical interruption occurs | Preserve progress without pressure | Resume previous state or exit |
| TE | ERROR / TASK_INVALID | Required input is invalid, demo build mismatches, or the evaluation prompt is invalid | Explain the issue without implying student failure | Correct the task, restart the affected stage, or exit |

## 3. Transition rules

| From | Trigger / condition | To | Rule |
|---|---|---|---|
| T0 | Context recorded; research baseline captured where applicable | T1 | Baseline must precede demo exposure in a research session |
| T1 | Student begins observation | T2 | Ordinary use may bypass a formal pre-task |
| T2 | Planned pause checkpoint and student gives prediction | T3 | Only for an explicit prediction/evaluation activity |
| T2 | Student requests explanation or reaches explanation point | T4 | Explanation must remain accessible |
| T3 | Prediction recorded | T4 | Do not reveal correctness before recording is complete in research mode |
| T3 | Student declines prediction | T4 | No penalty; continue to explanation |
| T4 | Student opens/reviews critical transition detail | T5 | Use exact critical boundary semantics |
| T4 | Ordinary-use session ends after explanation | T8 | No post-task/transfer requirement |
| T5 | Explanation reviewed; independent original-case check is requested | T6 | Measurement must occur before corrective feedback |
| T5 | Ordinary-use session ends | T8 | Do not force post-task |
| T6 | Original-case response captured | T7 or T8 | Transfer is optional and post-task must be scored separately |
| T7 | Transfer response captured | T8 | Mark as near-transfer evidence only |
| Any active state | Student pauses / interruption | TP | Preserve state and captured evidence |
| TP | Resume | Previous active state | Do not erase already captured evidence |
| TP | Exit | T8 | Mark session incomplete if required evidence is missing |
| Any state | Task invalid, demo version unknown, or technical mismatch | TE | Do not substitute an unapproved demo or silently alter task conditions |
| TE | Corrected task approved | T0 or affected stage | Restart only the affected stage and record the reason |

## 4. Mode-specific required paths

### 4.1 Ordinary product use

`T0 → T1 → T2 → T4 → T5 → T8`

- T0/T1 capture the student's actual confusion.
- T2 observation is available but not a prerequisite if the student needs the explanation directly.
- T3 prediction is optional and not required.
- T6 post-task and T7 transfer are not mandatory.
- The student can leave after receiving a useful explanation.

### 4.2 Research/evaluation session

`T0 → T1 → T2 → T3 (if included by protocol) → T4 → T5 → T6 → T7 → T8`

- The baseline response must be collected before demo exposure.
- The exact demo build and exposure conditions must be recorded.
- Post-exposure explanation is independent: hide/pause the demo and do not supply hints.
- Transfer is conducted only with the approved, physics-reviewed prompt.
- The facilitator must not teach during evidence collection.

## 5. Completion and evidence rules

| Evidence | Required for ordinary use | Required for full research protocol |
|---|---|---|
| Student's stated confusion | Yes, or equivalent source question context | Yes |
| Unaided baseline explanation | No formal quiz requirement | Yes |
| Demo/build ID and exposure record | Not necessarily student-facing | Yes |
| Prediction plus reasoning | No | If included in the approved session protocol |
| Explanation exposure | Yes when the student needs the case explanation | Yes |
| Transition explanation | Required as part of complete case explanation | Yes |
| Independent post-task response | No | Yes |
| Near-transfer response | No | Yes |
| Feedback given and timing | Record if relevant | Record exactly; after measurement only |

A state is not complete merely because the student watched the animation or reached the end of the timeline.

## 6. Recovery paths

- **Student does not understand a term:** return to the relevant explanation step; do not restart the entire journey.
- **Student's explanation conflicts with the displayed model:** identify the exact claim and compare it with the case evidence; do not silently overwrite the student's response.
- **Student cannot answer due to missing information:** accept “insufficient information” where appropriate; do not penalize a valid recognition of ambiguity.
- **Demo build differs from the approved build:** stop research exposure, record DEMO_MISMATCH and defer the demo segment.
- **Transfer prompt has an unreviewed physical inconsistency:** do not administer it; retain only the original-case measures.
- **Technical interruption:** pause, preserve captured responses and record the interruption; do not infer a learning failure.

## 7. Conceptual low-fidelity screen/state descriptions

These are content and state descriptions, not UI implementation specifications.

1. **Entry / confusion:** original problem statement and student's own “what I don't understand” statement; no compulsory unrelated quiz.
2. **Observation:** one scene, one time state, synchronized force/motion readouts; existing chart area remains auxiliary.
3. **Prediction checkpoint:** prompt and space to record prediction/reason in evaluation only; no current control is implied.
4. **Explanation:** five-step solution content S1–S5, with equations and case-specific values.
5. **Critical transition:** side-by-side static boundary and sliding right-limit; labels must explicitly distinguish the two.
6. **Post-task:** prompt without visible answer or demo replay; capture response before feedback.
7. **Transfer:** separate text prompt with changed mass; no parameter slider or edit mode.

## 8. State invariants

- All displayed physical values must come from the same PHYS-FRICTION-001 case result and shared playback snapshot.
- No second clock or independent time state is introduced by teaching content.
- The static-side boundary at t=1.96 s is not overwritten by the sliding-side right limit.
- Student responses and facilitator prompts are immutable evidence records once captured; corrections are appended, not silently substituted.
- Research/evaluation mode and ordinary product mode must remain distinguishable.
- Skipping an optional learning check does not block access to the explanation.

## 9. Out of scope

No runtime state machine, UI controls, persistence, user account, adaptive path, AI tutor, parameter editing or implementation changes are authorized by this specification.
