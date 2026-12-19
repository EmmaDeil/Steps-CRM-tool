// Centralized API service for Ping
import axios from 'axios';
import { toast } from 'react-hot-toast';
import { API_BASE_URL } from './apiConfig';
import { isOnline, reportRequestFailure, reportRequestSuccess } from './connectivity';

const MAX_GET_RETRIES = 2;
const RETRY_DELAYS_MS = [800, 2000];
const TRANSIENT_STATUSES = [502, 503, 504];

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Only idempotent GETs are retried, and not while the browser reports no network.
function isMaintenanceResponse(error) {
  return error.response?.status === 503 && error.response?.data?.maintenance === true;
}

function shouldRetry(error) {
  const config = error.config;
  if (!config || config.method !== 'get' || config.noRetry) return false;
  if (isMaintenanceResponse(error)) return false;
  if ((config.__retryCount || 0) >= MAX_GET_RETRIES) return false;
  if (navigator.onLine === false) return false;
  if (error.response) return TRANSIENT_STATUSES.includes(error.response.status);
  return true;
}

// Response interceptor - Return response body and handle errors
api.interceptors.response.use(
  (response) => {
    reportRequestSuccess();
    return response.data;
  },
  async (error) => {
    if (isMaintenanceResponse(error)) {
      // The server answered: it is in maintenance mode, not down.
      reportRequestSuccess();
      const isSignIn = /\/auth\/(login|mfa-verify)/.test(error.config?.url || '');
      if (!isSignIn) window.dispatchEvent(new Event('app:maintenance'));
      error.serverData = error.response.data;
      return Promise.reject(error);
    }

    if (error.response && TRANSIENT_STATUSES.includes(error.response.status)) reportRequestFailure();
    else if (error.response) reportRequestSuccess();
    else reportRequestFailure();

    if (shouldRetry(error)) {
      const config = error.config;
      config.__retryCount = (config.__retryCount || 0) + 1;
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[config.__retryCount - 1]));
      return api.request(config);
    }

    // Handle different error types
    if (error.response?.status === 401) {
      const isLoginOrSignup = error.config?.url?.includes('/auth/login') ||
        error.config?.url?.includes('/auth/signup');
      const isAnonymousAuthCheck = error.config?.url === '/api/auth/verify' &&
        error.response?.data?.error === 'No authentication token provided';

      if (!isLoginOrSignup && !isAnonymousAuthCheck) {
        // Only show session error for authenticated routes
        toast.error('Your session has expired or is invalid. Please login again.', {
          duration: 5000,
          id: 'session-expired', // Prevent duplicate toasts
        });
      }
      // Don't auto-logout - let user manually logout or navigate to login
    } else if (error.response?.status === 403) {
      toast.error('You do not have permission to perform this action.');
    } else if (error.response?.status === 404) {
      // Don't show toast for 404s - handle in component
      console.warn('Resource not found:', error.config.url);
    } else if (error.response?.status === 429) {
      toast.error('Too many requests. Please wait a moment before trying again.');
    } else if (error.response?.status >= 500) {
      toast.error('Server error. Please try again later.', { id: 'server-error' });
    } else if (error.code === 'ECONNABORTED') {
      // The connectivity banner already explains outages
      if (isOnline()) toast.error('Request timeout. Please check your connection.', { id: 'request-timeout' });
    } else if (!error.response) {
      // Network error: surfaced by the connectivity banner instead of per-request toasts
      console.error('Network error:', error.message);
    }

    // Attach server error body to the thrown error for downstream handlers
    if (error.response?.data) {
      error.serverData = error.response.data;
    }

    return Promise.reject(error);
  }
);

