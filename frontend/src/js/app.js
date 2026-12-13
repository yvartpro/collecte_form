import { api } from './api.js';
import { store } from './store.js';
import { addRoute, setNotFound, startRouter, navigate } from './router.js';
import { esc, setApp, pageTitle, loading, errorBox, fmtDate, badge, setPending } from './ui.js';
import { renderQuestionnaire, collectAnswers as collectFormAnswers, bindQuestionnaire, validateAnswers as validateFormAnswers, revealInvalidQuestion } from './formEngine.js';

const APP_VERSION = '0.1.0';
const INSTALL_DISMISSED_KEY = 'giraso_install_prompt_dismissed_v1';
const FORM_DRAFTS_KEY_PREFIX = 'collecte_form_drafts_v1';
let deferredInstallPrompt = null;

function localFormDraftsKey() {
  const user = store.getUser();
  const identity = user?.id || user?.email || 'local-user';
  return `${FORM_DRAFTS_KEY_PREFIX}:${encodeURIComponent(identity)}`;
}

function readLocalFormDrafts() {
  try {
    const value = JSON.parse(localStorage.getItem(localFormDraftsKey()) || '[]');
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

function writeLocalFormDrafts(drafts) {
  try {
    localStorage.setItem(localFormDraftsKey(), JSON.stringify(drafts));
    return true;
  } catch { return false; }
}

/* ----------------------------- Network/status ----------------------------- */
function updateNetworkIndicator() {
  const dot = document.getElementById('network-dot');
  const label = document.getElementById('network-label');
  if (!dot || !label) return;
  const online = navigator.onLine;
  dot.className = `h-2 w-2 rounded-full ${online ? 'bg-emerald-500' : 'bg-amber-500'}`;
  label.textContent = online ? 'Online' : 'Offline';
}

function updateNav() {
  const nav = document.getElementById('nav-auth');
  const user = store.getUser();
  if (!nav) return;
  if (user) {
    nav.textContent = 'Dashboard';
    nav.href = '#/dashboard';
    nav.className = 'btn-secondary text-sm';
  } else {
    nav.textContent = 'Sign in';
    nav.href = '#/login';
    nav.className = 'btn-primary text-sm';
  }
  document.getElementById('header-logout')?.classList.toggle('hidden', !user);
}

/* --------------------------------- Layout -------------------------------- */
function shell(content) {
  const user = store.getUser();
  const nav = user
    ? `
      <div class="mb-6 flex flex-wrap items-center gap-2 text-sm">
        <a class="btn-secondary" href="#/dashboard">Dashboard</a>
        <a class="btn-secondary" href="#/organizations">Organizations</a>
        <a class="btn-secondary" href="#/projects">Projects</a>
        ${user.role === 'admin' ? '<span class="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">Platform admin</span>' : ''}
      </div>
    `
    : '';
  return `${nav}${content}`;
}

function bindLogout() {
  const btn = document.getElementById('header-logout');
  if (!btn || btn.dataset.bound === 'true') return;
  btn.dataset.bound = 'true';
  btn.addEventListener('click', async () => {
    try { await api.post('/api/auth/logout', {}); } catch {}
    store.clearSession();
    updateNav();
    navigate('/login');
  });
}

function bindPasswordVisibility(inputId, buttonId) {
  const input = document.getElementById(inputId);
  const button = document.getElementById(buttonId);
  if (!input || !button) return;
  const eye = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-5 w-5"><path stroke-linecap="round" stroke-linejoin="round" d="M2.25 12s3.5-7 9.75-7 9.75 7 9.75 7-3.5 7-9.75 7-9.75-7-9.75-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const eyeOff = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-5 w-5"><path stroke-linecap="round" stroke-linejoin="round" d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10.7 10.7 0 0 1 12 5c6.25 0 9.75 7 9.75 7a15.6 15.6 0 0 1-3.1 3.9M6.2 6.2C3.7 8 2.25 12 2.25 12s3.5 7 9.75 7c1 0 1.9-.15 2.75-.43"/></svg>';
  button.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(show));
    button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    button.title = show ? 'Hide password' : 'Show password';
    button.innerHTML = show ? eyeOff : eye;
  });
}

/* --------------------------------- Pages --------------------------------- */
async function homePage() {
  updateNav();
  setApp(document.getElementById('landing-template')?.innerHTML || `
    <div class="py-10">
      <h1 class="text-3xl font-bold text-slate-900">Giraso - Collect</h1>
      <p class="mt-2 text-slate-600">Offline-first data collection platform.</p>
      <div class="mt-6 flex gap-3">
        <a class="btn-primary" href="#/register">Get started</a>
        <a class="btn-secondary" href="#/login">Sign in</a>
      </div>
    </div>
  `);
  // Landing is already in index.html; for route / just leave it (no-op).
  // But since router replaces #app, we re-render a simple landing.
  setApp(`
    <div class="py-12 sm:py-16">
      <div class="max-w-2xl">
        <p class="text-sm font-semibold uppercase tracking-wide text-brand-600">Giraso · Field data</p>
        <h1 class="mt-3 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
          Collect data anywhere. <span class="text-brand-600">Sync when you're back.</span>
        </h1>
        <p class="mt-4 text-lg text-slate-600">
          Build dynamic forms, assign investigators, and gather reliable data in the field — even without an internet connection.
        </p>
        <div class="mt-8 flex flex-wrap gap-3">
          <a href="#/register" class="btn-primary">Get started</a>
          <a href="#/login" class="btn-secondary">Sign in</a>
        </div>
      </div>
    </div>
  `);
}

async function statusPage() {
  setApp(`${pageTitle('System status', 'Backend and database connectivity.') }
    <div id="status-card" class="card p-6 max-w-xl">${loading('Checking system status...')}</div>`);
  const el = document.getElementById('status-card');
  try {
    const res = await fetch('/api/health', { headers: { 'Accept': 'application/json' } });
    const data = await res.json();
    el.innerHTML = `
      <dl class="space-y-3 text-sm">
        <div class="flex justify-between"><dt class="text-slate-500">API</dt><dd class="font-medium ${res.ok ? 'text-emerald-600' : 'text-red-600'}">${res.ok ? 'Reachable' : 'Error ('+res.status+')'}</dd></div>
        <div class="flex justify-between"><dt class="text-slate-500">Database</dt><dd class="font-medium ${data?.database?.status === 'ok' ? 'text-emerald-600' : 'text-amber-600'}">${esc(data?.database?.status || 'unknown')}</dd></div>
        <div class="flex justify-between"><dt class="text-slate-500">Environment</dt><dd class="font-medium text-slate-700">${esc(data?.env || '-')}</dd></div>
        <div class="flex justify-between"><dt class="text-slate-500">Timestamp</dt><dd class="font-medium text-slate-700">${esc(data?.timestamp || '-')}</dd></div>
      </dl>
      ${data?.database?.message ? `<p class="mt-4 text-sm text-amber-700">${esc(data.database.message)}</p>` : ''}
    `;
  } catch (err) {
    el.innerHTML = errorBox(`Could not reach the API. ${err.message}`);
  }
}

function authGuard() {
  const user = store.getUser();
  if (!user) { navigate('/login'); return null; }
  return user;
}

async function loginPage() {
  if (store.getUser()) { navigate('/dashboard'); return; }
  setApp(`
    <div class="max-w-md mx-auto">
      ${pageTitle('Sign in', 'Access your organizations, projects, and assigned forms.')}
      <div class="card p-6">
        <form id="login-form" class="space-y-4">
          <div><label class="label" for="email">Email</label><input class="input" id="email" name="email" type="email" required autocomplete="email" /></div>
          <div><label class="label" for="password">Password</label><div class="relative"><input class="input pr-12" id="password" name="password" type="password" required autocomplete="current-password" /><button class="password-toggle" id="toggle-password" type="button" aria-label="Show password" aria-pressed="false" title="Show password"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-5 w-5"><path stroke-linecap="round" stroke-linejoin="round" d="M2.25 12s3.5-7 9.75-7 9.75 7 9.75 7-3.5 7-9.75 7-9.75-7-9.75-7Z"/><circle cx="12" cy="12" r="3"/></svg></button></div></div>
          <div id="login-error" class="hidden"></div>
          <button class="btn-primary w-full" type="submit">Sign in</button>
        </form>
        <p class="mt-4 text-sm text-slate-600">No account? <a class="text-brand-600 hover:underline" href="#/register">Create one</a></p>
      </div>
    </div>
  `);
  bindPasswordVisibility('password', 'toggle-password');
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('login-error');
    errEl.classList.add('hidden');
    const submitButton = e.currentTarget.querySelector('[type="submit"]');
    setPending(submitButton, true, 'Signing in...');
    const fd = new FormData(e.currentTarget);
    try {
      const data = await api.post('/api/auth/login', { email: fd.get('email'), password: fd.get('password') });
      store.setSession(data);
      updateNav();
      navigate('/dashboard');
    } catch (err) {
      errEl.className = '';
      errEl.innerHTML = errorBox(err.message);
      setPending(submitButton, false);
    }
  });
}

async function registerPage() {
  if (store.getUser()) { navigate('/dashboard'); return; }
  setApp(`
    <div class="max-w-md mx-auto">
      ${pageTitle('Create account', 'Create a user account. Add an organization name if you are registering as an organization manager.')}
      <div class="card p-6">
        <form id="register-form" class="space-y-4">
          <div><label class="label" for="organization_name">Organization name (optional)</label><input class="input" id="organization_name" name="organization_name" placeholder="e.g. ACME Research" /><p class="mt-1 text-xs text-slate-500">If provided, an organization is created and this account becomes its owner/manager.</p></div>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="label" for="first_name">First name</label><input class="input" id="first_name" name="first_name" required /></div>
            <div><label class="label" for="last_name">Last name</label><input class="input" id="last_name" name="last_name" required /></div>
          </div>
          <div><label class="label" for="email">Email</label><input class="input" id="email" name="email" type="email" required /></div>
          <div><label class="label" for="phone">Phone (optional)</label><input class="input" id="phone" name="phone" /></div>
          <div><label class="label" for="password">Password</label><div class="relative"><input class="input pr-12" id="password" name="password" type="password" minlength="8" required autocomplete="new-password" /><button class="password-toggle" id="toggle-password" type="button" aria-label="Show password" aria-pressed="false" title="Show password"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-5 w-5"><path stroke-linecap="round" stroke-linejoin="round" d="M2.25 12s3.5-7 9.75-7 9.75 7 9.75 7-3.5 7-9.75 7-9.75-7-9.75-7Z"/><circle cx="12" cy="12" r="3"/></svg></button></div></div>
          <div id="register-error" class="hidden"></div>
          <button class="btn-primary w-full" type="submit">Create account</button>
        </form>
        <p class="mt-4 text-sm text-slate-600">Already have an account? <a class="text-brand-600 hover:underline" href="#/login">Sign in</a></p>
      </div>
    </div>
  `);
  bindPasswordVisibility('password', 'toggle-password');
  document.getElementById('register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('register-error');
    errEl.classList.add('hidden');
    const fd = new FormData(e.currentTarget);
    const payload = Object.fromEntries(fd.entries());
    if (!payload.organization_name) delete payload.organization_name;
    const submitButton = e.currentTarget.querySelector('[type="submit"]');
    setPending(submitButton, true, 'Creating account...');
    try {
      const data = await api.post('/api/auth/register', payload);
      store.setSession(data);
      updateNav();
      navigate('/dashboard');
    } catch (err) {
      errEl.className = '';
      errEl.innerHTML = errorBox(err.message);
      setPending(submitButton, false);
    }
  });
}

