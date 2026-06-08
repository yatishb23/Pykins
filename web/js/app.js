/**
 * Pykins Main Application
 * Initializes the router, API client, WebSocket events, and toast system.
 */
(function() {
  'use strict';

  const App = {
    state: {
      user: null,
      authenticated: false,
    },

    /**
     * Initialize the application.
     */
    init() {
      this._setupRoutes();
      this._setupSidebar();
      this._checkAuth();
    },

    // ─── Routes ────────────────────────────────────────────────────────
    _setupRoutes() {
      const router = window.router;

      // Before each: auth check
      router.beforeEach((route, params, path) => {
        // Destroy previous components that need cleanup
        if (window.QueueViewComponent) window.QueueViewComponent.destroy();
        if (window.BuildConsoleComponent) window.BuildConsoleComponent.destroy();

        // Auth guard
        if (route && route.options.requiresAuth && !window.api.isAuthenticated()) {
          this.showLogin();
          return false;
        }
        return true;
      });

      // Register routes
      router.route('/', (params) => {
        return window.DashboardComponent.render(params);
      }, { title: 'Dashboard', requiresAuth: true });

      router.route('/jobs', (params) => {
        return window.JobListComponent.render(params);
      }, { title: 'Jobs', requiresAuth: true });

      router.route('/jobs/create', (params) => {
        return window.JobFormComponent.render(params);
      }, { title: 'Create Pipeline', requiresAuth: true });

      router.route('/jobs/:id/edit', (params) => {
        return window.JobFormComponent.render(params);
      }, { title: 'Edit Pipeline', requiresAuth: true });

      router.route('/jobs/:id', (params) => {
        return window.JobDetailComponent.render(params);
      }, { title: 'Job Detail', requiresAuth: true });

      router.route('/builds/:id', (params) => {
        return window.BuildConsoleComponent.render(params);
      }, { title: 'Build', requiresAuth: true });

      router.route('/queue', (params) => {
        return window.QueueViewComponent.render(params);
      }, { title: 'Queue', requiresAuth: true });

      router.route('/secrets', (params) => {
        return window.SecretsComponent.render(params);
      }, { title: 'Secrets', requiresAuth: true });

      router.route('/settings', () => {
        this._renderSettings();
      }, { title: 'Settings', requiresAuth: true });
    },

    // ─── Settings Page ─────────────────────────────────────────────────
    _renderSettings() {
      const app = document.getElementById('app');
      const user = this.state.user;
      const username = user?.username || 'Guest';
      const email = user?.email || '—';

      app.innerHTML = `
        <div class="page-enter">
          <div class="section-header">
            <h2 class="section-title" style="font-size:18px;">Settings</h2>
          </div>

          <div class="grid-2">
            <!-- Profile -->
            <div class="glass-card no-hover" style="padding: var(--space-xl);">
              <h3 style="font-size:16px;font-weight:700;margin-bottom:var(--space-lg);">Profile</h3>
              <div class="form-group">
                <label class="form-label">Username</label>
                <input class="form-input" value="${this._escape(username)}" disabled>
              </div>
              <div class="form-group">
                <label class="form-label">Email</label>
                <input class="form-input" value="${this._escape(email)}" disabled>
              </div>
            </div>

            <!-- Session -->
            <div class="glass-card no-hover" style="padding: var(--space-xl);">
              <h3 style="font-size:16px;font-weight:700;margin-bottom:var(--space-lg);">Session</h3>
              <p class="text-sm text-muted mb-lg">You are currently signed in. Click below to sign out and return to the login screen.</p>
              <button class="btn btn-danger" onclick="PykeinsApp.handleLogout()">
                Sign Out
              </button>
            </div>

            <!-- About -->
            <div class="glass-card no-hover" style="padding: var(--space-xl);">
              <h3 style="font-size:16px;font-weight:700;margin-bottom:var(--space-lg);">About Pykins</h3>
              <div style="display:grid;gap:var(--space-md);">
                <div class="flex-between" style="padding:6px 0; border-bottom:1px solid var(--border-subtle);">
                  <span class="text-sm text-muted">Application</span>
                  <span class="text-sm">Pykins CI/CD</span>
                </div>
                <div class="flex-between" style="padding:6px 0; border-bottom:1px solid var(--border-subtle);">
                  <span class="text-sm text-muted">Frontend</span>
                  <span class="text-sm">Vanilla JS SPA</span>
                </div>
                <div class="flex-between" style="padding:6px 0;">
                  <span class="text-sm text-muted">Theme</span>
                  <span class="text-sm">Dark (Glassmorphism)</span>
                </div>
              </div>
            </div>

            <!-- API Status -->
            <div class="glass-card no-hover" style="padding: var(--space-xl);">
              <h3 style="font-size:16px;font-weight:700;margin-bottom:var(--space-lg);">API Connection</h3>
              <div id="api-status">
                <div class="flex-center" style="padding:20px 0;"><div class="spinner"></div></div>
              </div>
            </div>
          </div>
        </div>
      `;

      // Check API status
      this._checkAPIStatus();
    },

    async _checkAPIStatus() {
      const container = document.getElementById('api-status');
      if (!container) return;

      try {
        const info = await window.api.getSystemInfo();
        container.innerHTML = `
          <div style="display:grid;gap:var(--space-md);">
            <div class="flex-between" style="padding:6px 0;">
              <span class="text-sm text-muted">Status</span>
              <span class="badge badge-success"><span class="badge-dot"></span>Connected</span>
            </div>
            <div class="flex-between" style="padding:6px 0;">
              <span class="text-sm text-muted">Endpoint</span>
              <span class="text-sm text-mono">${location.origin}</span>
            </div>
          </div>
        `;
      } catch {
        container.innerHTML = `
          <div class="flex-between" style="padding:6px 0;">
            <span class="text-sm text-muted">Status</span>
            <span class="badge badge-failure"><span class="badge-dot"></span>Disconnected</span>
          </div>
        `;
      }
    },

    // ─── Sidebar ───────────────────────────────────────────────────────
    _setupSidebar() {
      const sidebar = document.getElementById('sidebar');
      const toggle = document.getElementById('sidebar-toggle');
      const mobileBtn = document.getElementById('mobile-menu-btn');
      const overlay = document.getElementById('sidebar-overlay');

      if (toggle) {
        toggle.addEventListener('click', () => {
          sidebar.classList.toggle('collapsed');
          toggle.innerHTML = sidebar.classList.contains('collapsed') ? '<i class="fa-solid fa-chevron-right"></i>' : '<i class="fa-solid fa-chevron-left"></i>';
          // Persist preference
          localStorage.setItem('pykins_sidebar', sidebar.classList.contains('collapsed') ? 'collapsed' : 'expanded');
        });
      }

      if (mobileBtn) {
        mobileBtn.addEventListener('click', () => {
          document.body.classList.add('sidebar-open');
        });
      }

      if (overlay) {
        overlay.addEventListener('click', () => {
          document.body.classList.remove('sidebar-open');
        });
      }

      // Close sidebar on mobile when a nav item is clicked
      document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', () => {
          document.body.classList.remove('sidebar-open');
        });
      });

      // Restore preference
      if (localStorage.getItem('pykins_sidebar') === 'collapsed') {
        sidebar.classList.add('collapsed');
        if (toggle) toggle.innerHTML = '<i class="fa-solid fa-chevron-right"></i>';
      }

      // User area click → settings
      const userArea = document.getElementById('sidebar-user');
      if (userArea) {
        userArea.addEventListener('click', () => {
          window.router.navigate('/settings');
          document.body.classList.remove('sidebar-open');
        });
      }
    },

    // ─── Auth ──────────────────────────────────────────────────────────
    async _checkAuth() {
      if (!window.api.isAuthenticated()) {
        this.showLogin();
        return;
      }

      // Validate token by fetching user
      try {
        const user = await window.api.me();
        this.state.user = user;
        this.state.authenticated = true;
        this._updateUserUI(user);
        this.showApp();
        this._connectSystemEvents();
      } catch {
        // Token expired or invalid
        this.showLogin();
      }
    },

    showLogin() {
      this.state.authenticated = false;
      document.getElementById('app-layout').classList.add('hidden');
      const loginPage = document.getElementById('login-page');
      loginPage.classList.remove('hidden');
      window.LoginComponent.render();
    },

    showApp() {
      document.getElementById('login-page').classList.add('hidden');
      document.getElementById('app-layout').classList.remove('hidden');
      // Trigger initial route
      window.router.refresh();
    },

    onAuthSuccess() {
      this.state.authenticated = true;
      // Fetch user info
      window.api.me().then(user => {
        this.state.user = user;
        this._updateUserUI(user);
      }).catch(() => { /* ignore */ });
      this.showApp();
      this._connectSystemEvents();
    },

    handleLogout() {
      window.api.logout();
      this.state.user = null;
      this.state.authenticated = false;
      this.showLogin();
      this.toast('Signed out successfully', 'info');
    },

    _updateUserUI(user) {
      if (!user) return;
      const avatar = document.getElementById('user-avatar');
      const name = document.getElementById('user-name');
      const role = document.getElementById('user-role');

      if (avatar) avatar.textContent = (user.username || '?')[0].toUpperCase();
      if (name) name.textContent = user.username || 'User';
      if (role) role.textContent = user.role || user.email || 'Member';
    },

    // ─── WebSocket Events ──────────────────────────────────────────────
    _connectSystemEvents() {
      window.api.connectEvents((event) => {
        const type = event.type || '';

        if (type === 'build_started') {
          this.toast(`Build started: ${event.job_name || 'Unknown'} #${event.build_number || '?'}`, 'info');
        }
        if (type === 'build_completed') {
          const status = event.status || 'completed';
          const toastType = status === 'success' ? 'success' : status === 'failure' ? 'error' : 'warning';
          this.toast(`Build ${status}: ${event.job_name || 'Unknown'} #${event.build_number || '?'}`, toastType);
        }
        if (type === 'build_queued') {
          this._updateQueueBadge();
        }
      });
    },

    async _updateQueueBadge() {
      try {
        const result = await window.api.getQueue();
        const items = Array.isArray(result) ? result : (result.items || result.queue || []);
        const badge = document.getElementById('queue-badge');
        if (badge) {
          if (items.length > 0) {
            badge.style.display = '';
            badge.textContent = items.length;
          } else {
            badge.style.display = 'none';
          }
        }
      } catch { /* ignore */ }
    },

    // ─── Toast Notifications ──────────────────────────────────────────
    toast(message, type = 'info') {
      const container = document.getElementById('toast-container');
      if (!container) return;

      const icons = {
        success: '<i class="fa-solid fa-circle-check" style="color: var(--success);"></i>',
        error: '<i class="fa-solid fa-circle-xmark" style="color: var(--failure);"></i>',
        warning: '<i class="fa-solid fa-triangle-exclamation" style="color: var(--warning);"></i>',
        info: '<i class="fa-solid fa-circle-info" style="color: var(--accent-blue);"></i>',
      };

      const toast = document.createElement('div');
      toast.className = `toast ${type}`;
      toast.innerHTML = `
        <span class="toast-icon">${icons[type] || icons.info}</span>
        <span style="flex:1;">${this._escape(message)}</span>
        <button class="toast-close" onclick="this.parentElement.remove()">✕</button>
      `;
      container.appendChild(toast);

      // Auto-remove after 5 seconds
      setTimeout(() => {
        if (toast.parentElement) {
          toast.classList.add('toast-exit');
          setTimeout(() => toast.remove(), 300);
        }
      }, 5000);
    },

    _escape(str) {
      const div = document.createElement('div');
      div.textContent = str;
      return div.innerHTML;
    },
  };

  // Expose globally
  window.PykeinsApp = App;

  // Initialize on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => App.init());
  } else {
    App.init();
  }
})();
