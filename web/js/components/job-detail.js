/**
 * Job Detail Component
 */
window.JobDetailComponent = {
  _job: null,
  _builds: [],

  async render(params) {
    const app = document.getElementById('app');
    const jobId = params.id;

    app.innerHTML = `
      <div class="page-enter">
        <div class="flex-center" style="padding: 80px 0;">
          <div class="spinner spinner-lg"></div>
        </div>
      </div>
    `;

    try {
      const job = await window.api.getJob(jobId);
      this._job = job;

      let builds = [];
      try {
        const result = await window.api.getJobBuilds(jobId);
        builds = Array.isArray(result) ? result : (result.builds || []);
      } catch { /* no builds yet */ }
      this._builds = builds;

      this._renderDetail(job, builds);
    } catch (err) {
      app.innerHTML = `
        <div class="empty-state page-enter">
          <div class="empty-state-icon"><i class="fa-solid fa-circle-xmark"></i></div>
          <h2 class="empty-state-title">Job Not Found</h2>
          <p class="empty-state-desc">${this._escape(err.message)}</p>
          <a href="#/jobs" class="btn btn-primary">← Back to Jobs</a>
        </div>
      `;
    }
  },

  _renderDetail(job, builds) {
    const app = document.getElementById('app');
    const status = (job.last_build_status || job.lastBuildStatus || job.status || 'unknown').toLowerCase();
    const name = job.name || 'Untitled Job';
    const desc = job.description || '';
    const pipeline = job.pipeline || job.pipeline_yaml || '';
    const scmUrl = job.scm_url || job.scmUrl || '';
    const branch = job.branch || 'main';

    // Update topbar
    const topbarTitle = document.getElementById('topbar-title');
    if (topbarTitle) topbarTitle.textContent = name;

    // Sort builds newest first
    builds.sort((a, b) => {
      const ta = new Date(a.start_time || a.startTime || a.created_at || 0);
      const tb = new Date(b.start_time || b.startTime || b.created_at || 0);
      return tb - ta;
    });

    app.innerHTML = `
      <div class="page-enter">
        <!-- Back Link -->
        <a href="#/jobs" style="display:inline-flex;align-items:center;gap:6px;margin-bottom:var(--space-lg);font-size:14px;color:var(--text-muted);">
          ← Back to Jobs
        </a>

        <!-- Job Header Card -->
        <div class="glass-card no-hover" style="padding: var(--space-xl); margin-bottom: var(--space-xl);">
          <div class="flex-between" style="flex-wrap:wrap;gap:var(--space-md);">
            <div style="min-width: 0; flex: 1; margin-right: var(--space-md);">
              <div style="display:flex;align-items:center;gap:var(--space-md);margin-bottom:var(--space-sm);">
                <h1 class="truncate" style="font-size:24px;font-weight:800;letter-spacing:-0.5px;" title="${this._escapeAttr(name)}">${this._escape(name)}</h1>
                <span class="badge badge-${status}"><span class="badge-dot"></span>${status}</span>
              </div>
              ${desc ? `<p class="text-muted truncate-multiline" style="font-size:14px;" title="${this._escapeAttr(desc)}">${this._escape(desc)}</p>` : ''}
              ${scmUrl ? `<p class="text-sm text-muted mt-sm text-mono truncate" style="opacity:0.7;" title="${this._escapeAttr(scmUrl)}"><i class="fa-solid fa-folder-open"></i> ${this._escape(scmUrl)} · ${this._escape(branch)}</p>` : ''}
            </div>
            <div class="flex gap-md">
              <button class="btn btn-primary" onclick="JobDetailComponent.triggerBuild()">
                <i class="fa-solid fa-play"></i> Build Now
              </button>
              <button class="btn btn-secondary" onclick="JobDetailComponent.openEditModal()">
                <i class="fa-solid fa-pen"></i> Edit
              </button>
            </div>
          </div>
        </div>

        <div class="grid-2">
          <!-- Build History -->
          <div>
            <div class="section-header">
              <h2 class="section-title">Build History</h2>
              <span class="text-sm text-muted">${builds.length} build${builds.length !== 1 ? 's' : ''}</span>
            </div>

            ${builds.length > 0 ? `
              <!-- Build Trend -->
              <div class="glass-card no-hover" style="padding: var(--space-md) var(--space-lg); margin-bottom: var(--space-lg);">
                <div class="text-sm text-muted mb-md" style="font-weight:600;">Build Trend (Last ${Math.min(builds.length, 20)})</div>
                <div class="build-trend">
                  ${this._renderBuildTrend(builds.slice(0, 20))}
                </div>
              </div>

              <!-- Build Table -->
              <div class="glass-card no-hover" style="overflow:hidden;">
                <div class="table-responsive">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Status</th>
                        <th>Duration</th>
                        <th>Trigger</th>
                        <th>Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${builds.map(b => this._renderBuildRow(b)).join('')}
                    </tbody>
                  </table>
                </div>
              </div>
            ` : `
              <div class="glass-card no-hover">
                <div class="empty-state" style="padding: 40px;">
                  <div class="empty-state-icon"><i class="fa-solid fa-hammer"></i></div>
                  <h3 class="empty-state-title">No builds yet</h3>
                  <p class="empty-state-desc">Click "Build Now" to trigger the first build.</p>
                </div>
              </div>
            `}
          </div>

          <!-- Pipeline Config -->
          <div>
            <div class="section-header">
              <h2 class="section-title">Pipeline Configuration</h2>
            </div>
            <div class="glass-card no-hover" style="overflow:hidden;">
              ${pipeline ? `
                <div class="console-container" style="border:none;border-radius:0;">
                  <div class="console-toolbar">
                    <span class="console-toolbar-title">Pipeline YAML</span>
                    <button class="btn btn-ghost btn-sm" onclick="JobDetailComponent.copyPipeline()"><i class="fa-solid fa-copy"></i> Copy</button>
                  </div>
                  <div class="console-body" style="max-height:400px; overflow-x: auto;">
                    <pre style="margin:0;color:var(--text-secondary);font-size:13px;line-height:1.7;white-space:pre-wrap;word-break:break-all;">${this._highlightYaml(pipeline)}</pre>
                  </div>
                </div>
              ` : `
                <div class="empty-state" style="padding: 40px;">
                  <div class="empty-state-icon"><i class="fa-solid fa-file-code"></i></div>
                  <h3 class="empty-state-title">No pipeline defined</h3>
                  <p class="empty-state-desc">Edit this job to add a pipeline configuration.</p>
                </div>
              `}
            </div>
          </div>
        </div>
      </div>
    `;
  },

  _renderBuildTrend(builds) {
    const reversed = [...builds].reverse();
    const maxDuration = Math.max(...reversed.map(b => {
      const d = b.duration || 0;
      return typeof d === 'number' ? d : parseFloat(d) || 1;
    }), 1);

    return reversed.map(b => {
      const status = (b.status || 'unknown').toLowerCase();
      const dur = typeof b.duration === 'number' ? b.duration : (parseFloat(b.duration) || 1);
      const heightPct = Math.max(10, (dur / maxDuration) * 100);
      const num = b.build_number || b.number || b.id;
      return `<div class="build-trend-bar ${status}" style="height:${heightPct}%;" title="#${num}: ${status} (${Math.round(dur)}s)"></div>`;
    }).join('');
  },

  _renderBuildRow(build) {
    const status = (build.status || 'unknown').toLowerCase();
    const num = build.build_number || build.number || build.id || '?';
    const duration = this._formatDuration(build.duration);
    const trigger = build.trigger || build.triggered_by || 'manual';
    const time = this._formatTime(build.start_time || build.startTime || build.created_at);
    const buildId = build.id;

    return `
      <tr class="clickable" onclick="router.navigate('/builds/${buildId}')">
        <td style="font-weight:600;font-family:var(--font-mono);">#${num}</td>
        <td>
          <span class="badge badge-${status}">
            <span class="badge-dot"></span>
            ${status}
          </span>
        </td>
        <td class="text-muted">${duration}</td>
        <td class="text-muted" style="text-transform:capitalize;">${this._escape(trigger)}</td>
        <td class="text-muted">${time}</td>
      </tr>
    `;
  },

  async triggerBuild() {
    if (!this._job) return;
    
    // Disable button to prevent double-click race condition
    const btn = document.querySelector('button[onclick="JobDetailComponent.triggerBuild()"]');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span> Starting...';
    }
    
    try {
      await window.api.triggerBuild(this._job.id);
      window.PykeinsApp.toast(`Build triggered for ${this._job.name}`, 'success');
      // Reload
      this.render({ id: this._job.id });
    } catch (err) {
      window.PykeinsApp.toast(err.message, 'error');
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-play"></i> Build Now';
      }
    }
  },

  openEditModal() {
    if (!this._job) return;
    const job = this._job;
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-overlay" onclick="JobDetailComponent.closeModal(event)">
        <div class="modal" onclick="event.stopPropagation()">
          <div class="modal-header">
            <h2 class="modal-title">Edit Job</h2>
            <button class="btn btn-ghost btn-icon sm" onclick="JobDetailComponent.closeModal()"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <form onsubmit="JobDetailComponent.handleEdit(event)">
            <div class="modal-body">
              <div class="form-group">
                <label class="form-label">Job Name *</label>
                <input class="form-input" id="edit-job-name" type="text" value="${this._escapeAttr(job.name || '')}" required>
              </div>
              <div class="form-group">
                <label class="form-label">Description</label>
                <input class="form-input" id="edit-job-desc" type="text" value="${this._escapeAttr(job.description || '')}">
              </div>
              <div class="form-group">
                <label class="form-label">SCM Repository URL</label>
                <input class="form-input" id="edit-job-scm" type="text" value="${this._escapeAttr(job.scm_url || job.scmUrl || '')}">
              </div>
              <div class="form-group">
                <label class="form-label">Branch</label>
                <input class="form-input" id="edit-job-branch" type="text" value="${this._escapeAttr(job.branch || 'main')}">
              </div>
              <div class="form-group">
                <label class="form-label">Pipeline (YAML)</label>
                <textarea class="form-textarea" id="edit-job-pipeline" rows="10">${this._escape(job.pipeline || job.pipeline_yaml || '')}</textarea>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="JobDetailComponent.closeModal()">Cancel</button>
              <button type="submit" class="btn btn-primary" id="edit-job-submit">Save Changes</button>
            </div>
          </form>
        </div>
      </div>
    `;
  },

  closeModal(event) {
    if (event && event.target !== event.currentTarget) return;
    document.getElementById('modal-root').innerHTML = '';
  },

  async handleEdit(e) {
    e.preventDefault();
    if (!this._job) return;
    const btn = document.getElementById('edit-job-submit');

    const jobData = {
      name: document.getElementById('edit-job-name').value.trim(),
      description: document.getElementById('edit-job-desc').value.trim(),
      scm_url: document.getElementById('edit-job-scm').value.trim(),
      scm_branch: document.getElementById('edit-job-branch').value.trim(),
      pipeline_yaml: document.getElementById('edit-job-pipeline').value.trim(),
    };

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Saving...';

    try {
      await window.api.updateJob(this._job.id, jobData);
      window.PykeinsApp.toast('Job updated successfully', 'success');
      this.closeModal();
      this.render({ id: this._job.id });
    } catch (err) {
      window.PykeinsApp.toast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = 'Save Changes';
    }
  },

  copyPipeline() {
    if (!this._job) return;
    const text = this._job.pipeline || this._job.pipeline_yaml || '';
    navigator.clipboard.writeText(text).then(() => {
      window.PykeinsApp.toast('Pipeline copied to clipboard', 'success');
    }).catch(() => {
      window.PykeinsApp.toast('Failed to copy', 'error');
    });
  },

  _highlightYaml(yaml) {
    // Basic YAML syntax highlighting
    return this._escape(yaml)
      .split('\n')
      .map(line => {
        // Comments
        if (line.trim().startsWith('#')) {
          return `<span class="ansi-dim">${line}</span>`;
        }
        // Keys only, avoid string highlighting to prevent nested HTML quote matching bugs
        return line.replace(/^(\s*)([\w_-]+)(:)/g, '$1<span class="ansi-cyan">$2</span><span class="ansi-dim">$3</span>');
      })
      .join('\n');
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
  },

  _escapeAttr(str) {
    return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
};
