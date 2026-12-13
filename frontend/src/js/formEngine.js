import { esc } from './ui.js';
import { evaluateCondition, evaluateVisibility } from '/shared/formConditions.js';

const NUMERIC = new Set(['number', 'integer', 'decimal']);
const CHOICE = new Set(['select', 'radio', 'checkbox']);
const isEmpty = (value) => value == null || value === '' || (Array.isArray(value) && !value.length);


function fieldsOf(definition) {
  return (definition?.sections || []).flatMap((section) => section.fields || []);
}


function fieldValue(root, field) {
  const nodes = [...root.querySelectorAll(`[data-key="${CSS.escape(field.key)}"]`)];
  if (field.type === 'checkbox') return nodes.filter((node) => node.checked).map((node) => node.value);
  if (field.type === 'boolean' || field.type === 'radio') {
    const checked = nodes.find((node) => node.checked);
    return checked ? (field.type === 'boolean' ? checked.value === 'true' : checked.value) : undefined;
  }
  const node = nodes[0];
  if (!node) return undefined;
  if (field.type === 'number' || field.type === 'integer') return node.value === '' ? undefined : Number(node.value);
  if (field.type === 'decimal') return node.value === '' ? undefined : Number(node.value);
  return node.value;
}

export function collectAnswers(definition, root) {
  const answers = {};
  for (const field of fieldsOf(definition)) {
    const wrapper = root.querySelector(`[data-question="${CSS.escape(field.key)}"]`);
    if (!wrapper || wrapper.hidden) continue;
    const value = fieldValue(root, field);
    if (value !== undefined) answers[field.key] = value;
    const otherInput = root.querySelector(`[data-other-input="${CSS.escape(field.key)}"]`);
    const otherSelected = field.type === 'checkbox' ? Array.isArray(value) && value.includes('__other__') : value === '__other__';
    if (otherInput && otherSelected && !otherInput.closest('[data-question]')?.hidden) answers[`${field.key}__other`] = otherInput.value;
  }
  return answers;
}

export function validateAnswers(definition, answers) {
  const errors = [];
  const fields = fieldsOf(definition);
  for (const field of fields) {
    const visible = !field.visibleWhen || evaluateCondition(field.visibleWhen, answers);
    if (!visible) continue;
    const value = answers[field.key];
    const required = field.requiredWhen ? evaluateCondition(field.requiredWhen, answers) : !!field.required;
    if (required && isEmpty(value)) {
      errors.push(`${field.code ? `${field.code}: ` : ''}${field.label || field.key} is required.`);
      continue;
    }
    if (isEmpty(value)) continue;
    if ((field.type === 'number' || field.type === 'integer') && !Number.isInteger(value)) errors.push(`${field.label} must be a whole number.`);
    if (field.type === 'decimal' && (typeof value !== 'number' || !Number.isFinite(value))) errors.push(`${field.label} must be a valid number.`);
    if (field.type === 'boolean' && typeof value !== 'boolean') errors.push(`${field.label} must be answered.`);
    if (CHOICE.has(field.type)) {
      const values = field.type === 'checkbox' ? value : [value];
      const allowed = new Set((field.options || []).map((option) => String(typeof option === 'string' ? option : option.value)));
      if (!Array.isArray(values) || values.some((item) => !allowed.has(String(item)) && !(field.allowOther && String(item) === '__other__'))) errors.push(`${field.label} has an invalid choice.`);
      const otherSelected = Array.isArray(values) && values.includes('__other__');
      if (field.allowOther && otherSelected && !String(answers[`${field.key}__other`] || '').trim()) errors.push(`${field.label}: please specify the other answer.`);
    }
    const validation = field.validation || {};
    if (NUMERIC.has(field.type) && Number.isFinite(Number(value))) {
      if (validation.min != null && Number(value) < Number(validation.min)) errors.push(`${field.label} must be at least ${validation.min}.`);
      if (validation.max != null && Number(value) > Number(validation.max)) errors.push(`${field.label} must be at most ${validation.max}.`);
    }
    if (typeof value === 'string') {
      if (validation.minLength != null && value.length < Number(validation.minLength)) errors.push(`${field.label} is too short.`);
      if (validation.maxLength != null && value.length > Number(validation.maxLength)) errors.push(`${field.label} is too long.`);
      if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) errors.push(`${field.label} must be a valid email.`);
      if (field.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) errors.push(`${field.label} must be a valid date.`);
    }
  }
  return errors;
}

