#!/usr/bin/env node
// Product OS v1.0 — necessary-field validator and Playbook router.
// Uses Node built-in modules only. No third-party dependencies.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROUTING_MAP_PATH = resolve(HERE, '../context/routing-map.json');

const STATUSES = [
  'DRAFT', 'READY', 'IN_PROGRESS', 'IMPLEMENTED', 'VERIFIED',
  'REVIEWED', 'BLOCKED', 'HUMAN_ACCEPTED', 'MERGED'
];
const TASK_TYPES = ['implementation', 'documentation', 'audit', 'review', 'validation', 'migration'];
const DOMAINS = ['physics', 'product-os', 'infrastructure', 'cross-cutting'];
const RISK_TYPES = ['CONFIRMED', 'ASSUMPTION', 'UNKNOWN'];
const REVIEW_RESULTS = ['PENDING', 'PASS', 'FAIL'];
const HUMAN_APPROVALS = ['PENDING', 'APPROVED', 'REJECTED'];
const REQUIRED = [
  'task_id', 'title', 'objective', 'task_type', 'domain', 'status',
  'context_refs', 'playbooks', 'baseline', 'scope', 'acceptance',
  'verification', 'evidence', 'risks', 'approval'
];

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isString = (v) => typeof v === 'string' && v.trim().length > 0;
const isStringArray = (v) => Array.isArray(v) && v.length > 0 && v.every(isString);
const isIntOrNull = (v) => v === null || (Number.isInteger(v) && !Number.isNaN(v));
const inSet = (set, v) => typeof v === 'string' && set.includes(v);

