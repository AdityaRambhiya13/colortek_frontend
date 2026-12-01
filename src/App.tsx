import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { Login } from './components/Login';
import { PageLoadingSpinner } from './components/PageLoadingSpinner';

const CmsMain = React.lazy(() => import('./pages/CmsMain').then(m => ({ default: m.CmsMain })));
const MasterFormulation = React.lazy(() => import('./pages/MasterFormulation').then(m => ({ default: m.MasterFormulation })));
const QcMain = React.lazy(() => import('./pages/QcMain').then(m => ({ default: m.QcMain })));
const ProductionMain = React.lazy(() => import('./pages/ProductionMain').then(m => ({ default: m.ProductionMain })));
const RdMain = React.lazy(() => import('./pages/RdMain').then(m => ({ default: m.RdMain })));
const ComplaintsMain = React.lazy(() => import('./pages/ComplaintsMain').then(m => ({ default: m.ComplaintsMain })));
const UserManagement = React.lazy(() => import('./pages/UserManagement').then(m => ({ default: m.UserManagement })));
const GeofenceManagement = React.lazy(() => import('./pages/GeofenceManagement').then(m => ({ default: m.GeofenceManagement })));
const DatabaseManagement = React.lazy(() => import('./pages/DatabaseManagement').then(m => ({ default: m.DatabaseManagement })));
const ProductsMaster = React.lazy(() => import('./pages/ProductsMaster').then(m => ({ default: m.ProductsMaster })));
const BatchAuditSystemHealth = React.lazy(() => import('./pages/BatchAuditSystemHealth').then(m => ({ default: m.BatchAuditSystemHealth })));
const TaskManager = React.lazy(() => import('./pages/TaskManager').then(m => ({ default: m.TaskManager })));
import { AuthAPI } from './services/api';
import { LogOut, Info as InfoIcon, RefreshCw, CheckCircle2, AlertTriangle, AlertCircle, X as CloseIcon } from 'lucide-react';
import { toast as globalToast } from './utils/toast';
import { useGeofence } from './hooks/useGeofence';
import { GeofenceLockoutOverlay } from './components/GeofenceLockoutOverlay';
import { ErrorBoundary } from './components/ErrorBoundary';


