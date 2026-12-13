/** Shared condition operators for the browser form engine and API validator. */
export function evaluateCondition(expression, answers = {}) {
  if (!expression) return true;
  const checks = (expression.conditions || []).map((term) => {
    if (term?.conditions) return evaluateCondition(term, answers);
    const actual = answers[term.fieldKey || term.field_key || term.field];
    const expected = term.value;
    switch (term.operator) {
      case 'equals': return Array.isArray(actual) ? actual.map(String).includes(String(expected)) : String(actual ?? '') === String(expected ?? '');
      case 'notEquals': return Array.isArray(actual) ? !actual.map(String).includes(String(expected)) : String(actual ?? '') !== String(expected ?? '');
      case 'contains': return Array.isArray(actual) ? actual.map(String).includes(String(expected)) : String(actual ?? '').includes(String(expected ?? ''));
      case 'notContains': return Array.isArray(actual) ? !actual.map(String).includes(String(expected)) : !String(actual ?? '').includes(String(expected ?? ''));
      case 'greaterThan': return compareValues(actual, expected) > 0;
      case 'lessThan': return compareValues(actual, expected) < 0;
      case 'greaterThanOrEqual': return compareValues(actual, expected) >= 0;
      case 'lessThanOrEqual': return compareValues(actual, expected) <= 0;
      case 'isEmpty': return actual == null || actual === '' || (Array.isArray(actual) && actual.length === 0);
      case 'isNotEmpty': return !(actual == null || actual === '' || (Array.isArray(actual) && actual.length === 0));
      default: return false;
    }
  });
  return String(expression.logic || 'and').toLowerCase() === 'or' ? checks.some(Boolean) : checks.every(Boolean);
}

function compareValues(actual, expected) {
  if (actual == null || expected == null || actual === '' || expected === '') return Number.NaN;
  const actualNumber = Number(actual); const expectedNumber = Number(expected);
  if (actual !== '' && expected !== '' && Number.isFinite(actualNumber) && Number.isFinite(expectedNumber)) return actualNumber - expectedNumber;
  return String(actual ?? '').localeCompare(String(expected ?? ''));
}

function conditionReferences(expression) {
  const keys = [];
  for (const term of expression?.conditions || []) {
    if (term?.conditions) keys.push(...conditionReferences(term));
    else keys.push(term.fieldKey || term.field_key || term.field);
  }
  return keys.filter(Boolean);
}

/** Resolve visibility recursively so a hidden answer cannot control another question. */
export function evaluateVisibility(fields, answers = {}) {
  const byKey = new Map(fields.map((field) => [field.key, field]));
  const memo = new Map();
  const visibleFor = (field, stack = new Set()) => {
    if (memo.has(field.key)) return memo.get(field.key);
    if (!field.visibleWhen) { memo.set(field.key, true); return true; }
    if (stack.has(field.key)) return false;
    const nextStack = new Set(stack);
    nextStack.add(field.key);
    const context = {};
    for (const key of conditionReferences(field.visibleWhen)) {
      const source = byKey.get(key);
      if (source && visibleFor(source, nextStack) && Object.hasOwn(answers, key)) context[key] = answers[key];
    }
    const visible = evaluateCondition(field.visibleWhen, context);
    memo.set(field.key, visible);
    return visible;
  };
  for (const field of fields) visibleFor(field);
  return memo;
}
