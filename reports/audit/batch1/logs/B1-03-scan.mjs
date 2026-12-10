// B1-03 read-only evidence scanner.
// Prints reproducible line-level evidence for contract declarations, consumers and JSON shapes.
// Does not import or execute application code; only reads text files.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();

function walk(dir, ext, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, ext, out);
    else if (name.endsWith(ext)) out.push(full);
  }
  return out;
}

const srcFiles = walk("src", ".ts").sort();
const testFiles = testscan();

function testscan() {
  return walk("tests", ".ts").sort();
}

const decls = [
  ["ProblemIR", "src/problem/types.ts", /^export interface ProblemIR \{/],
  ["Quantity", "src/problem/types.ts", /^export interface Quantity \{/],
  ["GeometryIR", "src/problem/types.ts", /^export interface GeometryIR \{/],
  ["ConstraintIR", "src/problem/types.ts", /^export interface ConstraintIR \{/],
  ["ForceIR", "src/problem/types.ts", /^export interface ForceIR \{/],
  ["CandidateEventIR", "src/problem/types.ts", /^export interface CandidateEventIR \{/],
  ["TargetIR", "src/problem/types.ts", /^export interface TargetIR \{/],
  ["TargetAnswer", "src/problem/solve.ts", /^export interface TargetAnswer \{/],
  ["AnswerValue", "src/problem/answerValue.ts", /^export type AnswerValue =/],
  ["ScenarioRecipe", "src/problem/scenarios/registry.ts", /^export interface ScenarioRecipe \{/],
  ["ScenarioSkeleton", "src/problem/scenarios/registry.ts", /^export interface ScenarioSkeleton \{/],
  ["ModelSceneConfig", "src/model/types.ts", /^export interface ModelSceneConfig \{/],
  ["ModelFrame", "src/model/types.ts", /^export interface ModelFrame \{/],
  ["ModelPhysicsState", "src/model/types.ts", /^export interface ModelPhysicsState \{/],
  ["ModelStatePatch", "src/model/types.ts", /^export interface ModelStatePatch \{/],
  ["ModelOutputDef", "src/model/types.ts", /^export interface ModelOutputDef \{/],
  ["ModelOutputSource", "src/model/types.ts", /^export type ModelOutputSource =/],
  ["ModelSimulationEvent", "src/model/types.ts", /^export interface ModelSimulationEvent \{/],
  ["PhysicsState", "src/legacy/types.ts", /^export interface PhysicsState \{/],
  ["SimulationFrame", "src/legacy/types.ts", /^export interface SimulationFrame /],
  ["SimulationEvent", "src/legacy/types.ts", /^export interface SimulationEvent \{/],
  ["PhysicsScene", "src/scene/types.ts", /^export interface PhysicsScene \{/],
];

console.log("=== DECLARATIONS ===");
for (const [name, file, re] of decls) {
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  const idx = lines.findIndex((line) => re.test(line));
  console.log(`DECL|${name}|${file}:${idx + 1}|${idx >= 0 ? lines[idx].trim() : "NOT_FOUND"}`);
}

console.log("=== CONSUMERS (src/**/*.ts; line-level matches, max 8 per pattern) ===");
const patterns = [
  ["IR.geometry", /ir\.geometry\b/g],
  ["IR.constraints", /ir\.constraints\b/g],
  ["IR.forces", /ir\.forces\b/g],
  ["IR.candidateEvents", /ir\.candidateEvents\b/g],
  ["IR.relations", /ir\.relations\b/g],
  ["IR.initialConditions", /ir\.initialConditions\b/g],
  ["IR.motionStages", /ir\.motionStages\b/g],
  ["IR.bodies", /ir\.bodies\b/g],
  ["IR.targets", /ir\.targets\b/g],
  ["IR.outputSpec.answerFormat", /ir\.outputSpec\.answerFormat\b/g],
  ["ModelFrame.origin", /config\.frame\.origin\b/g],
  ["ModelFrame.gravityDirection", /frame\.gravityDirection\b/g],
  ["ModelFrame.basis", /\.basis\b/g],
  ["ModelFrame.plane", /\.plane\b/g],
  ["ModelFrame.gravityInPlane", /\.gravityInPlane\b/g],
  ["ModelFrame.candidates", /\.candidates\b/g],
  ["recipe.outputs()", /\.outputs\(/g],
  ["Scene JSON stringify", /JSON\.stringify/g],
];
for (const [label, re] of patterns) {
  const hits = [];
  for (const file of srcFiles) {
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((line, i) => {
      re.lastIndex = 0;
      if (re.test(line)) hits.push(`${relative(file)}:${i + 1}`);
    });
  }
  console.log(`CONSUMER|${label}|total=${hits.length}|${hits.slice(0, 8).join(",")}`);
}

console.log("=== TEST REFERENCES (tests/**/*.ts, file counts) ===");
const testPatterns = [
  ["ProblemIR", /ProblemIR/g],
  ["ScenarioRecipe", /ScenarioRecipe|getScenarioRecipe/g],
  ["ModelSceneConfig", /ModelSceneConfig/g],
  ["ModelPhysicsState", /ModelPhysicsState/g],
  ["ModelOutputSource", /event_time|state_q|body_state|event_speed|event_position|event_acceleration_magnitude/g],
  ["TargetAnswer", /TargetAnswer|answersOfScene|solveTargets/g],
  ["SimulationFrame/legacy", /SimulationFrame|PhysicsState|simulateModel/g],
  ["golden frames/events", /frames|events/g],
  ["benchmark schema/gold", /schema\.json|gold\.geometry|gold\.constraints/g],
];
for (const [label, re] of testPatterns) {
  const files = [];
  for (const file of testFiles) {
    const text = readFileSync(file, "utf8");
    re.lastIndex = 0;
    if (re.test(text)) files.push(relative(file));
  }
  console.log(`TESTREF|${label}|files=${files.length}|${files.join(",")}`);
}

console.log("=== GOLDEN JSON SHAPES ===");
for (const file of ["tests/golden/PHYS-001-baseline.json", "tests/golden/PHYS-002-baseline.json"]) {
  const j = JSON.parse(readFileSync(file, "utf8"));
  console.log(`GOLDEN|${file}|root=${Object.keys(j).join(",")}|frames=${j.frames?.length}|events=${j.events?.length}`);
  console.log(`GOLDEN|${file}|frame0=${JSON.stringify(j.frames?.[0])}`);
  console.log(`GOLDEN|${file}|event0=${JSON.stringify(j.events?.[0])}`);
}

function relative(file) {
  return relativePath(file);
}
function relativePath(file) {
  return file.startsWith(ROOT) ? file.slice(ROOT.length + 1).replaceAll("\\", "/") : file;
}
