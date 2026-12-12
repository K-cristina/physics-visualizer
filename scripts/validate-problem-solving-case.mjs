import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaPath = path.join(root, "specs", "problem-solving-case.schema.json");

let schema;
try {
  schema = JSON.parse(fs.readFileSync(schemaPath, "utf8"));
} catch (error) {
  console.error(`ProblemSolvingCase Schema: unreadable JSON: ${error.message}`);
  process.exit(1);
}

const ajv = new Ajv2020({ allErrors: true, strict: false });
try {
  ajv.compile(schema);
} catch (error) {
  console.error(`ProblemSolvingCase Schema: Draft 2020-12 compilation failed: ${error.message}`);
  process.exit(1);
}

console.log("ProblemSolvingCase Schema: Draft 2020-12 compilation passed");
