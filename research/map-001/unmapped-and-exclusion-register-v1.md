# MAP-001 Unmapped and Exclusion Register v1

**Source commit:** `13a95c3b936470d1b4db6bc0f33f09059c5865cd`  
**Scope:** P0 review (required B1/B2/B3) plus complete inventory of current Crosswalk edges  
**Status:** Partial review artifact; P1 review pending

## 1. Intentionally unmapped curriculum nodes

The Crosswalk lists eight course nodes as `unmapped_by_design`. These are intentional exclusions, not missing links to be auto-filled.

| Course node ID | Current reason | Review result |
|---|---|---|
| `CN2020-REQUIRED-B1-1.1.1` | 近代实验科学背景及实验对物理学发展的推动作用，属于科学史/科学认识，不对应单一物理过程机制。 | 保留无机制映射；其 CAP-EXPERIMENTAL-INQUIRY 候选边已在既有报告中 rejected。 |
| `CN2020-REQUIRED-B1-1.2.4` | 国际单位制中的力学单位及单位制意义，不是物理过程机制。 | 保留无机制映射。 |
| `CN2020-REQUIRED-B2-2.3.1` | 牛顿力学局限性及科学认识范围，不对应单一物理过程机制。 | 保留无直接机制映射。 |
| `CN2020-REQUIRED-B2-2.3.2` | 相对论时空观属于理论框架/概念模型；当前机制族没有相应专门定义。 | 保留无直接机制映射；未来如建立相对论子模型再评估。 |
| `CN2020-REQUIRED-B2-2.3.3` | 宇宙起源与演化研究进展，属于科学前沿/宇宙学主题，不对应当前机制族中的单一过程模型。 | 保留无直接机制映射。 |
| `CN2020-REQUIRED-B3-3.4.3` | 能源分类及能源开发利用对环境影响，属于能源应用/社会环境议题。 | 保留无直接机制映射。 |
| `CN2020-REQUIRED-B3-3.4.4` | 环境污染危害及科技社会环境协调发展，属于社会环境议题。 | 保留无直接机制映射。 |
| `CN2020-SELECTIVE-SB3-3.1.4` | 材料科学知识与应用范围过宽，现有机制族不足以建立可追溯的直接过程映射。 | 保留无直接机制映射；属于 P1 后续专家审查。 |

## 2. Legacy candidate links rejected from the mechanism namespace

The course map v0.3 still contains `EXP-01` in its candidate-mechanism column, although the mechanism map and Crosswalk decision log say EXP-01 has been removed and split into CAP tags. These are stale metadata, not canonical Crosswalk edges.

| Course node | Legacy target | Decision | Reason / recommended treatment |
|---|---|---|---|
| `CN2020-REQUIRED-B1-1.1.1` | EXP-01 | rejected | 科学史认知不等于学生实验探究；不建立 CAP 实验能力边。 |
| `CN2020-REQUIRED-B1-1.2.4` | EXP-01 | rejected | 单位制不属于物理机制或实验能力标签。 |
| `CN2020-REQUIRED-B2-2.1.4` | EXP-01 | rejected | 保留 MECH-04 机制映射；实验验证能力由 CAP-EXPERIMENTAL-INQUIRY 表达。 |
| `CN2020-REQUIRED-B3-3.2.1` | EXP-01 | rejected | 保留 EM-02；多用电表使用由 CAP-MEASUREMENT 表达。 |
| `CN2020-REQUIRED-B3-3.2.2` | EXP-01 | rejected | 保留 EM-02；实验、测量、数据解释分别由 CAP 标签表达。 |
| `CN2020-REQUIRED-B3-3.2.4` | EXP-01 | rejected | 保留 EM-02；测量电源电动势和内阻由 CAP-MEASUREMENT 表达。 |

## 3. WAV-01 / EM-04 boundary conflicts

The mechanism map defines WAV-01 as mechanical vibration, mechanical waves and optical phenomena, and explicitly excludes electromagnetic waves. EM-04 owns electromagnetic-wave generation, propagation and spectrum. Therefore the following curriculum-map candidate links conflict with the approved boundary:

| Course node | Legacy course-map link | Canonical Crosswalk | Decision |
|---|---|---|---|
| `CN2020-REQUIRED-B3-3.3.4` | WAV-01 | EM-04 | Reject WAV-01; retain EM-04. |
| `CN2020-REQUIRED-B3-3.3.5` | WAV-01 | EM-04 | Reject WAV-01; retain EM-04. |
| `CN2020-REQUIRED-B3-3.3.6` | WAV-01 + MOD-01 | MOD-01 | Reject WAV-01 under current definition; propose EM-04 + MOD-01 because the standard states light is an electromagnetic wave and its energy is quantized. Proposed EM-04 edge remains candidate pending human decision. |

## 4. Other unresolved mapping questions

1. `CN2020-REQUIRED-B3-3.4.2 → MECH-04`: the course requirement is general energy conversion, total-energy conservation and directionality. MECH-04 currently emphasizes work, kinetic/potential energy and mechanical-energy conservation. Keep candidate until an expert decides whether MECH-04 is intentionally broad or a separate cross-domain energy mechanism is needed.
2. `CN2020-REQUIRED-B3-3.1.2 → CAP-EXPERIMENTAL-INQUIRY`: the standard says to appreciate the scientific ideas and methods in the inquiry process of Coulomb's law, but does not explicitly require students to design or conduct an experiment. Keep candidate under the current execution-oriented CAP definition.
3. Crosswalk summary says 84 mechanism edges, while the actual mechanism table contains 86 rows. MAP-001 task JSON also records 86 candidate mechanism edges. The actual table has 86 rows and 86 unique source-target pairs; update the stale summary count in a separately reviewed documentation change.
4. Curriculum map candidate-mechanism cells and the Crosswalk are not fully synchronized. Crosswalk remains the canonical relationship source per the existing document design; do not silently rewrite map cells during this review.

## 5. Review boundaries

- No course node wording, stable IDs, course standard baseline, or mechanism IDs were changed.
- No runtime code, tests, or Golden baselines were changed.
- P1 exclusions remain provisional until the P1 review batch.
