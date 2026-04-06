// Living Room HQ — Client-side JS

document.addEventListener('DOMContentLoaded', () => {
  initSidebar();
  initNotifications();
  initCommandPalette();
  initTasks();
  initAlerts();
});

// ===== SIDEBAR =====
function initSidebar() {
  const hamburger = document.querySelector('.mobile-hamburger');
  const sidebar = document.querySelector('.sidebar');
  const close = document.querySelector('.sidebar-close');

  if (hamburger && sidebar) {
    hamburger.addEventListener('click', () => sidebar.classList.add('open'));
  }
  if (close && sidebar) {
    close.addEventListener('click', () => sidebar.classList.remove('open'));
  }
  // Close on outside click (mobile)
  document.addEventListener('click', (e) => {
    if (sidebar && sidebar.classList.contains('open') && !sidebar.contains(e.target) && e.target !== hamburger) {
      sidebar.classList.remove('open');
    }
  });

  // Highlight active nav link
  const currentPath = window.location.pathname;
  document.querySelectorAll('.nav-link').forEach(link => {
    const href = link.getAttribute('href');
    if (href === currentPath || (href !== '/' && currentPath.startsWith(href))) {
      link.classList.add('active');
    }
  });
}

// ===== NOTIFICATIONS =====
function initNotifications() {
  const bell = document.querySelector('.notif-bell');
  const dropdown = document.querySelector('.notif-dropdown');
  if (!bell || !dropdown) return;

  bell.addEventListener('click', (e) => {
    e.stopPropagation();
    dropdown.classList.toggle('open');
    if (dropdown.classList.contains('open')) loadNotifications();
  });

  document.addEventListener('click', (e) => {
    if (!dropdown.contains(e.target) && e.target !== bell) {
      dropdown.classList.remove('open');
    }
  });

  const markAll = document.querySelector('.notif-mark-all');
  if (markAll) {
    markAll.addEventListener('click', async () => {
      await fetch('/api/notifications/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true })
      });
      loadNotifications();
      updateBadge(0);
    });
  }

  // Initial badge load
  loadNotificationCount();
}

async function loadNotifications() {
  try {
    const res = await fetch('/api/notifications');
    const data = await res.json();
    const list = document.querySelector('.notif-list');
    if (!list) return;

    if (data.notifications.length === 0) {
      list.innerHTML = '<div class="notif-empty">No notifications</div>';
    } else {
      list.innerHTML = data.notifications.map(n => `
        <div class="notif-item ${n.is_read ? '' : 'unread'}" data-id="${n.id}" onclick="handleNotifClick(${n.id}, '${n.link || ''}')">
          <div class="notif-item-title">${escapeHtml(n.title)}</div>
          ${n.message ? `<div class="notif-item-msg">${escapeHtml(n.message)}</div>` : ''}
          <div class="notif-item-time">${timeAgo(n.created_at)}</div>
        </div>
      `).join('');
    }
    updateBadge(data.unread);
  } catch (err) {
    console.error('Failed to load notifications:', err);
  }
}

async function loadNotificationCount() {
  try {
    const res = await fetch('/api/notifications');
    const data = await res.json();
    updateBadge(data.unread);
  } catch (err) { /* ignore */ }
}

function updateBadge(count) {
  const badge = document.querySelector('.notif-badge');
  if (!badge) return;
  if (count > 0) {
    badge.textContent = count > 99 ? '99+' : count;
    badge.style.display = 'flex';
  } else {
    badge.style.display = 'none';
  }
}

async function handleNotifClick(id, link) {
  await fetch('/api/notifications/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id })
  });
  if (link) window.location.href = link;
  else loadNotifications();
}

