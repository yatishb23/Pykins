/**
 * Login / Register Component
 */
window.LoginComponent = {
  render() {
    const loginPage = document.getElementById('login-page');
    loginPage.innerHTML = `
      <div class="login-card glass-card no-hover">
        <!-- Brand -->
        <div class="login-brand">
          <div class="login-brand-logo">P</div>
          <div class="login-brand-name">Pykins</div>
          <div class="login-brand-sub">Sign in to your CI/CD server</div>
        </div>

        <!-- Tabs -->
        <div class="login-tabs">
          <button class="login-tab active" data-tab="login" onclick="LoginComponent.switchTab('login')">Sign In</button>
          <button class="login-tab" data-tab="register" onclick="LoginComponent.switchTab('register')">Register</button>
        </div>

        <!-- Error -->
        <div class="login-error" id="login-error"></div>

        <!-- Login Form -->
        <form id="login-form" onsubmit="LoginComponent.handleLogin(event)">
          <div class="form-group">
            <label class="form-label" for="login-username">Username</label>
            <input class="form-input" id="login-username" type="text" placeholder="Enter your username" required autocomplete="username">
          </div>
          <div class="form-group">
            <label class="form-label" for="login-password">Password</label>
            <input class="form-input" id="login-password" type="password" placeholder="Enter your password" required autocomplete="current-password">
          </div>
          <button type="submit" class="btn btn-primary w-full" id="login-submit">
            Sign In
          </button>
        </form>

        <!-- Register Form -->
        <form id="register-form" class="hidden" onsubmit="LoginComponent.handleRegister(event)">
          <div class="form-group">
            <label class="form-label" for="reg-username">Username</label>
            <input class="form-input" id="reg-username" type="text" placeholder="Choose a username" required autocomplete="username">
          </div>
          <div class="form-group">
            <label class="form-label" for="reg-email">Email</label>
            <input class="form-input" id="reg-email" type="email" placeholder="your@email.com" required autocomplete="email">
          </div>
          <div class="form-group">
            <label class="form-label" for="reg-password">Password</label>
            <input class="form-input" id="reg-password" type="password" placeholder="Create a password" required autocomplete="new-password">
          </div>
          <button type="submit" class="btn btn-primary w-full" id="reg-submit">
            Create Account
          </button>
        </form>
      </div>
    `;
  },

  switchTab(tab) {
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const tabs = document.querySelectorAll('.login-tab');
    const errorEl = document.getElementById('login-error');

    tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    if (errorEl) { errorEl.classList.remove('visible'); errorEl.textContent = ''; }

    if (tab === 'login') {
      loginForm.classList.remove('hidden');
      registerForm.classList.add('hidden');
    } else {
      loginForm.classList.add('hidden');
      registerForm.classList.remove('hidden');
    }
  },

  showError(msg) {
    const errorEl = document.getElementById('login-error');
    if (errorEl) {
      errorEl.textContent = msg;
      errorEl.classList.add('visible');
    }
  },

  async handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    const btn = document.getElementById('login-submit');

    if (!username || !password) {
      this.showError('Please fill in all fields.');
      return;
    }

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Signing in...';

    try {
      await window.api.login(username, password);
      window.PykeinsApp.onAuthSuccess();
    } catch (err) {
      this.showError(err.message || 'Login failed. Please try again.');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Sign In';
    }
  },

  async handleRegister(e) {
    e.preventDefault();
    const username = document.getElementById('reg-username').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const password = document.getElementById('reg-password').value;
    const btn = document.getElementById('reg-submit');

    if (!username || !email || !password) {
      this.showError('Please fill in all fields.');
      return;
    }

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Creating account...';

    try {
      await window.api.register(username, email, password);
      window.PykeinsApp.onAuthSuccess();
    } catch (err) {
      this.showError(err.message || 'Registration failed. Please try again.');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Create Account';
    }
  }
};