async function dashboardPage() {
  const user = authGuard();
  if (!user) return;
  setApp(shell(`${pageTitle('Dashboard', 'Overview of your workspace.') }<div id="dash" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">${loading()}</div>
    <div class="mt-8 grid gap-6 lg:grid-cols-2">
      <div class="card p-6"><h2 class="font-semibold text-slate-900 mb-3">Quick actions</h2>
        <div class="flex flex-wrap gap-2">
          <a class="btn-primary" href="#/projects/new">New project</a>
          <a class="btn-secondary" href="#/organizations/new">New organization</a>
          <a class="btn-secondary" href="#/status">System status</a>
        </div>
        <p class="mt-3 text-xs text-slate-500">${user.role === 'admin' ? 'Platform admins can access every organization and project.' : 'Manage projects in your organizations, or create personal projects when you are not part of an organization.'}</p>
      </div>
      <div class="card p-6"><h2 class="font-semibold text-slate-900 mb-3">Account</h2>
        <dl class="text-sm space-y-2">
          <div class="flex justify-between"><dt class="text-slate-500">Name</dt><dd class="text-slate-800">${esc(user.first_name)} ${esc(user.last_name)}</dd></div>
          <div class="flex justify-between"><dt class="text-slate-500">Email</dt><dd class="text-slate-800">${esc(user.email)}</dd></div>
          <div class="flex justify-between"><dt class="text-slate-500">Status</dt><dd>${badge(user.status || 'active', 'green')}</dd></div>
        </dl>
      </div>
    </div>`));
  bindLogout();
  try {
    const [orgsRes, projectsRes] = await Promise.all([
      api.get('/api/organizations'),
      api.get('/api/projects'),
    ]);
    const orgs = orgsRes.organizations || [];
    const projects = projectsRes.projects || [];
    document.getElementById('dash').innerHTML = `
      ${statCard('Organizations', orgs.length)}
      ${statCard('Projects', projects.length)}
      ${statCard('Active projects', projects.filter(p => p.status === 'active').length)}
      ${statCard('Pending sync', 0)}
    `;
  } catch (err) {
    document.getElementById('dash').innerHTML = errorBox(err.message);
  }
}

function statCard(label, value) {
  return `<div class="card p-5"><p class="text-sm text-slate-500">${esc(label)}</p><p class="mt-2 text-3xl font-semibold text-slate-900">${esc(value)}</p></div>`;
}

/* ------------------------------ Organizations ----------------------------- */
async function organizationsPage() {
  const user = authGuard(); if (!user) return;
  setApp(shell(`${pageTitle('Organizations', 'Organizations you belong to.')}
    <div class="mb-4"><a class="btn-primary" href="#/organizations/new">New organization</a></div>
    <div id="org-list">${loading()}</div>`));
  bindLogout();
  try {
    const { organizations } = await api.get('/api/organizations');
    const el = document.getElementById('org-list');
    if (!organizations.length) {
      el.innerHTML = `<div class="card p-6 text-slate-600">No organizations yet. Create one to get started.</div>`;
      return;
    }
    el.innerHTML = `<div class="grid gap-4 sm:grid-cols-2">${organizations.map(o => `
      <a href="#/organizations/${esc(o.id)}" class="card p-5 block hover:border-brand-300 transition-colors">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="font-semibold text-slate-900">${esc(o.name)}</h3>
            <p class="mt-1 text-sm text-slate-500">${esc(o.description || 'No description')}</p>
          </div>
          ${badge(o.membership?.role || 'member', 'blue')}
        </div>
      </a>`).join('')}</div>`;
  } catch (err) {
    document.getElementById('org-list').innerHTML = errorBox(err.message);
  }
}

async function newOrganizationPage() {
  const user = authGuard(); if (!user) return;
  setApp(shell(`${pageTitle('New organization', 'Create an organization to manage projects and teams.')}
    <div class="card p-6 max-w-xl">
      <form id="org-form" class="space-y-4">
        <div><label class="label">Name</label><input class="input" name="name" required /></div>
        <div><label class="label">Description</label><textarea class="input" name="description" rows="3"></textarea></div>
        <div id="org-error" class="hidden"></div>
        <div class="flex gap-2"><button class="btn-primary" type="submit">Create</button><a class="btn-secondary" href="#/organizations">Cancel</a></div>
      </form>
    </div>`));
  bindLogout();
  document.getElementById('org-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('org-error');
    errEl.classList.add('hidden');
    const submitButton = e.currentTarget.querySelector('[type="submit"]');
    setPending(submitButton, true, 'Creating organization...');
    try {
      const body = Object.fromEntries(new FormData(e.currentTarget).entries());
      const data = await api.post('/api/organizations', body);
      navigate(`/organizations/${data.organization.id}`);
    } catch (err) {
      errEl.className = ''; errEl.innerHTML = errorBox(err.message);
      setPending(submitButton, false);
    }
  });
}

async function organizationDetailPage({ params }) {
  const user = authGuard(); if (!user) return;
  setApp(shell(`${pageTitle('Organization', 'Details and members.')}<div id="org-detail">${loading()}</div>`));
  bindLogout();
  try {
    const { organization, membership } = await api.get(`/api/organizations/${params.id}`);
    const members = organization.members || [];
    document.getElementById('org-detail').innerHTML = `
      <div class="card p-6 mb-6">
        <div class="flex items-start justify-between gap-4">
          <div>
            <h2 class="text-xl font-semibold text-slate-900">${esc(organization.name)}</h2>
            <p class="mt-1 text-slate-600">${esc(organization.description || 'No description')}</p>
            <p class="mt-2 text-sm text-slate-500">Your role: ${esc(membership.role)}</p>
          </div>
          <a class="btn-secondary" href="#/projects/new?organization_id=${encodeURIComponent(organization.id)}">New project</a>
        </div>
      </div>
      <div class="card p-6">
        <h3 class="font-semibold text-slate-900 mb-4">Members</h3>
        <div class="overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead><tr class="text-left text-slate-500 border-b"><th class="py-2 pr-4">Name</th><th class="py-2 pr-4">Email</th><th class="py-2 pr-4">Role</th><th class="py-2">Status</th></tr></thead>
            <tbody>${members.map(m => `
              <tr class="border-b last:border-0">
                <td class="py-2 pr-4 text-slate-800">${esc(m.user?.first_name || '')} ${esc(m.user?.last_name || '')}</td>
                <td class="py-2 pr-4 text-slate-600">${esc(m.user?.email || '')}</td>
                <td class="py-2 pr-4">${badge(m.role, 'blue')}</td>
                <td class="py-2">${badge(m.status, m.status === 'active' ? 'green' : 'amber')}</td>
              </tr>`).join('') || '<tr><td class="py-3 text-slate-500" colspan="4">No members.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;
  } catch (err) {
    document.getElementById('org-detail').innerHTML = errorBox(err.message);
  }
}

/* -------------------------------- Projects -------------------------------- */
async function projectsPage() {
  const user = authGuard(); if (!user) return;
  setApp(shell(`${pageTitle('Projects', 'Projects you can access.')}
    <div class="mb-4"><a class="btn-primary" href="#/projects/new">New project</a></div>
    <div id="project-list">${loading()}</div>`));
  bindLogout();
  try {
    const { projects } = await api.get('/api/projects');
    const el = document.getElementById('project-list');
    if (!projects.length) {
      el.innerHTML = `<div class="card p-6 text-slate-600">No projects yet. Create one in an organization, or create a personal project if you are not part of one.</div>`;
      return;
    }
    el.innerHTML = `<div class="grid gap-4 sm:grid-cols-2">${projects.map(p => `
      <a href="#/projects/${esc(p.id)}" class="card p-5 block hover:border-brand-300 transition-colors">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="font-semibold text-slate-900">${esc(p.name)}</h3>
            <p class="mt-1 text-sm text-slate-500">${esc(p.organization?.name || 'Personal project')}</p>
            <p class="mt-2 text-sm text-slate-600">${esc(p.description || 'No description')}</p>
          </div>
          ${badge(p.status, p.status === 'active' ? 'green' : p.status === 'draft' ? 'slate' : 'amber')}
        </div>
      </a>`).join('')}</div>`;
  } catch (err) {
    document.getElementById('project-list').innerHTML = errorBox(err.message);
  }
}

async function newProjectPage() {
  const user = authGuard(); if (!user) return;
  setApp(shell(`${pageTitle('New project', 'Choose an organization or create a personal project.')}
    <div class="card p-6 max-w-xl"><div id="project-form-wrap">${loading('Loading organizations...')}</div></div>`));
  bindLogout();
  try {
    const { organizations } = await api.get('/api/organizations');
    const preselect = new URLSearchParams((location.hash.split('?')[1] || '')).get('organization_id') || '';
    document.getElementById('project-form-wrap').innerHTML = `
      <form id="project-form" class="space-y-4">
        ${organizations.length === 0 && user.role !== 'admin'
          ? `<input type="hidden" name="organization_id" value="" /><p class="rounded-md bg-brand-50 p-3 text-sm text-brand-700">This will be a personal project, since your account is not part of an organization.</p>`
          : `<div><label class="label">Organization</label>
              <select class="input" name="organization_id">
                ${user.role === 'admin' ? '<option value="">Personal project (no organization)</option>' : '<option value="" disabled selected>Select an organization</option>'}
                ${organizations.map(o => `<option value="${esc(o.id)}" ${o.id === preselect ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}
              </select>
            </div>`}
        <div><label class="label">Name</label><input class="input" name="name" required /></div>
        <div><label class="label">Description</label><textarea class="input" name="description" rows="3"></textarea></div>
        <div><label class="label">Objectives</label><textarea class="input" name="objectives" rows="2"></textarea></div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="label">Status</label>
            <select class="input" name="status">
              <option value="draft">Draft</option><option value="active">Active</option>
              <option value="paused">Paused</option><option value="completed">Completed</option>
            </select>
          </div>
          <div><label class="label">Start date</label><input class="input" type="date" name="start_date" /></div>
        </div>
        <div id="project-error" class="hidden"></div>
        <div class="flex gap-2"><button class="btn-primary" type="submit">Create project</button><a class="btn-secondary" href="#/projects">Cancel</a></div>
      </form>`;
    document.getElementById('project-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('project-error'); errEl.classList.add('hidden');
      const body = Object.fromEntries(new FormData(e.currentTarget).entries());
      Object.keys(body).forEach(k => { if (body[k] === '') body[k] = null; });
      const submitButton = e.currentTarget.querySelector('[type="submit"]');
      setPending(submitButton, true, 'Creating project...');
      try {
        const data = await api.post('/api/projects', body);
        navigate(`/projects/${data.project.id}`);
      } catch (err) { errEl.className=''; errEl.innerHTML = errorBox(err.message); setPending(submitButton, false); }
    });
  } catch (err) {
    document.getElementById('project-form-wrap').innerHTML = errorBox(err.message);
  }
}

