/**
 * B1-R02：模块级架构边界的静态回归门。
 *
 * 与 tests/legacyBoundary.test.ts 的分工：
 * - LEG-1/2/3 继续守护「内核不 import physics/legacy」、目录存在性与双入口仿真；
 * - 本文件用 TypeScript AST 覆盖 ARCH-001~ARCH-005，识别 import / import type /
 *   export-from / 动态 import / require / import-require 六类依赖语法，并含反向用例。
 *
 * ARCH-006（render 展示职责不能只靠模块依赖检查）由
 * docs/project-context/REVIEW-CHECKLIST.md 要求 Reviewer 人工核查。
 *
 * 已知事实：src/problem/answerFormat.ts ↔ answerFormatters.ts 存在运行期文件级环；
 * DOC-1 是针对该环的「登记性测试」，只记录能够被 AST 扫描识别的观测值，
 * 不是循环依赖检测或防护测试，其 PASS 不代表无环/环已被防护。
 * 本文件不修改业务模块，也不把该环当作失败。
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import * as ts from "typescript";

const SRC = fileURLToPath(new URL("../src/", import.meta.url));
const BUSINESS = ["model", "problem", "scene", "render", "server", "legacy"] as const;
type BusinessModule = (typeof BUSINESS)[number];

type DependencyKind =
  | "import"
  | "import-type"
  | "export-from"
  | "export-type-from"
  | "dynamic-import"
  | "require"
  | "import-require";

interface DependencyEdge {
  kind: DependencyKind;
  specifier: string;
  line: number;
}

interface ArchRule {
  id: string;
  source: BusinessModule;
  forbidden: readonly BusinessModule[];
}

const RULES: readonly ArchRule[] = [
  {
    id: "ARCH-001",
    source: "model",
    forbidden: ["problem", "scene", "render", "server", "legacy"],
  },
  {
    id: "ARCH-002",
    source: "scene",
    forbidden: ["model", "problem", "render", "server", "legacy"],
  },
  {
    id: "ARCH-003",
    source: "problem",
    forbidden: ["render", "scene", "legacy", "server"],
  },
  {
    id: "ARCH-004",
    source: "legacy",
    forbidden: ["render", "problem", "server"],
  },
  {
    id: "ARCH-005",
    source: "server",
    forbidden: ["render", "legacy", "model", "scene"],
  },
];

function toPosix(rel: string): string {
  return rel.split(path.sep).join("/");
}

function tsFilesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return tsFilesIn(full);
    return entry.name.endsWith(".ts") ? [full] : [];
  });
}

function relFromSrc(file: string): string {
  return toPosix(path.relative(SRC, file));
}

function literalText(node: ts.Node | undefined): string | null {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  return null;
}

/**
 * 用 TypeScript AST 提取六类依赖，而不是用行正则；注释里的 import 不会被误判。
 */
function collectDependencyEdges(rel: string, source: string): DependencyEdge[] {
  const sf = ts.createSourceFile(
    rel,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const edges: DependencyEdge[] = [];

  const push = (node: ts.Node, kind: DependencyKind, specifier: string | null): void => {
    if (!specifier) return;
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    edges.push({ kind, specifier, line: line + 1 });
  };

  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      push(
        node,
        node.importClause?.isTypeOnly ? "import-type" : "import",
        literalText(node.moduleSpecifier),
      );
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      push(
        node,
        node.isTypeOnly ? "export-type-from" : "export-from",
        literalText(node.moduleSpecifier),
      );
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      push(
        node,
        "import-require",
        literalText(node.moduleReference.expression),
      );
    } else if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        push(node, "dynamic-import", literalText(node.arguments[0]));
      } else if (
        ts.isIdentifier(node.expression) &&
        node.expression.text === "require"
      ) {
        push(node, "require", literalText(node.arguments[0]));
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sf);
  return edges;
}

/** 把相对 specifier 解析为 src 内的模块名；非相对路径不是本规则的业务依赖。 */
function targetBusinessModule(fromRel: string, specifier: string): BusinessModule | null {
  if (!specifier.startsWith(".")) return null;
  let target = path.posix.normalize(
    path.posix.join(path.posix.dirname(fromRel), specifier),
  );
  if (target.endsWith(".js")) target = `${target.slice(0, -3)}.ts`;
  const first = target.split("/")[0];
  return BUSINESS.includes(first as BusinessModule) ? (first as BusinessModule) : null;
}

