# TCH-001 Student Test Script v1.0

- Issue: #41
- Status: candidate test instrument; field use requires human research approval
- Related research: USR-001 / Issue #38
- Case: PHYS-FRICTION-001
- Student data: none collected by this document
- Implementation: no product test UI authorized

## 1. Purpose

Measure three distinct outcomes without conflating them:

1. **Unaided baseline:** what the student can explain before seeing the demo.
2. **Original-case understanding:** what the student can explain independently after exposure.
3. **Near transfer:** whether the student can adapt the mechanism to a changed condition.

This script measures immediate explanation and near transfer only. It does not establish durable learning, population prevalence or product efficacy.

## 2. Research readiness and human prerequisites

Before any student session:
- Obtain student assent and parent/guardian consent where required.
- Confirm session language, participant criteria, recording consent and privacy safeguards.
- Product owner identifies the exact approved demo build and confirms it matches the current task.
- Research lead verifies the transfer prompt's physical consistency and final wording.
- Human facilitator rehearses neutral prompts.
- Approve storage, access and deletion arrangements.

These are human responsibilities. Do not recruit, contact or record students through this task.

The existing USR-001 protocol proposes an exploratory sample of 6–8 students and a 35–45 minute session. This is a qualitative discovery sample, not a statistically representative sample.

## 3. Session sequence

| Segment | Suggested time | Facilitator action | Evidence captured |
|---|---:|---|---|
| Welcome / consent | 3–5 min | Read approved opening script; confirm assent/consent and recording choice | Consent status, no unnecessary identifiers |
| Minimal context | 2–3 min | Ask only course level, whether force diagrams/friction were studied, topic recency, self-rated familiarity and session language | Broad context |
| Unaided baseline | 8–10 min | Read baseline prompt verbatim; allow think-aloud; use neutral probes only | Initial explanation, diagram, equations, uncertainty |
| Demo exposure | 5–7 min | Show exact approved PHYS-FRICTION-001 build as-is; do not improvise missing controls | Build ID, exposure conditions, interruptions |
| Independent post-task | 5–7 min | Hide/pause demo; ask student to explain the process without hints | Original-case explanation |
| Near-transfer task | 7–10 min | Present approved changed-mass prompt without coaching | Independent prediction and explanation |
| Retrospective interview | 3–5 min | Ask what was difficult, what helped, what remained unclear | Student's own reflection |

Do not run the session as a graded test. The student may pause or stop.

## 4. Verbatim prompts

### 4.1 Unaided baseline

Read exactly:

> A block is resting on a rough horizontal surface. A horizontal pull is applied to the block, and the pull is gradually increased. Describe and show what you think happens as the pull changes. Explain how you reached your answer. You may draw a diagram, write equations, or explain in words.

If asked for missing numerical values:

> For this task, focus on the physical reasoning you can make from the information given. Tell me what additional information, if any, you would need.

Neutral probes:
- “What are you thinking at this point?”
- “Can you explain what led you to that?”
- “What would you expect to happen if the pull changed?”
- “What information are you using?”
- “Is there anything you are unsure about?”

Do not ask leading prompts such as “Does friction increase?” or “When does it start sliding?”

### 4.2 Demo exposure

Use only the build ID confirmed by the product owner. Record:
- demo/build identifier;
- start/end and interruptions;
- whether the student watched the full demo;
- which controls/captions were available;
- facilitator intervention (exact wording);
- technical issues or mismatch.

If the exact build is unknown or inaccessible, stop this segment. Do not substitute a different demo and call it the current product.

### 4.3 Independent post-task

Hide or pause the demo. Read:

> Without replaying the demonstration, explain what happened from the beginning to the end. Show the important stages in whatever way makes sense to you. Which parts are you confident about, and which parts are uncertain?

Follow-up prompts, only after the initial response:
- “What were the important stages?”
- “What caused the process to change from one stage to another?”
- “Which part is clearest to you?”
- “Which part is still uncertain?”

Do not provide hints or correct the answer before the initial post-task response is recorded.

### 4.4 Near-transfer task (candidate, pending physics review)

Proposed prompt:

> A 1.5 kg block is initially at rest on a rough horizontal surface. The static-friction coefficient is 0.4 and the kinetic-friction coefficient is 0.3. Take g=9.8 m/s². A horizontal pull to the right increases according to F(t)=2t N. Assume the same idealized friction model. Describe what happens as the pull increases. Predict the critical time and explain what changes compared with the 1 kg example.

Ask:
- “What do you predict?”
- “How did you decide?”
- “What is similar to or different from the earlier situation?”
- “What additional information, if any, would you need?”

Do not confirm correctness until the response has been captured.

**Expected reference reasoning for reviewer only:**
- N=1.5×9.8=14.7 N.
- f_s,max=0.4×14.7=5.88 N.
- t_c=5.88/2=2.94 s.
- f_k=0.3×14.7=4.41 N.
- At t=4 s, F=8 N and a=(8−4.41)/1.5≈2.3933 m/s².
- The mechanism remains the same; mass changes normal force, friction magnitudes and critical time under the stated assumptions.

