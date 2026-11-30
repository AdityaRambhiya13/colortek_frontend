(function (global) {
  'use strict';

  function isTrustedApiOrigin(candidateUrl) {
    if (!candidateUrl || typeof candidateUrl !== 'string') return false;
    try {
      const parsed = new URL(candidateUrl.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
      const origin = parsed.origin;
      if (global.location && origin === global.location.origin) return true;
      if (typeof global.COLORTEK_API_URL === 'string' && global.COLORTEK_API_URL.trim()) {
        try {
          if (origin === new URL(global.COLORTEK_API_URL.trim()).origin) return true;
        } catch (_) {}
      }
      if (origin === 'http://localhost:8000' || origin === 'http://127.0.0.1:8000') return true;
      if (origin === 'https://colortek-backend.onrender.com') return true;
      if (/^https:\/\/colortek-[a-z0-9-]+\.onrender\.com$/.test(origin)) return true;
      if (/^https:\/\/[a-z0-9-]+\.up\.railway\.app$/.test(origin)) return true;
      return false;
    } catch (_) {
      return false;
    }
  }

  function resolveApiBase() {
    const buildApi = typeof global.COLORTEK_API_URL === 'string' ? global.COLORTEK_API_URL.trim() : '';
    if (buildApi && isTrustedApiOrigin(buildApi)) {
      return buildApi.replace(/\/+$/, '');
    }
    try {
      const stored = (global.localStorage && global.localStorage.getItem('colortek_api_base_url')) || '';
      if (stored && isTrustedApiOrigin(stored)) {
        return stored.replace(/\/+$/, '');
      }
    } catch (_) {}
    if (global.location && (global.location.hostname === 'localhost' || global.location.hostname === '127.0.0.1')) {
      return 'http://localhost:8000';
    }
    return 'https://colortek-backend.onrender.com';
  }

  const API_BASE = resolveApiBase();
  const API_V1 = `${API_BASE}/api/v1`;

  let accessToken = sessionStorage.getItem('task_access_token') || '';
  let csrfToken = sessionStorage.getItem('task_csrf_token') || '';

  function readCookie(name) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : '';
  }

  function setTokens(tok, csrf) {
    if (tok !== undefined) {
      accessToken = tok || '';
      if (accessToken) sessionStorage.setItem('task_access_token', accessToken);
      else sessionStorage.removeItem('task_access_token');
    }
    if (csrf !== undefined) {
      csrfToken = csrf || '';
      if (csrfToken) sessionStorage.setItem('task_csrf_token', csrfToken);
      else sessionStorage.removeItem('task_csrf_token');
    }
  }

  let refreshingPromise = null;

  async function refreshSession() {
    if (refreshingPromise) return refreshingPromise;
    refreshingPromise = (async () => {
      try {
        const res = await fetch(`${API_V1}/task-auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });
        if (!res.ok) return null;
        const data = await res.json();
        setTokens(data.access_token || '', data.csrf_token || '');
        return data;
      } catch (_) {
        return null;
      } finally {
        refreshingPromise = null;
      }
    })();
    return refreshingPromise;
  }

  async function apiFetch(path, options = {}, retryOn401 = true) {
    const method = (options.method || 'GET').toUpperCase();
    const headers = Object.assign({}, options.headers || {});
    if (accessToken && !headers['Authorization']) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      const activeCsrf = csrfToken || readCookie('csrf_token');
      if (activeCsrf) {
        headers['X-CSRF-Token'] = activeCsrf;
      }
    }
    if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(`${API_V1}${path}`, {
      ...options,
      method,
      headers,
      credentials: 'include',
    });

    if (res.status === 401 && retryOn401 && !path.startsWith('/task-auth/')) {
      const refreshed = await refreshSession();
      if (refreshed) {
        return apiFetch(path, options, false);
      }
    }

    if (res.status === 403 && retryOn401 && !['GET', 'HEAD', 'OPTIONS'].includes(method) && !path.startsWith('/task-auth/')) {
      try {
        const cloneText = await res.clone().text();
        if (cloneText && cloneText.toLowerCase().includes('csrf')) {
          const meRes = await fetch(`${API_V1}/task-auth/me`, {
            method: 'GET',
            headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
            credentials: 'include',
          });
          if (meRes.ok) {
            const meData = await meRes.json();
            if (meData && meData.csrf_token) {
              setTokens(undefined, meData.csrf_token);
              return apiFetch(path, options, false);
            }
          }
        }
      } catch (_) {}
    }
    return res;
  }

  async function apiJson(path, options = {}) {
    const res = await apiFetch(path, options);
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (_) {
      data = { detail: text };
    }
    if (!res.ok) {
      const msg = (data && (data.detail || data.message)) || `Request failed (${res.status})`;
      throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
    }
    return data;
  }

  // WebSocket client with auto-reconnect
  let wsInstance = null;
  let wsTimer = null;
  let wsPingTimer = null;
  let wsStopped = false;
  let wsReconnectAttempts = 0;

  function connectWebSocket(onEvent, onStatusChange) {
    wsStopped = false;
    clearTimeout(wsTimer);
    clearInterval(wsPingTimer);
    if (wsInstance) {
      try { wsInstance.close(); } catch (_) {}
      wsInstance = null;
    }

    const baseHttp = API_BASE || global.location.origin;
    const wsUrlBase = baseHttp.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    const tokenPart = accessToken ? `?token=${encodeURIComponent(accessToken)}` : '';
    const url = `${wsUrlBase}/api/v1/ws/tasks${tokenPart}`;

    onStatusChange('connecting');
    try {
      const ws = new WebSocket(url);
      wsInstance = ws;

      ws.onopen = () => {
        wsReconnectAttempts = 0;
        onStatusChange('online');
        wsPingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send('ping');
          }
        }, 25000);
      };

      ws.onmessage = (evt) => {
        if (evt.data === 'pong') return;
        try {
          const parsed = JSON.parse(evt.data);
          onEvent(parsed);
        } catch (_) {}
      };

      ws.onclose = () => {
        clearInterval(wsPingTimer);
        onStatusChange('offline');
        if (!wsStopped) {
          const delay = Math.min(30000, 1500 * Math.pow(1.6, wsReconnectAttempts));
          wsReconnectAttempts += 1;
          wsTimer = setTimeout(() => connectWebSocket(onEvent, onStatusChange), delay);
        }
      };

      ws.onerror = () => {
        onStatusChange('offline');
      };
    } catch (_) {
      onStatusChange('offline');
    }
  }

  function disconnectWebSocket() {
    wsStopped = true;
    clearTimeout(wsTimer);
    clearInterval(wsPingTimer);
    if (wsInstance) {
      try { wsInstance.close(); } catch (_) {}
      wsInstance = null;
    }
  }

  // Web Push helpers
  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = global.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return null;
    try {
      const reg = await navigator.serviceWorker.register('/tasks/sw.js', { scope: '/tasks/' });
      return reg;
    } catch (e) {
      console.warn('Service worker registration failed:', e);
      return null;
    }
  }

  async function enablePushNotifications() {
    if (!('Notification' in global) || !('serviceWorker' in navigator) || !('PushManager' in global)) {
      throw new Error('Push notifications are not supported by this browser.');
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      throw new Error('Notification permission was denied.');
    }
    const reg = await registerServiceWorker();
    if (!reg) {
      throw new Error('Service Worker failed to register.');
    }
    await navigator.serviceWorker.ready;

    const { public_key } = await apiJson('/task-push/vapid-public-key');
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(public_key),
      });
    }
    const subJson = sub.toJSON();
    await apiJson('/task-push/subscribe', {
      method: 'POST',
      body: JSON.stringify({
        endpoint: subJson.endpoint,
        keys: subJson.keys,
      }),
    });
    return subJson;
  }

  async function getPushStatus() {
    if (!('Notification' in global) || !('serviceWorker' in navigator) || !('PushManager' in global)) {
      return 'unsupported';
    }
    if (Notification.permission === 'denied') return 'denied';
    if (Notification.permission !== 'granted') return 'prompt';
    const reg = await navigator.serviceWorker.getRegistration('/tasks/');
    if (!reg) return 'prompt';
    const sub = await reg.pushManager.getSubscription();
    return sub ? 'subscribed' : 'prompt';
  }

  global.TasksAPI = {
    API_V1,
    setTokens,
    refreshSession,
    apiFetch,
    apiJson,
    connectWebSocket,
    disconnectWebSocket,
    registerServiceWorker,
    enablePushNotifications,
    getPushStatus,
    downloadAttachmentUrl: (taskId, attId) => `${API_V1}/tasks/${taskId}/attachments/${attId}`,
    getAccessToken: () => accessToken,
  };
})(window);
