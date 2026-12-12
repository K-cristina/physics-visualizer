# MAP-001 Review Summary v1

**Issue:** [#39 WS-02 / MAP-001](https://github.com/K-cristina/physics-visualizer/issues/39)  
**Source commit:** `13a95c3b936470d1b4db6bc0f33f09059c5865cd`  
**Execution branch:** `research/map-001-review-v1`  
**Mode:** Research / Knowledge Modeling  
**Status:** P0 review batch produced; P1 review and human acceptance pending

## 1. Executive summary

The existing MAP-001 assets are structurally usable and should be retained. The curriculum map has 87 unique content-requirement nodes, the mechanism taxonomy has 14 families, and the Crosswalk contains 86 mechanism edges plus 49 capability edges. Eight curriculum nodes are intentionally unmapped.

The P0 review reused the existing B1 review report, reviewed the B2 and most B3 mechanism relationships against the cn2020 source pages and the mechanism-family definitions, and reviewed the P0 capability edges separately. No edge was upgraded to `validated`.

Important findings:
- The Crosswalk's summary count of 84 mechanism edges is stale; the actual table contains 86 rows, matching the MAP-001 task JSON.
- The course map still contains legacy EXP-01 candidate links even though EXP-01 was removed from the mechanism namespace.
- The course map still contains WAV-01 links for electromagnetic-wave requirements, conflicting with the mechanism map's explicit exclusion of EM waves from WAV-01.
- The B3 energy-conservation edge to MECH-04 needs expert scope confirmation.
- The B3 3.3.6 node has a plausible missing EM-04 relationship in addition to MOD-01.
- The mechanism map's per-mechanism definitions are not yet detailed enough for implementation or validation.

## 2. Inventory and review counts

| Asset | Current inventory | Review result |
|---|---:|---|
| Course content nodes | 87 unique IDs | Existing structural audit reports 87/87, no missing/duplicate IDs |
| Mechanism families | 14 | Candidate taxonomy; per-mechanism definition gaps remain |
| Canonical Crosswalk mechanism edges | 86 | 38 reviewed; 1 P0 candidate held; 47 P1 candidate |
| Canonical Crosswalk capability edges | 49 | 18 reviewed; 1 rejected; 1 P0 candidate held; 29 P1 candidate |
| Intentionally unmapped course nodes | 8 | Reasons retained and reviewed at register level |
| Legacy mechanism links in course map | 9 | Rejected as stale/out-of-boundary metadata |
| Proposed additional mechanism edge | 1 | Candidate only: B3 3.3.6 → EM-04 |

The 38 reviewed P0 mechanism edges consist of:
- B1: 7 reviewed, reused from `MAP-001-EDGE-REVIEW-P0-B1-01`.
- B2: 10 reviewed in this batch.
- B3: 21 reviewed in this batch.
- B3 3.4.2 → MECH-04 remains candidate pending scope decision.

The P0 capability batch consists of 20 edges:
- B1: 6 reviewed, 1 rejected (reused from existing report).
- B2: 3 reviewed.
- B3: 9 reviewed, 1 candidate held (3.1.2 → CAP-EXPERIMENTAL-INQUIRY).

## 3. Method and evidence

1. Pinned the source baseline to main commit `13a95c3b936470d1b4db6bc0f33f09059c5865cd`.
2. Read the MAP-001 task JSON, curriculum map v0.3, mechanism map v0.3, Crosswalk v0.3 and capability tags v0.1.
3. Reused the existing P0 B1 review report rather than repeating it.
4. Reviewed P0 B2 and B3 edges against the cn2020 content requirements and the current mechanism-family boundaries.
5. Reviewed P0 capability links against the capability-tag definitions; capability edges are not counted as mechanism coverage.
6. Recorded unresolved and stale relationships rather than silently changing stable IDs or canonical documents.

Key curriculum source references:
- [cn2020, required B2, p.14](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599.pdf#page=24); [pp.15–16](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599.pdf#page=25)
- [cn2020, required B3, static electricity (p.18)](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599.pdf#page=27); [circuits (p.19)](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599.pdf#page=28)
- [cn2020, required B3, electromagnetic field/waves (p.20)](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599.pdf#page=29); [energy (p.21)](https://jyj.changdu.gov.cn/cdsjyj/c101476/202205/764ee1914e3c45aaba8e372f1b628a34/files/44a5142efe324ea08831f79048324599.pdf#page=30)

## 4. Acceptance checklist

| Criterion | Result |
|---|---|
| Stable IDs preserved | Pass for review artifacts; no source IDs rewritten |
| Each reviewed edge has rationale/evidence/status | Pass for P0 reviewed rows in ledger |
| Unmapped nodes and exclusions accounted for | Pass, 8 unmapped nodes plus legacy links registered |
| CAP tags separate from mechanism coverage | Pass |
| Mechanism definitions include full structured fields | Gap identified; not yet pass |
| Human physics-expert review needs listed | Pass; see open decisions |
| Stable version available for future references | Draft v1 artifacts on review branch; PR pending |

## 5. Open decisions requiring product/physics expert

1. Should B3 3.4.2 map to MECH-04, or should general energy conversion/conservation be represented by a separate cross-domain mechanism?
2. Should B3 3.3.6 map to both EM-04 and MOD-01? The course text explicitly identifies light as an electromagnetic wave and its energy as quantized.
3. Should B3 3.1.2 map to CAP-EXPERIMENTAL-INQUIRY? The standard asks students to appreciate the scientific methods in the Coulomb-law inquiry, but does not explicitly say they perform the experiment.
4. Confirm the WAV-01 / EM-04 boundary and approve removal of stale WAV-01 candidate links from the course map.
5. Confirm that EXP-01 references in the course map are obsolete and should be replaced by the already separated CAP links where applicable.
6. Assign an independent physics expert for sign-off. AI review does not substitute for expert approval.

## 6. Remaining work

- Complete P1 review (47 mechanism edges and 29 capability edges).
- Resolve P0 held/proposed relationships.
- Expand mechanism definitions, starting with P0 families.
- Update canonical Crosswalk summary count and reconcile legacy candidate fields only after the above decisions are approved.
- Do not modify runtime code, tests, Golden data or general engine architecture as part of MAP-001.

## 7. Decision and status

MAP-001 is **not complete**. This is a review-batch deliverable, not final acceptance. P0 review has made substantial progress, but P1 review, expert sign-off, mechanism-definition completion and product-owner acceptance remain open.
