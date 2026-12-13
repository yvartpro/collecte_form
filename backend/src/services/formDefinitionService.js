import ApiError from '../utils/ApiError.js';
import { newId } from '../utils/ids.js';
import { evaluateCondition, evaluateVisibility } from '../../../shared/formConditions.js';

const TYPE_ALIASES = { short_text: 'text', long_text: 'textarea', integer: 'number', yes_no: 'boolean', checkbox: 'checkbox', other: 'text' };
const FIELD_TYPES = new Set(['text', 'textarea', 'number', 'decimal', 'email', 'phone', 'date', 'datetime', 'boolean', 'select', 'radio', 'checkbox']);
const NUMERIC_TYPES = new Set(['number', 'decimal']);
const ORDERABLE_TYPES = new Set(['number', 'decimal', 'date', 'datetime']);
const STRING_TYPES = new Set(['text', 'textarea', 'email', 'phone']);
const TEXT_DEFAULT_TYPES = new Set([...STRING_TYPES, 'date', 'datetime']);
const CHOICE_TYPES = new Set(['select', 'radio', 'checkbox']);
const NUMERIC_OPERATORS = new Set(['greaterThan', 'lessThan', 'greaterThanOrEqual', 'lessThanOrEqual']);
const ALL_OPERATORS = new Set(['equals', 'notEquals', 'contains', 'notContains', ...NUMERIC_OPERATORS, 'isEmpty', 'isNotEmpty']);
const MAX_CONDITION_DEPTH = 5;

function slug(value) {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'field';
}

export function normalizeDefinition(input = {}) {
  const definition = structuredClone(input && typeof input === 'object' && !Array.isArray(input) ? input : {});
  definition.title = String(definition.title || 'Untitled form').trim();
  definition.sections = (Array.isArray(definition.sections) ? definition.sections : []).map((section) => ({
    ...section,
    id: section.id || newId(),
    title: String(section.title || 'Section').trim(),
    description: section.description || '',
    fields: (Array.isArray(section.fields) ? section.fields : []).map((field) => {
      const type = TYPE_ALIASES[field.type] || field.type || 'text';
      return {
        ...field,
        id: field.id || newId(),
        key: String(field.key || slug(field.label)).trim(),
        code: field.code == null || field.code === '' ? null : String(field.code).trim(),
        label: String(field.label || '').trim(),
        helpText: field.helpText || field.help_text || '',
        type,
        required: Boolean(field.required),
        options: Array.isArray(field.options) ? field.options.map((option) => typeof option === 'string'
          ? { label: option, value: option }
          : { ...option, label: String(option.label ?? option.value ?? ''), value: String(option.value ?? option.label ?? '') }) : [],
        validation: field.validation && typeof field.validation === 'object' ? field.validation : {},
      };
    }),
  }));
  return definition;
}

function conditionFields(expression, depth = 0, out = []) {
  if (!expression || depth > MAX_CONDITION_DEPTH) return out;
  const terms = Array.isArray(expression.conditions) ? expression.conditions : [];
  for (const term of terms) {
    if (term?.conditions) conditionFields(term, depth + 1, out);
    else if (term && typeof term === 'object') out.push(term);
  }
  return out;
}

