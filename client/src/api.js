export const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:5000';

// Token for this tab's session. localStorage is shared by every tab, so reading
// it on each request lets a login in another tab silently change who this tab
// is acting as (wrong user's rooms, 403s for the real creator, etc.).
let authToken = localStorage.getItem('token');

export function setAuthToken(token) {
  authToken = token;
}

export async function api(path, { method = 'GET', body } = {}) {
  const token = authToken;
  const res = await fetch(`${SERVER_URL}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}