// API methods
export const apiService = {
  // Generic CRUD operations
  get: (url, config) => api.get(url, config),
  post: (url, data, config) => api.post(url, data, config),
  put: (url, data, config) => api.put(url, data, config),
  patch: (url, data, config) => api.patch(url, data, config),
  delete: (url, config) => api.delete(url, config),

  // Auth endpoints
  auth: {
    verifyEmail: (token) => api.get(`/api/auth/verify-email/${token}`),
    resendVerification: () => api.post('/api/auth/resend-verification'),
  },

  // Module-specific endpoints
  attendance: {
    getAll: () => api.get('/api/attendance', { timeout: 12000, noRetry: true }),
    export: (params) => api.get('/api/attendance/export', { params, responseType: 'blob' }),
    create: (data) => api.post('/api/attendance', data),
    checkOut: (data) => api.post('/api/attendance/checkout', data),
    getRegularizations: () => api.get('/api/attendance/regularizations'),
    requestRegularization: (data) => api.post('/api/attendance/regularizations', data),
    reviewRegularization: (id, data) => api.post(`/api/attendance/regularizations/${id}/review`, data),
    getWorkRequests: () => api.get('/api/attendance/work-requests'),
    requestWork: (data) => api.post('/api/attendance/work-requests', data),
    reviewWorkRequest: (id, decision) => api.post(`/api/attendance/work-requests/${id}/review`, { decision }),
  },

  accounting: {
    getTransactions: (params) => api.get('/api/finance/journal-entries', { params }),
    createTransaction: (data) => api.post('/api/finance/journal-entries', data),
    getStats: () => api.get('/api/finance/reconciliation'),
  },

  inventory: {
    getItems: (params) => api.get('/api/inventory', { params }),
    createItem: (data) => api.post('/api/inventory', data),
    updateItem: (id, data) => api.put(`/api/inventory/${id}`, data),
    getStats: () => api.get('/api/inventory/summary'),
  },

  hr: {
    getEmployees: (params) => api.get('/api/hr/employees', { params }),
    createEmployee: (data) => api.post('/api/hr/employees', data),
    updateEmployee: (id, data) => api.put(`/api/hr/employees/${id}`, data),
    getStats: () => api.get('/api/hr/stats'),
  },

  facility: {
    getTickets: (params) => api.get('/api/maintenance', { params }),
    createTicket: (data) => api.post('/api/maintenance', data),
    updateTicket: (id, data) => api.put(`/api/maintenance/${id}`, data),
    getStats: () => api.get('/api/maintenance/stats'),
  },

  finance: {
    getReports: () => api.get('/api/finance/reports'),
    generateReport: (type, params) => api.post('/api/finance/reports/generate', { type, params }),
  },

  security: {
    getLogs: (params) => api.get('/api/security/logs', { params }),
    getStats: () => api.get('/api/security/stats'),
  },

  admin: {
    getUsers: (params) => api.get('/api/admin/users', { params }),
    updateUser: (id, data) => api.put(`/api/admin/users/${id}`, data),
    getSystemStats: () => api.get('/api/admin/system/stats'),
  },

  purchaseOrders: {
    getAll: (params) => api.get('/api/purchase-orders', { params }),
    getById: (id) => api.get(`/api/purchase-orders/${id}`),
    create: (data) => api.post('/api/purchase-orders', data),
    update: (id, data) => api.put(`/api/purchase-orders/${id}`, data),
    review: (id, data) => api.post(`/api/purchase-orders/${id}/review`, data),
    markPaid: (id) => api.post(`/api/purchase-orders/${id}/mark-paid`),
    getPendingPayment: () => api.get('/api/purchase-orders/pending-payment'),
  },

  vendors: {
    getAll: (params) => api.get('/api/vendors', { params }),
    getById: (id) => api.get(`/api/vendors/${id}`),
    create: (data) => api.post('/api/vendors', data),
    update: (id, data) => api.put(`/api/vendors/${id}`, data),
    delete: (id) => api.delete(`/api/vendors/${id}`),
  },

  documents: {
    getAll: (params) => api.get('/api/documents', { params }),
    getById: (id) => api.get(`/api/documents/${id}`),
    create: (data) => api.post('/api/documents', data),
    update: (id, data) => api.patch(`/api/documents/${id}`, data),
    sign: (id, data) => api.post(`/api/documents/${id}/sign`, data),
    delete: (id) => api.delete(`/api/documents/${id}`),
  },

  sales: {
    getOrders: (params) => api.get('/api/sales/orders', { params }),
    getOrder: (id) => api.get(`/api/sales/orders/${id}`),
    createOrder: (data) => api.post('/api/sales/orders', data),
    updateOrder: (id, data) => api.put(`/api/sales/orders/${id}`, data),
    confirmOrder: (id) => api.post(`/api/sales/orders/${id}/confirm`),
    fulfillOrder: (id) => api.post(`/api/sales/orders/${id}/fulfill`),
    cancelOrder: (id, data) => api.post(`/api/sales/orders/${id}/cancel`, data),
    recordPayment: (id, data) => api.post(`/api/sales/orders/${id}/record-payment`, data),
    generateInvoice: (id, data) => api.post(`/api/sales/orders/${id}/generate-invoice`, data),
    getStats: () => api.get('/api/sales/stats'),
    getCustomers: (params) => api.get('/api/sales/customers', { params }),
    getCustomer: (id) => api.get(`/api/sales/customers/${id}`),
    createCustomer: (data) => api.post('/api/sales/customers', data),
    updateCustomer: (id, data) => api.put(`/api/sales/customers/${id}`, data),
    deleteCustomer: (id) => api.delete(`/api/sales/customers/${id}`),
  },

  user: {
    getProfile: (userId) => api.get(`/api/user/profile/${userId}`),
    updateProfile: (userId, data) => api.put(`/api/user/profile/${userId}`, data),
    uploadProfilePicture: (userId, formData) => api.post(`/api/user/profile/${userId}/upload-picture`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
    createOrUpdateProfile: (data) => api.post('/api/user/profile', data),
  },
};

export default api;
