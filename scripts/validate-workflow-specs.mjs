import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaPath = path.join(root, "specs", "workflow.schema.json");
const workflowsDir = path.join(root, "specs", "workflows");
const indexPath = path.join(workflowsDir, "index.json");

const expectedIds = ["CON-001", "RES-001", "ANA-001", "DES-001", "EXE-001", "REV-001"];
const allowedStatuses = new Set(["draft", "approved", "deprecated"]);
const expectedHandoffPayload = [
  "project_context",
  "current_objective",
  "confirmed_facts",
  "assumptions",
  "decisions",
  "constraints",
  "artifacts",
  "open_questions",
  "approval_status",
  "recommended_next_workflow",
];

function fail(message) {
  console.error(`Result: FAIL`);
  console.error(message);
  process.exit(1);
}

function readJson(file, label) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    fail(`${label}: unreadable JSON at ${path.relative(root, file)}: ${error.message}`);
  }
}

function sameArray(actual, expected) {
  return (
    Array.isArray(actual) &&
    actual.length === expected.length &&
    actual.every((value, index) => value === expected[index])
  );
}

function missingFields(object, fields) {
  return fields.filter((field) => !Object.prototype.hasOwnProperty.call(object, field));
}

let schema;
try {
  schema = readJson(schemaPath, "Workflow Schema");
} catch (error) {
  fail(error.message);
}

const ajv = new Ajv2020({ allErrors: true, strict: false });
let validateSchema;
try {
  validateSchema = ajv.compile(schema);
} catch (error) {
  fail(`Workflow Schema: compile failed: ${error.message}`);
}
console.log("Workflow Schema: valid");

const index = readJson(indexPath, "Workflow index");
const indexRequired = [
  "schema_version",
  "status",
  "workflow_schema",
  "recommended_default_flow",
  "allowed_return_paths",
  "handoff_payload",
  "workflows",
];
const missingIndexFields = missingFields(index, indexRequired);
if (missingIndexFields.length > 0) {
  fail(`Workflow index: missing required fields: ${missingIndexFields.join(", ")}`);
}
if (!allowedStatuses.has(index.status)) {
  fail(`Workflow index: invalid status ${index.status}`);
}
if (index.workflow_schema !== "specs/workflow.schema.json") {
  fail(`Workflow index: workflow_schema must point to specs/workflow.schema.json`);
}
if (!sameArray(index.recommended_default_flow, expectedIds)) {
  fail("Workflow index: recommended_default_flow does not match the six approved v1 candidates");
}
if (!sameArray(index.handoff_payload, expectedHandoffPayload)) {
  fail("Workflow index: handoff_payload does not match the unified handoff contract");
}
if (!Array.isArray(index.workflows) || index.workflows.length !== expectedIds.length) {
  fail(`Workflow index: expected ${expectedIds.length} workflow entries`);
}
console.log("Workflow index: valid");