function offendersFor(rule: ArchRule): string[] {
  const offenders: string[] = [];
  for (const file of tsFilesIn(path.join(SRC, rule.source))) {
    const rel = relFromSrc(file);
    const source = readFileSync(file, "utf8");
    for (const edge of collectDependencyEdges(rel, source)) {
      const target = targetBusinessModule(rel, edge.specifier);
      if (target && rule.forbidden.includes(target)) {
        offenders.push(`${rel}:${edge.line} [${edge.kind}] -> ${edge.specifier}`);
      }
    }
  }
  return offenders;
}

for (const rule of RULES) {
  test(`${rule.id} ${rule.source} 不得依赖 ${rule.forbidden.join("/")}`, () => {
    assert.deepEqual(
      offendersFor(rule),
      [],
      `${rule.id} 发现越界依赖：\n${offendersFor(rule).join("\n")}`,
    );
  });
}

test("REV-1 人为构造的 ARCH 违规依赖均可被识别", () => {
  for (const rule of RULES) {
    const forbidden = rule.forbidden[0];
    const rel = `${rule.source}/__probe__.ts`;
    const source = `import "../${forbidden}/probe.js";\n`;
    const edges = collectDependencyEdges(rel, source);
    assert.equal(edges.length, 1, `${rule.id} 扫描器未识别构造的 import`);
    assert.equal(
      targetBusinessModule(rel, edges[0].specifier),
      forbidden,
      `${rule.id} 构造依赖未被解析到 ${forbidden}`,
    );
  }
});

test("REV-2 import/import type/export from/动态 import/require 六类语法均被识别", () => {
  const rel = "model/__probe__.ts";
  const source = [
    'import { a } from "../render/a.js";',
    'import type { B } from "../legacy/b.js";',
    'export { c } from "../scene/c.js";',
    'export type { D } from "../problem/d.js";',
    'const loaded = await import("../server/e.js");',
    'const required = require("../legacy/f.js");',
    'import g = require("../scene/g.js");',
    "void loaded; void required; void g;",
    "",
  ].join("\n");

  const edges = collectDependencyEdges(rel, source);
  assert.deepEqual(
    edges.map((edge) => edge.kind),
    [
      "import",
      "import-type",
      "export-from",
      "export-type-from",
      "dynamic-import",
      "require",
      "import-require",
    ],
  );
  assert.deepEqual(
    edges.map((edge) => targetBusinessModule(rel, edge.specifier)),
    ["render", "legacy", "scene", "problem", "server", "legacy", "scene"],
  );
});

test("REV-3 注释中的伪 import 不应产生依赖边", () => {
  const rel = "model/__probe__.ts";
  const source = [
    "// import \"../render/fake.js\";",
    "/* export { x } from \"../legacy/fake.js\"; */",
    "const text = \"import('../server/fake.js')\";",
    "",
  ].join("\n");
  assert.deepEqual(collectDependencyEdges(rel, source), []);
});

/**
 * DOC-1 是「登记性测试」（registration-only），不是循环依赖检测，也不是循环依赖防护门。
 *
 * - 目的：仅把 src/problem/answerFormat.ts ↔ answerFormatters.ts 这一已知运行期环
 *   通过 AST 观察能力记录下来，证明本文件所用的扫描器「能够看见」该环；
 * - 它不断言「无环」，也不在环出现/消失时判失败——断言只校验观察值为布尔，
 *   因此 aToB/bToA 任一取值都不会让本测试失败；
 * - 因此本测试的 PASS 不得被解读为“已检测到环并通过”或“代码无环/环已被防护”，
 *   它只表示“登记信息已产出”。真实环状态以 t.diagnostic 输出的观测值为准，
 *   并按 DEPENDENCY-RULES.md §三 / DECISIONS.md 作为已知事实登记，未在本任务修复。
 */
test("DOC-1 已知运行期环的登记性观察（非循环依赖检测/防护测试）", (t) => {
  const aRel = "problem/answerFormat.ts";
  const bRel = "problem/answerFormatters.ts";
  const aSource = readFileSync(path.join(SRC, aRel), "utf8");
  const bSource = readFileSync(path.join(SRC, bRel), "utf8");

  const aToB = collectDependencyEdges(aRel, aSource).some((edge) =>
    edge.specifier.includes("answerFormatters"),
  );
  const bToA = collectDependencyEdges(bRel, bSource).some((edge) =>
    edge.specifier.includes("answerFormat"),
  );

  t.diagnostic(
    `[登记性观察，非检测结论] answerFormat <-> answerFormatters: ` +
      `aToB=${aToB}, bToA=${bToA}；` +
      "PASS 仅表示登记完成，不代表环被检测通过/已防护/已修复；" +
      "依据 DEPENDENCY-RULES.md §三仅登记，本任务不修改业务模块。",
  );
  assert.equal(typeof aToB, "boolean");
  assert.equal(typeof bToA, "boolean");
});
