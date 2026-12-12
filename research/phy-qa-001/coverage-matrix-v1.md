# PHY-QA-001 Coverage Matrix v1

- Dataset: `PHY-QA-001-FRICTION`
- Version: 1.0.0-draft
- Status: Candidate set; independent physics review pending
- Scope authority: GitHub Issue #40 and its Agent Execution Card v1.0
- Physical baseline: `research/friction-model/PHYS-FRICTION-001.md`, `.expected.json`, and `.acceptance.md`
- Mechanism cross-reference: `docs/domain/physics-mechanism-map.md`; `reports/audit/MAP-001-EDGE-REVIEW-P0-B1-01.md`

## 1. Scope and assumptions

One block on a rough horizontal surface, initially at rest, with a horizontal rightward pull. The first canonical case uses constant normal force and a linearly increasing pull (F(t)=kt). Some controlled variants use a constant pull solely to isolate static-friction and threshold reasoning.

Shared idealizations for the canonical time-dependent case:
- The block is the system; Earth and the surface exert external forces.
- The surface is horizontal; there is no vertical acceleration, so (N=mg).
- Coulomb friction is used with constant (mu_s) and (mu_k), and (0\leq\mu_k<\mu_s).
- The pull remains rightward and increases linearly; after slip begins, the block moves right.
- Air resistance, rotation, deformation, changing normal force, multiple bodies, and reverse motion are excluded.
- At exactly (F=\mu_sN), the benchmark records the limiting-static side. Sliding is entered for (F>\mu_sN), consistent with the supplied PHYS-FRICTION-001 acceptance convention.

## 2. Mechanism mapping

| Mechanism | Role in this benchmark | Mapping evidence |
|---|---|---|
| MECH-03 | Static-friction constraint, limiting value, constraint failure and transition to kinetic friction | MAP-001 edge review records 1.2.1 → MECH-03 as reviewed |
| MECH-02 | Force inventory, force balance and Newton's second law after slip | MAP-001 edge review records 1.2.1 → MECH-02 as reviewed |
| MECH-01 | Velocity and position evolution after the transition | PHYS-FRICTION-001 composition review records the kinematic role as reviewed |

The course-edge review is marked `reviewed`, not `validated`. The mechanism-map node definitions remain candidate in the current map. Item-level mapping therefore references reviewed evidence without claiming that the mechanism library itself is validated.

## 3. Coverage matrix

| Item ID | Coverage | Main inputs | Expected state | Mechanism tags | Key misconception | Evidence |
|---|---|---|---|---|---|---|
| PHY-QA-001-FRI-001 | Ordinary static friction below threshold | (m=1\), (mu_s=0.4\), (g=9.8\), (F=2.0\) N | Static | MECH-02, MECH-03 | Static friction always equals its maximum | candidate |
| PHY-QA-001-FRI-002 | Near-threshold static state | Canonical model at (t=1.955\) s | Static | MECH-02, MECH-03 | “Near threshold” means already sliding | candidate |
| PHY-QA-001-FRI-003 | Exact limiting-static boundary | Canonical model at (t_c=1.96\) s | Limiting static (left-side convention) | MECH-02, MECH-03 | The exact equality point must be classified as sliding | candidate |
| PHY-QA-001-FRI-004 | Immediately after transition | Canonical model at (t=2.00\) s | Sliding | MECH-01, MECH-02, MECH-03 | Kinetic friction remains equal to pull | candidate |
| PHY-QA-001-FRI-005 | Post-transition motion | Canonical model at (t=2.50\) s | Sliding with positive acceleration | MECH-01, MECH-02, MECH-03 | Acceleration is constant after slip | candidate |
| PHY-QA-001-FRI-006 | Full-window endpoint | Canonical model at (t=4.00\) s | Sliding | MECH-01, MECH-02, MECH-03 | Position/velocity formulas need no transition continuity condition | candidate |
| PHY-QA-001-FRI-007 | Different mass and coefficients, static case | (m=2\) kg, (g=10\), (mu_s=0.4\), (F=6\) N | Static | MECH-02, MECH-03 | Reuse canonical threshold without recomputing (N) | candidate |
| PHY-QA-001-FRI-008 | Static-friction counterexample at zero pull | Canonical model at (t=0\) | Static, no horizontal friction required | MECH-02, MECH-03 | Friction must be nonzero whenever a surface is rough | candidate |
| PHY-QA-001-FRI-009 | Constant pull at exact threshold | (m=2\) kg, (g=10\), (mu_s=0.4\), (F=8\) N | Limiting static | MECH-02, MECH-03 | Reaching the limit means the block already has nonzero velocity | candidate |
| PHY-QA-001-FRI-010 | Constant pull just above threshold | Same as 009, (F=8.1\) N | Sliding onset | MECH-01, MECH-02, MECH-03 | Use maximum static friction after sliding begins | candidate |

## 4. Quantitative checkpoint coverage

The canonical benchmark uses the repository's approved parameter set:
(m=1\) kg, (g=9.8\) m/s², (mu_s=0.4\), (mu_k=0.3\), (F(t)=2t\) N.

Derived values:
- (N=mg=9.8\) N
- (f_{s,\max}=\mu_sN=3.92\) N
- (f_k=\mu_kN=2.94\) N
- (t_c=f_{s,\max}/k=1.96\) s

| Time | Pull | Friction | Acceleration | Velocity | Position | State |
|---:|---:|---:|---:|---:|---:|---|
| 0 s | 0 N | 0 N | 0 | 0 | 0 | static |
| 1 s | 2 N | 2 N | 0 | 0 | 0 | static |
| 1.955 s | 3.91 N | 3.91 N | 0 | 0 | 0 | static |
| 1.96 s | 3.92 N | 3.92 N | 0 (boundary convention) | 0 | 0 | limiting static |
| 2 s | 4 N | 2.94 N | 1.06 m/s² | 0.0408 m/s | 0.000805333... m | sliding |
| 2.5 s | 5 N | 2.94 N | 2.06 m/s² | 0.8208 m/s | 0.195372 m | sliding |
| 3 s | 6 N | 2.94 N | 3.06 m/s² | 2.1008 m/s | 0.9049387... m | sliding |
| 4 s | 8 N | 2.94 N | 5.06 m/s² | 6.1608 m/s | 4.869072 m | sliding |

The exact event frame uses the static-side value at (t_c). The right-limit sliding acceleration is (a(t_c^+)=0.98\) m/s². Do not smooth the friction discontinuity.

## 5. Coverage gaps and exclusions

Covered: ordinary static state, near-threshold state, exact threshold, immediate post-transition, later sliding evolution, alternative parameter set, zero-pull counterexample, and constant-pull threshold variants.

Not covered by this batch: incline, changing normal force, pulling at an angle, multiple blocks, springs, pulleys, reverse motion, pull that stops/inverts, variable friction coefficients, rolling friction, detailed contact-material physics, and arbitrary real exam questions.

## 6. Provenance and review status

All ten question prompts in this draft are newly authored synthetic benchmark items based on the approved repository case definition. They are not represented as real exam questions and contain no copied third-party question text. Rights status remains `original_draft_requires_confirmation` until a human confirms the repository's intended ownership/licensing treatment.

All ten answers are `candidate`; none has independent physics sign-off. No item is production-ready.
