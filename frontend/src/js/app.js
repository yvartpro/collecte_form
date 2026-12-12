import { api } from './api.js';
import { store } from './store.js';
import { addRoute, setNotFound, startRouter, navigate } from './router.js';
import { esc, setApp, pageTitle, loading, errorBox, fmtDate, badge, setPending } from './ui.js';

const APP_VERSION = '0.1.0';
const INSTALL_DISMISSED_KEY = 'giraso_install_prompt_dismissed_v1';
let deferredInstallPrompt = null;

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
          <a href="#/status" class="btn-secondary">System status</a>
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
                <p class="text-xs text-slate-500">v${esc(f.latestVersion?.version_number || 1)} · ${esc(f.status)}</p>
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
        const header = ['Submitted at', 'Form', 'Submitted by', 'Status', 'Answers'];
        const rows = subs.map(s => [
          fmtDate(s.collected_at || s.created_at),
          s.form?.title || s.form_id || '',
          s.submitter?.email || '',
          s.status || '',
          JSON.stringify(s.answers || {})
        ]);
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
  { value: 'text', label: 'Short text' },
  { value: 'textarea', label: 'Long text' },
  { value: 'number', label: 'Number' },
  { value: 'decimal', label: 'Decimal' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'date', label: 'Date' },
  { value: 'datetime', label: 'Date & time' },
  { value: 'boolean', label: 'Yes / No' },
  { value: 'select', label: 'Dropdown' },
  { value: 'radio', label: 'Radio buttons' },
];

function slugKey(label) {
  return String(label || '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'field';
}

function defaultField() {
  return { key: '', label: '', type: 'text', required: false, optionsText: '', placeholder: '' };
}

function normalizeDef(def) {
  const sections = (def?.sections || []).map((s) => ({
    title: s.title || 'Section',
    fields: (s.fields || []).map((f) => ({
      key: f.key || slugKey(f.label),
      label: f.label || '',
      type: f.type || 'text',
      required: !!f.required,
      placeholder: f.placeholder || '',
      optionsText: (f.options || []).map((o) => (typeof o === 'string' ? o : (o.label ?? o.value ?? ''))).join(', '),
      min: f.validation?.min ?? '',
      max: f.validation?.max ?? '',
    })),
  }));
  return { title: def?.title || 'Form', sections: sections.length ? sections : [{ title: 'General', fields: [] }] };
}

function builderFieldRow(sectionIndex, fieldIndex, field) {
  const typeOptions = FIELD_TYPES.map(t => `<option value="${t.value}" ${field.type === t.value ? 'selected' : ''}>${t.label}</option>`).join('');
  const needsOptions = field.type === 'select' || field.type === 'radio';
  const needsMinMax = field.type === 'number' || field.type === 'decimal';
  return `
    <div class="rounded-lg border border-slate-200 p-4 bg-slate-50" data-s="${sectionIndex}" data-f="${fieldIndex}">
      <div class="flex items-start justify-between gap-3 mb-3">
        <p class="text-sm font-medium text-slate-700">Field ${fieldIndex + 1}</p>
        <button type="button" class="text-sm text-red-600 hover:underline" data-action="remove-field" data-s="${sectionIndex}" data-f="${fieldIndex}">Remove</button>
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label class="label">Label</label>
          <input class="input" data-action="field-label" data-s="${sectionIndex}" data-f="${fieldIndex}" value="${esc(field.label)}" placeholder="e.g. Family name" />
        </div>
        <div>
          <label class="label">Type</label>
          <select class="input" data-action="field-type" data-s="${sectionIndex}" data-f="${fieldIndex}">${typeOptions}</select>
        </div>
        <div>
          <label class="label">Field key</label>
          <input class="input font-mono text-xs" data-action="field-key" data-s="${sectionIndex}" data-f="${fieldIndex}" value="${esc(field.key)}" placeholder="auto_from_label" />
        </div>
        <div class="flex items-end pb-2">
          <label class="inline-flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" class="h-4 w-4 rounded border-slate-300 text-brand-600" data-action="field-required" data-s="${sectionIndex}" data-f="${fieldIndex}" ${field.required ? 'checked' : ''} />
            Required
          </label>
        </div>
      </div>
      ${needsOptions ? `
        <div class="mt-3">
          <label class="label">Options (comma-separated)</label>
          <input class="input" data-action="field-options" data-s="${sectionIndex}" data-f="${fieldIndex}" value="${esc(field.optionsText)}" placeholder="e.g. Yes, No, Maybe" />
        </div>` : ''}
      ${needsMinMax ? `
        <div class="mt-3 grid gap-3 sm:grid-cols-2">
          <div><label class="label">Min (optional)</label><input class="input" type="number" data-action="field-min" data-s="${sectionIndex}" data-f="${fieldIndex}" value="${esc(field.min)}" /></div>
          <div><label class="label">Max (optional)</label><input class="input" type="number" data-action="field-max" data-s="${sectionIndex}" data-f="${fieldIndex}" value="${esc(field.max)}" /></div>
        </div>` : ''}
      <div class="mt-3">
        <label class="label">Placeholder (optional)</label>
        <input class="input" data-action="field-placeholder" data-s="${sectionIndex}" data-f="${fieldIndex}" value="${esc(field.placeholder || '')}" />
      </div>
    </div>`;
}

function renderBuilder(state, containerId) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = `
    <div class="space-y-6">
      ${state.sections.map((section, si) => `
        <div class="rounded-xl border border-slate-200 p-4">
          <div class="flex items-center justify-between gap-3 mb-4">
            <div class="flex-1">
              <label class="label">Section title</label>
              <input class="input" data-action="section-title" data-s="${si}" value="${esc(section.title)}" />
            </div>
            ${state.sections.length > 1 ? `<button type="button" class="btn-secondary mt-6" data-action="remove-section" data-s="${si}">Remove section</button>` : ''}
          </div>
          <div class="space-y-3">
            ${section.fields.map((f, fi) => builderFieldRow(si, fi, f)).join('')}
          </div>
          <div class="mt-4">
            <button type="button" class="btn-secondary" data-action="add-field" data-s="${si}">+ Add field</button>
          </div>
        </div>
      `).join('')}
      <div>
        <button type="button" class="btn-secondary" data-action="add-section">+ Add section</button>
      </div>
    </div>
  `;
}