async function projectDetailPage({ params }) {
  const user = authGuard(); if (!user) return;
  setApp(shell(`${pageTitle('Project', 'Project details, forms, and submissions.')}<div id="project-detail">${loading()}</div>`));
  bindLogout();
  try {
    const { project } = await api.get(`/api/projects/${params.id}`);
    const [formsRes, subsRes] = await Promise.all([
      api.get(`/api/forms/project/${params.id}`).catch(() => ({ forms: [] })),
      api.get(`/api/submissions/project/${params.id}`).catch(() => ({ submissions: [] })),
    ]);
    const forms = formsRes.forms || [];
    const subs = subsRes.submissions || [];
    document.getElementById('project-detail').innerHTML = `
      <div class="card p-6 mb-6">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div class="flex items-center gap-2 mb-1">${badge(project.status, project.status === 'active' ? 'green' : 'slate')} <span class="text-sm text-slate-500">${esc(project.organization?.name || '')}</span></div>
            <h2 class="text-xl font-semibold text-slate-900">${esc(project.name)}</h2>
            <p class="mt-1 text-slate-600">${esc(project.description || 'No description')}</p>
            ${project.objectives ? `<p class="mt-2 text-sm text-slate-500"><span class="font-medium">Objectives:</span> ${esc(project.objectives)}</p>` : ''}
          </div>
          <a class="btn-primary" href="#/projects/${esc(project.id)}/forms/new">New form</a>
        </div>
      </div>

      <div class="grid gap-6 lg:grid-cols-2">
        <div class="card p-6">
          <h3 class="font-semibold text-slate-900 mb-4">Forms (${forms.length})</h3>
          ${forms.length ? `<ul class="divide-y">${forms.map(f => `
            <li class="py-3 flex items-center justify-between gap-3">
              <div>
                <a class="font-medium text-brand-700 hover:underline" href="#/forms/${esc(f.id)}">${esc(f.title)}</a>
                <p class="text-xs text-slate-500">v${esc(f.latestVersion?.version_number || f.publishedVersion?.version_number || 1)} · ${esc(f.status)}</p>
              </div>
              ${badge(f.status, f.status === 'published' ? 'green' : 'slate')}
            </li>`).join('')}</ul>` : `<p class="text-sm text-slate-500">No forms yet. Create one to start collecting data.</p>`}
        </div>
        <div class="card p-6">
          <h3 class="font-semibold text-slate-900 mb-4">Team members (${(project.members||[]).length})</h3>
          ${(project.members||[]).length ? `<ul class="divide-y">${project.members.map(m => `
            <li class="py-2 flex items-center justify-between text-sm">
              <span class="text-slate-800">${esc(m.user?.first_name||'')} ${esc(m.user?.last_name||'')} <span class="text-slate-500">(${esc(m.user?.email||'')})</span></span>
              ${badge(m.role,'blue')}
            </li>`).join('')}</ul>` : `<p class="text-sm text-slate-500">No members.</p>`}
        </div>
      </div>

      <div class="card p-6 mt-6">
        <div class="flex items-center justify-between gap-3 mb-4">
          <h3 class="font-semibold text-slate-900">Recent submissions (${subs.length})</h3>
          <button class="btn-secondary" id="export-project-excel-btn" type="button" ${subs.length ? '' : 'disabled'}>Export to Excel (CSV)</button>
        </div>
        ${subs.length ? `<div class="overflow-x-auto"><table class="min-w-full text-sm">
          <thead><tr class="text-left text-slate-500 border-b"><th class="py-2 pr-4">Form</th><th class="py-2 pr-4">Submitted by</th><th class="py-2 pr-4">Status</th><th class="py-2">Date</th></tr></thead>
          <tbody>${subs.slice(0,20).map(s => `
            <tr class="border-b last:border-0">
              <td class="py-2 pr-4 text-slate-800">${esc(s.form?.title || s.form_id)}</td>
              <td class="py-2 pr-4 text-slate-600">${esc(s.submitter?.email || '')}</td>
              <td class="py-2 pr-4">${badge(s.status, s.status==='submitted'?'green':'slate')}</td>
              <td class="py-2 text-slate-500">${esc(fmtDate(s.created_at))}</td>
            </tr>`).join('')}</tbody></table></div>` : `<p class="text-sm text-slate-500">No submissions yet.</p>`}
      </div>`;

    const exportBtn = document.getElementById('export-project-excel-btn');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        const header = ['Submitted at', 'Form', 'Form version', 'Submitted by', 'Status', 'Answers (question code and label)'];
        const rows = subs.map((submission) => {
          const mapped = {};
          for (const field of definitionFields(submission.formVersion?.definition)) {
            const key = field.key;
            const name = `${field.code ? `${field.code} · ` : ''}${field.label || key}`;
            const other = submission.answers?.[`${key}__other`];
            mapped[name] = other ? `${formatAnswerValue(submission.answers?.[key])}: ${other}` : submission.answers?.[key];
          }
          return [fmtDate(submission.collected_at || submission.created_at), submission.form?.title || submission.form_id || '', submission.formVersion?.version_number || '', submission.submitter?.email || '', submission.status || '', JSON.stringify(mapped)];
        });
        const escapeCsv = (v) => {
          const str = String(v ?? '');
          if (/[",\n]/.test(str)) return '"' + str.replace(/"/g, '""') + '"';
          return str;
        };
        const csv = '\uFEFF' + [header, ...rows].map(r => r.map(escapeCsv).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${slugKey(project.name || 'project')}_submissions.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      });
    }
  } catch (err) {
    document.getElementById('project-detail').innerHTML = errorBox(err.message);
  }
}

/* ------------------------------ Form Builder ------------------------------ */
const FIELD_TYPES = [
  { value: 'text', label: 'Short text' }, { value: 'textarea', label: 'Long text' },
  { value: 'number', label: 'Integer' }, { value: 'decimal', label: 'Decimal number' },
  { value: 'email', label: 'Email' }, { value: 'phone', label: 'Phone' }, { value: 'date', label: 'Date' },
  { value: 'boolean', label: 'Yes / No' }, { value: 'select', label: 'Dropdown' },
  { value: 'radio', label: 'Single choice' }, { value: 'checkbox', label: 'Multiple choice' },
];
const OPERATOR_LABELS = {
  equals: 'Equals', notEquals: 'Does not equal', contains: 'Contains', notContains: 'Does not contain',
  greaterThan: 'Greater than', lessThan: 'Less than', greaterThanOrEqual: 'At least', lessThanOrEqual: 'At most',
  isEmpty: 'Is empty', isNotEmpty: 'Is not empty',
};
const ownId = () => globalThis.crypto?.randomUUID?.() || `field-${Date.now()}-${Math.random().toString(36).slice(2)}`;

function slugKey(label) {
  return String(label || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'field';
}
function parseOptionLines(value) {
  return String(value || '').split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
    const [label, ...valueParts] = line.split('|');
    const cleanLabel = label.trim();
    return { label: cleanLabel, value: valueParts.join('|').trim() || slugKey(cleanLabel) };
  });
}
function optionText(options = []) {
  return options.map((option) => typeof option === 'string' ? option : `${option.label ?? option.value}|${option.value ?? ''}`).join('\n');
}
function defaultField() {
  return { id: ownId(), key: '', code: '', label: '', helpText: '', type: 'text', required: false, optionsText: '', placeholder: '', min: '', max: '', minLength: '', maxLength: '', default: '', visibleWhen: null, requiredWhen: null };
}
function normalizeDef(def) {
  const sections = (Array.isArray(def?.sections) && def.sections.length ? def.sections : [{ title: 'General', fields: [] }]).map((section) => ({
      id: section.id || ownId(), title: section.title || 'Section', description: section.description || '',
      fields: (section.fields || []).map((field) => ({
        id: field.id || ownId(), key: field.key || slugKey(field.label), code: field.code || '', label: field.label || '',
        helpText: field.helpText || field.help_text || field.description || '',
        type: ({ short_text: 'text', long_text: 'textarea', integer: 'number', yes_no: 'boolean', other: 'text' })[field.type] || field.type || 'text', required: !!field.required,
        placeholder: field.placeholder || '', optionsText: optionText(field.options || []),
        min: field.validation?.min ?? '', max: field.validation?.max ?? '',
        minLength: field.validation?.minLength ?? '', maxLength: field.validation?.maxLength ?? '',
        default: field.default ?? '', visibleWhen: field.visibleWhen || null, requiredWhen: field.requiredWhen || null,
        allowOther: !!field.allowOther,
      })),
    }));
  return {
    title: def?.title || 'Form',
    sections,
    openSections: new Set(sections.slice(0, 1).map((section) => section.id)),
    openFields: new Set(),
  };
}
function allBuilderFields(state) { return state.sections.flatMap((section) => section.fields); }
function newConditionField(state, field) {
  const ref = allBuilderFields(state).find((candidate) => candidate.id !== field.id);
  if (!ref) return null;
  const option = parseOptionLines(ref.optionsText)[0];
  return { fieldKey: ref.key || slugKey(ref.label), operator: 'equals', value: option?.value ?? '' };
}
function operatorsFor(type) {
  if (['number', 'decimal', 'date', 'datetime'].includes(type)) return ['equals', 'notEquals', 'greaterThan', 'lessThan', 'greaterThanOrEqual', 'lessThanOrEqual', 'isEmpty', 'isNotEmpty'];
  if (type === 'checkbox') return ['equals', 'notEquals', 'contains', 'notContains', 'isEmpty', 'isNotEmpty'];
  if (['select', 'radio', 'boolean'].includes(type)) return ['equals', 'notEquals', 'isEmpty', 'isNotEmpty'];
  return ['equals', 'notEquals', 'contains', 'notContains', 'isEmpty', 'isNotEmpty'];
}
function resolveConditionGroup(field, prop, path) {
  let group = field[prop];
  for (const index of path.split('.').filter(Boolean)) group = group?.conditions?.[Number(index)];
  return group;
}
function summarizeCondition(group, state) {
  if (!group?.conditions?.length) return 'No rules yet.';
  const summarizeTerm = (term) => {
    if (term.conditions) return `(${summarizeCondition(term, state)})`;
    const ref = allBuilderFields(state).find((candidate) => (candidate.key || slugKey(candidate.label)) === term.fieldKey);
    const name = ref?.code ? `${ref.code} · ${ref.label}` : (ref?.label || term.fieldKey);
    const value = ['isEmpty', 'isNotEmpty'].includes(term.operator) ? '' : ` “${term.value ?? ''}”`;
    return `${name} ${OPERATOR_LABELS[term.operator] || term.operator}${value}`;
  };
  return group.conditions.map(summarizeTerm).join(group.logic === 'or' ? ' OR ' : ' AND ');
}

