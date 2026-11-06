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
    const detail = errorBody.detail;
    let message = 'Request failed with status ' + res.status;
    if (typeof detail === 'string') message = detail;
    else if (Array.isArray(detail)) message = detail.map((d) => d.msg).join('; ');
    throw new Error(message);
  }
  return res.json();
}

function qs(params) {
  const parts = [];
  Object.keys(params || {}).forEach((k) => {
    const v = params[k];
    if (v !== undefined && v !== null && v !== '') parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
  });
  return parts.length ? '?' + parts.join('&') : '';
}

const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body || {}) });
const patch = (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body || {}) });
const put = (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body || {}) });
const del = (path) => request(path, { method: 'DELETE' });

export const hrApi = {
  meta: () => request('/hr/meta'),
  seedDefaults: () => post('/hr/setup/seed-defaults'),
  dashboard: () => request('/hr/analytics/dashboard'),

  listStaff: (params) => request('/hr/staff' + qs(params)),
  getStaff: (id) => request('/hr/staff/' + id),
  createStaff: (payload) => post('/hr/staff', payload),
  updateStaff: (id, payload) => patch('/hr/staff/' + id, payload),
  terminateStaff: (id, payload) => post('/hr/staff/' + id + '/terminate', payload),
  staffHistory: (id) => request('/hr/staff/' + id + '/history'),
  addCredential: (id, payload) => post('/hr/staff/' + id + '/credentials', payload),
  updateCredential: (id, payload) => patch('/hr/credentials/' + id, payload),
  verifyCredential: (id) => patch('/hr/credentials/' + id + '/verify'),
  deleteCredential: (id) => del('/hr/credentials/' + id),
  unlinkedUsers: () => request('/hr/unlinked-users'),
  linkUser: (id, userId) => put('/hr/staff/' + id + '/link-user', { user_id: userId }),
  unlinkUser: (id) => del('/hr/staff/' + id + '/link-user'),

  leaveTypes: (includeInactive) => request('/hr/leave-types' + qs({ include_inactive: includeInactive ? 'true' : '' })),
  updateLeaveType: (id, payload) => patch('/hr/leave-types/' + id, payload),
  holidays: (year) => request('/hr/holidays' + qs({ year })),
  addHoliday: (payload) => post('/hr/holidays', payload),
  deleteHoliday: (id) => del('/hr/holidays/' + id),
  balances: (staffId) => request('/hr/leave/balances' + qs({ staff_id: staffId })),
  listLeave: (params) => request('/hr/leave/requests' + qs(params)),
  createLeave: (payload) => post('/hr/leave/requests', payload),
  approveLeave: (id, note) => patch('/hr/leave/requests/' + id + '/approve', { note: note || null }),
  rejectLeave: (id, note) => patch('/hr/leave/requests/' + id + '/reject', { note }),
  cancelLeave: (id) => patch('/hr/leave/requests/' + id + '/cancel'),
  adjustLeave: (payload) => post('/hr/leave/adjustments', payload),

  shifts: (includeInactive) => request('/hr/shifts' + qs({ include_inactive: includeInactive ? 'true' : '' })),
  createShift: (payload) => post('/hr/shifts', payload),
  updateShift: (id, payload) => patch('/hr/shifts/' + id, payload),
  register: (date, department) => request('/hr/attendance/register' + qs({ date, department })),
  saveRegister: (payload) => post('/hr/attendance/register', payload),
  attendanceSummary: (params) => request('/hr/attendance/summary' + qs(params)),
  roster: (params) => request('/hr/roster' + qs(params)),
  setRoster: (payload) => put('/hr/roster', payload),
};
