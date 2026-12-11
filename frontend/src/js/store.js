const KEY = 'collecte_session';

export const store = {
  getSession() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
  },
  setSession(session) {
    localStorage.setItem(KEY, JSON.stringify(session));
  },
  clearSession() {
    localStorage.removeItem(KEY);
  },
  getToken() {
    return this.getSession()?.token || null;
  },
  getUser() {
    return this.getSession()?.user || null;
  },
};
export default store;
