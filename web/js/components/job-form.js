/**
 * Job Form Component (Create / Edit)
 * Dedicated full-screen route for configuring a pipeline.
 */
window.JobFormComponent = {
  _isEdit: false,
  _jobId: null,
  _jobData: null,

  async render(params = {}) {
    const app = document.getElementById('app');
    this._isEdit = !!params.id;
    this._jobId = params.id;
    
    app.innerHTML = `
      <div class="page-enter flex-center" style="padding: 80px 0;">
        <div class="spinner spinner-lg"></div>
      </div>
    `;

    try {
      if (this._isEdit) {
        this._jobData = await window.api.getJob(this._jobId);
      } else {
        this._jobData = {
          name: '',
          description: '',
          scm_url: '',
          branch: 'main',
          pipeline_yaml: '',
          webhook_secret: ''
        };
      }
      this._renderForm();
    } catch (err) {
      app.innerHTML = `
        <div class="empty-state page-enter">
          <div class="empty-state-icon"><i class="fa-solid fa-circle-xmark"></i></div>
          <h2 class="empty-state-title">Error Loading Job</h2>
          <p class="empty-state-desc">${this._escape(err.message)}</p>
          <a href="#/jobs" class="btn btn-primary">← Back to Jobs</a>
        </div>
      `;
    }
  },

  _renderForm() {
    const app = document.getElementById('app');
    const job = this._jobData;
    const title = this._isEdit ? 'Edit Pipeline' : 'Create Pipeline';
    const submitText = this._isEdit ? 'Save Changes' : 'Create Pipeline';
    
    // Update topbar title manually since router might have set generic title
    const topbarTitle = document.getElementById('topbar-title');
    if (topbarTitle) topbarTitle.textContent = title;

    app.innerHTML = `
      <div class="page-enter" style="max-width: 1200px; margin: 0 auto; display: flex; flex-direction: column; height: calc(100vh - 120px);">
        
        <!-- Header -->
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 24px;">
          <div>
            <h2 style="font-size: 24px; font-weight: 700; margin-bottom: 4px;">${title}</h2>
            <span style="color: var(--text-muted); font-size: 14px;">Configure source control, execution environments, and notification rules.</span>
          </div>
          <div style="display: flex; gap: 12px;">
            <button type="button" class="btn btn-secondary" onclick="window.history.back()">Cancel</button>
            <button type="button" class="btn btn-primary" id="job-form-submit" onclick="JobFormComponent.handleSubmit(event)">${submitText}</button>
          </div>
        </div>

        <!-- Main Layout: Sidebar + Form Body -->
        <div class="glass-card no-hover" style="display: flex; flex: 1; overflow: hidden; border-radius: var(--radius-xl);">
          
          <!-- Left Sidebar Navigation -->
          <div style="width: 250px; border-right: 1px solid var(--border-light); padding: 24px 16px; background: var(--bg-deep);">
            <ul style="list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px;">
              <li><button type="button" class="btn btn-ghost w-full justify-start form-tab active" data-target="tab-general" onclick="JobFormComponent.switchTab('tab-general')" style="text-align: left; font-size: 14px; padding: 12px 16px;"><i class="fa-solid fa-sliders" style="width: 24px;"></i> General</button></li>
              <li><button type="button" class="btn btn-ghost w-full justify-start form-tab" data-target="tab-scm" onclick="JobFormComponent.switchTab('tab-scm')" style="text-align: left; font-size: 14px; padding: 12px 16px;"><i class="fa-brands fa-github" style="width: 24px;"></i> Source Control</button></li>
              <li><button type="button" class="btn btn-ghost w-full justify-start form-tab" data-target="tab-agents" onclick="JobFormComponent.switchTab('tab-agents')" style="text-align: left; font-size: 14px; padding: 12px 16px;"><i class="fa-solid fa-server" style="width: 24px;"></i> Environment</button></li>
              <li><button type="button" class="btn btn-ghost w-full justify-start form-tab" data-target="tab-credentials" onclick="JobFormComponent.switchTab('tab-credentials')" style="text-align: left; font-size: 14px; padding: 12px 16px;"><i class="fa-solid fa-key" style="width: 24px;"></i> Credentials</button></li>
              <li><button type="button" class="btn btn-ghost w-full justify-start form-tab" data-target="tab-notify" onclick="JobFormComponent.switchTab('tab-notify')" style="text-align: left; font-size: 14px; padding: 12px 16px;"><i class="fa-regular fa-bell" style="width: 24px;"></i> Notifications</button></li>
            </ul>
          </div>

          <!-- Right Content Area -->
          <div style="flex: 1; padding: 32px; overflow-y: auto; background: var(--bg-surface);">
            
            <!-- General Tab -->
            <div id="tab-general" class="form-tab-content">
              <div class="form-group" style="max-width: 600px;">
                <label class="form-label">Pipeline Name *</label>
                <input class="form-input" id="job-name" type="text" placeholder="e.g. backend-api-deployment" value="${this._escapeAttr(job.name)}" required>
              </div>
              <div class="form-group" style="max-width: 600px;">
                <label class="form-label">Description</label>
                <input class="form-input" id="job-desc" type="text" placeholder="What does this pipeline do?" value="${this._escapeAttr(job.description || '')}">
              </div>
              
              <div class="form-group" style="margin-top: 24px;">
                <div class="flex-between">
                  <label class="form-label" style="margin-bottom:0;">Pipeline Config (YAML) *</label>
                  <select class="form-select" id="job-template" onchange="JobFormComponent.loadTemplate(this.value)" style="width: auto; padding: 4px 32px 4px 12px; height: 32px; font-size: 13px;">
                    <option value="">Load Template...</option>
                    <option value="basic">Basic Pipeline</option>
                    <option value="ssh-deploy">Deploy to EC2 (SSH Action)</option>
                  </select>
                </div>
                <div id="job-pipeline-editor" style="height: 450px; border: 1px solid var(--border-accent); border-radius: var(--radius-md); margin-top: 12px;"></div>
                <input type="hidden" id="job-pipeline" value="${this._escapeAttr(job.pipeline_yaml || job.pipelineYaml || '')}">
              </div>
            </div>

            <!-- SCM Tab -->
            <div id="tab-scm" class="form-tab-content" style="display: none; max-width: 600px;">
              <div class="form-group">
                <label class="form-label">Repository URL</label>
                <input class="form-input" id="job-scm" type="text" placeholder="https://github.com/user/repo.git" value="${this._escapeAttr(job.scm_url || job.scmUrl || '')}">
              </div>
              <div class="form-group">
                <label class="form-label">Target Branch</label>
                <input class="form-input" id="job-branch" type="text" placeholder="main" value="${this._escapeAttr(job.branch || job.scm_branch || 'main')}">
              </div>
              <hr style="border: 0; border-top: 1px solid var(--border-light); margin: 32px 0;">
              
              <div class="form-group flex-between" style="background: var(--bg-deep); padding: 16px; border-radius: var(--radius-md);">
                <div>
                  <label class="form-label" style="margin-bottom: 4px;">Auto-Register Webhooks</label>
                  <span class="text-xs text-muted">Automatically configure GitHub/GitLab webhooks</span>
                </div>
                <input type="checkbox" id="job-auto-register" style="width: 20px; height: 20px;">
              </div>
              
              <div class="form-group">
                <label class="form-label">Webhook Verification Secret</label>
                <input class="form-input" id="job-webhook-secret" type="password" placeholder="HMAC signature secret for payload verification" value="${this._escapeAttr(job.webhook_secret || '')}">
              </div>
              
              <div class="form-group flex-between" style="background: var(--bg-deep); padding: 16px; border-radius: var(--radius-md);">
                <div>
                  <label class="form-label" style="margin-bottom: 4px;">SCM Polling Fallback</label>
                  <span class="text-xs text-muted">Poll repository if webhooks are blocked</span>
                </div>
                <select class="form-select" id="job-polling" style="width: 180px;">
                  <option value="none">Disabled</option>
                  <option value="1m">Every 1 minute</option>
                  <option value="5m">Every 5 minutes</option>
                </select>
              </div>
            </div>

            <!-- Environment Tab -->
            <div id="tab-agents" class="form-tab-content" style="display: none; max-width: 600px;">
              <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 16px;">Agent Selection (Cloud Scaling)</h3>
              <div class="form-group">
                <label class="form-label">Required Agent Labels</label>
                <input class="form-input" id="job-labels" type="text" placeholder="e.g. ubuntu-latest, gpu, aws-ec2">
                <span class="text-xs text-muted" style="display: block; margin-top: 6px;">Jobs will be routed to auto-scaling agent pools matching these labels.</span>
              </div>
              <div class="form-group" style="margin-top: 24px;">
                <label class="form-label">Timeout</label>
                <select class="form-select" id="job-timeout">
                  <option value="3600">1 Hour (Default)</option>
                  <option value="7200">2 Hours</option>
                  <option value="14400">4 Hours</option>
                </select>
              </div>
            </div>

            <!-- Credentials Tab -->
            <div id="tab-credentials" class="form-tab-content" style="display: none; max-width: 600px;">
              <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 16px;">Injected Secrets</h3>
              <p class="text-sm text-muted mb-lg">Select secure credentials to inject as environment variables at runtime.</p>
              <div class="form-group" style="background: var(--bg-deep); padding: 20px; border-radius: var(--radius-md); border: 1px dashed var(--border-accent);">
                <label class="form-label">Attach Secrets</label>
                <select class="form-select" id="job-secrets" multiple style="height: 150px;">
                  <option value="aws-prod">AWS_CREDENTIALS_PROD (AWS KMS)</option>
                  <option value="docker-hub">DOCKER_REGISTRY_TOKEN (Secret Text)</option>
                  <option value="ssh-deploy">SSH_DEPLOY_KEY (SSH Key)</option>
                </select>
                <span class="text-xs text-muted" style="display: block; margin-top: 8px;">Hold Ctrl/Cmd to select multiple</span>
              </div>
            </div>

            <!-- Notifications Tab -->
            <div id="tab-notify" class="form-tab-content" style="display: none; max-width: 600px;">
              <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 16px;">Alerting Rules</h3>
              <div class="form-group">
                <label class="form-label">Slack / Teams Webhook URL</label>
                <input class="form-input" id="job-slack" type="text" placeholder="https://hooks.slack.com/...">
              </div>
              <div class="form-group">
                <label class="form-label">Email Recipients</label>
                <input class="form-input" id="job-email" type="text" placeholder="devops@company.com">
              </div>
              <div class="form-group" style="margin-top: 24px;">
                <label class="form-label">Notify On</label>
                <div style="display: flex; gap: 24px; margin-top: 12px;">
                  <label style="font-size: 14px; display: flex; align-items: center; gap: 8px;"><input type="checkbox" checked style="width:16px;height:16px;"> Failure</label>
                  <label style="font-size: 14px; display: flex; align-items: center; gap: 8px;"><input type="checkbox" checked style="width:16px;height:16px;"> Recovery</label>
                  <label style="font-size: 14px; display: flex; align-items: center; gap: 8px;"><input type="checkbox" style="width:16px;height:16px;"> Success</label>
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>
    `;

    // Initialize Editor
    setTimeout(() => {
      if (typeof ace !== 'undefined') {
        const inputEl = document.getElementById('job-pipeline');
        window._aceFormEditor = ace.edit("job-pipeline-editor");
        window._aceFormEditor.setTheme("ace/theme/tomorrow");
        window._aceFormEditor.session.setMode("ace/mode/yaml");
        
        let initialVal = inputEl.value;
        if (!initialVal && !this._isEdit) {
            initialVal = "stages:\n  - name: Build\n    steps:\n      - run: echo 'Building...'\n  - name: Test\n    steps:\n      - run: echo 'Testing...'";
        }
        
        window._aceFormEditor.setValue(initialVal, -1);
        inputEl.value = window._aceFormEditor.getValue();
        
        window._aceFormEditor.session.on('change', function() {
            inputEl.value = window._aceFormEditor.getValue();
        });
      }
    }, 100);
  },

  switchTab(tabId) {
    document.querySelectorAll('.form-tab-content').forEach(el => el.style.display = 'none');
    document.getElementById(tabId).style.display = 'block';
    
    document.querySelectorAll('.form-tab').forEach(el => el.classList.remove('active'));
    document.querySelector(`.form-tab[data-target="${tabId}"]`).classList.add('active');
  },

  loadTemplate(templateId) {
    if (!templateId || !window._aceFormEditor) return;
    
    let yaml = '';
    if (templateId === 'basic') {
      yaml = "stages:\n  - name: Build\n    steps:\n      - run: echo 'Building...'\n  - name: Test\n    steps:\n      - run: echo 'Testing...'";
    } else if (templateId === 'ssh-deploy') {
      yaml = `pipeline:\n  agent: any\n  \n  stages:\n    - name: Deploy Application\n      steps:\n        - name: Deploy to EC2 via SSH\n          uses: ssh-deploy\n          with:\n            host: "%EC2_IP_ADDRESS%"\n            user: "%EC2_USER%"\n            key: "%EC2_SSH_KEY%"\n            script: |\n              # 1. Install Docker\n              if ! command -v docker &> /dev/null; then\n                  curl -fsSL https://get.docker.com | sh\n              fi\n              \n              # 2. Deploy App\n              git clone https://github.com/yatishb23/bookcrawler-server . || (cd bookcrawler-server && git pull)\n              \n              docker build -t app:latest .\n              docker stop myapp || true\n              docker rm myapp || true\n              docker run -d --name myapp -p 8000:8000 app:latest\n`;
    }
    
    window._aceFormEditor.setValue(yaml, -1);
    document.getElementById('job-template').value = '';
  },

  async handleSubmit(e) {
    e.preventDefault();
    const btn = document.getElementById('job-form-submit');
    const name = document.getElementById('job-name').value.trim();
    const description = document.getElementById('job-desc').value.trim();
    const scm_url = document.getElementById('job-scm').value.trim();
    const branch = document.getElementById('job-branch').value.trim();
    const pipeline = document.getElementById('job-pipeline').value.trim();
    const webhookSecret = document.getElementById('job-webhook-secret').value;

    if (!name) {
      window.PykeinsApp.toast('Pipeline Name is required', 'error');
      this.switchTab('tab-general');
      document.getElementById('job-name').focus();
      return;
    }

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Saving...';

    try {
      const jobData = { name, description };
      if (scm_url) jobData.scm_url = scm_url;
      if (branch) jobData.scm_branch = branch;
      if (pipeline) jobData.pipeline_yaml = pipeline;
      if (webhookSecret) jobData.webhook_secret = webhookSecret;
      
      if (this._isEdit) {
        await window.api.updateJob(this._jobId, jobData);
        window.PykeinsApp.toast(`Job "${name}" updated`, 'success');
        window.router.navigate(`/jobs/${this._jobId}`);
      } else {
        const created = await window.api.createJob(jobData);
        window.PykeinsApp.toast(`Job "${name}" created successfully`, 'success');
        window.router.navigate(`/jobs/${created.id}`);
      }
    } catch (err) {
      window.PykeinsApp.toast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = this._isEdit ? 'Save Changes' : 'Create Pipeline';
    }
  },

  _escapeAttr(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  },

  _escape(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
};