function bindBuilder(state, containerId, onChange) {
  const el = document.getElementById(containerId);
  if (!el) return;

  const rerender = () => { renderBuilder(state, containerId); bindBuilder(state, containerId, onChange); onChange && onChange(); };

  el.onclick = (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const si = Number(btn.dataset.s);
    const fi = Number(btn.dataset.f);
    if (action === 'add-field') { state.sections[si].fields.push(defaultField()); rerender(); }
    if (action === 'remove-field') { state.sections[si].fields.splice(fi, 1); rerender(); }
    if (action === 'add-section') { state.sections.push({ title: `Section ${state.sections.length + 1}`, fields: [] }); rerender(); }
    if (action === 'remove-section') { state.sections.splice(si, 1); rerender(); }
  };

  el.oninput = (e) => {
    const t = e.target;
    const action = t.dataset.action;
    if (!action) return;
    const si = Number(t.dataset.s);
    const fi = Number(t.dataset.f);
    if (action === 'section-title') state.sections[si].title = t.value;
    if (action === 'field-label') {
      const f = state.sections[si].fields[fi];
      const wasAuto = !f.key || f.key === slugKey(f.label);
      f.label = t.value;
      if (wasAuto) { f.key = slugKey(t.value); const keyInput = el.querySelector(`[data-action="field-key"][data-s="${si}"][data-f="${fi}"]`); if (keyInput) keyInput.value = f.key; }
    }
    if (action === 'field-key') state.sections[si].fields[fi].key = t.value;
    if (action === 'field-type') { state.sections[si].fields[fi].type = t.value; rerender(); return; }
    if (action === 'field-required') state.sections[si].fields[fi].required = t.checked;
    if (action === 'field-options') state.sections[si].fields[fi].optionsText = t.value;
    if (action === 'field-min') state.sections[si].fields[fi].min = t.value;
    if (action === 'field-max') state.sections[si].fields[fi].max = t.value;
    if (action === 'field-placeholder') state.sections[si].fields[fi].placeholder = t.value;
    onChange && onChange();
  };
}

