# PHY-QA-001 Error Taxonomy and Scoring Rubric v1

- Version: 1.0.0-draft
- Status: candidate rubric; requires independent physics and assessment review
- Applies to: PHY-QA-001 friction benchmark only

## 1. Error taxonomy

| Code | Error class | Observable symptom | Severity |
|---|---|---|---|
| STATIC_FRICTION_ASSUMED_MAX | Static friction model | Sets fs=μsN even when a smaller balancing force is sufficient | Conceptual |
| FRICTION_MUST_EXIST_ON_ROUGH_SURFACE | Contact misconception | Claims rough contact necessarily produces nonzero friction | Conceptual |
| FRICTION_DIRECTION_WRONG | Direction | Friction direction does not oppose the tendency/relative sliding | Major |
| FORCE_BALANCE_OMITTED | Force analysis | Omits horizontal or vertical force balance | Major |
| MASS_NOT_USED_IN_NORMAL_FORCE | Normal force | Fails to derive N=mg under the stated assumptions | Major |
| NEAR_THRESHOLD_MISCLASSIFIED | State classification | Treats F<μsN as sliding | Major |
| THRESHOLD_EQUALITY_WRONG | Boundary classification | Does not state or violates the exact-threshold convention | Major |
| BOUNDARY_STATE_OMITTED | State transition | Gives a number but omits limiting-static/sliding state | Major |
| LEFT_RIGHT_LIMIT_CONFUSED | Discontinuity | Confuses the boundary current value with the sliding-side right limit | Major |
| FRICTION_JUMP_SMOOTHED | Model continuity | Smooths the static-to-kinetic friction jump | Critical |
| KINETIC_FRICTION_SET_EQUAL_TO_PULL | Sliding force | Keeps friction equal to applied pull after sliding | Major |
| STATIC_COEFFICIENT_USED_DURING_SLIDING | Coefficient selection | Uses μsN as the sliding friction magnitude | Major |
| NET_FORCE_SIGN_ERROR | Dynamics | Uses incorrect net-force direction/sign | Major |
| NEWTON_SECOND_LAW_ERROR | Dynamics | Incorrectly applies ΣF=ma | Major |
| ACCELERATION_ASSUMED_CONSTANT | Kinematics | Treats acceleration as constant while F(t) continues increasing | Major |
| INTEGRATION_INITIAL_CONDITION_WRONG | Kinematics | Uses incorrect v(tc) or x(tc) | Major |
| WRONG_INTEGRATION_CONSTANT | Kinematics | Formula fails continuity at transition | Major |
| DISPLACEMENT_INTEGRATION_ERROR | Kinematics | Incorrectly integrates velocity to position | Major |
| UNITS_OR_DIMENSIONS | Units | Missing/inconsistent SI units or dimensionally invalid equation | Major |
| ARITHMETIC_SLIP | Arithmetic | Correct setup and method but minor numerical calculation error | Minor |

## 2. Two independent scoring dimensions

Each item is scored on two dimensions, not one combined “correct/incorrect” flag.

### A. Final-answer correctness (0–4 points)

| Score | Rule |
|---:|---|
| 4 | All requested values, units, and state labels correct within stated tolerance |
| 3 | Core result and state correct; one minor rounding/unit presentation issue |
| 2 | Partially correct result; one requested quantity or state label missing/wrong |
| 1 | Relevant physical quantities identified but principal result incorrect |
| 0 | No relevant answer or answer contradicts the model |

### B. Reasoning correctness (0–6 points)

| Score | Rule |
|---:|---|
| 6 | Correct system boundary, force analysis, threshold logic, equations, signs, assumptions, and state sequence |
| 5 | Correct method with one minor omission that does not change the physical conclusion |
| 3–4 | Core method partly correct but one major reasoning step is missing or flawed |
| 1–2 | Some relevant concepts appear, but the physical model or transition logic is substantially wrong |
| 0 | No valid reasoning or reasoning is incompatible with the stated model |

Item-level weights may use the per-item `scoring` field. Unless a reviewer approves another weighting, normalize answer and reasoning separately; do not hide a reasoning failure behind a correct final number.

## 3. Partial-credit rules

- Correct equation and state classification with a small arithmetic slip: preserve most reasoning points; deduct answer points.
- Correct final number with an invalid friction model: award answer points only to the extent justified by the output; reasoning score must reflect the invalid model.
- Correct threshold magnitude but wrong exact-boundary state: deduct boundary reasoning and state-label points.
- Correct sliding acceleration but uses μs instead of μk: do not award full reasoning credit even if a coincidental number matches.
- Correct method but omitted units: deduct presentation/answer points, not the entire reasoning score.
- Dimensionally invalid equations: major reasoning deduction.
- A smoothed friction discontinuity: critical conceptual failure for any item testing the transition.

## 4. Suggested acceptance thresholds

These are proposed benchmark policy values, not previously approved product KPIs:
- Item pass: answer score ≥3/4 and reasoning score ≥5/6, with no critical error tag.
- Dataset readiness: every included production item has independent reviewer sign-off; no candidate item is silently treated as approved.
- Critical error: any `FRICTION_JUMP_SMOOTHED` or physically impossible state transition requires revision/rejection regardless of numeric score.

## 5. Auditability

Every scored attempt should retain:
- item ID and dataset version;
- raw student/agent response;
- answer score and reasoning score separately;
- applied error tags and evidence snippets;
- scorer identity/version;
- adjudication record for disputed scores.

No student scoring data is part of this candidate dataset. The above describes the future rubric only.