export function bindQuestionnaire(root, definition) {
  root._questionnaireDefinition = definition;
  const refresh = () => {
    const activeDefinition = root._questionnaireDefinition;
    const fields = fieldsOf(activeDefinition);
    const rawAnswers = Object.fromEntries(fields.map((field) => [field.key, fieldValue(root, field)]).filter(([, value]) => value !== undefined));
    const visibility = evaluateVisibility(fields, rawAnswers);
    const answers = Object.fromEntries(fields.filter((field) => visibility.get(field.key) && Object.hasOwn(rawAnswers, field.key)).map((field) => [field.key, rawAnswers[field.key]]));
    const sectionIndexByKey = new Map();
    activeDefinition.sections.forEach((section, sectionIndex) => (section.fields || []).forEach((field) => sectionIndexByKey.set(field.key, sectionIndex)));
    for (const field of fields) {
      const wrapper = root.querySelector(`[data-question="${CSS.escape(field.key)}"]`);
      if (!wrapper) continue;
      const visible = visibility.get(field.key) ?? true;
      wrapper.hidden = !visible;
      wrapper.dataset.visible = String(visible);
      const required = visible && (field.requiredWhen ? evaluateCondition(field.requiredWhen, answers) : !!field.required);
      wrapper.querySelectorAll(`[data-key="${CSS.escape(field.key)}"]`).forEach((input) => {
        input.required = required && sectionIndexByKey.get(field.key) === (root._currentSectionIndex || 0) && field.type !== 'checkbox' && (field.type !== 'radio' || input === wrapper.querySelector(`[data-key="${CSS.escape(field.key)}"]`));
      });
      wrapper.querySelector('[data-required-mark]')?.classList.toggle('hidden', !required);
      const otherInput = wrapper.querySelector(`[data-other-input="${CSS.escape(field.key)}"]`);
      if (otherInput) {
        const selected = field.type === 'checkbox'
          ? [...wrapper.querySelectorAll(`[data-key="${CSS.escape(field.key)}"]`)].some((input) => input.checked && input.value === '__other__')
          : [...wrapper.querySelectorAll(`[data-key="${CSS.escape(field.key)}"]`)].some((input) => input.checked && input.value === '__other__') || wrapper.querySelector('select')?.value === '__other__';
        otherInput.classList.toggle('hidden', !visible || !selected);
        otherInput.required = visible && selected;
      }
    }
    const sectionNodes = [...root.querySelectorAll('[data-form-section]')];
    root._currentSectionIndex = Math.min(root._currentSectionIndex || 0, Math.max(0, sectionNodes.length - 1));
    sectionNodes.forEach((section, index) => { section.hidden = index !== root._currentSectionIndex; });
    const nav = root.querySelector('[data-section-navigation]');
    if (nav) {
      nav.querySelector('[data-section-count]').textContent = `Section ${root._currentSectionIndex + 1} of ${sectionNodes.length}`;
      nav.querySelector('[data-section-nav="previous"]').hidden = root._currentSectionIndex === 0;
      nav.querySelector('[data-section-nav="next"]').hidden = root._currentSectionIndex >= sectionNodes.length - 1;
    }
    const submitIsAvailable = root._currentSectionIndex >= sectionNodes.length - 1;
    root.closest('form')?.querySelectorAll('button[type="submit"]').forEach((button) => { button.hidden = !submitIsAvailable; });
  };
  if (root.dataset.questionnaireBound !== 'true') {
    root.dataset.questionnaireBound = 'true';
    root._refreshQuestionnaire = () => refresh();
    root.addEventListener('input', () => root._refreshQuestionnaire?.());
    root.addEventListener('change', () => root._refreshQuestionnaire?.());
    root.addEventListener('click', (event) => {
      const button = event.target.closest('[data-section-nav]');
      if (!button) return;
      const sections = [...root.querySelectorAll('[data-form-section]')];
      const current = root._currentSectionIndex || 0;
      const section = sections[current];
      const errorNode = section?.querySelector('[data-section-error]');
      if (button.dataset.sectionNav === 'next') {
        const answers = collectAnswers(root._questionnaireDefinition, root);
        const errors = validateAnswers({ sections: [root._questionnaireDefinition.sections[current]] }, answers);
        if (errors.length) {
          errorNode.classList.remove('hidden');
          errorNode.innerHTML = `<ul class="list-disc pl-5">${errors.map((message) => `<li>${esc(message)}</li>`).join('')}</ul>`;
          return;
        }
        if (errorNode) { errorNode.classList.add('hidden'); errorNode.textContent = ''; }
        root._currentSectionIndex = Math.min(current + 1, sections.length - 1);
      } else {
        root._currentSectionIndex = Math.max(0, current - 1);
      }
      root._refreshQuestionnaire?.();
    });
    root._resetQuestionnaire = () => { root._currentSectionIndex = 0; root._refreshQuestionnaire?.(); };
  }
  refresh();
  return refresh;
}

function getDefault(field) {
  if (field.default !== undefined) return field.default;
  if (field.type === 'checkbox') return [];
  if (field.type === 'boolean') return undefined;
  return '';
}

