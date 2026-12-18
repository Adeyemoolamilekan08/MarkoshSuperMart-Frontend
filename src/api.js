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
    if (err.response?.status === 401) {
      localStorage.clear();
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export const naira = (n) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(n || 0);
export const errorText = (e) => e.response?.data?.errors ? Object.values(e.response.data.errors).flat()[0] : e.response?.data?.message || e.localMessage || 'Something went wrong.';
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
