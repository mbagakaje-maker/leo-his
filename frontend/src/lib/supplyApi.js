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

async function downloadFile(path, filename) {
  const token = getToken();
  const headers = {};
  if (token) headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch(BASE_URL + path, { headers });
  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}));
    throw new Error(typeof errorBody.detail === 'string' ? errorBody.detail : 'Request failed with status ' + res.status);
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

export const supplyApi = {
  dashboard: () => request('/supply/analytics/dashboard'),
  consumption: (itemId, days) => request('/supply/analytics/consumption' + qs({ item_id: itemId, days })),
  downloadDataset: (days) => downloadFile('/supply/analytics/dataset.csv' + qs({ days }), 'leo-consumption-dataset.csv'),
  classifyAbc: () => post('/supply/analytics/classify'),

  listItems: () => request('/supply/items'),
  updatePolicy: (itemId, payload) => put('/supply/items/' + itemId + '/policy', payload),
  adjustStock: (itemId, payload) => post('/supply/items/' + itemId + '/adjust', payload),
  listBatches: (params) => request('/supply/batches' + qs(params)),
  writeOffBatch: (batchId, payload) => post('/supply/batches/' + batchId + '/write-off', payload),
  reconcileLedger: () => post('/supply/ledger/reconcile'),
  listMovements: (params) => request('/supply/movements' + qs(params)),

  listSuppliers: (includeInactive) => request('/supply/suppliers' + qs({ include_inactive: includeInactive ? 'true' : '' })),
  createSupplier: (payload) => post('/supply/suppliers', payload),
  updateSupplier: (id, payload) => patch('/supply/suppliers/' + id, payload),
  supplierPerformance: () => request('/supply/suppliers/performance'),

  listPurchaseOrders: (params) => request('/supply/purchase-orders' + qs(params)),
  createPurchaseOrder: (payload) => post('/supply/purchase-orders', payload),
  submitPo: (id) => patch('/supply/purchase-orders/' + id + '/submit'),
  approvePo: (id) => patch('/supply/purchase-orders/' + id + '/approve'),
  orderPo: (id) => patch('/supply/purchase-orders/' + id + '/order'),
  cancelPo: (id, reason) => patch('/supply/purchase-orders/' + id + '/cancel', { reason }),
  closePoShort: (id, reason) => patch('/supply/purchase-orders/' + id + '/close-short', { reason }),
  receivePo: (id, payload) => post('/supply/purchase-orders/' + id + '/receive', payload),
  listGoodsReceipts: (params) => request('/supply/goods-receipts' + qs(params)),
  downloadPoPdf: (id, number) => downloadFile('/supply/purchase-orders/' + id + '/pdf', number + '.pdf'),

  listRequisitions: (params) => request('/supply/requisitions' + qs(params)),
  createRequisition: (payload) => post('/supply/requisitions', payload),
  issueRequisition: (id, payload) => patch('/supply/requisitions/' + id + '/issue', payload),
  rejectRequisition: (id, reason) => patch('/supply/requisitions/' + id + '/reject', { reason }),
  cancelRequisition: (id) => patch('/supply/requisitions/' + id + '/cancel'),

  generateRecommendations: () => post('/supply/recommendations/generate'),
  listRecommendations: (params) => request('/supply/recommendations' + qs(params)),
  reviewRecommendation: (id, payload) => patch('/supply/recommendations/' + id + '/review', payload),
  createPosFromRecommendations: (ids) => post('/supply/recommendations/create-pos', { recommendation_ids: ids || null }),

  listStockouts: (params) => request('/supply/stockouts' + qs(params)),
};
