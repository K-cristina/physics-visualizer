# MAP-001 Review Summary v1

**Issue:** [#39 WS-02 / MAP-001](https://github.com/K-cristina/physics-visualizer/issues/39)  
**Source commit:** `13a95c3b936470d1b4db6bc0f33f09059c5865cd`  
**Execution branch:** `research/map-001-review-v1`  
**Mode:** Research / Knowledge Modeling  
**Status:** P0/P1 AI review batch produced; independent expert and product-owner acceptance pending

## 1. Executive summary

The existing MAP-001 assets are retained as the source baseline. The curriculum map contains 87 unique content-requirement nodes; the mechanism taxonomy contains 14 mechanism families; the Crosswalk contains 86 mechanism edges and 49 capability edges. Nine nodes are now recorded as intentionally unmapped after review.

The AI review has covered all existing canonical Crosswalk relationships:
- Mechanism edges: 78 reviewed, 7 held as candidate, 1 rejected.
- Capability edges: 47 reviewed, 1 held as candidate, 1 rejected.
- Six additional candidate relationships are recommended but are not yet in the canonical Crosswalk.
- Sixteen legacy mechanism links still present in the course map are rejected from the mechanism namespace and registered for cleanup.

No relationship was marked `validated`. The review status means the mapping rationale and source were checked; it does not prove a mechanism solver is implemented or learning outcomes are achieved.

## 2. Inventory and review counts

| Asset | Inventory | Review result |
|---|---:|---|
| Course content nodes | 87 unique IDs | Existing structural audit reports 87/87, no missing/duplicate IDs |
| Mechanism families | 14 | Candidate taxonomy; detailed definitions remain incomplete |
| Canonical Crosswalk mechanism edges | 86 | 78 reviewed; 7 candidate; 1 rejected |
| Canonical Crosswalk capability edges | 49 | 47 reviewed; 1 candidate; 1 rejected |
| Intentionally unmapped course nodes | 9 | Reasons recorded in the exclusion register |
| Legacy candidate mechanism links in course map | 16 | Rejected as stale or out-of-boundary metadata |
| Proposed additional relationships | 6 | Candidate only; not written into canonical Crosswalk |

### Mechanism edge breakdown

- P0 / 必修: 38 reviewed, 1 candidate held.
  - B1: 7 reviewed, reused from `MAP-001-EDGE-REVIEW-P0-B1-01`.
  - B2: 10 reviewed.
  - B3: 21 reviewed, 1 candidate held (`CN2020-REQUIRED-B3-3.4.2 → MECH-04`).
- P1 / 选择性必修: 40 reviewed, 6 candidate held, 1 rejected.
  - Candidate holds: sensor mappings `2.4.1–2.4.3 → EM-02`; `3.1.3 → TH-01`; `3.1.5 → TH-01`; `3.2.2 → MECH-04`.
  - Rejected: `CN2020-SELECTIVE-SB3-3.3.5 → MOD-01` because the requirement is about the history of exploring material structure, not a physical process.

### Capability edge breakdown

- P0: 18 reviewed, 1 candidate held, 1 rejected.
  - Reused B1 review: 6 reviewed, 1 rejected.
  - B2: 3 reviewed.
  - B3: 9 reviewed, 1 candidate held (`3.1.2 → CAP-EXPERIMENTAL-INQUIRY`).
- P1: 29 reviewed.
- Five candidate capability relationships are recommended for possible addition: SB1 `1.2.1` and `1.2.4` to CAP-DATA-INTERPRETATION; SB1 `1.3.3` to CAP-MEASUREMENT; SB2 `2.2.4` to CAP-DATA-INTERPRETATION; SB2 `2.2.5` to CAP-MEASUREMENT.

## 3. Method and evidence

1. Pinned the source baseline to main commit `13a95c3b936470d1b4db6bc0f33f09059c5865cd`.
2. Read the MAP-001 task JSON, curriculum map v0.3, mechanism map v0.3, Crosswalk v0.3 and capability tags v0.1.
3. Reused the existing P0 B1 review report rather than repeating it.
4. Reviewed P0 B2/B3 and P1 SB1/SB2/SB3 mappings against cn2020 content requirements and mechanism-family definitions.
5. Reviewed capability links independently from mechanism links.
6. Recorded unresolved relationships and stale metadata instead of silently changing stable IDs or canonical documents.

Key cn2020 source references:
- [Required B2, p.14](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599  .pdf#page=24); [pp.15–16](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599  .pdf#page=25)
- [Required B3, pp.18–19](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599  .pdf#page=27); [pp.20–21](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599  .pdf#page=29)
- [Selective required SB1, pp.24–26](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599  .pdf#page=33); [p.25–26 detail](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599  .pdf#page=34)
- [Selective required SB2, pp.28–30](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599  .pdf#page=37); [sensor section p.30](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599  .pdf#page=39)
- [Selective required SB3, pp.32–34](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599  .pdf#page=41); [pp.33–34](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599  .pdf#page=42)

## 4. Cross-document inconsistencies and gaps

1. Crosswalk summary says 84 mechanism edges, but its actual mechanism table contains 86 rows. MAP-001 task JSON also records 86. The table count is the correct inventory; update the stale summary in a separate documentation change.
2. The course map still contains `EXP-01` candidate mechanism links even though EXP-01 was removed and split into CAP tags.
3. The course map still contains `WAV-01` links for electromagnetic-wave requirements, conflicting with the mechanism map's explicit exclusion of EM waves from WAV-01.
4. The course map and Crosswalk are not fully synchronized. Crosswalk remains the canonical relationship source; do not silently rewrite course-map candidate fields.
5. The mechanism map defines a desired schema but does not instantiate system boundaries, state variables, preconditions, equations, transitions and validation evidence for every family.
6. P1 sensor and condensed-matter/liquid-interface requirements expose scope gaps in EM-02 and TH-01.
7. The current taxonomy does not yet define prerequisite and composition contracts between mechanisms.

## 5. Acceptance checklist

| Criterion | Result |
|---|---|
| Stable IDs preserved | Pass; no source IDs rewritten |
| Reviewed edges have rationale, source/evidence and status | Pass for reviewed rows in ledger |
| Unmapped nodes and exclusions accounted for | Pass; 9 unmapped nodes and 16 legacy links registered |
| CAP tags separate from mechanism coverage | Pass |
| Mechanism definitions include full structured fields | Not pass; definition gaps documented |
| Human physics-expert review needs listed | Pass |
| Stable version available for future references | Draft deliverables on review branch; PR pending |

## 6. Decisions requiring product/physics expert

1. Should B3 `3.4.2 → MECH-04` map to MECH-04, or should general energy conversion/conservation be represented by a cross-domain mechanism?
2. Should B3 `3.3.6` map to both EM-04 and MOD-01? The standard identifies light as an electromagnetic wave and its energy as quantized.
3. Should B3 `3.1.2 → CAP-EXPERIMENTAL-INQUIRY` be retained? The standard asks students to appreciate scientific methods in the Coulomb-law inquiry, but does not explicitly say they conduct the experiment.
4. Should P1 sensor requirements `2.4.1–2.4.3` extend EM-02 or require a sensor/transduction mechanism?
5. Should TH-01 include solid/liquid microstructure, liquid crystals, surface tension and capillary phenomena, or should these be separated?
6. Confirm rejection of `CN2020-SELECTIVE-SB3-3.3.5 → MOD-01` and its `unmapped_by_design` status.
7. Confirm the five proposed CAP links before adding them to the canonical Crosswalk.
8. Confirm the WAV-01 / EM-04 boundary and approve cleanup of stale WAV-01 candidate links.
9. Confirm EXP-01 references in the course map are obsolete and should be replaced by existing CAP links where applicable.
10. Assign an independent physics expert for sign-off. AI review does not substitute for expert approval.

## 7. Remaining work and status

- All 86 existing mechanism edges and 49 capability edges have been reviewed by the AI research agent; exceptions remain explicitly candidate/rejected.
- Six proposed relationships require product/physics expert decisions.
- Complete mechanism definitions and prerequisite/composition contracts.
- Update the Crosswalk summary count and reconcile stale course-map candidate fields only after decisions are approved.
- Obtain independent physics-expert sign-off and product-owner acceptance.
- Do not modify runtime code, tests, Golden data or general engine architecture as part of MAP-001.

**MAP-001 is not complete.** The relationship review batch is prepared, but expert sign-off, mechanism-definition completion and product-owner acceptance remain open.
