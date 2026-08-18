const BASE_URL = 'http://127.0.0.1:8000';

function getToken() {
  return localStorage.getItem('leo_token');
}

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const token = getToken();
  if (token) headers['Authorization'] = 'Bearer ' + token;

  const res = await fetch(BASE_URL + path, { ...options, headers });
  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}));
    throw new Error(errorBody.detail || 'Request failed with status ' + res.status);
  }
  return res.json();
}

export const api = {
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  listPatients: (search = '') =>
    request('/patients/' + (search ? '?search=' + encodeURIComponent(search) : '')),
  createPatient: (payload) =>
    request('/patients/', { method: 'POST', body: JSON.stringify(payload) }),
  createAppointment: (payload) =>
    request('/appointments/', { method: 'POST', body: JSON.stringify(payload) }),
  listAppointments: (patientId) =>
    request('/appointments/?patient_id=' + patientId),
};