function validateExpression(expression, currentField, byKey, errors, path, depth = 0) {
  if (!expression || typeof expression !== 'object' || Array.isArray(expression)) {
    errors.push(`${path} must be a condition group.`); return;
  }
  if (depth > MAX_CONDITION_DEPTH) { errors.push(`${path} exceeds the maximum nesting depth.`); return; }
  const logic = String(expression.logic || 'and').toLowerCase();
  if (!['and', 'or'].includes(logic)) errors.push(`${path} logic must be AND or OR.`);
  if (!Array.isArray(expression.conditions) || expression.conditions.length === 0) {
    errors.push(`${path} must contain at least one condition.`); return;
  }
  expression.conditions.forEach((term, index) => {
    const termPath = `${path}.conditions[${index}]`;
    if (term?.conditions) return validateExpression(term, currentField, byKey, errors, termPath, depth + 1);
    const ref = String(term?.fieldKey || term?.field_key || term?.field || '');
    const target = byKey.get(ref);
    const operator = term?.operator;
    if (!target) { errors.push(`${termPath} references an unknown field.`); return; }
    if (target.id === currentField.id || ref === currentField.key) errors.push(`${termPath} cannot reference its own field.`);
    if (!ALL_OPERATORS.has(operator)) { errors.push(`${termPath} has an unsupported operator.`); return; }
    if (NUMERIC_OPERATORS.has(operator) && !ORDERABLE_TYPES.has(target.type)) errors.push(`${termPath} uses an ordering operator with an incompatible field type.`);
    if (NUMERIC_TYPES.has(target.type) && !['isEmpty', 'isNotEmpty'].includes(operator) && !Number.isFinite(Number(term.value))) errors.push(`${termPath} requires a numeric comparison value.`);
    if (['contains', 'notContains'].includes(operator) && !(STRING_TYPES.has(target.type) || target.type === 'checkbox')) errors.push(`${termPath} uses contains with an incompatible field type.`);
    if (['date', 'datetime'].includes(target.type) && NUMERIC_OPERATORS.has(operator) && Number.isNaN(Date.parse(String(term.value)))) errors.push(`${termPath} requires a valid date comparison value.`);
    if (target.type === 'boolean' && !['isEmpty', 'isNotEmpty'].includes(operator) && !['true', 'false'].includes(String(term.value))) errors.push(`${termPath} must compare Yes or No.`);
    if (!['isEmpty', 'isNotEmpty'].includes(operator) && term.value === undefined) errors.push(`${termPath} requires a comparison value.`);
    if (CHOICE_TYPES.has(target.type) && !['isEmpty', 'isNotEmpty'].includes(operator)) {
      const allowed = new Set(target.options.map((option) => option.value));
      if (target.allowOther) allowed.add('__other__');
      const values = Array.isArray(term.value) ? term.value : [term.value];
      if (values.some((value) => !allowed.has(String(value)))) errors.push(`${termPath} uses a value that is not an option of ${target.key}.`);
    }
  });
}

function isValidDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toISOString().slice(0, 10) === value;
}