// ===== COMMAND PALETTE =====
const CMD_PAGES = [
  { label: 'Dashboard', icon: '🏠', path: '/dashboard' },
  { label: 'Handbook', icon: '📖', path: '/handbook' },
  { label: 'Staff Database', icon: '👥', path: '/staff' },
  { label: 'Hierarchy', icon: '🏛️', path: '/hierarchy' },
  { label: 'Permissions', icon: '🔑', path: '/permissions' },
  { label: 'Moderation', icon: '⚖️', path: '/moderation' },
  { label: 'Cases', icon: '📁', path: '/cases' },
  { label: 'Chat', icon: '💬', path: '/chat' },
  { label: 'Announcements', icon: '📢', path: '/announcements' },
  { label: 'Suggestions', icon: '💡', path: '/suggestions' },
  { label: 'LOA', icon: '🏖️', path: '/loa' },
  { label: 'Audit Log', icon: '📋', path: '/audit-log' },
  { label: 'Admin Panel', icon: '⚙️', path: '/admin' },
  { label: 'Settings', icon: '🔧', path: '/settings' },
  { label: 'My Profile', icon: '👤', path: '/profile' },
  { label: 'Logout', icon: '🚪', path: '/logout' }
];

function initCommandPalette() {
  const overlay = document.querySelector('.cmd-overlay');
  const input = document.querySelector('.cmd-input');
  const results = document.querySelector('.cmd-results');
  const btn = document.querySelector('.cmd-palette-btn');

  if (!overlay || !input || !results) return;

  function open() {
    overlay.classList.add('open');
    input.value = '';
    input.focus();
    renderResults('');
  }

  function close() {
    overlay.classList.remove('open');
  }

  if (btn) btn.addEventListener('click', open);

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
      e.preventDefault();
      if (overlay.classList.contains('open')) close();
      else open();
    }
    if (e.key === 'Escape' && overlay.classList.contains('open')) close();
  });

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });

  input.addEventListener('input', () => renderResults(input.value));

  let selectedIdx = -1;
  input.addEventListener('keydown', (e) => {
    const items = results.querySelectorAll('.cmd-item');
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIdx = Math.min(selectedIdx + 1, items.length - 1);
      updateSelected(items);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIdx = Math.max(selectedIdx - 1, 0);
      updateSelected(items);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[selectedIdx]) items[selectedIdx].click();
    }
  });

  function updateSelected(items) {
    items.forEach((item, i) => item.classList.toggle('selected', i === selectedIdx));
  }

  function renderResults(query) {
    selectedIdx = 0;
    const q = query.toLowerCase().trim();
    const filtered = q ? CMD_PAGES.filter(p => p.label.toLowerCase().includes(q)) : CMD_PAGES;
    results.innerHTML = filtered.map((p, i) => `
      <div class="cmd-item ${i === 0 ? 'selected' : ''}" onclick="window.location.href='${p.path}'">
        <span class="cmd-item-icon">${p.icon}</span>
        <span>${p.label}</span>
      </div>
    `).join('');
    if (filtered.length === 0) {
      results.innerHTML = '<div class="notif-empty">No results found</div>';
    }
  }
}

// ===== DAILY TASKS =====
function initTasks() {
  document.querySelectorAll('.task-checkbox').forEach(cb => {
    cb.addEventListener('change', async () => {
      const key = cb.dataset.taskKey;
      const completed = cb.checked;
      const item = cb.closest('.checkbox-item');
      item.classList.toggle('checked', completed);

      await fetch('/api/tasks/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task_key: key, completed })
      });

      updateTaskProgress();
    });
  });
}

function updateTaskProgress() {
  const total = document.querySelectorAll('.task-checkbox').length;
  const completed = document.querySelectorAll('.task-checkbox:checked').length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  const fill = document.querySelector('.task-progress-fill');
  const text = document.querySelector('.task-progress-pct');
  if (fill) fill.style.width = pct + '%';
  if (text) text.textContent = pct + '%';
}

// ===== ADMIN ALERTS =====
function initAlerts() {
  document.querySelectorAll('.alert-dismiss').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.alertId;
      await fetch('/api/alerts/dismiss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alert_id: id })
      });
      btn.closest('.alert-card').remove();
    });
  });
}

// ===== UTILITIES =====
function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function timeAgo(dateStr) {
  const now = new Date();
  const date = new Date(dateStr);
  const diff = Math.floor((now - date) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
  if (diff < 604800) return Math.floor(diff / 86400) + 'd ago';
  return date.toLocaleDateString();
}
