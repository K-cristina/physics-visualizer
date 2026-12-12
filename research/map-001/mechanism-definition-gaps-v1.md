# MAP-001 Mechanism Definition Gaps v1

**Source commit:** `13a95c3b936470d1b4db6bc0f33f09059c5865cd`  
**Mechanism taxonomy:** Physics Mechanism Map v0.3  
**Status:** Gap inventory; no taxonomy expansion or runtime changes authorized

## 1. Overall finding

The current mechanism map defines 14 mechanism families and gives a useful high-level purpose and boundary for each. It also lists a desired definition schema: system/boundary, inputs, state variables, governing laws, causal chain, transition conditions, constraints/conservation, outputs, prerequisites, composition, non-goals and evidence.

However, the current v0.3 map does not instantiate that schema per mechanism. Most families have only a short content description, core question and broad boundary. Therefore the map is a useful candidate taxonomy, but it is not yet a complete mechanism-definition registry and cannot by itself support implementation or validation claims.

## 2. Mechanism-by-mechanism gap inventory

| Mechanism ID | Current definition coverage | Missing definition elements / next research |
|---|---|---|
| MECH-01 | High-level motion description and kinematic evolution boundary. | Explicit state vector (x, v, a, t), coordinate conventions, initial/boundary conditions, supported motion families, model assumptions, transition/event representation, prerequisite links. |
| MECH-02 | High-level interaction, force and dynamics boundary. | System boundary rules, force inventory, constraints, Newton-law solver assumptions, force decomposition, equilibrium vs accelerated states, state variables and event outputs. |
| MECH-03 | High-level contact/friction/constraint switching boundary; PHYS-FRICTION-001 gives one concrete idealized case. | General contact-state model, static-friction admissible interval, threshold condition, transition semantics, kinetic-friction direction, normal-force dependency, multi-contact exclusions, discontinuity/event semantics, model validation set. |
| MECH-04 | Work, power, kinetic/potential energy, mechanical-energy conservation and non-conservative work. | Exact system-energy ledger, work sign conventions, conservative/non-conservative classification, conservation preconditions, coupling with thermal/electrical energy, scope relative to general energy-conservation requirements. |
| MECH-05 | Momentum, impulse and collision family only. | System selection, external impulse, collision model taxonomy, coefficient/restitution assumptions, state variables, conservation conditions and combination contracts. |
| MECH-06 | Curvilinear/circular motion and centripetal conditions. | Coordinate frames, tangential/normal components, radius/curvature state, source-force decomposition, threshold cases, relation to MECH-01 and MECH-07. |
| MECH-07 | Gravitation and orbital-state family. | Field/potential state variables, orbit assumptions, circular vs elliptical scope, energy/angular-momentum invariants, escape conditions and coupling to MECH-06. |
| EM-01 | Charge, electric field, potential energy and capacitor electrostatic state. | Charge/configuration state, field/potential representation, superposition constraints, conductor/dielectric assumptions, capacitor boundary conditions, distinction from circuit-connected transient state. |
| EM-02 | Circuit state, circuit variables, capacitor charging and energy conversion. | Circuit topology schema, component models, transient vs steady-state conditions, Kirchhoff constraints, source/internal resistance, state variables and numerical method. |
| EM-03 | Magnetic-field effects, Ampère force, Lorentz force and charged-particle motion. | Field geometry, force direction conventions, particle state variables, uniform-field assumptions, trajectory transitions and current/particle model distinction. |
| EM-04 | Induction, oscillation and electromagnetic waves in one broad family. | Split candidates for induction, AC/oscillation and EM-wave propagation; define shared field variables, causal chain and when separate submodels are required. |
| WAV-01 | Parent family covering mechanical vibration/waves and optics, with three subdomains required. | Separate subdomain IDs or typed submodels; medium/field variables, wave propagation assumptions, optical ray vs wave model boundary; ensure EM waves remain excluded. |
| TH-01 | Heat and thermodynamic process family. | Thermodynamic state variables, equilibrium/quasi-static assumptions, equation of state, heat/work sign conventions, first/second law transitions and microscopic/macroscopic boundary. |
| MOD-01 | Domain family for atomic, nuclear and quantum phenomena, explicitly not one solver. | Explicit subdomain registry for atomic spectra, nuclear decay/reaction, photoelectric effect and matter-wave/quantum phenomena; state variables, probabilistic/statistical treatment and scope exclusions. |

