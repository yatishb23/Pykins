/**
 * Dashboard Overview Component
 */
window.DashboardComponent = {
  async render() {
    const app = document.getElementById('app');
    app.innerHTML = `
      <div class="page-enter">
        <!-- Stats Cards -->
        <div class="stats-grid" id="stats-grid">
          ${this._renderStatsSkeleton()}
        </div>

        <div class="grid-2">
          <!-- Recent Builds -->
          <div>
            <div class="section-header">
              <div>
                <h2 class="section-title">Recent Builds</h2>
                <p class="section-subtitle">Latest build activity across all jobs</p>
              </div>
              <a href="#/jobs" class="btn btn-ghost btn-sm">View All →</a>
            </div>
            <div class="glass-card no-hover" id="recent-builds" style="padding:0; overflow:hidden;">
              <div class="flex-center" style="padding: 60px 0;">
                <div class="spinner"></div>
              </div>
            </div>
          </div>

          <!-- Quick Actions & System -->
          <div>
            <div class="section-header">
              <div>
                <h2 class="section-title">Quick Actions</h2>
                <p class="section-subtitle">Common tasks and system status</p>
              </div>
            </div>

            <!-- Quick Action Buttons -->
            <div class="glass-card no-hover" style="padding: var(--space-lg); margin-bottom: var(--space-lg);">
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-md);">
                <button class="btn btn-primary w-full" onclick="DashboardComponent.createJob()">
                  <i class="fa-solid fa-plus"></i> New Job
                </button>
                <a href="#/queue" class="btn btn-secondary w-full">
                  <i class="fa-solid fa-hourglass-half"></i> View Queue
                </a>
              </div>
            </div>

            <!-- System Health -->
            <div class="section-header">
              <div>
                <h2 class="section-title">System Health</h2>
                <p class="section-subtitle">Server status and resources</p>
              </div>
            </div>
            <div class="glass-card no-hover" id="system-health" style="padding: var(--space-lg);">
              <div class="flex-center" style="padding: 30px 0;">
                <div class="spinner"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Load data
    this._loadStats();
    this._loadRecentBuilds();
    this._loadSystemHealth();
  },

  _renderStatsSkeleton() {
    return `
      <div class="stat-card glass-card glow-blue">
        <div class="stat-card-icon blue"><i class="fa-solid fa-box"></i></div>
        <div class="skeleton" style="width:60px;height:32px;margin-bottom:8px;"></div>
        <div class="skeleton" style="width:80px;height:16px;"></div>
      </div>
      <div class="stat-card glass-card glow-cyan">
        <div class="stat-card-icon cyan"><i class="fa-solid fa-arrows-rotate"></i></div>
        <div class="skeleton" style="width:40px;height:32px;margin-bottom:8px;"></div>
        <div class="skeleton" style="width:100px;height:16px;"></div>
      </div>
      <div class="stat-card glass-card glow-green">
        <div class="stat-card-icon green"><i class="fa-solid fa-check"></i></div>
        <div class="skeleton" style="width:50px;height:32px;margin-bottom:8px;"></div>
        <div class="skeleton" style="width:90px;height:16px;"></div>
      </div>
      <div class="stat-card glass-card glow-amber">
        <div class="stat-card-icon amber"><i class="fa-solid fa-hourglass-half"></i></div>
        <div class="skeleton" style="width:30px;height:32px;margin-bottom:8px;"></div>
        <div class="skeleton" style="width:95px;height:16px;"></div>
      </div>
    `;
  },

  async _loadStats() {
    const grid = document.getElementById('stats-grid');
    if (!grid) return;

    try {
      const stats = await window.api.getStats();
      const totalJobs = stats.total_jobs ?? stats.totalJobs ?? 0;
      const runningBuilds = stats.running_builds ?? stats.runningBuilds ?? 0;
      const successRate = stats.success_rate ?? stats.successRate ?? 0;
      const queueDepth = stats.queue_depth ?? stats.queueDepth ?? 0;

      grid.innerHTML = `
        <div class="stat-card glass-card glow-blue">
          <div class="stat-card-icon blue"><i class="fa-solid fa-box"></i></div>
          <div class="stat-card-value">${totalJobs}</div>
          <div class="stat-card-label">Total Jobs</div>
        </div>
        <div class="stat-card glass-card glow-cyan">
          <div class="stat-card-icon cyan"><i class="fa-solid fa-arrows-rotate"></i></div>
          <div class="stat-card-value">${runningBuilds}</div>
          <div class="stat-card-label">Running Builds</div>
          ${runningBuilds > 0 ? '<div class="stat-card-trend up">● Live</div>' : ''}
        </div>
        <div class="stat-card glass-card glow-green">
          <div class="stat-card-icon green"><i class="fa-solid fa-check"></i></div>
          <div class="stat-card-value">${Math.round(successRate)}%</div>
          <div class="stat-card-label">Success Rate</div>
        </div>
        <div class="stat-card glass-card glow-amber">
          <div class="stat-card-icon amber"><i class="fa-solid fa-hourglass-half"></i></div>
          <div class="stat-card-value">${queueDepth}</div>
          <div class="stat-card-label">Queue Depth</div>
        </div>
      `;
    } catch (err) {
      grid.innerHTML = `
        <div class="stat-card glass-card glow-blue">
          <div class="stat-card-icon blue"><i class="fa-solid fa-box"></i></div>
          <div class="stat-card-value">—</div>
          <div class="stat-card-label">Total Jobs</div>
        </div>
        <div class="stat-card glass-card glow-cyan">
          <div class="stat-card-icon cyan"><i class="fa-solid fa-arrows-rotate"></i></div>
          <div class="stat-card-value">—</div>
          <div class="stat-card-label">Running Builds</div>
        </div>
        <div class="stat-card glass-card glow-green">
          <div class="stat-card-icon green"><i class="fa-solid fa-check"></i></div>
          <div class="stat-card-value">—</div>
          <div class="stat-card-label">Success Rate</div>
        </div>
        <div class="stat-card glass-card glow-amber">
          <div class="stat-card-icon amber"><i class="fa-solid fa-hourglass-half"></i></div>
          <div class="stat-card-value">—</div>
          <div class="stat-card-label">Queue Depth</div>
        </div>
      `;
    }
  },

  async _loadRecentBuilds() {
    const container = document.getElementById('recent-builds');
    if (!container) return;

    try {
      const jobs = await window.api.getJobs();
      const jobList = Array.isArray(jobs) ? jobs : (jobs.jobs || []);

      // Gather recent builds from all jobs
      let allBuilds = [];
      for (const job of jobList.slice(0, 20)) {
        try {
          const builds = await window.api.getJobBuilds(job.id);
          const buildList = Array.isArray(builds) ? builds : (builds.builds || []);
          buildList.forEach(b => { b._jobName = job.name; b._jobId = job.id; });
          allBuilds = allBuilds.concat(buildList);
        } catch { /* skip */ }
      }

      // Sort by start_time descending and take top 10
      allBuilds.sort((a, b) => {
        const ta = new Date(a.start_time || a.startTime || a.created_at || 0);
        const tb = new Date(b.start_time || b.startTime || b.created_at || 0);
        return tb - ta;
      });
      allBuilds = allBuilds.slice(0, 10);

      if (allBuilds.length === 0) {
        container.innerHTML = `
          <div class="empty-state" style="padding: 40px 20px;">
            <div class="empty-state-icon"><i class="fa-solid fa-rocket"></i></div>
            <h3 class="empty-state-title">No builds yet</h3>
            <p class="empty-state-desc">Create a job and trigger your first build to see activity here.</p>
          </div>
        `;
        return;
      }

      container.innerHTML = `
        <div class="timeline" style="padding: var(--space-lg);">
          ${allBuilds.map(build => this._renderTimelineItem(build)).join('')}
        </div>
      `;
    } catch {
      container.innerHTML = `
        <div class="empty-state" style="padding: 40px 20px;">
          <div class="empty-state-icon"><i class="fa-solid fa-rocket"></i></div>
          <h3 class="empty-state-title">No builds yet</h3>
          <p class="empty-state-desc">Create a job and trigger your first build to see activity here.</p>
        </div>
      `;
    }
  },

  _renderTimelineItem(build) {
    const status = (build.status || 'unknown').toLowerCase();
    const jobName = build._jobName || 'Unknown Job';
    const buildNum = build.build_number || build.number || build.id || '?';
    const duration = this._formatDuration(build.duration);
    const time = this._formatTime(build.start_time || build.startTime || build.created_at);
    const buildId = build.id;

    return `
      <div class="timeline-item">
        <div class="timeline-dot ${status}"></div>
        <div class="timeline-content clickable" onclick="router.navigate('/builds/${buildId}')">
          <div class="timeline-header">
            <span class="timeline-title truncate" style="flex: 1; margin-right: 12px;" title="${this._escape(jobName)} #${buildNum}">${this._escape(jobName)} #${buildNum}</span>
            <span class="badge badge-${status}">
              <span class="badge-dot"></span>
              ${status}
            </span>
          </div>
          <div class="timeline-meta">
            <span><i class="fa-regular fa-clock"></i> ${duration}</span>
            <span><i class="fa-regular fa-calendar-days"></i> ${time}</span>
          </div>
        </div>
      </div>
    `;
  },

  async _loadSystemHealth() {
    const container = document.getElementById('system-health');
    if (!container) return;

    try {
      const info = await window.api.getSystemInfo();
      const version = info.version || '—';
      const uptime = info.uptime || '—';
      const workers = info.workers ?? info.max_workers ?? '—';
      const pyVersion = info.python_version || info.pythonVersion || '—';

      container.innerHTML = `
        <div style="display: grid; gap: var(--space-md);">
          <div class="flex-between" style="padding: 8px 0; border-bottom: 1px solid var(--border-subtle);">
            <span class="text-sm text-muted">Status</span>
            <span class="badge badge-success"><span class="badge-dot"></span> Online</span>
          </div>
          <div class="flex-between" style="padding: 8px 0; border-bottom: 1px solid var(--border-subtle);">
            <span class="text-sm text-muted">Version</span>
            <span class="text-sm text-mono">${this._escape(String(version))}</span>
          </div>
          <div class="flex-between" style="padding: 8px 0; border-bottom: 1px solid var(--border-subtle);">
            <span class="text-sm text-muted">Uptime</span>
            <span class="text-sm">${this._escape(String(uptime))}</span>
          </div>
          <div class="flex-between" style="padding: 8px 0; border-bottom: 1px solid var(--border-subtle);">
            <span class="text-sm text-muted">Workers</span>
            <span class="text-sm">${workers}</span>
          </div>
          <div class="flex-between" style="padding: 8px 0;">
            <span class="text-sm text-muted">Python</span>
            <span class="text-sm text-mono">${this._escape(String(pyVersion))}</span>
          </div>
        </div>
      `;
    } catch {
      container.innerHTML = `
        <div style="display: grid; gap: var(--space-md);">
          <div class="flex-between" style="padding: 8px 0;">
            <span class="text-sm text-muted">Status</span>
            <span class="badge badge-unknown"><span class="badge-dot"></span> Unavailable</span>
          </div>
          <p class="text-sm text-muted" style="margin-top: 8px;">Cannot reach the Pykins server. Make sure it's running.</p>
        </div>
      `;
    }
  },

  createJob() {
    window.router.navigate('/jobs');
    setTimeout(() => {
      if (window.JobListComponent && window.JobListComponent.openCreateModal) {
        window.JobListComponent.openCreateModal();
      }
    }, 200);
  },

  _formatDuration(seconds) {
    if (!seconds && seconds !== 0) return '—';
    if (typeof seconds === 'string') {
      if (seconds.includes('s') || seconds.includes('m')) return seconds;
      seconds = parseFloat(seconds);
    }
    if (seconds < 60) return `${Math.round(seconds)}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
    return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  },

  _formatTime(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      const now = new Date();
      const diffMs = now - d;
      const diffMin = Math.floor(diffMs / 60000);
      if (diffMin < 1) return 'just now';
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHr = Math.floor(diffMin / 60);
      if (diffHr < 24) return `${diffHr}h ago`;
      const diffDay = Math.floor(diffHr / 24);
      if (diffDay < 7) return `${diffDay}d ago`;
      return d.toLocaleDateString();
    } catch { return '—'; }
  },

  _escape(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
};
