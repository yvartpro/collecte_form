export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function setApp(html) {
  const el = document.getElementById('app');
  if (el) el.innerHTML = html;
}

export function pageTitle(title, subtitle = '') {
  return `
    <div class="mb-6">
      <p class="text-sm font-semibold uppercase tracking-wide text-brand-600">Giraso · Collect</p>
      <h1 class="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">${esc(title)}</h1>
      ${subtitle ? `<p class="mt-2 text-slate-600">${esc(subtitle)}</p>` : ''}
    </div>
  `;
}

export function loading(message = 'Loading...') {
  return `<div class="card p-6 text-slate-600">${esc(message)}</div>`;
}

export function setPending(button, pending, label = 'Saving...') {
  if (!button) return;
  if (pending) {
    button.dataset.idleLabel = button.textContent.trim();
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.innerHTML = `<span class="spinner" aria-hidden="true"></span>${esc(label)}`;
  } else {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.textContent = button.dataset.idleLabel || 'Submit';
  }
}

export function errorBox(message) {
  return `<div class="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">${esc(message)}</div>`;
}

export function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString();
}

export function badge(text, tone = 'slate') {
  const tones = {
    slate: 'bg-slate-100 text-slate-700',
    green: 'bg-emerald-100 text-emerald-700',
    amber: 'bg-amber-100 text-amber-700',
    blue: 'bg-blue-100 text-blue-700',
    red: 'bg-red-100 text-red-700',
  };
  return `<span class="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone] || tones.slate}">${esc(text)}</span>`;
}