export function validateDefinition(definition) {
  const errors = [];
  if (!definition || typeof definition !== 'object' || Array.isArray(definition)) return ['Definition must be a JSON object.'];
  if (!String(definition.title || '').trim()) errors.push('Form title is required.');
  if (!Array.isArray(definition.sections) || definition.sections.length === 0) errors.push('Add at least one section.');
  const allFields = [];
  const sectionIds = new Set();
  (definition.sections || []).forEach((section, si) => {
    const path = `sections[${si}]`;
    if (!section || typeof section !== 'object' || Array.isArray(section)) { errors.push(`${path} must be an object.`); return; }
    if (!section.id) errors.push(`${path}.id is required.`);
    else if (sectionIds.has(section.id)) errors.push(`${path}.id must be unique.`);
    sectionIds.add(section.id);
    if (!String(section.title || '').trim()) errors.push(`${path}.title is required.`);
    if (!Array.isArray(section.fields)) { errors.push(`${path}.fields must be an array.`); return; }
    section.fields.forEach((field, fi) => {
      const fieldPath = `${path}.fields[${fi}]`;
      if (!field || typeof field !== 'object' || Array.isArray(field)) { errors.push(`${fieldPath} must be an object.`); return; }
      if (!field.id) errors.push(`${fieldPath}.id is required.`);
      if (!String(field.key || '').trim()) errors.push(`${fieldPath}.key is required.`);
      if (!String(field.label || '').trim()) errors.push(`${fieldPath}.label is required.`);
      if (!FIELD_TYPES.has(field.type)) errors.push(`${fieldPath}.type is not supported.`);
      if (field.required !== undefined && typeof field.required !== 'boolean') errors.push(`${fieldPath}.required must be a boolean.`);
      if (field.allowOther && !CHOICE_TYPES.has(field.type)) errors.push(`${fieldPath}.allowOther is only supported for choice fields.`);
      if (CHOICE_TYPES.has(field.type)) {
        if (!Array.isArray(field.options) || field.options.length < 1) errors.push(`${fieldPath} requires at least one option.`);
        const values = (field.options || []).map((option) => String(option?.value ?? ''));
        if (values.some((value) => !value)) errors.push(`${fieldPath} options need stored values.`);
        if (new Set(values).size !== values.length) errors.push(`${fieldPath} option values must be unique.`);
        if (field.allowOther && values.includes('__other__')) errors.push(`${fieldPath} reserves __other__ for the Other choice.`);
        if ((field.options || []).some((option) => !String(option?.label ?? '').trim())) errors.push(`${fieldPath} option labels are required.`);
      }
      if (field.validation !== undefined && (!field.validation || typeof field.validation !== 'object' || Array.isArray(field.validation))) errors.push(`${fieldPath}.validation must be an object.`);
      const validation = field.validation || {};
      if (['min', 'max'].some((key) => validation[key] !== undefined) && !NUMERIC_TYPES.has(field.type)) errors.push(`${fieldPath} min/max require a numeric field.`);
      if (['minLength', 'maxLength'].some((key) => validation[key] !== undefined) && !STRING_TYPES.has(field.type)) errors.push(`${fieldPath} minLength/maxLength require a text field.`);
      for (const bound of ['min', 'max', 'minLength', 'maxLength']) {
        if (validation[bound] !== undefined && (!Number.isFinite(Number(validation[bound])) || Number(validation[bound]) < 0)) errors.push(`${fieldPath}.validation.${bound} must be a non-negative number.`);
        if (['minLength', 'maxLength'].includes(bound) && validation[bound] !== undefined && !Number.isInteger(Number(validation[bound]))) errors.push(`${fieldPath}.validation.${bound} must be a whole number.`);
      }
      if (validation.min !== undefined && validation.max !== undefined && Number(validation.min) > Number(validation.max)) errors.push(`${fieldPath} minimum cannot exceed maximum.`);
      if (validation.minLength !== undefined && validation.maxLength !== undefined && Number(validation.minLength) > Number(validation.maxLength)) errors.push(`${fieldPath} minimum length cannot exceed maximum length.`);
      if (field.default !== undefined && field.default !== null && field.default !== '') {
        if (NUMERIC_TYPES.has(field.type) && (typeof field.default !== 'number' || !Number.isFinite(field.default))) errors.push(`${fieldPath}.default must be a number.`);
        if (field.type === 'number' && !Number.isInteger(field.default)) errors.push(`${fieldPath}.default must be an integer.`);
        if (field.type === 'boolean' && typeof field.default !== 'boolean') errors.push(`${fieldPath}.default must be a Yes/No value.`);
        if (TEXT_DEFAULT_TYPES.has(field.type) && typeof field.default !== 'string') errors.push(`${fieldPath}.default must be text.`);
        if (field.type === 'email' && typeof field.default === 'string' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(field.default)) errors.push(`${fieldPath}.default must be a valid email.`);
        if (field.type === 'date' && typeof field.default === 'string' && !isValidDate(field.default)) errors.push(`${fieldPath}.default must be a valid date.`);
        if (field.type === 'datetime' && typeof field.default === 'string' && Number.isNaN(Date.parse(field.default))) errors.push(`${fieldPath}.default must be a valid date and time.`);
        if (CHOICE_TYPES.has(field.type)) {
          const defaults = field.type === 'checkbox' ? field.default : [field.default];
          const allowed = new Set((field.options || []).map((option) => option.value)); if (field.allowOther) allowed.add('__other__');
          if (!Array.isArray(defaults) || defaults.some((value) => !allowed.has(String(value)))) errors.push(`${fieldPath}.default contains an invalid option.`);
        }
      }
      if (NUMERIC_TYPES.has(field.type) && typeof field.default === 'number') {
        if (validation.min !== undefined && field.default < Number(validation.min)) errors.push(`${fieldPath}.default is below the minimum.`);
        if (validation.max !== undefined && field.default > Number(validation.max)) errors.push(`${fieldPath}.default is above the maximum.`);
      }
      if (typeof field.default === 'string') {
        if (validation.minLength !== undefined && field.default.length < Number(validation.minLength)) errors.push(`${fieldPath}.default is shorter than the minimum length.`);
        if (validation.maxLength !== undefined && field.default.length > Number(validation.maxLength)) errors.push(`${fieldPath}.default is longer than the maximum length.`);
      }
      allFields.push({ field, fieldPath });
    });
  });
  const byKey = new Map();
  const byId = new Map();
  for (const { field, fieldPath } of allFields) {
    if (byKey.has(field.key)) errors.push(`${fieldPath}.key duplicates another answer key.`);
    else byKey.set(field.key, field);
    if (!field.id) continue;
    if (byId.has(field.id)) errors.push(`${fieldPath}.id duplicates another field id.`);
    else byId.set(field.id, field);
  }
  const graph = new Map(allFields.map(({ field }) => [field.key, []]));
  for (const { field, fieldPath } of allFields) {
    for (const property of ['visibleWhen', 'requiredWhen']) if (field[property]) {
      validateExpression(field[property], field, byKey, errors, `${fieldPath}.${property}`);
      for (const term of conditionFields(field[property])) {
        const ref = String(term.fieldKey || term.field_key || term.field || '');
        if (byKey.has(ref)) graph.get(field.key)?.push(ref);
      }
    }
  }
  const visiting = new Set(); const visited = new Set();
  const visit = (key) => {
    if (visiting.has(key)) return true;
    if (visited.has(key)) return false;
    visiting.add(key);
    for (const dependency of graph.get(key) || []) if (visit(dependency)) return true;
    visiting.delete(key); visited.add(key); return false;
  };
  for (const key of graph.keys()) if (visit(key)) { errors.push('Conditional dependencies cannot contain cycles.'); break; }
  return [...new Set(errors)];
}


