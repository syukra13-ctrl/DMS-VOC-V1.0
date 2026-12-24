import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  LayoutGrid, FileText, Settings, Shield, LogOut, CheckCircle2, RefreshCw,
  AlertOctagon, Key, Database, Truck, Eye, Star, Clock, FileSpreadsheet,
  ChevronLeft, ChevronRight, Menu, X, Bell, BellRing, BellOff
} from 'lucide-react';
import Dashboard from './components/Dashboard.js';
import VOCRegistry from './components/VOCRegistry.js';
import VOCWizard from './components/VOCWizard.js';
import AdminPanel from './components/AdminPanel.js';
import CustomerFeedback from './components/CustomerFeedback.js';
import DatabaseManagement from './components/DatabaseManagement.js';
import NotificationCenter from './components/NotificationCenter.js';
import SlaDashboard from './components/SlaDashboard.js';
import GlobalFilterBar, { GlobalFilterState } from './components/GlobalFilterBar.js';
import Reporting from './components/Reporting.js';
import VOCDetailView from './components/VOCDetailView.js';
import MasterDataCenter from './components/MasterDataCenter.js';
import companyLogo from './assets/images/company_logo_1786602426434.jpg';
import { User, VOCTicket } from './types.js';
import { t, formatDateTimeWIB } from './locales/id.js';
import { hasPermission } from './utils/rbac.js';

