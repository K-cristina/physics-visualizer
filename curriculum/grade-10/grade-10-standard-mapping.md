# Grade 10 Textbook-to-Standard Mapping

Task: CURRICULUM-002 | Status: mapping schema and initial candidates; independent review pending.
Standard: 《普通高中数学课程标准（2017年版2020年修订）》
Official PDF: https://www.pep.com.cn/xw/zt/rjwy/gzkb2020/202205/P020220517519489596282.pdf

## Mapping rules

The Ministry standard publishes “内容要求” but not stable database IDs for each atomic requirement. IDs below are Northstar internal IDs, never official Ministry identifiers.
- Direct: textbook node explicitly teaches/assesses the requirement.
- Partial: only part of the requirement is covered.
- Extended: textbook content goes beyond the requirement.
- Unmapped: no defensible requirement identified yet.

Every mapping record must contain version, volume, chapter, section, page range, atomic knowledge point, internal requirement ID, relation type, textbook evidence, standard printed page/clause, confidence and reviewer status.

## Internal requirement register

| Internal ID | Requirement summary | Standard printed page | Domain |
|---|---|---:|---|
| MATH-CN2020-PREP-SET-01 | Set meaning, membership, natural/graphical/symbolic expression | 15-16 | Preparatory knowledge |
| MATH-CN2020-PREP-LOGIC-01 | Necessary/sufficient/necessary-and-sufficient conditions; quantifiers and negation | 16-17 | Preparatory knowledge |
| MATH-CN2020-PREP-INEQ-01 | Equality/inequality properties and basic inequality applications | 17 | Preparatory knowledge |
| MATH-CN2020-PREP-QUAD-01 | Use quadratic graphs for roots/zeroes and quadratic inequalities; connect functions, equations and inequalities | 17 | Preparatory knowledge / function bridge |
| MATH-CN2020-FUNC-CONCEPT-01 | Set-and-correspondence function concept; understand function elements; find simple domains | 18 | Function concept |
| MATH-CN2020-FUNC-REP-01 | Choose graph, table or analytic expression and understand the role of graphs | 18 | Function representation |
| MATH-CN2020-FUNC-PIECEWISE-01 | Understand and simply apply simple piecewise functions | 18 | Function representation |
| MATH-CN2020-FUNC-PROPERTY-01 | Use graphs/symbols for monotonicity, extrema; understand parity and trigonometric periodicity | 18 | Function properties |
| MATH-CN2020-FUNC-POWER-01 | Understand basic power functions via examples and graphs | 18-19 | Function families |
| MATH-CN2020-FUNC-EXP-01 | Exponent extension/operations and exponential function concept, graph, monotonicity/key points | 19 | Function families |
| MATH-CN2020-FUNC-LOG-01 | Logarithm/logarithmic function concept, graph, properties and relation to exponential function | 19 | Function families |
| MATH-CN2020-FUNC-TRIG-01 | Trigonometric functions, graphs, basic properties and simple periodic models | 19-20 | Trigonometric functions |
| MATH-CN2020-FUNC-APP-01 | Zeroes and equation roots, bisection, function models and simple real applications | 20 | Function applications |
| MATH-CN2020-GEO-VECTOR-01 | Plane vectors and applications | 20-21 | Geometry and algebra |
| MATH-CN2020-GEO-COMPLEX-01 | Complex numbers | 21 | Geometry and algebra |
| MATH-CN2020-GEO-3D-01 | Introductory solid geometry | 21 | Geometry and algebra |
| MATH-CN2020-STAT-01 | Statistics and probability requirements | 21-22 | Probability and statistics |

Page numbers are the standard's printed pages, not PDF viewer page indices. Core source passages: preparatory requirements pp.15-17; function theme pp.18-22.

## Initial textbook mapping candidates

| Version | Textbook location | Atomic candidate | Requirement ID | Relation | Evidence |
|---|---|---|---|---|---|
| PEP A 2019 | Compulsory 1 Ch.2 §2.3 | Use quadratic graph to reason about equation roots / inequality intervals | MATH-CN2020-PREP-QUAD-01 | Direct candidate | Section title confirmed; exercises pending |
| PEP A 2019 | Compulsory 1 Ch.3 §3.1 | Function uniqueness and correspondence | MATH-CN2020-FUNC-CONCEPT-01 | Direct candidate | Section title confirmed; body pending |
| PEP A 2019 | Compulsory 1 Ch.3 §3.1 | Identify domain/function elements and evaluate values | MATH-CN2020-FUNC-CONCEPT-01 | Direct candidate | Atomization candidate; page/body pending |
| PEP A 2019 | Compulsory 1 Ch.3 §3.1 | Convert analytic/table/graph forms | MATH-CN2020-FUNC-REP-01 | Direct candidate | Section title and secondary page range; exercises pending |
| PEP A 2019 | Compulsory 1 Ch.3 §3.2 | Monotonicity/extrema/parity | MATH-CN2020-FUNC-PROPERTY-01 | Direct candidate | Outside initial technical slice except graph-reading foundation |
| PEP A 2019 | Compulsory 1 Ch.3 §3.3 | Power function graphs | MATH-CN2020-FUNC-POWER-01 | Direct candidate | P1 expansion |
| PEP A 2019 | Compulsory 1 Ch.3 §3.4 | Simple function modeling | MATH-CN2020-FUNC-APP-01 | Direct candidate | Exercise examples pending |
| PEP B 2019 | Compulsory 1 Ch.3 §3.1.1 | Function concept and representation | MATH-CN2020-FUNC-CONCEPT-01; FUNC-REP-01 | Direct candidate | Official portal confirms Ch.3; subsection via secondary index |
| PEP B 2019 | Compulsory 1 Ch.3 §3.2 | Function-equation-inequality relationship | MATH-CN2020-PREP-QUAD-01; FUNC-APP-01 | Partial candidate | Exact content pending |
| BNU 2019 | Compulsory 1 Ch.2 | Function concept and representation | MATH-CN2020-FUNC-CONCEPT-01; FUNC-REP-01 | Direct candidate | Secondary directory only |
| BNU 2019 | Compulsory 1 Ch.2 §1 | Contextual variable dependence | MATH-CN2020-FUNC-CONCEPT-01 | Partial candidate | Section title only |
| Sujiao candidate | Compulsory 1 Ch.5 §§5.1-5.2 | Function concept/graph and representations | MATH-CN2020-FUNC-CONCEPT-01; FUNC-REP-01 | Direct candidate | Secondary directory; edition unresolved |
| Sujiao candidate | Compulsory 1 Ch.5 §§5.3-5.4 | Monotonicity/parity | MATH-CN2020-FUNC-PROPERTY-01 | Direct candidate | Outside initial technical slice except graph reading |

## Interpretation rules

- A chapter title is not an atomic requirement.
- One textbook exercise may combine multiple requirements.
- A standard requirement may be distributed across several chapters.
- Extended requires evidence that content exceeds the requirement, not merely different wording.
- Unmapped is a result only after source inspection, not a guess.
- Teaching prompts, learning expectations and standard examples are supporting evidence, not replacement requirement IDs.

All rows above are candidates. Promote to verified only after comparing the actual textbook passage/page with the standard passage/page and independent review.