function renderConditionGroup(field, prop, path, state, sectionIndex, fieldIndex) {
  const group = resolveConditionGroup(field, prop, path);
  if (!group?.conditions) return '';
  const refs = allBuilderFields(state).filter((candidate) => candidate.id !== field.id);
  const children = group.conditions.map((condition, index) => {
    const conditionPath = path ? `${path}.${index}` : String(index);
    if (condition.conditions) return `
      <div class="rounded-md border border-brand-200 bg-white p-3" data-condition-group="${esc(conditionPath)}">
        <div class="flex items-center gap-2"><span class="text-xs font-semibold text-brand-700">Nested group</span>
        <button type="button" class="ml-auto text-xs text-red-600" data-action="condition-remove" data-prop="${prop}" data-s="${sectionIndex}" data-f="${fieldIndex}" data-path="${esc(conditionPath)}">Remove group</button></div>
        ${renderConditionGroup(field, prop, conditionPath, state, sectionIndex, fieldIndex)}
      </div>`;
    const selected = refs.find((candidate) => candidate.key === condition.fieldKey);
    const operators = operatorsFor(selected?.type || 'text');
    const valueControl = ['isEmpty', 'isNotEmpty'].includes(condition.operator) ? '<span class="text-xs text-slate-500">No comparison value</span>'
      : selected && ['select', 'radio', 'checkbox', 'boolean'].includes(selected.type)
        ? `<select class="input" data-action="condition-value" data-prop="${prop}" data-s="${sectionIndex}" data-f="${fieldIndex}" data-path="${esc(conditionPath)}"><option value="">Choose an answer</option>${(selected.type === 'boolean' ? [{ value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }] : parseOptionLines(selected.optionsText)).map((option) => `<option value="${esc(option.value)}" ${String(condition.value) === String(option.value) ? 'selected' : ''}>${esc(option.label)}</option>`).join('')}</select>`
        : `<input class="input" type="${selected && ['number','decimal'].includes(selected.type) ? 'number' : selected?.type === 'date' ? 'date' : 'text'}" value="${esc(condition.value ?? '')}" data-action="condition-value" data-prop="${prop}" data-s="${sectionIndex}" data-f="${fieldIndex}" data-path="${esc(conditionPath)}" placeholder="Value" />`;
    return `<div class="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] items-center">
      <select class="input" data-action="condition-field" data-prop="${prop}" data-s="${sectionIndex}" data-f="${fieldIndex}" data-path="${esc(conditionPath)}"><option value="">Choose question</option>${refs.map((item) => `<option value="${esc(item.key || slugKey(item.label))}" ${condition.fieldKey === (item.key || slugKey(item.label)) ? 'selected' : ''}>${esc(item.code ? `${item.code} · ` : '')}${esc(item.label || 'Untitled question')}</option>`).join('')}</select>
      <select class="input" data-action="condition-operator" data-prop="${prop}" data-s="${sectionIndex}" data-f="${fieldIndex}" data-path="${esc(conditionPath)}">${operators.map((operator) => `<option value="${operator}" ${condition.operator === operator ? 'selected' : ''}>${OPERATOR_LABELS[operator]}</option>`).join('')}</select>
      ${valueControl}<button type="button" class="text-sm text-red-600" data-action="condition-remove" data-prop="${prop}" data-s="${sectionIndex}" data-f="${fieldIndex}" data-path="${esc(conditionPath)}" aria-label="Remove condition">Remove</button></div>`;
  }).join('<div class="pl-3 text-xs font-semibold uppercase tracking-wide text-slate-400">and / or</div>');
  return `<div class="mt-2 space-y-2" data-rule-group="${esc(path)}">
    <div class="flex items-center gap-2"><label class="text-xs font-medium text-slate-600">Match</label><select class="input w-auto" data-action="condition-logic" data-prop="${prop}" data-s="${sectionIndex}" data-f="${fieldIndex}" data-path="${esc(path)}"><option value="and" ${group.logic !== 'or' ? 'selected' : ''}>ALL (AND)</option><option value="or" ${group.logic === 'or' ? 'selected' : ''}>ANY (OR)</option></select></div>
    ${children || '<p class="text-xs text-slate-500">Add at least one rule.</p>'}
    <div class="flex flex-wrap gap-2"><button type="button" class="btn-secondary text-xs" data-action="condition-add" data-prop="${prop}" data-s="${sectionIndex}" data-f="${fieldIndex}" data-path="${esc(path)}">+ Add condition</button><button type="button" class="btn-secondary text-xs" data-action="condition-add-group" data-prop="${prop}" data-s="${sectionIndex}" data-f="${fieldIndex}" data-path="${esc(path)}">+ Add nested group</button></div>
  </div>`;
}
function builderFieldRow(sectionIndex, fieldIndex, field, state) {
  const typeOptions = FIELD_TYPES.map((type) => `<option value="${type.value}" ${field.type === type.value ? 'selected' : ''}>${type.label}</option>`).join('');
  const choice = ['select', 'radio', 'checkbox'].includes(field.type);
  const numeric = ['number', 'decimal'].includes(field.type);
  const otherFields = allBuilderFields(state).filter((candidate) => candidate.id !== field.id);
  const ruleEditor = (property, label, enabled) => `<div class="mt-3 rounded-lg bg-slate-50 p-3">
    <label class="flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" data-action="condition-enabled" data-prop="${property}" data-s="${sectionIndex}" data-f="${fieldIndex}" ${enabled ? 'checked' : ''}/> ${label}</label>
    ${enabled ? renderConditionGroup(field, property, '', state, sectionIndex, fieldIndex) : ''}
    ${enabled ? `<p class="mt-2 text-xs text-slate-600"><span class="font-semibold">Rule:</span> ${esc(summarizeCondition(field[property], state))}</p>` : ''}
    ${enabled && !otherFields.length ? '<p class="mt-2 text-xs text-amber-700">Add another question before configuring a rule.</p>' : ''}
  </div>`;
  const summaryLabel = field.label || `Question ${fieldIndex + 1} (untitled)`;
  const summaryMeta = [FIELD_TYPES.find((type) => type.value === field.type)?.label || field.type, field.required ? 'Required' : 'Optional', field.code].filter(Boolean).join(' · ');
  return `<details class="rounded-lg border border-slate-200 bg-white" data-builder-field="${esc(field.id)}" data-s="${sectionIndex}" data-f="${fieldIndex}" ${state.openFields.has(field.id) ? 'open' : ''}>
      <summary class="cursor-pointer list-none p-3 flex items-start justify-between gap-3">
      <span class="min-w-0"><span class="block text-base font-medium text-slate-800 truncate" title="${esc(summaryLabel)}">${esc(summaryLabel)}</span><span class="block mt-1 text-sm text-slate-500">${esc(summaryMeta)}</span></span>
      <span class="flex shrink-0 items-center gap-3"><span class="text-sm text-brand-700" data-collapse-label>${state.openFields.has(field.id) ? 'Collapse' : 'Edit'}</span><span class="text-base text-brand-700" data-collapse-arrow aria-hidden="true">⌄</span></span>
    </summary>
    <div class="border-t border-slate-100 p-4" data-s="${sectionIndex}" data-f="${fieldIndex}">
    <div class="flex items-start justify-between gap-3 mb-3"><p class="text-sm font-medium text-slate-700">Question ${fieldIndex + 1}</p><div class="flex gap-3"><button type="button" class="text-sm text-brand-700" data-action="duplicate-field" data-s="${sectionIndex}" data-f="${fieldIndex}">Duplicate</button><button type="button" class="text-sm text-red-600" data-action="remove-field" data-s="${sectionIndex}" data-f="${fieldIndex}">Remove</button></div></div>
    <div class="grid gap-3 sm:grid-cols-2">
      <div><label class="label">Question label</label><input class="input" data-action="field-label" data-s="${sectionIndex}" data-f="${fieldIndex}" value="${esc(field.label)}" placeholder="Question text" /></div>
      <div><label class="label">Answer type</label><select class="input" data-action="field-type" data-s="${sectionIndex}" data-f="${fieldIndex}">${typeOptions}</select></div>
      <div><label class="label">Answer key</label><input class="input font-mono text-xs" data-action="field-key" data-s="${sectionIndex}" data-f="${fieldIndex}" value="${esc(field.key)}" placeholder="auto_generated_key" /></div>
      <div><label class="label">Research code (optional)</label><input class="input" data-action="field-code" data-s="${sectionIndex}" data-f="${fieldIndex}" value="${esc(field.code)}" placeholder="e.g. B19" /></div>
    </div>
    <div class="mt-3"><label class="label">Instructions / help text</label><textarea class="input" rows="2" data-action="field-help" data-s="${sectionIndex}" data-f="${fieldIndex}">${esc(field.helpText)}</textarea></div>
    ${choice ? `<div class="mt-3"><label class="label">Options (one per line; use <code>Label | stored_value</code> to customize values)</label><textarea class="input" rows="3" data-action="field-options" data-s="${sectionIndex}" data-f="${fieldIndex}" placeholder="Yes | 1&#10;No | 2">${esc(field.optionsText)}</textarea><label class="mt-2 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" data-action="field-other" data-s="${sectionIndex}" data-f="${fieldIndex}" ${field.allowOther ? 'checked' : ''}/> Include “Other, specify” text</label></div>` : ''}
    ${numeric ? `<div class="mt-3 grid gap-3 sm:grid-cols-2"><div><label class="label">Minimum</label><input class="input" type="number" data-action="field-min" data-s="${sectionIndex}" data-f="${fieldIndex}" value="${esc(field.min)}" /></div><div><label class="label">Maximum</label><input class="input" type="number" data-action="field-max" data-s="${sectionIndex}" data-f="${fieldIndex}" value="${esc(field.max)}" /></div></div>` : ''}
    ${['text','textarea','email','phone'].includes(field.type) ? `<div class="mt-3 grid gap-3 sm:grid-cols-2"><div><label class="label">Minimum length</label><input class="input" type="number" min="0" data-action="field-min-length" data-s="${sectionIndex}" data-f="${fieldIndex}" value="${esc(field.minLength)}" /></div><div><label class="label">Maximum length</label><input class="input" type="number" min="0" data-action="field-max-length" data-s="${sectionIndex}" data-f="${fieldIndex}" value="${esc(field.maxLength)}" /></div></div>` : ''}
    <div class="mt-3 grid gap-3 sm:grid-cols-2"><div><label class="label">Placeholder (optional)</label><input class="input" data-action="field-placeholder" data-s="${sectionIndex}" data-f="${fieldIndex}" value="${esc(field.placeholder)}" /></div><div><label class="label">Default answer</label>${choice ? (field.type === 'checkbox' ? `<select class="input" multiple size="3" data-action="field-default" data-s="${sectionIndex}" data-f="${fieldIndex}">${[...parseOptionLines(field.optionsText), ...(field.allowOther ? [{ label: 'Other, specify', value: '__other__' }] : [])].map((option) => `<option value="${esc(option.value)}" ${Array.isArray(field.default) && field.default.includes(option.value) ? 'selected' : ''}>${esc(option.label)}</option>`).join('')}</select>` : `<select class="input" data-action="field-default" data-s="${sectionIndex}" data-f="${fieldIndex}"><option value="">No default</option>${[...parseOptionLines(field.optionsText), ...(field.allowOther ? [{ label: 'Other, specify', value: '__other__' }] : [])].map((option) => `<option value="${esc(option.value)}" ${String(field.default) === option.value ? 'selected' : ''}>${esc(option.label)}</option>`).join('')}</select>`) : field.type === 'boolean' ? `<select class="input" data-action="field-default" data-s="${sectionIndex}" data-f="${fieldIndex}"><option value="">No default</option><option value="true" ${field.default === true ? 'selected' : ''}>Yes</option><option value="false" ${field.default === false ? 'selected' : ''}>No</option></select>` : `<input class="input" type="${['number','decimal'].includes(field.type) ? 'number' : field.type === 'date' ? 'date' : 'text'}" ${field.type === 'decimal' ? 'step="any"' : ''} data-action="field-default" data-s="${sectionIndex}" data-f="${fieldIndex}" value="${esc(field.default)}" />`}</div></div>
    <div class="mt-3 flex flex-wrap gap-4"><label class="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" data-action="field-required" data-s="${sectionIndex}" data-f="${fieldIndex}" ${field.required ? 'checked' : ''}/> Always required</label></div>
    ${ruleEditor('visibleWhen', 'Show this question only when…', !!field.visibleWhen)}
    ${ruleEditor('requiredWhen', 'Make required only when…', !!field.requiredWhen)}
    ${state.sections.length > 1 ? `<div class="mt-3 max-w-md"><label class="label">Move question to section</label><select class="input" data-action="move-field-section" data-s="${sectionIndex}" data-f="${fieldIndex}"><option value="">Choose a section</option>${state.sections.map((section, targetIndex) => targetIndex === sectionIndex ? '' : `<option value="${targetIndex}">${esc(section.title || `Section ${targetIndex + 1}`)}</option>`).join('')}</select></div>` : ''}
    <div class="mt-3 flex gap-2"><button type="button" class="btn-secondary text-xs" data-action="move-field-up" data-s="${sectionIndex}" data-f="${fieldIndex}" ${fieldIndex === 0 ? 'disabled' : ''}>Move up</button><button type="button" class="btn-secondary text-xs" data-action="move-field-down" data-s="${sectionIndex}" data-f="${fieldIndex}" ${fieldIndex === state.sections[sectionIndex].fields.length - 1 ? 'disabled' : ''}>Move down</button></div>
    </div>
  </details>`;
}
function renderBuilder(state, containerId) {
  const el = document.getElementById(containerId); if (!el) return;
  el.classList.add('form-builder');
  el.innerHTML = `<div class="space-y-3">${state.sections.map((section, si) => `
    <details class="rounded-xl border border-slate-200 bg-white" data-builder-section="${esc(section.id)}" ${state.openSections.has(section.id) ? 'open' : ''}>
      <summary class="cursor-pointer list-none px-4 py-3 flex items-center justify-between gap-3"><span class="min-w-0"><span class="block text-lg font-medium text-slate-800 truncate" title="${esc(section.title || `Section ${si + 1}`)}">${esc(section.title || `Section ${si + 1}`)}</span><span class="block text-sm text-slate-500 truncate max-w-xl">${section.fields.length} ${section.fields.length === 1 ? 'question' : 'questions'}${section.description ? ` · ${esc(section.description)}` : ''}</span></span><span class="shrink-0 text-sm text-brand-700"><span data-collapse-label>${state.openSections.has(section.id) ? 'Collapse section' : 'Open section'}</span> <span data-collapse-arrow aria-hidden="true">⌄</span></span></summary>
      <div class="border-t border-slate-100 p-4" data-section-index="${si}">
      <div class="grid gap-3 sm:grid-cols-2 mb-4"><div><label class="label">Section title</label><input class="input" data-action="section-title" data-s="${si}" value="${esc(section.title)}" /></div><div><label class="label">Section instructions (optional)</label><input class="input" data-action="section-description" data-s="${si}" value="${esc(section.description)}" /></div></div>
      <div class="space-y-3">${section.fields.map((field, fi) => builderFieldRow(si, fi, field, state)).join('')}</div>
      <div class="mt-4 flex flex-wrap gap-2"><button type="button" class="btn-secondary" data-action="add-field" data-s="${si}">+ Add question</button>${state.sections.length > 1 ? `<button type="button" class="btn-secondary text-red-700" data-action="remove-section" data-s="${si}">Remove section</button>` : ''}<button type="button" class="btn-secondary" data-action="move-section-up" data-s="${si}" ${si === 0 ? 'disabled' : ''}>Section up</button><button type="button" class="btn-secondary" data-action="move-section-down" data-s="${si}" ${si === state.sections.length - 1 ? 'disabled' : ''}>Section down</button></div>
      </div>
    </details>`).join('')}<button type="button" class="btn-secondary" data-action="add-section">+ Add section</button></div>`;
  el.querySelectorAll('[data-builder-section]').forEach((details) => details.addEventListener('toggle', () => {
    details.querySelector('[data-collapse-label]').textContent = details.open ? 'Collapse section' : 'Open section';
    state.openSections = new Set([...el.querySelectorAll('[data-builder-section][open]')].map((node) => node.dataset.builderSection));
  }));
  el.querySelectorAll('[data-builder-field]').forEach((details) => details.addEventListener('toggle', () => {
    details.querySelector('[data-collapse-label]').textContent = details.open ? 'Collapse' : 'Edit';
    if (details.open) details.parentElement.querySelectorAll('[data-builder-field][open]').forEach((node) => { if (node !== details) node.open = false; });
    details.parentElement.querySelectorAll('[data-builder-field]').forEach((node) => {
      const label = node.querySelector('[data-collapse-label]');
      if (label) label.textContent = node.open ? 'Collapse' : 'Edit';
    });
    state.openFields = new Set([...el.querySelectorAll('[data-builder-field][open]')].map((node) => node.dataset.builderField));
  }));
}
function setAtPath(root, path, value) {
  const parts = path.split('.').filter(Boolean).map(Number); const last = parts.pop();
  let target = root; for (const part of parts) target = target.conditions[part];
  if (last == null) return;
  const condition = target.conditions[last];
  if (value === null) target.conditions.splice(last, 1);
  else Object.assign(condition, value);
}
function bindBuilder(state, containerId, onChange) {
  const el = document.getElementById(containerId); if (!el) return;
  const rerender = () => { renderBuilder(state, containerId); bindBuilder(state, containerId, onChange); onChange?.(); };
  el.onclick = (event) => {
    const button = event.target.closest('[data-action]'); if (!button) return;
    const { action, prop, path = '' } = button.dataset; const si = Number(button.dataset.s); const fi = Number(button.dataset.f);
    if (action === 'add-section') { const section = { id: ownId(), title: `Section ${state.sections.length + 1}`, description: '', fields: [] }; state.sections.push(section); state.openSections.clear(); state.openFields.clear(); state.openSections.add(section.id); }
    else if (action === 'remove-section') {
      const [removedSection] = state.sections.splice(si, 1); state.openSections.delete(removedSection.id); const removedKeys = new Set(removedSection.fields.map((field) => field.key));
      const clean = (group) => { if (!group?.conditions) return null; group.conditions = group.conditions.filter((term) => term.conditions ? !!clean(term) : !removedKeys.has(term.fieldKey)); return group.conditions.length ? group : null; };
      allBuilderFields(state).forEach((candidate) => { candidate.visibleWhen = clean(candidate.visibleWhen); candidate.requiredWhen = clean(candidate.requiredWhen); });
    }
    else if (action === 'move-section-up' && si > 0) [state.sections[si - 1], state.sections[si]] = [state.sections[si], state.sections[si - 1]];
    else if (action === 'move-section-down' && si < state.sections.length - 1) [state.sections[si + 1], state.sections[si]] = [state.sections[si], state.sections[si + 1]];
    else if (action === 'add-field') { const field = defaultField(); state.sections[si].fields.push(field); state.openSections.clear(); state.openSections.add(state.sections[si].id); state.openFields.clear(); state.openFields.add(field.id); }
    else if (action === 'remove-field') {
      const [removed] = state.sections[si].fields.splice(fi, 1); state.openFields.delete(removed.id); const oldKey = removed.key;
      const clean = (group) => { if (!group?.conditions) return null; group.conditions = group.conditions.filter((term) => term.conditions ? !!clean(term) : term.fieldKey !== oldKey); return group.conditions.length ? group : null; };
      allBuilderFields(state).forEach((candidate) => { candidate.visibleWhen = clean(candidate.visibleWhen); candidate.requiredWhen = clean(candidate.requiredWhen); });
    }
    else if (action === 'duplicate-field') { const copy = structuredClone(state.sections[si].fields[fi]); copy.id = ownId(); copy.key = `${copy.key || slugKey(copy.label)}_copy`; state.sections[si].fields.splice(fi + 1, 0, copy); state.openFields.add(copy.id); }
    else if (action === 'move-field-up' && fi > 0) [state.sections[si].fields[fi - 1], state.sections[si].fields[fi]] = [state.sections[si].fields[fi], state.sections[si].fields[fi - 1]];
    else if (action === 'move-field-down' && fi < state.sections[si].fields.length - 1) [state.sections[si].fields[fi + 1], state.sections[si].fields[fi]] = [state.sections[si].fields[fi], state.sections[si].fields[fi + 1]];
    else if (action === 'condition-add' || action === 'condition-add-group') { const group = resolveConditionGroup(state.sections[si].fields[fi], prop, path); if (action === 'condition-add') { const term = newConditionField(state, state.sections[si].fields[fi]); if (term) group.conditions.push(term); } else group.conditions.push({ logic: 'and', conditions: [] }); }
    else if (action === 'condition-remove') { const field = state.sections[si].fields[fi]; if (!path) field[prop] = null; else setAtPath(field[prop], path, null); }
    else return;
    rerender();
  };
  el.onchange = (event) => {
    const input = event.target; const { action, prop, path = '' } = input.dataset; if (!action) return;
    const si = Number(input.dataset.s); const fi = Number(input.dataset.f); const field = state.sections[si]?.fields[fi];
    if (action === 'condition-enabled') { field[prop] = input.checked ? { logic: 'and', conditions: [] } : null; rerender(); return; }
    if (action === 'condition-logic') { resolveConditionGroup(field, prop, path).logic = input.value; rerender(); return; }
    if (action === 'condition-field') { setAtPath(field[prop], path, { fieldKey: input.value, operator: 'equals', value: '' }); rerender(); return; }
    if (action === 'condition-operator') { setAtPath(field[prop], path, { operator: input.value }); rerender(); return; }
    if (action === 'condition-value') { setAtPath(field[prop], path, { value: input.value }); onChange?.(); return; }
    if (action === 'move-field-section') {
      const targetIndex = Number(input.value);
      if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= state.sections.length || targetIndex === si) return;
      const [movedField] = state.sections[si].fields.splice(fi, 1);
      state.sections[targetIndex].fields.push(movedField);
      state.openSections.clear();
      state.openSections.add(state.sections[targetIndex].id);
      state.openFields.clear();
      state.openFields.add(movedField.id);
      rerender();
      return;
    }
    if (action === 'field-type') { field.type = input.value; rerender(); return; }
    if (action === 'field-required') field.required = input.checked;
    else if (action === 'field-other') field.allowOther = input.checked;
    else if (action === 'section-title') { state.sections[si].title = input.value; rerender(); return; }
    else if (action === 'section-description') { state.sections[si].description = input.value; rerender(); return; }
    else if (action === 'field-label') {
      const automatic = !field.key || field.key === slugKey(field.label); const oldKey = field.key; field.label = input.value;
      if (automatic) {
        field.key = slugKey(input.value);
        const remap = (group) => (group?.conditions || []).forEach((term) => term.conditions ? remap(term) : (term.fieldKey === oldKey ? term.fieldKey = field.key : null));
        allBuilderFields(state).forEach((candidate) => { remap(candidate.visibleWhen); remap(candidate.requiredWhen); });
      }
    }
    else if (action === 'field-key') {
      const oldKey = field.key; field.key = input.value;
      const remap = (group) => (group?.conditions || []).forEach((term) => term.conditions ? remap(term) : (term.fieldKey === oldKey ? term.fieldKey = field.key : null));
      allBuilderFields(state).forEach((candidate) => { remap(candidate.visibleWhen); remap(candidate.requiredWhen); });
    }
    else if (action === 'field-code') field.code = input.value;
    else if (action === 'field-help') field.helpText = input.value;
    else if (action === 'field-options') field.optionsText = input.value;
    else if (action === 'field-min') field.min = input.value;
    else if (action === 'field-max') field.max = input.value;
    else if (action === 'field-min-length') field.minLength = input.value;
    else if (action === 'field-max-length') field.maxLength = input.value;
    else if (action === 'field-placeholder') field.placeholder = input.value;
    else if (action === 'field-default') {
      if (field.type === 'checkbox') field.default = [...input.selectedOptions].map((option) => option.value);
      else if (field.type === 'boolean') field.default = input.value === '' ? undefined : input.value === 'true';
      else if (['number','decimal'].includes(field.type)) field.default = input.value === '' ? '' : Number(input.value);
      else field.default = input.value;
      onChange?.(); return;
    }
    else return;
    if (action === 'field-label' || action === 'field-type' || action === 'field-options' || action === 'field-key') { rerender(); return; }
    onChange?.();
  };
}
function buildDefinitionFromBuilder(state, formTitle) {
  return {
    title: formTitle || state.title || 'Form', version: 1,
    sections: state.sections.map((section) => ({ id: section.id || ownId(), title: section.title || 'Section', description: section.description || '', fields: section.fields.map((field) => {
      const key = (field.key || slugKey(field.label)).trim(); const out = {
        id: field.id || ownId(), key, code: field.code?.trim() || null, label: field.label.trim(), type: field.type,
        required: !!field.required, helpText: field.helpText || '', placeholder: field.placeholder || '',
      };
      if (field.default !== '' && field.default !== undefined && field.default !== null) out.default = field.default;
      if (['select','radio','checkbox'].includes(field.type)) { out.options = parseOptionLines(field.optionsText); out.allowOther = !!field.allowOther; }
      if (['number','decimal','text','textarea','email','phone'].includes(field.type)) {
        const validation = {}; if (field.min !== '') validation.min = Number(field.min); if (field.max !== '') validation.max = Number(field.max);
        if (field.minLength !== '') validation.minLength = Number(field.minLength); if (field.maxLength !== '') validation.maxLength = Number(field.maxLength);
        if (Object.keys(validation).length) out.validation = validation;
      }
      if (field.visibleWhen) out.visibleWhen = field.visibleWhen;
      if (field.requiredWhen) out.requiredWhen = field.requiredWhen;
      return out;
    }) })),
  };
}

