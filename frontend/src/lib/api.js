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

async function downloadFile(path, filename) {
  const token = getToken();
  const headers = {};
  if (token) headers['Authorization'] = 'Bearer ' + token;

  const res = await fetch(BASE_URL + path, { headers });
  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}));
    throw new Error(errorBody.detail || 'Request failed with status ' + res.status);
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

export const api = {
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  registerStaff: (payload) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  listPatients: (search = '') =>
    request('/patients/' + (search ? '?search=' + encodeURIComponent(search) : '')),
  createPatient: (payload) =>
    request('/patients/', { method: 'POST', body: JSON.stringify(payload) }),
  createAppointment: (payload) =>
    request('/appointments/', { method: 'POST', body: JSON.stringify(payload) }),
  listAppointments: (patientId) =>
    request('/appointments/?patient_id=' + patientId),
  listUsers: () =>
    request('/users/'),
  toggleUserStatus: (userId) =>
    request('/users/' + userId + '/status', { method: 'PATCH' }),
  listAuditLogs: (action = '') =>
    request('/audit-logs/' + (action ? '?action=' + encodeURIComponent(action) : '')),
  downloadITReport: (period) =>
    downloadFile('/reports/it?period=' + period, 'leo-it-report-' + period + '.pdf'),
};