const workflowFiles = fs
  .readdirSync(workflowsDir, { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith(".json") && entry.name !== "index.json")
  .map((entry) => path.join(workflowsDir, entry.name))
  .sort((a, b) => path.basename(a).localeCompare(path.basename(b)));

if (workflowFiles.length !== expectedIds.length) {
  fail(`Workflow specifications: expected ${expectedIds.length} files, found ${workflowFiles.length}`);
}

const parseErrors = [];
const workflows = [];
for (const file of workflowFiles) {
  const relative = path.relative(root, file);
  const basename = path.basename(file);
  let workflow;
  try {
    workflow = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    parseErrors.push(`${relative}: unreadable JSON: ${error.message}`);
    continue;
  }

  const fileWorkflowId = basename.slice(0, 7).toUpperCase();
  if (!expectedIds.includes(fileWorkflowId)) {
    parseErrors.push(`${relative}: filename does not start with a known workflow id`);
  }
  if (workflow.workflow_id !== fileWorkflowId) {
    parseErrors.push(
      `${relative}: workflow_id ${workflow.workflow_id ?? "missing"} does not match filename prefix ${fileWorkflowId}`,
    );
  }
  if (!validateSchema(workflow)) {
    parseErrors.push(`${relative}: schema invalid: ${ajv.errorsText(validateSchema.errors, { separator: " | " })}`);
  }
  if (!allowedStatuses.has(workflow.status)) {
    parseErrors.push(`${relative}: invalid status ${workflow.status}`);
  }
  if (!sameArray(workflow.handoff_payload, expectedHandoffPayload)) {
    parseErrors.push(`${relative}: handoff_payload does not match the unified handoff contract`);
  }
  workflows.push({ file, relative, basename, workflow });
}

if (parseErrors.length > 0) {
  fail(`Workflow specifications:\n- ${parseErrors.join("\n- ")}`);
}

const seenIds = new Map();
for (const item of workflows) {
  const id = item.workflow.workflow_id;
  if (seenIds.has(id)) {
    fail(`Workflow IDs: duplicate ${id} in ${seenIds.get(id)} and ${item.relative}`);
  }
  seenIds.set(id, item.relative);
}
console.log(`Workflow IDs: unique (${seenIds.size})`);

for (const item of workflows) {
  console.log(`  - ${item.workflow.workflow_id}: valid (${item.basename})`);
}
console.log(`Workflow specifications: ${workflows.length} valid`);

const workflowStatuses = new Set(workflows.map((item) => item.workflow.status));
if (workflowStatuses.size !== 1 || !workflowStatuses.has(index.status)) {
  fail(`Workflow status: specifications and index must share one status, got files=${[...workflowStatuses].join(",")} index=${index.status}`);
}
console.log(`Workflow status: ${index.status} (${workflows.length})`);

const knownIds = new Set(seenIds.keys());
for (const item of workflows) {
  for (const nextId of item.workflow.next_workflow_ids) {
    if (!knownIds.has(nextId)) {
      fail(`Handoff references: ${item.workflow.workflow_id} points to unknown workflow ${nextId}`);
    }
  }
}
console.log("Handoff references: valid (all next_workflow_ids resolve)");

const indexIds = new Set();
const indexFiles = new Set();
for (const entry of index.workflows) {
  const entryRequired = [
    "workflow_id",
    "name",
    "file",
    "status",
    "category",
    "primary_responsibility",
    "next_workflow_ids",
  ];
  const missing = missingFields(entry, entryRequired);
  if (missing.length > 0) {
    fail(`Workflow index entry ${entry.workflow_id ?? "unknown"}: missing ${missing.join(", ")}`);
  }
  if (indexIds.has(entry.workflow_id)) {
    fail(`Workflow index: duplicate workflow_id ${entry.workflow_id}`);
  }
  if (indexFiles.has(entry.file)) {
    fail(`Workflow index: duplicate file ${entry.file}`);
  }
  indexIds.add(entry.workflow_id);
  indexFiles.add(entry.file);

  if (!knownIds.has(entry.workflow_id)) {
    fail(`Workflow index: ${entry.workflow_id} has no matching specification file`);
  }
  if (!workflowFiles.some((file) => path.basename(file) === entry.file)) {
    fail(`Workflow index: file ${entry.file} does not exist in specs/workflows`);
  }

  const item = workflows.find((candidate) => candidate.workflow.workflow_id === entry.workflow_id);
  if (item.basename !== entry.file) {
    fail(`Workflow index: ${entry.workflow_id} maps to ${entry.file}, but file is ${item.basename}`);
  }
  if (item.workflow.name !== entry.name) {
    fail(`Workflow index: ${entry.workflow_id} name mismatch`);
  }
  if (item.workflow.status !== entry.status) {
    fail(`Workflow index: ${entry.workflow_id} status mismatch`);
  }
  if (item.workflow.category !== entry.category) {
    fail(`Workflow index: ${entry.workflow_id} category mismatch`);
  }
  if (!sameArray(item.workflow.next_workflow_ids, entry.next_workflow_ids)) {
    fail(`Workflow index: ${entry.workflow_id} next_workflow_ids mismatch`);
  }
  if (!sameArray(index.allowed_return_paths[entry.workflow_id], entry.next_workflow_ids)) {
    fail(`Workflow index: ${entry.workflow_id} allowed_return_paths mismatch`);
  }
}

for (const id of expectedIds) {
  if (!indexIds.has(id)) {
    fail(`Workflow index: missing workflow_id ${id}`);
  }
}
console.log("Index consistency: valid");

function validationErrors(data) {
  const errors = [];
  if (!validateSchema(data)) {
    errors.push(ajv.errorsText(validateSchema.errors, { separator: " | " }));
  }
  for (const nextId of Array.isArray(data.next_workflow_ids) ? data.next_workflow_ids : []) {
    if (!knownIds.has(nextId)) {
      errors.push(`unknown handoff target ${nextId}`);
    }
  }
  return errors;
}

const baseWorkflow = structuredClone(workflows[0].workflow);
const missingRequired = structuredClone(baseWorkflow);
delete missingRequired.status;
const invalidStatus = structuredClone(baseWorkflow);
invalidStatus.status = "reviewed";
const unknownHandoff = structuredClone(baseWorkflow);
unknownHandoff.next_workflow_ids = ["ZZZ-999"];

const negativeSamples = [
  { name: "missing required field status", data: missingRequired },
  { name: "status outside allowed enum", data: invalidStatus },
  { name: "nonexistent handoff workflow id", data: unknownHandoff },
];

for (const sample of negativeSamples) {
  const errors = validationErrors(sample.data);
  if (errors.length === 0) {
    fail(`Negative validation: ${sample.name} was incorrectly accepted`);
  }
}
console.log(`Negative validation: ${negativeSamples.length} invalid samples rejected`);
console.log("Result: PASS");
