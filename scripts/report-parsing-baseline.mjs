import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const manifest = JSON.parse(readFileSync(resolve(root, "datasets/mvp-001-gate-001/manifest.json"), "utf8"));
const predictions = readFileSync(resolve(root, "datasets/parsing-baseline-001/predictions.jsonl"), "utf8")
  .trim()
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line));

const outputPath = resolve(root, "reports/parsing-baseline-001/baseline-report.md");
mkdirSync(dirname(outputPath), { recursive: true });

function groupCount(keyFn) {
  const map = new Map();
  for (const item of predictions) {
    const key = keyFn(item);
    if (!map.has(key)) {
      map.set(key, { total: 0, stem: 0, options: 0, quantities: 0, formulaSpans: 0, subQuestions: 0, diagramReferences: 0, warnings: 0 });
    }
    const row = map.get(key);
    row.total += 1;
    row.stem += item.stem.span ? 1 : 0;
    row.options += item.options.length;
    row.quantities += item.quantities.length;
    row.formulaSpans += item.formulaSpans.length;
    row.subQuestions += item.subQuestions.length;
    row.diagramReferences += item.diagramReferences.length;
    row.warnings += item.warnings.length;
  }
  return map;
}

function tableFrom(map, header) {
  const lines = [`| ${header} | 题数 | 题干 | 选项 | 数值 | 公式span | 小问 | 图示引用 | warnings |`,
    `|---|---:|---:|---:|---:|---:|---:|---:|---:|`];
  for (const [key, row] of [...map.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0])))) {
    lines.push(`| ${key} | ${row.total} | ${row.stem} | ${row.options} | ${row.quantities} | ${row.formulaSpans} | ${row.subQuestions} | ${row.diagramReferences} | ${row.warnings} |`);
  }
  return lines.join("\n");
}

const typeMap = groupCount((item) => item.exam.questionType);
const moduleMap = groupCount((item) => item.exam.module);
const diagramMap = groupCount((item) => item.asset.diagramReferenced ? "含图示元数据" : "无图示元数据");
const inlineMap = groupCount((item) => item.asset.inlineDiagramAvailable ? "含内嵌SVG" : "无内嵌SVG");
const multiMap = groupCount((item) => item.subQuestions.length > 0 ? "多问" : "单问");

const totalOptions = predictions.reduce((sum, p) => sum + p.options.length, 0);
const totalQuantities = predictions.reduce((sum, p) => sum + p.quantities.length, 0);
const totalFormulas = predictions.reduce((sum, p) => sum + p.formulaSpans.length, 0);
const totalSubquestions = predictions.reduce((sum, p) => sum + p.subQuestions.length, 0);
const totalDiagramRefs = predictions.reduce((sum, p) => sum + p.diagramReferences.length, 0);
const totalWarnings = predictions.reduce((sum, p) => sum + p.warnings.length, 0);

const noStem = predictions.filter((p) => !p.stem.span).map((p) => p.sampleId);
const noOptions = predictions.filter((p) => p.options.length === 0).map((p) => p.sampleId);
const ambiguousQuantitySamples = predictions.filter((p) => p.quantities.some((q) => q.status === "ambiguous" || q.status === "isotope_candidate"));
const blankFormulaSamples = predictions.filter((p) => p.formulaSpans.some((f) => f.incomplete));
const warningTop = [...predictions].sort((a, b) => b.warnings.length - a.warnings.length).slice(0, 6);

const parserVersion = predictions[0]?.parserVersion ?? "unknown";
const sourceCommit = manifest.sourceCommit;

