import axios from 'axios';

const baseURL = (
  import.meta.env.VITE_API_URL || 'http://localhost:5000'
).replace(/\/$/, '');

export const api = axios.create({
  baseURL,
  timeout: 60000,
});

export const extractFilename = (contentDisposition, fallback) => {
  if (!contentDisposition) return fallback;
  const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match && utf8Match[1]) {
    try {
      return decodeURIComponent(utf8Match[1].replace(/["']/g, ''));
    } catch {
      return utf8Match[1].replace(/["']/g, '');
    }
  }
  const match = contentDisposition.match(/filename="?([^";]+)"?/i);
  return match?.[1] || fallback;
};

export const triggerBlobDownload = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const fetchHealth = async () => {
  const { data } = await api.get('/api/health', { timeout: 5000 });
  return data;
};

export const fetchBatches = async () => {
  const { data } = await api.get('/api/batches');
  return data;
};

export const uploadBatchFile = async (file, { replace = false } = {}) => {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await api.post('/api/batches/upload', formData, {
    params: replace ? { replace: true } : undefined,
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
};

export const deleteBatch = async (batchId) => {
  const { data } = await api.delete(`/api/batches/${batchId}`);
  return data;
};

export const deleteAllBatches = async () => {
  const { data } = await api.delete('/api/batches');
  return data;
};

export const fetchTimesheets = async (batchId, { site, search } = {}) => {
  const params = {};
  if (site && site !== 'All Sites') params.site = site;
  if (search && search.trim()) params.search = search.trim();
  const { data } = await api.get(`/api/batches/${batchId}/timesheets`, {
    params,
  });
  return data;
};

export const downloadTimesheetPdf = async (timesheetId, fallbackName) => {
  const response = await api.get(`/api/export/pdf/${timesheetId}`, {
    responseType: 'blob',
  });
  const filename = extractFilename(
    response.headers['content-disposition'],
    fallbackName || 'timesheet.pdf'
  );
  triggerBlobDownload(response.data, filename);
  return filename;
};

export const downloadBatchZip = async (batchId, site, fallbackName) => {
  const params = {};
  if (site && site !== 'All Sites') params.site = site;
  const response = await api.get(`/api/export/zip/${batchId}`, {
    params,
    responseType: 'blob',
    timeout: 120000,
  });
  const filename = extractFilename(
    response.headers['content-disposition'],
    fallbackName || 'BIM_Timesheets.zip'
  );
  triggerBlobDownload(response.data, filename);
  return filename;
};

export const downloadBatchSummary = async (batchId, site, fallbackName) => {
  const params = {};
  if (site && site !== 'All Sites') params.site = site;
  const response = await api.get(`/api/export/summary/${batchId}`, {
    params,
    responseType: 'blob',
  });
  const filename = extractFilename(
    response.headers['content-disposition'],
    fallbackName || 'BIM_Summary.xlsx'
  );
  triggerBlobDownload(response.data, filename);
  return filename;
};

export default api;