## 3. Existing evidence and limits

PHYS-FRICTION-001 provides the strongest concrete mechanism evidence currently available for the P0 set:
- 1 kg block on a rough horizontal surface, increasing horizontal force.
- Static-friction adaptation until the maximum static-friction threshold.
- Transition to kinetic friction and a discontinuous force change under the stated idealized Coulomb-friction model.
- Newton's second law determines the post-transition acceleration; kinematics describes position/velocity evolution.
- The case explicitly combines MECH-03, MECH-02 and MECH-01.

The case is a model specification and test target, not evidence that the runtime implementation is complete or that students learn better. Its friction coefficients are test assumptions, not measured material properties.

## 4. Cross-mechanism prerequisites and composition gaps

The current map names boundaries but does not define prerequisite edges or a composition contract. The friction case gives one candidate composition:

`MECH-03 (contact/friction state) → MECH-02 (net force and acceleration) → MECH-01 (kinematic trajectory)`

Required follow-up:
1. Define shared state ownership (e.g. position/velocity owned by MECH-01; contact mode and friction force owned by MECH-03; net force/acceleration resolution owned by MECH-02).
2. Define event payload and ordering at the static-to-sliding transition.
3. Define whether mechanism composition is a directed dependency, simultaneous coupling, or both.
4. Specify conflict resolution when two mechanisms propose updates to the same state variable.
5. Create mechanism-specific standard cases before marking any family validated.

## 5. P0 priority recommendation

Before adding more families or changing architecture, fully specify the P0 mechanisms that support the current course baseline and first learning-value tests:
- MECH-01
- MECH-02
- MECH-03
- MECH-04
- MECH-06
- MECH-07
- EM-01
- EM-02
- EM-03
- EM-04
- MOD-01

This is a research/definition recommendation only. It does not authorize implementation, runtime changes or a general engine redesign.


## 6. Additional P1 boundary gaps surfaced by the relationship review

| Area | Evidence from course requirements | Current taxonomy gap | Decision needed |
|---|---|---|---|
| Sensor/transduction | SB2 2.4.1–2.4.3 cover non-electrical-to-electrical conversion, sensor principles and simple automatic control. | EM-02 is defined around circuit state and electrical energy conversion; sensor transfer functions and transduction are not specified. | Define a sensor mechanism family or extend EM-02 with an explicit subdomain and exclusions. |
| Condensed matter | SB3 3.1.3 covers solid microstructure, crystals/amorphous solids and liquid crystals. | TH-01 does not explicitly define solid-state structure or liquid-crystal behavior. | Decide whether TH-01 is intentionally broad or a separate condensed-matter family is needed. |
| Liquid interfaces | SB3 3.1.5 covers surface tension and capillary phenomena. | TH-01 does not specify interface state variables, surface energy or capillary boundary conditions. | Define applicability and a minimal model before retaining the TH-01 edge as reviewed. |
| General energy conservation | SB3 3.2.2 covers energy conservation as a general natural law. | MECH-04 focuses on work, kinetic/potential energy and mechanical-energy conservation; TH-01 also covers thermodynamic energy. | Define a cross-domain energy conservation layer or narrow the current MECH-04 edge. |
| Scientific history | SB3 3.3.5 is about the history of exploring material structure. | MOD-01 explicitly excludes science-history content as a simulation mechanism. | Keep this course node unmapped by design; do not create a MOD-01 mechanism edge. |

### 6.1 Candidate capability additions

The course requirements also imply candidate CAP links that are not currently present in the Crosswalk:
- SB1 1.2.1 → CAP-DATA-INTERPRETATION (formula/graph description of simple harmonic motion).
- SB1 1.2.4 → CAP-DATA-INTERPRETATION (transverse-wave graph description).
- SB1 1.3.3 → CAP-MEASUREMENT (double-slit measurement of wavelength).
- SB2 2.2.4 → CAP-DATA-INTERPRETATION (formula/graph description of sinusoidal alternating current).
- SB2 2.2.5 → CAP-MEASUREMENT (experimental voltage/turns-ratio relationship).

These remain candidate recommendations and must not be counted as accepted capability edges until the product owner approves them.
