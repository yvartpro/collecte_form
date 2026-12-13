import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDefinition, validateAnswers, validateDefinition } from '../src/services/formDefinitionService.js';
import { evaluateCondition, evaluateVisibility } from '../../shared/formConditions.js';

const baseDefinition = () => ({
  title: 'Household survey',
  sections: [{ id: 'section-1', title: 'Main', fields: [
    { id: 'f-association', key: 'association', code: 'B19', label: 'Member of an association?', type: 'radio', required: true, options: [{ label: 'Yes', value: '1' }, { label: 'No', value: '2' }] },
    { id: 'f-age', key: 'age', code: 'A4', label: 'Age', type: 'number', validation: { min: 18, max: 100 } },
    { id: 'f-shock', key: 'shock_type', code: 'D5', label: 'Shock type', type: 'select', options: [{ label: 'Drought', value: 'drought' }, { label: 'Other', value: 'other' }] },
    { id: 'f-followup', key: 'association_name', code: 'B20', label: 'Association name', type: 'text', required: true,
      visibleWhen: { logic: 'or', conditions: [
        { logic: 'and', conditions: [
          { fieldKey: 'association', operator: 'equals', value: '1' },
          { fieldKey: 'age', operator: 'greaterThanOrEqual', value: 18 },
        ] },
        { fieldKey: 'shock_type', operator: 'equals', value: 'other' },
      ] } },
  ] }],
});

test('normalizes old form versions while preserving stable ids and codes', () => {
  const normalized = normalizeDefinition({ title: 'Legacy', sections: [{ title: 'One', fields: [{ key: 'yes', label: 'Answer', type: 'radio', options: ['Yes', 'No'] }] }] });
  const field = normalized.sections[0].fields[0];
  assert.ok(normalized.sections[0].id);
  assert.ok(field.id);
  assert.equal(field.key, 'yes');
  assert.equal(field.code, null);
  assert.deepEqual(field.options.map((option) => option.value), ['Yes', 'No']);
  assert.deepEqual(validateDefinition(normalized), []);
});

test('validates nested AND/OR logic and typed operators', () => {
  assert.deepEqual(validateDefinition(baseDefinition()), []);
  const rule = baseDefinition().sections[0].fields[3].visibleWhen;
  assert.equal(evaluateCondition(rule, { association: '1', age: 18 }), true);
  assert.equal(evaluateCondition(rule, { association: '2', age: 40, shock_type: 'other' }), true);
  assert.equal(evaluateCondition(rule, { association: '2', age: 40, shock_type: 'drought' }), false);
});

test('rejects duplicate keys, missing choices, invalid references and cycles', () => {
  const definition = baseDefinition();
  const fields = definition.sections[0].fields;
  fields[1].key = 'association';
  fields[2].options = [];
  fields[2].requiredWhen = { logic: 'and', conditions: [{ fieldKey: 'missing', operator: 'equals', value: 'x' }] };
  fields[0].visibleWhen = { logic: 'and', conditions: [{ fieldKey: 'association_name', operator: 'equals', value: 'x' }] };
  fields[3].visibleWhen = { logic: 'and', conditions: [{ fieldKey: 'association', operator: 'equals', value: '1' }] };
  const errors = validateDefinition(definition);
  assert.ok(errors.some((error) => error.includes('duplicates another answer key')));
  assert.ok(errors.some((error) => error.includes('requires at least one option')));
  assert.ok(errors.some((error) => error.includes('unknown field')));
  assert.ok(errors.some((error) => error.includes('cycles')));
});

test('excludes hidden answers and does not require hidden follow-ups', () => {
  const definition = baseDefinition();
  const result = validateAnswers(definition, { association: '2', age: 22, shock_type: 'drought', association_name: 'stale hidden value' });
  assert.deepEqual(result.errors, []);
  assert.equal(Object.hasOwn(result.answers, 'association_name'), false);
  assert.equal(result.answers.association, '2');
});

test('requires a visible conditional question and enforces numeric bounds', () => {
  const definition = baseDefinition();
  let result = validateAnswers(definition, { association: '1', age: 25, shock_type: 'drought' });
  assert.ok(result.errors.some((error) => error.includes('B20: Association name is required')));
  result = validateAnswers(definition, { association: '1', age: 17, shock_type: 'drought', association_name: 'Cooperative' });
  assert.ok(result.errors.some((error) => error.includes('at least 18')));
  result = validateAnswers(definition, { association: '1', age: 25, shock_type: 'drought', association_name: 'Cooperative' });
  assert.deepEqual(result.errors, []);
});

test('supports an Other option and requires its specification', () => {
  const definition = baseDefinition();
  const field = definition.sections[0].fields[2];
  field.allowOther = true;
  assert.deepEqual(validateDefinition(definition), []);
  let result = validateAnswers(definition, { association: '2', shock_type: '__other__' });
  assert.ok(result.errors.some((error) => error.includes('please specify')));
  result = validateAnswers(definition, { association: '2', shock_type: '__other__', shock_type__other: 'Landslide' });
  assert.deepEqual(result.errors, []);
  assert.equal(result.answers.shock_type__other, 'Landslide');
});

test('hidden source answers cannot reveal downstream questions', () => {
  const fields = [
    { key: 'gate', type: 'radio', options: [{ value: 'yes' }, { value: 'no' }] },
    { key: 'private_source', type: 'text', visibleWhen: { logic: 'and', conditions: [{ fieldKey: 'gate', operator: 'equals', value: 'yes' }] } },
    { key: 'downstream', type: 'text', visibleWhen: { logic: 'and', conditions: [{ fieldKey: 'private_source', operator: 'equals', value: 'secret' }] } },
  ];
  const visibility = evaluateVisibility(fields, { gate: 'no', private_source: 'secret' });
  assert.equal(visibility.get('private_source'), false);
  assert.equal(visibility.get('downstream'), false);
});

test('validates defaults, date formats, and incompatible validation bounds', () => {
  const definition = baseDefinition();
  const fields = definition.sections[0].fields;
  fields[1].default = 12.5;
  fields[2].type = 'date';
  fields[2].default = '2026-02-30';
  fields[2].validation = { min: 1 };
  const errors = validateDefinition(definition);
  assert.ok(errors.some((error) => error.includes('default must be an integer')));
  assert.ok(errors.some((error) => error.includes('default must be a valid date')));
  assert.ok(errors.some((error) => error.includes('min/max require a numeric field')));
});

test('rejects invalid submitted choice values and strips undeclared keys', () => {
  const result = validateAnswers(baseDefinition(), {
    association: 'unexpected',
    age: 24,
    shock_type: 'unknown',
    unrelated: 'not part of this version',
  });
  assert.ok(result.errors.some((error) => error.includes('contains an invalid option')));
  assert.equal(Object.hasOwn(result.answers, 'unrelated'), false);
});
