/**
 * Build Console Component
 * Build detail view with stage sidebar and live log streaming.
 */
window.BuildConsoleComponent = {
  _build: null,
  _stages: [],
  _logLines: [],
  _ws: null,
  _following: true,
  _destroyed: false,

  async render(params) {
    const app = document.getElementById('app');
    const buildId = params.id;
    this._destroyed = false;
    this._logLines = [];
    this._following = true;

    app.innerHTML = `
      <div class="page-enter">
        <div class="flex-center" style="padding: 80px 0;">
          <div class="spinner spinner-lg"></div>
        </div>
      </div>
    `;

    try {
      const build = await window.api.getBuild(buildId);
      this._build = build;

      let stages = [];
      try {
        const result = await window.api.getBuildStages(buildId);
        stages = Array.isArray(result) ? result : (result.stages || []);
      } catch { /* no stages */ }
      this._stages = stages;

      this._renderBuildPage(build, stages);
      this._loadLog(buildId);

      // Connect WebSocket for live streaming if build is running
      const status = (build.status || '').toLowerCase();
      if (status === 'running' || status === 'queued') {
        this._connectWS(buildId);
      }
    } catch (err) {
      app.innerHTML = `
        <div class="empty-state page-enter">
          <div class="empty-state-icon"><i class="fa-solid fa-circle-xmark"></i></div>
          <h2 class="empty-state-title">Build Not Found</h2>
          <p class="empty-state-desc">${this._escape(err.message)}</p>
          <a href="#/jobs" class="btn btn-primary">← Back to Jobs</a>
        </div>
      `;
    }
  },

  _renderBuildPage(build, stages) {
    const app = document.getElementById('app');
    const status = (build.status || 'unknown').toLowerCase();
    const jobName = build.job_name || build.jobName || 'Job';
    const buildNum = build.build_number || build.number || build.id || '?';
    const duration = this._formatDuration(build.duration);
    const trigger = build.trigger || build.triggered_by || 'manual';
    const commitSha = build.commit_sha || build.commitSha || build.commit || '';
    const startTime = this._formatTimeAbsolute(build.start_time || build.startTime || build.created_at);
    const jobId = build.job_id || build.jobId || '';

    // Update topbar
    const topbarTitle = document.getElementById('topbar-title');
    if (topbarTitle) topbarTitle.textContent = `${jobName} #${buildNum}`;

    app.innerHTML = `
      <div class="page-enter">
        <!-- Back Link -->
        <a href="#/jobs/${jobId}" style="display:inline-flex;align-items:center;gap:6px;margin-bottom:var(--space-lg);font-size:14px;color:var(--text-muted);">
          ← Back to Job
        </a>

        <!-- Build Header Card -->
        <div class="glass-card no-hover build-header" style="margin-bottom:var(--space-xl);">
          <div class="build-header-info" style="min-width: 0;">
            <div class="build-header-title truncate" title="${this._escapeAttr(jobName)} #${buildNum}">
              ${this._escape(jobName)} 
              <span class="text-mono" style="color:var(--text-muted);font-weight:400;">#${buildNum}</span>
            </div>
            <div class="build-header-meta">
              <span class="build-header-meta-item">
                <span class="badge badge-${status}"><span class="badge-dot"></span>${status}</span>
              </span>
              <span class="build-header-meta-item"><i class="fa-regular fa-clock"></i> ${duration}</span>
              <span class="build-header-meta-item"><i class="fa-regular fa-calendar"></i> ${startTime}</span>
              <span class="build-header-meta-item" style="text-transform:capitalize;"><i class="fa-solid fa-wrench"></i> ${this._escape(trigger)}</span>
              ${commitSha ? `<span class="build-header-meta-item text-mono" style="font-size:12px;"><i class="fa-solid fa-code-commit"></i> ${this._escape(commitSha.substring(0, 8))}</span>` : ''}
            </div>
          </div>
          ${status === 'running' ? `
            <button class="btn btn-danger" onclick="BuildConsoleComponent.abortBuild()">
              <i class="fa-solid fa-stop"></i> Abort
            </button>
          ` : ''}
        </div>

        <!-- Pipeline Stages Visualization -->
        ${stages.length > 0 ? `
          <div class="glass-card no-hover" style="padding: var(--space-lg); margin-bottom: var(--space-xl); overflow-x: auto;">
            <div class="text-sm text-muted mb-md" style="font-weight:600;">Pipeline Stages</div>
            <div class="pipeline-stages">
              ${stages.map((s, i) => this._renderPipelineStage(s, i, stages.length)).join('')}
            </div>
          </div>
        ` : ''}

        <!-- Console & Stages Layout -->
        <div class="${stages.length > 0 ? 'build-layout' : ''}" id="build-layout">
          ${stages.length > 0 ? `
            <!-- Stage Sidebar -->
            <div class="stage-sidebar">
              <div class="glass-card no-hover" style="padding: var(--space-md); overflow:hidden;">
                <div class="text-sm text-muted" style="font-weight:600;padding:var(--space-sm) var(--space-md);margin-bottom:var(--space-sm);">STAGES</div>
                <ul class="stage-list">
                  ${stages.map((s, i) => this._renderStageItem(s, i)).join('')}
                </ul>
              </div>
            </div>
          ` : ''}

          <!-- Console Log -->
          <div>
            <div class="console-container" id="console-container">
              <div class="console-toolbar">
                <span class="console-toolbar-title">Build Output</span>
                <div class="console-toolbar-actions">
                  <button class="btn btn-ghost btn-sm follow-toggle" id="follow-toggle" onclick="BuildConsoleComponent.toggleFollow()">
                    <span class="follow-toggle-indicator ${this._following ? 'active' : ''}" id="follow-indicator"></span>
                    Follow
                  </button>
                  <button class="btn btn-ghost btn-sm" onclick="BuildConsoleComponent.copyLog()">
                    <i class="fa-regular fa-copy"></i> Copy
                  </button>
                </div>
              </div>
              <div class="console-body" id="console-body">
                <div class="flex-center" style="padding: 40px 0; color: var(--text-dim);">
                  Loading log...
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  _renderPipelineStage(stage, index, total) {
    const status = (stage.status || 'unknown').toLowerCase();
    const name = stage.name || `Stage ${index + 1}`;
    const duration = this._formatDuration(stage.duration);
    const icon = this._stageIcon(status);
    const connector = index < total - 1 ?
      `<div class="pipeline-stage-connector ${status}"></div>` : '';

    return `
      <div class="pipeline-stage">
        <div class="pipeline-stage-node ${status}">
          <span class="pipeline-stage-icon">${icon}</span>
          <span class="pipeline-stage-name">${this._escape(name)}</span>
          <span class="pipeline-stage-duration">${duration}</span>
        </div>
        ${connector}
      </div>
    `;
  },

  _renderStageItem(stage, index) {
    const status = (stage.status || 'unknown').toLowerCase();
    const name = stage.name || `Stage ${index + 1}`;
    const duration = this._formatDuration(stage.duration);
    const icon = this._stageIcon(status);

    return `
      <li class="stage-item ${index === 0 ? 'active' : ''}" onclick="BuildConsoleComponent.selectStage(${index})">
        <span class="stage-item-icon">${icon}</span>
        <div class="stage-item-info">
          <div class="stage-item-name">${this._escape(name)}</div>
          <div class="stage-item-time">${duration}</div>
        </div>
      </li>
    `;
  },

  _stageIcon(status) {
    switch (status) {
      case 'success':  return '<i class="fa-solid fa-circle-check" style="color:var(--success);"></i>';
      case 'failure':  return '<i class="fa-solid fa-circle-xmark" style="color:var(--failure);"></i>';
      case 'running':  return '<i class="fa-solid fa-circle-notch fa-spin" style="color:var(--running);"></i>';
      case 'queued':   return '<i class="fa-solid fa-hourglass-half" style="color:var(--warning);"></i>';
      case 'skipped':  return '<i class="fa-solid fa-forward-step" style="color:var(--text-muted);"></i>';
      case 'aborted':  return '<i class="fa-solid fa-ban" style="color:var(--text-muted);"></i>';
      default:         return '<i class="fa-regular fa-circle" style="color:var(--text-muted);"></i>';
    }
  },

  selectStage(index) {
    document.querySelectorAll('.stage-item').forEach((el, i) => {
      el.classList.toggle('active', i === index);
    });
  },

  async _loadLog(buildId) {
    const body = document.getElementById('console-body');
    if (!body) return;

    try {
      const log = await window.api.getBuildLog(buildId);
      const text = typeof log === 'string' ? log : (log.log || log.output || '');

      if (!text) {
        body.innerHTML = `<div style="padding: 8px; color: var(--text-dim);">No output yet...</div>`;
        return;
      }

      const lines = text.split('\n');
      this._logLines = lines;
      this._renderLogLines(lines);
    } catch {
      body.innerHTML = `<div style="padding: 8px; color: var(--text-dim);">No output available.</div>`;
    }
  },

  _renderLogLines(lines) {
    const body = document.getElementById('console-body');
    if (!body) return;

    body.innerHTML = lines.map((line, i) => `
      <div class="console-line">
        <span class="console-line-number">${i + 1}</span>
        <span class="console-line-content">${this._parseAnsi(line)}</span>
      </div>
    `).join('');

    if (this._following) {
      body.scrollTop = body.scrollHeight;
    }
  },

  _appendLogLine(text) {
    const body = document.getElementById('console-body');
    if (!body || this._destroyed) return;

    const lines = text.split('\n');
    lines.forEach(line => {
      this._logLines.push(line);
      const lineNum = this._logLines.length;
      const div = document.createElement('div');
      div.className = 'console-line';
      div.innerHTML = `
        <span class="console-line-number">${lineNum}</span>
        <span class="console-line-content">${this._parseAnsi(line)}</span>
      `;
      body.appendChild(div);
    });

    if (this._following) {
      body.scrollTop = body.scrollHeight;
    }
  },

  _parseAnsi(text) {
    // Escape HTML first
    let escaped = this._escape(text);

    // Parse ANSI codes
    const ansiMap = {
      '0':  '</span>',
      '1':  '<span class="ansi-bold">',
      '2':  '<span class="ansi-dim">',
      '31': '<span class="ansi-red">',
      '32': '<span class="ansi-green">',
      '33': '<span class="ansi-yellow">',
      '34': '<span class="ansi-blue">',
      '35': '<span class="ansi-magenta">',
      '36': '<span class="ansi-cyan">',
      '37': '<span class="ansi-white">',
      '91': '<span class="ansi-red">',
      '92': '<span class="ansi-green">',
      '93': '<span class="ansi-yellow">',
      '94': '<span class="ansi-blue">',
      '95': '<span class="ansi-magenta">',
      '96': '<span class="ansi-cyan">',
    };

    // Replace \e[...m or \033[...m sequences
    escaped = escaped.replace(/\x1b\[([0-9;]+)m/g, (_, codes) => {
      return codes.split(';').map(c => ansiMap[c] || '').join('');
    });

    // Also handle escaped versions that come through as text
    escaped = escaped.replace(/\\033\[([0-9;]+)m/g, (_, codes) => {
      return codes.split(';').map(c => ansiMap[c] || '').join('');
    });

    // Apply some heuristic highlighting for common patterns
    // Timestamps like [2024-01-15 10:30:45]
    escaped = escaped.replace(/(\[\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\])/g, '<span class="ansi-dim">$1</span>');
    // ERROR/FAIL keywords
    escaped = escaped.replace(/\b(ERROR|FAIL|FAILED|FATAL)\b/g, '<span class="ansi-red ansi-bold">$1</span>');
    // SUCCESS/PASS keywords
    escaped = escaped.replace(/\b(SUCCESS|PASS|PASSED|OK)\b/g, '<span class="ansi-green ansi-bold">$1</span>');
    // WARNING keywords
    escaped = escaped.replace(/\b(WARNING|WARN)\b/g, '<span class="ansi-yellow ansi-bold">$1</span>');
    // INFO keyword
    escaped = escaped.replace(/\b(INFO)\b/g, '<span class="ansi-blue">$1</span>');
    // Stage headers (=== ... ===)
    escaped = escaped.replace(/(={3,}.*={3,})/g, '<span class="ansi-cyan ansi-bold">$1</span>');

    return escaped;
  },

  _connectWS(buildId) {
    this._ws = window.api.connectBuildLog(
      buildId,
      (data) => {
        if (this._destroyed) return;
        if (data.type === 'log' || data.data) {
          this._appendLogLine(data.data || data.line || data.message || '');
        }
        if (data.type === 'status' || data.status) {
          // Build finished — refresh
          const s = data.status || '';
          if (s === 'success' || s === 'failure' || s === 'aborted') {
            this.render({ id: buildId });
          }
        }
      },
      () => {
        // Connection closed
        if (!this._destroyed) {
          this._appendLogLine('\n--- Stream ended ---');
        }
      }
    );
  },

  toggleFollow() {
    this._following = !this._following;
    const indicator = document.getElementById('follow-indicator');
    if (indicator) {
      indicator.classList.toggle('active', this._following);
    }
    if (this._following) {
      const body = document.getElementById('console-body');
      if (body) body.scrollTop = body.scrollHeight;
    }
  },

  copyLog() {
    const text = this._logLines.join('\n');
    navigator.clipboard.writeText(text).then(() => {
      window.PykeinsApp.toast('Log copied to clipboard', 'success');
    }).catch(() => {
      window.PykeinsApp.toast('Failed to copy log', 'error');
    });
  },

  async abortBuild() {
    if (!this._build) return;
    if (!confirm('Abort this build?')) return;
    try {
      await window.api.abortBuild(this._build.id);
      window.PykeinsApp.toast('Build aborted', 'warning');
      this.render({ id: this._build.id });
    } catch (err) {
      window.PykeinsApp.toast(err.message, 'error');
    }
  },

  destroy() {
    this._destroyed = true;
    if (this._ws) {
      const buildId = this._build?.id;
      if (buildId) {
        window.api.closeWebSocket(`build_log_${buildId}`);
      }
      this._ws = null;
    }
  },

  _formatDuration(seconds) {
    if (!seconds && seconds !== 0) return '—';
    if (typeof seconds === 'string') {
      if (seconds.includes('s') || seconds.includes('m')) return seconds;
      seconds = parseFloat(seconds);
    }
    if (isNaN(seconds)) return '—';
    if (seconds < 60) return `${Math.round(seconds)}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
    return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  },

  _formatTimeAbsolute(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      return d.toLocaleString();
    } catch { return '—'; }
  },

  _escape(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  },

  _escapeAttr(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
};
