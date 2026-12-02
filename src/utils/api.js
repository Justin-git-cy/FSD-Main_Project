// Backend REST API base URL
export const API_BASE =
  process.env.REACT_APP_API_URL ||
  (process.env.NODE_ENV === 'production' ? '/api' : 'http://localhost:5000/api');

const TOKEN_KEY = 'viewpoint_auth_token';

export const getAuthToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setAuthToken = (token) => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
};

export const clearAuthToken = () => setAuthToken(null);

export class ApiClientError extends Error {
  constructor(message, status = 500, data = null) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.data = data;
  }
}

export const apiRequest = async (path, options = {}) => {
  const { method = 'GET', body, headers = {}, signal } = options;
  const token = getAuthToken();

  const finalHeaders = {
    Accept: 'application/json',
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  };

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: finalHeaders,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    throw new ApiClientError(
      'Unable to reach the ViewPoint server. Please check your connection and try again.',
      0
    );
  }

  let json = null;
  try {
    json = await response.json();
  } catch {
    // Non-JSON response
  }

  if (!response.ok) {
    if (response.status === 401 && token && !path.startsWith('/auth/login')) {
      clearAuthToken();
      window.dispatchEvent(new CustomEvent('authExpired'));
    }
    throw new ApiClientError(
      json?.message || `Request failed (${response.status})`,
      response.status,
      json
    );
  }

  return json;
};