export function renderQuestionnaire(definition) {
  const sections = definition?.sections || [];
  if (!sections.length) return '<p class="text-sm text-slate-500">No sections/fields defined.</p>';
  return `${sections.map((section, sectionIndex) => `
    <section class="mb-6" data-form-section data-section="${esc(section.id || sectionIndex)}" data-section-index="${sectionIndex}" ${sectionIndex ? 'hidden' : ''}>
      <h3 class="text-base font-semibold text-slate-900 mb-1">${esc(section.title || `Section ${sectionIndex + 1}`)}</h3>
      ${section.description ? `<p class="mb-3 text-sm text-slate-600">${esc(section.description)}</p>` : ''}
      <div data-section-error class="hidden mb-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"></div>
      <div class="space-y-4">${(section.fields || []).map((field) => renderField(field)).join('')}</div>
    </section>`).join('')}
    ${sections.length > 1 ? `<div data-section-navigation class="mb-4 flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
      <button type="button" class="btn-secondary" data-section-nav="previous" hidden>Previous</button>
      <span data-section-count class="text-sm text-slate-500">Section 1 of ${sections.length}</span>
      <button type="button" class="btn-primary" data-section-nav="next">Continue</button>
    </div>` : ''}`;
}

function renderField(field) {
  const key = esc(field.key || field.id);
  const type = ({ short_text: 'text', long_text: 'textarea', integer: 'number', yes_no: 'boolean' })[field.type] || field.type || 'text';
  const label = esc(field.label || field.key);
  const value = getDefault(field);
  const required = field.required && !field.requiredWhen && !field.visibleWhen;
  const mark = `<span data-required-mark class="${required ? '' : 'hidden'} text-red-500">*</span>`;
  const help = field.helpText || field.help_text || field.description ? `<p class="mt-1 text-xs text-slate-500">${esc(field.helpText || field.help_text || field.description)}</p>` : '';
  const attrs = `data-key="${key}" id="field_${key}"`;
  const wrapper = (content) => `<div data-question="${key}" data-visible="true">${content}${help}</div>`;
  const opts = (field.options || []).map((option) => typeof option === 'string' ? { label: option, value: option } : option);
  if (type === 'textarea') return wrapper(`<label class="label" for="field_${key}">${label} ${mark}</label><textarea class="input" rows="3" ${attrs} ${required ? 'required' : ''} placeholder="${esc(field.placeholder || '')}">${esc(value)}</textarea>`);
  if (type === 'checkbox') {
    const choices = field.allowOther ? [...opts, { label: 'Other, specify', value: '__other__' }] : opts;
    return wrapper(`<fieldset><legend class="label">${label} ${mark}</legend><div class="space-y-2 mt-1">${choices.map((option) => `<label class="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" class="h-4 w-4 rounded border-slate-300 text-brand-600" ${attrs} value="${esc(option.value)}" ${Array.isArray(value) && value.includes(option.value) ? 'checked' : ''}/> ${esc(option.label ?? option.value)}</label>`).join('')}</div>${field.allowOther ? `<input class="input mt-2 hidden" data-other-input="${key}" data-other-key="${key}__other" type="text" placeholder="Please specify" />` : ''}</fieldset>`);
  }
  if (type === 'radio' || type === 'boolean') {
    const choices = type === 'boolean' ? [{ value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }] : field.allowOther ? [...opts, { label: 'Other, specify', value: '__other__' }] : opts;
    return wrapper(`<fieldset><legend class="label">${label} ${mark}</legend><div class="space-y-2 mt-1">${choices.map((option) => `<label class="flex items-center gap-2 text-sm text-slate-700"><input type="radio" name="field_${key}" ${attrs} value="${esc(option.value)}" ${String(value) === String(option.value) ? 'checked' : ''}/> ${esc(option.label ?? option.value)}</label>`).join('')}</div>${field.allowOther && type !== 'boolean' ? `<input class="input mt-2 hidden" data-other-input="${key}" data-other-key="${key}__other" type="text" placeholder="Please specify" />` : ''}</fieldset>`);
  }
  if (type === 'select') return wrapper(`<label class="label" for="field_${key}">${label} ${mark}</label><select class="input" ${attrs} ${required ? 'required' : ''}><option value="">Select...</option>${[...opts, ...(field.allowOther ? [{ label: 'Other, specify', value: '__other__' }] : [])].map((option) => `<option value="${esc(option.value)}" ${String(value) === String(option.value) ? 'selected' : ''}>${esc(option.label ?? option.value)}</option>`).join('')}</select>${field.allowOther ? `<input class="input mt-2 hidden" data-other-input="${key}" data-other-key="${key}__other" type="text" placeholder="Please specify" />` : ''}`);
  const inputType = type === 'date' ? 'date' : type === 'datetime' ? 'datetime-local' : type === 'number' || type === 'decimal' ? 'number' : type === 'email' ? 'email' : type === 'phone' ? 'tel' : 'text';
  const step = type === 'decimal' ? 'any' : type === 'number' ? '1' : undefined;
  const validation = field.validation || {};
  return wrapper(`<label class="label" for="field_${key}">${label} ${mark}</label><input class="input" type="${inputType}" ${step ? `step="${step}"` : ''} ${validation.min != null ? `min="${esc(validation.min)}"` : ''} ${validation.max != null ? `max="${esc(validation.max)}"` : ''} ${validation.minLength != null ? `minlength="${esc(validation.minLength)}"` : ''} ${validation.maxLength != null ? `maxlength="${esc(validation.maxLength)}"` : ''} value="${esc(value)}" ${attrs} ${required ? 'required' : ''} placeholder="${esc(field.placeholder || '')}" />`);
}
