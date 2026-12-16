/* =========================================
   STREETIVA - API & Auth JavaScript Utilities
   ========================================= */

const API_BASE = 'http://localhost:5000/api';

// ===== Token Management =====
const getToken = () => localStorage.getItem('streetiva_token');
const getUser = () => { try { return JSON.parse(localStorage.getItem('streetiva_user')); } catch { return null; } };
const setAuth = (token, user) => { localStorage.setItem('streetiva_token', token); localStorage.setItem('streetiva_user', JSON.stringify(user)); };
const clearAuth = () => { localStorage.removeItem('streetiva_token'); localStorage.removeItem('streetiva_user'); };
const isLoggedIn = () => !!getToken();

// ===== API Request Helper =====
const apiRequest = async (endpoint, options = {}) => {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) };
  if (options.body instanceof FormData) delete headers['Content-Type'];
  try {
    const res = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Request failed');
    return data;
  } catch (err) {
    throw err;
  }
};

const api = {
  get: (endpoint) => apiRequest(endpoint, { method: 'GET' }),
  post: (endpoint, body) => apiRequest(endpoint, { method: 'POST', body: JSON.stringify(body) }),
  postForm: (endpoint, formData) => apiRequest(endpoint, { method: 'POST', body: formData, headers: {} }),
  put: (endpoint, body) => apiRequest(endpoint, { method: 'PUT', body: JSON.stringify(body) }),
  putForm: (endpoint, formData) => apiRequest(endpoint, { method: 'PUT', body: formData, headers: {} }),
  delete: (endpoint) => apiRequest(endpoint, { method: 'DELETE' }),
};

// ===== Toast Notifications =====
function showToast(message, type = 'info', duration = 4000) {
  let container = document.getElementById('toast-container');
  if (!container) { container = document.createElement('div'); container.id = 'toast-container'; container.className = 'toast-container'; document.body.appendChild(container); }
  const icons = { success: 'check-circle', error: 'x-circle', info: 'info', warning: 'alert-triangle' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<i data-lucide="${icons[type] || 'info'}" style="width:18px;height:18px;flex-shrink:0;margin-top:1px"></i><div><div class="toast-title">${type.charAt(0).toUpperCase() + type.slice(1)}</div><div class="toast-msg">${message}</div></div><button class="toast-close" onclick="this.closest('.toast').remove()">âœ•</button>`;
  container.appendChild(toast);
  if (window.lucide) lucide.createIcons();
  setTimeout(() => { toast.style.opacity = '0'; toast.style.transform = 'translateX(100%)'; toast.style.transition = 'all 0.3s'; setTimeout(() => toast.remove(), 300); }, duration);
}

// ===== Auth Redirect =====
function requireAuth(role = null) {
  if (!isLoggedIn()) { window.location.href = '/login.html'; return false; }
  const user = getUser();
  if (role && user.role !== role) {
    showToast(`Access denied. ${role} account required.`, 'error');
    setTimeout(() => window.location.href = 'index.html', 1500);
    return false;
  }
  return user;
}

function logout() {
  clearAuth();
  showToast('Logged out successfully', 'success');
  setTimeout(() => window.location.href = 'index.html', 1000);
}

// ===== Navbar Auth State =====
function updateNavbar() {
  const user = getUser();
  const loginLink = document.getElementById('nav-login');
  const registerLink = document.getElementById('nav-register');
  const userMenu = document.getElementById('nav-user-menu');
  const userNameEl = document.getElementById('nav-user-name');
  if (user) {
    if (loginLink) loginLink.style.display = 'none';
    if (registerLink) registerLink.style.display = 'none';
    if (userMenu) { userMenu.style.display = 'flex'; }
    if (userNameEl) userNameEl.textContent = user.name.split(' ')[0];
  }
}

// ===== Notification Count =====
async function loadNotifCount() {
  const badge = document.getElementById('notif-count-badge');
  if (!badge || !isLoggedIn()) return;
  try {
    const data = await api.get('/notifications?limit=1');
    if (data.unreadCount > 0) {
      badge.textContent = data.unreadCount > 99 ? '99+' : data.unreadCount;
      badge.style.display = 'flex';
    } else {
      badge.style.display = 'none';
    }
  } catch {}
}

// ===== Format date =====
function formatDate(d) {
  if (!d) return 'N/A';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function formatDateShort(d) {
  if (!d) return 'N/A';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
function timeAgo(d) {
  const now = Date.now(); const then = new Date(d).getTime();
  const diff = Math.floor((now - then) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff/60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff/3600)}h ago`;
  return `${Math.floor(diff/86400)}d ago`;
}

// ===== Status Badge =====
function statusBadge(status) {
  const map = { 'Submitted': 'badge-info', 'Received': 'badge-info', 'Verified': 'badge-info', 'Technician Assigned': 'badge-warning', 'Repair Started': 'badge-warning', 'Repair Completed': 'badge-success', 'Admin Verified': 'badge-success', 'Resolved': 'badge-success' };
  return `<span class="badge ${map[status] || 'badge-muted'}">${status}</span>`;
}

function priorityBadge(priority) {
  return `<span class="badge priority-${priority}">${priority}</span>`;
}

// ===== Theme Toggle =====
function initTheme() {
  const saved = localStorage.getItem('streetiva_theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  updateThemeIcon(saved);
}
function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('streetiva_theme', next);
  updateThemeIcon(next);
}
function updateThemeIcon(theme) {
  const btn = document.getElementById('theme-toggle');
  if (btn) btn.innerHTML = theme === 'dark' ? 'â˜€ï¸' : 'ðŸŒ™';
}

// ===== Mobile Nav =====
function initMobileNav() {
  const hamburger = document.getElementById('hamburger');
  const navLinks = document.getElementById('nav-links');
  if (!hamburger || !navLinks) return;
  hamburger.addEventListener('click', () => {
    navLinks.classList.toggle('open');
    hamburger.classList.toggle('open');
  });
}

// ===== Scroll animations =====
function initScrollAnimations() {
  const reveals = document.querySelectorAll('.reveal');
  const obs = new IntersectionObserver((entries) => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visible'); obs.unobserve(e.target); } });
  }, { threshold: 0.1 });
  reveals.forEach(el => obs.observe(el));
}

// ===== Navbar scroll effect =====
function initNavbarScroll() {
  const navbar = document.querySelector('.navbar');
  if (!navbar) return;
  window.addEventListener('scroll', () => {
    if (window.scrollY > 10) navbar.classList.add('scrolled');
    else navbar.classList.remove('scrolled');
  });
}

// ===== Initialize all shared behaviors =====
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  updateNavbar();
  initMobileNav();
  initScrollAnimations();
  initNavbarScroll();
  loadNotifCount();
  if (window.lucide) lucide.createIcons();
});

