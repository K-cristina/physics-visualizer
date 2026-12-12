# TCH-001 Feedback Rules v1.0

- Issue: #41
- Status: candidate instructional rules for review
- Error taxonomy source: USR-001 candidate v1.0
- Student evidence: none collected as of this draft
- Implementation: not authorized

## 1. Purpose

Define how an instructional explanation should respond to an observed reasoning gap in PHYS-FRICTION-001. These are teaching strategies, not claims about the frequency of student errors.

## 2. Evidence and feedback separation

Every coded episode must preserve:

1. **Observation:** exact student words, drawing, equation or action.
2. **Interpretation:** researcher's explanation of what the observation may mean.
3. **Candidate code:** one or more USR-001 taxonomy labels.
4. **Alternative explanation / counterevidence:** what else could explain the response.
5. **Feedback delivered:** exact prompt or explanation shown, and when it was shown.

During pre-task, post-task and transfer measurement, do not give corrective feedback until the response has been captured. During instruction, use the least revealing prompt that helps the student repair the specific reasoning gap.

The taxonomy below is candidate. Apply a code only when an observable response supports it. Use UNC when it does not fit; use NOT_OBSERVED when the task did not provide an opportunity to assess it.

## 3. Candidate feedback mapping

| Candidate code | Observable response pattern | Instructional feedback strategy | Evidence of repair |
|---|---|---|---|
| SCENE | Cannot identify the object, surface or stated conditions | Ask the student to point to the object being analyzed and restate only the given conditions; then rebuild the scene | Student identifies the block, horizontal surface, pull direction and initial rest |
| SYS | Mixes forces acting on different objects or cannot state the analyzed system | Ask “Which object are we analyzing?” and have the student list only forces acting on that object | Force list consistently refers to the block |
| FORCE | Omits or invents an interaction force affecting the reasoning | Ask what interaction produces each force; compare block–Earth, block–surface and pull interaction | Correctly identifies weight, normal, pull and friction without inventing a force |
| DIR | Gives inconsistent direction for force or motion | Ask the student to state the chosen positive direction and justify each force direction from the interaction or motion | Directions are consistent with the selected axis and physical situation |
| STATIC | Treats static friction as fixed at maximum, always zero or independent of the pull | Contrast “friction required to keep the object at rest” with “maximum available static friction”; use f_s=F and 0≤f_s≤f_s,max | Explains that static friction adjusts as needed until its upper limit |
| THRESHOLD | Cannot explain what marks the onset of sliding | Ask the student to compare the applied pull with f_s,max and explain what happens when the required static friction would exceed the limit | States the critical condition and distinguishes boundary from post-boundary |
| KINETIC | Cannot distinguish sliding friction from the pre-sliding state | Compare static-side f_s,max with sliding-side f_k; explain direction relative to sliding | Identifies f_k=2.94 N in this case and its direction opposing sliding |
| CAUSAL | Lists stages or formulas but does not connect why one leads to the next | Use a causal sentence frame: “Because ___ changes, ___ can no longer ___; therefore ___” | Student links pull, friction, threshold, net force and acceleration |
| TIME | Mixes up before / at / after transition | Use a three-column timeline: t<t_c, t=t_c, t>t_c; place each value in the correct side | No incompatible states are assigned to the same boundary convention |
| MATH | Physical setup is coherent but arithmetic, algebra or units block progress | Keep the physical model visible; isolate one calculation and check units separately | Correct setup remains intact and quantitative step is repaired |
| REPRESENT | Cannot connect words, force diagram, equation, graph or motion description | Ask the student to trace one quantity across representations, e.g. pull F(t) in prompt → arrow → F–t curve → equation | Student maps the same physical quantity consistently across representations |
| TRANSFER | Baseline reasoning exists but is not adapted to changed mass | Ask which quantities depend on normal force/mass and which causal steps remain invariant | Independently updates N, f_s,max, t_c and post-transition reasoning |
| PREREQ | Explicitly lacks a prerequisite concept | Identify the prerequisite gap and explain only the necessary concept before returning to the case | Student can use the prerequisite in the current case; record that support was given |
| READ | Misreads a stated condition or prompt wording | Ask the student to point to the exact phrase and restate it in their own words | Interpretation matches the prompt without adding unstated assumptions |
| CONF | Student explicitly expresses confidence or uncertainty | Ask what evidence supports the confidence/uncertainty; do not infer from speed or facial expression | Confidence statement is tied to a stated reason; it is not scored as correctness |
| UNC | Meaningful response does not fit existing codes | Record without force-fitting; consider a new code only through versioned taxonomy review | Observation remains traceable and available for later review |