This task is **not approved for field use** until the USR-001 research lead independently checks its physics and wording. If not approved, omit transfer from the session and record the omission.

## 5. Scoring rubric (candidate)

Score each dimension separately. Use 0–2 as an analytic coding scale, not as a validated psychometric instrument.

| Dimension | 0 | 1 | 2 |
|---|---|---|---|
| System and force representation | Cannot identify the block/system or gives materially inconsistent force account | Identifies some elements but omits or confuses a relevant force | Identifies the block and relevant forces consistently |
| Static-friction reasoning | Treats friction as fixed/zero or unrelated to pull | Recognizes friction opposes pull but cannot explain adaptive balance or limit | Explains f_s adjusts to balance pull up to f_s,max |
| Threshold reasoning | No valid transition condition | Names a threshold but cannot justify it | Explains F reaching the static-friction limit and distinguishes boundary from sliding |
| Post-transition reasoning | Cannot distinguish sliding regime or gives inconsistent motion | Identifies sliding/kinetic friction but causal explanation is incomplete | Explains kinetic friction, net force and rightward acceleration |
| Causal-chain completeness | Disconnected labels or incompatible sequence | Most stages present but one or more causal links missing | Connects pull → static friction → threshold → sliding friction → net force → acceleration |
| Near-transfer adaptation | Copies baseline values or cannot adapt | Identifies mass change but updates only some dependent quantities | Independently updates N, f_s,max, t_c and post-transition reasoning |

Interpretation rules:
- Do not collapse the dimensions into one pass/fail score in v1.0.
- Record whether the response was independent, prompted or corrected.
- Separate physical-model errors from arithmetic/unit errors.
- A correct final number without a reasoning path is not full evidence of conceptual understanding.
- Do not set target thresholds until baseline evidence and reviewer agreement exist.

## 6. Observation record template

Use one row per meaningful episode:

| Field | Value |
|---|---|
| Participant ID | Pseudonymous code only |
| Session ID | Unique session code |
| Task ID | BASELINE / POST / TRANSFER |
| Prompt version | Exact version |
| Stage | Pre / Demo / Post / Transfer / Interview |
| Sequence or timestamp | Relative sequence; avoid precise location metadata |
| Exact quote or observable action | No researcher paraphrase presented as a quote |
| Artifact reference | Only if separately consented |
| Facilitator prompt | Exact wording |
| Candidate codes | USR-001 codes; multiple allowed |
| Positive tags | SUCCESS_SCENE / SUCCESS_MODEL / SUCCESS_CAUSAL / SUCCESS_TRANSFER |
| Researcher interpretation | Explicitly labeled interpretation |
| Alternative explanation | Plausible competing account |
| Counterevidence | Evidence that challenges the interpretation |
| Feedback timing | Before / after measurement; exact content |
| Reviewer / coding status | Pending until reviewed |

Prefer the existing USR-001 `evidence-record-template-v1.json` rather than creating a competing student-data schema.

## 7. Analysis procedure

1. Preserve the time-ordered record of words, drawings, actions and revisions.
2. Identify the first observable divergence, missing causal link or successful reasoning step.
3. Apply provisional codes only when supported by evidence.
4. Record successful reasoning and counterexamples as well as errors.
5. Separate baseline, post-exposure and transfer outcomes.
6. Distinguish independent responses from responses after hints.
7. Use a second reviewer for ambiguous coding where possible; preserve disagreement.
8. Report sample size, task conditions, missing data and limitations.

## 8. Reporting rules

Permitted:
- “In this session, the student did/did not explain…”
- “This observation is consistent with candidate code STATIC.”
- “The current sample suggests a question for follow-up.”

Not permitted from a small exploratory sample:
- Population prevalence claims.
- Statistical significance claims.
- Causal product-impact claims.
- Durable retention or long-term transfer claims.
- Claims of superiority over teachers, textbooks or other tools.

Do not claim that the demo improved learning merely because the student repeated its explanation.

## 9. Completion checklist

- [ ] Consent/assent and privacy process approved by human researcher
- [ ] Exact demo build confirmed by product owner
- [ ] Prompt versions recorded
- [ ] Baseline collected before demo exposure
- [ ] Demo exposure conditions recorded
- [ ] Post-task collected independently
- [ ] Transfer prompt independently physics-reviewed before use
- [ ] Transfer response collected without coaching
- [ ] Candidate codes linked to evidence
- [ ] Counterevidence and alternative explanations recorded
- [ ] Data pseudonymized and stored in approved location
- [ ] No unsupported efficacy or prevalence claim made

## 10. Status

Candidate test script. No student sessions have been conducted through this task. No student findings, learning gains or efficacy claims are made.
