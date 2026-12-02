// Backend REST API base URL
export const API_BASE =
  process.env.REACT_APP_API_URL ||
  (process.env.NODE_ENV === 'production' ? '/api' : 'http://localhost:5000/api');

// Purge any legacy token left over from earlier client-storage auth versions
try {
  localStorage.removeItem('viewpoint_auth_token');
} catch {
  // ignore storage errors
}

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

  const finalHeaders = {
    Accept: 'application/json',
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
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
    if (response.status === 401 && !path.startsWith('/auth/')) {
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
