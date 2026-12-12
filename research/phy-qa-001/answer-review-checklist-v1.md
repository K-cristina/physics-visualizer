# PHY-QA-001 Independent Answer Review Checklist v1

**Purpose:** independent human physics review of each benchmark item and its worked answer.  
**Current state:** checklist prepared; no independent review has been performed.

## A. Provenance and scope
- [ ] Item has a stable unique ID.
- [ ] Source type and source description are accurate.
- [ ] No fabricated exam provenance or unsupported attribution.
- [ ] Rights/licensing status is explicit; original draft ownership treatment is confirmed.
- [ ] Item stays within the approved single-block rough-horizontal-surface scope.
- [ ] System boundary and all included objects are explicit.
- [ ] Assumptions and excluded phenomena are stated.

## B. Problem statement and data
- [ ] Every given quantity is present, numeric where applicable, and has a unit.
- [ ] Every requested unknown is explicitly listed.
- [ ] Coordinate direction and sign convention are unambiguous.
- [ ] The wording does not imply unsupported real-material measurements.
- [ ] Input values are physically admissible under the stated model.

## C. Physics derivation
- [ ] Free-body reasoning includes weight, normal force, applied pull, and friction where applicable.
- [ ] Vertical balance is correctly used to derive N=mg only under horizontal-surface/no-vertical-acceleration assumptions.
- [ ] Static friction is treated as the amount required for no relative motion, bounded by μsN; it is not automatically set to μsN.
- [ ] Threshold condition is correctly identified as required friction reaching μsN.
- [ ] Exact threshold convention is explicit and consistent with the benchmark.
- [ ] Sliding friction uses μkN only after sliding is established and direction opposes relative motion.
- [ ] Newton's second law is applied with a consistent sign convention.
- [ ] Kinematic integration uses correct transition initial conditions.
- [ ] Position and velocity continuity at transition are checked.
- [ ] Discontinuous friction/acceleration values are not incorrectly smoothed.
- [ ] Every algebraic step can be reproduced independently.

## D. Numerical verification
- [ ] Recompute derived values independently from inputs.
- [ ] Check dimensional consistency in every equation.
- [ ] Recompute every reported numerical answer without relying on the candidate answer.
- [ ] Check rounding and significant-figure policy.
- [ ] Compare canonical checkpoints with `fixtures/friction/phys-friction-001-p1-expected.json`.
- [ ] Confirm absolute tolerance is stated where numeric comparisons are intended.
- [ ] Check boundary values on both sides of the transition.

## E. Teaching and scoring
- [ ] Expected state sequence is complete and physically ordered.
- [ ] Common misconceptions are relevant to the actual item.
- [ ] Scoring distinguishes final-answer correctness from reasoning correctness.
- [ ] Partial credit rules are sufficiently specific to be applied consistently.
- [ ] A correct numeric answer reached through invalid reasoning is not scored as fully correct.
- [ ] A correct method with a minor arithmetic slip is distinguished from a conceptual error.

## F. Evidence status and reviewer record
- [ ] Reviewer is independent of the answer-generation process.
- [ ] Reviewer identity/role and review date are recorded.
- [ ] Outcome is one of pass / revise / reject.
- [ ] All requested corrections are resolved before status changes.
- [ ] Only after independent sign-off may `evidence_status` change from `candidate` to `independently_reviewed`.
- [ ] Rejected items remain traceable and are not silently deleted.

## Review record template

| Field | Value |
|---|---|
| Item ID | |
| Reviewer | |
| Reviewer qualification / role | |
| Review date | |
| Physics derivation | pass / revise / reject |
| Numerical recomputation | pass / revise / reject |
| Scope and assumptions | pass / revise / reject |
| Scoring rubric | pass / revise / reject |
| Overall outcome | pass / revise / reject |
| Findings and required changes | |
| Evidence link | |

**Rule:** authoring agent output is candidate evidence only. The authoring agent cannot self-approve its own answer.
