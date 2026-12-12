# Grade 10 Function Concept & Representation Slice Mapping

Task: CURRICULUM-002 | Related technical slice: Function Concept & Representation
Status: Scope and candidate mappings; not approved or implemented.
Standard basis: 《普通高中数学课程标准（2017年版2020年修订）》 printed pp.18-22.
Official PDF: https://www.pep.com.cn/xw/zt/rjwy/gzkb2020/202205/P020220517519489596282.pdf

## 1. Official curriculum boundary

Under Theme 2, Function / Function Concept and Properties, the standard requires:
- Build the complete function concept using set language and correspondence, based on variable dependence.
- Understand function elements and find simple function domains.
- Choose graph, table or analytic-expression representations for a context and understand the role of the graph.
- Understand and simply apply simple piecewise functions.
- Use graphs and symbolic language for monotonicity, maximum/minimum; understand parity; understand periodicity in trigonometric functions.

These are official curriculum requirements (printed p.18). Product priorities P0/P1 below are Northstar decisions, not official labels.

## 2. Slice boundary

In scope:
- Relation as a function: input/output sets, correspondence and uniqueness.
- Function elements: domain, codomain/range distinction where relevant, actual range, function value.
- Evaluate f(a).
- Read values from a table.
- Read graph points, values and simple contextual meaning.
- Interpret simple analytic expressions and admissible inputs.
- Convert simple functions among analytic expression, table and graph.
- Compare equivalent representations, including the role of domain.
- Elementary contextual modeling when input/output relationship is explicit.

Not in the initial slice:
- Full systematic monotonicity, extrema, parity and periodicity analysis.
- General function transformations and parameterized families.
- Detailed power, exponential, logarithmic and trigonometric function-family analysis.
- Function zero theorem and bisection.
- Complex piecewise analysis and boundary-heavy composition.
- Composite/inverse functions as independent topics.
- Limits, derivatives, continuity and calculus.
- Arbitrary natural-language math solving beyond the agreed input contract.

Simple piecewise functions are explicit standard requirements, but proposed P1 after simple single-rule functions and representation conversion are stable.

## 3. Knowledge points, representative tasks and CAPs

| ID | Atomic learning objective | Representative task archetype | Priority | Applicable CAPs | Standard link |
|---|---|---|---|---|---|
| FUNC-KP-001 | Decide whether a finite relation satisfies function uniqueness | Given mapping/pairs, identify function or counterexample | P0 | CAP-01,02,03,04,06 | FUNC-CONCEPT-01 |
| FUNC-KP-002 | Identify domain and actual range from finite mapping | Given input/output sets and arrows, list domain/range; detect unused codomain values | P0 | CAP-01,02,04,05,06 | FUNC-CONCEPT-01 |
| FUNC-KP-003 | Evaluate f(a) from simple analytic rule | Substitute integer/rational input and verify | P0 | CAP-01,02,03,04,06 | FUNC-CONCEPT-01 |
| FUNC-KP-004 | Read f(a) from table | Exact row lookup; handle absent input | P0 | CAP-01,02,04,05,06 | FUNC-REP-01 |
| FUNC-KP-005 | Read f(a) from graph | Locate x=a and read y; mark approximate vs exact | P0 | CAP-01,02,03,04,05,06 | FUNC-REP-01 |
| FUNC-KP-006 | Construct value table from expression | Select admissible x values and calculate outputs | P0 | CAP-01,02,03,04,05,06 | FUNC-REP-01 |
| FUNC-KP-007 | Plot graph from finite table/simple expression | Generate points and graph with traceable coordinates | P0 | CAP-01,02,03,04,05,06 | FUNC-REP-01 |
| FUNC-KP-008 | Convert among analytic, table and graph representations | Identify/produce equivalent second representation | P0 | CAP-01,02,03,04,05,06 | FUNC-REP-01 |
| FUNC-KP-009 | Determine admissible domain for simple expressions | Polynomial, simple rational and square-root examples | P0 | CAP-01,02,03,04,06 | FUNC-CONCEPT-01 |
| FUNC-KP-010 | Decide whether two descriptions define same function | Compare domains and outputs for all shared inputs | P1 | CAP-01,02,03,04,06 | FUNC-CONCEPT-01 |
| FUNC-KP-011 | Interpret simple contextual graph/table | Distance-time or cost-quantity; identify variables and units | P1 | CAP-01,02,03,04,05,06 | FUNC-REP-01; FUNC-APP-01 |
| FUNC-KP-012 | Represent a simple piecewise rule | Two-branch definition and graph over stated intervals | P1 | CAP-01,02,03,04,05,06 | FUNC-PIECEWISE-01 |