function validateBuilderDefinition(definition) {
  const errors = [];
  const fields = definition.sections.flatMap((section) => section.fields || []);
  if (!definition.sections.length) errors.push('Add at least one section.');
  if (definition.sections.some((section) => !section.title.trim())) errors.push('Every section needs a title.');
  if (fields.some((field) => !field.key.trim())) errors.push('Every question needs an answer key.');
  if (fields.some((field) => !field.label.trim())) errors.push('Every question needs a label.');
  const keys = fields.map((field) => field.key);
  if (new Set(keys).size !== keys.length) errors.push('Answer keys must be unique.');
  const ids = [...definition.sections.map((section) => section.id), ...fields.map((field) => field.id)];
  if (new Set(ids).size !== ids.length) errors.push('Section and question IDs must be unique.');
  for (const field of fields) {
    if (['select','radio','checkbox'].includes(field.type)) {
      const values = (field.options || []).map((option) => option.value);
      if (!values.length) errors.push(`${field.code ? `${field.code}: ` : ''}${field.label || field.key} needs at least one option.`);
      if (new Set(values).size !== values.length) errors.push(`${field.label || field.key} option values must be unique.`);
    }
    for (const property of ['visibleWhen','requiredWhen']) if (field[property] && !field[property].conditions?.length) errors.push(`${field.label || field.key}: complete or disable the ${property === 'visibleWhen' ? 'visibility' : 'requiredness'} rule.`);
  }
  return errors;
}