function buildDefinitionFromBuilder(state, formTitle) {
  return {
    title: formTitle || state.title || 'Form',
    version: 1,
    sections: state.sections.map((s) => ({
      title: s.title || 'Section',
      fields: s.fields.map((f, idx) => {
        const key = (f.key || slugKey(f.label) || `field_${idx + 1}`).trim();
        const field = {
          key,
          label: (f.label || key).trim(),
          type: f.type || 'text',
          required: !!f.required,
        };
        if (f.placeholder) field.placeholder = f.placeholder;
        if (f.type === 'select' || f.type === 'radio') {
          field.options = String(f.optionsText || '')
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
            .map((x) => ({ label: x, value: slugKey(x) || x }));
        }
        if ((f.type === 'number' || f.type === 'decimal') && (f.min !== '' || f.max !== '')) {
          field.validation = {};
          if (f.min !== '' && f.min !== undefined) field.validation.min = Number(f.min);
          if (f.max !== '' && f.max !== undefined) field.validation.max = Number(f.max);
        }
        return field;
      }),
    })),
  };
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
        <details class="mt-6">
          <summary class="text-xs text-slate-500 cursor-pointer">Show generated JSON (read-only)</summary>
          <pre id="builder-json" class="mt-2 text-xs bg-slate-50 border rounded-md p-3 overflow-auto max-h-64"></pre>
        </details>
      </div>
    </div>`));
  bindLogout();

  const refreshPreview = () => {
    const title = document.getElementById('form-title').value || 'New Form';
    const def = buildDefinitionFromBuilder(builderState, title);
    document.getElementById('builder-preview').innerHTML = renderDefinition(def);
    document.getElementById('builder-json').textContent = JSON.stringify(def, null, 2);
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
    // basic client-side validation
    const allFields = definition.sections.flatMap(s => s.fields);
    if (allFields.length === 0) { errEl.className=''; errEl.innerHTML = errorBox('Add at least one field.'); return; }
    const keys = allFields.map(f => f.key);
    if (new Set(keys).size !== keys.length) { errEl.className=''; errEl.innerHTML = errorBox('Field keys must be unique.'); return; }
    if (allFields.some(f => !f.label)) { errEl.className=''; errEl.innerHTML = errorBox('Every field needs a label.'); return; }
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

function renderField(field, value) {
  const key = esc(field.key);
  const label = esc(field.label || field.key);
  const req = field.required ? '<span class="text-red-500">*</span>' : '';
  const help = field.description ? `<p class="mt-1 text-xs text-slate-500">${esc(field.description)}</p>` : '';
  const common = `name="${key}" id="field_${key}" data-key="${key}"`;
  const reqAttr = field.required ? 'required' : '';
  const val = value ?? field.default ?? '';

  if (field.type === 'textarea' || field.type === 'long_text') {
    return `<div><label class="label" for="field_${key}">${label} ${req}</label><textarea class="input" rows="3" ${common} ${reqAttr}>${esc(val)}</textarea>${help}</div>`;
  }
  if (field.type === 'number' || field.type === 'decimal') {
    const step = field.type === 'decimal' ? 'any' : '1';
    const min = field.validation?.min ?? ''; const max = field.validation?.max ?? '';
    return `<div><label class="label" for="field_${key}">${label} ${req}</label><input class="input" type="number" step="${step}" ${min!==''?`min="${min}"`:''} ${max!==''?`max="${max}"`:''} value="${esc(val)}" ${common} ${reqAttr} />${help}</div>`;
  }
  if (field.type === 'boolean') {
    const checked = (val === true || val === 'true') ? 'checked' : '';
    return `<div class="flex items-center gap-2"><input type="checkbox" class="h-4 w-4 rounded border-slate-300 text-brand-600" ${common} ${checked} /><label class="text-sm text-slate-700" for="field_${key}">${label} ${req}</label></div>${help}`;
  }
  if (field.type === 'select' || field.type === 'radio') {
    const opts = (field.options || []).map(o => {
      const ov = typeof o === 'string' ? o : o.value;
      const ol = typeof o === 'string' ? o : (o.label ?? o.value);
      return { value: ov, label: ol };
    });
    if (field.type === 'radio') {
      return `<div><span class="label">${label} ${req}</span><div class="space-y-2 mt-1">${opts.map(o => `
        <label class="flex items-center gap-2 text-sm text-slate-700"><input type="radio" name="${key}" value="${esc(o.value)}" ${String(val)===String(o.value)?'checked':''} ${reqAttr}/> ${esc(o.label)}</label>`).join('')}</div>${help}</div>`;
    }
    return `<div><label class="label" for="field_${key}">${label} ${req}</label>
      <select class="input" ${common} ${reqAttr}><option value="">Select...</option>${opts.map(o => `<option value="${esc(o.value)}" ${String(val)===String(o.value)?'selected':''}>${esc(o.label)}</option>`).join('')}</select>${help}</div>`;
  }
  if (field.type === 'date') return `<div><label class="label" for="field_${key}">${label} ${req}</label><input class="input" type="date" value="${esc(val)}" ${common} ${reqAttr} />${help}</div>`;
  if (field.type === 'datetime') return `<div><label class="label" for="field_${key}">${label} ${req}</label><input class="input" type="datetime-local" value="${esc(val)}" ${common} ${reqAttr} />${help}</div>`;
  // default: text / email / phone
  const type = field.type === 'email' ? 'email' : field.type === 'phone' || field.type === 'telephone' ? 'tel' : 'text';
  return `<div><label class="label" for="field_${key}">${label} ${req}</label><input class="input" type="${type}" value="${esc(val)}" ${common} ${reqAttr} placeholder="${esc(field.placeholder||'')}" />${help}</div>`;
}

function renderDefinition(definition) {
  const sections = definition?.sections || [];
  if (!sections.length) return `<p class="text-sm text-slate-500">No sections/fields defined.</p>`;
  return sections.map((s, si) => `
    <div class="mb-6">
      <h3 class="text-base font-semibold text-slate-900 mb-3">${esc(s.title || 'Section ' + (si+1))}</h3>
      <div class="space-y-4">${(s.fields||[]).map(f => renderField(f, undefined)).join('') || '<p class="text-sm text-slate-500">No fields.</p>'}</div>
    </div>`).join('');
}

function collectAnswers(definition, formEl) {
  const answers = {};
  for (const section of (definition?.sections || [])) {
    for (const field of (section.fields || [])) {
      const el = formEl.querySelector(`[data-key="${CSS.escape(field.key)}"]`);
      if (!el) continue;
      if (field.type === 'boolean') answers[field.key] = el.checked;
      else if (field.type === 'number' || field.type === 'decimal') answers[field.key] = el.value === '' ? null : Number(el.value);
      else answers[field.key] = el.value;
    }
  }
  return answers;
}

function formatAnswerValue(value) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function renderAnswersTable(submissions, definition) {
  if (!submissions.length) return `<p class="text-sm text-slate-500">No submissions yet.</p>`;
  const fields = (definition?.sections || []).flatMap(s => s.fields || []);
  const cols = fields.length ? fields : Object.keys(submissions[0].answers || {}).map(k => ({ key: k, label: k }));
  return `
    <div class="overflow-x-auto">
      <table class="min-w-full text-sm">
        <thead>
          <tr class="text-left text-slate-500 border-b">
            <th class="py-2 pr-4">When</th>
            <th class="py-2 pr-4">By</th>
            ${cols.map(c => `<th class="py-2 pr-4">${esc(c.label || c.key)}</th>`).join('')}
            <th class="py-2">Status</th>
          </tr>
        </thead>
        <tbody>
          ${submissions.map(s => `
            <tr class="border-b last:border-0 align-top">
              <td class="py-2 pr-4 text-slate-600 whitespace-nowrap">${esc(fmtDate(s.collected_at || s.created_at))}</td>
              <td class="py-2 pr-4 text-slate-600">${esc(s.submitter?.email || '—')}</td>
              ${cols.map(c => `<td class="py-2 pr-4 text-slate-800">${esc(formatAnswerValue(s.answers ? s.answers[c.key] : undefined))}</td>`).join('')}
              <td class="py-2">${badge(s.status, s.status === 'submitted' ? 'green' : 'slate')}</td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function exportSubmissionsExcel(submissions, definition, formTitle) {
  const fields = (definition?.sections || []).flatMap(s => s.fields || []);
  const cols = fields.length ? fields : Object.keys((submissions[0] && submissions[0].answers) || {}).map(k => ({ key: k, label: k }));
  const header = ['Submitted at', 'Submitted by', ...cols.map(c => c.label || c.key), 'Status'];
  const rows = submissions.map(s => [
    fmtDate(s.collected_at || s.created_at),
    s.submitter?.email || '',
    ...cols.map(c => formatAnswerValue(s.answers ? s.answers[c.key] : undefined)),
    s.status || ''
  ]);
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
  a.download = `${slugKey(formTitle || 'submissions')}_submissions.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function formDetailPage({ params }) {
  const user = authGuard(); if (!user) return;
  setApp(shell(`<div id="form-detail">${loading()}</div>`));
  bindLogout();
  try {
    const { form } = await api.get(`/api/forms/${params.id}`);
    const latest = form.latestVersion || (form.versions && form.versions[0]) || null;
    const def = latest?.definition || { title: form.title, sections: [{ title: 'General', fields: [] }] };
    const builderState = normalizeDef(def);
    let activeTab = 'collect'; // default: Collect is the primary action

    const renderTabs = () => `
      <div class="border-b border-slate-200 mb-6">
        <nav class="flex gap-4" aria-label="Form tabs">
          <button class="tab-btn px-1 py-3 text-sm font-medium border-b-2 ${activeTab === 'collect' ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'}" data-tab="collect">Collect data</button>
          <button class="tab-btn px-1 py-3 text-sm font-medium border-b-2 ${activeTab === 'builder' ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'}" data-tab="builder">Form builder</button>
          <button class="tab-btn px-1 py-3 text-sm font-medium border-b-2 ${activeTab === 'submissions' ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'}" data-tab="submissions">Submissions</button>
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
        <div class="mt-4 flex gap-2">
          <button class="btn-primary" id="save-version-btn">Save as new version</button>
        </div>
        <div id="form-action-msg" class="mt-3"></div>
        <details class="mt-4">
          <summary class="text-xs text-slate-500 cursor-pointer">Show generated JSON (read-only)</summary>
          <pre id="builder-json" class="mt-2 text-xs bg-slate-50 border rounded-md p-3 overflow-auto max-h-64"></pre>
        </details>
      </div>
      <div class="card p-6 mt-6">
        <h3 class="font-semibold text-slate-900 mb-3">Versions</h3>
        <div class="overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead><tr class="text-left text-slate-500 border-b"><th class="py-2 pr-4">Version</th><th class="py-2 pr-4">Status</th><th class="py-2 pr-4">Published at</th><th class="py-2">Created</th></tr></thead>
            <tbody>${(form.versions||[]).map(v => `
              <tr class="border-b last:border-0">
                <td class="py-2 pr-4 text-slate-800">v${esc(v.version_number)}</td>
                <td class="py-2 pr-4">${badge(v.status, v.status==='published'?'green':'slate')}</td>
                <td class="py-2 pr-4 text-slate-600">${esc(fmtDate(v.published_at))}</td>
                <td class="py-2 text-slate-600">${esc(fmtDate(v.created_at))}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;

    const renderCollectTab = () => `
      <div class="card p-6 max-w-3xl">
        <h3 class="font-semibold text-slate-900 mb-1">Collect data</h3>
        <p class="text-xs text-slate-500 mb-4">Fill the form and save the submission. This is the primary action for investigators.</p>
        <form id="preview-form" class="space-y-4">
          <div id="preview-host"></div>
          <div id="submit-msg" class="hidden"></div>
          <button class="btn-primary" type="submit">Save submission</button>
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
            <p class="text-xs text-slate-500 mt-2">Status: ${esc(form.status)} · Latest v${esc(latest?.version_number || '-')} · Published v${esc(form.publishedVersion?.version_number || 'none')}</p>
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
          document.getElementById('builder-json').textContent = JSON.stringify(definition, null, 2);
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
          const allFields = definition.sections.flatMap(s => s.fields);
          if (allFields.length === 0) { msg.innerHTML = errorBox('Add at least one field.'); return; }
          const keys = allFields.map(f => f.key);
          if (new Set(keys).size !== keys.length) { msg.innerHTML = errorBox('Field keys must be unique.'); return; }
          if (allFields.some(f => !f.label)) { msg.innerHTML = errorBox('Every field needs a label.'); return; }
          setPending(actionButton, true, 'Saving version...');
          try {
            await api.post(`/api/forms/${form.id}/versions`, { definition });
            msg.innerHTML = `<div class="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">New version saved.</div>`;
            await formDetailPage({ params });
          } catch (err) { msg.innerHTML = errorBox(err.message); setPending(actionButton, false); }
        });

        const publishBtn = document.getElementById('publish-btn');
        publishBtn.addEventListener('click', async (event) => {
          msg.innerHTML = '';
          const actionButton = event.currentTarget;
          setPending(actionButton, true, 'Publishing...');
          try {
            await api.post(`/api/forms/${form.id}/versions/${latest.id}/publish`, {});
            msg.innerHTML = `<div class="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">Version published.</div>`;
            await formDetailPage({ params });
          } catch (err) { msg.innerHTML = errorBox(err.message); setPending(actionButton, false); }
        });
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
            const defNow = buildDefinitionFromBuilder(builderState, form.title);
            subsHost.innerHTML = `
              <div class="mb-3 flex justify-end">
                <button class="btn-secondary" id="export-excel-btn" type="button" ${lastSubs.length ? '' : 'disabled'}>Export to Excel (CSV)</button>
              </div>
              ${renderAnswersTable(lastSubs, defNow)}
            `;
            document.getElementById('export-excel-btn').addEventListener('click', () => {
              const defNow2 = buildDefinitionFromBuilder(builderState, form.title);
              exportSubmissionsExcel(lastSubs, defNow2, form.title);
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
        const definition = buildDefinitionFromBuilder(builderState, form.title);
        document.getElementById('preview-host').innerHTML = renderDefinition(definition);
        document.getElementById('preview-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const formEl = e.currentTarget;
          const submitMsg = document.getElementById('submit-msg');
          const submitButton = formEl.querySelector('[type="submit"]');
          submitMsg.classList.add('hidden');
          if (!latest) { submitMsg.className=''; submitMsg.innerHTML = errorBox('This form has no version to submit against.'); return; }
          const defNow = buildDefinitionFromBuilder(builderState, form.title);
          setPending(submitButton, true, 'Saving submission...');
          try {
            const answers = collectAnswers(defNow, formEl);
            const payload = {
              client_submission_id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()),
              project_id: form.project_id,
              form_id: form.id,
              form_version_id: latest.id,
              answers,
              status: 'submitted',
              collected_at: new Date().toISOString(),
              submitted_at: new Date().toISOString(),
            };
            await api.post('/api/submissions', payload);
            submitMsg.className = 'rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700';
            submitMsg.textContent = 'Submission saved.';
            formEl.reset();
            setPending(submitButton, false);
          } catch (err) {
            submitMsg.className = ''; submitMsg.innerHTML = errorBox(err.message);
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