export function validateAnswers(definition, answers) {
  const errors = [];
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return { errors: ['Answers must be a JSON object.'], answers: {} };
  const fields = (definition.sections || []).flatMap((section) => section.fields || []);
  const visibleCache = evaluateVisibility(fields, answers);
  const activeAnswers = {};
  const visible = new Map();
  for (const field of fields) {
    const isVisible = visibleCache.get(field.key) ?? true;
    visible.set(field.key, isVisible);
    if (isVisible && Object.hasOwn(answers, field.key)) activeAnswers[field.key] = answers[field.key];
  }
  const sanitized = {};
  for (const field of fields) {
    const value = answers[field.key];
    if (!visible.get(field.key)) continue;
    const required = field.requiredWhen ? evaluateCondition(field.requiredWhen, activeAnswers) : Boolean(field.required);
    const empty = value == null || value === '' || (Array.isArray(value) && value.length === 0);
    if (required && empty) { errors.push(`${field.code ? `${field.code}: ` : ''}${field.label || field.key} is required.`); continue; }
    if (empty) continue;
    const type = field.type;
    const errorCountBeforeField = errors.length;
    if (type === 'boolean' && typeof value !== 'boolean') errors.push(`${field.label} must be Yes or No.`);
    else if (type === 'number' && (!Number.isInteger(value))) errors.push(`${field.label} must be a whole number.`);
    else if (type === 'decimal' && (typeof value !== 'number' || !Number.isFinite(value))) errors.push(`${field.label} must be a valid number.`);
    else if (['text', 'textarea', 'email', 'phone', 'date', 'datetime'].includes(type) && typeof value !== 'string') errors.push(`${field.label} must be text.`);
    else if (CHOICE_TYPES.has(type)) {
      const values = type === 'checkbox' ? value : [value];
      if (!Array.isArray(values) && type === 'checkbox') errors.push(`${field.label} must be a list of options.`);
      else {
        const allowed = new Set((field.options || []).map((option) => String(option.value)));
        if (values.some((option) => !allowed.has(String(option)) && !(field.allowOther && String(option) === '__other__'))) errors.push(`${field.label} contains an invalid option.`);
        const otherSelected = values.some((option) => String(option) === '__other__');
        const otherKey = `${field.key}__other`;
        if (field.allowOther && otherSelected) {
          const otherText = answers[otherKey];
          if (typeof otherText !== 'string' || !otherText.trim()) errors.push(`${field.label}: please specify the other answer.`);
          else sanitized[otherKey] = otherText.trim();
        }
      }
    }
    const rule = field.validation || {};
    if (NUMERIC_TYPES.has(type) && Number.isFinite(Number(value))) {
      if (rule.min !== undefined && Number(value) < Number(rule.min)) errors.push(`${field.label} must be at least ${rule.min}.`);
      if (rule.max !== undefined && Number(value) > Number(rule.max)) errors.push(`${field.label} must be at most ${rule.max}.`);
    }
    if (typeof value === 'string') {
      if (rule.minLength !== undefined && value.length < Number(rule.minLength)) errors.push(`${field.label} is too short.`);
      if (rule.maxLength !== undefined && value.length > Number(rule.maxLength)) errors.push(`${field.label} is too long.`);
      if (type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) errors.push(`${field.label} must be a valid email.`);
      if (type === 'date' && !isValidDate(value)) errors.push(`${field.label} must be a valid date.`);
      if (type === 'datetime' && Number.isNaN(Date.parse(value))) errors.push(`${field.label} must be a valid date and time.`);
    }
    if (errors.length === errorCountBeforeField) sanitized[field.key] = value;
  }
  return { errors, answers: sanitized };
}

export function assertValidDefinition(definition) {
  const errors = validateDefinition(definition);
  if (errors.length) throw new ApiError(400, 'Form definition is invalid.', errors);
  return definition;
}