/* ---------------------------------- Forms --------------------------------- */
async function newFormPage({ params }) {
  const user = authGuard(); if (!user) return;
  const projectId = params.projectId;
  const builderState = normalizeDef({
    title: 'New Form',
    sections: [{ title: 'General', fields: [
      { key: 'respondent_name', label: 'Respondent name', type: 'text', required: true },
      { key: 'age', label: 'Age', type: 'number', required: true, validation: { min: 0, max: 120 } },
      { key: 'consent', label: 'Consent given?', type: 'boolean', required: true },
    ]}]
  });

  setApp(shell(`${pageTitle('New form', 'Build your form by adding fields. No JSON editing needed.')}
    <div class="grid gap-6 lg:grid-cols-2">
      <div class="card p-6">
        <form id="form-create" class="space-y-4">
          <div><label class="label">Form title</label><input class="input" name="title" id="form-title" required placeholder="e.g. Household Registration" /></div>
          <div><label class="label">Description</label><textarea class="input" name="description" rows="2"></textarea></div>
          <div class="border-t pt-4">
            <div class="flex items-center justify-between mb-3">
              <div>
                <h3 class="font-semibold text-slate-900">Fields</h3>
                <p class="text-xs text-slate-500">Add fields and choose their type. The form definition is generated for you.</p>
              </div>
            </div>
            <div id="builder-host"></div>
          </div>
          <div id="form-create-error" class="hidden"></div>
          <div class="flex gap-2"><button class="btn-primary" type="submit">Create form</button><a class="btn-secondary" href="#/projects/${esc(projectId)}">Cancel</a></div>
        </form>
      </div>
      <div class="card p-6">
        <h3 class="font-semibold text-slate-900 mb-1">Live preview</h3>
        <p class="text-xs text-slate-500 mb-4">This is how the form will look to investigators.</p>
        <div id="builder-preview" class="space-y-4"></div>
      </div>
    </div>`));
  bindLogout();

  const refreshPreview = () => {
    const title = document.getElementById('form-title').value || 'New Form';
    const def = buildDefinitionFromBuilder(builderState, title);
    document.getElementById('builder-preview').innerHTML = renderDefinition(def);
    bindQuestionnaire(document.getElementById('builder-preview'), def);
  };

  renderBuilder(builderState, 'builder-host');
  bindBuilder(builderState, 'builder-host', refreshPreview);
  document.getElementById('form-title').addEventListener('input', refreshPreview);
  refreshPreview();

  document.getElementById('form-create').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('form-create-error'); errEl.classList.add('hidden');
    const fd = new FormData(e.currentTarget);
    const title = String(fd.get('title') || '').trim();
    const definition = buildDefinitionFromBuilder(builderState, title);
    const definitionErrors = validateBuilderDefinition(definition);
    if (definitionErrors.length) { errEl.className=''; errEl.innerHTML = errorBox(definitionErrors.join(' ')); return; }
    const submitButton = e.currentTarget.querySelector('[type="submit"]');
    setPending(submitButton, true, 'Creating form...');
    try {
      const data = await api.post('/api/forms', {
        project_id: projectId,
        title,
        description: fd.get('description'),
        definition,
      });
      navigate(`/forms/${data.form.id}`);
    } catch (err) { errEl.className=''; errEl.innerHTML = errorBox(err.message); setPending(submitButton, false); }
  });
}

function renderDefinition(definition) { return renderQuestionnaire(definition); }
function collectAnswers(definition, root) { return collectFormAnswers(definition, root); }

