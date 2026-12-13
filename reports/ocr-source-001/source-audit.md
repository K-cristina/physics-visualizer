# OCR-SOURCE-001 · 原始试卷来源审查报告

- Issue: https://github.com/K-cristina/physics-visualizer/issues/67
- Branch: research/ocr-source-001
- Review date: 2026-12-13
- Review type: desk research / source traceability pre-audit
- Reviewer: AI preliminary review; human reviewer pending

## 1. Executive summary

Eight OCR candidate records were traced to their upstream manifest entries and cross-checked against publicly indexed exam-paper text, third-party paper previews, and available official Zhejiang Education Examinations Authority commentary.

**No candidate currently qualifies as an OCR image sample.** No original exam image file was acquired into the repository, no image SHA-256 could therefore be computed, and no explicit image reproduction/re-distribution license was verified. All eight records remain `ocrEligible=false`.

This report distinguishes:
- text-level identification: whether the candidate transcription can be matched to a known exam item;
- source-image verification: whether the actual original exam page/image was acquired and verified;
- license verification: whether an explicit permission/license covers storage and redistribution of the original page image.

A text match is not an image match. A third-party PDF or HTML page is not automatically an official source. The MIT license recorded for the upstream knowledge-graph repository does not license the underlying examination papers or their embedded diagrams.

## 2. Candidate-by-candidate findings

### ZJPHY-002 · P0

- Candidate topic: car velocity-time graph; displacement over 0–40 s.
- Identified paper: 2018 November Zhejiang Physics Selective Examination.
- Question number: **4**, not 2. The upstream manifest's “2.匀变速直线运动” is a topic/chapter label, not the exam question number.
- Public cross-check: https://www.ksft.cn/article/8n25
- The indexed paper text includes the same car v-t question and answer options; the v-t graph itself has not been obtained as an original page image.
- Page: unknown. Image SHA-256: unknown.
- Publisher: third-party exam-content website, not the examination authority.
- License: unknown; no explicit permission to reproduce or redistribute the paper image found.
- Match status: `text_match_diagram_unverified`.
- OCR eligibility: false.

### ZJPHY-009 · P0

- Candidate topic: electric field lines and equipotential surfaces around a charged conductor.
- **Material metadata conflict:** the upstream manifest labels this as January 2023. The exact question text is identifiable as **January 2021 Zhejiang Physics Selective Examination, Question 5**.
- Public cross-check: https://jx.panqjy.cn/doc-12516665.html
- The wording and answer rationale match the 2021 January question; this does not establish that the current candidate's diagram is the original exam image.
- Page: unknown. Image SHA-256: unknown.
- Publisher: third-party exam-resource site.
- License: unknown.
- Match status: `metadata_mismatch_text_match`.
- OCR eligibility: false.
- Required correction: retain the sampleId, record the verified exam batch as 2021 January, and investigate how the 2023 metadata entered the manifest. Do not silently remap the ID or keep the incorrect year.

### ZJPHY-010 · P0

- Candidate topic: alloy-wire resistance/resistivity experiment; voltage readings and R–x graph.
- Identified paper: June 2022 Zhejiang Physics Selective Examination.
- Public cross-checks:
  - https://s.dearedu.com/download?aid=6632927.html
  - https://www.renrendoc.com/paper/217492230.html
- Public text describes the same alloy-wire experiment, including the 0–20 Ω versus 0–200 Ω rheostat choice, a 3 V voltmeter reading, and resistivity calculation.
- Exact original question number and page: unknown. Original figure images: not obtained.
- Publisher: third-party education resource / user-uploaded document service.
- License: unknown.
- Match status: `text_match_diagram_unverified`.
- OCR eligibility: false.

### ZJPHY-020 · P1

- Candidate topic: hydrogen energy-level transitions, double-slit interference, and photoelectric effect.
- Identified paper: January 2023 Zhejiang Physics Selective Examination, Question 15.
- Public cross-check: https://enjoyphysics.cn/ShowPaper/1433
- The question stem and the I/II transition descriptions match the candidate transcription. The page's image placeholders do not provide verified original images for Figures 1–4.
- Page: unknown. Image SHA-256: unknown.
- Publisher: third-party exam preview / transcription site.
- License: unknown.
- Match status: `text_match_diagram_unverified`.
- OCR eligibility: false.

### ZJPHY-C01 · P0

- Candidate topic: scanning tunneling microscope vibration isolation, spring and magnetic damping.
- Identified paper: January 2024 Zhejiang Physics Selective Examination, Question 21.
- Public PDF copy: https://down.jiaoyuwu.com/m00/92/bd/89c7075db2d6c536aa6962bfbfc318a5.pdf#page=7
- The question stem and number match the publicly indexed paper text. The PDF is hosted by a third party; its provenance as an official scan versus a re-typeset copy has not been established.
- PDF page reference: 7. Image SHA-256: unknown; no original image extracted or stored.
- Publisher: third-party PDF mirror.
- License: unknown. The upstream repository's MIT license does not cover the exam paper or figures.
- Match status: `text_match_diagram_unverified`.
- OCR eligibility: false.

### ZJPHY-C02 · P0