function validateTask(task) {
  const errors = [];
  if (!isObject(task)) return ['task must be a JSON object'];

  for (const key of REQUIRED) {
    if (!(key in task)) errors.push(`missing required field: ${key}`);
  }

  if (!isString(task.task_id)) {
    errors.push('task_id must be a non-empty string');
  } else if (!/^[A-Z0-9][A-Z0-9-]{2,}$/.test(task.task_id)) {
    errors.push('task_id must match ^[A-Z0-9][A-Z0-9-]{2,}$');
  }
  if (!isString(task.title)) errors.push('title must be a non-empty string');
  if (!isString(task.objective)) errors.push('objective must be a non-empty string');
  if (!inSet(TASK_TYPES, task.task_type)) {
    errors.push(`task_type must be one of: ${TASK_TYPES.join(', ')}`);
  }
  if (!inSet(DOMAINS, task.domain)) {
    errors.push(`domain must be one of: ${DOMAINS.join(', ')}`);
  }
  if (!inSet(STATUSES, task.status)) {
    errors.push(`status must be one of: ${STATUSES.join(', ')}`);
  }

  if (!isStringArray(task.context_refs)) {
    errors.push('context_refs must be a non-empty array of non-empty strings');
  }
  if (!isStringArray(task.playbooks)) {
    errors.push('playbooks must be a non-empty array of non-empty strings');
  } else {
    for (const p of task.playbooks) {
      if (!/^playbooks\/physics\/0[1-5]-.*\.md$/.test(p)) {
        errors.push(`playbooks entry has invalid path: ${p}`);
      }
    }
  }

  const baseline = task.baseline;
  if (!isObject(baseline)) {
    errors.push('baseline must be an object');
  } else {
    for (const key of ['commit', 'branch', 'audit_baseline']) {
      if (!isString(baseline[key])) errors.push(`baseline.${key} must be a non-empty string`);
    }
  }

  const scope = task.scope;
  if (!isObject(scope)) {
    errors.push('scope must be an object');
  } else {
    for (const key of ['allow_modify', 'allow_create', 'forbidden']) {
      if (!Array.isArray(scope[key])) errors.push(`scope.${key} must be an array`);
    }
    if (Array.isArray(scope.forbidden) && scope.forbidden.length === 0) {
      errors.push('scope.forbidden must contain at least one constraint');
    }
  }

  if (!isStringArray(task.acceptance)) {
    errors.push('acceptance must be a non-empty array of non-empty strings');
  }
  if (!isStringArray(task.evidence)) {
    errors.push('evidence must be a non-empty array of non-empty strings');
  }

  if (!Array.isArray(task.verification) || task.verification.length === 0) {
    errors.push('verification must be a non-empty array');
  } else {
    for (const [index, item] of task.verification.entries()) {
      if (!isObject(item)) {
        errors.push(`verification[${index}] must be an object`);
        continue;
      }
      for (const key of ['command', 'expected', 'log_path']) {
        if (!isString(item[key])) errors.push(`verification[${index}].${key} must be a non-empty string`);
      }
      if (!('exit_code' in item)) {
        errors.push(`verification[${index}].exit_code is required (integer or null)`);
      } else if (!isIntOrNull(item.exit_code)) {
        errors.push(`verification[${index}].exit_code must be an integer or null`);
      }
    }
  }

  if (!Array.isArray(task.risks) || task.risks.length === 0) {
    errors.push('risks must be a non-empty array');
  } else {
    for (const [index, item] of task.risks.entries()) {
      if (!isObject(item)) {
        errors.push(`risks[${index}] must be an object`);
        continue;
      }
      if (!isString(item.description)) errors.push(`risks[${index}].description must be a non-empty string`);
      if (!inSet(RISK_TYPES, item.type)) {
        errors.push(`risks[${index}].type must be one of: ${RISK_TYPES.join(', ')}`);
      }
      if (!isString(item.handling)) errors.push(`risks[${index}].handling must be a non-empty string`);
    }
  }

  const approval = task.approval;
  if (!isObject(approval)) {
    errors.push('approval must be an object');
  } else {
    if (!isString(approval.coding_agent)) errors.push('approval.coding_agent must be a non-empty string');
    if (!isString(approval.independent_reviewer)) errors.push('approval.independent_reviewer must be a non-empty string');
    if (!inSet(REVIEW_RESULTS, approval.review_result)) {
      errors.push(`approval.review_result must be one of: ${REVIEW_RESULTS.join(', ')}`);
    }
    if (!inSet(HUMAN_APPROVALS, approval.human_approval)) {
      errors.push(`approval.human_approval must be one of: ${HUMAN_APPROVALS.join(', ')}`);
    }
  }

  return errors;
}

function routeTask(task) {
  const map = JSON.parse(readFileSync(ROUTING_MAP_PATH, 'utf8'));
  for (const rule of map.rules) {
    const when = rule.when || {};
    if (when.task_type && when.task_type !== task.task_type) continue;
    if (when.domain && when.domain !== task.domain) continue;
    const any = when.context_refs_any || [];
    if (any.length > 0 && !any.some((token) => task.context_refs.some((ref) => ref.includes(token)))) continue;
    return rule;
  }
  return map.default;
}

const args = process.argv.slice(2);
const routeMode = args.includes('--route');
const file = args.find((arg) => !arg.startsWith('--'));
if (!file) {
  console.error('USAGE: node validate-task.mjs [--route] <task.json>');
  process.exit(2);
}

let task;
try {
  task = JSON.parse(readFileSync(file, 'utf8'));
} catch (error) {
  console.error(`ERROR: cannot parse ${file}: ${error.message}`);
  process.exit(2);
}

const errors = validateTask(task);
if (errors.length > 0) {
  for (const error of errors) console.error(`ERROR: ${error}`);
  console.error(`INVALID: ${file} (${errors.length} error(s))`);
  process.exit(1);
}

console.log(`VALID: ${file}`);
if (routeMode) {
  const route = routeTask(task);
  console.log(`ROUTE_RULE=${route.id}`);
  console.log(`PRIMARY_PLAYBOOK=${route.primary_playbook}`);
  console.log(`PLAYBOOKS=${route.playbooks.join(',')}`);
}
process.exit(0);
