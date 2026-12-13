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
  const visibility = evaluateVisibility(fields, answers);
  const visibleAnswers = Object.fromEntries(fields.filter((field) => visibility.get(field.key) && Object.hasOwn(answers, field.key)).map((field) => [field.key, answers[field.key]]));
  for (const field of fields) {
    const visible = visibility.get(field.key) ?? true;
    if (!visible) continue;
    const value = answers[field.key];
    const required = field.requiredWhen ? evaluateCondition(field.requiredWhen, visibleAnswers) : !!field.required;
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

export function revealInvalidQuestion(definition, answers, errors, root) {
  const fields = fieldsOf(definition);
  const visibility = evaluateVisibility(fields, answers);
  const visibleAnswers = Object.fromEntries(fields.filter((field) => visibility.get(field.key) && Object.hasOwn(answers, field.key)).map((field) => [field.key, answers[field.key]]));
  const field = fields.find((candidate) => errors.some((message) =>
    (candidate.code && message.startsWith(`${candidate.code}:`)) ||
    (candidate.label && message.includes(candidate.label)) ||
    message.includes(candidate.key)));
  if (!field || !visibility.get(field.key)) return;
  const wrapper = root.querySelector(`[data-question="${CSS.escape(field.key)}"]`);
  const section = wrapper?.closest('[data-form-section]');
  const sectionDetail = wrapper?.querySelector('[data-question-collapse]');
  if (!wrapper || !section || !sectionDetail) return;
  root._currentSectionIndex = Number(section.dataset.sectionIndex) || 0;
  root.querySelectorAll('[data-form-section][open]').forEach((node) => { node.open = false; });
  section.open = true;
  section.querySelectorAll('[data-question-collapse][open]').forEach((node) => { node.open = false; });
  sectionDetail.open = true;
  root.querySelectorAll('[data-form-section]').forEach((node) => {
    const label = node.querySelector('[data-collapse-label]');
    if (label) label.textContent = node.open ? 'Collapse section' : 'Open section';
  });
  section.querySelectorAll('[data-question-collapse]').forEach((node) => {
    const label = node.querySelector('[data-collapse-label]');
    if (label) label.textContent = node.open ? 'Collapse' : 'Open';
  });
  root._refreshQuestionnaire?.();
  requestAnimationFrame(() => {
    wrapper.scrollIntoView({ behavior: 'smooth', block: 'center' });
    wrapper.querySelector('[data-key]')?.focus({ preventScroll: true });
  });
}

function answerSummary(field, value, otherValue) {
  if (isEmpty(value)) return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  const choiceOptions = (field.options || []).map((option) => typeof option === 'string' ? { label: option, value: option } : option);
  const labelFor = (choice) => String(choice) === '__other__' ? 'Other, specify' : choiceOptions.find((option) => String(option.value) === String(choice))?.label ?? String(choice);
  const values = Array.isArray(value) ? value.map(labelFor) : ['select', 'radio', 'checkbox'].includes(field.type) ? [labelFor(value)] : [String(value)];
  const summary = values.join(', ');
  return values.includes('Other, specify') && String(otherValue || '').trim() ? `${summary}: ${String(otherValue).trim()}` : summary;
}

export function bindQuestionnaire(root, definition, options = {}) {
  root._questionnaireDefinition = definition;
  root._onQuestionnaireChange = options.onChange || root._onQuestionnaireChange || null;
  root._currentSectionIndex = Math.max(0, Math.min(Number(options.sectionIndex) || 0, Math.max(0, (definition.sections || []).length - 1)));
  const notifyChange = () => root._onQuestionnaireChange?.(collectAnswers(root._questionnaireDefinition, root), root._currentSectionIndex);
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
      const section = wrapper.closest('[data-form-section]');
      const question = wrapper.querySelector('[data-question-collapse]');
      const inputsAreOpen = Boolean(section?.open && !section.hidden && question?.open);
      wrapper.querySelectorAll(`[data-key="${CSS.escape(field.key)}"]`).forEach((input) => {
        input.required = required && inputsAreOpen && field.type !== 'checkbox' && (field.type !== 'radio' || input === wrapper.querySelector(`[data-key="${CSS.escape(field.key)}"]`));
      });
      wrapper.querySelector('[data-required-mark]')?.classList.toggle('hidden', !required);
      const answer = rawAnswers[field.key];
      const answerPreview = wrapper.querySelector('[data-answer-summary]');
      if (answerPreview) {
        answerPreview.textContent = answerSummary(field, answer, rawAnswers[`${field.key}__other`]);
        answerPreview.hidden = !visible || isEmpty(answer);
      }
      const otherInput = wrapper.querySelector(`[data-other-input="${CSS.escape(field.key)}"]`);
      if (otherInput) {
        const selected = field.type === 'checkbox'
          ? [...wrapper.querySelectorAll(`[data-key="${CSS.escape(field.key)}"]`)].some((input) => input.checked && input.value === '__other__')
          : [...wrapper.querySelectorAll(`[data-key="${CSS.escape(field.key)}"]`)].some((input) => input.checked && input.value === '__other__') || wrapper.querySelector('select')?.value === '__other__';
        otherInput.classList.toggle('hidden', !visible || !selected);
        otherInput.required = visible && inputsAreOpen && selected;
      }
    }
    const sectionNodes = [...root.querySelectorAll('[data-form-section]')];
    sectionNodes.forEach((section, index) => { section.hidden = index !== root._currentSectionIndex; });
    const navigation = root.querySelector('[data-section-navigation]');
    if (navigation) {
      navigation.querySelector('[data-section-count]').textContent = `Section ${root._currentSectionIndex + 1} of ${sectionNodes.length}`;
      navigation.querySelector('[data-section-nav="previous"]').disabled = root._currentSectionIndex === 0;
      navigation.querySelector('[data-section-nav="next"]').hidden = root._currentSectionIndex >= sectionNodes.length - 1;
    }
    for (const section of sectionNodes) {
      const sectionFields = activeDefinition.sections.find((item) => item.id === section.dataset.section)?.fields || [];
      const answeredCount = sectionFields.filter((field) => visibility.get(field.key) && !isEmpty(rawAnswers[field.key])).length;
      const progress = section.querySelector('[data-section-progress]');
      if (progress) progress.textContent = `${sectionFields.length} ${sectionFields.length === 1 ? 'question' : 'questions'} · ${answeredCount} answered`;
    }
  };
  if (root.dataset.questionnaireBound !== 'true') {
    root.dataset.questionnaireBound = 'true';
    root._refreshQuestionnaire = () => refresh();
    root.addEventListener('input', () => { root._refreshQuestionnaire?.(); notifyChange(); });
    root.addEventListener('change', () => { root._refreshQuestionnaire?.(); notifyChange(); });
    root.addEventListener('toggle', (event) => {
      const details = event.target;
      if (details.matches('[data-form-section]')) {
        const label = details.querySelector('[data-collapse-label]');
        if (label) label.textContent = details.open ? 'Collapse section' : 'Open section';
      }
      if (details.matches('[data-question-collapse]')) {
        const label = details.querySelector('[data-collapse-label]');
        if (label) label.textContent = details.open ? 'Collapse' : 'Open';
      }
      if (details.matches('[data-form-section]') && details.open) {
        root.querySelectorAll('[data-form-section][open]').forEach((other) => { if (other !== details) other.open = false; });
      }
      if (details.matches('[data-question-collapse]') && details.open) {
        details.closest('[data-form-section]')?.querySelectorAll('[data-question-collapse][open]').forEach((other) => { if (other !== details) other.open = false; });
      }
      root._refreshQuestionnaire?.();
      notifyChange();
    }, true);
    root.addEventListener('click', (event) => {
      const navButton = event.target.closest('[data-section-nav]');
      if (navButton) {
        event.preventDefault();
        const lastIndex = Math.max(0, root._questionnaireDefinition.sections.length - 1);
        root._currentSectionIndex = navButton.dataset.sectionNav === 'next'
          ? Math.min(root._currentSectionIndex + 1, lastIndex)
          : Math.max(root._currentSectionIndex - 1, 0);
        root.querySelectorAll('[data-form-section]').forEach((section, index) => {
          section.open = index === root._currentSectionIndex;
          const label = section.querySelector('[data-collapse-label]');
          if (label) label.textContent = section.open ? 'Collapse section' : 'Open section';
        });
        root._refreshQuestionnaire?.();
        notifyChange();
        root.querySelector('[data-form-section]:not([hidden])')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      const summary = event.target.closest('[data-question-collapse] > summary, [data-form-section] > summary');
      if (!summary) return;
      root._refreshQuestionnaire?.();
    });
    root._resetQuestionnaire = () => {
      root._currentSectionIndex = 0;
      root.querySelectorAll('[data-form-section]').forEach((section, index) => { section.open = index === 0; });
      root.querySelectorAll('[data-question-collapse]').forEach((question) => { question.open = false; });
      root._refreshQuestionnaire?.();
    };
    root._restoreQuestionnaire = (answers = {}, sectionIndex = 0) => {
      for (const field of fieldsOf(root._questionnaireDefinition)) {
        const nodes = [...root.querySelectorAll(`[data-key="${CSS.escape(field.key)}"]`)];
        const value = answers[field.key];
        for (const node of nodes) {
          if (node.type === 'checkbox') node.checked = Array.isArray(value) && value.map(String).includes(node.value);
          else if (node.type === 'radio') node.checked = value !== undefined && String(value) === node.value;
          else if (node.tagName === 'SELECT') node.value = value == null ? '' : String(value);
          else node.value = value == null ? '' : String(value);
        }
        const otherInput = root.querySelector(`[data-other-input="${CSS.escape(field.key)}"]`);
        if (otherInput) otherInput.value = answers[`${field.key}__other`] || '';
      }
      root._currentSectionIndex = Math.max(0, Math.min(Number(sectionIndex) || 0, Math.max(0, root._questionnaireDefinition.sections.length - 1)));
      root.querySelectorAll('[data-form-section]').forEach((section, index) => { section.open = index === root._currentSectionIndex; });
      root._refreshQuestionnaire?.();
    };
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
  return `<div class="form-questionnaire space-y-3">${sections.map((section, sectionIndex) => `
    <details class="rounded-lg border border-slate-200 bg-white" data-form-section data-section="${esc(section.id || sectionIndex)}" data-section-index="${sectionIndex}" ${sectionIndex === 0 ? 'open' : ''} ${sectionIndex ? 'hidden' : ''}>
      <summary class="cursor-pointer list-none px-4 py-3 flex items-center justify-between gap-3"><span class="min-w-0"><span class="block font-medium text-slate-900">${esc(section.title || `Section ${sectionIndex + 1}`)}</span>${section.description ? `<span class="block mt-1 text-sm text-slate-500">${esc(section.description)}</span>` : ''}</span><span class="shrink-0 text-right"><span data-section-progress class="block text-sm text-slate-500">${(section.fields || []).length} ${(section.fields || []).length === 1 ? 'question' : 'questions'} · 0 answered</span><span data-collapse-label class="text-sm text-brand-700">${sectionIndex === 0 ? 'Collapse section' : 'Open section'}</span></span></summary>
      <div class="border-t border-slate-100 p-3 sm:p-4"><div class="space-y-3">${(section.fields || []).map((field) => renderField(field)).join('')}</div></div>
    </details>`).join('')}
    ${sections.length > 1 ? `<div class="flex items-center justify-between gap-3 border-t border-slate-200 pt-4" data-section-navigation><button class="btn-secondary" type="button" data-section-nav="previous" disabled>Previous</button><span class="text-sm text-slate-600" data-section-count>Section 1 of ${sections.length}</span><button class="btn-primary" type="button" data-section-nav="next">Next</button></div>` : ''}
  </div>`;
}

function renderField(field) {
  const key = esc(field.key || field.id);
  const type = ({ short_text: 'text', long_text: 'textarea', integer: 'number', yes_no: 'boolean' })[field.type] || field.type || 'text';
  const label = esc(field.label || field.key);
  const value = getDefault(field);
  const required = false;
  const mark = `<span data-required-mark class="hidden text-red-500">*</span>`;
  const help = field.helpText || field.help_text || field.description ? `<p class="mt-1 text-xs text-slate-500">${esc(field.helpText || field.help_text || field.description)}</p>` : '';
  const attrs = `data-key="${key}" id="field_${key}"`;
  const wrapper = (content) => `<div data-question="${key}" data-visible="true"><details class="rounded-md border border-slate-200 bg-white" data-question-collapse><summary class="cursor-pointer list-none px-3 py-3 flex items-center justify-between gap-3"><span class="min-w-0"><span class="block text-base font-medium text-slate-800">${field.code ? `<span class="text-sm text-brand-700">${esc(field.code)} · </span>` : ''}${label} <span data-required-mark class="hidden text-red-500">*</span></span><span class="mt-1 block text-sm text-slate-500" data-answer-summary hidden></span><span class="mt-1 block text-sm text-slate-500">${esc(({ short_text: 'Short text', long_text: 'Long text', integer: 'Number', yes_no: 'Yes / No' })[field.type] || field.type || 'Text')}</span></span><span class="shrink-0 text-sm text-brand-700"><span data-collapse-label>Open</span> <span data-collapse-arrow aria-hidden="true">⌄</span></span></summary><div class="border-t border-slate-100 p-3 sm:p-4">${content}${help}</div></details></div>`;
  const opts = (field.options || []).map((option) => typeof option === 'string' ? { label: option, value: option } : option);
  if (type === 'textarea') return wrapper(`<label class="label" for="field_${key}">${label} ${mark}</label><textarea class="input" rows="3" ${attrs} ${required ? 'required' : ''} placeholder="${esc(field.placeholder || '')}">${esc(value)}</textarea>`);
  if (type === 'checkbox') {
    const choices = field.allowOther ? [...opts, { label: 'Other, specify', value: '__other__' }] : opts;
    return wrapper(`<fieldset><legend class="label">${label} ${mark}</legend><div class="space-y-2 mt-1">${choices.map((option) => `<label class="flex items-center gap-2 text-base text-slate-700"><input type="checkbox" class="h-4 w-4 rounded border-slate-300 text-brand-600" ${attrs} value="${esc(option.value)}" ${Array.isArray(value) && value.includes(option.value) ? 'checked' : ''}/> ${esc(option.label ?? option.value)}</label>`).join('')}</div>${field.allowOther ? `<input class="input mt-2 hidden" data-other-input="${key}" data-other-key="${key}__other" type="text" placeholder="Please specify" />` : ''}</fieldset>`);
  }
  if (type === 'radio' || type === 'boolean') {
    const choices = type === 'boolean' ? [{ value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }] : field.allowOther ? [...opts, { label: 'Other, specify', value: '__other__' }] : opts;
    return wrapper(`<fieldset><legend class="label">${label} ${mark}</legend><div class="space-y-2 mt-1">${choices.map((option) => `<label class="flex items-center gap-2 text-base text-slate-700"><input type="radio" name="field_${key}" ${attrs} value="${esc(option.value)}" ${String(value) === String(option.value) ? 'checked' : ''}/> ${esc(option.label ?? option.value)}</label>`).join('')}</div>${field.allowOther && type !== 'boolean' ? `<input class="input mt-2 hidden" data-other-input="${key}" data-other-key="${key}__other" type="text" placeholder="Please specify" />` : ''}</fieldset>`);
  }
  if (type === 'select') return wrapper(`<label class="label" for="field_${key}">${label} ${mark}</label><select class="input" ${attrs} ${required ? 'required' : ''}><option value="">Select...</option>${[...opts, ...(field.allowOther ? [{ label: 'Other, specify', value: '__other__' }] : [])].map((option) => `<option value="${esc(option.value)}" ${String(value) === String(option.value) ? 'selected' : ''}>${esc(option.label ?? option.value)}</option>`).join('')}</select>${field.allowOther ? `<input class="input mt-2 hidden" data-other-input="${key}" data-other-key="${key}__other" type="text" placeholder="Please specify" />` : ''}`);
  const inputType = type === 'date' ? 'date' : type === 'datetime' ? 'datetime-local' : type === 'number' || type === 'decimal' ? 'number' : type === 'email' ? 'email' : type === 'phone' ? 'tel' : 'text';
  const step = type === 'decimal' ? 'any' : type === 'number' ? '1' : undefined;
  const validation = field.validation || {};
  return wrapper(`<label class="label" for="field_${key}">${label} ${mark}</label><input class="input" type="${inputType}" ${step ? `step="${step}"` : ''} ${validation.min != null ? `min="${esc(validation.min)}"` : ''} ${validation.max != null ? `max="${esc(validation.max)}"` : ''} ${validation.minLength != null ? `minlength="${esc(validation.minLength)}"` : ''} ${validation.maxLength != null ? `maxlength="${esc(validation.maxLength)}"` : ''} value="${esc(value)}" ${attrs} ${required ? 'required' : ''} placeholder="${esc(field.placeholder || '')}" />`);
}