- Candidate topic: collision, conveyor belt, curved track and spring system.
- Identified paper: June 2023 Zhejiang Physics Selective Examination, Question 18.
- Public cross-check: https://enjoyphysics.cn/ShowPaper/1493
- The question stem, masses, speeds, track dimensions and three subquestions match the public question transcription. The repository's inline SVG is author-drawn and is explicitly not the original exam diagram.
- Original PDF page: unknown. Image SHA-256: unknown.
- Publisher: third-party exam preview / transcription site.
- License: unknown.
- Match status: `text_match_diagram_unverified`.
- OCR eligibility: false.

### ZJPHY-C03 · P1

- Candidate topic: adiabatic container, partition, piston and ideal gas.
- Identified paper: January 2024 Zhejiang Physics Selective Examination, Question 19.
- Public PDF copy: https://down.jiaoyuwu.com/m00/92/bd/89c7075db2d6c536aa6962bfbfc318a5.pdf#page=6
- The question stem and values (750 cm³, 100 cm², 300 K, 2.04×10⁵ Pa and ΔU=63.8 J) match the publicly indexed paper text.
- PDF page reference: 6. Image SHA-256: unknown; no original image extracted or stored.
- Publisher: third-party PDF mirror.
- License: unknown. The upstream repository's MIT license does not cover the exam paper or figures.
- Match status: `text_match_diagram_unverified`.
- OCR eligibility: false.

### ZJPHY-C04 · P1

- Candidate topic: measurement of an unknown resistance; ammeter internal/external connection and substitution method.
- Identified paper: June 2021 Zhejiang Physics Selective Examination.
- Official authority cross-check: https://www.zjzs.net/art/2021/6/13/art_46_5501.html
- The Zhejiang Education Examinations Authority's official commentary confirms that the June 2021 Physics paper included a resistance-measurement experiment covering ammeter internal/external connection and equivalent substitution. A third-party item-by-item page numbers a similar item as Question 19, while the official commentary calls the resistance experiment Question 18. The exact original paper numbering and full text must be reconciled against the original paper.
- Original image URL/page: unknown. Image SHA-256: unknown.
- Publisher of cited evidence: Zhejiang Education Examinations Authority (official commentary; not the exam paper image).
- License: unknown for original paper images; official commentary does not grant image redistribution rights.
- Match status: `text_match_number_conflict`.
- OCR eligibility: false.

## 3. Source and rights assessment

| Source class | What it establishes | What it does not establish |
|---|---|---|
| Zhejiang Education Examinations Authority commentary | Official confirmation of exam context and assessed content | Access to, or permission to redistribute, original exam-page images |
| Third-party exam previews / transcription sites | Text-level identification and question numbering leads | Official provenance, original scan status, or image reuse permission |
| Third-party PDF mirrors | A PDF copy can be inspected and page-referenced | That the PDF is an official scan or is licensed for repository storage |
| Upstream knowledge-graph repository MIT license | License for that repository's own covered code/content | Copyright permission for the underlying Zhejiang exam paper or original diagrams |
| Author-drawn SVG | A visual aid for the transcription | Original exam image; not acceptable as OCR source ground truth |

No source in this review supplied a clear license statement granting reproduction and redistribution of the original exam page images. Therefore all `licenseStatus` values remain `unknown`. Do not commit third-party paper scans or screenshots unless permission is confirmed.

## 4. Data integrity and SHA-256

- `imageSHA256=unknown` for all eight records because no qualifying original image file was acquired.
- This is intentional. A hash of an HTML page, an author-drawn SVG, a re-rendered PDF page, or a search-engine thumbnail would not be the SHA-256 of the original exam image.
- Page values are populated only where the PDF page reference was directly visible in the cited PDF URL (C01 page 7; C03 page 6). Other page values remain unknown.
- Image completeness, clarity, and presence of stem/options/diagram remain unknown until the original page image is acquired and manually inspected.

## 5. Acceptance status

| Acceptance item | Result |
|---|---|
| All 8 candidate records have an explicit status | Pass |
| No unverified image marked OCR-eligible | Pass |
| Original image source and image SHA-256 verified | Fail; none acquired |
| License basis traceable | Partial; all image reuse rights unknown |
| Text-level candidate identity traced | Partial; 7 text-level leads, with metadata/number conflicts noted |
| OCR sample count | 0 |
| Target of 30 valid OCR samples | Gap: 30 |

The current result is a **source-tracing pre-audit**, not a completed original-image acquisition audit. The Issue must remain open. Do not claim that all eight original source images have been found.

## 6. Follow-up plan

1. Correct ZJPHY-009's exam batch metadata from 2023 January to 2021 January after a human confirms the mapping and records the decision.
2. Resolve ZJPHY-C04's Question 18/19 numbering discrepancy against an official original paper copy.
3. Request original page scans or written reuse permission from the Zhejiang Education Examinations Authority / authorized publisher.
4. For every acquired file, record exact original URL, page, acquisition date, file format, byte size, SHA-256, publisher, license text/URL, and a human reviewer.
5. Keep unlicensed or unclear-rights images outside the repository. Store source metadata and a local evaluation pointer only.
6. Only set `originalExamImageAvailable=true` and `ocrEligible=true` after original image provenance, permission, page completeness/clarity, question match, and human annotation are all verified.
7. Add additional legally usable samples until the OCR set reaches 30. Do not silently replace the existing sample IDs.

## 7. Decision

**Decision: keep all eight candidates ineligible for OCR.** This avoids turning convenient public transcriptions or reconstructed SVG diagrams into false ground truth.