export const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [availableProducts, setAvailableProducts] = useState<string[]>(() => {
    const raw = sessionStorage.getItem('available_products');
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [refreshingProducts, setRefreshingProducts] = useState(false);
  const [currentView, setCurrentView] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('view') || 'welcome';
  });
  const [sidebarMini, setSidebarMini] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [theme] = useState<'light' | 'dark'>('light');

  const [activeRoles, setActiveRoles] = useState<string[]>(() => {
    const r = sessionStorage.getItem('user_roles');
    return r ? r.split(',').map(s => s.trim().toLowerCase()).filter(Boolean) : [];
  });

  const cachedIsAdmin = sessionStorage.getItem('is_admin') === 'true';
  const isMasterAdmin = sessionStorage.getItem('product_name') === 'System Admin';
  const isAdmin = isMasterAdmin || cachedIsAdmin || activeRoles.includes('admin') || activeRoles.includes('all');

  // Geofence monitoring strictly for authenticated regular users (Admins are completely exempt worldwide)
  const geofence = useGeofence(isAuthenticated && !isAdmin);

  // Toast Notification System State
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'warning' | 'info' } | null>(null);
  const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const logoutTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Toast trigger helper
  const showToast = React.useCallback((message: string, type: 'success' | 'error' | 'warning' | 'info' = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
    };
  }, []);
  const refreshAvailableProducts = React.useCallback(async (showNotification = false) => {
    setRefreshingProducts(true);
    try {
      const [success, data] = await AuthAPI.getAccessibleProducts();
      if (success && typeof data !== 'string' && data && Array.isArray(data.products)) {
        setAvailableProducts(data.products);
        sessionStorage.setItem('available_products', JSON.stringify(data.products));
        if (showNotification) {
          showToast(`Synced ${data.products.length} product workspaces.`, 'info');
        }
      }
    } catch (err) {
      console.error('Failed to refresh accessible products:', err);
    } finally {
      setRefreshingProducts(false);
    }
  }, [showToast]);
  const lastSessionVerifyTimeRef = React.useRef<number>(0);

  // Subscribe to global toast events
  useEffect(() => {
    return globalToast.subscribe((p) => {
      showToast(p.message, p.type);
    });
  }, []);

  // Monitor network connection status
  useEffect(() => {
    const handleOffline = () => showToast('Network connection lost. Offline mode active.', 'error');
    const handleOnline = () => showToast('Network connection restored. Back online.', 'success');
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Keep-alive ping to prevent Render free-tier sleep (every 10 mins)
  useEffect(() => {
    const interval = setInterval(() => {
      AuthAPI.pingServer();
    }, 10 * 60 * 1000);
    // Initial ping
    AuthAPI.pingServer();
    return () => clearInterval(interval);
  }, []);

  // Initialize theme and verify active cached session
  useEffect(() => {
    // 1. Theme Configuration (Forced Light Mode)
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.className = 'light';

    // 2. Re-hydrate CSRF token from cookie into sessionStorage on page load
    // (The csrf_token cookie is NOT httponly so JS can read it)
    const existingCsrf = sessionStorage.getItem('csrf_token');
    if (!existingCsrf) {
      const cookieMatch = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]*)/);
      if (cookieMatch) {
        sessionStorage.setItem('csrf_token', decodeURIComponent(cookieMatch[1]));
      }
    }

    // 3. Auth Session Check
    const verifyUserSession = async () => {
      const storedUser = sessionStorage.getItem('username');
      if (storedUser) {
        const [success, data] = await AuthAPI.verifySession();
        if (success && typeof data !== 'string' && data) {
          lastSessionVerifyTimeRef.current = Date.now();
          setIsAuthenticated(true);
          if (data.role) {
            sessionStorage.setItem('user_roles', data.role);
            setActiveRoles(data.role.split(',').map((s: string) => s.trim().toLowerCase()).filter(Boolean));
          }
          if (data.accessible_products && Array.isArray(data.accessible_products) && data.accessible_products.length > 0) {
            setAvailableProducts(data.accessible_products);
            sessionStorage.setItem('available_products', JSON.stringify(data.accessible_products));
          } else {
            refreshAvailableProducts();
          }
          const urlView = new URLSearchParams(window.location.search).get('view');
          const cachedView = sessionStorage.getItem('active_view');
          if (!urlView && cachedView) {
            setCurrentView(cachedView);
          }
        } else {
          AuthAPI.logout();
          setIsAuthenticated(false);
        }
      }
      setSessionLoading(false);
    };

    verifyUserSession();
  }, []);

  // 3. Inactivity Auto-Logout System (30 minutes) + Background Session Verify
  useEffect(() => {
    if (!isAuthenticated) return;

    let lastActivityTime = Date.now();

    const updateActivity = () => {
      lastActivityTime = Date.now();
    };

    // Attach listeners for user interactions to reset the inactivity timer
    window.addEventListener('mousemove', updateActivity);
    window.addEventListener('keydown', updateActivity);
    window.addEventListener('click', updateActivity);
    window.addEventListener('scroll', updateActivity);

    // Periodically check for inactivity (every 30 seconds)
    const interval = setInterval(async () => {
      const inactiveDuration = Date.now() - lastActivityTime;
      const thirtyMinutes = 30 * 60 * 1000; // 30 minutes in milliseconds

      if (inactiveDuration >= thirtyMinutes) {
        showToast('Logged out due to 30 minutes of inactivity.', 'warning');
        AuthAPI.logout();
        setIsAuthenticated(false);
        setCurrentView('welcome');
      } else {
        // Every 5 minutes: silently refresh the access token using the refresh_token cookie
        const timeSinceLastVerify = Date.now() - lastSessionVerifyTimeRef.current;
        if (timeSinceLastVerify > 300000) {
          const storedUser = sessionStorage.getItem('username');
          if (storedUser) {
            // Try silent refresh first (renews the 30-min access token from 7-day refresh token)
            const refreshed = await AuthAPI.refreshSession();
            if (!refreshed) {
              // Refresh token also expired — fall back to verifySession check
              const [valid] = await AuthAPI.verifySession();
              if (!valid) {
                showToast('Session expired. Please log in again.', 'warning');
                if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
                logoutTimerRef.current = setTimeout(() => {
                  AuthAPI.logout();
                  setIsAuthenticated(false);
                  setCurrentView('welcome');
                }, 3000);
                return;
              }
            }
            lastSessionVerifyTimeRef.current = Date.now();
          }
        }
      }
    }, 30000); // Check every 30 seconds

    return () => {
      window.removeEventListener('mousemove', updateActivity);
      window.removeEventListener('keydown', updateActivity);
      window.removeEventListener('click', updateActivity);
      window.removeEventListener('scroll', updateActivity);
      clearInterval(interval);
    };
  }, [isAuthenticated]);

  // Theme Toggler (Disabled)
  const handleThemeToggle = () => {
    // Dark mode is permanently disabled
  };

  // View Router
  const handleViewChange = (viewName: string) => {
    if (viewName === 'product_select') {
      // Product switcher is embedded in the dashboard (welcome view) — just go there
      setCurrentView('welcome');
      sessionStorage.setItem('active_view', 'welcome');
      const url = new URL(window.location.href);
      url.searchParams.delete('view');
      window.history.pushState({}, '', url.toString());
      return;
    }
    setCurrentView(viewName);
    sessionStorage.setItem('active_view', viewName);

    const url = new URL(window.location.href);
    url.searchParams.set('view', viewName);
    window.history.pushState({}, '', url.toString());
  };

  // Listen for background product updates from anywhere in the app
  useEffect(() => {
    if (!isAuthenticated) return;
    const handleRefresh = () => {
      refreshAvailableProducts();
    };
    window.addEventListener('refresh-user-products', handleRefresh);
    return () => window.removeEventListener('refresh-user-products', handleRefresh);
  }, [isAuthenticated]);

  // Dynamically refresh accessible products whenever visiting the Dashboard (welcome)
  useEffect(() => {
    if (!isAuthenticated || currentView !== 'welcome') return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void refreshAvailableProducts();
    });
    return () => { cancelled = true; };
  }, [currentView, isAuthenticated, refreshAvailableProducts]);

  const handleLogout = () => {
    AuthAPI.logout();
    sessionStorage.removeItem('available_products');
    setAvailableProducts([]);
    setIsAuthenticated(false);
    setCurrentView('welcome');
    showToast('Logged out successfully', 'success');
  };

  const handleLoginSuccess = () => {
    lastSessionVerifyTimeRef.current = Date.now();
    setIsAuthenticated(true);
    const raw = sessionStorage.getItem('available_products');
    if (raw) {
      try { setAvailableProducts(JSON.parse(raw)); } catch { /* ignore malformed cache */ }
    }
    refreshAvailableProducts();
    const cachedView = sessionStorage.getItem('active_view');
    const params = new URLSearchParams(window.location.search);
    const urlView = params.get('view');
    
    const isMasterAdmin = sessionStorage.getItem('product_name') === 'System Admin';
    let targetView = urlView || cachedView || 'welcome';
    
    if (isMasterAdmin && !['user_management', 'geofence_management', 'database_management', 'products_master', 'batch_audit_system_health', 'task_manager'].includes(targetView)) {
      targetView = 'user_management';
    }

    const r = sessionStorage.getItem('user_roles');
    setActiveRoles(r ? r.split(',').map(s => s.trim().toLowerCase()).filter(Boolean) : []);
    
    setCurrentView(targetView);
    sessionStorage.setItem('active_view', targetView);
  };

  const handleProductSwitch = async (productName: string) => {
    showToast(`Switching to ${productName.replace(/_/g, ' ')}...`, 'info');
    const [success, data] = await AuthAPI.switchProduct(productName);
    if (success) {
      const r = sessionStorage.getItem('user_roles');
      setActiveRoles(r ? r.split(',').map(s => s.trim().toLowerCase()).filter(Boolean) : []);
      setCurrentView('welcome');
      showToast(`Switched to workspace: ${productName.replace(/_/g, ' ').toUpperCase()}`, 'success');
    } else {
      showToast(typeof data === 'string' ? data : 'Failed to switch product workspace.', 'error');
    }
  };

  // Router switch rendering individual screen pages
  const renderActivePage = () => {
    switch (currentView) {
      // Lab (CMS) Screens
      case 'lab_formulations':
      case 'past_lab_formulations':
      case 'rm_testing':
      case 'past_rm_testing':
        return <CmsMain activeSubView={currentView} onShowToast={showToast} onChangeView={handleViewChange} />;

      // Master Formulation Page
      case 'master_formulation':
      case 'lab_master_formulation':
      case 'mf_production':
        return <MasterFormulation viewMode={currentView} onShowToast={showToast} onChangeView={handleViewChange} />;

      // QC Lab Screen Routes
      case 'lab_report':
      case 'live_qc_approval':
      case 'production_batches_entry':
      case 'past_production_batches':
      case 'raw_material_entry':
      case 'past_rm_entries':
      case 'w-56_rnd_batches_entry':
      case 'past_w-56_rnd_batches':
      case 'production_batches_filter':
      case 'past_batches_filter':
      case 'lab_return_batches_entry':
      case 'past_lab_return_batches':
        return <QcMain activeSubView={currentView} onShowToast={showToast} />;

      // Production & BPBS Screens
      case 'formulation_sheet':
      case 'dispatch_register':
      case 'dispatch_history':
      case 'inward_register':
      case 'warehouse_dept':
      case 'daily_production':
      case 'daily_production_history':
      case 'rejected_material_record':
      case 'material_requistion_form':
      case 'live_production':
      case 'live_prod_view':
      case 'rm_stock':
        return <ProductionMain activeSubView={currentView} onShowToast={showToast} />;

      // R&D Pages
      case 'rd':
      case 'past_rd_entries':
        return <RdMain activeSubView={currentView} onShowToast={showToast} />;

      // Complaints Screens
      case 'complaints':
      case 'complaints_lab':
      case 'repaired_formulations':
        return <ComplaintsMain activeSubView={currentView} onShowToast={showToast} onChangeView={handleViewChange} />;

      // System Administration Routes
      case 'user_management':
        return <UserManagement onShowToast={showToast} />;
      case 'geofence_management':
        return <GeofenceManagement onShowToast={showToast} />;
      case 'database_management':
        return <DatabaseManagement onShowToast={showToast} />;
      case 'products_master':
        return <ProductsMaster onShowToast={showToast} />;
      case 'batch_audit_system_health':
        return <BatchAuditSystemHealth onShowToast={showToast} />;

      // Task Manager
      case 'task_manager':
        return <TaskManager onShowToast={showToast} />;

      // Fallback Welcome Dashboard
      case 'welcome':
      default: {
        const activeProduct = sessionStorage.getItem('product_name') || '';
        const username = sessionStorage.getItem('username') || '';

        // Format product name for display: convert product names to UPPERCASE
        const formatProduct = (name: string) => (name || '').replace(/_/g, ' ').toUpperCase();

        return (
          <div className="animated-fade" style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: '40px 40px',
            textAlign: 'center',
            minHeight: '60vh',
            gap: '36px'
          }}>
            {/* Welcome Heading */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
              <h1 style={{
                fontSize: '2.2rem',
                fontWeight: 800,
                margin: 0,
                background: 'linear-gradient(135deg, var(--primary-color), #6366f1)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent'
              }}>
                Welcome, {username}!
              </h1>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: 0 }}>
                Active workspace: <strong style={{ color: 'var(--primary-color)' }}>{formatProduct(activeProduct)}</strong>
              </p>
            </div>

            {/* Product Switcher Grid — available products */}
            <div style={{ width: '100%', maxWidth: '1320px', padding: '0 12px', boxSizing: 'border-box' }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '12px',
                marginBottom: '16px'
              }}>
                <p style={{
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: 'var(--text-secondary)',
                  margin: 0,
                  textAlign: 'center'
                }}>
                  Switch Product Workspace ({availableProducts.length})
                </p>
                <button
                  id="btn-sync-workspaces"
                  onClick={() => refreshAvailableProducts(true)}
                  disabled={refreshingProducts}
                  title="Refresh Workspaces List from Database"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 10px',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    borderRadius: '999px',
                    border: '1px solid var(--border-color, #cbd5e1)',
                    background: 'var(--card-bg, #f8fafc)',
                    color: 'var(--text-secondary)',
                    cursor: refreshingProducts ? 'not-allowed' : 'pointer',
                    transition: 'all 0.2s ease',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                  }}
                  onMouseEnter={e => {
                    if (!refreshingProducts) {
                      (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--primary-color)';
                      (e.currentTarget as HTMLButtonElement).style.color = 'var(--primary-color)';
                    }
                  }}
                  onMouseLeave={e => {
                    if (!refreshingProducts) {
                      (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-color, #cbd5e1)';
                      (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-secondary)';
                    }
                  }}
                >
                  <RefreshCw size={12} style={{ animation: refreshingProducts ? 'spin 1s linear infinite' : 'none' }} />
                  <span>{refreshingProducts ? 'Syncing...' : 'Sync'}</span>
                </button>
              </div>

              {availableProducts.length > 0 ? (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
                  gap: '12px',
                  width: '100%'
                }}>
                  {availableProducts.map((product) => {
                    const isActive = product.toLowerCase() === activeProduct.toLowerCase();
                    return (
                      <button
                        key={product}
                        id={`ws-switch-${product}`}
                        onClick={() => handleProductSwitch(product)}
                        title={formatProduct(product)}
                        style={{
                          padding: '16px 12px',
                          borderRadius: '999px',
                          border: isActive
                            ? '2px solid var(--primary-color)'
                            : '1px solid var(--border-color, #cbd5e1)',
                          background: isActive
                            ? 'var(--primary-light)'
                            : 'var(--card-bg, #f8fafc)',
                          color: isActive ? 'var(--primary-color)' : 'var(--text-secondary)',
                          fontWeight: isActive ? 800 : 700,
                          fontSize: '0.85rem',
                          cursor: 'pointer',
                          boxShadow: isActive ? 'var(--shadow-glow)' : '0 1px 3px rgba(0,0,0,0.05)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          transition: 'all 0.2s ease',
                          outline: 'none',
                          letterSpacing: '0.02em',
                          minHeight: '48px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: '100%'
                        }}
                        onMouseEnter={e => {
                          if (!isActive) {
                            (e.currentTarget as HTMLButtonElement).style.background = 'var(--primary-light)';
                            (e.currentTarget as HTMLButtonElement).style.color = 'var(--primary-color)';
                            (e.currentTarget as HTMLButtonElement).style.border = '2px solid var(--primary-color)';
                            (e.currentTarget as HTMLButtonElement).style.boxShadow = 'var(--shadow-glow)';
                          }
                        }}
                        onMouseLeave={e => {
                          if (!isActive) {
                            (e.currentTarget as HTMLButtonElement).style.background = 'var(--card-bg, #f8fafc)';
                            (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-secondary)';
                            (e.currentTarget as HTMLButtonElement).style.border = '1px solid var(--border-color, #cbd5e1)';
                            (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 1px 3px rgba(0,0,0,0.05)';
                          }
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {formatProduct(product)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div style={{
                  padding: '32px',
                  background: 'var(--card-bg, #f8fafc)',
                  borderRadius: '12px',
                  border: '1px dashed var(--border-color, #cbd5e1)',
                  color: 'var(--text-secondary)',
                  fontSize: '0.9rem'
                }}>
                  No product workspaces assigned yet. Click "Sync" above to check for available workspaces.
                </div>
              )}
            </div>


          </div>
        );
      }
    }
  };

  // Render full screen session verification loader on initial load
  if (sessionLoading) {
    return (
      <div style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #18181b, #27272a, #000000)',
        color: 'white',
        gap: '16px'
      }}>
        <div style={{
          width: '36px',
          height: '36px',
          border: '3px solid rgba(255,255,255,0.1)',
          borderTopColor: 'var(--primary-color)',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite'
        }}></div>
        <span style={{ fontSize: '0.85rem', color: '#cbd5e1', letterSpacing: '0.05em' }}>VERIFYING CLOUD SESSION...</span>
      </div>
    );
  }

  // Task Manager can run as its own portal (its own login screen) without a Lab session.
  if (currentView === 'task_manager' && !isAuthenticated) {
    return (
      <div style={{ height: '100vh', overflowY: 'auto', background: 'var(--bg-app, #f8fafc)' }}>
        <ErrorBoundary>
          <React.Suspense fallback={<PageLoadingSpinner />}>
            <TaskManager onShowToast={showToast} standalone />
          </React.Suspense>
        </ErrorBoundary>
        {toast && (
          <div className={`toast-alert ${toast.type}`} role="alert" aria-live="assertive">
            <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-primary)' }}>{toast.message}</span>
          </div>
        )}
      </div>
    );
  }

  // Render Login portal if unauthenticated
  if (!isAuthenticated) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  if (isMasterAdmin) {
    return (
      <div className="dark-theme" data-theme="dark" style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        backgroundColor: '#090c15',
        color: '#f8fafc',
        fontFamily: 'system-ui, -apple-system, sans-serif'
      }}>
        {/* App Header (No Sidebar) */}
        <header style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 18px',
          background: '#0b0f19',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          minHeight: '60px',
          boxSizing: 'border-box',
          flexWrap: 'wrap',
          gap: '10px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{
              fontWeight: 700,
              fontSize: '1.15rem',
              letterSpacing: '0.03em',
              background: 'linear-gradient(135deg, #c084fc, #818cf8)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent'
            }}>
              Colortek Admin Panel
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
              Logged in as <strong style={{ color: '#ffffff' }}>{sessionStorage.getItem('username')}</strong>
            </span>
            <button
              onClick={handleLogout}
              style={{
                backgroundColor: '#dc2626',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                padding: '6px 14px',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                transition: 'all 0.2s ease',
                minHeight: '34px'
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#b91c1c'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#dc2626'}
            >
              <LogOut size={14} />
              Logout
            </button>
          </div>
        </header>

        {/* Tab Selector Bar (Horizontally scrollable on mobile) */}
        <div style={{
          display: 'flex',
          backgroundColor: '#0f172a',
          borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
          padding: '0 16px',
          boxSizing: 'border-box',
          overflowX: 'auto',
          WebkitOverflowScrolling: 'touch',
          scrollbarWidth: 'none',
          gap: '4px'
        }}>
          <button
            onClick={() => handleViewChange('user_management')}
            style={{
              padding: '14px 18px',
              backgroundColor: 'transparent',
              border: 'none',
              borderBottom: currentView === 'user_management' ? '3px solid #c084fc' : '3px solid transparent',
              color: currentView === 'user_management' ? '#ffffff' : '#94a3b8',
              fontWeight: currentView === 'user_management' ? 700 : 600,
              fontSize: '0.88rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              outline: 'none',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            User Management
          </button>
          <button
            onClick={() => handleViewChange('geofence_management')}
            style={{
              padding: '14px 18px',
              backgroundColor: 'transparent',
              border: 'none',
              borderBottom: currentView === 'geofence_management' ? '3px solid #10b981' : '3px solid transparent',
              color: currentView === 'geofence_management' ? '#ffffff' : '#94a3b8',
              fontWeight: currentView === 'geofence_management' ? 700 : 600,
              fontSize: '0.88rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              outline: 'none',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            📍 Geofence Control
          </button>
          <button
            onClick={() => handleViewChange('database_management')}
            style={{
              padding: '14px 18px',
              backgroundColor: 'transparent',
              border: 'none',
              borderBottom: currentView === 'database_management' ? '3px solid #c084fc' : '3px solid transparent',
              color: currentView === 'database_management' ? '#ffffff' : '#94a3b8',
              fontWeight: currentView === 'database_management' ? 700 : 600,
              fontSize: '0.88rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              outline: 'none',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            Database Management
          </button>
          <button
            onClick={() => handleViewChange('products_master')}
            style={{
              padding: '14px 18px',
              backgroundColor: 'transparent',
              border: 'none',
              borderBottom: currentView === 'products_master' ? '3px solid #c084fc' : '3px solid transparent',
              color: currentView === 'products_master' ? '#ffffff' : '#94a3b8',
              fontWeight: currentView === 'products_master' ? 700 : 600,
              fontSize: '0.88rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              outline: 'none',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            Products Master
          </button>
          <button
            onClick={() => handleViewChange('batch_audit_system_health')}
            style={{
              padding: '14px 18px',
              backgroundColor: 'transparent',
              border: 'none',
              borderBottom: currentView === 'batch_audit_system_health' ? '3px solid #c084fc' : '3px solid transparent',
              color: currentView === 'batch_audit_system_health' ? '#ffffff' : '#94a3b8',
              fontWeight: currentView === 'batch_audit_system_health' ? 700 : 600,
              fontSize: '0.88rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              outline: 'none',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            Batch Audit & Health
          </button>
          <button
            type="button"
            onClick={() => handleViewChange('task_manager')}
            style={{
              padding: '14px 18px',
              backgroundColor: 'transparent',
              border: 'none',
              borderBottom: currentView === 'task_manager' ? '3px solid #34d399' : '3px solid transparent',
              color: '#34d399',
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            Task Manager ↗
          </button>
        </div>

        {/* Admin Content Area (Responsive Padding) */}
        <main style={{
          flex: 1,
          overflowY: 'auto',
          padding: '18px 16px',
          boxSizing: 'border-box',
          backgroundColor: '#090c15'
        }}>
          <React.Suspense fallback={<PageLoadingSpinner />}>
            {renderActivePage()}
          </React.Suspense>
        </main>

        {/* Toast Alert Dialog */}
      {toast && (
        <div className={`toast-alert ${toast.type}`} role="alert" aria-live="assertive">
          {toast.type === 'success' && <CheckCircle2 size={16} color="var(--color-success, #10B981)" />}
          {toast.type === 'error' && <AlertCircle size={16} color="var(--color-error, #EF4444)" />}
          {toast.type === 'warning' && <AlertTriangle size={16} color="var(--color-warning, #F59E0B)" />}
          {toast.type === 'info' && <InfoIcon size={16} color="var(--primary-color, #3B82F6)" />}
          <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-primary)' }}>
            {toast.message}
          </span>
          <button
            onClick={() => setToast(null)}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-light)',
              marginLeft: '8px',
              display: 'flex',
              alignItems: 'center',
              padding: '2px',
            }}
            title="Dismiss"
          >
            <CloseIcon size={14} />
          </button>
        </div>
      )}
      </div>
    );
  }

  return (
    <div className="app-container">
      {/* Geofence Lockout Overlay for regular users outside perimeter */}
      {isAuthenticated && !isAdmin && geofence.isGeofenceActive && !geofence.isInside && (
        <GeofenceLockoutOverlay
          locationName={geofence.locationName}
          allowedRadius={geofence.allowedRadius}
          distance={geofence.distance}
          error={geofence.error}
          isChecking={geofence.isChecking}
          onRefresh={geofence.refreshLocation}
          onLogout={handleLogout}
        />
      )}

      {/* Dynamic Sidebar Navigation */}
      <Sidebar
        currentView={currentView}
        onChangeView={(v) => {
          handleViewChange(v);
          setMobileSidebarOpen(false);
        }}
        miniMode={sidebarMini}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onToggleMiniMode={() => setSidebarMini(!sidebarMini)}
        onLogout={handleLogout}
      />

      {/* Main App Page Viewport */}
      <main className="main-viewport">
        {!['lab_formulations', 'past_lab_formulations', 'rm_testing', 'past_rm_testing'].includes(currentView) && (
          <Header
            currentView={currentView}
            onChangeView={handleViewChange}
            onThemeToggle={handleThemeToggle}
            theme={theme}
            onLogout={handleLogout}
            onToggleMobileSidebar={() => setMobileSidebarOpen(prev => !prev)}
          />
        )}

        {/* Global Page Content Container */}
        <div className="content-wrapper">
          <ErrorBoundary>
            <React.Suspense fallback={<PageLoadingSpinner />}>
              {renderActivePage()}
            </React.Suspense>
          </ErrorBoundary>
        </div>
      </main>

      {/* Toast Alert Dialog */}
      {toast && (
        <div className={`toast-alert ${toast.type}`} role="alert" aria-live="assertive">
          {toast.type === 'success' && <CheckCircle2 size={16} color="var(--color-success, #10B981)" />}
          {toast.type === 'error' && <AlertCircle size={16} color="var(--color-error, #EF4444)" />}
          {toast.type === 'warning' && <AlertTriangle size={16} color="var(--color-warning, #F59E0B)" />}
          {toast.type === 'info' && <InfoIcon size={16} color="var(--primary-color, #3B82F6)" />}
          <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-primary)' }}>
            {toast.message}
          </span>
          <button
            onClick={() => setToast(null)}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-light)',
              marginLeft: '8px',
              display: 'flex',
              alignItems: 'center',
              padding: '2px',
            }}
            title="Dismiss"
          >
            <CloseIcon size={14} />
          </button>
        </div>
      )}
    </div>
  );
};
export default App;
