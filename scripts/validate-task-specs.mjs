import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaPath = path.join(root, "specs", "task.schema.json");
const tasksDir = path.join(root, "specs", "tasks");

function fail(message) {
  console.error(message);
  process.exit(1);
}

function describeErrors(validator, label) {
  const errors = validator.errors ?? [];
  if (errors.length === 0) return "no details available";
  return `${errors.length} error(s): ${ajv.errorsText(errors, { separator: " | " })}`;
}

let schema;
try {
  schema = JSON.parse(fs.readFileSync(schemaPath, "utf8"));
} catch (error) {
  fail(`Task Schema: unreadable at ${schemaPath}: ${error.message}`);
}

const ajv = new Ajv2020({ allErrors: true, strict: false });
let validate;
try {
  validate = ajv.compile(schema);
} catch (error) {
  fail(`Task Schema: compile failed: ${error.message}`);
}
console.log("Task Schema: valid");

const examples = Array.isArray(schema.examples) ? schema.examples : [];
for (const [index, example] of examples.entries()) {
  if (!validate(example)) {
    fail(`Embedded example ${index + 1}: invalid - ${describeErrors(validate, `example ${index + 1}`)}`);
  }
}
console.log(`Embedded examples: ${examples.length} valid`);

function listJsonFiles(directory) {
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...listJsonFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      files.push(fullPath);
    }
  }
  return files;
}

const taskFiles = fs.existsSync(tasksDir) ? listJsonFiles(tasksDir) : [];
if (taskFiles.length === 0) {
  fail("Task specifications: none found under specs/tasks");
}

const parsedTasks = [];
for (const file of taskFiles) {
  let task;
  try {
    task = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    fail(`Task specification ${path.relative(root, file)}: unreadable JSON: ${error.message}`);
  }
  if (!validate(task)) {
    fail(`Task specification ${path.relative(root, file)}: invalid - ${describeErrors(validate, file)}`);
  }
  parsedTasks.push(task);
}
console.log(`Task specifications: ${taskFiles.length} valid`);

const baseTask = structuredClone(parsedTasks[0]);
const missingStatus = structuredClone(baseTask);
delete missingStatus.status;
const invalidStatus = structuredClone(baseTask);
invalidStatus.status = "not-a-real-status";

const negativeSamples = [
  { name: "missing required field status", data: missingStatus },
  { name: "status outside allowed enum", data: invalidStatus },
];

for (const sample of negativeSamples) {
  if (validate(sample.data)) {
    fail(`Negative validation: ${sample.name} was incorrectly accepted`);
  }
}
console.log(`Negative validation: ${negativeSamples.length} invalid samples rejected`);
console.log("Result: PASS");
