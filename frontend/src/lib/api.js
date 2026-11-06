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
  checkDuplicatePatient: (firstName, lastName, dob) =>
    request('/patients/check-duplicate?first_name=' + encodeURIComponent(firstName) + '&last_name=' + encodeURIComponent(lastName) + '&dob=' + dob),
  createAppointment: (payload) =>
    request('/appointments/', { method: 'POST', body: JSON.stringify(payload) }),
  listAppointments: (params = '') =>
    request('/appointments/' + (params ? '?' + params : '')),
  checkInAppointment: (appointmentId) =>
    request('/appointments/' + appointmentId + '/check-in', { method: 'PATCH' }),
  rescheduleAppointment: (appointmentId, payload) =>
    request('/appointments/' + appointmentId + '/reschedule', { method: 'PATCH', body: JSON.stringify(payload) }),
  cancelAppointment: (appointmentId) =>
    request('/appointments/' + appointmentId + '/cancel', { method: 'PATCH' }),
  markNoShow: (appointmentId) =>
    request('/appointments/' + appointmentId + '/no-show', { method: 'PATCH' }),
  listUsers: () =>
    request('/users/'),
  toggleUserStatus: (userId) =>
    request('/users/' + userId + '/status', { method: 'PATCH' }),
  listAuditLogs: (action = '') =>
    request('/audit-logs/' + (action ? '?action=' + encodeURIComponent(action) : '')),
  downloadITReport: (period) =>
    downloadFile('/reports/it?period=' + period, 'leo-it-report-' + period + '.pdf'),
  downloadReceptionReport: (period) =>
    downloadFile('/reports/reception?period=' + period, 'leo-reception-report-' + period + '.pdf'),
  startEncounter: (payload) =>
    request('/encounters/', { method: 'POST', body: JSON.stringify(payload) }),
  listEncounters: (params = '') =>
    request('/encounters/' + (params ? '?' + params : '')),
  closeEncounter: (encounterId, payload) =>
    request('/encounters/' + encounterId + '/close', { method: 'PATCH', body: JSON.stringify(payload) }),
  recordObservation: (payload) =>
    request('/observations/', { method: 'POST', body: JSON.stringify(payload) }),
  listObservations: (params = '') =>
    request('/observations/' + (params ? '?' + params : '')),
  createOrder: (payload) =>
    request('/orders/', { method: 'POST', body: JSON.stringify(payload) }),
  listOrders: (params = '') =>
    request('/orders/' + (params ? '?' + params : '')),
  prescribeMedication: (payload) =>
    request('/medications/', { method: 'POST', body: JSON.stringify(payload) }),
  listMedications: (params = '') =>
    request('/medications/' + (params ? '?' + params : '')),
  safetyCheckMedication: (medId) =>
    request('/medications/' + medId + '/safety-check'),
  verifyMedication: (medId) =>
    request('/medications/' + medId + '/verify', { method: 'PATCH' }),
  dispenseMedication: (medId) =>
    request('/medications/' + medId + '/dispense', { method: 'PATCH' }),
  cancelMedication: (medId) =>
    request('/medications/' + medId + '/cancel', { method: 'PATCH' }),
  listInventory: () =>
    request('/inventory/'),
  addInventoryItem: (payload) =>
    request('/inventory/', { method: 'POST', body: JSON.stringify(payload) }),
  listFormulary: (search = '') =>
    request('/formulary/' + (search ? '?search=' + encodeURIComponent(search) : '')),
  createLabRequest: (payload) =>
    request('/labs/', { method: 'POST', body: JSON.stringify(payload) }),
  listLabRequests: (params = '') =>
    request('/labs/' + (params ? '?' + params : '')),
  listLabCatalog: (search = '') =>
    request('/labs/catalog' + (search ? '?search=' + encodeURIComponent(search) : '')),
  collectLabSample: (labId) =>
    request('/labs/' + labId + '/collect', { method: 'PATCH' }),
  enterLabResult: (labId, payload) =>
    request('/labs/' + labId + '/result', { method: 'PATCH', body: JSON.stringify(payload) }),
  releaseLabResult: (labId) =>
    request('/labs/' + labId + '/release', { method: 'PATCH' }),
  cancelLabRequest: (labId) =>
    request('/labs/' + labId + '/cancel', { method: 'PATCH' }),
  listCriticalAlerts: () =>
    request('/labs/critical-alerts'),
  acknowledgeCritical: (labId) =>
    request('/labs/' + labId + '/acknowledge', { method: 'PATCH' }),
  listWards: () =>
    request('/inpatient/wards'),
  listBeds: (params = '') =>
    request('/inpatient/beds' + (params ? '?' + params : '')),
  admitPatient: (payload) =>
    request('/inpatient/admissions', { method: 'POST', body: JSON.stringify(payload) }),
  listAdmissions: (params = '') =>
    request('/inpatient/admissions' + (params ? '?' + params : '')),
  transferPatient: (admissionId, payload) =>
    request('/inpatient/admissions/' + admissionId + '/transfer', { method: 'PATCH', body: JSON.stringify(payload) }),
  addWardRound: (payload) =>
    request('/inpatient/rounds', { method: 'POST', body: JSON.stringify(payload) }),
  listWardRounds: (admissionId) =>
    request('/inpatient/rounds?admission_id=' + admissionId),
  dischargePatient: (admissionId, payload) =>
    request('/inpatient/admissions/' + admissionId + '/discharge', { method: 'PATCH', body: JSON.stringify(payload) }),
  createRadiologyRequest: (payload) =>
    request('/radiology/', { method: 'POST', body: JSON.stringify(payload) }),
  listRadiologyRequests: (params = '') =>
    request('/radiology/' + (params ? '?' + params : '')),
  scheduleRadiologyStudy: (radId) =>
    request('/radiology/' + radId + '/schedule', { method: 'PATCH' }),
  performRadiologyStudy: (radId) =>
    request('/radiology/' + radId + '/perform', { method: 'PATCH' }),
  enterRadiologyReport: (radId, payload) =>
    request('/radiology/' + radId + '/report', { method: 'PATCH', body: JSON.stringify(payload) }),
  releaseRadiologyReport: (radId) =>
    request('/radiology/' + radId + '/release', { method: 'PATCH' }),
  cancelRadiologyRequest: (radId) =>
    request('/radiology/' + radId + '/cancel', { method: 'PATCH' }),
  listRadiologyCriticalAlerts: () =>
    request('/radiology/critical-alerts'),
  acknowledgeRadiologyCritical: (radId) =>
    request('/radiology/' + radId + '/acknowledge', { method: 'PATCH' }),
  createInvoice: (payload) =>
    request('/billing/invoices', { method: 'POST', body: JSON.stringify(payload) }),
  listInvoices: (params = '') =>
    request('/billing/invoices' + (params ? '?' + params : '')),
  getInvoice: (invoiceId) =>
    request('/billing/invoices/' + invoiceId),
  downloadInvoicePdf: (invoiceId, invoiceNumber) =>
    downloadFile('/billing/invoices/' + invoiceId + '/pdf', invoiceNumber + '.pdf'),
  recordPayment: (payload) =>
    request('/billing/payments', { method: 'POST', body: JSON.stringify(payload) }),
  listPayments: (params = '') =>
    request('/billing/payments' + (params ? '?' + params : '')),
  downloadReceiptPdf: (paymentId) =>
    downloadFile('/billing/payments/' + paymentId + '/receipt-pdf', 'receipt-' + paymentId.slice(0, 8) + '.pdf'),
  submitClaim: (payload) =>
    request('/claims/', { method: 'POST', body: JSON.stringify(payload) }),
  listClaims: (params = '') =>
    request('/claims/' + (params ? '?' + params : '')),
  resolveClaim: (claimId, payload) =>
    request('/claims/' + claimId + '/resolve', { method: 'PATCH', body: JSON.stringify(payload) }),
  listExpenseCategories: () =>
    request('/expenses/categories'),
  createExpense: (payload) =>
    request('/expenses/', { method: 'POST', body: JSON.stringify(payload) }),
  listExpenses: (params = '') =>
    request('/expenses/' + (params ? '?' + params : '')),
  financeSummary: (period) =>
    request('/reports/finance/summary?period=' + period),
  downloadFinanceReport: (period) =>
    downloadFile('/reports/finance?period=' + period, 'leo-finance-report-' + period + '.pdf'),
};