// Helper to calculate initial route based on user permissions
const getInitialRouteForUser = (userData: any): string => {
  if (!userData) return 'dashboard';
  const navItems = [
    { id: 'dashboard', perm: 'view_dashboard' },
    { id: 'registry', perm: 'view_voc_registry' },
    { id: 'reports', perm: 'view_reports' },
    { id: 'master-data', perm: 'view_master_data' },
    { id: 'admin', perm: 'view_system_security' }
  ];
  const allowed = navItems.filter(item => hasPermission(userData, item.perm));
  if (allowed.length > 0) {
    return allowed[0].id;
  }
  return 'no_access';
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 10000);
    return () => clearInterval(timer);
  }, []);
  const [currentRoute, setCurrentRoute] = useState<string>('dashboard');
  const [editingTicketNumber, setEditingTicketNumber] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => localStorage.getItem('sidebar_collapsed') === 'true');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('sidebar_collapsed', sidebarCollapsed ? 'true' : 'false');
  }, [sidebarCollapsed]);

  // Global VOC Tickets state
  const [tickets, setTickets] = useState<VOCTicket[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const lastFetchRef = useRef<number>(0);

  // Browser Push Notification State & Refs
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }
    return 'denied';
  });

  const previousTicketsRef = useRef<Record<string, VOCTicket>>({});
  const isInitialFetchRef = useRef(true);

  // Helper to trigger Desktop Push Notification via Web Notification API
  const sendBrowserNotification = (title: string, body: string, vocNumber?: string) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      try {
        const notification = new Notification(title, {
          body,
          icon: '/favicon.ico',
          tag: vocNumber ? `voc-${vocNumber}` : undefined,
        });
        notification.onclick = () => {
          window.focus();
          if (vocNumber) {
            navigateTo('detail', vocNumber);
          }
        };
      } catch (err) {
        console.error('Error triggering Browser Push Notification:', err);
      }
    }
  };

  // Request Notification permission handler
  const handleRequestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Browser Anda tidak mendukung Web Notification API', 'error');
      return;
    }

    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        showToast('Browser Push Notification berhasil diaktifkan!', 'success');
        sendBrowserNotification(
          '🔔 Notifikasi VOC Aktif',
          'Notifikasi Browser telah berhasil diaktifkan. Anda akan menerima update VOC secara real-time.'
        );
      } else if (perm === 'denied') {
        showToast('Izin notifikasi ditolak oleh browser.', 'error');
      }
    } catch (err) {
      console.error('Error requesting notification permission:', err);
    }
  };

  // Notification Trigger Diffing Engine (Strict 5 Rules, No Duplicate Spam)
  const processTicketNotificationDiffs = (fetchedTickets: VOCTicket[], currentUser: User) => {
    if (!currentUser) return;

    const previousMap = previousTicketsRef.current;
    const newMap: Record<string, VOCTicket> = {};
    fetchedTickets.forEach(t => {
      if (t.voc_number) newMap[t.voc_number] = t;
    });

    let notifiedKeys: string[] = [];
    try {
      notifiedKeys = JSON.parse(localStorage.getItem('voc_notified_event_keys') || '[]');
    } catch (_) {
      notifiedKeys = [];
    }
    const notifiedSet = new Set(notifiedKeys);

    // On initial app load, mark existing tickets as already notified to prevent 50 historical notifications
    if (isInitialFetchRef.current) {
      fetchedTickets.forEach(t => {
        if (t.voc_number) {
          notifiedSet.add(`${t.voc_number}_NEW_ASSIGNED_${currentUser.username}`);
          notifiedSet.add(`${t.voc_number}_HIGH_PRIORITY_NEW`);
        }
      });
      localStorage.setItem('voc_notified_event_keys', JSON.stringify([...notifiedSet]));
      previousTicketsRef.current = newMap;
      isInitialFetchRef.current = false;
      return;
    }

    const canApprove = hasPermission(currentUser, 'approve_reject_voc');
    const loggedUsername = (currentUser.username || '').toLowerCase();
    const loggedFullName = (currentUser.full_name || '').toLowerCase();

    fetchedTickets.forEach(t => {
      const vocNum = t.voc_number;
      if (!vocNum) return;

      const prevTicket = previousMap[vocNum];
      const isNewTicket = !prevTicket;

      const opLead = (t.operation_lead || '').toLowerCase();
      const isMyLead = opLead !== '' && (opLead === loggedUsername || opLead === loggedFullName);

      // RULE 1: VOC Baru Ditugaskan ke Saya
      if (isNewTicket && isMyLead) {
        const key = `${vocNum}_NEW_ASSIGNED_${currentUser.username}`;
        if (!notifiedSet.has(key)) {
          notifiedSet.add(key);
          sendBrowserNotification(
            `📌 VOC Baru Ditugaskan`,
            `VOC Baru: ${vocNum} - ${t.category || t.voc_type || 'Komplain'} ditugaskan ke Anda`,
            vocNum
          );
        }
      }

      // RULE 2: VOC Complete - Menunggu Review
      const isNowComplete = (t.status || '').toUpperCase() === 'COMPLETE';
      const wasComplete = prevTicket && (prevTicket.status || '').toUpperCase() === 'COMPLETE';
      if (isNowComplete && !wasComplete && canApprove) {
        const key = `${vocNum}_STATUS_COMPLETE`;
        if (!notifiedSet.has(key)) {
          notifiedSet.add(key);
          sendBrowserNotification(
            `✅ VOC Complete - Menunggu Review`,
            `VOC ${vocNum} sudah Complete, menunggu review Anda`,
            vocNum
          );
        }
      }

      // RULE 3: VOC Dikembalikan (Return) untuk Direvisi
      const isNowOnProgress = (t.status || '').toUpperCase() === 'ON PROGRESS';
      const wasInReviewOrComplete = prevTicket && ['REVIEW', 'NEED REVIEW', 'NEED_REVIEW', 'COMPLETE'].includes((prevTicket.status || '').toUpperCase());
      if (isNowOnProgress && wasInReviewOrComplete && isMyLead) {
        const key = `${vocNum}_STATUS_RETURNED`;
        if (!notifiedSet.has(key)) {
          notifiedSet.add(key);
          const notes = t.review_notes || t.closing_notes || '';
          sendBrowserNotification(
            `↩️ VOC Dikembalikan untuk Direvisi`,
            `VOC ${vocNum} dikembalikan untuk direvisi${notes ? `: ${notes}` : ''}`,
            vocNum
          );
        }
      }

      // RULE 4: VOC Prioritas HIGH Baru Masuk
      const isHighPriority = (t.priority || '').toUpperCase() === 'HIGH';
      if (isNewTicket && isHighPriority && canApprove) {
        const key = `${vocNum}_HIGH_PRIORITY_NEW`;
        if (!notifiedSet.has(key)) {
          notifiedSet.add(key);
          sendBrowserNotification(
            `⚠️ VOC Prioritas HIGH Baru`,
            `⚠️ VOC Prioritas HIGH baru: ${vocNum} - ${t.category || t.voc_type || 'Komplain'}`,
            vocNum
          );
        }
      }

      // RULE 5: VOC Mendekati/Lewat Batas SLA
      const isComplaint = !t.voc_type || t.voc_type === 'Komplain';
      const isOverSLA = t.slaStatus === 'Over SLA' || t.resolutionSLAStatus === 'OVER_SLA';
      const is80PercentSLA = t.resolutionSLALimitHours && t.resolutionSLARemainingHrs != null && (t.resolutionSLARemainingHrs / t.resolutionSLALimitHours) <= 0.2;

      if (isComplaint && isNowOnProgress && (isOverSLA || is80PercentSLA) && (isMyLead || canApprove)) {
        const key = `${vocNum}_SLA_ALERT_${isOverSLA ? 'OVER' : '80PCT'}`;
        if (!notifiedSet.has(key)) {
          notifiedSet.add(key);
          sendBrowserNotification(
            `⏰ Peringatan SLA VOC`,
            `⏰ VOC ${vocNum} mendekati/melebihi batas SLA`,
            vocNum
          );
        }
      }
    });

    localStorage.setItem('voc_notified_event_keys', JSON.stringify([...notifiedSet]));
    previousTicketsRef.current = newMap;
  };

  // Authentication credentials state
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Toast notifications state
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Show Toast helper
  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4500);
  };

  // URL Query Parameters checking (Customer feedback gateway checker)
  const queryParams = new URLSearchParams(window.location.search);
  const feedbackTicketNo = queryParams.get('feedback');

  // Load session from cookie on mount
  useEffect(() => {
    const checkSession = async () => {
      if (feedbackTicketNo) {
        setLoading(false);
        return; // skip main admin auth check for public customer gateway
      }

      try {
        const res = await fetch('/api/auth/me');
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const json = await res.json();
          const userData = json.success ? json.data : json;
          setUser(userData);
          // Auto route based on user permissions
          const startRoute = getInitialRouteForUser(userData);
          setCurrentRoute(startRoute);
        }
      } catch (err) {
        console.error('Session authentication check error:', err);
      } finally {
        setLoading(false);
      }
    };

    checkSession();
  }, [feedbackTicketNo]);

  // Global Tickets Loader
  const fetchTickets = async () => {
    setTicketsLoading(true);
    try {
      const res = await fetch('/api/voc?limit=1000');
      const contentType = res.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');

      if (res.ok) {
        if (!isJson) {
          console.warn('Server returned non-JSON response (possibly index.html during server reboot/dev update).');
          return;
        }
        const json = await res.json();
        const data = json.success ? json.data : json;
        setTickets(data);

        // Data integrity safeguard when database records exceed single batch fetch limit
        if (json.pagination && json.pagination.totalRecords > json.pagination.limit) {
          console.warn(
            '[DATA INTEGRITY] Total VOC records exceed fetch limit — dashboard/notif data may be incomplete. Consider raising limit or implementing true pagination for this consumer.'
          );
        }

        if (user) {
          processTicketNotificationDiffs(data, user);
        }
        lastFetchRef.current = Date.now();
      } else {
        if (res.status === 401) {
          setUser(null);
          showToast(t.app.sessionExpired, 'error');
          return;
        }
        let errMsg = `Failed to load VOC tickets (HTTP ${res.status})`;
        if (isJson) {
          try {
            const errJson = await res.json();
            if (errJson && errJson.message) {
              errMsg += `: ${errJson.message}`;
            }
          } catch (_) {}
        } else if (res.status === 503) {
          errMsg = 'System is currently initializing. Please try again in a few seconds.';
        } else if (res.statusText) {
          errMsg += `: ${res.statusText}`;
        }
        showToast(errMsg, 'error');
      }
    } catch (err: any) {
      console.error('Error fetching VOC tickets globally:', err);
      showToast(`Network error fetching VOC tickets: ${err.message || err}`, 'error');
    } finally {
      setTicketsLoading(false);
    }
  };

  const handleUpdateTicket = (updatedTicket: VOCTicket) => {
    setTickets(prev => {
      const idx = prev.findIndex(t => t.voc_number === updatedTicket.voc_number);
      let newTickets = [...prev];
      if (idx !== -1) {
        newTickets[idx] = updatedTicket;
      } else {
        newTickets.push(updatedTicket);
      }
      return newTickets.sort((a, b) => {
        const dateA = new Date(a.created_at || a.received_date).getTime();
        const dateB = new Date(b.created_at || b.received_date).getTime();
        if (dateB !== dateA) {
          return dateB - dateA;
        }
        return (b.voc_number || '').localeCompare(a.voc_number || '');
      });
    });
  };

  const handleDeleteTicket = (vocNumber: string) => {
    setTickets(prev => prev.filter(t => t.voc_number !== vocNumber));
  };

  useEffect(() => {
    if (user) {
      fetchTickets();
    }
  }, [user]);

  // Handle auto-refresh on window focus (30s throttle)
  useEffect(() => {
    const handleFocus = () => {
      if (!user) return;
      const now = Date.now();
      if (now - lastFetchRef.current > 30000) {
        console.log('Window focused & throttle expired. Re-fetching VOC tickets globally...');
        fetchTickets();
      }
    };

    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
    };
  }, [user]);

  // Global filters and search state
  const [globalSearch, setGlobalSearch] = useState('');
  const [globalFilters, setGlobalFilters] = useState<GlobalFilterState>({
    dateRange: { start: '', end: '' },
    branch: 'ALL',
    customer: 'ALL',
    driver: 'ALL',
    priority: 'ALL',
    smartValue: 'ALL',
    status: 'ALL',
    assignedUser: 'ALL',
    vocType: 'ALL'
  });

  const hasActiveFilters = useMemo(() => {
    return (
      globalSearch !== '' ||
      globalFilters.dateRange.start !== '' ||
      globalFilters.dateRange.end !== '' ||
      globalFilters.branch !== 'ALL' ||
      globalFilters.customer !== 'ALL' ||
      globalFilters.driver !== 'ALL' ||
      globalFilters.priority !== 'ALL' ||
      globalFilters.smartValue !== 'ALL' ||
      globalFilters.status !== 'ALL' ||
      globalFilters.assignedUser !== 'ALL' ||
      globalFilters.vocType !== 'ALL'
    );
  }, [globalFilters, globalSearch]);

  const filteredTickets = useMemo(() => {
    return tickets.filter(t => {
      // Search term match
      if (globalSearch) {
        const s = globalSearch.toLowerCase();
        const match =
          (t.voc_number && t.voc_number.toLowerCase().includes(s)) ||
          (t.driver_name && t.driver_name.toLowerCase().includes(s)) ||
          (t.customer && t.customer.toLowerCase().includes(s)) ||
          (t.branch && t.branch.toLowerCase().includes(s)) ||
          (t.operation_lead && t.operation_lead.toLowerCase().includes(s));
        if (!match) return false;
      }

      // Date range match
      if (globalFilters.dateRange.start) {
        const start = new Date(globalFilters.dateRange.start).getTime();
        const rec = new Date(t.received_date).getTime();
        if (rec < start) return false;
      }
      if (globalFilters.dateRange.end) {
        const end = new Date(globalFilters.dateRange.end).getTime() + 86400000;
        const rec = new Date(t.received_date).getTime();
        if (rec > end) return false;
      }

      // Exact filters match
      if (globalFilters.branch !== 'ALL' && t.branch !== globalFilters.branch) return false;
      if (globalFilters.customer !== 'ALL' && t.customer !== globalFilters.customer) return false;
      if (globalFilters.driver !== 'ALL' && t.driver_name !== globalFilters.driver) return false;
      if (globalFilters.priority !== 'ALL' && t.priority !== globalFilters.priority) return false;
      if (globalFilters.smartValue !== 'ALL' && t.smart_value !== globalFilters.smartValue) return false;
      // Status filter match
      if (globalFilters.status !== 'ALL') {
        const s = (t.status || '').toUpperCase();
        const targetS = globalFilters.status.toUpperCase();
        if (targetS === 'UNDER REVIEW' || targetS === 'UNDER_REVIEW') {
          const isPending =
            s === 'UNDER REVIEW' ||
            s === 'UNDER_REVIEW' ||
            s === 'MENUNGGU TINDAK LANJUT' ||
            t.non_complaint_status_action === 'Menunggu Tindak Lanjut' ||
            (s !== 'DONE' && s !== 'CLOSED' && s !== 'APPROVED' && (t.voc_type === 'Kritik' || t.voc_type === 'Saran'));
          if (!isPending) return false;
        } else if (targetS === 'OVER_SLA') {
          const isOverSla =
            t.responseSLAStatus === 'OVER_SLA' ||
            t.resolutionSLAStatus === 'OVER_SLA';
          if (!isOverSla) return false;
        } else if (targetS === 'OPEN') {
          if (s !== 'OPEN' && s !== 'NEW') return false;
        } else if (targetS === 'ON PROGRESS' || targetS === 'ON_PROGRESS') {
          if (
            s !== 'ON PROGRESS' &&
            s !== 'ON_PROGRESS' &&
            s !== 'UNDER INVESTIGATION' &&
            s !== 'ACTION IN PROGRESS' &&
            s !== 'RETURNED'
          ) {
            return false;
          }
        } else if (targetS === 'COMPLETE') {
          if (
            s !== 'COMPLETE' &&
            s !== 'REVIEW' &&
            s !== 'NEED REVIEW' &&
            s !== 'NEED_REVIEW' &&
            s !== 'PENDING REVIEW' &&
            s !== 'PENDING_REVIEW' &&
            s !== 'WAITING APPROVAL'
          ) {
            return false;
          }
        } else if (targetS === 'DONE') {
          if (s !== 'DONE' && s !== 'CLOSED' && s !== 'APPROVED') return false;
        } else if (t.status !== globalFilters.status) {
          return false;
        }
      }

      // vocType match
      if (globalFilters.vocType !== 'ALL') {
        const ticketVocType = t.voc_type || 'Komplain';
        if (globalFilters.vocType === 'KRITIK_SARAN') {
          if (ticketVocType !== 'Kritik' && ticketVocType !== 'Saran') return false;
        } else if (ticketVocType !== globalFilters.vocType) {
          return false;
        }
      }

      // Assigned Lead match
      if (globalFilters.assignedUser !== 'ALL') {
        const lead = (t.operation_lead || '').toLowerCase();
        const selected = globalFilters.assignedUser.toLowerCase();
        if (lead !== selected) return false;
      }

      return true;
    });
  }, [tickets, globalSearch, globalFilters]);

  // Submit sign in to server
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput, password: passwordInput })
      });

      if (res.ok) {
        const json = await res.json();
        const userData = json.success ? json.data : json;
        setUser(userData);
        showToast(`Welcome back, ${userData.username}!`, 'success');
        
        const startRoute = getInitialRouteForUser(userData);
        setCurrentRoute(startRoute);
      } else {
        const err = await res.json();
        setAuthError(err.message || 'Authentication failed. Please verify credentials.');
      }
    } catch (err) {
      setAuthError('Connection error to auth servers.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Logout session
  const handleLogout = async () => {
    setMobileMenuOpen(false);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setUser(null);
      showToast('Logged out successfully.', 'success');
    } catch (err) {
      showToast('Error logging out', 'error');
    }
  };

  // Navigation controller helper
  const navigateTo = (route: string, ticketNum: string | null = null) => {
    // Dashboard has no filter UI of its own — its KPI cards always reflect the
    // full ticket list. If the user drilled in from a KPI card (which sets a
    // status/vocType filter on globalFilters before jumping to Registry) and
    // then navigates back to Dashboard, that leftover filter would silently
    // narrow every KPI on the overview to 0. Reset it whenever Dashboard is
    // (re)entered, regardless of how the user got there.
    if (route === 'dashboard') {
      setGlobalFilters(prev => ({ ...prev, status: 'ALL', vocType: 'ALL' }));
    }
    setEditingTicketNumber(ticketNum);
    setCurrentRoute(route);
    setMobileMenuOpen(false);
  };

  // If customer is accessing public feedback page
  if (feedbackTicketNo) {
    return <CustomerFeedback vocNumber={feedbackTicketNo} onShowToast={showToast} />;
  }

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-8 gap-5 font-sans selection:bg-emerald-100">
        <div className="relative flex items-center justify-center">
          <div className="w-16 h-16 rounded-full border-3 border-slate-100 border-t-amber-500 animate-spin"></div>
          <img
            src={companyLogo}
            alt="DMS Logo"
            referrerPolicy="no-referrer"
            className="w-8 h-8 object-contain absolute animate-pulse"
          />
        </div>
        <div className="text-center space-y-1">
          <span className="text-xs font-bold text-slate-800 tracking-wide">{t.app.title} VOC Portal</span>
          <p className="text-[11px] text-slate-400">{t.app.securingEnv}</p>
        </div>
      </div>
    );
  }

  // Login view if unauthenticated
  if (!user) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 font-sans selection:bg-emerald-100">
        {/* Toast Toast alerts */}
        {toast && (
          <div className={`fixed top-6 right-6 z-[110] p-4 rounded-xl border shadow-xs flex items-center gap-3 max-w-sm animate-in fade-in slide-in-from-top-4 duration-200 ${
            toast.type === 'success' ? 'bg-emerald-50/90 text-emerald-800 border-emerald-100/80' : 'bg-rose-50/90 text-rose-800 border-rose-100/80'
          }`}>
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span className="text-xs font-medium">{toast.message}</span>
          </div>
        )}

        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200/60 shadow-md overflow-hidden p-8 space-y-8">
          {/* Logo Brand banner */}
          <div className="text-center space-y-3">
            <div className="p-3 bg-white rounded-2xl border border-slate-100 shadow-xs inline-block mx-auto">
              <img
                src={companyLogo}
                alt="PT Duta Mitra Solusindo"
                referrerPolicy="no-referrer"
                className="h-16 md:h-20 w-auto object-contain mx-auto max-w-[280px]"
              />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">{t.app.title}</h2>
              <p className="text-xs text-slate-400 font-medium tracking-wide">{t.app.subtitle}</p>
            </div>
          </div>

          <form onSubmit={handleLoginSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">{t.app.usernameLabel}</label>
              <input
                type="text"
                required
                placeholder="e.g. ridho_cool"
                value={usernameInput}
                onChange={e => setUsernameInput(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-emerald-600 focus:bg-white focus:ring-3 focus:ring-emerald-500/10 transition-all placeholder:text-slate-400 text-slate-800"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">{t.app.passwordLabel}</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={passwordInput}
                onChange={e => setPasswordInput(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-emerald-600 focus:bg-white focus:ring-3 focus:ring-emerald-500/10 transition-all placeholder:text-slate-400 text-slate-800"
              />
            </div>

            {/* Warning block error */}
            {authError && (
              <div className="p-3.5 bg-rose-50 border border-rose-100 text-rose-800 rounded-xl text-xs flex items-start gap-2.5 leading-relaxed">
                <AlertOctagon className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span className="font-medium">{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-sm font-semibold tracking-wide transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Key className="w-4 h-4" />
              {authLoading ? t.app.verifying : t.app.signIn}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Dynamic Navigation side rail items
  const sidebarNavItems = [
    { id: 'dashboard', label: t.menus.dashboard, icon: LayoutGrid, perm: 'view_dashboard' },
    { id: 'registry', label: t.menus.registry, icon: FileText, perm: 'view_voc_registry' },
    { id: 'reports', label: t.menus.reports, icon: FileSpreadsheet, perm: 'view_reports' },
    { id: 'master-data', label: t.menus.masterData, icon: Database, perm: 'view_master_data' },
    { id: 'admin', label: t.menus.security, icon: Shield, perm: 'view_system_security' }
  ].filter(item => hasPermission(user, item.perm));

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex font-sans text-slate-800 selection:bg-emerald-100">
      {/* Toast notifications */}
      {toast && (
        <div className={`fixed top-6 right-6 z-[110] p-4 rounded-xl border shadow-xs flex items-center gap-3 max-w-sm animate-in fade-in slide-in-from-top-4 duration-200 ${
          toast.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-100' : 'bg-rose-50 text-rose-800 border-rose-100'
        }`}>
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span className="text-xs font-semibold">{toast.message}</span>
        </div>
      )}

      {/* LEFT SIDEBAR RAIL */}
      <aside className={`bg-white border-r border-slate-200/60 flex flex-col justify-between shrink-0 hidden md:flex no-print transition-all duration-300 ease-in-out ${sidebarCollapsed ? 'w-[72px]' : 'w-64'}`}>
        <div className={`space-y-8 transition-all duration-300 ${sidebarCollapsed ? 'p-3' : 'p-6'}`}>
          {/* DMS Title logo & Collapse Toggle */}
          <div className={`flex items-center ${sidebarCollapsed ? 'justify-center flex-col gap-3' : 'justify-between'}`}>
            <div className="flex items-center gap-3 overflow-hidden">
              <div
                className={`bg-white border border-slate-200/80 rounded-xl flex items-center justify-center shadow-xs shrink-0 transition-all ${
                  sidebarCollapsed ? 'w-10 h-10 p-1.5' : 'h-11 px-2.5 min-w-[44px]'
                }`}
                title={t.app.title}
              >
                <img
                  src={companyLogo}
                  alt="PT Duta Mitra Solusindo Logo"
                  referrerPolicy="no-referrer"
                  className={`${sidebarCollapsed ? 'w-full h-full object-contain' : 'h-7 w-auto object-contain'}`}
                />
              </div>
              {!sidebarCollapsed && (
                <div className="animate-in fade-in duration-200 whitespace-nowrap min-w-0">
                  <h1 className="text-xs font-extrabold tracking-tight text-slate-900 leading-tight truncate">{t.app.title}</h1>
                  <span className="text-[9px] text-slate-400 font-bold tracking-wider uppercase block">{t.app.enterprisePortal}</span>
                </div>
              )}
            </div>
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer shrink-0"
              title={sidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          {/* Navigation link elements */}
          <div className="space-y-6">
            <div>
              {!sidebarCollapsed && (
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-3 block mb-2">Workspace</span>
              )}
              <nav className="space-y-1">
                {sidebarNavItems.map(item => {
                  const Icon = item.icon;
                  const isActive = currentRoute === item.id || (item.id === 'registry' && currentRoute === 'wizard');

                  return (
                    <button
                      key={item.id}
                      onClick={() => navigateTo(item.id)}
                      className={`w-full flex items-center rounded-xl text-xs font-medium transition-all cursor-pointer ${
                        sidebarCollapsed ? 'justify-center p-3' : 'gap-3 px-3.5 py-2.5'
                      } ${
                        isActive
                          ? 'bg-emerald-600 text-white shadow-xs font-semibold'
                          : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                      }`}
                      title={sidebarCollapsed ? item.label : undefined}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {!sidebarCollapsed && <span>{item.label}</span>}
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        </div>

        {/* User Details footer */}
        <div className={`border-t border-slate-200/60 bg-slate-50/50 space-y-3 transition-all duration-300 ${sidebarCollapsed ? 'p-2' : 'p-4'}`}>
          <div className={`flex items-center gap-3 ${sidebarCollapsed ? 'justify-center' : 'px-2'}`} title={`${user.full_name || user.username} (@${user.username}) - ${user.role}`}>
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center uppercase text-xs shrink-0">
              {(user.full_name || user.username).slice(0, 2)}
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1 animate-in fade-in duration-200">
                <span className="text-xs font-bold text-slate-950 block truncate leading-tight">{user.full_name || user.username}</span>
                <span className="text-[10px] text-slate-400 font-medium block truncate font-mono">@{user.username}</span>
                <span className="text-[10px] text-blue-600 font-bold uppercase tracking-wide truncate block mt-0.5">{user.role}</span>
              </div>
            )}
          </div>

          {!sidebarCollapsed && (
            <div className="text-[10px] text-slate-500 space-y-1.5 font-medium bg-white border border-slate-200/60 p-3 rounded-xl shadow-xs animate-in fade-in duration-200">
              <div className="flex justify-between items-center">
                <span>{t.form.branch}:</span>
                <span className="text-slate-800 font-bold bg-slate-100 px-1.5 py-0.5 rounded-md text-[9px] uppercase">{user.branch}</span>
              </div>
              <div className="flex justify-between items-center">
                <span>Area:</span>
                <span className="text-slate-800 font-semibold">{user.area}</span>
              </div>
            </div>
          )}

          <button
            onClick={handleLogout}
            className={`w-full py-2 bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 rounded-xl text-[10px] font-semibold transition-all flex items-center justify-center gap-1.5 border border-slate-200/60 cursor-pointer ${
              sidebarCollapsed ? 'p-2' : ''
            }`}
            title={sidebarCollapsed ? t.menus.logout : undefined}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>{t.menus.logout}</span>}
          </button>
        </div>
      </aside>

      {/* MOBILE DRAWER (SLIDE-IN MENU FOR MOBILE <768px) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          {/* Overlay Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Drawer Sidebar */}
          <aside className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col justify-between z-10 animate-in slide-in-from-left duration-300">
            <div className="space-y-6 p-5 overflow-y-auto">
              {/* Header inside mobile drawer */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 px-2 bg-white border border-slate-200/80 rounded-xl flex items-center justify-center shadow-xs shrink-0">
                    <img
                      src={companyLogo}
                      alt="DMS Logo"
                      referrerPolicy="no-referrer"
                      className="h-7 w-auto object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-xs font-black tracking-tight text-slate-900 leading-tight truncate">{t.app.title}</h1>
                    <span className="text-[9px] text-slate-400 font-bold tracking-wider uppercase block">{t.app.enterprisePortal}</span>
                  </div>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                  title="Close Menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Navigation Items */}
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-3 block mb-2">Workspace</span>
                <nav className="space-y-1">
                  {sidebarNavItems.map(item => {
                    const Icon = item.icon;
                    const isActive = currentRoute === item.id || (item.id === 'registry' && currentRoute === 'wizard');

                    return (
                      <button
                        key={item.id}
                        onClick={() => navigateTo(item.id)}
                        className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          isActive
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
            </div>

            {/* Mobile Footer with User & Logout */}
            <div className="border-t border-slate-200/60 bg-slate-50/50 p-4 space-y-3 shrink-0">
              <div className="flex items-center gap-3 px-1" title={`${user.full_name || user.username} (@${user.username})`}>
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center uppercase text-xs shrink-0">
                  {(user.full_name || user.username).slice(0, 2)}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-bold text-slate-950 block truncate leading-tight">{user.full_name || user.username}</span>
                  <span className="text-[10px] text-slate-400 font-medium block truncate font-mono">@{user.username}</span>
                  <span className="text-[10px] text-blue-600 font-bold uppercase tracking-wide truncate block mt-0.5">{user.role}</span>
                </div>
              </div>

              <div className="text-[10px] text-slate-500 space-y-1.5 font-medium bg-white border border-slate-200/60 p-3 rounded-xl shadow-xs">
                <div className="flex justify-between items-center">
                  <span>{t.form.branch}:</span>
                  <span className="text-slate-800 font-bold bg-slate-100 px-1.5 py-0.5 rounded-md text-[9px] uppercase">{user.branch}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span>Area:</span>
                  <span className="text-slate-800 font-semibold">{user.area}</span>
                </div>
              </div>

              <button
                onClick={handleLogout}
                className="w-full py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-2 border border-rose-200/60 cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>{t.menus.logout}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* MAIN SCREEN CANVAS */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar header */}
        <header className="h-16 bg-white border-b border-slate-200/60 px-4 md:px-8 flex items-center justify-between shrink-0 no-print">
          <div className="flex items-center gap-2">
            {/* Mobile Hamburger Toggle Button */}
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer border border-slate-200/80 mr-1"
              title="Open Menu"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <span className="text-xs font-semibold text-slate-400 hidden sm:inline">{t.app.carePortal}</span>
            <span className="text-slate-300 hidden sm:inline">/</span>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-800 uppercase tracking-wider bg-slate-100 px-2 py-0.5 rounded-md">
                {currentRoute === 'dashboard' ? t.menus.dashboard : sidebarNavItems.find(item => item.id === currentRoute)?.label || currentRoute.toUpperCase()}
              </span>
              {currentRoute === 'registry' && (
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-mono font-medium border border-slate-200/80 hidden sm:inline-flex items-center">
                  {tickets.length} Tiket
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Web Push Notification Toggle Button */}
            {typeof window !== 'undefined' && 'Notification' in window && (
              <div className="flex items-center">
                {notifPermission === 'granted' ? (
                  <button
                    onClick={handleRequestNotificationPermission}
                    className="px-2.5 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/80 border border-emerald-200/80 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                    title="Notifikasi Browser Aktif (Klik untuk tes)"
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    <Bell className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="hidden sm:inline">Notifikasi Aktif</span>
                  </button>
                ) : notifPermission === 'denied' ? (
                  <button
                    onClick={() => showToast('Izin notifikasi diblokir di browser. Silakan izinkan di icon gembok (Padlock) di URL bar Chrome.', 'error')}
                    className="px-2.5 py-1.5 bg-rose-50 text-rose-700 hover:bg-rose-100/80 border border-rose-200/80 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                    title="Notifikasi diblokir di browser"
                  >
                    <BellOff className="w-3.5 h-3.5 text-rose-600" />
                    <span className="hidden sm:inline">Notifikasi Diblokir</span>
                  </button>
                ) : (
                  <button
                    onClick={handleRequestNotificationPermission}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                    title="Klik untuk mengaktifkan Push Notification Desktop Chrome"
                  >
                    <BellRing className="w-3.5 h-3.5 animate-bounce" />
                    <span>Aktifkan Notifikasi</span>
                  </button>
                )}
              </div>
            )}

            {/* Notification Center Dropdown Widget */}
            <NotificationCenter
              currentUser={user}
              onShowToast={showToast}
              onNavigateToTicket={(route, id) => navigateTo('detail', id)}
            />

            <div className="h-4 w-[1px] bg-slate-200 hidden md:block"></div>

            <span className="px-2.5 py-1 bg-slate-50 text-slate-500 rounded-lg border border-slate-200/60 text-[10px] font-mono select-none hidden md:inline-block">
              🕒 WIB (UTC+7): {formatDateTimeWIB(currentTime).split(' ')[1] || ''}
            </span>
            <div className="h-4 w-[1px] bg-slate-200 hidden md:block"></div>
            <span className="text-xs font-medium text-slate-500">
              <span className="hidden sm:inline">Department: </span><span className="font-bold text-slate-800">{user.department || 'Customer Care'}</span>
            </span>
          </div>
        </header>

        {/* Content canvas viewport */}
        <main className="flex-1 p-3.5 sm:p-5 lg:p-6 overflow-y-auto">
          <div className="w-full max-w-[1600px] mx-auto space-y-3.5">
            {/* Unified Global Filters (Only show on core operational screens) */}
            {['dashboard', 'sla-dashboard', 'reports'].includes(currentRoute) && (
              <div className="no-print">
                <GlobalFilterBar
                  filters={globalFilters}
                  setFilters={setGlobalFilters}
                  search={globalSearch}
                  setSearch={setGlobalSearch}
                  tickets={tickets}
                />
              </div>
            )}


            {currentRoute === 'no_access' && (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center space-y-4 max-w-md mx-auto my-12 shadow-xs">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100">
                  <AlertOctagon className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-bold text-slate-900 text-base">Akses Terbatas</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Anda belum memiliki akses ke halaman manapun, hubungi Administrator.
                  </p>
                </div>
              </div>
            )}

            {currentRoute === 'dashboard' && (
              <Dashboard
                tickets={tickets}
                filteredTickets={filteredTickets}
                filters={globalFilters}
                setFilters={setGlobalFilters}
                onNavigate={navigateTo}
                onShowToast={showToast}
                loading={ticketsLoading}
                onRefresh={fetchTickets}
              />
            )}
            {currentRoute === 'sla-dashboard' && <SlaDashboard user={user} onShowToast={showToast} onNavigate={navigateTo} />}
            {currentRoute === 'registry' && (
              <VOCRegistry
                user={user}
                tickets={tickets}
                loading={ticketsLoading}
                fetchTickets={fetchTickets}
                filteredTickets={filteredTickets}
                onShowToast={showToast}
                onNavigate={navigateTo}
                onUpdateTicket={handleUpdateTicket}
                onDeleteTicket={handleDeleteTicket}
                globalFilters={globalFilters}
                setGlobalFilters={setGlobalFilters}
                globalSearch={globalSearch}
                setGlobalSearch={setGlobalSearch}
              />
            )}
            {currentRoute === 'reports' && (
              <Reporting
                tickets={tickets}
                filteredTickets={filteredTickets}
                hasActiveFilters={hasActiveFilters}
                onNavigate={navigateTo}
                onShowToast={showToast}
              />
            )}
            {currentRoute === 'detail' && editingTicketNumber && (
              <VOCDetailView
                ticket={tickets.find(t => t.voc_number === editingTicketNumber)}
                onNavigate={navigateTo}
                onShowToast={showToast}
                user={user}
                onUpdateTicket={handleUpdateTicket}
              />
            )}
            {currentRoute === 'wizard' && (
              <VOCWizard
                user={user}
                onShowToast={showToast}
                onNavigate={navigateTo}
                editingTicketNumber={editingTicketNumber}
                tickets={tickets}
                onUpdateTicket={handleUpdateTicket}
              />
            )}
            {currentRoute === 'admin' && <AdminPanel user={user} onShowToast={showToast} />}
            {currentRoute === 'db-management' && <DatabaseManagement user={user} onShowToast={showToast} />}
            {currentRoute === 'master-data' && <MasterDataCenter user={user} onShowToast={showToast} />}
          </div>
        </main>
      </div>
    </div>
  );
}
