// Dependency-free JSON Schema subset validator, sufficient for
// data/guardians.schema.json (draft 2020-12 keywords actually used there):
// $ref (local #/... pointers), $defs, allOf, contains, const, enum, type
// (single or array, incl. integer/null), required, properties,
// additionalProperties (false or schema), items, minItems/maxItems,
// pattern, minLength/maxLength, minimum/maximum,
// exclusiveMinimum/exclusiveMaximum (numeric form), format (ignored
// annotation unless a checker is registered below), uniqueItems.
// Unknown keywords are ignored, matching JSON Schema annotation behavior;
// do not rely on this for schemas using keywords outside the subset.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const typeOf = (v) =>
  v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const deepEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function resolveRef(root, ref) {
  if (!ref.startsWith('#/')) throw new Error('unsupported $ref: ' + ref);
  let node = root;
  for (const part of ref.slice(2).split('/')) {
    node = node[part.replace(/~1/g, '/').replace(/~0/g, '~')];
    if (node === undefined) throw new Error('unresolvable $ref: ' + ref);
  }
  return node;
}

const FORMAT_CHECKERS = {
  // No format assertions are used by guardians.schema.json; registered
  // checkers can be added here if a future schema_version introduces one.
};

export function validateAgainstSchema(data, schema, root = schema, path = '$', errors = []) {
  if (schema === true || schema == null) return errors;
  if (schema === false) { errors.push(path + ': value not allowed'); return errors; }
  if (schema.$ref) validateAgainstSchema(data, resolveRef(root, schema.$ref), root, path, errors);

  if ('const' in schema && !deepEqual(data, schema.const))
    errors.push(`${path}: expected const ${JSON.stringify(schema.const)}, got ${JSON.stringify(data)}`);
  if (schema.enum && !schema.enum.some((e) => deepEqual(data, e)))
    errors.push(`${path}: ${JSON.stringify(data)} not in enum ${JSON.stringify(schema.enum)}`);

  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    const ok = types.some((t) =>
      t === 'integer' ? Number.isInteger(data)
      : t === 'number' ? typeof data === 'number' && Number.isFinite(data)
      : typeOf(data) === t);
    if (!ok) { errors.push(`${path}: expected type ${types.join('|')}, got ${typeOf(data)}`); return errors; }
  }

  if (typeof data === 'number') {
    if (schema.minimum !== undefined && data < schema.minimum)
      errors.push(`${path}: ${data} < minimum ${schema.minimum}`);
    if (schema.maximum !== undefined && data > schema.maximum)
      errors.push(`${path}: ${data} > maximum ${schema.maximum}`);
    if (typeof schema.exclusiveMinimum === 'number' && data <= schema.exclusiveMinimum)
      errors.push(`${path}: ${data} <= exclusiveMinimum ${schema.exclusiveMinimum}`);
    if (typeof schema.exclusiveMaximum === 'number' && data >= schema.exclusiveMaximum)
      errors.push(`${path}: ${data} >= exclusiveMaximum ${schema.exclusiveMaximum}`);
  }

  if (typeof data === 'string') {
    if (schema.pattern && !new RegExp(schema.pattern).test(data))
      errors.push(`${path}: ${JSON.stringify(data)} does not match pattern ${schema.pattern}`);
    if (schema.minLength !== undefined && data.length < schema.minLength)
      errors.push(`${path}: shorter than minLength ${schema.minLength}`);
    if (schema.maxLength !== undefined && data.length > schema.maxLength)
      errors.push(`${path}: longer than maxLength ${schema.maxLength}`);
    if (schema.format && FORMAT_CHECKERS[schema.format] && !FORMAT_CHECKERS[schema.format](data))
      errors.push(`${path}: does not match format ${schema.format}`);
  }

  if (Array.isArray(data)) {
    if (schema.minItems !== undefined && data.length < schema.minItems)
      errors.push(`${path}: ${data.length} items < minItems ${schema.minItems}`);
    if (schema.maxItems !== undefined && data.length > schema.maxItems)
      errors.push(`${path}: ${data.length} items > maxItems ${schema.maxItems}`);
    if (schema.uniqueItems && new Set(data.map((v) => JSON.stringify(v))).size !== data.length)
      errors.push(`${path}: items are not unique`);
    if (schema.items) data.forEach((item, i) =>
      validateAgainstSchema(item, schema.items, root, `${path}[${i}]`, errors));
    if (schema.contains) {
      const hit = data.some((item) =>
        validateAgainstSchema(item, schema.contains, root, path, []).length === 0);
      if (!hit) errors.push(`${path}: no item matches "contains" schema`);
    }
  }

  if (isObject(data)) {
    for (const key of schema.required || [])
      if (!(key in data)) errors.push(`${path}: missing required property "${key}"`);
    const props = schema.properties || {};
    for (const [key, value] of Object.entries(data)) {
      if (key in props) validateAgainstSchema(value, props[key], root, `${path}.${key}`, errors);
      else if (schema.additionalProperties === false)
        errors.push(`${path}: unknown property "${key}" (additionalProperties: false)`);
      else if (isObject(schema.additionalProperties))
        validateAgainstSchema(value, schema.additionalProperties, root, `${path}.${key}`, errors);
    }
  }

  for (const sub of schema.allOf || [])
    validateAgainstSchema(data, sub, root, path, errors);

  return errors;
}

export function validateGuardians(data, schema) {
  const errors = validateAgainstSchema(data, schema);
  return { valid: errors.length === 0, errors };
}

// CLI: node tools/validate-guardians.mjs [data.json] [schema.json]
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const here = dirname(fileURLToPath(import.meta.url));
  const dataPath = process.argv[2] || join(here, '..', 'data', 'guardians.json');
  const schemaPath = process.argv[3] || join(here, '..', 'data', 'guardians.schema.json');
  const data = JSON.parse(readFileSync(dataPath, 'utf8'));
  const schema = JSON.parse(readFileSync(schemaPath, 'utf8'));
  const { valid, errors } = validateGuardians(data, schema);
  if (valid) {
    console.log(`VALID ${dataPath} against ${schemaPath} (${data.metadata.length} guardians, schema_version ${data.schema_version})`);
  } else {
    console.error(`INVALID ${dataPath}:`);
    for (const e of errors) console.error('  - ' + e);
    process.exit(1);
  }
}
