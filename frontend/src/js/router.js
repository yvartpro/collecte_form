const routes = [];
let notFoundHandler = null;

export function addRoute(path, handler) {
  routes.push({ path, handler });
}
export function setNotFound(handler) { notFoundHandler = handler; }

function match(pathname, routePath) {
  const pa = pathname.split('/').filter(Boolean);
  const ra = routePath.split('/').filter(Boolean);
  if (pa.length !== ra.length) return null;
  const params = {};
  for (let i = 0; i < ra.length; i++) {
    if (ra[i].startsWith(':')) params[ra[i].slice(1)] = decodeURIComponent(pa[i]);
    else if (ra[i] !== pa[i]) return null;
  }
  return params;
}

export function navigate(path) {
  window.location.hash = path;
}

export async function render() {
  const hash = window.location.hash.replace(/^#/, '') || '/';
  const [pathname] = hash.split('?');
  for (const r of routes) {
    const params = match(pathname, r.path);
    if (params) {
      await r.handler({ params, path: pathname });
      return;
    }
  }
  if (notFoundHandler) await notFoundHandler({ path: pathname });
}

export function startRouter() {
  window.addEventListener('hashchange', () => { render().catch(console.error); });
  render().catch(console.error);
}
