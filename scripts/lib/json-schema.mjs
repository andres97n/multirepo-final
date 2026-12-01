/**
 * scripts/lib/json-schema.mjs — Minimal JSON Schema validation (stdlib only).
 *
 * Shared by scripts/modules.mjs and scripts/perf/budgets.mjs.
 */

/**
 * Validates `value` against a JSON Schema draft-07 subset. Throws with a precise
 * message (path + reason) on failure. Covers what modules.schema.json and
 * perf-budgets.schema.json use: type (incl. integer and null), enum, required,
 * additionalProperties, properties, items, pattern, minItems, uniqueItems,
 * minLength, minimum, maximum, exclusiveMinimum, minProperties.
 */
export function validateSchema(value, schema, path = '$') {
  if (schema.type) {
    const actual = valueType(value);
    const matches = schema.type === 'integer' ? Number.isInteger(value) : actual === schema.type;
    if (!matches) {
      throw new Error(`schema: ${path} expected type ${schema.type}, got ${actual}`);
    }
  }
  if (schema.enum && !schema.enum.includes(value)) {
    throw new Error(
      `schema: ${path} must be one of ${schema.enum.join(', ')}; got ${String(value)}`,
    );
  }
  if (schema.pattern && typeof value === 'string' && !new RegExp(schema.pattern).test(value)) {
    throw new Error(`schema: ${path} does not match pattern ${String(schema.pattern)}`);
  }
  if (
    typeof schema.minLength === 'number' &&
    typeof value === 'string' &&
    value.length < schema.minLength
  ) {
    throw new Error(`schema: ${path} must have length >= ${String(schema.minLength)}`);
  }
  if (typeof value === 'number') {
    if (typeof schema.minimum === 'number' && value < schema.minimum) {
      throw new Error(`schema: ${path} must be >= ${String(schema.minimum)}; got ${String(value)}`);
    }
    if (typeof schema.maximum === 'number' && value > schema.maximum) {
      throw new Error(`schema: ${path} must be <= ${String(schema.maximum)}; got ${String(value)}`);
    }
    if (typeof schema.exclusiveMinimum === 'number' && value <= schema.exclusiveMinimum) {
      throw new Error(
        `schema: ${path} must be > ${String(schema.exclusiveMinimum)}; got ${String(value)}`,
      );
    }
  }
  if (
    typeof schema.minItems === 'number' &&
    Array.isArray(value) &&
    value.length < schema.minItems
  ) {
    throw new Error(`schema: ${path} must have >= ${String(schema.minItems)} items`);
  }
  if (schema.uniqueItems && Array.isArray(value)) {
    const seen = new Set();
    for (const item of value) {
      const key = JSON.stringify(item);
      if (seen.has(key)) {
        throw new Error(`schema: ${path} has duplicate item ${key}`);
      }
      seen.add(key);
    }
  }
  if (
    schema.type === 'object' &&
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  ) {
    if (
      typeof schema.minProperties === 'number' &&
      Object.keys(value).length < schema.minProperties
    ) {
      throw new Error(`schema: ${path} must have >= ${String(schema.minProperties)} properties`);
    }
    if (schema.required) {
      for (const key of schema.required) {
        if (!Object.hasOwn(value, key)) {
          throw new Error(`schema: ${path} missing required property "${key}"`);
        }
      }
    }
    const allowedKeys = schema.properties ? Object.keys(schema.properties) : [];
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        if (!allowedKeys.includes(key)) {
          throw new Error(`schema: ${path} has unexpected property "${key}"`);
        }
      }
    }
    if (schema.properties) {
      for (const [key, propSchema] of Object.entries(schema.properties)) {
        if (Object.hasOwn(value, key)) {
          validateSchema(value[key], propSchema, `${path}.${key}`);
        }
      }
    }
    if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
      const known = schema.properties ? Object.keys(schema.properties) : [];
      for (const [key, val] of Object.entries(value)) {
        if (!known.includes(key)) {
          validateSchema(val, schema.additionalProperties, `${path}.${key}`);
        }
      }
    }
  }
  if (schema.type === 'array' && Array.isArray(value) && schema.items) {
    for (let i = 0; i < value.length; i++) {
      validateSchema(value[i], schema.items, `${path}[${String(i)}]`);
    }
  }
}

function valueType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}