function formatAnswerValue(value) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function definitionFields(definition) { return (definition?.sections || []).flatMap((section) => section.fields || []); }
function unionSubmissionFields(submissions) {
  const columns = new Map();
  for (const submission of submissions) {
    const fields = definitionFields(submission.formVersion?.definition);
    if (fields.length) {
      for (const field of fields) {
        const id = field.code || field.key;
        if (!columns.has(id)) columns.set(id, { id, code: field.code || '', label: field.label || field.key, byVersion: new Map() });
        columns.get(id).byVersion.set(submission.form_version_id, field.key);
      }
    } else {
      for (const key of Object.keys(submission.answers || {})) if (!key.endsWith('__other') && !columns.has(key)) columns.set(key, { id: key, code: '', label: key, byVersion: new Map([[submission.form_version_id, key]]) });
    }
  }
  return [...columns.values()];
}
function answerForColumn(submission, column) {
  const key = column.byVersion.get(submission.form_version_id) || column.id;
  const base = submission.answers?.[key];
  const other = submission.answers?.[`${key}__other`];
  return other ? `${formatAnswerValue(base)}: ${other}` : formatAnswerValue(base);
}
function renderAnswersTable(submissions) {
  if (!submissions.length) return `<p class="text-sm text-slate-500">No submissions yet.</p>`;
  const columns = unionSubmissionFields(submissions);
  return `<div class="overflow-x-auto"><table class="min-w-full text-sm"><thead><tr class="text-left text-slate-500 border-b">
    <th class="py-2 pr-4">When</th><th class="py-2 pr-4">By</th><th class="py-2 pr-4">Version</th>
    ${columns.map((column) => `<th class="py-2 pr-4"><span class="block">${esc(column.label)}</span>${column.code ? `<span class="font-mono text-xs text-brand-700">${esc(column.code)}</span>` : ''}</th>`).join('')}<th class="py-2">Status</th>
  </tr></thead><tbody>${submissions.map((submission) => `<tr class="border-b last:border-0 align-top">
    <td class="py-2 pr-4 text-slate-600 whitespace-nowrap">${esc(fmtDate(submission.collected_at || submission.created_at))}</td>
    <td class="py-2 pr-4 text-slate-600">${esc(submission.submitter?.email || '—')}</td>
    <td class="py-2 pr-4 text-slate-600">v${esc(submission.formVersion?.version_number || '?')}</td>
    ${columns.map((column) => `<td class="py-2 pr-4 text-slate-800">${esc(answerForColumn(submission, column))}</td>`).join('')}
    <td class="py-2">${badge(submission.status, submission.status === 'submitted' ? 'green' : 'slate')}</td></tr>`).join('')}</tbody></table></div>`;
}
function exportSubmissionsExcel(submissions, formTitle) {
  const columns = unionSubmissionFields(submissions);
  const header = ['Submitted at', 'Submitted by', 'Form version', ...columns.map((column) => `${column.code ? `${column.code} · ` : ''}${column.label}`), 'Status'];
  const rows = submissions.map((submission) => [
    fmtDate(submission.collected_at || submission.created_at), submission.submitter?.email || '',
    submission.formVersion?.version_number || '',
    ...columns.map((column) => answerForColumn(submission, column)), submission.status || '',
  ]);
  const escapeCsv = (value) => { const text = String(value ?? ''); return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text; };
  const csv = '\uFEFF' + [header, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${slugKey(formTitle || 'submissions')}_submissions.csv`;
  document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
}

async function formDetailPage({ params }) {
  const user = authGuard(); if (!user) return;
  setApp(shell(`<div id="form-detail">${loading()}</div>`));
  bindLogout();
  try {
    const { form } = await api.get(`/api/forms/${params.id}`);
    const latest = form.latestVersion || (form.versions && form.versions.find((version) => version.status === 'draft')) || (form.versions && form.versions[0]) || null;
    const publishedVersion = form.publishedVersion?.status === 'published' ? form.publishedVersion : (form.versions || []).find((version) => version.status === 'published') || null;
    const builderVersion = latest || publishedVersion;
    const def = builderVersion?.definition || { title: form.title, sections: [{ id: ownId(), title: 'General', fields: [] }] };
    const builderState = normalizeDef(def);
    const canManageForm = Boolean(latest);
    let activeTab = 'collect';

    const renderTabs = () => `
      <div class="border-b border-slate-200 mb-6">
        <nav class="flex gap-4" aria-label="Form tabs">
          <button class="tab-btn px-1 py-3 text-sm font-medium border-b-2 ${activeTab === 'collect' ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'}" data-tab="collect">Collect data</button>
          ${canManageForm ? `<button class="tab-btn px-1 py-3 text-sm font-medium border-b-2 ${activeTab === 'builder' ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'}" data-tab="builder">Form builder</button>
          <button class="tab-btn px-1 py-3 text-sm font-medium border-b-2 ${activeTab === 'submissions' ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'}" data-tab="submissions">Submissions</button>` : ''}
        </nav>
      </div>`;

    const renderBuilderTab = () => `
      <div class="card p-6">
        <div class="flex items-start justify-between gap-3 mb-4">
          <div>
            <h3 class="font-semibold text-slate-900">Form builder</h3>
            <p class="text-xs text-slate-500 mt-1">Add fields and choose a type. Saving creates a new version (old versions stay intact).</p>
          </div>
          <button class="btn-primary" id="publish-btn" ${latest ? '' : 'disabled'}>Publish latest version</button>
        </div>
        <div id="builder-host"></div>
        <div class="mt-6 border-t border-slate-200 pt-5">
          <h4 class="font-semibold text-slate-900 mb-1">Questionnaire preview</h4>
          <p class="text-xs text-slate-500 mb-3">Try the form and verify that conditional questions appear as expected.</p>
          <div id="builder-preview" class="space-y-4"></div>
        </div>
        <div class="mt-4 flex gap-2">
          <button class="btn-primary" id="save-version-btn">Save draft version</button>
        </div>
        <div id="form-action-msg" class="mt-3"></div>
      </div>
      <div class="card p-6 mt-6">
        <h3 class="font-semibold text-slate-900 mb-3">Versions</h3>
        <div class="overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead><tr class="text-left text-slate-500 border-b"><th class="py-2 pr-4">Version</th><th class="py-2 pr-4">Status</th><th class="py-2 pr-4">Published at</th><th class="py-2 pr-4">Created</th><th class="py-2">Action</th></tr></thead>
            <tbody>${(form.versions||[]).map(v => `
              <tr class="border-b last:border-0">
                <td class="py-2 pr-4 text-slate-800">v${esc(v.version_number)}</td>
                <td class="py-2 pr-4">${badge(v.status, v.status==='published'?'green':'slate')}</td>
                <td class="py-2 pr-4 text-slate-600">${esc(fmtDate(v.published_at))}</td>
                <td class="py-2 pr-4 text-slate-600">${esc(fmtDate(v.created_at))}</td>
                <td class="py-2">${v.status === 'draft' ? `<button type="button" class="text-sm font-medium text-brand-700 hover:underline" data-publish-version="${esc(v.id)}">Publish</button>` : (v.id === form.published_version_id ? '<span class="text-xs text-emerald-700">Active</span>' : '')}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;

    const renderCollectTab = () => `
      <div class="card p-6 max-w-3xl">
        <h3 class="font-semibold text-slate-900 mb-1">Collect data</h3>
        <p class="text-sm text-slate-500 mb-4">Complete one section at a time. Your changes are saved on this device as you enter them.</p>
        <section class="mb-5 rounded-md border border-slate-200 bg-slate-50 p-4" aria-labelledby="local-drafts-heading">
          <div class="flex flex-wrap items-center justify-between gap-2"><div><h4 id="local-drafts-heading" class="font-semibold text-slate-900">On-device drafts</h4><p class="text-sm text-slate-600">Resume and edit a saved response before submitting it.</p></div><button class="btn-secondary" id="new-response-btn" type="button">New response</button></div>
          <div id="local-draft-list" class="mt-3"></div>
        </section>
        <form id="preview-form" class="space-y-4" novalidate>
          <div id="preview-host"></div>
          <div id="submit-msg" class="hidden"></div>
          ${publishedVersion ? `<div class="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4"><button class="btn-secondary" id="save-device-draft-btn" type="button">Save draft on this device</button><button class="btn-primary" type="submit">Submit response</button><span class="text-sm text-slate-600" id="local-draft-status" role="status" aria-live="polite"></span></div>` : '<p class="rounded-md bg-amber-50 p-3 text-sm text-amber-800">This questionnaire has no published version. Ask a researcher to publish it before data collection.</p>'}
        </form>
      </div>`;

    const renderSubmissionsTab = () => `
      <div class="card p-6">
        <div class="flex items-center justify-between gap-3 mb-3">
          <h3 class="font-semibold text-slate-900">Collected submissions</h3>
          <button class="btn-secondary" id="refresh-subs-btn" type="button">Refresh</button>
        </div>
        <p class="text-xs text-slate-500 mb-4">Data saved for this form (visible to organization/project managers).</p>
        <div id="form-submissions">${loading('Loading submissions...')}</div>
      </div>`;

    const renderPage = () => {
      const host = document.getElementById('form-detail');
      host.innerHTML = `
        <div class="mb-4">
          <a class="text-sm text-brand-600 hover:underline" href="#/projects/${esc(form.project_id)}">&larr; Back to project</a>
        </div>
        <div class="flex flex-wrap items-start justify-between gap-3 mb-2">
          <div>
            <p class="text-sm font-semibold uppercase tracking-wide text-brand-600">Form</p>
            <h1 class="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">${esc(form.title)}</h1>
            <p class="mt-1 text-slate-600">${esc(form.description || 'No description')}</p>
            <p class="text-xs text-slate-500 mt-2">Status: ${esc(form.status)} · Latest v${esc(latest?.version_number || publishedVersion?.version_number || '-')} · Published v${esc(publishedVersion?.version_number || 'none')}</p>
          </div>
          ${badge(form.status, form.status === 'published' ? 'green' : 'slate')}
        </div>
        ${renderTabs()}
        <div id="tab-content"></div>
      `;

      host.querySelectorAll('.tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => { activeTab = btn.dataset.tab; renderPage(); });
      });

      const tabContent = document.getElementById('tab-content');
      if (activeTab === 'builder') {
        tabContent.innerHTML = renderBuilderTab();
        const refreshBuilderPreview = () => {
          const definition = buildDefinitionFromBuilder(builderState, form.title);
          const preview = document.getElementById('builder-preview');
          preview.innerHTML = renderDefinition(definition);
          bindQuestionnaire(preview, definition);
          return definition;
        };
        renderBuilder(builderState, 'builder-host');
        bindBuilder(builderState, 'builder-host', refreshBuilderPreview);
        refreshBuilderPreview();

        const msg = document.getElementById('form-action-msg');
        document.getElementById('save-version-btn').addEventListener('click', async (event) => {
          msg.innerHTML = '';
          const actionButton = event.currentTarget;
          const definition = buildDefinitionFromBuilder(builderState, form.title);
          const definitionErrors = validateBuilderDefinition(definition);
          if (definitionErrors.length) { msg.innerHTML = errorBox(definitionErrors.join(' ')); return; }
          setPending(actionButton, true, 'Saving version...');
          try {
            await api.post(`/api/forms/${form.id}/versions`, { definition });
            msg.innerHTML = `<div class="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">New version saved.</div>`;
            await formDetailPage({ params });
          } catch (err) { msg.innerHTML = errorBox([err.message, ...(err.data?.error?.details || [])].join(' ')); setPending(actionButton, false); }
        });

        const publishVersionById = async (versionId, actionButton) => {
          msg.innerHTML = ''; setPending(actionButton, true, 'Publishing...');
          try {
            await api.post(`/api/forms/${form.id}/versions/${versionId}/publish`, {});
            msg.innerHTML = `<div class="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">Published version updated.</div>`;
            await formDetailPage({ params });
          } catch (err) { msg.innerHTML = errorBox([err.message, ...(err.data?.error?.details || [])].join(' ')); setPending(actionButton, false); }
        };
        document.getElementById('publish-btn').addEventListener('click', (event) => publishVersionById(latest.id, event.currentTarget));
        document.querySelectorAll('[data-publish-version]').forEach((button) => button.addEventListener('click', (event) => publishVersionById(event.currentTarget.dataset.publishVersion, event.currentTarget)));
      } else if (activeTab === 'submissions') {
        tabContent.innerHTML = renderSubmissionsTab();
        let lastSubs = [];
        const loadSubmissions = async () => {
          const subsHost = document.getElementById('form-submissions');
          if (!subsHost) return;
          subsHost.innerHTML = loading('Loading submissions...');
          try {
            const data = await api.get(`/api/submissions/project/${form.project_id}?form_id=${encodeURIComponent(form.id)}`);
            lastSubs = data.submissions || [];
            subsHost.innerHTML = `
              <div class="mb-3 flex justify-end">
                <button class="btn-secondary" id="export-excel-btn" type="button" ${lastSubs.length ? '' : 'disabled'}>Export to Excel (CSV)</button>
              </div>
              ${renderAnswersTable(lastSubs)}
            `;
            document.getElementById('export-excel-btn').addEventListener('click', () => {
              exportSubmissionsExcel(lastSubs, form.title);
            });
          } catch (err) {
            subsHost.innerHTML = errorBox(err.message);
          }
        };
        document.getElementById('refresh-subs-btn').addEventListener('click', loadSubmissions);
        loadSubmissions();
      } else {
        // Collect tab (default)
        tabContent.innerHTML = renderCollectTab();
        const publishedDefinition = publishedVersion?.definition;
        let activeDefinition = publishedDefinition;
        let activeVersionId = publishedVersion?.id;
        let activeDraftId = null;
        let localDrafts = readLocalFormDrafts();
        const previewHost = document.getElementById('preview-host');
        const formEl = document.getElementById('preview-form');
        const draftStatus = document.getElementById('local-draft-status');
        const renderDraftList = () => {
          const list = document.getElementById('local-draft-list');
          if (!list) return;
          const matching = localDrafts.filter((draft) => draft.formId === form.id).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
          if (!matching.length) { list.innerHTML = '<p class="text-sm text-slate-500">No saved responses for this form yet.</p>'; return; }
          list.innerHTML = `<div class="space-y-2">${matching.map((draft) => {
            const answerCount = Object.keys(draft.answers || {}).filter((key) => !key.endsWith('__other')).length;
            return `<div class="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-white p-3"><div class="min-w-0"><p class="font-medium text-slate-800">Draft · ${answerCount} answered</p><p class="text-sm text-slate-500">Updated ${esc(fmtDate(draft.updatedAt))} · v${esc(draft.versionNumber || '?')}</p></div><div class="flex gap-2"><button class="btn-secondary" type="button" data-resume-local-draft="${esc(draft.id)}">Resume / edit</button><button class="btn-secondary text-red-700" type="button" data-delete-local-draft="${esc(draft.id)}">Delete</button></div></div>`;
          }).join('')}</div>`;
          list.querySelectorAll('[data-resume-local-draft]').forEach((button) => button.addEventListener('click', () => {
            const draft = localDrafts.find((item) => item.id === button.dataset.resumeLocalDraft);
            if (!draft) return;
            activeDraftId = draft.id;
            activeDefinition = draft.definition || publishedDefinition;
            activeVersionId = draft.formVersionId || publishedVersion?.id;
            previewHost.innerHTML = renderDefinition(activeDefinition);
            bindQuestionnaire(previewHost, activeDefinition, { sectionIndex: draft.sectionIndex || 0, onChange: saveLocalProgress });
            previewHost._restoreQuestionnaire?.(draft.answers || {}, draft.sectionIndex || 0);
            if (draftStatus) draftStatus.textContent = 'Draft reopened from this device.';
            renderDraftList();
            previewHost.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }));
          list.querySelectorAll('[data-delete-local-draft]').forEach((button) => button.addEventListener('click', () => {
            localDrafts = localDrafts.filter((draft) => draft.id !== button.dataset.deleteLocalDraft);
            if (activeDraftId === button.dataset.deleteLocalDraft) activeDraftId = null;
            writeLocalFormDrafts(localDrafts);
            renderDraftList();
          }));
        };
        const saveLocalProgress = (answers, sectionIndex, force = false) => {
          if (!activeDefinition) return false;
          const isNewDraft = !activeDraftId;
          if (isNewDraft && !force && !Object.keys(answers).length) return true;
          const now = new Date().toISOString();
          const previous = localDrafts.find((draft) => draft.id === activeDraftId);
          activeDraftId ||= ownId();
          const draft = {
            ...previous,
            id: activeDraftId,
            formId: form.id,
            formTitle: form.title,
            projectId: form.project_id,
            formVersionId: activeVersionId,
            versionNumber: activeDefinition.version || publishedVersion?.version_number,
            definition: activeDefinition,
            answers,
            sectionIndex,
            createdAt: previous?.createdAt || now,
            updatedAt: now,
          };
          localDrafts = [...localDrafts.filter((item) => item.id !== draft.id), draft];
          const saved = writeLocalFormDrafts(localDrafts);
          if (draftStatus) draftStatus.textContent = saved ? `Saved on this device at ${new Date(now).toLocaleTimeString()}` : 'Could not save on this device. Check available storage.';
          if (isNewDraft && saved) renderDraftList();
          return saved;
        };
        const newResponse = () => {
          activeDraftId = null;
          activeDefinition = publishedDefinition;
          activeVersionId = publishedVersion?.id;
          formEl.reset();
          if (activeDefinition) {
            previewHost.innerHTML = renderDefinition(activeDefinition);
            bindQuestionnaire(previewHost, activeDefinition, { onChange: saveLocalProgress });
          }
          previewHost._resetQuestionnaire?.();
          if (draftStatus) draftStatus.textContent = 'New response. Changes save on this device as you enter them.';
          renderDraftList();
        };
        if (publishedDefinition) {
          previewHost.innerHTML = renderDefinition(publishedDefinition);
          bindQuestionnaire(previewHost, publishedDefinition, { onChange: saveLocalProgress });
        }
        renderDraftList();
        document.getElementById('new-response-btn').addEventListener('click', newResponse);
        document.getElementById('save-device-draft-btn')?.addEventListener('click', () => {
          const answers = collectAnswers(activeDefinition, formEl);
          const saved = saveLocalProgress(answers, previewHost._currentSectionIndex || 0, true);
          if (draftStatus) draftStatus.textContent = saved ? 'Draft saved on this device. You can resume and edit it later.' : 'Could not save the draft on this device.';
          renderDraftList();
        });
        formEl.addEventListener('submit', async (e) => {
          e.preventDefault();
          const submitMsg = document.getElementById('submit-msg');
          const submitButton = formEl.querySelector('[type="submit"]');
          submitMsg.classList.add('hidden');
          if (!activeVersionId || !activeDefinition) { submitMsg.className=''; submitMsg.innerHTML = errorBox('This form has no published version to submit against.'); return; }
          const answers = collectAnswers(activeDefinition, formEl);
          const validationErrors = validateFormAnswers(activeDefinition, answers);
          if (validationErrors.length) {
            submitMsg.className = 'rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700';
            submitMsg.innerHTML = `<ul class="list-disc pl-5">${validationErrors.map((message) => `<li>${esc(message)}</li>`).join('')}</ul>`;
            revealInvalidQuestion(activeDefinition, answers, validationErrors, previewHost);
            return;
          }
          saveLocalProgress(answers, previewHost._currentSectionIndex || 0, true);
          setPending(submitButton, true, 'Submitting...');
          try {
            const payload = {
              client_submission_id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()),
              project_id: form.project_id,
              form_id: form.id,
              form_version_id: activeVersionId,
              answers,
              status: 'submitted',
              collected_at: new Date().toISOString(),
              submitted_at: new Date().toISOString(),
            };
            await api.post('/api/submissions', payload);
            localDrafts = localDrafts.filter((draft) => draft.id !== activeDraftId);
            writeLocalFormDrafts(localDrafts);
            activeDraftId = null;
            renderDraftList();
            submitMsg.className = 'rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700';
            submitMsg.textContent = 'Submission saved.';
            formEl.reset();
            activeDefinition = publishedDefinition;
            activeVersionId = publishedVersion?.id;
            if (activeDefinition) {
              previewHost.innerHTML = renderDefinition(activeDefinition);
              bindQuestionnaire(previewHost, activeDefinition, { onChange: saveLocalProgress });
            }
            previewHost._resetQuestionnaire?.();
            setPending(submitButton, false);
          } catch (err) {
            submitMsg.className = ''; submitMsg.innerHTML = errorBox([err.message, ...(err.data?.error?.details || [])].join(' '));
            setPending(submitButton, false);
          }
        });
      }
    };

    renderPage();
  } catch (err) {
    document.getElementById('form-detail').innerHTML = errorBox(err.message);
  }
}

/* --------------------------------- Routes --------------------------------- */
addRoute('/', homePage);
addRoute('/status', statusPage);
addRoute('/login', loginPage);
addRoute('/register', registerPage);
addRoute('/dashboard', dashboardPage);
addRoute('/organizations', organizationsPage);
addRoute('/organizations/new', newOrganizationPage);
addRoute('/organizations/:id', organizationDetailPage);
addRoute('/projects', projectsPage);
addRoute('/projects/new', newProjectPage);
addRoute('/projects/:id', projectDetailPage);
addRoute('/projects/:projectId/forms/new', newFormPage);
addRoute('/forms/:id', formDetailPage);

setNotFound(({ path }) => {
  setApp(`${pageTitle('Not found', `No page for ${path}`)}<a class="btn-secondary" href="#/">Go home</a>`);
});

/* --------------------------------- Init ---------------------------------- */
async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (!window.isSecureContext && location.hostname !== 'localhost') return;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    console.log('[sw] Registered:', reg.scope);
  } catch (err) {
    console.warn('[sw] Registration failed:', err.message);
  }
}

function isAppInstalled() {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

function setupInstallPrompt() {
  const installButton = document.getElementById('install-app-btn');
  const dialog = document.getElementById('install-dialog');
  const description = document.getElementById('install-description');
  const confirmButton = document.getElementById('install-confirm');
  const dismissButton = document.getElementById('install-dismiss');
  const closeButton = document.getElementById('install-close');
  if (!installButton || !dialog) return;

  const setInstalledState = () => {
    installButton.classList.toggle('hidden', isAppInstalled());
    if (isAppInstalled() && dialog.open) dialog.close();
  };
  const dismiss = () => {
    localStorage.setItem(INSTALL_DISMISSED_KEY, 'true');
    if (dialog.open) dialog.close();
  };
  const showDialog = (instructions = false) => {
    if (instructions) {
      const isAppleMobile = /iphone|ipad|ipod/i.test(navigator.userAgent);
      description.textContent = isAppleMobile
        ? 'To install, tap Share in Safari, then choose “Add to Home Screen”.'
        : 'Open your browser menu and choose “Install Giraso - Collect” or “Add to Home Screen”.';
      confirmButton.classList.add('hidden');
    } else {
      description.textContent = 'Install the app for quick access to your field forms.';
      confirmButton.classList.remove('hidden');
    }
    if (!dialog.open) dialog.showModal();
  };
  const runInstallPrompt = async () => {
    if (!deferredInstallPrompt) {
      showDialog(true);
      return;
    }
    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        if (dialog.open) dialog.close();
      } else {
        dismiss();
      }
    } catch {
      showDialog(true);
    }
  };

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installButton.classList.add('hidden');
    if (dialog.open) dialog.close();
  });
  installButton.addEventListener('click', () => deferredInstallPrompt ? runInstallPrompt() : showDialog(true));
  confirmButton.addEventListener('click', runInstallPrompt);
  dismissButton.addEventListener('click', dismiss);
  closeButton.addEventListener('click', dismiss);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dismiss();
  });

  setInstalledState();
  if (!isAppInstalled() && !localStorage.getItem(INSTALL_DISMISSED_KEY)) {
    window.setTimeout(() => showDialog(false), 400);
  }
}

async function init() {
  document.getElementById('footer-year').textContent = String(new Date().getFullYear());
  const versionEl = document.getElementById('app-version');
  if (versionEl) versionEl.textContent = `v${APP_VERSION}`;
  updateNetworkIndicator();
  updateNav();
  setupInstallPrompt();
  window.addEventListener('online', updateNetworkIndicator);
  window.addEventListener('offline', updateNetworkIndicator);
  const session = store.getSession();
  if (session) {
    try {
      const { user } = await api.get('/api/auth/me');
      store.setSession({ ...session, user });
    } catch { /* Keep the cached session available while offline. */ }
  }
  startRouter();
  registerServiceWorker();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
