/**
 * Job List Component
 */
window.JobListComponent = {
  _searchTerm: '',

  async render() {
    const app = document.getElementById('app');
    app.innerHTML = `
      <div class="page-enter">
        <!-- Header with search and create -->
        <div class="section-header">
          <div class="search-bar">
            <span class="search-bar-icon"><i class="fa-solid fa-magnifying-glass"></i></span>
            <input type="text" placeholder="Search jobs..." id="job-search" oninput="JobListComponent.onSearch(this.value)">
          </div>
          <button class="btn btn-primary" onclick="JobListComponent.openCreateModal()">
            <i class="fa-solid fa-plus"></i> New Job
          </button>
        </div>

        <!-- Jobs Grid -->
        <div id="jobs-container">
          <div class="flex-center" style="padding: 80px 0;">
            <div class="spinner spinner-lg"></div>
          </div>
        </div>
      </div>
    `;

    this._loadJobs();
  },

  async _loadJobs() {
    const container = document.getElementById('jobs-container');
    if (!container) return;

    try {
      const result = await window.api.getJobs();
      const jobs = Array.isArray(result) ? result : (result.jobs || []);

      if (jobs.length === 0) {
        container.innerHTML = `
          <div class="empty-state">
            <div class="empty-state-icon"><i class="fa-solid fa-box-open"></i></div>
            <h2 class="empty-state-title">No jobs yet</h2>
            <p class="empty-state-desc">Create your first CI/CD job to start building, testing, and deploying your projects.</p>
            <button class="btn btn-primary" onclick="JobListComponent.openCreateModal()">
              <i class="fa-solid fa-plus"></i> Create Your First Job
            </button>
          </div>
        `;
        return;
      }

      this._allJobs = jobs;
      this._renderJobs(jobs);
    } catch (err) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon"><i class="fa-solid fa-box-open"></i></div>
          <h2 class="empty-state-title">No jobs yet</h2>
          <p class="empty-state-desc">Create your first CI/CD job to get started.</p>
          <button class="btn btn-primary" onclick="JobListComponent.openCreateModal()">
            <i class="fa-solid fa-plus"></i> Create Your First Job
          </button>
        </div>
      `;
    }
  },

  _renderJobs(jobs) {
    const container = document.getElementById('jobs-container');
    if (!container) return;

    if (jobs.length === 0 && this._searchTerm) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon"><i class="fa-solid fa-magnifying-glass"></i></div>
          <h2 class="empty-state-title">No matching jobs</h2>
          <p class="empty-state-desc">No jobs match your search term "${this._escape(this._searchTerm)}".</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="jobs-grid">
        ${jobs.map(job => this._renderJobCard(job)).join('')}
      </div>
    `;
  },

  _renderJobCard(job) {
    const status = (job.last_build_status || job.lastBuildStatus || 'unknown').toLowerCase();
    const name = job.name || 'Untitled';
    const desc = job.description || 'No description provided';
    const lastBuild = job.last_build_time || job.lastBuildTime;
    const timeStr = lastBuild ? this._formatTime(lastBuild) : 'Never built';
    const buildNum = job.last_build_number || job.lastBuildNumber || job.total_builds || '';

    return `
      <div class="glass-card job-card" onclick="router.navigate('/jobs/${job.id}')">
        <div class="job-card-header">
          <div style="min-width: 0; flex: 1; margin-right: 12px;">
            <div class="job-card-name truncate" title="${this._escape(name)}">${this._escape(name)}</div>
          </div>
          <span class="badge badge-${status}">
            <span class="badge-dot"></span>
            ${status}
          </span>
        </div>
        <div class="job-card-desc">${this._escape(desc)}</div>
        <div class="job-card-footer">
          <div class="job-card-meta">
            <i class="fa-regular fa-clock"></i> ${timeStr}${buildNum ? ` · #${buildNum}` : ''}
          </div>
          <div class="job-card-actions">
            <button class="btn btn-sm btn-success" onclick="event.stopPropagation(); JobListComponent.triggerBuild('${job.id}', '${this._escape(name)}')" title="Build Now">
              <i class="fa-solid fa-play"></i> Build
            </button>
            <button class="btn btn-sm btn-danger" onclick="event.stopPropagation(); JobListComponent.deleteJob('${job.id}', '${this._escape(name)}')" title="Delete">
              <i class="fa-solid fa-trash"></i>
            </button>
          </div>
        </div>
      </div>
    `;
  },

  onSearch(term) {
    this._searchTerm = term.toLowerCase();
    if (!this._allJobs) return;
    const filtered = this._allJobs.filter(j =>
      (j.name || '').toLowerCase().includes(this._searchTerm) ||
      (j.description || '').toLowerCase().includes(this._searchTerm)
    );
    this._renderJobs(filtered);
  },

  async triggerBuild(jobId, jobName) {
    try {
      await window.api.triggerBuild(jobId);
      window.PykeinsApp.toast(`Build triggered for ${jobName}`, 'success');
      this._loadJobs();
    } catch (err) {
      window.PykeinsApp.toast(err.message, 'error');
    }
  },

  async deleteJob(jobId, jobName) {
    if (!confirm(`Delete job "${jobName}"? This cannot be undone.`)) return;
    try {
      await window.api.deleteJob(jobId);
      window.PykeinsApp.toast(`Job "${jobName}" deleted`, 'success');
      this._loadJobs();
    } catch (err) {
      window.PykeinsApp.toast(err.message, 'error');
    }
  },

  openCreateModal() {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-overlay" onclick="JobListComponent.closeModal(event)">
        <div class="modal" onclick="event.stopPropagation()">
          <div class="modal-header">
            <h2 class="modal-title">Create New Job</h2>
            <button class="btn btn-ghost btn-icon sm" onclick="JobListComponent.closeModal()"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <form onsubmit="JobListComponent.handleCreate(event)">
            <div class="modal-body">
              <div class="form-group">
                <label class="form-label">Job Name *</label>
                <input class="form-input" id="create-job-name" type="text" placeholder="e.g. my-api-server" required>
              </div>
              <div class="form-group">
                <label class="form-label">Description</label>
                <input class="form-input" id="create-job-desc" type="text" placeholder="What does this job do?">
              </div>
              <div class="form-group">
                <label class="form-label">SCM Repository URL</label>
                <input class="form-input" id="create-job-scm" type="text" placeholder="https://github.com/user/repo.git">
              </div>
              <div class="form-group">
                <label class="form-label">Branch</label>
                <input class="form-input" id="create-job-branch" type="text" placeholder="main" value="main">
              </div>
              <div class="form-group">
                <label class="form-label">Pipeline (YAML)</label>
                <textarea class="form-textarea" id="create-job-pipeline" placeholder="stages:
  - name: Build
    steps:
      - run: echo 'Building...'
  - name: Test
    steps:
      - run: echo 'Testing...'"
                rows="10"></textarea>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="JobListComponent.closeModal()">Cancel</button>
              <button type="submit" class="btn btn-primary" id="create-job-submit">Create Job</button>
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

  async handleCreate(e) {
    e.preventDefault();
    const btn = document.getElementById('create-job-submit');
    const name = document.getElementById('create-job-name').value.trim();
    const description = document.getElementById('create-job-desc').value.trim();
    const scm_url = document.getElementById('create-job-scm').value.trim();
    const branch = document.getElementById('create-job-branch').value.trim();
    const pipeline = document.getElementById('create-job-pipeline').value.trim();

    if (!name) return;

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Creating...';

    try {
      const jobData = { name, description };
      if (scm_url) jobData.scm_url = scm_url;
      if (branch) jobData.scm_branch = branch;
      if (pipeline) jobData.pipeline_yaml = pipeline;

      await window.api.createJob(jobData);
      window.PykeinsApp.toast(`Job "${name}" created successfully`, 'success');
      this.closeModal();
      this._loadJobs();
    } catch (err) {
      window.PykeinsApp.toast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = 'Create Job';
    }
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
