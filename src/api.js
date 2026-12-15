import axios from 'axios';

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.clear();
      window.location.href = '/login';
    }
    // No answer, or a gateway error: ask the status banner to find out which part is down.
    if (!err.response || err.response.status >= 500) window.dispatchEvent(new Event('markosh:server-error'));
    return Promise.reject(err);
  }
);

export const naira = (n) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(n || 0);
export const errorText = (e) => {
  if (e.response?.data?.errors) return Object.values(e.response.data.errors).flat()[0];
  if (!e.response || (e.response.status >= 500 && typeof e.response.data !== 'object')) {
    return 'Cannot reach the Markosh server. The red message at the top of the screen says what is wrong and what to do.';
  }
  return e.response?.data?.message || 'Something went wrong.';
};
export const getUser = () => JSON.parse(localStorage.getItem('user') || 'null');
