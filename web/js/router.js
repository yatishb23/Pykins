/**
 * Pykins Client-Side Hash Router
 * Simple, lightweight SPA routing using hash-based URLs.
 */
class Router {
  constructor() {
    this.routes = [];
    this.currentRoute = null;
    this.currentParams = {};
    this.beforeHooks = [];
    this.afterHooks = [];

    window.addEventListener('hashchange', () => this._onHashChange());
    window.addEventListener('load', () => this._onHashChange());
  }

  /**
   * Register a route.
   * @param {string} pattern  - Hash path pattern, e.g. '/jobs/:id'
   * @param {Function} handler - Async render function(params)
   * @param {object} options   - { title, requiresAuth }
   */
  route(pattern, handler, options = {}) {
    const paramNames = [];
    const regexStr = pattern
      .replace(/:([^/]+)/g, (_, name) => {
        paramNames.push(name);
        return '([^/]+)';
      })
      .replace(/\//g, '\\/');

    this.routes.push({
      pattern,
      regex: new RegExp(`^${regexStr}$`),
      paramNames,
      handler,
      options,
    });
    return this;
  }

  /**
   * Navigate to a hash path.
   */
  navigate(path) {
    window.location.hash = path;
  }

  /**
   * Add a before-navigation hook. Return false to cancel.
   */
  beforeEach(hook) {
    this.beforeHooks.push(hook);
    return this;
  }

  /**
   * Add an after-navigation hook.
   */
  afterEach(hook) {
    this.afterHooks.push(hook);
    return this;
  }

  /**
   * Get the current hash path.
   */
  getPath() {
    const hash = window.location.hash.slice(1) || '/';
    return hash;
  }

  /**
   * Resolve the current hash and invoke the matching route handler.
   */
  async _onHashChange() {
    const path = this.getPath();

    // Find matching route
    let matchedRoute = null;
    let params = {};

    for (const route of this.routes) {
      const match = path.match(route.regex);
      if (match) {
        matchedRoute = route;
        route.paramNames.forEach((name, i) => {
          params[name] = decodeURIComponent(match[i + 1]);
        });
        break;
      }
    }

    // Before hooks
    for (const hook of this.beforeHooks) {
      const result = await hook(matchedRoute, params, path);
      if (result === false) return;
    }

    this.currentRoute = matchedRoute;
    this.currentParams = params;

    if (matchedRoute) {
      // Update page title
      if (matchedRoute.options.title) {
        document.title = `${matchedRoute.options.title} — Pykins`;
      }

      // Update topbar title
      const topbarTitle = document.getElementById('topbar-title');
      if (topbarTitle && matchedRoute.options.title) {
        topbarTitle.textContent = matchedRoute.options.title;
      }

      // Update active nav item
      this._updateActiveNav(matchedRoute.pattern);

      // Invoke handler
      try {
        await matchedRoute.handler(params);
      } catch (err) {
        console.error('Route handler error:', err);
        this._render404(path);
      }
    } else {
      this._render404(path);
    }

    // After hooks
    for (const hook of this.afterHooks) {
      await hook(matchedRoute, params, path);
    }
  }

  /**
   * Highlight the matching sidebar nav item.
   */
  _updateActiveNav(pattern) {
    document.querySelectorAll('.nav-item').forEach(item => {
      const route = item.getAttribute('data-route');
      if (!route) return;

      // Exact match or prefix match for sub-routes
      const isActive = (route === '/' && pattern === '/') ||
                       (route !== '/' && pattern.startsWith(route));
      item.classList.toggle('active', isActive);
    });
  }

  /**
   * Render a 404 page.
   */
  _render404(path) {
    const app = document.getElementById('app');
    if (!app) return;

    document.title = '404 — Pykins';
    const topbarTitle = document.getElementById('topbar-title');
    if (topbarTitle) topbarTitle.textContent = 'Not Found';

    app.innerHTML = `
      <div class="empty-state page-enter">
        <div class="empty-state-icon">🔍</div>
        <h2 class="empty-state-title">Page Not Found</h2>
        <p class="empty-state-desc">
          The page <code class="text-mono" style="color:var(--accent-blue)">${this._escapeHtml(path)}</code> doesn't exist.
        </p>
        <a href="#/" class="btn btn-primary">
          ← Back to Dashboard
        </a>
      </div>
    `;
  }

  _escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  /**
   * Force a re-render of the current route.
   */
  refresh() {
    this._onHashChange();
  }
}

// Global singleton
window.router = new Router();
