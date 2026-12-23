const API_BASE = (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

const DEFAULT_HEADERS = {
  'ngrok-skip-browser-warning': 'true',
};

function apiFetch(url, options = {}) {
  return fetch(url, {
    ...options,
    headers: {
      ...DEFAULT_HEADERS,
      ...(options.headers || {}),
    },
  });
}

export function resolveAssetUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  if (url.startsWith('/static/') || url.startsWith('/reference/')) {
    return `${API_BASE}${url}`;
  }
  return url;
}

async function handleResponse(res) {
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    const detail = typeof data === 'object' && data?.detail ? data.detail : `Request failed (${res.status})`;
    const error = new Error(detail);
    error.status = res.status;
    error.payload = data;
    throw error;
  }
  return data;
}

/**
 * 1. POST /api/predict/image
 */
export async function predictImage({ file, latitude, longitude, locationName, elevationM }) {
  const formData = new FormData();
  formData.append('file', file);
  if (latitude != null) formData.append('latitude', String(latitude));
  if (longitude != null) formData.append('longitude', String(longitude));
  if (locationName) formData.append('location_name', locationName);
  if (elevationM != null) formData.append('elevation_m', String(elevationM));

  const res = await apiFetch(`${API_BASE}/api/predict/image`, {
    method: 'POST',
    body: formData,
  });
  return handleResponse(res);
}

/**
 * 2. POST /api/predict/audio
 */
export async function predictAudio({ file, latitude, longitude, locationName, elevationM }) {
  const formData = new FormData();
  formData.append('file', file);
  if (latitude != null) formData.append('latitude', String(latitude));
  if (longitude != null) formData.append('longitude', String(longitude));
  if (locationName) formData.append('location_name', locationName);
  if (elevationM != null) formData.append('elevation_m', String(elevationM));

  const res = await apiFetch(`${API_BASE}/api/predict/audio`, {
    method: 'POST',
    body: formData,
  });
  return handleResponse(res);
}

/**
 * 3. GET /api/clusters
 */
export async function fetchClusters({ eps = 0.35, minSamples = 2 } = {}) {
  const params = new URLSearchParams({
    eps: String(eps),
    min_samples: String(minSamples),
  });
  const res = await apiFetch(`${API_BASE}/api/clusters?${params.toString()}`);
  return handleResponse(res);
}

/**
 * 4. POST /api/chat
 */
export async function sendChatMessage({ question, sighting, history }) {
  const res = await apiFetch(`${API_BASE}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, sighting, history }),
  });
  return handleResponse(res);
}

/**
 * 5. GET /api/history
 */
export async function fetchHistory() {
  const res = await apiFetch(`${API_BASE}/api/history`);
  return handleResponse(res);
}

/**
 * Helper: POST /api/report (persists "New Species Found" report to SQLite)
 */
export async function submitSpeciesReport({ scanId, clusterId, title, summary, assignedTo }) {
  const res = await apiFetch(`${API_BASE}/api/report`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      scan_id: scanId ?? null,
      cluster_id: clusterId ?? null,
      title,
      summary,
      assigned_to: assignedTo || 'Nilgiri Biodiversity Board',
    }),
  });
  return handleResponse(res);
}

export async function fetchHealth() {
  const res = await apiFetch(`${API_BASE}/api/health`);
  return handleResponse(res);
}

/**
 * Auth: POST /api/auth/register
 */
export async function registerUser({ fullName, email, password }) {
  const res = await apiFetch(`${API_BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      full_name: fullName,
      email,
      password,
    }),
  });
  return handleResponse(res);
}

/**
 * Auth: POST /api/auth/login
 */
export async function loginUser({ email, password }) {
  const res = await apiFetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
    }),
  });
  return handleResponse(res);
}
