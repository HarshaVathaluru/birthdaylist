document.addEventListener('DOMContentLoaded', () => {
  let birthdays = [];
  let circleMessages = [];
  let circleMembers = [];
  let memoriesList = [];
  let currentFilter = 'all';
  let currentSort = 'days_asc';
  let searchTerm = '';
  let isEphemeralBackend = false;
  let isPostgresBackend = false;
  let healthCheckPromise = null;

  // Auth State
  let token = localStorage.getItem('zenitude_admin_token');

  // DOM Elements
  const loginView = document.getElementById('login-view');
  const dashboardView = document.getElementById('dashboard-view');
  const loginForm = document.getElementById('login-form');
  const loginError = document.getElementById('login-error');
  const loginBtn = document.getElementById('login-btn');
  const togglePasswordBtn = document.getElementById('toggle-password');
  const logoutBtn = document.getElementById('logout-btn');
  const adminThemeToggle = document.getElementById('admin-theme-toggle');
  const themeBtnIcon = document.getElementById('theme-btn-icon');
  const adminUserDisplay = document.getElementById('admin-user-display');

  // Sidebar & Topbar
  const sidebar = document.getElementById('sidebar');
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const navItems = document.querySelectorAll('.sidebar-nav .nav-item');
  const contentSections = document.querySelectorAll('.content-section');
  const pageTitle = document.getElementById('page-title');
  const pageSubtitle = document.getElementById('page-subtitle');
  const searchInput = document.getElementById('search-input');
  const birthdayActionButtons = document.getElementById('birthday-action-buttons');
  const searchContainer = document.getElementById('search-container');

  // Badges & Stats
  const badgeBirthdaysCount = document.getElementById('badge-birthdays-count');
  const badgeMessagesCount = document.getElementById('badge-messages-count');
  const badgeCircleCount = document.getElementById('badge-circle-count');
  const badgeMemoriesCount = document.getElementById('badge-memories-count');
  const totalMemoriesCount = document.getElementById('total-memories-count');
  const memoriesTableBody = document.getElementById('memories-table-body');
  const memoriesEmptyState = document.getElementById('memories-empty-state');
  const statTotal = document.getElementById('stat-total');
  const statUpcoming = document.getElementById('stat-upcoming');
  const statReminders = document.getElementById('stat-reminders');
  const statRecipients = document.getElementById('stat-recipients');

  // Birthday List & Filters
  const birthdaysTableBody = document.getElementById('birthdays-table-body');
  const tableEmptyState = document.getElementById('table-empty-state');
  const filterPills = document.querySelectorAll('.filter-pill');
  const sortSelect = document.getElementById('sort-select');
  const addBirthdayBtn = document.getElementById('add-birthday-btn');
  const emptyAddBtn = document.getElementById('empty-add-btn');

  // Circle Directory
  const circleMemberForm = document.getElementById('circle-member-form');
  const circleTableBody = document.getElementById('circle-table-body');
  const circleEmptyState = document.getElementById('circle-empty-state');
  const saveBatchMembersBtn = document.getElementById('save-batch-members-btn');
  const memberRawText = document.getElementById('member_raw_text');
  const openCircleBroadcastBtn = document.getElementById('open-circle-broadcast-btn');
  const circleBroadcastModal = document.getElementById('circle-broadcast-modal');
  const circleBroadcastClose = document.getElementById('circle-broadcast-close');
  const circleBroadcastCancelBtn = document.getElementById('circle-broadcast-cancel-btn');
  const circleBroadcastForm = document.getElementById('circle-broadcast-form');
  const broadcastCelebrantSelect = document.getElementById('broadcast-celebrant-select');
  const broadcastTypeSelect = document.getElementById('broadcast-type-select');
  const broadcastCustomNote = document.getElementById('broadcast-custom-note');
  const broadcastRecipientBadge = document.getElementById('broadcast-recipient-badge');
  const circleBroadcastSubmitBtn = document.getElementById('circle-broadcast-submit-btn');

  // Import / Export
  const exportCsvBtn = document.getElementById('export-csv-btn');
  const importBtn = document.getElementById('import-btn');
  const importModal = document.getElementById('import-modal');
  const importModalClose = document.getElementById('import-modal-close');
  const importCancelBtn = document.getElementById('import-cancel-btn');
  const fileDropzone = document.getElementById('file-dropzone');
  const csvFileInput = document.getElementById('csv-file-input');
  const importText = document.getElementById('import-text');
  const executeImportBtn = document.getElementById('execute-import-btn');
  const templateCsvBtn = document.getElementById('template-csv-btn');
  const templateJsonBtn = document.getElementById('template-json-btn');
  const clearImportBtn = document.getElementById('clear-import-btn');
  const importPreviewBadge = document.getElementById('import-preview-badge');
  const importPreviewTbody = document.getElementById('import-preview-tbody');

  // Circle Moderation
  const messagesTableBody = document.getElementById('messages-table-body');
  const messagesEmptyState = document.getElementById('messages-empty-state');
  const clearAllMessagesBtn = document.getElementById('clear-all-messages-btn');

  // Settings
  const settingsForm = document.getElementById('settings-form');
  const sendTestEmailBtn = document.getElementById('send-test-email-btn');
  const testEmailTarget = document.getElementById('test-email-target');

  // Birthday Modal
  const birthdayModal = document.getElementById('birthday-modal');
  const birthdayModalClose = document.getElementById('modal-close');
  const modalCancelBtn = document.getElementById('modal-cancel-btn');
  const birthdayForm = document.getElementById('birthday-form');
  const modalTitle = document.getElementById('modal-title');
  const birthdayIdInput = document.getElementById('birthday-id');
  const photoInput = document.getElementById('photo-input');
  const choosePhotoBtn = document.getElementById('choose-photo-btn');
  const removePhotoBtn = document.getElementById('remove-photo-btn');
  const photoPreview = document.getElementById('photo-preview');

  // Vibrant Gradient Palette for Avatars
  const AVATAR_GRADIENTS = [
    'linear-gradient(135deg, #FF6B6B, #FF8E53)',
    'linear-gradient(135deg, #4ECDC4, #2C3E50)',
    'linear-gradient(135deg, #A78BFA, #F472B6)',
    'linear-gradient(135deg, #F59E0B, #EF4444)',
    'linear-gradient(135deg, #10B981, #059669)',
    'linear-gradient(135deg, #6366F1, #8B5CF6)',
    'linear-gradient(135deg, #EC4899, #8B5CF6)',
    'linear-gradient(135deg, #06B6D4, #3B82F6)',
    'linear-gradient(135deg, #F43F5E, #FB7185)',
    'linear-gradient(135deg, #14B8A6, #0D9488)'
  ];

  function getAvatarGradient(name) {
    if (!name) return AVATAR_GRADIENTS[0];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const index = Math.abs(hash) % AVATAR_GRADIENTS.length;
    return AVATAR_GRADIENTS[index];
  }

  function getInitials(name) {
    if (!name) return '🎂';
    const parts = name.trim().split(' ').filter(n => n.length > 0);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  // Theme Management
  const savedTheme = localStorage.getItem('zenitude_theme') || 'light';
  document.documentElement.setAttribute('data-theme', savedTheme);
  updateThemeIcon(savedTheme);

  if (adminThemeToggle) {
    adminThemeToggle.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') || 'light';
      const next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('zenitude_theme', next);
      updateThemeIcon(next);
    });
  }

  function updateThemeIcon(theme) {
    if (themeBtnIcon) themeBtnIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
  }

  // Resilient API Client with automatic auth headers, session expiry redirect, and safe JSON parsing
  async function apiFetch(url, options = {}) {
    const activeToken = token || localStorage.getItem('zenitude_admin_token');
    const headers = options.headers ? { ...options.headers } : {};

    if (activeToken && !headers['Authorization']) {
      headers['Authorization'] = `Bearer ${activeToken}`;
    }

    try {
      const res = await fetch(url, { cache: 'no-store', ...options, headers });

      if (res.status === 401 || res.status === 403) {
        token = null;
        localStorage.removeItem('zenitude_admin_token');
        showLogin();
        let errMsg = 'Your session has expired. Please log in again.';
        try {
          const json = await res.json();
          if (json && json.error) errMsg = json.error;
        } catch (e) {}
        showToast(errMsg, 'error');
        return { ok: false, status: res.status, data: null, error: errMsg };
      }

      let data = null;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        try {
          data = await res.json();
        } catch (e) {
          data = null;
        }
      } else {
        try {
          data = await res.text();
        } catch (e) {
          data = null;
        }
      }

      return {
        ok: res.ok,
        status: res.status,
        data,
        error: res.ok ? null : (data && data.error ? data.error : (typeof data === 'string' && data.length < 200 ? data : `Request failed (${res.status})`))
      };
    } catch (netErr) {
      console.error('[Network Error]:', netErr);
      return { ok: false, status: 0, data: null, error: 'Network connection error. Please try again.' };
    }
  }

  // Check initial authentication
  if (token) {
    showDashboard();
    apiFetch('/api/auth/verify').then(res => {
      if (!res.ok) {
        // Session expired handled cleanly by apiFetch
      }
    });
  } else {
    showLogin();
  }

  // Toggle password visibility
  if (togglePasswordBtn) {
    togglePasswordBtn.addEventListener('click', () => {
      const passField = document.getElementById('password');
      if (passField.type === 'password') {
        passField.type = 'text';
        togglePasswordBtn.innerHTML = `
          <svg class="eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
            <line x1="1" y1="1" x2="23" y2="23"></line>
          </svg>
        `;
      } else {
        passField.type = 'password';
        togglePasswordBtn.innerHTML = `
          <svg class="eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
            <circle cx="12" cy="12" r="3"></circle>
          </svg>
        `;
      }
    });
  }

  // Login Form Submission
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;

    loginError.classList.add('hidden');
    loginBtn.disabled = true;
    loginBtn.querySelector('.spinner').classList.remove('hidden');

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      const data = await res.json();
      if (res.ok && data.token) {
        token = data.token;
        localStorage.setItem('zenitude_admin_token', token);
        if (adminUserDisplay) adminUserDisplay.textContent = username;
        showDashboard();
        showToast('Authenticated successfully!', 'success');
      } else {
        loginError.textContent = data.error || 'Invalid credentials.';
        loginError.classList.remove('hidden');
      }
    } catch (err) {
      loginError.textContent = 'Network error. Please try again.';
      loginError.classList.remove('hidden');
    } finally {
      loginBtn.disabled = false;
      loginBtn.querySelector('.spinner').classList.add('hidden');
    }
  });

  // Logout Action
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      token = null;
      localStorage.removeItem('zenitude_admin_token');
      showLogin();
      showToast('Logged out.', 'info');
    });
  }

  // Mobile Sidebar Drawer Toggle & Backdrop Overlay
  let sidebarOverlay = document.getElementById('sidebar-overlay');
  if (!sidebarOverlay) {
    sidebarOverlay = document.createElement('div');
    sidebarOverlay.id = 'sidebar-overlay';
    sidebarOverlay.className = 'sidebar-overlay';
    document.body.appendChild(sidebarOverlay);
  }

  function setSidebarState(open) {
    if (!sidebar) return;
    const shouldOpen = open !== undefined ? open : !sidebar.classList.contains('open');
    sidebar.classList.toggle('open', shouldOpen);
    if (sidebarOverlay) {
      sidebarOverlay.classList.toggle('active', shouldOpen);
    }
  }

  if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setSidebarState();
    });
  }

  if (sidebarOverlay) {
    sidebarOverlay.addEventListener('click', () => {
      setSidebarState(false);
    });
  }

  // Sidebar Tab Navigation
  navItems.forEach(item => {
    item.addEventListener('click', () => {
      const targetView = item.dataset.view;
      if (!targetView) return;

      navItems.forEach(n => n.classList.remove('active'));
      item.classList.add('active');

      contentSections.forEach(section => {
        section.classList.toggle('hidden', section.id !== targetView);
      });

      // Update Topbar
      if (targetView === 'birthdays-section') {
        pageTitle.textContent = 'Birthdays';
        pageSubtitle.textContent = 'Manage celebrations, notifications, and contacts';
        searchContainer.classList.remove('hidden');
        birthdayActionButtons.classList.remove('hidden');
      } else if (targetView === 'circle-section') {
        pageTitle.textContent = 'Auto-Trigger Directory';
        pageSubtitle.textContent = 'Manage circle members who automatically receive celebration emails';
        searchContainer.classList.add('hidden');
        birthdayActionButtons.classList.add('hidden');
        fetchCircleMembers();
      } else if (targetView === 'messages-section') {
        pageTitle.textContent = 'Circle Messages';
        pageSubtitle.textContent = 'Moderate community notes and shared circle wishes';
        searchContainer.classList.add('hidden');
        birthdayActionButtons.classList.add('hidden');
        fetchCircleMessages();
      } else if (targetView === 'memories-section') {
        pageTitle.textContent = 'Workspace Memories';
        pageSubtitle.textContent = 'Review, preview, and moderate team milestone photos and stories';
        searchContainer.classList.add('hidden');
        birthdayActionButtons.classList.add('hidden');
        fetchMemoriesList();
      } else if (targetView === 'settings-section') {
        pageTitle.textContent = 'Email & SMTP';
        pageSubtitle.textContent = 'Outbound mail server configuration and diagnostics';
        searchContainer.classList.add('hidden');
        birthdayActionButtons.classList.add('hidden');
        loadSettings();
      }

      setSidebarState(false);
    });
  });

  function showLogin() {
    if (loginForm) loginForm.reset();
    const u = document.getElementById('username');
    const p = document.getElementById('password');
    if (u) u.value = '';
    if (p) p.value = '';
    loginView.classList.remove('hidden');
    dashboardView.classList.add('hidden');
  }

  function ensureStorageHealth() {
    if (!healthCheckPromise) {
      healthCheckPromise = fetch('/api/health', { cache: 'no-store' })
        .then(r => (r.ok ? r.json() : null))
        .then(h => {
          isEphemeralBackend = !!(h && h.isEphemeral);
          isPostgresBackend = !!(h && h.isPostgres);
          return h;
        })
        .catch(() => null);
    }
    return healthCheckPromise;
  }

  function showLocalMigrationBanner(localList) {
    const banner = document.getElementById('local-sync-banner');
    const countEl = document.getElementById('local-sync-count');
    if (banner && countEl && Array.isArray(localList) && localList.length > 0) {
      countEl.textContent = localList.length;
      banner.classList.remove('hidden');
    }
  }

  function hideLocalMigrationBanner() {
    const banner = document.getElementById('local-sync-banner');
    if (banner) banner.classList.add('hidden');
  }

  const migrateLocalBtn = document.getElementById('migrate-local-to-db-btn');
  if (migrateLocalBtn) {
    migrateLocalBtn.addEventListener('click', async () => {
      const store = window.ZenitudeStore;
      if (!store) return;
      const localList = store.getBirthdays();
      if (localList.length === 0) return;

      migrateLocalBtn.disabled = true;
      migrateLocalBtn.innerHTML = '<span>Syncing...</span>';
      try {
        const res = await apiFetch('/api/birthdays/bulk-import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ birthdays: localList })
        });
        if (res.ok) {
          if (store.hasNonEmpty('circleMembers')) {
            await store.syncCircleMembersToServer(apiFetch);
          }
          hideLocalMigrationBanner();
          await fetchBirthdays();
          await fetchCircleMembers();
          showToast(`Synced ${localList.length} celebrant(s) to Cloud Database!`, 'success');
        } else if (res.status !== 401) {
          showToast(res.error || 'Could not sync local list to database.', 'error');
        }
      } finally {
        migrateLocalBtn.disabled = false;
        migrateLocalBtn.innerHTML = '<span>☁️ Sync Browser List to Cloud DB</span>';
      }
    });
  }

  async function showDashboard() {
    loginView.classList.add('hidden');
    dashboardView.classList.remove('hidden');
    await ensureStorageHealth();
    fetchBirthdays();
    fetchCircleMembers();
    fetchCircleMessages();
    fetchMemoriesList();
    loadSettings();
  }

  // ===== BIRTHDAYS DATA & CRUD =====
  async function fetchBirthdays() {
    await ensureStorageHealth();
    const store = window.ZenitudeStore;

    if (isEphemeralBackend && store && store.hasStored('birthdays')) {
      birthdays = store.getBirthdays();
      updateStats();
      renderBirthdaysTable();
      // Keep warm server instance synced in background for email dispatch
      if (birthdays.length > 0) {
        const res = await apiFetch('/api/birthdays');
        if (res.ok && Array.isArray(res.data) && res.data.length === 0) {
          birthdays = await store.syncBirthdaysToServer(apiFetch);
          updateStats();
          renderBirthdaysTable();
        }
      }
      return;
    }

    const res = await apiFetch('/api/birthdays');
    if (res.ok && Array.isArray(res.data)) {
      if (isEphemeralBackend && store && res.data.length === 0 && store.hasStored('birthdays')) {
        birthdays = store.getBirthdays();
      } else if (!isEphemeralBackend) {
        if (isPostgresBackend && store && res.data.length === 0 && store.hasNonEmpty('birthdays')) {
          showLocalMigrationBanner(store.getBirthdays());
        } else if (store && res.data.length > 0) {
          hideLocalMigrationBanner();
          store.setBirthdays(res.data);
        }
        birthdays = res.data;
      } else if (store && res.data.length > 0) {
        birthdays = store.setBirthdays(res.data);
      } else {
        birthdays = res.data;
      }
      updateStats();
      renderBirthdaysTable();
    } else if (store && store.hasStored('birthdays')) {
      birthdays = store.getBirthdays();
      updateStats();
      renderBirthdaysTable();
    } else if (res.error && res.status !== 401) {
      showToast(res.error || 'Could not fetch birthdays', 'error');
    }
  }

  function updateStats() {
    const total = birthdays.length;
    const upcoming = birthdays.filter(b => b.days_until >= 0 && b.days_until <= 7).length;
    const activeReminders = birthdays.filter(b => b.reminder_enabled === 1 || b.reminder_enabled === true).length;

    if (statTotal) statTotal.textContent = total;
    if (statUpcoming) statUpcoming.textContent = upcoming;
    if (statReminders) statReminders.textContent = activeReminders;
    if (statRecipients) statRecipients.textContent = circleMembers.length;
    if (badgeBirthdaysCount) badgeBirthdaysCount.textContent = total;
  }

  // Filter Pills & Search
  filterPills.forEach(pill => {
    pill.addEventListener('click', () => {
      filterPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      currentFilter = pill.dataset.filter;
      renderBirthdaysTable();
    });
  });

  if (sortSelect) {
    sortSelect.addEventListener('change', () => {
      currentSort = sortSelect.value;
      renderBirthdaysTable();
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      searchTerm = searchInput.value.toLowerCase().trim();
      renderBirthdaysTable();
    });
  }

  function renderBirthdaysTable() {
    birthdaysTableBody.innerHTML = '';

    // Apply Filter
    let filtered = birthdays.filter(b => {
      const matchesSearch = !searchTerm || 
        b.name.toLowerCase().includes(searchTerm) || 
        b.date.includes(searchTerm);
      if (!matchesSearch) return false;

      if (currentFilter === 'today') return b.days_until === 0;
      if (currentFilter === 'week') return b.days_until >= 0 && b.days_until <= 7;
      if (currentFilter === 'month') {
        const parts = b.date.split('-').map(Number);
        const m = parts.length === 3 ? parts[1] : parts[0];
        const currentMonth = new Date().getMonth() + 1;
        return m === currentMonth;
      }
      return true;
    });

    // Apply Sort
    filtered.sort((a, b) => {
      if (currentSort === 'days_asc') return a.days_until - b.days_until;
      if (currentSort === 'name_asc') return a.name.localeCompare(b.name);
      if (currentSort === 'name_desc') return b.name.localeCompare(a.name);
      if (currentSort === 'date_asc') {
        const aParts = a.date.split('-').map(Number);
        const bParts = b.date.split('-').map(Number);
        const am = aParts.length === 3 ? aParts[1] : aParts[0];
        const ad = aParts.length === 3 ? aParts[2] : aParts[1];
        const bm = bParts.length === 3 ? bParts[1] : bParts[0];
        const bd = bParts.length === 3 ? bParts[2] : bParts[1];
        return (am * 100 + ad) - (bm * 100 + bd);
      }
      return 0;
    });

    if (filtered.length === 0) {
      tableEmptyState.classList.remove('hidden');
      return;
    }

    tableEmptyState.classList.add('hidden');

    filtered.forEach(bday => {
      const tr = document.createElement('tr');

      // Avatar
      const avatarGrad = getAvatarGradient(bday.name);
      const avatarHtml = bday.photo
        ? `<div class="user-avatar-cell"><img src="${bday.photo}" alt="${bday.name}"></div>`
        : `<div class="user-avatar-cell" style="background: ${avatarGrad};">${getInitials(bday.name)}</div>`;

      // Countdown Badge
      let countdownBadge = '';
      if (bday.days_until === 0) {
        countdownBadge = `<span class="countdown-badge badge-is-today">🎂 Today!</span>`;
      } else if (bday.days_until <= 7) {
        countdownBadge = `<span class="countdown-badge badge-is-soon">⏳ In ${bday.days_until} days</span>`;
      } else {
        countdownBadge = `<span class="countdown-badge badge-is-normal">${bday.days_until} days</span>`;
      }

      // Reminder Status
      const statusBadge = (bday.reminder_enabled === 1 || bday.reminder_enabled === true)
        ? `<span style="color: #10B981; font-weight: 700; font-size: 0.8rem;">● Auto-Alert Active</span>`
        : `<span style="color: #94A3B8; font-size: 0.8rem;">○ Paused</span>`;

      tr.innerHTML = `
        <td style="width: 50px;">${avatarHtml}</td>
        <td>
          <div class="celebrant-name-box">
            <span class="celebrant-name">${escapeHtml(bday.name)}</span>
            ${bday.email ? `<span style="font-size: 0.78rem; color: #EA580C; font-weight: 600; display: block; margin-top: 2px;">✉️ ${escapeHtml(bday.email)}</span>` : ''}
            ${bday.notes ? `<span class="celebrant-notes">${escapeHtml(bday.notes)}</span>` : ''}
          </div>
        </td>
        <td><strong>🗓️ ${formatDate(bday.date)}</strong></td>
        <td>${countdownBadge}</td>
        <td>${statusBadge}</td>
        <td>
          <div class="table-actions">
            <button type="button" class="btn-action-icon btn-edit" title="Edit Celebrant" data-id="${bday.id}">
              ✏️
            </button>
            <button type="button" class="btn-action-icon btn-delete" title="Delete Celebrant" data-id="${bday.id}">
              🗑️
            </button>
          </div>
        </td>
      `;

      // Event Listeners
      tr.querySelector('.btn-edit').addEventListener('click', () => openBirthdayModal(bday));
      tr.querySelector('.btn-delete').addEventListener('click', () => deleteBirthday(bday.id));

      birthdaysTableBody.appendChild(tr);
    });
  }

  // Instant email trigger
  function sendInstantEmail(bday) {
    window.showZenitudeConfirm({
      title: 'Dispatch Email?',
      message: `Dispatch automated celebration email for ${bday.name} to the entire Circle Directory now?`,
      icon: '📨',
      confirmText: 'Dispatch Email',
      confirmColor: 'linear-gradient(135deg, #EA580C, #F59E0B)',
      onConfirm: async () => {
        const store = window.ZenitudeStore;
        let targetId = bday.id;
        if (isEphemeralBackend && store) {
          const synced = await store.syncBirthdaysToServer(apiFetch);
          await store.syncCircleMembersToServer(apiFetch);
          const match = synced.find(x => x.name && x.name.toLowerCase() === (bday.name || '').toLowerCase());
          if (match) targetId = match.id;
        }
        const res = await apiFetch(`/api/birthdays/${targetId}/send-email`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });
        if (res.ok) {
          showToast(res.data?.message || 'Celebration email dispatched to circle!', 'success');
        } else if (res.status !== 401) {
          showToast(res.error || 'Failed to dispatch email.', 'error');
        }
      }
    });
  }

  // Delete Birthday
  function deleteBirthday(id) {
    window.showZenitudeConfirm({
      title: 'Delete Celebrant?',
      message: 'Are you sure you want to delete this celebrant from the workspace?',
      icon: '🗑️',
      confirmText: 'Delete Celebrant',
      onConfirm: async () => {
        const store = window.ZenitudeStore;
        const res = await apiFetch(`/api/birthdays/${id}`, {
          method: 'DELETE'
        });
        if (res.ok || (isEphemeralBackend && res.status === 404)) {
          if (store) {
            store.deleteBirthday(id);
            birthdays = store.getBirthdays();
            updateStats();
            renderBirthdaysTable();
          } else {
            fetchBirthdays();
          }
          showToast('Birthday deleted.', 'success');
        } else if (res.status !== 401) {
          showToast(res.error || 'Failed to delete birthday.', 'error');
        }
      }
    });
  }

  // Add / Edit Birthday Modal (Clean & Simple)
  if (addBirthdayBtn) addBirthdayBtn.addEventListener('click', () => openBirthdayModal());
  if (emptyAddBtn) emptyAddBtn.addEventListener('click', () => openBirthdayModal());
  if (birthdayModalClose) birthdayModalClose.addEventListener('click', closeBirthdayModal);
  if (modalCancelBtn) modalCancelBtn.addEventListener('click', closeBirthdayModal);

  // ============================================================================
  // CUSTOM CELEBRATION CALENDAR PICKER ENGINE (Month & Year Enabled)
  // ============================================================================
  const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  let calCurrentMonth = new Date().getMonth();
  let calCurrentYear = new Date().getFullYear();
  let calSelectedYear = calCurrentYear;
  let calSelectedMonth = calCurrentMonth;
  let calSelectedDay = new Date().getDate();

  const calTrigger = document.getElementById('date_display');
  const calHiddenInput = document.getElementById('date');
  const calPopover = document.getElementById('celebration-cal-popover');
  const calMonthSelect = document.getElementById('cal-month-select');
  const calYearSelect = document.getElementById('cal-year-select');
  const calDaysGrid = document.getElementById('cal-days-grid');
  const calPrevBtn = document.getElementById('cal-prev-btn');
  const calNextBtn = document.getElementById('cal-next-btn');
  const calTodayBtn = document.getElementById('cal-today-btn');
  const calDoneBtn = document.getElementById('cal-done-btn');

  function populateYearSelect(selectedYear = null) {
    if (!calYearSelect) return;
    const targetY = selectedYear ? parseInt(selectedYear, 10) : (calSelectedYear || new Date().getFullYear());
    calYearSelect.innerHTML = '';
    const nowY = new Date().getFullYear();
    const maxY = Math.max(nowY + 5, targetY + 2);
    const minY = Math.min(1940, targetY - 5);
    for (let y = maxY; y >= minY; y--) {
      const opt = document.createElement('option');
      opt.value = y;
      opt.textContent = y;
      if (y === targetY) opt.selected = true;
      calYearSelect.appendChild(opt);
    }
  }
  populateYearSelect();

  function setDateSelection(y, m, d) {
    calCurrentYear = y;
    calSelectedYear = y;
    calCurrentMonth = m;
    calSelectedMonth = m;
    calSelectedDay = d;
    const mm = String(m + 1).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    if (calHiddenInput) calHiddenInput.value = `${y}-${mm}-${dd}`;
    if (calTrigger) calTrigger.value = `${MONTH_NAMES[m]} ${d}, ${y}`;
  }

  function renderCelebrationCalendar() {
    if (!calDaysGrid) return;

    if (calMonthSelect) calMonthSelect.value = calCurrentMonth;
    if (calYearSelect) calYearSelect.value = calCurrentYear;

    calDaysGrid.innerHTML = '';

    const firstDayIndex = new Date(calCurrentYear, calCurrentMonth, 1).getDay();
    const daysInMonth = new Date(calCurrentYear, calCurrentMonth + 1, 0).getDate();
    const today = new Date();

    // Empty lead cells
    for (let i = 0; i < firstDayIndex; i++) {
      const emptyCell = document.createElement('div');
      emptyCell.className = 'cal-day-cell empty';
      calDaysGrid.appendChild(emptyCell);
    }

    // Days in current month
    for (let day = 1; day <= daysInMonth; day++) {
      const dayCell = document.createElement('button');
      dayCell.type = 'button';
      dayCell.className = 'cal-day-cell';
      dayCell.textContent = day;

      const isSelected = (calCurrentYear === calSelectedYear && calCurrentMonth === calSelectedMonth && day === calSelectedDay);
      const isToday = (today.getFullYear() === calCurrentYear && today.getMonth() === calCurrentMonth && today.getDate() === day);

      if (isSelected) dayCell.classList.add('selected');
      if (isToday) dayCell.classList.add('is-today');

      dayCell.addEventListener('click', (e) => {
        e.stopPropagation();
        setDateSelection(calCurrentYear, calCurrentMonth, day);
        renderCelebrationCalendar();
        if (typeof confetti === 'function') {
          confetti({ particleCount: 20, spread: 50, origin: { y: 0.6 } });
        }
        setTimeout(closeCalendarPopover, 160);
      });

      calDaysGrid.appendChild(dayCell);
    }
  }

  function openCalendarPopover() {
    if (!calPopover) return;
    calCurrentMonth = calSelectedMonth;
    calCurrentYear = calSelectedYear;
    populateYearSelect(calSelectedYear);
    renderCelebrationCalendar();
    calPopover.classList.remove('hidden');
    if (calTrigger) calTrigger.classList.add('active');
  }

  function closeCalendarPopover() {
    if (!calPopover) return;
    calPopover.classList.add('hidden');
    if (calTrigger) calTrigger.classList.remove('active');
  }

  if (calTrigger) {
    calTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (calPopover && calPopover.classList.contains('hidden')) {
        openCalendarPopover();
      } else {
        closeCalendarPopover();
      }
    });
  }

  if (calMonthSelect) {
    calMonthSelect.addEventListener('change', (e) => {
      e.stopPropagation();
      calCurrentMonth = parseInt(calMonthSelect.value, 10);
      calSelectedMonth = calCurrentMonth;
      setDateSelection(calSelectedYear, calSelectedMonth, calSelectedDay);
      renderCelebrationCalendar();
    });
  }

  if (calYearSelect) {
    calYearSelect.addEventListener('change', (e) => {
      e.stopPropagation();
      calCurrentYear = parseInt(calYearSelect.value, 10);
      calSelectedYear = calCurrentYear;
      setDateSelection(calSelectedYear, calSelectedMonth, calSelectedDay);
      renderCelebrationCalendar();
    });
  }

  if (calPrevBtn) {
    calPrevBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (calCurrentMonth === 0) {
        calCurrentMonth = 11;
        calCurrentYear--;
      } else {
        calCurrentMonth--;
      }
      calSelectedMonth = calCurrentMonth;
      calSelectedYear = calCurrentYear;
      populateYearSelect(calSelectedYear);
      setDateSelection(calSelectedYear, calSelectedMonth, calSelectedDay);
      renderCelebrationCalendar();
    });
  }

  if (calNextBtn) {
    calNextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (calCurrentMonth === 11) {
        calCurrentMonth = 0;
        calCurrentYear++;
      } else {
        calCurrentMonth++;
      }
      calSelectedMonth = calCurrentMonth;
      calSelectedYear = calCurrentYear;
      populateYearSelect(calSelectedYear);
      setDateSelection(calSelectedYear, calSelectedMonth, calSelectedDay);
      renderCelebrationCalendar();
    });
  }

  if (calTodayBtn) {
    calTodayBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const t = new Date();
      populateYearSelect(t.getFullYear());
      setDateSelection(t.getFullYear(), t.getMonth(), t.getDate());
      renderCelebrationCalendar();
      closeCalendarPopover();
    });
  }

  if (calDoneBtn) {
    calDoneBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setDateSelection(calCurrentYear, calCurrentMonth, calSelectedDay);
      closeCalendarPopover();
    });
  }

  // Click outside to close calendar
  document.addEventListener('click', (e) => {
    if (calPopover && !calPopover.classList.contains('hidden')) {
      if (!calPopover.contains(e.target) && e.target !== calTrigger) {
        closeCalendarPopover();
      }
    }
  });

  let photoRemoved = false;

  function openBirthdayModal(bday = null) {
    birthdayForm.reset();
    photoInput.value = '';
    photoRemoved = false;
    photoPreview.innerHTML = '<span>📷</span>';
    removePhotoBtn.classList.add('hidden');
    closeCalendarPopover();

    if (bday) {
      modalTitle.textContent = 'Edit Celebrant';
      birthdayIdInput.value = bday.id;
      document.getElementById('name').value = bday.name || '';
      document.getElementById('email').value = bday.email || '';
      
      // Parse date with year if present
      if (bday.date) {
        const parts = bday.date.split(/[-/.]/).map(Number);
        let y = new Date().getFullYear(), m = 0, d = 1;
        if (parts.length === 3) {
          if (parts[0] > 1000) {
            y = parts[0];
            m = parts[1] - 1;
            d = parts[2];
          } else if (parts[2] > 1000) {
            y = parts[2];
            m = parts[1] - 1;
            d = parts[0];
          }
        } else if (parts.length === 2) {
          m = parts[0] - 1;
          d = parts[1];
          y = new Date().getFullYear();
        }
        populateYearSelect(y);
        setDateSelection(y, m, d);
      } else {
        const t = new Date();
        populateYearSelect(t.getFullYear());
        setDateSelection(t.getFullYear(), t.getMonth(), t.getDate());
      }
      
      document.getElementById('remind_days_before').value = bday.remind_days_before || 2;
      document.getElementById('notes').value = bday.notes || '';
      document.getElementById('is_active').checked = bday.reminder_enabled === 1 || bday.reminder_enabled === true;

      if (bday.photo) {
        photoPreview.innerHTML = `<img src="${bday.photo}" alt="${bday.name}">`;
        removePhotoBtn.classList.remove('hidden');
      }
    } else {
      modalTitle.textContent = 'Add Celebrant';
      birthdayIdInput.value = '';
      document.getElementById('email').value = '';
      const today = new Date();
      populateYearSelect(today.getFullYear());
      setDateSelection(today.getFullYear(), today.getMonth(), today.getDate());
      document.getElementById('remind_days_before').value = 2;
      document.getElementById('is_active').checked = true;
    }

    birthdayModal.classList.remove('hidden');
  }

  function closeBirthdayModal() {
    closeCalendarPopover();
    birthdayModal.classList.add('hidden');
  }

  // Photo Choose / Remove
  if (choosePhotoBtn) {
    choosePhotoBtn.addEventListener('click', () => photoInput.click());
  }
  if (photoInput) {
    photoInput.addEventListener('change', () => {
      const file = photoInput.files[0];
      if (file) {
        photoRemoved = false;
        const reader = new FileReader();
        reader.onload = (e) => {
          photoPreview.innerHTML = `<img src="${e.target.result}" alt="Preview">`;
          removePhotoBtn.classList.remove('hidden');
        };
        reader.readAsDataURL(file);
      }
    });
  }
  if (removePhotoBtn) {
    removePhotoBtn.addEventListener('click', () => {
      photoInput.value = '';
      photoRemoved = true;
      photoPreview.innerHTML = '<span>📷</span>';
      removePhotoBtn.classList.add('hidden');
    });
  }

  function normalizeDateInput(str) {
    if (!str) return '';
    const parts = str.trim().split(/[-/.]/).map(Number);
    if (parts.length === 3) {
      let y, m, d;
      if (parts[0] > 1000) {
        y = parts[0];
        m = parts[1];
        d = parts[2];
      } else if (parts[2] > 1000) {
        y = parts[2];
        m = parts[1];
        d = parts[0];
      } else {
        y = parts[0];
        m = parts[1];
        d = parts[2];
      }
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    } else if (parts.length === 2) {
      let m = parts[0];
      let d = parts[1];
      return `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return str.trim();
  }

  // Birthday Form Submit
  birthdayForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const store = window.ZenitudeStore;
    const id = birthdayIdInput.value;
    const isEdit = !!id;

    const nameVal = document.getElementById('name').value.trim();
    const emailVal = document.getElementById('email').value.trim();
    const rawDate = document.getElementById('date').value.trim();
    const normalizedDate = normalizeDateInput(rawDate);
    const remindDaysVal = document.getElementById('remind_days_before').value;
    const notesVal = document.getElementById('notes').value.trim();
    const reminderVal = document.getElementById('is_active').checked ? '1' : '0';

    let resizedPhotoData = null;
    if (photoInput.files[0]) {
      resizedPhotoData = store ? await store.fileToResizedDataUrl(photoInput.files[0]) : null;
    }

    const buildFormData = () => {
      const fd = new FormData();
      fd.append('name', nameVal);
      fd.append('email', emailVal);
      fd.append('date', normalizedDate);
      fd.append('remind_days_before', remindDaysVal);
      fd.append('notes', notesVal);
      fd.append('reminder_enabled', reminderVal);
      if (resizedPhotoData) {
        fd.append('photo_data', resizedPhotoData);
      } else if (photoInput.files[0]) {
        fd.append('photo', photoInput.files[0]);
      } else if (photoRemoved) {
        fd.append('remove_photo', '1');
      }
      return fd;
    };

    const url = isEdit ? `/api/birthdays/${id}` : '/api/birthdays';
    const method = isEdit ? 'PUT' : 'POST';

    let res = await apiFetch(url, {
      method,
      body: buildFormData()
    });

    // If serverless cold-started and lost the previous /tmp ID during edit, re-create on server
    if (isEdit && res.status === 404 && isEphemeralBackend) {
      res = await apiFetch('/api/birthdays', {
        method: 'POST',
        body: buildFormData()
      });
    }

    if (res.ok) {
      if (store) {
        const existingLocal = isEdit ? birthdays.find(b => String(b.id) === String(id)) : null;
        if (isEdit && res.data && String(res.data.id) !== String(id)) {
          store.deleteBirthday(id);
        }
        store.upsertBirthday({
          ...(res.data || {}),
          id: (res.data && res.data.id) || (isEdit ? id : undefined),
          name: nameVal,
          email: emailVal || null,
          date: normalizedDate,
          remind_days_before: parseInt(remindDaysVal || '2', 10),
          notes: notesVal || null,
          reminder_enabled: reminderVal === '1' ? 1 : 0,
          photo: photoRemoved ? null : (resizedPhotoData || (res.data && res.data.photo) || (existingLocal && existingLocal.photo) || null)
        });
        birthdays = store.getBirthdays();
        updateStats();
        renderBirthdaysTable();
      } else {
        fetchBirthdays();
      }
      showToast(isEdit ? 'Celebrant updated!' : 'Celebrant added!', 'success');
      closeBirthdayModal();
    } else if (res.status !== 401) {
      showToast(res.error || 'Failed to save birthday.', 'error');
    }
  });

  // ===== AUTO-TRIGGER CIRCLE MEMBERS DIRECTORY =====
  async function fetchCircleMembers() {
    await ensureStorageHealth();
    const store = window.ZenitudeStore;

    if (isEphemeralBackend && store && store.hasStored('circleMembers')) {
      circleMembers = store.getCircleMembers();
      if (badgeCircleCount) badgeCircleCount.textContent = circleMembers.length;
      if (statRecipients) statRecipients.textContent = circleMembers.length;
      renderCircleMembersTable();
      const res = await apiFetch('/api/circle-members');
      if (res.ok && Array.isArray(res.data) && res.data.length === 0 && circleMembers.length > 0) {
        circleMembers = await store.syncCircleMembersToServer(apiFetch);
        if (badgeCircleCount) badgeCircleCount.textContent = circleMembers.length;
        if (statRecipients) statRecipients.textContent = circleMembers.length;
        renderCircleMembersTable();
      }
      return;
    }

    const res = await apiFetch('/api/circle-members');
    if (res.ok && Array.isArray(res.data)) {
      circleMembers = (store && (!isEphemeralBackend || res.data.length > 0)) ? store.setCircleMembers(res.data) : res.data;
      if (badgeCircleCount) badgeCircleCount.textContent = circleMembers.length;
      if (statRecipients) statRecipients.textContent = circleMembers.length;
      renderCircleMembersTable();
    } else if (store && store.hasStored('circleMembers')) {
      circleMembers = store.getCircleMembers();
      if (badgeCircleCount) badgeCircleCount.textContent = circleMembers.length;
      if (statRecipients) statRecipients.textContent = circleMembers.length;
      renderCircleMembersTable();
    }
  }

  function renderCircleMembersTable() {
    circleTableBody.innerHTML = '';

    if (circleMembers.length === 0) {
      circleEmptyState.classList.remove('hidden');
      return;
    }

    circleEmptyState.classList.add('hidden');

    circleMembers.forEach(member => {
      const tr = document.createElement('tr');
      const avatarGrad = getAvatarGradient(member.name || member.email);

      tr.innerHTML = `
        <td>
          <div style="display: flex; align-items: center; gap: 10px;">
            <div class="user-avatar-cell" style="background: ${avatarGrad}; width: 34px; height: 34px; font-size: 0.75rem;">
              ${getInitials(member.name || member.email)}
            </div>
            <strong>${escapeHtml(member.name || 'Circle Member')}</strong>
          </div>
        </td>
        <td><span style="color: var(--dark-soft); font-weight: 600;">${escapeHtml(member.email)}</span></td>
        <td style="text-align: right;">
          <button type="button" class="btn-action-icon btn-delete" title="Delete Member" data-id="${member.id}">
            🗑️
          </button>
        </td>
      `;

      tr.querySelector('.btn-delete').addEventListener('click', () => {
        window.showZenitudeConfirm({
          title: 'Remove Member?',
          message: `Remove ${member.name || member.email} from circle auto-trigger list?`,
          icon: '🗑️',
          confirmText: 'Remove Member',
          onConfirm: async () => {
            const store = window.ZenitudeStore;
            const res = await apiFetch(`/api/circle-members/${member.id}`, {
              method: 'DELETE'
            });
            if (res.ok || (isEphemeralBackend && res.status === 404)) {
              if (store) {
                store.deleteCircleMember(member.id);
                circleMembers = store.getCircleMembers();
                if (badgeCircleCount) badgeCircleCount.textContent = circleMembers.length;
                if (statRecipients) statRecipients.textContent = circleMembers.length;
                renderCircleMembersTable();
              } else {
                fetchCircleMembers();
              }
              showToast('Member removed from directory.', 'success');
            } else if (res.status !== 401) {
              showToast(res.error || 'Error removing member.', 'error');
            }
          }
        });
      });

      circleTableBody.appendChild(tr);
    });
  }

  if (circleMemberForm) {
    circleMemberForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('member_name').value.trim();
      const email = document.getElementById('member_email').value.trim();

      if (!email) return;

      const res = await apiFetch('/api/circle-members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email })
      });

      if (res.ok) {
        if (window.ZenitudeStore) {
          window.ZenitudeStore.upsertCircleMembers([{ name: name || null, email }]);
        }
        showToast('Circle member added!', 'success');
        circleMemberForm.reset();
        const serverMembers = await apiFetch('/api/circle-members');
        if (serverMembers.ok && Array.isArray(serverMembers.data) && window.ZenitudeStore) {
          circleMembers = window.ZenitudeStore.setCircleMembers(serverMembers.data);
          if (badgeCircleCount) badgeCircleCount.textContent = circleMembers.length;
          if (statRecipients) statRecipients.textContent = circleMembers.length;
          renderCircleMembersTable();
        } else {
          fetchCircleMembers();
        }
      } else if (res.status !== 401) {
        showToast(res.error || 'Failed to add member.', 'error');
      }
    });
  }

  if (saveBatchMembersBtn) {
    saveBatchMembersBtn.addEventListener('click', async () => {
      const raw = memberRawText.value.trim();
      if (!raw) {
        showToast('Paste member names and emails first.', 'error');
        return;
      }

      const res = await apiFetch('/api/circle-members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw_text: raw })
      });

      if (res.ok) {
        if (window.ZenitudeStore) {
          const parsedEntries = raw.split(/[\n\r]+/).map(l => l.trim()).filter(Boolean).map(line => {
            const angleMatch = line.match(/^([^<]+)<([^>]+)>$/);
            if (angleMatch) return { name: angleMatch[1].trim(), email: angleMatch[2].trim() };
            if (line.includes(',')) {
              const parts = line.split(',');
              const p0 = parts[0].trim();
              const p1 = (parts[1] || '').trim();
              if (p1.includes('@')) return { name: p0, email: p1 };
              if (p0.includes('@')) return { name: p1, email: p0 };
            }
            if (line.includes('@')) return { name: null, email: line };
            return null;
          }).filter(Boolean);
          window.ZenitudeStore.upsertCircleMembers(parsedEntries);
        }
        showToast(res.data?.message || 'Circle members ingested!', 'success');
        memberRawText.value = '';
        const serverMembers = await apiFetch('/api/circle-members');
        if (serverMembers.ok && Array.isArray(serverMembers.data) && window.ZenitudeStore) {
          circleMembers = window.ZenitudeStore.setCircleMembers(serverMembers.data);
          if (badgeCircleCount) badgeCircleCount.textContent = circleMembers.length;
          if (statRecipients) statRecipients.textContent = circleMembers.length;
          renderCircleMembersTable();
        } else {
          fetchCircleMembers();
        }
      } else if (res.status !== 401) {
        showToast(res.error || 'Failed to ingest members.', 'error');
      }
    });
  }

  // ===== MANUAL CIRCLE CELEBRATION BROADCAST DISPATCH =====
  function getSelectedBroadcastBirthday() {
    if (!broadcastCelebrantSelect) return null;
    const selectedId = parseInt(broadcastCelebrantSelect.value, 10);
    return birthdays.find(b => b.id === selectedId) || null;
  }

  function updateBroadcastTypeOptions() {
    if (!broadcastTypeSelect) return;
    const bday = getSelectedBroadcastBirthday();
    if (!bday) return;

    const configuredDays = bday.remind_days_before !== undefined ? bday.remind_days_before : 2;
    const isToday = bday.days_until === 0;

    broadcastTypeSelect.innerHTML = `
      <option value="2">⏰ 2-Day Advance Alert ("Upcoming in 2 Days — Plan Wishes")</option>
      <option value="1">⏰ 1-Day Advance Alert ("Upcoming Tomorrow — Final Reminder")</option>
      <option value="configured">⏰ Configured Advance Alert (${configuredDays} Days Before for ${escapeHtml(bday.name)})</option>
      <option value="0">🎉 Today's Birthday Celebration ("Happy Birthday Today!")</option>
      <option value="actual">🗓️ Actual Calendar Countdown (In ${bday.days_until} Days • ${formatDate(bday.date)})</option>
    `;

    // Smart default selection
    if (isToday) {
      broadcastTypeSelect.value = '0';
    } else if (bday.days_until === 2) {
      broadcastTypeSelect.value = '2';
    } else if (bday.days_until === 1) {
      broadcastTypeSelect.value = '1';
    } else if (configuredDays) {
      broadcastTypeSelect.value = 'configured';
    } else {
      broadcastTypeSelect.value = '2';
    }
  }

  function openCircleBroadcastModal() {
    if (!birthdays || birthdays.length === 0) {
      showToast('No celebrants found in the workspace. Please add a birthday first.', 'warning');
      return;
    }

    if (!circleMembers || circleMembers.length === 0) {
      showToast('No circle members in directory. Please add members first.', 'warning');
      return;
    }

    if (broadcastRecipientBadge) {
      broadcastRecipientBadge.textContent = `${circleMembers.length} Member${circleMembers.length !== 1 ? 's' : ''}`;
    }

    if (broadcastCelebrantSelect) {
      broadcastCelebrantSelect.innerHTML = '';
      
      // Sort birthdays by days_until ascending (Today / nearest upcoming first)
      const sortedBirthdays = [...birthdays].sort((a, b) => (a.days_until ?? 999) - (b.days_until ?? 999));
      
      sortedBirthdays.forEach(b => {
        const opt = document.createElement('option');
        opt.value = b.id;
        let prefix = '🗓️';
        let countdownText = '';
        if (b.days_until === 0) {
          prefix = '🎂';
          countdownText = ' — (TODAY!)';
        } else if (b.days_until > 0 && b.days_until <= 7) {
          prefix = '⏳';
          countdownText = ` — (In ${b.days_until} day${b.days_until !== 1 ? 's' : ''})`;
        } else {
          countdownText = ` — (${formatDate(b.date)} • in ${b.days_until}d)`;
        }
        opt.textContent = `${prefix} ${b.name}${countdownText}`;
        broadcastCelebrantSelect.appendChild(opt);
      });

      updateBroadcastTypeOptions();
    }

    if (broadcastCustomNote) broadcastCustomNote.value = '';
    if (circleBroadcastModal) circleBroadcastModal.classList.remove('hidden');
  }

  function closeCircleBroadcastModal() {
    if (circleBroadcastModal) circleBroadcastModal.classList.add('hidden');
  }

  if (broadcastCelebrantSelect) {
    broadcastCelebrantSelect.addEventListener('change', updateBroadcastTypeOptions);
  }

  if (openCircleBroadcastBtn) {
    openCircleBroadcastBtn.addEventListener('click', openCircleBroadcastModal);
  }

  if (circleBroadcastClose) {
    circleBroadcastClose.addEventListener('click', closeCircleBroadcastModal);
  }

  if (circleBroadcastCancelBtn) {
    circleBroadcastCancelBtn.addEventListener('click', closeCircleBroadcastModal);
  }

  if (circleBroadcastForm) {
    circleBroadcastForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const birthdayId = broadcastCelebrantSelect ? broadcastCelebrantSelect.value : null;
      const customMessage = broadcastCustomNote ? broadcastCustomNote.value.trim() : '';
      const selectedBday = getSelectedBroadcastBirthday();

      if (!birthdayId || !selectedBday) {
        showToast('Please select a birthday celebrant.', 'error');
        return;
      }

      // Determine days_until to send
      let daysUntilToSend = selectedBday.days_until;
      if (broadcastTypeSelect) {
        const typeVal = broadcastTypeSelect.value;
        if (typeVal === 'configured') {
          daysUntilToSend = selectedBday.remind_days_before !== undefined ? selectedBday.remind_days_before : 2;
        } else if (typeVal === 'actual') {
          daysUntilToSend = selectedBday.days_until;
        } else {
          daysUntilToSend = parseInt(typeVal, 10);
        }
      }

      if (circleBroadcastSubmitBtn) {
        circleBroadcastSubmitBtn.disabled = true;
        const spinner = circleBroadcastSubmitBtn.querySelector('.spinner');
        if (spinner) spinner.classList.remove('hidden');
      }

      try {
        const store = window.ZenitudeStore;
        let targetBirthdayId = birthdayId;
        if (isEphemeralBackend && store) {
          const syncedBdays = await store.syncBirthdaysToServer(apiFetch);
          await store.syncCircleMembersToServer(apiFetch);
          const match = syncedBdays.find(b => b.name && b.name.toLowerCase() === (selectedBday.name || '').toLowerCase());
          if (match) targetBirthdayId = match.id;
        }
        const res = await apiFetch('/api/circle-members/trigger-broadcast', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            birthday_id: targetBirthdayId,
            days_until: daysUntilToSend,
            custom_message: customMessage || undefined
          })
        });

        if (res.ok) {
          showToast(res.data?.message || 'Celebration email dispatched to all circle directory members!', 'success');
          closeCircleBroadcastModal();
        } else if (res.status !== 401) {
          showToast(res.error || 'Failed to dispatch emails.', 'error');
        }
      } catch (err) {
        showToast('Network error dispatching emails.', 'error');
      } finally {
        if (circleBroadcastSubmitBtn) {
          circleBroadcastSubmitBtn.disabled = false;
          const spinner = circleBroadcastSubmitBtn.querySelector('.spinner');
          if (spinner) spinner.classList.add('hidden');
        }
      }
    });
  }

  // ===== CSV EXPORT & IMPORT =====
  if (exportCsvBtn) {
    exportCsvBtn.addEventListener('click', async () => {
      const activeToken = token || localStorage.getItem('zenitude_admin_token');

      const downloadCsvBlob = (csvString, filename) => {
        const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          if (a.parentNode) a.parentNode.removeChild(a);
          window.URL.revokeObjectURL(url);
        }, 300);
      };

      const dateStr = new Date().toISOString().slice(0, 10);
      const filename = `Zenitude_Birthdays_${dateStr}.csv`;

      // 1. Try server endpoint first
      try {
        if (activeToken) {
          const res = await fetch(`/api/birthdays/export/csv?token=${encodeURIComponent(activeToken)}`, {
            headers: { 'Authorization': `Bearer ${activeToken}` }
          });
          if (res.ok) {
            const csvText = await res.text();
            downloadCsvBlob(csvText, filename);
            showToast('CSV Export downloaded successfully!', 'success');
            return;
          }
        }
      } catch (err) {
        console.warn('Server CSV export failed, falling back to local dataset...', err);
      }

      // 2. Resilient Client-side dataset fallback
      try {
        if (birthdays && birthdays.length > 0) {
          const rows = [['Name', 'Email', 'Date', 'AdvanceAlertDays', 'Notes', 'ReminderEnabled']];
          for (const b of birthdays) {
            const escapedName = `"${(b.name || '').replace(/"/g, '""')}"`;
            const escapedEmail = `"${(b.email || '').replace(/"/g, '""')}"`;
            const escapedNotes = `"${(b.notes || '').replace(/"/g, '""')}"`;
            const alertDays = b.remind_days_before || 2;
            rows.push([escapedName, escapedEmail, b.date || '', alertDays, escapedNotes, b.reminder_enabled ?? 1].join(','));
          }
          downloadCsvBlob(rows.join('\n'), filename);
          showToast('CSV Export downloaded successfully!', 'success');
        } else {
          showToast('No birthday records available to export.', 'info');
        }
      } catch (fallbackErr) {
        console.error('CSV export fallback error:', fallbackErr);
        showToast('Error downloading CSV export.', 'error');
      }
    });
  }

  if (importBtn) {
    importBtn.addEventListener('click', () => {
      importText.value = '';
      csvFileInput.value = '';
      updateImportPreview();
      importModal.classList.remove('hidden');
    });
  }

  if (importModalClose) importModalClose.addEventListener('click', () => importModal.classList.add('hidden'));
  if (importCancelBtn) importCancelBtn.addEventListener('click', () => importModal.classList.add('hidden'));

  // Quick Template Buttons
  if (templateCsvBtn) {
    templateCsvBtn.addEventListener('click', () => {
      importText.value = `Name, Email, Date, AdvanceAlertDays, Notes\nHarsha Vathaluru, harsha@example.com, 09-08, 2, Lead Engineer\nPriya Patel, priya@example.com, 24-09-1995, 2, Reading & Hiking\nAarav Sharma, aarav@zenitude.com, 10-15, 3, Marathon Runner`;
      updateImportPreview();
    });
  }

  if (templateJsonBtn) {
    templateJsonBtn.addEventListener('click', () => {
      importText.value = JSON.stringify([
        { name: "Harsha Vathaluru", email: "harsha@example.com", date: "09-08", notes: "Lead Engineer", remind_days_before: 2 },
        { name: "Priya Patel", email: "priya@example.com", date: "24-09-1995", notes: "Reading & Hiking", remind_days_before: 2 }
      ], null, 2);
      updateImportPreview();
    });
  }

  if (clearImportBtn) {
    clearImportBtn.addEventListener('click', () => {
      importText.value = '';
      csvFileInput.value = '';
      updateImportPreview();
    });
  }

  if (fileDropzone) {
    fileDropzone.addEventListener('click', () => csvFileInput.click());
    csvFileInput.addEventListener('change', () => {
      const file = csvFileInput.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (e) => {
          importText.value = e.target.result;
          updateImportPreview();
          showToast(`Loaded ${file.name}`, 'info');
        };
        reader.readAsText(file);
      }
    });
  }

  if (importText) {
    importText.addEventListener('input', () => updateImportPreview());
    importText.addEventListener('change', () => updateImportPreview());
  }

  function updateImportPreview() {
    if (!importPreviewTbody || !importPreviewBadge) return;
    const raw = importText ? importText.value.trim() : '';
    if (!raw) {
      importPreviewBadge.textContent = '0 Records Detected';
      importPreviewBadge.style.background = '#64748B';
      importPreviewTbody.innerHTML = `
        <tr>
          <td colspan="5" style="text-align: center; color: var(--text-muted); padding: 18px 10px;">
            Paste data or choose a file above to preview recognized records before importing.
          </td>
        </tr>
      `;
      return;
    }

    const items = parseImportData(raw);
    importPreviewBadge.textContent = `${items.length} Record${items.length !== 1 ? 's' : ''} Ready`;
    importPreviewBadge.style.background = items.length > 0 ? '#10B981' : '#EF4444';

    if (items.length === 0) {
      importPreviewTbody.innerHTML = `
        <tr>
          <td colspan="5" style="text-align: center; color: #EF4444; padding: 18px 10px; font-weight: 600;">
            ⚠️ Could not recognize valid records. Please verify name and celebration date format.
          </td>
        </tr>
      `;
      return;
    }

    importPreviewTbody.innerHTML = '';
    items.forEach(item => {
      const tr = document.createElement('tr');
      const emailDisplay = item.email ? `<span style="color: #EA580C; font-weight: 600;">${escapeHtml(item.email)}</span>` : '<span style="color: #94A3B8;">—</span>';
      const notesDisplay = item.notes ? escapeHtml(item.notes) : '<span style="color: #94A3B8;">—</span>';
      
      tr.innerHTML = `
        <td style="padding: 6px 10px; font-weight: 700; color: var(--text-heading);">${escapeHtml(item.name)}</td>
        <td style="padding: 6px 10px;">${emailDisplay}</td>
        <td style="padding: 6px 10px;"><span style="background: rgba(79,70,229,0.1); color: #4F46E5; padding: 2px 7px; border-radius: 4px; font-weight: 700;">🗓️ ${formatDate(item.date)}</span></td>
        <td style="padding: 6px 10px; color: var(--text-muted);">${item.remind_days_before}d</td>
        <td style="padding: 6px 10px; max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${notesDisplay}</td>
      `;
      importPreviewTbody.appendChild(tr);
    });
  }

  if (executeImportBtn) {
    executeImportBtn.addEventListener('click', async () => {
      const raw = importText.value.trim();
      if (!raw) {
        showToast('Please paste data or choose a file first.', 'error');
        return;
      }

      const parsedBirthdays = parseImportData(raw);
      if (parsedBirthdays.length === 0) {
        showToast('Could not parse any valid records. Please check the date format.', 'error');
        return;
      }

      executeImportBtn.disabled = true;
      executeImportBtn.innerHTML = '<span>Importing...</span>';

      try {
        const store = window.ZenitudeStore;
        if (isEphemeralBackend && store) {
          birthdays = store.mergeImportedBirthdays(parsedBirthdays);
          updateStats();
          renderBirthdaysTable();
        }

        const res = await apiFetch('/api/birthdays/bulk-import', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ birthdays: parsedBirthdays })
        });

        if (res.ok) {
          hideLocalMigrationBanner();
          if (store && isEphemeralBackend) {
            const freshRes = await apiFetch('/api/birthdays');
            if (freshRes.ok && Array.isArray(freshRes.data) && freshRes.data.length > 0) {
              // Merge server IDs into local records without ever dropping local items across split Vercel instances
              const existingLocal = store.getBirthdays();
              const merged = existingLocal.map(lb => {
                const match = freshRes.data.find(sb => sb.name && lb.name && sb.name.toLowerCase() === lb.name.toLowerCase());
                return match ? { ...lb, id: match.id, photo: lb.photo || match.photo || null } : lb;
              });
              for (const sb of freshRes.data) {
                const exists = merged.some(lb => lb.name && sb.name && lb.name.toLowerCase() === sb.name.toLowerCase());
                if (!exists) merged.push(sb);
              }
              birthdays = store.setBirthdays(merged);
              updateStats();
              renderBirthdaysTable();
            }
          } else {
            await fetchBirthdays();
          }
          showToast(res.data?.message || `Successfully processed ${parsedBirthdays.length} celebrant(s)!`, 'success');
          importModal.classList.add('hidden');
        } else if (res.status !== 401) {
          showToast(res.error || 'Import failed.', 'error');
        }
      } catch (err) {
        showToast('Network error during import.', 'error');
      } finally {
        executeImportBtn.disabled = false;
        executeImportBtn.innerHTML = '<span>Execute Import</span>';
      }
    });
  }

  function parseCsvLine(text) {
    const result = [];
    let cur = '';
    let inQuotes = false;
    const sep = (text.includes('\t') && !text.includes(',')) ? '\t' : (text.includes(';') && !text.includes(',')) ? ';' : ',';
    
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (inQuotes && text[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (c === sep && !inQuotes) {
        result.push(cur.trim());
        cur = '';
      } else {
        cur += c;
      }
    }
    result.push(cur.trim());
    return result;
  }

  function parseImportData(rawText) {
    const text = (rawText || '').trim();
    if (!text) return [];

    // 1. JSON Array Support
    if (text.startsWith('[') || text.startsWith('{')) {
      try {
        const parsed = JSON.parse(text);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        return list.map(item => ({
          name: (item.name || item.celebrant || item.fullName || '').trim(),
          email: (item.email || item.mail || '').trim() || null,
          date: normalizeDateInput(item.date || item.birthday || item.dob || ''),
          notes: (item.notes || item.note || item.description || '').trim() || null,
          remind_days_before: parseInt(item.remind_days_before || item.advance_days || item.alertDays || 2, 10),
          reminder_enabled: item.reminder_enabled !== undefined ? (item.reminder_enabled ? 1 : 0) : 1
        })).filter(b => b.name && b.date);
      } catch (e) {}
    }

    // 2. CSV / TSV / Semicolon Delimited Parsing
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) return [];

    let nameIdx = -1, emailIdx = -1, dateIdx = -1, notesIdx = -1, alertIdx = -1, reminderIdx = -1;
    let hasHeader = false;

    const firstLineTokens = parseCsvLine(lines[0]).map(s => s.toLowerCase().replace(/[^a-z0-9]/g, ''));
    if (firstLineTokens.some(t => t.includes('name') || t.includes('date') || t.includes('email') || t.includes('birthday') || t.includes('bday') || t.includes('dob'))) {
      hasHeader = true;
      firstLineTokens.forEach((token, idx) => {
        if (token.includes('name') || token.includes('celebrant') || token.includes('person')) nameIdx = idx;
        else if (token.includes('mail')) emailIdx = idx;
        else if (token.includes('date') || token.includes('birthday') || token.includes('bday') || token.includes('dob')) dateIdx = idx;
        else if (token.includes('note') || token.includes('bio') || token.includes('desc') || token.includes('hobb')) notesIdx = idx;
        else if (token.includes('alert') || token.includes('advance') || token.includes('days') || token.includes('reminddays') || token.includes('advancealertdays')) alertIdx = idx;
        else if (token.includes('remind') || token.includes('status') || token.includes('active') || token.includes('reminderenabled')) reminderIdx = idx;
      });
    }

    const results = [];
    const startRow = hasHeader ? 1 : 0;

    for (let i = startRow; i < lines.length; i++) {
      const rawCols = parseCsvLine(lines[i]);
      if (rawCols.length === 0 || (rawCols.length === 1 && !rawCols[0])) continue;

      let name = '', email = '', date = '', notes = '', alertDays = 2, reminderEnabled = 1;

      if (hasHeader && (nameIdx >= 0 || dateIdx >= 0)) {
        name = nameIdx >= 0 && rawCols[nameIdx] ? rawCols[nameIdx] : '';
        email = emailIdx >= 0 && rawCols[emailIdx] ? rawCols[emailIdx] : '';
        date = dateIdx >= 0 && rawCols[dateIdx] ? rawCols[dateIdx] : '';
        notes = notesIdx >= 0 && rawCols[notesIdx] ? rawCols[notesIdx] : '';
        if (alertIdx >= 0 && rawCols[alertIdx]) alertDays = parseInt(rawCols[alertIdx], 10) || 2;
        if (reminderIdx >= 0 && rawCols[reminderIdx]) {
          const v = String(rawCols[reminderIdx]).toLowerCase();
          reminderEnabled = (v === '0' || v === 'false' || v === 'no' || v === 'paused') ? 0 : 1;
        }
      } else {
        // Heuristic classification when no headers exist
        const cols = rawCols.map(c => c.trim());
        // Check for email
        const eIdx = cols.findIndex(c => c.includes('@'));
        if (eIdx !== -1) {
          email = cols[eIdx];
          cols.splice(eIdx, 1);
        }
        // Check for date (contains numbers and separator or month keyword)
        const dIdx = cols.findIndex(c => /[0-9]/.test(c) && (c.includes('-') || c.includes('/') || c.includes('.') || Object.keys(MONTH_NAMES).some(m => c.toLowerCase().includes(m.toLowerCase()))));
        if (dIdx !== -1) {
          date = cols[dIdx];
          cols.splice(dIdx, 1);
        }
        // First remaining column is name
        if (cols.length > 0) {
          name = cols.shift();
        }
        // Remaining columns form notes
        if (cols.length > 0) {
          notes = cols.join(', ');
        }
      }

      const cleanName = name.replace(/^["']|["']$/g, '').trim();
      const cleanDate = normalizeDateInput(date);

      if (cleanName && cleanDate) {
        results.push({
          name: cleanName,
          email: email.replace(/^["']|["']$/g, '').trim() || null,
          date: cleanDate,
          notes: notes.replace(/^["']|["']$/g, '').trim() || null,
          remind_days_before: alertDays,
          reminder_enabled: reminderEnabled
        });
      }
    }

    return results;
  }

  // ===== CIRCLE CHAT MODERATION =====
  async function fetchCircleMessages() {
    await ensureStorageHealth();
    const store = window.ZenitudeStore;
    if (isEphemeralBackend && store && store.hasStored('messages')) {
      circleMessages = store.getMessages();
      if (badgeMessagesCount) badgeMessagesCount.textContent = circleMessages.length;
      renderMessagesTable();
      return;
    }

    const res = await apiFetch('/api/messages');
    if (res.ok && Array.isArray(res.data)) {
      circleMessages = (store && (!isEphemeralBackend || res.data.length > 0)) ? store.setMessages(res.data) : res.data;
      if (badgeMessagesCount) badgeMessagesCount.textContent = circleMessages.length;
      renderMessagesTable();
    } else if (store && store.hasStored('messages')) {
      circleMessages = store.getMessages();
      if (badgeMessagesCount) badgeMessagesCount.textContent = circleMessages.length;
      renderMessagesTable();
    }
  }

  function renderMessagesTable() {
    messagesTableBody.innerHTML = '';

    if (circleMessages.length === 0) {
      messagesEmptyState.classList.remove('hidden');
      return;
    }

    messagesEmptyState.classList.add('hidden');
    const sorted = [...circleMessages].reverse();

    sorted.forEach(msg => {
      const tr = document.createElement('tr');
      const timeStr = new Date(msg.created_at).toLocaleString();
      const replyInfo = msg.reply_to_name ? `↩ Replying to @${escapeHtml(msg.reply_to_name)}` : '<span style="color:#94A3B8;">Top-level</span>';

      tr.innerHTML = `
        <td><strong>${escapeHtml(msg.sender_name)}</strong></td>
        <td><div style="max-width: 380px; word-break: break-word;">${escapeHtml(msg.message_text)}</div></td>
        <td><span style="font-size: 0.8rem; color: var(--purple); font-weight: 600;">${replyInfo}</span></td>
        <td><span style="font-size: 0.8rem; color: var(--gray);">⏳ ${timeStr}</span></td>
        <td style="text-align: right;">
          <button type="button" class="btn-action-icon btn-delete" title="Delete Message" data-id="${msg.id}">
            🗑️
          </button>
        </td>
      `;

      tr.querySelector('.btn-delete').addEventListener('click', () => {
        window.showZenitudeConfirm({
          title: 'Delete Message?',
          message: 'Delete this message from circle chat feed?',
          icon: '🗑️',
          confirmText: 'Delete Message',
          onConfirm: async () => {
            const store = window.ZenitudeStore;
            const r = await apiFetch(`/api/messages/${msg.id}`, { method: 'DELETE' });
            if (r.ok || (isEphemeralBackend && r.status === 404)) {
              if (store) {
                store.deleteMessage(msg.id);
                circleMessages = store.getMessages();
                if (badgeMessagesCount) badgeMessagesCount.textContent = circleMessages.length;
                renderMessagesTable();
              } else {
                fetchCircleMessages();
              }
              showToast('Message deleted.', 'success');
            } else if (r.status !== 401) {
              showToast(r.error || 'Error deleting message.', 'error');
            }
          }
        });
      });

      messagesTableBody.appendChild(tr);
    });
  }

  if (clearAllMessagesBtn) {
    clearAllMessagesBtn.addEventListener('click', () => {
      window.showZenitudeConfirm({
        title: 'Clear All Messages?',
        message: 'Are you sure you want to delete ALL active circle chat messages? This cannot be undone.',
        icon: '🧹',
        confirmText: 'Clear All Notes',
        onConfirm: async () => {
          const store = window.ZenitudeStore;
          const res = await apiFetch('/api/messages', { method: 'DELETE' });
          if (res.ok) {
            if (store) {
              store.clearMessages();
              circleMessages = [];
              if (badgeMessagesCount) badgeMessagesCount.textContent = 0;
              renderMessagesTable();
            } else {
              fetchCircleMessages();
            }
            showToast(res.data?.message || 'All messages cleared.', 'success');
          } else if (res.status !== 401) {
            showToast(res.error || 'Error clearing messages.', 'error');
          }
        }
      });
    });
  }

  // ===== WORKSPACE MEMORIES MODERATION =====
  async function fetchMemoriesList() {
    await ensureStorageHealth();
    const store = window.ZenitudeStore;
    if (isEphemeralBackend && store && store.hasStored('memories')) {
      memoriesList = store.getMemories();
      if (badgeMemoriesCount) badgeMemoriesCount.textContent = memoriesList.length;
      if (totalMemoriesCount) totalMemoriesCount.textContent = `${memoriesList.length} Total`;
      renderMemoriesTable();
      return;
    }

    const res = await apiFetch('/api/memories');
    if (res.ok && Array.isArray(res.data)) {
      memoriesList = (store && (!isEphemeralBackend || res.data.length > 0)) ? store.setMemories(res.data) : res.data;
      if (badgeMemoriesCount) badgeMemoriesCount.textContent = memoriesList.length;
      if (totalMemoriesCount) totalMemoriesCount.textContent = `${memoriesList.length} Total`;
      renderMemoriesTable();
    } else if (store && store.hasStored('memories')) {
      memoriesList = store.getMemories();
      if (badgeMemoriesCount) badgeMemoriesCount.textContent = memoriesList.length;
      if (totalMemoriesCount) totalMemoriesCount.textContent = `${memoriesList.length} Total`;
      renderMemoriesTable();
    }
  }

  function renderMemoriesTable() {
    if (!memoriesTableBody) return;
    memoriesTableBody.innerHTML = '';

    if (memoriesList.length === 0) {
      if (memoriesEmptyState) memoriesEmptyState.classList.remove('hidden');
      return;
    }

    if (memoriesEmptyState) memoriesEmptyState.classList.add('hidden');

    memoriesList.forEach(m => {
      const tr = document.createElement('tr');
      const photoHtml = m.photo_data 
        ? `<img src="${m.photo_data}" alt="Memory" style="width: 46px; height: 46px; border-radius: 10px; object-fit: cover; border: 1px solid var(--border-color);">` 
        : `<div style="width: 46px; height: 46px; border-radius: 10px; background: rgba(234, 88, 12, 0.1); display: flex; align-items: center; justify-content: center; font-size: 1.3rem;">📸</div>`;

      tr.innerHTML = `
        <td>${photoHtml}</td>
        <td>
          <strong>${escapeHtml(m.title)}</strong>
          <div style="font-size: 0.75rem; color: var(--primary); font-weight: 700; margin-top: 2px;">${escapeHtml(m.badge_tag || 'TEAM HIGHLIGHT')}</div>
        </td>
        <td><span class="badge-category" style="padding: 4px 10px; border-radius: 20px; font-size: 0.75rem; font-weight: 700; background: rgba(78, 205, 196, 0.15); color: #0D9488;">${escapeHtml(m.category || 'celebrations')}</span></td>
        <td>${escapeHtml(m.author_name || 'Circle Member')}</td>
        <td><span style="font-size: 0.8rem; color: var(--gray);">${escapeHtml(m.date_str || 'Today')}</span></td>
        <td><div style="max-width: 240px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 0.85rem; color: var(--text-muted);">${escapeHtml(m.caption || '')}</div></td>
        <td style="text-align: right;">
          <button type="button" class="btn-action-icon btn-delete" title="Delete Memory" data-id="${m.id}">
            🗑️
          </button>
        </td>
      `;

      tr.querySelector('.btn-delete').addEventListener('click', () => {
        window.showZenitudeConfirm({
          title: 'Delete Memory?',
          message: `Are you sure you want to delete memory "${m.title}"?`,
          icon: '🗑️',
          confirmText: 'Delete Memory',
          onConfirm: async () => {
            const store = window.ZenitudeStore;
            const r = await apiFetch(`/api/memories/${m.id}`, { method: 'DELETE' });
            if (r.ok || (isEphemeralBackend && r.status === 404)) {
              if (store) {
                store.deleteMemory(m.id);
                memoriesList = store.getMemories();
                if (badgeMemoriesCount) badgeMemoriesCount.textContent = memoriesList.length;
                if (totalMemoriesCount) totalMemoriesCount.textContent = `${memoriesList.length} Total`;
                renderMemoriesTable();
              } else {
                fetchMemoriesList();
              }
              showToast('Memory deleted successfully.', 'success');
            } else if (r.status !== 401) {
              showToast(r.error || 'Failed to delete memory.', 'error');
            }
          }
        });
      });

      memoriesTableBody.appendChild(tr);
    });
  }

  // Purge Old Memories Button Handler
  const purgeMemoriesSelect = document.getElementById('purge-memories-select');
  const executePurgeMemoriesBtn = document.getElementById('execute-purge-memories-btn');

  if (executePurgeMemoriesBtn && purgeMemoriesSelect) {
    executePurgeMemoriesBtn.addEventListener('click', () => {
      const selectedVal = purgeMemoriesSelect.value;
      const isAll = selectedVal === 'all';
      const promptMsg = isAll 
        ? 'Are you sure you want to permanently delete ALL memories from the workspace? This cannot be undone.' 
        : `Are you sure you want to permanently delete all memories older than ${selectedVal} days?`;

      window.showZenitudeConfirm({
        title: 'Purge Memories?',
        message: promptMsg,
        icon: '🧹',
        confirmText: 'Purge Memories',
        onConfirm: async () => {
          const store = window.ZenitudeStore;
          const endpoint = isAll ? '/api/memories/purge/all' : `/api/memories/purge/older-than?days=${selectedVal}`;
          const res = await apiFetch(endpoint, { method: 'DELETE' });

          if (res.ok) {
            if (store) {
              store.purgeMemories(selectedVal);
              memoriesList = store.getMemories();
              if (badgeMemoriesCount) badgeMemoriesCount.textContent = memoriesList.length;
              if (totalMemoriesCount) totalMemoriesCount.textContent = `${memoriesList.length} Total`;
              renderMemoriesTable();
            } else {
              fetchMemoriesList();
            }
            showToast(res.data?.message || 'Old memories purged successfully.', 'success');
          } else if (res.status !== 401) {
            showToast(res.error || 'Failed to purge memories.', 'error');
          }
        }
      });
    });
  }

  // Helper for resilient token retrieval across devices & page reloads
  function getActiveToken() {
    return token || localStorage.getItem('zenitude_admin_token') || '';
  }

  // ===== SETTINGS & SMTP DIAGNOSTICS =====
  async function loadSettings() {
    const res = await apiFetch('/api/settings');
    if (res.ok && res.data) {
      const data = res.data;
      const envStatusBadge = document.getElementById('env-status-badge');
      const envProviderName = document.getElementById('env-provider-name');
      const envFromEmail = document.getElementById('env-from-email');
      const envFromName = document.getElementById('env-from-name');
      const envKeyPreview = document.getElementById('env-key-preview');

      if (envProviderName && data.providerLabel) envProviderName.textContent = data.providerLabel;
      if (envFromEmail && data.from_email) envFromEmail.textContent = data.from_email;
      if (envFromName && data.from_name) envFromName.textContent = data.from_name;
      if (envKeyPreview && data.key_preview) envKeyPreview.textContent = data.key_preview;
      if (envStatusBadge && data.status) envStatusBadge.textContent = data.status.toUpperCase();
    }
  }

  if (sendTestEmailBtn) {
    sendTestEmailBtn.addEventListener('click', async () => {
      const targetEmail = testEmailTarget.value.trim();
      if (!targetEmail) {
        showToast('Enter a recipient email to receive the test message.', 'error');
        return;
      }

      sendTestEmailBtn.disabled = true;
      sendTestEmailBtn.innerHTML = '<span>Sending...</span>';

      const res = await apiFetch('/api/settings/test-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ target_email: targetEmail })
      });

      sendTestEmailBtn.disabled = false;
      sendTestEmailBtn.innerHTML = '<span>📨 Dispatch Test Email</span>';

      if (res.ok) {
        showToast(res.data?.message || 'Test email dispatched successfully!', 'success');
      } else if (res.status !== 401) {
        showToast(res.error || 'Failed to dispatch test email.', 'error');
      }
    });
  }

  // Utilities
  function formatDate(dateStr) {
    if (!dateStr || !dateStr.includes('-')) return dateStr;
    const parts = dateStr.split('-');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    if (parts.length === 3) {
      const y = parts[0];
      const m = parseInt(parts[1], 10);
      const d = parseInt(parts[2], 10);
      const monthName = months[m - 1] || m;
      return `${monthName} ${d}, ${y}`;
    } else if (parts.length === 2) {
      const m = parseInt(parts[0], 10);
      const d = parseInt(parts[1], 10);
      const monthName = months[m - 1] || m;
      return `${monthName} ${d}`;
    }
    return dateStr;
  }

  function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function showToast(message, type = 'info') {
    if (window.showZenitudeNotification) {
      const isSuccess = type === 'success';
      const isError = type === 'error';
      window.showZenitudeNotification({
        title: isSuccess ? 'Success!' : (isError ? 'Notice' : 'Admin Update'),
        message: message,
        icon: isSuccess ? '✨' : (isError ? '⚠️' : '🔔'),
        type: isSuccess ? 'success' : (isError ? 'warning' : 'info')
      });
      return;
    }

    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-10px)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }
});
