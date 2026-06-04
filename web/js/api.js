/**
 * Pykins API Client
 * Handles all HTTP and WebSocket communication with the backend.
 */
class PykeinsAPI {
  constructor(baseURL = '') {
    this.baseURL = baseURL;
    this.wsBaseURL = baseURL.replace(/^http/, 'ws') || `ws://${location.host}`;
    this.token = localStorage.getItem('pykins_token') || null;
    this.websockets = {};
    this.eventListeners = {};
  }

  // ─── Token Management ──────────────────────────────────────────────
  setToken(token) {
    this.token = token;
    if (token) {
      localStorage.setItem('pykins_token', token);
    } else {
      localStorage.removeItem('pykins_token');
    }
  }

  getToken() {
    return this.token;
  }

  isAuthenticated() {
    return !!this.token;
  }

  logout() {
    this.setToken(null);
    localStorage.removeItem('pykins_user');
    this.closeAllWebSockets();
  }

  // ─── HTTP Helpers ──────────────────────────────────────────────────
  _headers(extra = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...extra,
    };
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    return headers;
  }

  async _request(method, path, body = null, options = {}) {
    const url = `${this.baseURL}${path}`;
    const config = {
      method,
      headers: this._headers(options.headers),
    };
    if (body && method !== 'GET') {
      config.body = JSON.stringify(body);
    }

    try {
      const response = await fetch(url, config);

      if (response.status === 401) {
        this.logout();
        if (window.PykeinsApp) {
          window.PykeinsApp.showLogin();
        }
        throw new APIError('Session expired. Please log in again.', 401);
      }

      if (!response.ok) {
        let errorMsg = `Request failed (${response.status})`;
        try {
          const errData = await response.json();
          errorMsg = errData.detail || errData.message || errorMsg;
        } catch (_) { /* ignore parse errors */ }
        throw new APIError(errorMsg, response.status);
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        return await response.json();
      }
      return await response.text();
    } catch (err) {
      if (err instanceof APIError) throw err;
      if (err.name === 'TypeError' && err.message.includes('fetch')) {
        throw new APIError('Cannot connect to server. Is the backend running?', 0);
      }
      throw new APIError(err.message || 'Unknown error', 0);
    }
  }

  get(path)       { return this._request('GET', path); }
  post(path, body) { return this._request('POST', path, body); }
  put(path, body)  { return this._request('PUT', path, body); }
  del(path)        { return this._request('DELETE', path); }

  // ─── Auth ──────────────────────────────────────────────────────────
  async login(username, password) {
    const data = await this.post('/api/auth/login', { username, password });
    if (data.access_token || data.token) {
      this.setToken(data.access_token || data.token);
    }
    return data;
  }

  async register(username, email, password) {
    const data = await this.post('/api/auth/register', { username, email, password });
    if (data.access_token || data.token) {
      this.setToken(data.access_token || data.token);
    }
    return data;
  }

  async me() {
    return this.get('/api/auth/me');
  }

  // ─── Jobs ──────────────────────────────────────────────────────────
  async getJobs() {
    return this.get('/api/jobs');
  }

  async getJob(id) {
    return this.get(`/api/jobs/${id}`);
  }

  async createJob(jobData) {
    return this.post('/api/jobs', jobData);
  }

  async updateJob(id, jobData) {
    return this.put(`/api/jobs/${id}`, jobData);
  }

  async deleteJob(id) {
    return this.del(`/api/jobs/${id}`);
  }

  async triggerBuild(jobId) {
    return this.post(`/api/jobs/${jobId}/build`);
  }

  async getJobBuilds(jobId) {
    return this.get(`/api/jobs/${jobId}/builds`);
  }

  // ─── Builds ────────────────────────────────────────────────────────
  async getBuild(id) {
    return this.get(`/api/builds/${id}`);
  }

  async getBuildLog(id) {
    return this.get(`/api/builds/${id}/log`);
  }

  async getBuildStages(id) {
    return this.get(`/api/builds/${id}/stages`);
  }

  async abortBuild(id) {
    return this.post(`/api/builds/${id}/abort`);
  }

  // ─── Queue ─────────────────────────────────────────────────────────
  async getQueue() {
    return this.get('/api/queue');
  }

  // ─── System ────────────────────────────────────────────────────────
  async getSystemInfo() {
    return this.get('/api/system/info');
  }

  async getStats() {
    return this.get('/api/system/stats');
  }

  // ─── Secrets ───────────────────────────────────────────────────────
  async getSecrets() {
    return this.get('/api/secrets');
  }

  async getSecret(id) {
    return this.get(`/api/secrets/${id}`);
  }

  async createSecret(data) {
    return this.post('/api/secrets', data);
  }

  async updateSecret(id, data) {
    return this.put(`/api/secrets/${id}`, data);
  }

  async deleteSecret(id) {
    return this.del(`/api/secrets/${id}`);
  }

  // ─── WebSocket Management ──────────────────────────────────────────
  connectBuildLog(buildId, onMessage, onClose) {
    const wsKey = `build_log_${buildId}`;
    this.closeWebSocket(wsKey);

    const url = `${this.wsBaseURL}/ws/builds/${buildId}/log`;
    const ws = new WebSocket(url);

    ws.onopen = () => {
      console.log(`[WS] Build log connected: ${buildId}`);
      if (this.token) {
        ws.send(JSON.stringify({ type: 'auth', token: this.token }));
      }
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (onMessage) onMessage(data);
      } catch {
        if (onMessage) onMessage({ type: 'log', data: event.data });
      }
    };

    ws.onerror = (err) => {
      console.error(`[WS] Build log error:`, err);
    };

    ws.onclose = () => {
      console.log(`[WS] Build log disconnected: ${buildId}`);
      delete this.websockets[wsKey];
      if (onClose) onClose();
    };

    this.websockets[wsKey] = ws;
    return ws;
  }

  connectEvents(onEvent) {
    const wsKey = 'system_events';
    this.closeWebSocket(wsKey);

    const url = `${this.wsBaseURL}/ws/events`;
    const ws = new WebSocket(url);

    ws.onopen = () => {
      console.log('[WS] System events connected');
      if (this.token) {
        ws.send(JSON.stringify({ type: 'auth', token: this.token }));
      }
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (onEvent) onEvent(data);
        this._emitEvent(data.type || 'event', data);
      } catch {
        if (onEvent) onEvent({ type: 'raw', data: event.data });
      }
    };

    ws.onerror = (err) => {
      console.error('[WS] Events error:', err);
    };

    ws.onclose = () => {
      console.log('[WS] Events disconnected, reconnecting in 5s...');
      delete this.websockets[wsKey];
      setTimeout(() => {
        if (this.isAuthenticated()) {
          this.connectEvents(onEvent);
        }
      }, 5000);
    };

    this.websockets[wsKey] = ws;
    return ws;
  }

  closeWebSocket(key) {
    if (this.websockets[key]) {
      this.websockets[key].onclose = null;
      this.websockets[key].close();
      delete this.websockets[key];
    }
  }

  closeAllWebSockets() {
    Object.keys(this.websockets).forEach(key => this.closeWebSocket(key));
  }

  // ─── Internal Event Bus ─────────────────────────────────────────
  on(eventType, callback) {
    if (!this.eventListeners[eventType]) {
      this.eventListeners[eventType] = [];
    }
    this.eventListeners[eventType].push(callback);
  }

  off(eventType, callback) {
    if (!this.eventListeners[eventType]) return;
    this.eventListeners[eventType] = this.eventListeners[eventType].filter(cb => cb !== callback);
  }

  _emitEvent(eventType, data) {
    (this.eventListeners[eventType] || []).forEach(cb => {
      try { cb(data); } catch (e) { console.error('Event listener error:', e); }
    });
  }
}

/**
 * Custom API Error
 */
class APIError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'APIError';
    this.status = status;
  }
}

// Global singleton
window.api = new PykeinsAPI();
