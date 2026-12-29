import axios from 'axios';

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  // A request can name its own branch (used by sync, so a queued sale always goes to the branch it was made in).
  // Otherwise the branch the user has selected is sent. The server checks it every time.
  if (!config.headers['X-Branch-Id']) {
    const branch = localStorage.getItem('branch_id');
    if (branch) config.headers['X-Branch-Id'] = branch;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    // No answer, or a gateway error: ask the status banner to find out which part is down.
    if (!err.response || err.response.status >= 500) window.dispatchEvent(new Event('markosh:server-error'));
    if (err.response?.status === 401) {
      localStorage.clear();
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export const naira = (n) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(n || 0);
// Turns a failed request into one sentence a person can act on. A real message from the server always wins.
// Hosting gateways (timeouts, size limits) answer with a web page, not JSON, so they get their own wording.
export const errorText = (e) => {
  const res = e.response;
  if (res?.data?.errors) return Object.values(res.data.errors).flat()[0];
  if (!res) return 'Cannot reach the Markosh server. Check the internet connection. If it is fine, the red message at the top of the screen says what is wrong.';
  if (typeof res.data === 'object' && res.data?.message) return res.data.message;
  if (res.status === 413) return 'The file is too big for the server to accept (error 413).';
  if ([502, 503, 504].includes(res.status)) return `The server took too long or is busy (error ${res.status}). Wait a moment and try again.`;
  if (res.status >= 500) return `The server had a problem (error ${res.status}). Try again; if it keeps happening, tell the administrator the time and what you were doing.`;
  return e.localMessage || 'Something went wrong.';
};
export const getUser = () => JSON.parse(localStorage.getItem('user') || 'null');

/** Permission check for showing or hiding screens. This is only for usability: the server enforces every rule. */
export const can = (permission) => !!getUser()?.permissions?.includes(permission);

/** Branch the user is currently working in. null means "all branches" (owner, consolidated views only). */
export const getBranchId = () => {
  const v = localStorage.getItem('branch_id');
  return v ? Number(v) : null;
};
export const getBranch = () => getUser()?.branches?.find((b) => b.id === getBranchId()) ?? null;

/** Picks the branch to work in after login: the saved one if still allowed, else the user's first branch. */
export const initBranch = (user) => {
  const saved = localStorage.getItem('branch_id');
  const ids = user.branches.map((b) => String(b.id));
  if (saved && ids.includes(saved)) return;
  if (saved === '' && user.all_branches) return;
  localStorage.setItem('branch_id', ids[0] ?? '');
};
