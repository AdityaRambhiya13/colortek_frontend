(function (global) {
  'use strict';

  const API = global.TasksAPI;

  const state = {
    user: null, // { username, is_admin, roles }
    viewMode: 'auto', // 'admin' | 'employee'
    adminTab: 'tasks',
    empBucket: 'all',
    employees: [],
    taskUsers: [],
    adminOverview: null,
    empData: null,
    notifications: [],
    unreadCount: 0,
    reminderConfig: null,
    pollTimer: null,
  };

  function $(id) { return document.getElementById(id); }

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg, type = 'info') {
    const el = $('toast');
    el.textContent = msg;
    el.className = `toast ${type}`;
    el.classList.remove('hidden');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add('hidden'), 4000);
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, {
      year: 'numeric', month: 'short', day: '2-digit',
      hour: '2-digit', minute: '2-digit',
    });
  }

  function toLocalInputValue(iso) {
    const d = iso ? new Date(iso) : new Date(Date.now() + 24 * 3600 * 1000);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function statusClass(status) {
    return `stat-${String(status || '').replace(/\s+/g, '_')}`;
  }

  function openModal(html) {
    $('modal-content').innerHTML = html;
    $('modal-backdrop').classList.remove('hidden');
  }

  function closeModal() {
    $('modal-backdrop').classList.add('hidden');
    $('modal-content').innerHTML = '';
  }

  // ============================================================================
  // Auth & Session (Passwordless Magic Link + Admin Sign-In)
  // ============================================================================
  const WORKER_LINK_KEY = 'task_worker_access_token';

  function buildWorkerAccessUrl(accessTok) {
    const base = `${global.location.origin}/tasks/`;
    return `${base}?access=${encodeURIComponent(accessTok || '')}`;
  }

  async function loginViaAccessToken(rawAccessToken) {
    const res = await API.apiJson('/task-auth/link-login', {
      method: 'POST',
      body: JSON.stringify({ access_token: rawAccessToken }),
    });
    try {
      global.localStorage.setItem(WORKER_LINK_KEY, rawAccessToken);
    } catch (_) {}
    API.setTokens(res.access_token || '', res.csrf_token || '');
    await onAuthenticated(res);
  }

  async function tryRestoreSession() {
    // 1. Check URL ?access=<worker_token> first so tapping a personal link logs right in
    const urlParams = new URLSearchParams(global.location.search);
    const urlAccess = (urlParams.get('access') || '').trim();
    if (urlAccess) {
      urlParams.delete('access');
      const qs = urlParams.toString();
      const cleanUrl = `${global.location.pathname}${qs ? `?${qs}` : ''}${global.location.hash || ''}`;
      try { global.history.replaceState({}, '', cleanUrl); } catch (_) {}
      try {
        await loginViaAccessToken(urlAccess);
        return;
      } catch (err) {
        try { global.localStorage.removeItem(WORKER_LINK_KEY); } catch (_) {}
        showToast(err.message || 'Invalid personal task link.', 'error');
        showLoginView();
        return;
      }
    }

    // 2. Try existing cookie/JWT session (sync csrf_token for cross-origin mutations)
    try {
      const me = await API.apiJson('/task-auth/me');
      if (me && me.csrf_token) {
        API.setTokens(undefined, me.csrf_token);
      }
      await onAuthenticated(me);
      return;
    } catch (_) {
      const refreshed = await API.refreshSession();
      if (refreshed && refreshed.username) {
        await onAuthenticated(refreshed);
        return;
      }
    }

    // 3. Fallback to saved personal worker link token for seamless PWA/reopen experience
    let savedAccess = '';
    try { savedAccess = (global.localStorage.getItem(WORKER_LINK_KEY) || '').trim(); } catch (_) {}
    if (savedAccess) {
      try {
        await loginViaAccessToken(savedAccess);
        return;
      } catch (_) {
        try { global.localStorage.removeItem(WORKER_LINK_KEY); } catch (_) {}
      }
    }

    showLoginView();
  }

  function showLoginView() {
    API.disconnectWebSocket();
    clearInterval(state.pollTimer);
    state.user = null;
    $('app-shell').classList.add('hidden');
    $('login-view').classList.remove('hidden');
  }

  async function onAuthenticated(user) {
    state.user = user;
    state.viewMode = user.is_admin ? 'admin' : 'employee';
    $('login-view').classList.add('hidden');
    $('app-shell').classList.remove('hidden');

    $('user-badge').textContent = `${user.username} (${user.is_admin ? 'Boss / Admin' : 'Employee'})`;
    $('btn-switch-mode').classList.toggle('hidden', !user.is_admin);
    updateSwitchButtonLabel();

    await API.registerServiceWorker();
    await refreshPushButton();

    API.connectWebSocket(handleWsEvent, updateWsStatus);
    clearInterval(state.pollTimer);
    state.pollTimer = setInterval(() => {
      void loadNotifications();
      void refreshActiveView();
    }, 30000);

    await Promise.all([
      loadNotifications(),
      user.is_admin ? loadEmployees() : Promise.resolve(),
      refreshActiveView(),
    ]);

    // Handle deep link ?taskId=123
    const params = new URLSearchParams(global.location.search);
    const deepTaskId = params.get('taskId');
    if (deepTaskId && Number.isFinite(Number(deepTaskId))) {
      void openTaskDetailModal(Number(deepTaskId));
    }
  }

  function updateSwitchButtonLabel() {
    $('btn-switch-mode').textContent = state.viewMode === 'admin' ? 'My Tasks View' : 'Admin Dashboard';
  }

  function updateWsStatus(status) {
    const dot = $('ws-dot');
    const txt = $('ws-status-text');
    dot.classList.toggle('online', status === 'online');
    txt.textContent = status === 'online' ? 'Live' : (status === 'connecting' ? 'Connecting...' : 'Reconnecting');
  }

  function handleWsEvent(evt) {
    if (evt && evt.type === 'task_notification' && evt.notification) {
      const n = evt.notification;
      showToast(`${n.title}`, 'info');
      void loadNotifications();
      void refreshActiveView();
    }
  }

  async function refreshPushButton() {
    const st = await API.getPushStatus();
    const btn = $('btn-enable-push');
    const testBtn = $('btn-test-push');
    if (st === 'unsupported') {
      btn.textContent = 'Push Unsupported';
      btn.disabled = true;
      testBtn.classList.add('hidden');
    } else if (st === 'subscribed') {
      btn.textContent = 'Push Alerts Active';
      testBtn.classList.remove('hidden');
    } else if (st === 'denied') {
      btn.textContent = 'Push Blocked in Browser';
      testBtn.classList.add('hidden');
    } else {
      btn.textContent = 'Enable Push Alerts';
      testBtn.classList.add('hidden');
    }
  }

  async function refreshActiveView() {
    if (!state.user) return;
    if (state.viewMode === 'admin' && state.user.is_admin) {
      $('admin-view').classList.remove('hidden');
      $('employee-view').classList.add('hidden');
      await Promise.all([loadAdminOverview(), loadTaskUsers()]);
    } else {
      $('admin-view').classList.add('hidden');
      $('employee-view').classList.remove('hidden');
      await loadEmployeeTasks();
    }
  }

  // ============================================================================
  // Data Loading
  // ============================================================================
  function formatEmpLabel(e) {
    return e.full_name ? `${e.full_name} (${e.username})` : e.username;
  }

  async function loadEmployees() {
    try {
      const data = await API.apiJson('/tasks/employees');
      state.employees = data.employees || [];
      const sel = $('admin-filter-employee');
      const current = sel.value;
      sel.innerHTML = '<option value="">All Employees</option>' +
        state.employees.map((e) => `<option value="${esc(e.username)}">${esc(formatEmpLabel(e))}</option>`).join('');
      sel.value = current;
    } catch (e) {
      console.error('Failed loading employees:', e);
    }
  }

  async function loadTaskUsers() {
    try {
      const data = await API.apiJson('/task-auth/users');
      state.taskUsers = data.users || [];
      renderTaskUsersTable();
    } catch (e) {
      console.error('Failed loading task users:', e);
    }
  }

  function renderTaskUsersTable() {
    const tbody = $('admin-team-tbody');
    if (!tbody) return;
    const users = state.taskUsers || [];
    tbody.innerHTML = users.length
      ? users.map((u) => `
          <tr>
            <td><strong>${esc(u.username)}</strong></td>
            <td>${esc(u.full_name || '—')}</td>
            <td><span class="badge ${u.role === 'admin' ? 'prio-High' : 'prio-Low'}">${esc(u.role === 'admin' ? 'Admin' : 'Employee')}</span></td>
            <td><span class="badge ${u.is_active ? 'stat-Completed' : 'stat-Cancelled'}">${u.is_active ? 'Active' : 'Disabled'}</span></td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                <button class="btn btn-primary btn-sm" data-action="copy-user-link" data-id="${u.id}" type="button">Copy Link</button>
                <button class="btn btn-secondary btn-sm" data-action="regen-user-link" data-id="${u.id}" type="button" title="Invalidate old link and generate a new one">New Link</button>
              </div>
            </td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn btn-secondary btn-sm" data-action="edit-task-user" data-id="${u.id}" type="button">Edit</button>
                <button class="btn btn-secondary btn-sm" data-action="toggle-task-user" data-id="${u.id}" type="button">${u.is_active ? 'Disable' : 'Enable'}</button>
                <button class="btn btn-danger btn-sm" data-action="delete-task-user" data-id="${u.id}" type="button">Delete</button>
              </div>
            </td>
          </tr>
        `).join('')
      : '<tr><td colspan="6" style="text-align:center;color:#64748b;padding:24px;">No dedicated task employees yet. Click "+ Add Task Employee" to generate personal no-password links.</td></tr>';
  }

  async function loadNotifications() {
    try {
      const data = await API.apiJson('/tasks/notifications/me?limit=50');
      state.notifications = data.items || [];
      state.unreadCount = data.unread_count || 0;
      const badge = $('notif-badge');
      badge.textContent = String(state.unreadCount);
      badge.classList.toggle('hidden', state.unreadCount === 0);
      renderNotificationsDropdown();
    } catch (_) {}
  }

  function renderNotificationsDropdown() {
    const list = $('notif-list');
    if (!state.notifications.length) {
      list.innerHTML = '<div style="padding:20px;text-align:center;color:#64748b;font-size:13px;">No notifications yet.</div>';
      return;
    }
    list.innerHTML = state.notifications.map((n) => `
      <div class="notif-item ${n.is_read ? '' : 'unread'}" data-notif-id="${n.id}" data-task-id="${n.task_id || ''}">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
          <strong style="font-size:13px;">${esc(n.title)}</strong>
          <span style="font-size:11px;color:#64748b;white-space:nowrap;">${esc(fmtDate(n.created_at))}</span>
        </div>
        <div style="font-size:12px;color:#334155;margin-top:4px;">${esc(n.message)}</div>
      </div>
    `).join('');
  }

  async function loadAdminOverview() {
    const params = new URLSearchParams();
    const emp = $('admin-filter-employee').value;
    const prio = $('admin-filter-priority').value;
    const stat = $('admin-filter-status').value;
    const search = $('admin-filter-search').value.trim();
    const dFrom = $('admin-filter-from').value;
    const dTo = $('admin-filter-to').value;
    if (emp) params.set('employee', emp);
    if (prio) params.set('priority', prio);
    if (stat) params.set('status', stat);
    if (search) params.set('search', search);
    if (dFrom) params.set('date_from', new Date(`${dFrom}T00:00:00Z`).toISOString());
    if (dTo) params.set('date_to', new Date(`${dTo}T23:59:59Z`).toISOString());

    try {
      const data = await API.apiJson(`/tasks/admin/overview?${params.toString()}`);
      state.adminOverview = data;
      renderAdminOverview();
    } catch (e) {
      showToast(e.message, 'error');
    }
  }

  function renderAdminOverview() {
    const data = state.adminOverview;
    if (!data) return;
    const s = data.summary || {};

    const banner = $('urgent-banner');
    if (s.overdue_tasks > 0) {
      $('urgent-banner-text').textContent = `Attention: ${s.overdue_tasks} task(s) are currently OVERDUE.`;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }

    $('admin-kpi-grid').innerHTML = `
      <div class="kpi-card" data-kpi-status=""><div class="kpi-label">Total Assigned</div><div class="kpi-value">${s.total_tasks || 0}</div><div class="kpi-sub">Completion: ${s.completion_rate || 0}%</div></div>
      <div class="kpi-card" data-kpi-status="Completed"><div class="kpi-label">Completed</div><div class="kpi-value" style="color:#059669;">${s.completed_tasks || 0}</div><div class="kpi-sub">Finished tasks</div></div>
      <div class="kpi-card" data-kpi-status="In Progress"><div class="kpi-label">In Progress</div><div class="kpi-value" style="color:#0e7490;">${s.in_progress_tasks || 0}</div><div class="kpi-sub">Active execution</div></div>
      <div class="kpi-card" data-kpi-status="Assigned"><div class="kpi-label">Pending</div><div class="kpi-value" style="color:#d97706;">${s.pending_tasks || 0}</div><div class="kpi-sub">Awaiting / On Hold</div></div>
      <div class="kpi-card" data-kpi-status="Overdue"><div class="kpi-label">Overdue</div><div class="kpi-value" style="color:#dc2626;">${s.overdue_tasks || 0}</div><div class="kpi-sub">Past deadline</div></div>
      <div class="kpi-card" data-kpi-status=""><div class="kpi-label">Due &lt; 24h</div><div class="kpi-value" style="color:#4f46e5;">${s.approaching_deadline_tasks || 0}</div><div class="kpi-sub">Approaching soon</div></div>
    `;

    const tasks = data.tasks || [];
    $('admin-tasks-tbody').innerHTML = tasks.length
      ? tasks.map((t) => `
          <tr>
            <td><strong>${esc(t.task_code)}</strong></td>
            <td>
              <div style="font-weight:700;">${esc(t.title)}</div>
              <div style="font-size:12px;color:#64748b;">${esc((t.description || '').slice(0, 75))}</div>
            </td>
            <td>${(t.assigned_to || []).map((u) => `<span class="badge prio-Low" style="margin:1px;">${esc(u)}</span>`).join('')}</td>
            <td><span class="badge prio-${esc(t.priority)}">${esc(t.priority)}</span></td>
            <td><span class="badge ${statusClass(t.status)}">${esc(t.status)}</span></td>
            <td>
              <div class="progress-track"><div class="progress-fill" style="width:${Number(t.progress_percent || 0)}%;"></div></div>
              <span>${Number(t.progress_percent || 0)}%</span>
            </td>
            <td style="font-size:12px;">${esc(fmtDate(t.deadline))}</td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn btn-secondary btn-sm" data-action="view-task" data-id="${t.id}" type="button">Details</button>
                <button class="btn btn-secondary btn-sm" data-action="edit-task" data-id="${t.id}" type="button">Edit</button>
                ${t.status !== 'Cancelled' && t.status !== 'Completed'
                  ? `<button class="btn btn-danger btn-sm" data-action="cancel-task" data-id="${t.id}" type="button">Cancel</button>`
                  : ''}
              </div>
            </td>
          </tr>
        `).join('')
      : '<tr><td colspan="8" style="text-align:center;color:#64748b;padding:24px;">No tasks match your filters.</td></tr>';

    const empStats = data.employee_stats || [];
    $('admin-emp-tbody').innerHTML = empStats.length
      ? empStats.map((e) => `
          <tr>
            <td><strong>${esc(e.employee)}</strong></td>
            <td>${e.total_assigned}</td>
            <td style="color:#059669;font-weight:700;">${e.completed}</td>
            <td>${e.in_progress}</td>
            <td>${e.pending}</td>
            <td style="color:${e.overdue > 0 ? '#dc2626' : '#64748b'};font-weight:700;">${e.overdue}</td>
            <td>
              <div class="progress-track"><div class="progress-fill" style="width:${e.completion_rate}%;"></div></div>
              <strong>${e.completion_rate}%</strong>
            </td>
          </tr>
        `).join('')
      : '<tr><td colspan="7" style="text-align:center;color:#64748b;padding:24px;">No employee assignments yet.</td></tr>';

    const acts = data.recent_activity || [];
    $('admin-activity-list').innerHTML = acts.length
      ? acts.map((a) => `
          <div class="timeline-item">
            <div><strong>${esc(a.actor)}</strong> — <span class="badge prio-Medium">${esc(a.action)}</span> on <strong>[${esc(a.task_code)}] ${esc(a.task_title)}</strong></div>
            <div style="font-size:12px;color:#64748b;">${esc(fmtDate(a.created_at))}${a.new_status ? ` • Status: ${esc(a.old_status || '—')} -> ${esc(a.new_status)}` : ''}</div>
          </div>
        `).join('')
      : '<p style="color:#64748b;">No recent activity.</p>';
  }

  async function loadEmployeeTasks() {
    const params = new URLSearchParams({ bucket: state.empBucket });
    const search = $('emp-filter-search').value.trim();
    if (search) params.set('search', search);

    try {
      const data = await API.apiJson(`/tasks/my?${params.toString()}`);
      state.empData = data;
      renderEmployeeTasks();
    } catch (e) {
      showToast(e.message, 'error');
    }
  }

  function renderEmployeeTasks() {
    const data = state.empData;
    if (!data) return;
    const s = data.summary || {};

    const banner = $('urgent-banner');
    if (s.overdue > 0) {
      $('urgent-banner-text').textContent = `You have ${s.overdue} OVERDUE task(s) requiring attention.`;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }

    const cards = [
      { key: 'all', label: 'Active Tasks', val: s.active || 0, color: '#0f172a' },
      { key: 'due_today', label: 'Due Today', val: s.due_today || 0, color: '#d97706' },
      { key: 'upcoming', label: 'Upcoming', val: s.upcoming || 0, color: '#2563eb' },
      { key: 'overdue', label: 'Overdue', val: s.overdue || 0, color: '#dc2626' },
      { key: 'high_priority', label: 'High / Urgent', val: s.high_priority || 0, color: '#b45309' },
      { key: 'completed', label: 'Completed', val: s.completed || 0, color: '#059669' },
      { key: 'sent_to_admin', label: 'Sent to Admin', val: s.sent_to_admin || 0, color: '#4f46e5' },
    ];
    $('emp-kpi-grid').innerHTML = cards.map((c) => `
      <div class="kpi-card ${state.empBucket === c.key ? 'active' : ''}" data-emp-kpi="${c.key}">
        <div class="kpi-label">${esc(c.label)}</div>
        <div class="kpi-value" style="color:${c.color};">${c.val}</div>
      </div>
    `).join('');

    const myNameLower = ((state.user && state.user.username) || '').toLowerCase();
    const tasks = data.tasks || [];
    $('emp-tasks-tbody').innerHTML = tasks.length
      ? tasks.map((t) => {
          const isTerminal = t.status === 'Completed' || t.status === 'Cancelled';
          const isAssignedToMe = (t.assigned_to || []).some((u) => String(u).toLowerCase() === myNameLower);
          return `
            <tr>
              <td><strong>${esc(t.task_code)}</strong></td>
              <td>
                <div style="font-weight:700;">${esc(t.title)}</div>
                <div style="font-size:12px;color:#475569;">${esc((t.description || '').slice(0, 90))}</div>
                ${!isAssignedToMe ? `<div style="font-size:11px;color:#4f46e5;margin-top:2px;">Assigned to Lab Admin: ${esc((t.assigned_to || []).join(', '))}</div>` : ''}
                ${t.instructions ? `<div style="font-size:11px;color:#047857;margin-top:2px;">Instructions: ${esc(t.instructions.slice(0, 90))}</div>` : ''}
              </td>
              <td><span class="badge prio-${esc(t.priority)}">${esc(t.priority)}</span></td>
              <td><span class="badge ${statusClass(t.status)}">${esc(t.status)}</span></td>
              <td>
                <div class="progress-track"><div class="progress-fill" style="width:${Number(t.progress_percent || 0)}%;"></div></div>
                <span>${Number(t.progress_percent || 0)}%</span>
              </td>
              <td style="font-size:12px;">${esc(fmtDate(t.deadline))}</td>
              <td>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn btn-secondary btn-sm" data-action="view-task" data-id="${t.id}" type="button">Open</button>
                  ${isAssignedToMe && t.status === 'Assigned' ? `<button class="btn btn-indigo btn-sm" data-action="ack-task" data-id="${t.id}" type="button">Acknowledge</button>` : ''}
                  ${isAssignedToMe && !isTerminal && t.status !== 'In Progress' ? `<button class="btn btn-primary btn-sm" data-action="start-task" data-id="${t.id}" type="button">Start</button>` : ''}
                  ${isAssignedToMe && !isTerminal ? `<button class="btn btn-primary btn-sm" data-action="complete-task" data-id="${t.id}" type="button">Complete</button>` : ''}
                </div>
              </td>
            </tr>
          `;
        }).join('')
      : '<tr><td colspan="7" style="text-align:center;color:#64748b;padding:24px;">No tasks in this category.</td></tr>';
  }

  // ============================================================================
  // Modals (Create, Bulk, Edit, Task Detail, Reminder Config)
  // ============================================================================
  function renderAssigneeCheckboxes(selectedList = []) {
    const selectedSet = new Set(selectedList.map((s) => s.toLowerCase()));
    if (!state.employees.length) {
      return '<div style="font-size:12px;color:#64748b;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;"><span>No dedicated task employees yet.</span><button class="btn btn-primary btn-sm" id="btn-inline-add-user" type="button">+ Add Task Employee</button></div>';
    }
    return state.employees.map((e) => `
      <label>
        <input type="checkbox" name="assignees" value="${esc(e.username)}" ${selectedSet.has(e.username.toLowerCase()) ? 'checked' : ''} />
        <span>${esc(formatEmpLabel(e))}</span>
      </label>
    `).join('');
  }

  function openCreateTaskModal(existingTask = null) {
    const isEdit = Boolean(existingTask);
    openModal(`
      <div class="modal-head">
        <h3>${isEdit ? `Edit Task ${esc(existingTask.task_code)}` : 'Assign New Task'}</h3>
        <button class="btn btn-secondary btn-sm" data-close-modal type="button">Close</button>
      </div>
      <form id="task-form">
        <div class="field"><label>Task Title *</label><input id="tf-title" required value="${esc(existingTask ? existingTask.title : '')}" /></div>
        <div class="field"><label>Description</label><textarea id="tf-desc">${esc(existingTask ? existingTask.description : '')}</textarea></div>
        <div class="field"><label>Additional Instructions</label><textarea id="tf-instr">${esc(existingTask ? existingTask.instructions : '')}</textarea></div>
        <div class="grid-2">
          <div class="field">
            <label>Priority</label>
            <select id="tf-prio">
              ${['Low', 'Medium', 'High', 'Urgent'].map((p) => `<option value="${p}" ${(existingTask && existingTask.priority === p) || (!existingTask && p === 'Medium') ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Estimated Duration (minutes)</label>
            <input id="tf-est" type="number" min="1" value="${existingTask && existingTask.estimated_duration_minutes ? existingTask.estimated_duration_minutes : 60}" />
          </div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Start Date &amp; Time</label><input id="tf-start" type="datetime-local" value="${existingTask && existingTask.start_at ? toLocalInputValue(existingTask.start_at) : ''}" /></div>
          <div class="field"><label>Deadline *</label><input id="tf-deadline" type="datetime-local" required value="${toLocalInputValue(existingTask ? existingTask.deadline : null)}" /></div>
        </div>
        <div class="field">
          <label>Assign Employee(s) *</label>
          <div class="multi-select-box" id="tf-assignees">${renderAssigneeCheckboxes(existingTask ? existingTask.assigned_to : [])}</div>
        </div>
        ${!isEdit ? `
        <div class="grid-2">
          <div class="field">
            <label>Multi-Employee Mode</label>
            <select id="tf-mode">
              <option value="shared">One shared task for selected employees</option>
              <option value="individual">Separate individual task per employee</option>
            </select>
          </div>
          <div class="field">
            <label>Optional Attachment</label>
            <input id="tf-file" type="file" />
          </div>
        </div>` : ''}
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
          <button class="btn btn-secondary" data-close-modal type="button">Cancel</button>
          <button class="btn btn-primary" type="submit">${isEdit ? 'Save Changes' : 'Create & Notify'}</button>
        </div>
      </form>
    `);

    $('task-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const assignees = Array.from(document.querySelectorAll('#tf-assignees input:checked')).map((c) => c.value);
      if (!assignees.length) {
        showToast('Please select at least one employee.', 'error');
        return;
      }
      const dlVal = $('tf-deadline').value;
      const startVal = $('tf-start').value;
      const estVal = $('tf-est').value;
      const body = {
        title: $('tf-title').value.trim(),
        description: $('tf-desc').value.trim(),
        instructions: $('tf-instr').value.trim(),
        priority: $('tf-prio').value,
        deadline: new Date(dlVal).toISOString(),
        start_at: startVal ? new Date(startVal).toISOString() : null,
        estimated_duration_minutes: estVal ? Number(estVal) : null,
        assigned_to: assignees,
      };
      try {
        if (isEdit) {
          await API.apiJson(`/tasks/${existingTask.id}`, { method: 'PATCH', body: JSON.stringify(body) });
          showToast('Task updated.', 'success');
        } else {
          body.assignment_mode = $('tf-mode').value;
          const res = await API.apiJson('/tasks', { method: 'POST', body: JSON.stringify(body) });
          const fileInput = $('tf-file');
          if (fileInput && fileInput.files && fileInput.files[0] && res.tasks && res.tasks.length) {
            const fd = new FormData();
            fd.append('file', fileInput.files[0]);
            for (const created of res.tasks) {
              await API.apiJson(`/tasks/${created.id}/attachments`, { method: 'POST', body: fd });
            }
          }
          showToast(`Assigned ${res.count || 1} task(s) and sent notifications.`, 'success');
        }
        closeModal();
        await refreshActiveView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    const inlineAddBtn = $('btn-inline-add-user');
    if (inlineAddBtn) {
      inlineAddBtn.addEventListener('click', () => openTaskUserModal(null));
    }
  }

  function showPersonalLinkModal(username, fullName, accessToken) {
    const shareUrl = buildWorkerAccessUrl(accessToken);
    openModal(`
      <div class="modal-head">
        <h3>Personal Task Link Ready</h3>
        <button class="btn btn-secondary btn-sm" data-close-modal type="button">Close</button>
      </div>
      <p style="font-size:13px;color:#334155;margin-bottom:10px;">
        Share this direct link with <strong>${esc(fullName || username)}</strong>. When they tap it, their Task Manager opens immediately with <strong>no password required</strong> (and zero access to the Lab software).
      </p>
      <div class="field">
        <label>Personal Access URL</label>
        <input id="share-worker-url" type="text" readonly value="${esc(shareUrl)}" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-secondary" data-close-modal type="button">Done</button>
        <button id="btn-copy-share-url" class="btn btn-primary" type="button">Copy Personal Link</button>
      </div>
    `);
    $('btn-copy-share-url').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Personal link copied to clipboard!', 'success');
      } catch (_) {
        $('share-worker-url').select();
        showToast('Select and copy the URL above.', 'info');
      }
    });
  }

  function openTaskUserModal(existingUser = null) {
    const isEdit = Boolean(existingUser);
    openModal(`
      <div class="modal-head">
        <h3>${isEdit ? `Edit Task Employee: ${esc(existingUser.username)}` : 'Add Dedicated Task Employee'}</h3>
        <button class="btn btn-secondary btn-sm" data-close-modal type="button">Close</button>
      </div>
      <p style="font-size:12px;color:#475569;margin-bottom:12px;">
        <strong>No password required for employees:</strong> a personal secret link will be generated automatically so they can tap it to see their tasks without accessing the Colortek Lab software.
      </p>
      <form id="task-user-form">
        <div class="grid-2">
          <div class="field">
            <label>Username / Short ID *</label>
            <input id="tu-username" required ${isEdit ? 'disabled' : ''} pattern="[A-Za-z0-9_.-]{3,64}" placeholder="e.g. rahul_ops" value="${esc(existingUser ? existingUser.username : '')}" />
          </div>
          <div class="field">
            <label>Full Name</label>
            <input id="tu-fullname" placeholder="e.g. Rahul Sharma" value="${esc(existingUser ? existingUser.full_name : '')}" />
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Role</label>
            <select id="tu-role">
              <option value="employee" ${!existingUser || existingUser.role === 'employee' ? 'selected' : ''}>Employee (Passwordless Link)</option>
              <option value="admin" ${existingUser && existingUser.role === 'admin' ? 'selected' : ''}>Task Admin</option>
            </select>
          </div>
          <div class="field" id="tu-pw-wrap" style="${!existingUser || existingUser.role === 'employee' ? 'display:none;' : ''}">
            <label>Admin Password ${isEdit ? '(leave blank to keep)' : '(optional)'}</label>
            <input id="tu-password" type="password" minlength="6" maxlength="72" placeholder="Optional password for Task Admin" />
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
          <button class="btn btn-secondary" data-close-modal type="button">Cancel</button>
          <button class="btn btn-primary" type="submit">${isEdit ? 'Save Changes' : 'Create &amp; Generate Link'}</button>
        </div>
      </form>
    `);

    $('tu-role').addEventListener('change', () => {
      $('tu-pw-wrap').style.display = $('tu-role').value === 'admin' ? '' : 'none';
    });

    $('task-user-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pw = $('tu-password').value;
      try {
        if (isEdit) {
          const body = {
            full_name: $('tu-fullname').value.trim(),
            role: $('tu-role').value,
          };
          if (pw && $('tu-role').value === 'admin') body.password = pw;
          await API.apiJson(`/task-auth/users/${existingUser.id}`, {
            method: 'PATCH',
            body: JSON.stringify(body),
          });
          showToast('Task Manager user updated.', 'success');
          closeModal();
          await Promise.all([loadEmployees(), loadTaskUsers()]);
        } else {
          const res = await API.apiJson('/task-auth/users', {
            method: 'POST',
            body: JSON.stringify({
              username: $('tu-username').value.trim(),
              full_name: $('tu-fullname').value.trim(),
              role: $('tu-role').value,
              password: $('tu-role').value === 'admin' && pw ? pw : null,
            }),
          });
          showToast('Employee added & personal link created!', 'success');
          await Promise.all([loadEmployees(), loadTaskUsers()]);
          if (res && res.user && res.user.access_token) {
            showPersonalLinkModal(res.user.username, res.user.full_name, res.user.access_token);
          } else {
            closeModal();
          }
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  async function openAssignToAdminModal(parentTask = null) {
    let admins = [];
    try {
      const res = await API.apiJson('/tasks/admins');
      admins = res.admins || [];
    } catch (err) {
      showToast(err.message || 'Could not load Lab Administrators.', 'error');
      return;
    }

    const adminChecks = admins.length
      ? admins.map((a, idx) => `
          <label>
            <input type="checkbox" name="admin_assignees" value="${esc(a.username)}" ${idx === 0 ? 'checked' : ''} />
            <span>${esc(a.username)} <span style="font-size:11px;color:#64748b;">(Lab Admin)</span></span>
          </label>
        `).join('')
      : '<div style="font-size:12px;color:#64748b;">No Lab Administrators found.</div>';

    const defaultTitle = parentTask ? `Follow-up: [${parentTask.task_code}] ${parentTask.title}` : '';
    openModal(`
      <div class="modal-head">
        <h3>${parentTask ? `Create Follow-up for Lab Admin (${esc(parentTask.task_code)})` : 'Assign Task / Follow-up to Lab Admin'}</h3>
        <button class="btn btn-secondary btn-sm" data-close-modal type="button">Close</button>
      </div>
      <p style="font-size:12px;color:#475569;margin-bottom:12px;">
        Select one or more <strong>Lab Admin</strong> users to notify and assign this task/follow-up.
      </p>
      <form id="assign-admin-form">
        <div class="field"><label>Task Title *</label><input id="af-title" required value="${esc(defaultTitle)}" placeholder="What needs Admin attention?" /></div>
        <div class="field"><label>Details / Context</label><textarea id="af-desc" placeholder="Describe follow-up actions or observations..."></textarea></div>
        <div class="field"><label>Notes / Requested Action</label><textarea id="af-instr" placeholder="Any specific instructions or approvals needed"></textarea></div>
        <div class="grid-2">
          <div class="field">
            <label>Priority</label>
            <select id="af-prio">
              <option>Low</option>
              <option selected>Medium</option>
              <option>High</option>
              <option>Urgent</option>
            </select>
          </div>
          <div class="field">
            <label>Requested Deadline *</label>
            <input id="af-deadline" type="datetime-local" required value="${toLocalInputValue(null)}" />
          </div>
        </div>
        <div class="field">
          <label>Select Lab Admin(s) *</label>
          <div class="multi-select-box" id="af-admins">${adminChecks}</div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
          <button class="btn btn-secondary" data-close-modal type="button">Cancel</button>
          <button class="btn btn-indigo" type="submit">Assign &amp; Notify Admin</button>
        </div>
      </form>
    `);

    $('assign-admin-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const chosen = Array.from(document.querySelectorAll('#af-admins input:checked')).map((c) => c.value);
      if (!chosen.length) {
        showToast('Please select at least one Lab Admin.', 'error');
        return;
      }
      try {
        const res = await API.apiJson('/tasks/assign-to-admin', {
          method: 'POST',
          body: JSON.stringify({
            title: $('af-title').value.trim(),
            description: $('af-desc').value.trim(),
            instructions: $('af-instr').value.trim(),
            priority: $('af-prio').value,
            deadline: new Date($('af-deadline').value).toISOString(),
            assigned_to: chosen,
            parent_task_id: parentTask ? parentTask.id : null,
          }),
        });
        showToast(`Follow-up [${res.task?.task_code || ''}] assigned to Admin!`, 'success');
        closeModal();
        await refreshActiveView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  function openBulkTaskModal() {
    if (!state.employees.length) {
      showToast('Create at least one dedicated task employee first in Task Team / Users.', 'info');
      openTaskUserModal(null);
      return;
    }
    const empOptions = state.employees.map((e) => `<option value="${esc(e.username)}">${esc(formatEmpLabel(e))}</option>`).join('');
    openModal(`
      <div class="modal-head">
        <h3>Bulk Assign Multiple Tasks</h3>
        <button class="btn btn-secondary btn-sm" data-close-modal type="button">Close</button>
      </div>
      <form id="bulk-task-form">
        <div id="bulk-rows"></div>
        <button id="btn-add-bulk-row" class="btn btn-secondary btn-sm" type="button" style="margin-bottom:14px;">+ Add Another Task Row</button>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button class="btn btn-secondary" data-close-modal type="button">Cancel</button>
          <button class="btn btn-indigo" type="submit">Create All &amp; Notify</button>
        </div>
      </form>
    `);

    const addRow = () => {
      const wrap = document.createElement('div');
      wrap.className = 'panel';
      wrap.style.padding = '12px';
      wrap.style.marginBottom = '10px';
      wrap.innerHTML = `
        <div class="grid-2">
          <div class="field"><label>Title *</label><input class="b-title" required placeholder="Task title" /></div>
          <div class="field"><label>Employee *</label><select class="b-emp" required>${empOptions}</select></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Priority</label><select class="b-prio"><option>Low</option><option selected>Medium</option><option>High</option><option>Urgent</option></select></div>
          <div class="field"><label>Deadline *</label><input class="b-dl" type="datetime-local" required value="${toLocalInputValue(null)}" /></div>
        </div>
        <div class="field" style="margin-bottom:0;"><label>Instructions / Notes</label><input class="b-instr" placeholder="Optional instructions" /></div>
      `;
      $('bulk-rows').appendChild(wrap);
    };

    addRow();
    addRow();
    $('btn-add-bulk-row').addEventListener('click', addRow);

    $('bulk-task-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const rowEls = Array.from($('bulk-rows').children);
      const tasks = rowEls.map((el) => ({
        title: el.querySelector('.b-title').value.trim(),
        assigned_to: [el.querySelector('.b-emp').value],
        priority: el.querySelector('.b-prio').value,
        deadline: new Date(el.querySelector('.b-dl').value).toISOString(),
        instructions: el.querySelector('.b-instr').value.trim(),
        description: '',
        assignment_mode: 'shared',
      }));
      try {
        const res = await API.apiJson('/tasks/bulk', { method: 'POST', body: JSON.stringify({ tasks }) });
        showToast(`Created ${res.count} tasks in bulk.`, 'success');
        closeModal();
        await refreshActiveView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  async function openReminderConfigModal() {
    try {
      const cfg = await API.apiJson('/tasks/reminder-config');
      openModal(`
        <div class="modal-head">
          <h3>Reminder &amp; Notification Preferences</h3>
          <button class="btn btn-secondary btn-sm" data-close-modal type="button">Close</button>
        </div>
        <form id="rem-cfg-form">
          <label style="display:flex;gap:8px;align-items:center;margin-bottom:10px;"><input id="rc-assign" type="checkbox" style="width:auto;" ${cfg.notify_on_assign ? 'checked' : ''} /> Notify immediately on task assignment</label>
          <label style="display:flex;gap:8px;align-items:center;margin-bottom:10px;"><input id="rc-24h" type="checkbox" style="width:auto;" ${cfg.remind_24h_before ? 'checked' : ''} /> Remind 24 hours before deadline</label>
          <label style="display:flex;gap:8px;align-items:center;margin-bottom:10px;"><input id="rc-2h" type="checkbox" style="width:auto;" ${cfg.remind_2h_before ? 'checked' : ''} /> Remind 2 hours before deadline</label>
          <label style="display:flex;gap:8px;align-items:center;margin-bottom:10px;"><input id="rc-dl" type="checkbox" style="width:auto;" ${cfg.remind_at_deadline ? 'checked' : ''} /> Remind at exact deadline</label>
          <label style="display:flex;gap:8px;align-items:center;margin-bottom:14px;"><input id="rc-push" type="checkbox" style="width:auto;" ${cfg.enable_push ? 'checked' : ''} /> Enable browser/device Web Push notifications</label>
          <div class="grid-2">
            <div class="field"><label>Overdue Repeat Interval (minutes, 0 = off)</label><input id="rc-repeat" type="number" min="0" value="${Number(cfg.overdue_repeat_minutes ?? 120)}" /></div>
            <div class="field"><label>Custom Pre-Deadline Minutes (comma separated)</label><input id="rc-custom" type="text" value="${esc((cfg.custom_intervals_minutes || []).join(', '))}" placeholder="e.g. 720, 30" /></div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
            <button class="btn btn-secondary" data-close-modal type="button">Cancel</button>
            <button class="btn btn-primary" type="submit">Save Preferences</button>
          </div>
        </form>
      `);
      $('rem-cfg-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const custom = $('rc-custom').value
          .split(',')
          .map((x) => parseInt(x.trim(), 10))
          .filter((n) => Number.isFinite(n) && n > 0);
        try {
          await API.apiJson('/tasks/reminder-config', {
            method: 'PUT',
            body: JSON.stringify({
              notify_on_assign: $('rc-assign').checked,
              remind_24h_before: $('rc-24h').checked,
              remind_2h_before: $('rc-2h').checked,
              remind_at_deadline: $('rc-dl').checked,
              enable_push: $('rc-push').checked,
              overdue_repeat_minutes: Number($('rc-repeat').value || 0),
              custom_intervals_minutes: custom,
            }),
          });
          showToast('Reminder settings saved.', 'success');
          closeModal();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function openTaskDetailModal(taskId) {
    try {
      const data = await API.apiJson(`/tasks/${taskId}`);
      const t = data.task;
      const activity = data.activity || [];
      const attachments = data.attachments || [];
      const isAdmin = Boolean(state.user && state.user.is_admin);
      const isTerminal = t.status === 'Completed' || t.status === 'Cancelled';
      const myNameLower = ((state.user && state.user.username) || '').toLowerCase();
      const isAssignedToMe = (t.assigned_to || []).some((u) => String(u).toLowerCase() === myNameLower);

      openModal(`
        <div class="modal-head">
          <div>
            <span class="badge prio-${esc(t.priority)}">${esc(t.priority)}</span>
            <span class="badge ${statusClass(t.status)}">${esc(t.status)}</span>
            <h3 style="margin-top:6px;">[${esc(t.task_code)}] ${esc(t.title)}</h3>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <button id="btn-dt-followup-admin" class="btn btn-indigo btn-sm" type="button">Follow-up for Admin</button>
            <button class="btn btn-secondary btn-sm" data-close-modal type="button">Close</button>
          </div>
        </div>

        <div class="grid-2" style="font-size:13px;background:#f8fafc;padding:12px;border-radius:8px;margin-bottom:14px;">
          <div><strong>Assigned To:</strong> ${esc((t.assigned_to || []).join(', '))}</div>
          <div><strong>Assigned By:</strong> ${esc(t.created_by)}</div>
          <div><strong>Assigned At:</strong> ${esc(fmtDate(t.assigned_at))}</div>
          <div><strong>Deadline:</strong> ${esc(fmtDate(t.deadline))}</div>
          <div><strong>Estimated Duration:</strong> ${t.estimated_duration_minutes ? `${t.estimated_duration_minutes} min` : '—'}</div>
          <div><strong>Actual Duration:</strong> ${t.actual_duration_minutes ? `${t.actual_duration_minutes} min` : '—'}</div>
        </div>

        ${t.description ? `<div style="margin-bottom:12px;"><strong style="font-size:13px;">Description</strong><p style="font-size:13px;color:#334155;white-space:pre-wrap;">${esc(t.description)}</p></div>` : ''}
        ${t.instructions ? `<div style="margin-bottom:12px;background:#ecfdf5;padding:10px;border-radius:8px;"><strong style="font-size:13px;color:#065f46;">Instructions</strong><p style="font-size:13px;color:#064e3b;white-space:pre-wrap;">${esc(t.instructions)}</p></div>` : ''}
        ${t.completion_notes ? `<div style="margin-bottom:12px;background:#eff6ff;padding:10px;border-radius:8px;"><strong style="font-size:13px;">Completion Notes</strong><p style="font-size:13px;">${esc(t.completion_notes)}</p></div>` : ''}

        ${isAdmin && t.status === 'Extension Requested' ? `
          <div class="panel" style="background:#fae8ff;border-color:#e9d5ff;margin-bottom:14px;">
            <strong style="font-size:13px;">Extension Request Pending Decision</strong>
            <div class="grid-2" style="margin-top:8px;">
              <input id="ext-new-dl" type="datetime-local" value="${toLocalInputValue(t.deadline)}" />
              <input id="ext-comment" type="text" placeholder="Decision comment (optional)" />
            </div>
            <div style="display:flex;gap:8px;margin-top:8px;">
              <button id="btn-ext-approve" class="btn btn-primary btn-sm" type="button">Approve Extension</button>
              <button id="btn-ext-reject" class="btn btn-danger btn-sm" type="button">Reject</button>
            </div>
          </div>
        ` : ''}

        ${!isTerminal && (isAdmin || isAssignedToMe) ? `
          <div class="panel" style="background:#f8fafc;margin-bottom:14px;">
            <strong style="font-size:13px;">Update Progress &amp; Status</strong>
            <div class="grid-2" style="margin-top:8px;">
              <div class="field">
                <label>Status</label>
                <select id="dt-status">
                  ${['Acknowledged', 'In Progress', 'On Hold', 'Completed'].map((st) => `<option value="${st}" ${t.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label>Progress (%): <span id="dt-prog-val">${Number(t.progress_percent || 0)}</span>%</label>
                <input id="dt-prog" type="range" min="0" max="100" value="${Number(t.progress_percent || 0)}" />
              </div>
            </div>
            <div class="grid-2">
              <div class="field"><label>Actual Duration (min, optional)</label><input id="dt-act-min" type="number" min="0" value="${t.actual_duration_minutes ?? ''}" /></div>
              <div class="field"><label>Completion / Status Notes</label><input id="dt-notes" type="text" placeholder="Notes..." value="${esc(t.completion_notes || '')}" /></div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button id="btn-dt-save-status" class="btn btn-primary btn-sm" type="button">Save Status Update</button>
              <button id="btn-dt-req-ext" class="btn btn-indigo btn-sm" type="button">Request Extension</button>
              <button id="btn-dt-blocker" class="btn btn-danger btn-sm" type="button">Report Blocker</button>
            </div>
          </div>
        ` : ''}

        <div style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong style="font-size:13px;">Attachments (${attachments.length})</strong>
            <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
              + Upload File <input id="dt-upload-file" type="file" class="hidden" />
            </label>
          </div>
          ${attachments.length ? attachments.map((a) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #e2e8f0;font-size:12px;">
              <span>${esc(a.filename)} (${Math.max(1, Math.round((a.size_bytes || 0) / 1024))} KB) — by ${esc(a.uploaded_by)}</span>
              <button class="btn btn-secondary btn-sm" data-download-att="${a.id}" data-task-id="${t.id}" data-filename="${esc(a.filename)}" type="button">Download</button>
            </div>
          `).join('') : '<div style="font-size:12px;color:#64748b;">No attachments.</div>'}
        </div>

        <div>
          <strong style="font-size:13px;display:block;margin-bottom:8px;">Activity History</strong>
          ${activity.length ? activity.map((a) => `
            <div class="timeline-item">
              <div><strong>${esc(a.actor)}</strong> • ${esc(a.action)}${a.new_status ? ` (${esc(a.old_status || '—')} -> ${esc(a.new_status)})` : ''}</div>
              <div style="font-size:11px;color:#64748b;">${esc(fmtDate(a.created_at))}</div>
            </div>
          `).join('') : '<div style="font-size:12px;color:#64748b;">No history yet.</div>'}
        </div>
      `);

      const progInput = $('dt-prog');
      if (progInput) {
        progInput.addEventListener('input', () => { $('dt-prog-val').textContent = progInput.value; });
      }
      const saveStatusBtn = $('btn-dt-save-status');
      if (saveStatusBtn) {
        saveStatusBtn.addEventListener('click', async () => {
          const actMinVal = $('dt-act-min').value;
          try {
            await API.apiJson(`/tasks/${taskId}/status`, {
              method: 'POST',
              body: JSON.stringify({
                status: $('dt-status').value,
                progress_percent: Number($('dt-prog').value),
                actual_duration_minutes: actMinVal ? Number(actMinVal) : null,
                completion_notes: $('dt-notes').value.trim(),
              }),
            });
            showToast('Task status updated.', 'success');
            await openTaskDetailModal(taskId);
            await refreshActiveView();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }

      const reqExtBtn = $('btn-dt-req-ext');
      if (reqExtBtn) {
        reqExtBtn.addEventListener('click', () => openExtensionRequestModal(taskId, t.deadline));
      }
      const blockerBtn = $('btn-dt-blocker');
      if (blockerBtn) {
        blockerBtn.addEventListener('click', () => openBlockerModal(taskId));
      }
      const followUpBtn = $('btn-dt-followup-admin');
      if (followUpBtn) {
        followUpBtn.addEventListener('click', () => void openAssignToAdminModal(t));
      }

      const extApprove = $('btn-ext-approve');
      if (extApprove) {
        extApprove.addEventListener('click', async () => {
          try {
            await API.apiJson(`/tasks/${taskId}/extension-decision`, {
              method: 'POST',
              body: JSON.stringify({
                approved: true,
                new_deadline: new Date($('ext-new-dl').value).toISOString(),
                comment: $('ext-comment').value.trim(),
              }),
            });
            showToast('Extension approved.', 'success');
            await openTaskDetailModal(taskId);
            await refreshActiveView();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
      const extReject = $('btn-ext-reject');
      if (extReject) {
        extReject.addEventListener('click', async () => {
          try {
            await API.apiJson(`/tasks/${taskId}/extension-decision`, {
              method: 'POST',
              body: JSON.stringify({ approved: false, comment: $('ext-comment').value.trim() }),
            });
            showToast('Extension declined.', 'info');
            await openTaskDetailModal(taskId);
            await refreshActiveView();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }

      const fileInput = $('dt-upload-file');
      if (fileInput) {
        fileInput.addEventListener('change', async () => {
          if (!fileInput.files || !fileInput.files[0]) return;
          const fd = new FormData();
          fd.append('file', fileInput.files[0]);
          try {
            await API.apiJson(`/tasks/${taskId}/attachments`, { method: 'POST', body: fd });
            showToast('Attachment uploaded.', 'success');
            await openTaskDetailModal(taskId);
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function openExtensionRequestModal(taskId, currentDeadline) {
    openModal(`
      <div class="modal-head"><h3>Request Deadline Extension</h3><button class="btn btn-secondary btn-sm" data-close-modal type="button">Close</button></div>
      <form id="ext-req-form">
        <div class="field"><label>Proposed New Deadline *</label><input id="er-dl" type="datetime-local" required value="${toLocalInputValue(currentDeadline)}" /></div>
        <div class="field"><label>Reason *</label><textarea id="er-reason" required placeholder="Explain why more time is needed..."></textarea></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button class="btn btn-secondary" data-close-modal type="button">Cancel</button>
          <button class="btn btn-indigo" type="submit">Submit Request</button>
        </div>
      </form>
    `);
    $('ext-req-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await API.apiJson(`/tasks/${taskId}/request-extension`, {
          method: 'POST',
          body: JSON.stringify({
            requested_deadline: new Date($('er-dl').value).toISOString(),
            reason: $('er-reason').value.trim(),
          }),
        });
        showToast('Extension request sent to admin.', 'success');
        closeModal();
        await refreshActiveView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  function openBlockerModal(taskId) {
    openModal(`
      <div class="modal-head"><h3>Report Blocker / Difficulty</h3><button class="btn btn-secondary btn-sm" data-close-modal type="button">Close</button></div>
      <form id="blocker-form">
        <div class="field"><label>Describe the difficulty or blocker *</label><textarea id="bl-desc" required placeholder="What is blocking progress?"></textarea></div>
        <label style="display:flex;gap:8px;align-items:center;margin-bottom:14px;"><input id="bl-hold" type="checkbox" checked style="width:auto;" /> Put task status On Hold</label>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button class="btn btn-secondary" data-close-modal type="button">Cancel</button>
          <button class="btn btn-danger" type="submit">Report Blocker</button>
        </div>
      </form>
    `);
    $('blocker-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await API.apiJson(`/tasks/${taskId}/report-blocker`, {
          method: 'POST',
          body: JSON.stringify({ description: $('bl-desc').value.trim(), put_on_hold: $('bl-hold').checked }),
        });
        showToast('Blocker reported to administrator.', 'success');
        closeModal();
        await refreshActiveView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  // ============================================================================
  // Event Binding
  // ============================================================================
  function bindEvents() {
    $('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('login-error');
      errEl.classList.add('hidden');
      const btn = $('login-submit-btn');
      btn.disabled = true;
      try {
        const res = await API.apiJson('/task-auth/login', {
          method: 'POST',
          body: JSON.stringify({
            username: $('login-username').value.trim(),
            password: $('login-password').value,
          }),
        });
        API.setTokens(res.access_token || '', res.csrf_token || '');
        await onAuthenticated(res);
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
      } finally {
        btn.disabled = false;
      }
    });

    $('btn-logout').addEventListener('click', async () => {
      try { await API.apiJson('/task-auth/logout', { method: 'POST' }); } catch (_) {}
      try { global.localStorage.removeItem(WORKER_LINK_KEY); } catch (_) {}
      API.setTokens('', '');
      showLoginView();
    });

    $('btn-switch-mode').addEventListener('click', () => {
      state.viewMode = state.viewMode === 'admin' ? 'employee' : 'admin';
      updateSwitchButtonLabel();
      void refreshActiveView();
    });

    $('btn-enable-push').addEventListener('click', async () => {
      try {
        await API.enablePushNotifications();
        showToast('Push notifications enabled!', 'success');
        await refreshPushButton();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    $('btn-test-push').addEventListener('click', async () => {
      try {
        const r = await API.apiJson('/task-push/test', { method: 'POST' });
        showToast(`Sent test push to ${r.sent_count} device(s).`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    $('btn-notif-bell').addEventListener('click', (e) => {
      e.stopPropagation();
      $('notif-dropdown').classList.toggle('hidden');
    });

    document.addEventListener('click', (e) => {
      const dd = $('notif-dropdown');
      if (!dd.classList.contains('hidden') && !dd.contains(e.target) && e.target !== $('btn-notif-bell')) {
        dd.classList.add('hidden');
      }
    });

    $('btn-mark-all-read').addEventListener('click', async () => {
      try {
        await API.apiJson('/tasks/notifications/mark-read', { method: 'POST', body: JSON.stringify({ mark_all: true }) });
        await loadNotifications();
      } catch (_) {}
    });

    $('notif-list').addEventListener('click', async (e) => {
      const item = e.target.closest('.notif-item');
      if (!item) return;
      const nid = Number(item.getAttribute('data-notif-id'));
      const tid = Number(item.getAttribute('data-task-id'));
      if (nid) {
        try {
          await API.apiJson('/tasks/notifications/mark-read', {
            method: 'POST',
            body: JSON.stringify({ notification_ids: [nid] }),
          });
          await loadNotifications();
        } catch (_) {}
      }
      $('notif-dropdown').classList.add('hidden');
      if (tid) void openTaskDetailModal(tid);
    });

    $('btn-banner-filter-overdue').addEventListener('click', () => {
      if (state.viewMode === 'admin') {
        $('admin-filter-status').value = 'Overdue';
        void loadAdminOverview();
      } else {
        state.empBucket = 'overdue';
        void loadEmployeeTasks();
      }
    });

    // Admin tabs & filters
    document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.adminTab = btn.getAttribute('data-admin-tab');
        document.querySelectorAll('[data-admin-tab]').forEach((b) => b.classList.toggle('active', b === btn));
        ['tasks', 'employees', 'activity', 'team'].forEach((t) => {
          $(`admin-tab-${t}`).classList.toggle('hidden', t !== state.adminTab);
        });
        if (state.adminTab === 'team') void loadTaskUsers();
      });
    });

    ['admin-filter-employee', 'admin-filter-priority', 'admin-filter-status', 'admin-filter-from', 'admin-filter-to']
      .forEach((id) => $(id).addEventListener('change', () => void loadAdminOverview()));
    $('admin-filter-search').addEventListener('input', () => void loadAdminOverview());
    $('btn-admin-refresh').addEventListener('click', () => void Promise.all([loadAdminOverview(), loadEmployees(), loadTaskUsers()]));
    $('btn-open-create-task').addEventListener('click', () => openCreateTaskModal(null));
    $('btn-open-bulk-task').addEventListener('click', () => openBulkTaskModal());
    $('btn-open-create-user').addEventListener('click', () => openTaskUserModal(null));
    $('btn-team-tab-add-user').addEventListener('click', () => openTaskUserModal(null));
    $('btn-open-reminder-cfg').addEventListener('click', () => void openReminderConfigModal());

    $('admin-kpi-grid').addEventListener('click', (e) => {
      const card = e.target.closest('[data-kpi-status]');
      if (!card) return;
      $('admin-filter-status').value = card.getAttribute('data-kpi-status') || '';
      void loadAdminOverview();
    });

    // Employee tabs & search
    $('emp-bucket-tabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-bucket]');
      if (!btn) return;
      state.empBucket = btn.getAttribute('data-bucket');
      document.querySelectorAll('[data-bucket]').forEach((b) => b.classList.toggle('active', b === btn));
      void loadEmployeeTasks();
    });
    $('emp-kpi-grid').addEventListener('click', (e) => {
      const card = e.target.closest('[data-emp-kpi]');
      if (!card) return;
      state.empBucket = card.getAttribute('data-emp-kpi');
      document.querySelectorAll('[data-bucket]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-bucket') === state.empBucket));
      void loadEmployeeTasks();
    });
    $('emp-filter-search').addEventListener('input', () => void loadEmployeeTasks());
    $('btn-emp-refresh').addEventListener('click', () => void loadEmployeeTasks());
    $('btn-emp-assign-admin').addEventListener('click', () => void openAssignToAdminModal(null));

    // Delegated table actions & modal downloads
    document.body.addEventListener('click', async (e) => {
      if (e.target.closest('[data-close-modal]') || e.target === $('modal-backdrop')) {
        closeModal();
        return;
      }

      const dlBtn = e.target.closest('[data-download-att]');
      if (dlBtn) {
        const tid = dlBtn.getAttribute('data-task-id');
        const aid = dlBtn.getAttribute('data-download-att');
        const fname = dlBtn.getAttribute('data-filename') || 'attachment';
        try {
          const res = await API.apiFetch(`/tasks/${tid}/attachments/${aid}`);
          if (!res.ok) throw new Error('Download failed');
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fname;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
        } catch (err) {
          showToast(err.message, 'error');
        }
        return;
      }

      const actBtn = e.target.closest('[data-action]');
      if (!actBtn) return;
      const action = actBtn.getAttribute('data-action');
      const id = Number(actBtn.getAttribute('data-id'));
      if (!id) return;

      if (action === 'view-task') {
        void openTaskDetailModal(id);
      } else if (action === 'edit-task') {
        const task = (state.adminOverview?.tasks || []).find((x) => x.id === id);
        if (task) openCreateTaskModal(task);
      } else if (action === 'cancel-task') {
        const reason = global.prompt('Reason for cancelling this task (optional):') ?? null;
        if (reason === null) return;
        try {
          await API.apiJson(`/tasks/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) });
          showToast('Task cancelled.', 'info');
          await refreshActiveView();
        } catch (err) {
          showToast(err.message, 'error');
        }
      } else if (action === 'ack-task') {
        try {
          await API.apiJson(`/tasks/${id}/acknowledge`, { method: 'POST' });
          showToast('Task acknowledged.', 'success');
          await refreshActiveView();
        } catch (err) {
          showToast(err.message, 'error');
        }
      } else if (action === 'start-task') {
        try {
          await API.apiJson(`/tasks/${id}/status`, {
            method: 'POST',
            body: JSON.stringify({ status: 'In Progress', progress_percent: 10 }),
          });
          showToast('Task started.', 'success');
          await refreshActiveView();
        } catch (err) {
          showToast(err.message, 'error');
        }
      } else if (action === 'copy-user-link') {
        const u = (state.taskUsers || []).find((x) => x.id === id);
        if (!u || !u.access_token) return;
        const url = buildWorkerAccessUrl(u.access_token);
        try {
          await navigator.clipboard.writeText(url);
          showToast(`Personal link copied for ${u.username}!`, 'success');
        } catch (_) {
          showPersonalLinkModal(u.username, u.full_name, u.access_token);
        }
      } else if (action === 'regen-user-link') {
        const u = (state.taskUsers || []).find((x) => x.id === id);
        if (!u || !global.confirm(`Regenerate personal link for '${u.username}'? Their previous URL will stop working immediately.`)) return;
        try {
          const res = await API.apiJson(`/task-auth/users/${id}/regenerate-link`, { method: 'POST' });
          await loadTaskUsers();
          showPersonalLinkModal(u.username, u.full_name, res.access_token);
        } catch (err) {
          showToast(err.message, 'error');
        }
      } else if (action === 'edit-task-user') {
        const u = (state.taskUsers || []).find((x) => x.id === id);
        if (u) openTaskUserModal(u);
      } else if (action === 'toggle-task-user') {
        const u = (state.taskUsers || []).find((x) => x.id === id);
        if (!u) return;
        try {
          await API.apiJson(`/task-auth/users/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ is_active: !u.is_active }),
          });
          showToast(`User ${u.username} ${u.is_active ? 'disabled' : 'enabled'}.`, 'info');
          await Promise.all([loadEmployees(), loadTaskUsers()]);
        } catch (err) {
          showToast(err.message, 'error');
        }
      } else if (action === 'delete-task-user') {
        const u = (state.taskUsers || []).find((x) => x.id === id);
        if (!u || !global.confirm(`Delete Task Manager user '${u.username}'?`)) return;
        try {
          await API.apiJson(`/task-auth/users/${id}`, { method: 'DELETE' });
          showToast(`Deleted user ${u.username}.`, 'info');
          await Promise.all([loadEmployees(), loadTaskUsers()]);
        } catch (err) {
          showToast(err.message, 'error');
        }
      } else if (action === 'complete-task') {
        try {
          await API.apiJson(`/tasks/${id}/status`, {
            method: 'POST',
            body: JSON.stringify({ status: 'Completed', progress_percent: 100 }),
          });
          showToast('Task marked Completed!', 'success');
          await refreshActiveView();
        } catch (err) {
          showToast(err.message, 'error');
        }
      }
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data && event.data.type === 'OPEN_TASK' && event.data.taskId && state.user) {
          void openTaskDetailModal(Number(event.data.taskId));
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    void tryRestoreSession();
  });
})(window);
