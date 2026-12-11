/**
 * Collecte frontend entry point (Phase 1 foundation).
 * A proper router and feature modules are added in later phases.
 */

const APP_VERSION = '0.1.0';

function updateNetworkIndicator() {
  const dot = document.getElementById('network-dot');
  const label = document.getElementById('network-label');
  if (!dot || !label) return;

  const online = navigator.onLine;
  dot.className = `h-2 w-2 rounded-full ${online ? 'bg-emerald-500' : 'bg-amber-500'}`;
  label.textContent = online ? 'Online' : 'Offline';
}

async function loadSystemStatus() {
  const panel = document.getElementById('status-panel');
  const apiEl = document.getElementById('status-api');
  const dbEl = document.getElementById('status-db');
  const versionEl = document.getElementById('status-version');
  const errorEl = document.getElementById('status-error');
  if (!panel) return;

  panel.classList.remove('hidden');
  apiEl.textContent = 'Checking…';
  dbEl.textContent = 'Checking…';
  versionEl.textContent = APP_VERSION;
  errorEl.classList.add('hidden');
  errorEl.textContent = '';

  try {
    const res = await fetch('/api/health', { headers: { 'Accept': 'application/json' } });
    const data = await res.json();
    apiEl.textContent = res.ok ? 'Reachable' : `Error (${res.status})`;
    apiEl.className = `font-medium ${res.ok ? 'text-emerald-600' : 'text-red-600'}`;
    dbEl.textContent = data?.database?.status || 'unknown';
    dbEl.className = `font-medium ${data?.database?.status === 'ok' ? 'text-emerald-600' : 'text-amber-600'}`;
    if (data?.app) {
      versionEl.textContent = `${APP_VERSION} (${data.app})`;
    }
  } catch (err) {
    apiEl.textContent = 'Unreachable';
    apiEl.className = 'font-medium text-red-600';
    dbEl.textContent = 'Unknown';
    dbEl.className = 'font-medium text-slate-500';
    errorEl.textContent = `Could not reach the API. Make sure the backend is running. (${err.message})`;
    errorEl.classList.remove('hidden');
  }
}

function handleRoute() {
  const hash = window.location.hash || '#/';
  if (hash === '#/status') {
    loadSystemStatus();
  }
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  // Only register on http(s) contexts; skip during file:// previews.
  if (!window.isSecureContext && location.hostname !== 'localhost') return;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    console.log('[sw] Registered:', reg.scope);
  } catch (err) {
    console.warn('[sw] Registration failed:', err.message);
  }
}

function init() {
  document.getElementById('footer-year').textContent = String(new Date().getFullYear());
  const versionEl = document.getElementById('app-version');
  if (versionEl) versionEl.textContent = `v${APP_VERSION}`;

  updateNetworkIndicator();
  window.addEventListener('online', updateNetworkIndicator);
  window.addEventListener('offline', updateNetworkIndicator);
  window.addEventListener('hashchange', handleRoute);

  handleRoute();
  registerServiceWorker();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