## 4. CAP applicability

These are product capability mappings, not official curriculum categories.

| CAP | Responsibility | Evidence/output |
|---|---|---|
| CAP-01 Input & Understanding | Parse symbols, sets, table, graph or concise prompt; identify givens and requested result | Normalized input and ambiguity flags |
| CAP-02 Structural Analysis | Identify variables, sets, relation, function elements, representation type and constraints | Function structure object |
| CAP-03 Strategy Selection | Select substitution, mapping validation, table lookup, graph read or conversion | Explicit operation plan |
| CAP-04 Explanation Generation | Explain why a relation is/isn't a function, how value/domain was obtained, or how forms correspond | Student-facing reasoning |
| CAP-05 Representation & Visualization | Render mapping diagram, table, points and graph; synchronize forms | Visual model with coordinate traceability |
| CAP-06 Mathematical Verification | Check uniqueness, domain restrictions, arithmetic, point membership and equivalence | Assertions / expected-result checks |

## 5. Test-set seed (archetypes, not golden items)

| Test ID | Archetype | Expected verification |
|---|---|---|
| FCR-P0-001 | One input maps to two outputs | Reject as function |
| FCR-P0-002 | Mapping includes unused codomain element | Function; range excludes unused element |
| FCR-P0-003 | Simple expression and requested f(2) | Correct substitution/value |
| FCR-P0-004 | Table and requested f(a) | Exact lookup; missing input handled |
| FCR-P0-005 | Graph and requested f(a) | Correct coordinate reading; precision labelled |
| FCR-P0-006 | Table of points | Correct point set and plotted graph |
| FCR-P0-007 | Expression to value table | Correct inputs and outputs |
| FCR-P0-008 | Expression, table and graph for same function | Representation consistency |
| FCR-P0-009 | Rational expression | Exclude denominator-zero inputs |
| FCR-P0-010 | Square-root expression | Enforce nonnegative radicand |
| FCR-P0-011 | Same formula, different domains | Identify different functions |
| FCR-P1-012 | Two-branch simple piecewise function | Correct intervals and boundary behavior |
| FCR-P1-013 | Context graph | Identify variables, units and meaning |

Each future golden item needs authored statement, canonical answer, misconception/difficulty labels and independent mathematics review.

## 6. Priority rationale and implementation boundary

P0 is the smallest reusable vertical slice exercising all six CAPs without requiring advanced function-family analysis. P1 adds function equivalence, context interpretation and simple piecewise functions. These mappings do not prove that the current code supports any of them; implementation status must be checked against actual source and the approved capability-gap matrix.

## 7. Cross-version location differences

- PEP A: Compulsory 1, Ch.3 §3.1 “函数的概念及其表示”.
- PEP B: Compulsory 1, Ch.3 §3.1.1 “函数及其表示方法”.
- BNU: Compulsory 1, Ch.2, preceded by “生活中的变量关系”.
- Sujiao candidate: Compulsory 1, Ch.5 §§5.1-5.2 “函数的概念和图象” / “函数的表示方法”.
These affect textbook-sequence metadata, not shared requirement IDs.

Independent mathematics teacher review and product-owner acceptance are required before this is an approved technical contract.