## 4. Case-specific feedback rules

### 4.1 Static friction

Required explanation:
- Static friction is not automatically equal to its maximum.
- While the block remains at rest, static friction takes the value required to balance the horizontal pull.
- In this case, f_s=F(t)=2t N until the maximum value 3.92 N is reached.
- The maximum is a limit, not the default value at every time.

Prohibited wording:
- “Static friction is always μ_sN.”
- “The block moves as soon as a horizontal pull exists.”
- “Static friction is constant throughout the static phase.”

### 4.2 Critical transition

Required explanation:
- The critical time is 1.96 s under this fixed test case.
- At t=t_c, the displayed boundary frame uses the static-side value f=3.92 N and a=0.
- The sliding-side right limit is shown separately: f_k=2.94 N and a(t_c+)=0.98 m/s².
- The discontinuity is a property of this idealized Coulomb-friction model; do not visually smooth it.

Prohibited feedback:
- Combining both sides into one ambiguous “at 1.96 s” reading.
- Calling 0.98 m/s² the acceleration of the static-side boundary frame.
- Saying that static friction gradually becomes kinetic friction through a smooth interpolation.

### 4.3 Sliding phase

Required explanation:
- The block slides right.
- Kinetic friction acts left.
- For this case, N=mg remains constant, so f_k=μ_kN=2.94 N.
- The pull continues to increase; the net force is rightward and acceleration increases.

Do not generalize the constant kinetic-friction magnitude to cases where normal force or friction coefficient changes.

## 5. Feedback sequence

Use a progressive sequence:

1. **Clarify:** ask the student to state the object, condition or claim they are using.
2. **Focus:** direct attention to the relevant force, time interval or representation.
3. **Contrast:** compare the student's claim with the case's physical relationship or boundary values.
4. **Explain:** provide the smallest explanation needed to repair the gap.
5. **Reconstruct:** ask the student to restate the corrected causal link.
6. **Record:** preserve the original response and the revised response separately.

Avoid generic “wrong” labels. Do not give a complete solution before identifying the specific gap unless the student explicitly asks for the full explanation.

## 6. Measurement safeguards

- Do not use feedback during the unaided baseline or transfer response.
- In post-exposure measurement, collect the student's independent explanation before prompting.
- A corrected answer after a hint is not equivalent to independent understanding.
- Record facilitator contamination if a leading prompt or answer cue was given.
- Correct terminology alone is insufficient; require an explanation or consistent representation.
- Do not equate hesitation with misunderstanding.
- Record successful reasoning and counterevidence as carefully as errors.

## 7. Versioning and validation

- Taxonomy source: `research/usr-001/error-taxonomy-candidate-v1.md`, candidate v1.0.
- This feedback map is also candidate until reviewed against real student sessions.
- WS-03 benchmark mapping remains provisional because Issue #40 has no published benchmark dataset/item IDs in the inspected repository baseline.
- WS-02 mechanism mapping remains provisional pending its review ledger.
- Any new or changed error code requires a versioned taxonomy change log; do not silently rewrite prior evidence labels.

## 8. Non-goals

No automated misconception classifier, AI-generated adaptive feedback engine, student profile, persistent progress tracking or runtime implementation is included.
