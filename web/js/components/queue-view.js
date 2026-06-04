/**
 * Queue View Component
 */
window.QueueViewComponent = {
  _refreshInterval: null,

  async render() {
    const app = document.getElementById('app');
    app.innerHTML = `
      <div class="page-enter">
        <div class="section-header">
          <div>
            <h2 class="section-title" style="font-size:18px;">Build Queue</h2>
            <p class="section-subtitle">Queued and running builds</p>
          </div>
          <button class="btn btn-secondary btn-sm" onclick="QueueViewComponent.refresh()">
            <i class="fa-solid fa-arrows-rotate"></i> Refresh
          </button>
        </div>

        <!-- Running Builds -->
        <div class="mb-lg">
          <div class="section-header">
            <h3 class="section-title">Running</h3>
          </div>
          <div class="glass-card no-hover" id="running-builds" style="overflow:hidden;">
            <div class="flex-center" style="padding: 40px 0;">
              <div class="spinner"></div>
            </div>
          </div>
        </div>

        <!-- Queued Builds -->
        <div>
          <div class="section-header">
            <h3 class="section-title">Queued</h3>
          </div>
          <div class="glass-card no-hover" id="queued-builds" style="overflow:hidden;">
            <div class="flex-center" style="padding: 40px 0;">
              <div class="spinner"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    this._loadQueue();

    // Auto-refresh every 5 seconds
    this._refreshInterval = setInterval(() => this._loadQueue(), 5000);
  },

  async _loadQueue() {
    const runningContainer = document.getElementById('running-builds');
    const queuedContainer = document.getElementById('queued-builds');
    if (!runningContainer || !queuedContainer) {
      this.destroy();
      return;
    }

    try {
      const result = await window.api.getQueue();
      const items = Array.isArray(result) ? result : (result.items || result.queue || result.builds || []);

      const running = items.filter(i => (i.status || '').toLowerCase() === 'running');
      const queued = items.filter(i => (i.status || '').toLowerCase() === 'queued' || (i.status || '').toLowerCase() === 'pending');

      // Update badge
      const badge = document.getElementById('queue-badge');
      if (badge) {
        const total = running.length + queued.length;
        if (total > 0) {
          badge.style.display = '';
          badge.textContent = total;
        } else {
          badge.style.display = 'none';
        }
      }

      this._renderRunning(runningContainer, running);
      this._renderQueued(queuedContainer, queued);
    } catch {
      this._renderEmpty(runningContainer, 'running');
      this._renderEmpty(queuedContainer, 'queued');
    }
  },

  _renderRunning(container, items) {
    if (items.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="padding: 30px 20px;">
          <div style="font-size:32px;margin-bottom:8px;opacity:0.3;"><i class="fa-solid fa-check"></i></div>
          <p class="text-muted text-sm">No builds currently running</p>
        </div>
      `;
      return;
    }

    container.innerHTML = items.map((item, i) => {
      const jobName = item.job_name || item.jobName || item.name || 'Unknown';
      const buildNum = item.build_number || item.number || item.id || '?';
      const duration = this._formatDuration(item.duration || item.elapsed);
      const trigger = item.trigger || item.triggered_by || 'manual';
      const buildId = item.id || item.build_id;

      return `
        <div class="queue-item">
          <div class="queue-position" style="background:var(--running-bg);border-color:rgba(59,130,246,0.2);color:var(--running);">
            <div class="spinner" style="width:18px;height:18px;border-width:2px;"></div>
          </div>
          <div class="queue-info">
            <div class="queue-info-name truncate" title="${this._escapeAttr(jobName)}">
              ${this._escape(jobName)} 
              <span class="text-mono text-muted">#${buildNum}</span>
            </div>
            <div class="queue-info-meta">
              Running for ${duration} · Triggered by ${this._escape(trigger)}
            </div>
          </div>
          <div class="flex gap-sm">
            <a href="#/builds/${buildId}" class="btn btn-sm btn-secondary">View</a>
            <button class="btn btn-sm btn-danger" onclick="QueueViewComponent.abort('${buildId}')">Abort</button>
          </div>
        </div>
      `;
    }).join('');
  },

  _renderQueued(container, items) {
    if (items.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="padding: 30px 20px;">
          <div style="font-size:32px;margin-bottom:8px;opacity:0.3;"><i class="fa-solid fa-box-open"></i></div>
          <p class="text-muted text-sm">Queue is empty</p>
        </div>
      `;
      return;
    }

    container.innerHTML = items.map((item, i) => {
      const jobName = item.job_name || item.jobName || item.name || 'Unknown';
      const trigger = item.trigger || item.triggered_by || 'manual';
      const waitTime = this._formatWaitTime(item.queued_at || item.created_at);
      const buildId = item.id || item.build_id;

      return `
        <div class="queue-item">
          <div class="queue-position">${i + 1}</div>
          <div class="queue-info">
            <div class="queue-info-name truncate" title="${this._escapeAttr(jobName)}">${this._escape(jobName)}</div>
            <div class="queue-info-meta">
              Waiting ${waitTime} · Triggered by ${this._escape(trigger)}
            </div>
          </div>
          <button class="btn btn-sm btn-danger" onclick="QueueViewComponent.cancel('${buildId}')">Cancel</button>
        </div>
      `;
    }).join('');
  },

  _renderEmpty(container, type) {
    const icon = type === 'running' ? '<i class="fa-solid fa-check"></i>' : '<i class="fa-solid fa-box-open"></i>';
    const msg = type === 'running' ? 'No builds currently running' : 'Queue is empty';
    container.innerHTML = `
      <div class="empty-state" style="padding: 30px 20px;">
        <div style="font-size:32px;margin-bottom:8px;opacity:0.3;">${icon}</div>
        <p class="text-muted text-sm">${msg}</p>
      </div>
    `;
  },

  async abort(buildId) {
    if (!confirm('Abort this build?')) return;
    try {
      await window.api.abortBuild(buildId);
      window.PykeinsApp.toast('Build aborted', 'warning');
      this._loadQueue();
    } catch (err) {
      window.PykeinsApp.toast(err.message, 'error');
    }
  },

  async cancel(buildId) {
    if (!confirm('Cancel this queued build?')) return;
    try {
      await window.api.abortBuild(buildId);
      window.PykeinsApp.toast('Build cancelled', 'success');
      this._loadQueue();
    } catch (err) {
      window.PykeinsApp.toast(err.message, 'error');
    }
  },

  refresh() {
    this._loadQueue();
    window.PykeinsApp.toast('Queue refreshed', 'info');
  },

  destroy() {
    if (this._refreshInterval) {
      clearInterval(this._refreshInterval);
      this._refreshInterval = null;
    }
  },

  _formatDuration(seconds) {
    if (!seconds && seconds !== 0) return '0s';
    if (typeof seconds === 'string') seconds = parseFloat(seconds);
    if (isNaN(seconds)) return '0s';
    if (seconds < 60) return `${Math.round(seconds)}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
    return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  },

  _formatWaitTime(iso) {
    if (!iso) return 'unknown';
    try {
      const d = new Date(iso);
      const now = new Date();
      const diffMs = now - d;
      const diffSec = Math.floor(diffMs / 1000);
      if (diffSec < 60) return `${diffSec}s`;
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin}m`;
      const diffHr = Math.floor(diffMin / 60);
      return `${diffHr}h ${diffMin % 60}m`;
    } catch { return 'unknown'; }
  },

  _escape(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  },

  _escapeAttr(str) {
    return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
};
