/**
 * Secrets Component
 * Manage encrypted variables for builds
 */
window.SecretsComponent = {
  _secrets: [],

  async render() {
    const app = document.getElementById('app');
    
    const user = window.PykeinsApp.state.user;
    if (!user) {
      app.innerHTML = `
        <div class="empty-state page-enter">
          <div class="empty-state-icon"><i class="fa-solid fa-lock"></i></div>
          <h2 class="empty-state-title">Access Denied</h2>
          <p class="empty-state-desc">You must be logged in to manage secrets.</p>
        </div>
      `;
      return;
    }

    app.innerHTML = `
      <div class="page-enter">
        <div class="flex-between mb-xl">
          <div>
            <h1 style="font-size:32px;font-weight:800;letter-spacing:-1px;">Secrets Management</h1>
            <p class="text-muted mt-sm">Securely store SSH keys, passwords, and API tokens to inject into builds.</p>
          </div>
          <button class="btn btn-primary" onclick="SecretsComponent.openCreateModal()">
            <i class="fa-solid fa-plus"></i> New Secret
          </button>
        </div>
        <div id="secrets-content">
          <div class="flex-center" style="padding: 60px 0;">
            <div class="spinner"></div>
          </div>
        </div>
      </div>
    `;

    // Update topbar
    const topbarTitle = document.getElementById('topbar-title');
    if (topbarTitle) topbarTitle.textContent = 'Secrets';

    await this._loadSecrets();
  },

  async _loadSecrets() {
    const content = document.getElementById('secrets-content');
    if (!content) return;

    try {
      this._secrets = await window.api.getSecrets();
      this._renderList();
    } catch (err) {
      content.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon"><i class="fa-solid fa-circle-xmark"></i></div>
          <h3 class="empty-state-title">Failed to load secrets</h3>
          <p class="empty-state-desc">${this._escape(err.message)}</p>
          <button class="btn btn-secondary mt-md" onclick="SecretsComponent._loadSecrets()">Try Again</button>
        </div>
      `;
    }
  },

  _renderList() {
    const content = document.getElementById('secrets-content');
    if (!content) return;

    if (this._secrets.length === 0) {
      content.innerHTML = `
        <div class="glass-card no-hover">
          <div class="empty-state" style="padding: 60px 20px;">
            <div class="empty-state-icon" style="font-size: 48px;"><i class="fa-solid fa-key"></i></div>
            <h3 class="empty-state-title" style="font-size: 24px; margin-bottom: 12px;">No secrets yet</h3>
            <p class="empty-state-desc" style="max-width: 400px; margin: 0 auto 24px auto;">
              Secrets are encrypted securely in the database and automatically injected as environment variables into your pipeline steps.
            </p>
            <button class="btn btn-primary" onclick="SecretsComponent.openCreateModal()">Create First Secret</button>
          </div>
        </div>
      `;
      return;
    }

    content.innerHTML = `
      <div class="glass-card no-hover" style="overflow:hidden;">
        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Description</th>
                <th>Created</th>
                <th style="width:100px;text-align:right;">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${this._secrets.map(s => this._renderRow(s)).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  _renderRow(secret) {
    const time = new Date(secret.created_at).toLocaleDateString();
    return `
      <tr>
        <td style="font-weight:600;font-family:var(--font-mono);color:var(--primary-color);">
          <div class="truncate" style="max-width:200px;" title="${this._escapeAttr(secret.name)}">${this._escape(secret.name)}</div>
        </td>
        <td class="text-muted"><div class="truncate" style="max-width:300px;" title="${this._escapeAttr(secret.description || '')}">${this._escape(secret.description || '—')}</div></td>
        <td class="text-muted" style="white-space:nowrap;">${time}</td>
        <td style="text-align:right;">
          <div class="flex gap-sm justify-end">
            <button class="btn btn-ghost btn-sm btn-icon" onclick="SecretsComponent.openEditModal(${secret.id})" title="Edit">
              <i class="fa-solid fa-pen"></i>
            </button>
            <button class="btn btn-ghost btn-sm btn-icon" style="color:var(--danger-color);" onclick="SecretsComponent.deleteSecret(${secret.id}, '${this._escapeAttr(secret.name)}')" title="Delete">
              <i class="fa-solid fa-trash"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  },

  openCreateModal() {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-overlay" onclick="SecretsComponent.closeModal(event)">
        <div class="modal" onclick="event.stopPropagation()">
          <div class="modal-header">
            <h2 class="modal-title">New Secret</h2>
            <button class="btn btn-ghost btn-icon sm" onclick="SecretsComponent.closeModal()"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <form onsubmit="SecretsComponent.handleCreate(event)">
            <div class="modal-body">
              <div class="form-group">
                <label class="form-label">Secret Name *</label>
                <input class="form-input text-mono" id="secret-name" type="text" placeholder="e.g. EC2_SSH_KEY" required pattern="[a-zA-Z0-9_]+">
                <div class="text-sm text-muted mt-sm">Only letters, numbers, and underscores.</div>
              </div>
              <div class="form-group">
                <label class="form-label">Value *</label>
                <textarea class="form-textarea text-mono" id="secret-value" rows="5" placeholder="Enter the secret value or paste PEM key contents..." required></textarea>
              </div>
              <div class="form-group">
                <label class="form-label">Description</label>
                <input class="form-input" id="secret-desc" type="text" placeholder="Optional context">
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="SecretsComponent.closeModal()">Cancel</button>
              <button type="submit" class="btn btn-primary" id="secret-submit">Create Secret</button>
            </div>
          </form>
        </div>
      </div>
    `;
  },

  openEditModal(id) {
    const secret = this._secrets.find(s => s.id === id);
    if (!secret) return;

    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-overlay" onclick="SecretsComponent.closeModal(event)">
        <div class="modal" onclick="event.stopPropagation()">
          <div class="modal-header">
            <h2 class="modal-title">Edit Secret: ${this._escape(secret.name)}</h2>
            <button class="btn btn-ghost btn-icon sm" onclick="SecretsComponent.closeModal()"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <form onsubmit="SecretsComponent.handleEdit(event, ${id})">
            <div class="modal-body">
              <div class="form-group">
                <label class="form-label">New Value (leave blank to keep current)</label>
                <textarea class="form-textarea text-mono" id="secret-value" rows="5" placeholder="Enter new secret value..."></textarea>
              </div>
              <div class="form-group">
                <label class="form-label">Description</label>
                <input class="form-input" id="secret-desc" type="text" value="${this._escapeAttr(secret.description || '')}">
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="SecretsComponent.closeModal()">Cancel</button>
              <button type="submit" class="btn btn-primary" id="secret-submit">Save Changes</button>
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
    const btn = document.getElementById('secret-submit');
    const data = {
      name: document.getElementById('secret-name').value.trim(),
      value: document.getElementById('secret-value').value,
      description: document.getElementById('secret-desc').value.trim()
    };

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Creating...';

    try {
      await window.api.createSecret(data);
      window.PykeinsApp.toast('Secret created successfully', 'success');
      this.closeModal();
      await this._loadSecrets();
    } catch (err) {
      window.PykeinsApp.toast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = 'Create Secret';
    }
  },

  async handleEdit(e, id) {
    e.preventDefault();
    const btn = document.getElementById('secret-submit');
    const val = document.getElementById('secret-value').value;
    const desc = document.getElementById('secret-desc').value.trim();

    const data = {};
    if (val) data.value = val;
    if (desc !== undefined) data.description = desc;

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Saving...';

    try {
      await window.api.updateSecret(id, data);
      window.PykeinsApp.toast('Secret updated successfully', 'success');
      this.closeModal();
      await this._loadSecrets();
    } catch (err) {
      window.PykeinsApp.toast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = 'Save Changes';
    }
  },

  async deleteSecret(id, name) {
    if (!confirm(`Are you sure you want to delete the secret '${name}'?\nBuilds depending on it may fail.`)) return;
    
    try {
      await window.api.deleteSecret(id);
      window.PykeinsApp.toast(`Secret ${name} deleted`, 'success');
      await this._loadSecrets();
    } catch (err) {
      window.PykeinsApp.toast(err.message, 'error');
    }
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