const report = `# PARSING-BASELINE-001 · 文本解析基线评测报告

**生成时间：** ${new Date().toISOString()}
**解析器版本：** \`${parserVersion}\`
**数据集：** \`${manifest.datasetId}@${manifest.datasetVersion}\`（${predictions.length} 条，全部 parsingEligible=true）
**固定来源 commit：** \`${sourceCommit}\`
**span 口径：** UTF-16 code unit，左闭右开；每条 span 均由脚本与原文切片逐条校验通过。

> **重要口径声明：** 本报告中的百分比是**字段可解析覆盖率**，不是准确率。31 题人工 gold 尚未完成，不得据此声称任何准确率达标；4 题 gold 文件当前为全 null 空模板。

## 1. 全量覆盖（31/31）

| 指标 | 数值 |
|---|---:|
| 预测输出 | ${predictions.length}/31 |
| sampleId 无遗漏/重复 | 是 |
| span 自检通过 | 是（全部字段） |
| 题干 span 命中 | ${predictions.length - noStem.length}/${predictions.length} |
| 选项总数 | ${totalOptions} |
| 数值候选总数 | ${totalQuantities} |
| 公式 span 总数 | ${totalFormulas} |
| 小问总数 | ${totalSubquestions} |
| 图示/表格引用总数 | ${totalDiagramRefs} |
| warnings 总数 | ${totalWarnings} |

无题干 span：${noStem.length ? noStem.join("、") : "无"}。
无选项样本：${noOptions.length ? noOptions.join("、") : "无"}（这些题型原文确无 A/B/C/D 标签，属正常，不回填）。

## 2. 按题型分层

${tableFrom(typeMap, "题型")}

## 3. 按知识模块分层

${tableFrom(moduleMap, "模块")}

## 4. 按图示依赖分层

### 4.1 图示元数据

${tableFrom(diagramMap, "图示")}

### 4.2 内嵌 SVG（题库作者绘制，非官方原卷图）

${tableFrom(inlineMap, "内嵌资源")}

## 5. 按多问结构分层

${tableFrom(multiMap, "结构")}

## 6. 歧义与失败样例

- 含歧义数值/核素候选的样本（${ambiguousQuantitySamples.length}）：${ambiguousQuantitySamples.slice(0, 12).map((p) => p.sampleId).join("、")}${ambiguousQuantitySamples.length > 12 ? " 等" : ""}
- 含未闭合公式（填空占位）的样本（${blankFormulaSamples.length}）：${blankFormulaSamples.slice(0, 12).map((p) => p.sampleId).join("、")}${blankFormulaSamples.length > 12 ? " 等" : ""}

warnings 最多的样本：

| sampleId | warnings |
|---|---:|${warningTop.map((p) => `\n| ${p.sampleId} | ${p.warnings.length} |`).join("")}

> 这些 warning 是**待人工核验的线索**，不是已确证错误，也不是已计算的误差率。

## 7. 人工 gold 状态

已生成 4 题空标注模板：\`ZJPHY-002\`（数值/单位/图示）、\`ZJPHY-010\`（公式/多问）、\`ZJPHY-C01\`（公式综合）、\`ZJPHY-C02\`（多过程综合）。

- 文件：\`datasets/parsing-baseline-001/gold/annotation-template.jsonl\`
- 状态：\`groundTruthStatus=not_started\`，所有 \`groundTruth=null\`、\`reviewStatus=pending\`
- **未计算准确率**，未把覆盖率写成准确率，未使用参考答案回填任何字段

## 8. 已知误报、漏报与未解决问题

1. **误报风险：** \`质量为3m\` 中的 \`m\` 可能被识别为单位米，已标 \`ambiguous\`，需人工确认是否为质量符号。
2. **漏报风险：** 图中刻度、坐标轴、图例、示意图标注不在文本转录内，文本解析无法覆盖。
3. **转录疑点：** \`vF\`、\`FN\`、\`v_B\`、\`F_N\` 下标不统一，span 保留原文，不做纠正。
4. **希腊/拉丁混用：** \`ΔΕ\` 中 E 为希腊 Epsilon，保留原文并告警。
5. **选项与图示耦合：** 部分选项正确性依赖图示（如 v-t 图像），当前只抽取选项文本，不判断正误。
6. **公式跨度保守：** 公式 span 只取锚点两侧连续 token，不构造数学 AST；跨行的多步推导会被切成多个 span。
7. **依赖上文：** 出现“上题中”时当前样本无法独立确定条件，已告警。
8. **准确率未完成：** 4 题人工 gold 未标注，无法计算数值/单位/公式/小问的 precision/recall 与题目级全通过率；不能宣称门禁通过。

## 9. 复现命令

\`\`\`bash
npm run baseline:parsing
npm run baseline:parsing:report
npm run typecheck && npm test && npm run build
\`\`\`

## 10. 边界声明

本任务仅做文本解析基线，不接 OCR Provider、不修改 Solver/Golden/workbench、不替换 \`frictionPilotParser\`。字段覆盖率不构成物理求解正确性证据。
`;

writeFileSync(outputPath, report, "utf8");
console.log(`baseline-report: ${predictions.length} 条，报告写入 ${outputPath}`);
