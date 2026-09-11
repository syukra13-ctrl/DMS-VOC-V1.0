import React, { useState, useEffect } from 'react';
import { 
  Clock, ShieldAlert, CheckCircle2, AlertTriangle, Play, RefreshCw, 
  Settings, Users, TrendingUp, BarChart2, Calendar, Search, 
  MapPin, Shield, Check, UserCheck, Flame, Layers, Award
} from 'lucide-react';
import { 
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, 
  BarChart, Bar, PieChart, Pie, Cell, Legend, CartesianGrid, LineChart, Line
} from 'recharts';

interface SlaConfig {
  priority: string;
  response_hours: number;
  resolution_hours: number;
  reminder_triggers: string;
  escalation_hours: number;
  escalation_role: string;
}

interface SlaDashboardProps {
  user: { username: string; role: string; permissions: string[] };
  onShowToast: (msg: string, type: 'success' | 'error') => void;
  onNavigate: (route: string, ticketNum?: string | null) => void;
}

export default function SlaDashboard({ user, onShowToast, onNavigate }: SlaDashboardProps) {
  const [activeTab, setActiveTab] = useState<'my-tasks' | 'executive' | 'heatmap' | 'config'>('my-tasks');
  const [loading, setLoading] = useState(false);
  const [tickets, setTickets] = useState<any[]>([]);
  const [slas, setSlas] = useState<SlaConfig[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchVal, setSearchVal] = useState('');
  
  // Debounce search input (TASK 7)
  useEffect(() => {
    const handler = setTimeout(() => {
      setSearchTerm(searchVal);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchVal]);
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [now, setNow] = useState(Date.now());

  // Edit SLA form state
  const [editingSla, setEditingSla] = useState<SlaConfig | null>(null);
  const [formResponseHours, setFormResponseHours] = useState(0);
  const [formResolutionHours, setFormResolutionHours] = useState(0);
  const [formReminderTriggers, setFormReminderTriggers] = useState('');
  const [formEscalationHours, setFormEscalationHours] = useState(0);
  const [formEscalationRole, setFormEscalationRole] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const ticketsRes = await fetch('/api/voc?limit=1000');
      const slasRes = await fetch('/api/admin/sla');
      if (ticketsRes.ok && slasRes.ok) {
        const ticketsJson = await ticketsRes.json();
        const slasJson = await slasRes.json();
        setTickets(ticketsJson.success ? ticketsJson.data : ticketsJson);
        setSlas(slasJson.success ? slasJson.data : slasJson);

        // Data integrity safeguard when database records exceed single batch fetch limit
        if (ticketsJson.pagination && ticketsJson.pagination.totalRecords > ticketsJson.pagination.limit) {
          console.warn(
            '[DATA INTEGRITY] Total VOC records exceed fetch limit — dashboard/notif data may be incomplete. Consider raising limit or implementing true pagination for this consumer.'
          );
        }
      }
    } catch (err) {
      onShowToast('Error refreshing SLA intelligence data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Live real-time clock synchronization for countdown timers
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Filter My Tasks based on role
  // - Koordinator Area sees: Open, UNDER INVESTIGATION, ACTION IN PROGRESS
  // - Function Head sees: Pending Review, RETURNED
  // - Operation Lead & Admin sees: ALL
  const myTasks = tickets.filter(t => {
    const term = (searchTerm || '').toLowerCase();
    const matchSearch = (t.voc_number || '').toLowerCase().includes(term) || 
                        (t.driver_name || '').toLowerCase().includes(term) ||
                        (t.customer || '').toLowerCase().includes(term);
    const matchPriority = priorityFilter === 'All' || t.priority === priorityFilter;
    const matchStatus = statusFilter === 'All' || t.status === statusFilter;

    if (!matchSearch || !matchPriority || !matchStatus) return false;

    if (user.role === 'Koordinator Area' || user.role === 'Driver Coordinator') {
      const normS = (t.status || '').toUpperCase();
      const isAllowed = ['OPEN', 'NEW', 'ON PROGRESS', 'ON_PROGRESS', 'UNDER INVESTIGATION', 'ACTION IN PROGRESS'].includes(normS) ||
        (user.permissions && user.permissions.includes('Approve VOC') && ['REVIEW', 'NEED REVIEW', 'NEED_REVIEW', 'PENDING REVIEW', 'PENDING_REVIEW', 'WAITING APPROVAL', 'WAITING_APPROVAL'].includes(normS));
      return isAllowed;
    }
    const reviewerRoles = [
      'Function Head', 'Section Head', 'Operation Support',
      'Head Of Business Operation', 'System Support', 'Driver Section Head'
    ];
    if (reviewerRoles.includes(user.role)) {
      const normS = (t.status || '').toUpperCase();
      return ['REVIEW', 'NEED REVIEW', 'NEED_REVIEW', 'PENDING REVIEW', 'PENDING_REVIEW', 'WAITING APPROVAL', 'WAITING_APPROVAL', 'RETURNED'].includes(normS);
    }
    // Administrator & Op Lead see everything
    return true;
  });

  // Countdown timer calculator helper
  const calculateCountdown = (dueIso: string, completedIso?: string) => {
    if (completedIso) {
      return { text: 'SLA Completed', color: 'text-emerald-600 bg-emerald-50 border-emerald-150', isOver: false };
    }
    const dueTime = new Date(dueIso).getTime();
    const diffMs = dueTime - now;

    if (diffMs <= 0) {
      const absDiff = Math.abs(diffMs);
      const hours = Math.floor(absDiff / 3600000);
      const mins = Math.floor((absDiff % 3600000) / 60000);
      const secs = Math.floor((absDiff % 60000) / 1000);
      return { 
        text: `OVER SLA (${hours}h ${mins}m ${secs}s)`, 
        color: 'text-rose-600 bg-rose-50 border-rose-150 font-black animate-pulse', 
        isOver: true 
      };
    } else {
      const hours = Math.floor(diffMs / 3600000);
      const mins = Math.floor((diffMs % 3600000) / 60000);
      const secs = Math.floor((diffMs % 60000) / 1000);
      
      let badgeColor = 'text-blue-600 bg-blue-50 border-blue-150';
      if (hours < 4) {
        badgeColor = 'text-red-600 bg-red-50 border-red-150 font-bold';
      } else if (hours < 12) {
        badgeColor = 'text-amber-600 bg-amber-50 border-amber-150 font-semibold';
      }

      return { 
        text: `${hours}h ${mins}m ${secs}s left`, 
        color: badgeColor, 
        isOver: false 
      };
    }
  };

  // -----------------------------------------------------------------
  // EXECUTIVE ANALYTICS CALCULATIONS
  // -----------------------------------------------------------------
  const getExecutiveStats = () => {
    // 1. SLA Status Breakdown
    const statusCounts: Record<string, number> = {
      'On Track': 0,
      'Warning': 0,
      'Critical': 0,
      'Over SLA': 0,
      'Completed': 0
    };
    tickets.forEach(t => {
      if (t.slaStatus === 'Non-SLA' || t.slaStatus === 'N/A') return;
      if (statusCounts[t.slaStatus] !== undefined) {
        statusCounts[t.slaStatus]++;
      } else {
        statusCounts['On Track']++;
      }
    });
    const pieData = Object.entries(statusCounts).map(([name, value]) => ({ name, value }));

    // 2. Average Times by Branch
    const branchStats: Record<string, { respSum: number; respCount: number; resSum: number; resCount: number }> = {};
    tickets.forEach(t => {
      if (!t.branch) return;
      if (!branchStats[t.branch]) {
        branchStats[t.branch] = { respSum: 0, respCount: 0, resSum: 0, resCount: 0 };
      }

      const received = new Date(t.received_date).getTime();
      if (t.response_date) {
        const resp = new Date(t.response_date).getTime();
        branchStats[t.branch].respSum += (resp - received);
        branchStats[t.branch].respCount++;
      }
      if (t.completion_date) {
        const comp = new Date(t.completion_date).getTime();
        branchStats[t.branch].resSum += (comp - received);
        branchStats[t.branch].resCount++;
      }
    });

    const branchChartData = Object.entries(branchStats).map(([branch, item]) => ({
      branch,
      'Avg Response (hrs)': item.respCount > 0 ? Math.round((item.respSum / (3600000 * item.respCount)) * 10) / 10 : 0,
      'Avg Resolution (hrs)': item.resCount > 0 ? Math.round((item.resSum / (3600000 * item.resCount)) * 10) / 10 : 0,
    }));

    // 3. SLA Breaches Daily Trend
    const dailyBreaches: Record<string, number> = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      dailyBreaches[d.toISOString().slice(0, 10)] = 0;
    }

    tickets.forEach(t => {
      if (t.slaStatus === 'Over SLA' && t.created_at) {
        const dateKey = t.created_at.slice(0, 10);
        if (dailyBreaches[dateKey] !== undefined) {
          dailyBreaches[dateKey]++;
        }
      }
    });

    const trendChartData = Object.entries(dailyBreaches).map(([date, count]) => ({ date, Breaches: count }));

    return { pieData, branchChartData, trendChartData };
  };

  const { pieData, branchChartData, trendChartData } = getExecutiveStats();

  // Color Mapping for Pie Chart
  const STATUS_COLORS: Record<string, string> = {
    'Completed': '#10b981',
    'On Track': '#3b82f6',
    'Warning': '#f59e0b',
    'Critical': '#ec4899',
    'Over SLA': '#ef4444'
  };

  // -----------------------------------------------------------------
  // HEATMAP COMPLIANCE ENGINE
  // -----------------------------------------------------------------
  // Compliance Rate % = (MET / TOTAL) * 100
  const getHeatmapData = () => {
    // 1. Branch vs. Priority Matrix
    // Columns: Branch, Rows: Priority
    const branches = Array.from(new Set(tickets.map(t => t.branch).filter(Boolean))) as string[];
    const priorities = ['HIGH', 'LOW'];

    const matrix: any[] = [];
    priorities.forEach(p => {
      const row: any = { priority: p };
      branches.forEach(b => {
        const related = tickets.filter(t => t.branch === b && t.priority === p);
        if (related.length === 0) {
          row[b] = { rate: null, count: 0 };
        } else {
          const met = related.filter(t => t.responseSLAStatus === 'MET' && t.resolutionSLAStatus === 'MET').length;
          const rate = Math.round((met / related.length) * 100);
          row[b] = { rate, count: related.length };
        }
      });
      matrix.push(row);
    });

    // 2. SMART Value vs. Status Matrix
    const smartValues = ['Sehat', 'Melayani', 'Ahli', 'Rapi', 'Terpercaya'];
    const statuses = ['OPEN', 'ON PROGRESS', 'COMPLETE', 'REVIEW', 'DONE'];
    const smartMatrix: any[] = [];

    const isStatusMatching = (ticketStatus: string, matrixStatus: string) => {
      const ts = (ticketStatus || '').toUpperCase();
      const ms = matrixStatus.toUpperCase();
      if (ms === 'OPEN') return ts === 'OPEN' || ts === 'NEW';
      if (ms === 'ON PROGRESS') return ['ON PROGRESS', 'ON_PROGRESS', 'UNDER INVESTIGATION', 'ACTION IN PROGRESS'].includes(ts);
      if (ms === 'COMPLETE') return ts === 'COMPLETE';
      if (ms === 'REVIEW') return ['REVIEW', 'NEED REVIEW', 'NEED_REVIEW', 'PENDING REVIEW', 'PENDING_REVIEW'].includes(ts);
      if (ms === 'DONE') return ['DONE', 'CLOSED', 'APPROVED'].includes(ts);
      return ts === ms;
    };

    smartValues.forEach(sv => {
      const row: any = { smart_value: sv };
      statuses.forEach(st => {
        const related = tickets.filter(t => t.smart_value === sv && isStatusMatching(t.status, st));
        if (related.length === 0) {
          row[st] = { score: null, count: 0 };
        } else {
          // Average health score of this category
          const sum = related.reduce((acc, t) => acc + (t.healthScore || 100), 0);
          const score = Math.round(sum / related.length);
          row[st] = { score, count: related.length };
        }
      });
      smartMatrix.push(row);
    });

    return { branches, matrix, smartValues, statuses, smartMatrix };
  };

  const heatmap = getHeatmapData();

  // Heatmap Color Gradients
  const getComplianceColor = (rate: number | null) => {
    if (rate === null) return 'bg-slate-50 text-slate-300';
    if (rate >= 90) return 'bg-emerald-500 text-white font-black';
    if (rate >= 75) return 'bg-emerald-400 text-white font-bold';
    if (rate >= 60) return 'bg-amber-400 text-slate-800 font-bold';
    if (rate >= 40) return 'bg-orange-400 text-white font-bold';
    return 'bg-red-500 text-white font-black animate-pulse';
  };

  const getHealthScoreColor = (score: number | null) => {
    if (score === null) return 'bg-slate-50 text-slate-300';
    if (score >= 90) return 'bg-indigo-600 text-white';
    if (score >= 75) return 'bg-indigo-400 text-white';
    if (score >= 60) return 'bg-blue-400 text-slate-800';
    if (score >= 40) return 'bg-amber-400 text-slate-800';
    return 'bg-rose-500 text-white font-bold';
  };

  // -----------------------------------------------------------------
  // SLA CONFIG EDITOR HANDLER
  // -----------------------------------------------------------------
  const handleEditSlaClick = (sla: SlaConfig) => {
    setEditingSla(sla);
    setFormResponseHours(sla.response_hours);
    setFormResolutionHours(sla.resolution_hours);
    setFormReminderTriggers(sla.reminder_triggers || "24,12,4,1");
    setFormEscalationHours(sla.escalation_hours || 24);
    setFormEscalationRole(sla.escalation_role || "Administrator");
  };

  const handleUpdateSlaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSla) return;

    try {
      const res = await fetch(`/api/admin/sla/${editingSla.priority}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          response_hours: formResponseHours,
          resolution_hours: formResolutionHours,
          reminder_triggers: formReminderTriggers,
          escalation_hours: formEscalationHours,
          escalation_role: formEscalationRole
        })
      });

      if (res.ok) {
        onShowToast(`SLA Priority ${editingSla.priority} updated successfully!`, 'success');
        setEditingSla(null);
        loadData();
      } else {
        onShowToast('Failed to update SLA configuration.', 'error');
      }
    } catch (err) {
      onShowToast('Network error updating SLA priority.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Upper header action area */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-2xl border border-slate-100 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-800">SLA Intelligence & Operational Automation Engine</h2>
            <span className="px-2 py-0.5 bg-blue-50 text-blue-600 rounded text-[10px] font-black tracking-widest uppercase">
              V4 Engine Active
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Monitoring kepatuhan Service Level Agreement (SLA), pelacakan waktu respon dan penyelesaian, serta evaluasi performa operasional.
          </p>
        </div>
        <button
          onClick={loadData}
          className="p-2 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-xl border border-slate-200 transition-colors flex items-center gap-2 text-xs font-semibold shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Engine State
        </button>
      </div>

      {/* SLA Tab Controls */}
      <div className="flex border-b border-slate-200 gap-1 text-xs font-bold uppercase tracking-wider select-none bg-white p-1 rounded-xl shadow-3xs">
        <button
          onClick={() => setActiveTab('my-tasks')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg transition-all ${activeTab === 'my-tasks' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'}`}
        >
          <UserCheck className="w-4 h-4" />
          <span>My Tasks ({myTasks.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('executive')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg transition-all ${activeTab === 'executive' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'}`}
        >
          <BarChart2 className="w-4 h-4" />
          <span>Executive SLA Dashboard</span>
        </button>
        <button
          onClick={() => setActiveTab('heatmap')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg transition-all ${activeTab === 'heatmap' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'}`}
        >
          <Flame className="w-4 h-4" />
          <span>Operational Heatmaps</span>
        </button>
        <button
          onClick={() => setActiveTab('config')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg transition-all ${activeTab === 'config' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'}`}
        >
          <Settings className="w-4 h-4" />
          <span>SLA Configuration</span>
        </button>
      </div>

      {/* TAB CONTENTS VIEWPORTS */}
      {activeTab === 'my-tasks' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row gap-3 justify-between items-center pb-2">
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchVal}
                onChange={e => setSearchVal(e.target.value)}
                placeholder="Search by VOC #, Driver, or Client..."
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500"
              />
            </div>

            <div className="flex gap-2 w-full md:w-auto">
              <select
                value={priorityFilter}
                onChange={e => setPriorityFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600"
              >
                <option value="All">All Priorities</option>
                <option value="HIGH">High (SLA 24h/48h)</option>
                <option value="LOW">Low (SLA 24h/24h)</option>
              </select>

              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600"
              >
                <option value="All">All Statuses</option>
                <option value="Open">New / Open</option>
                <option value="UNDER INVESTIGATION">Investigation</option>
                <option value="ACTION IN PROGRESS">Action</option>
                <option value="Pending Review">Pending Review</option>
                <option value="RETURNED">Returned</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-100">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-400 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-100">
                  <th className="p-3.5 pl-5">VOC Ticket</th>
                  <th className="p-3.5">Priority / SMART</th>
                  <th className="p-3.5">Customer PIC / Driver</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-center">Response Countdown</th>
                  <th className="p-3.5 text-center">Resolution Countdown</th>
                  <th className="p-3.5 text-center">Health Score</th>
                  <th className="p-3.5 text-right pr-5">Operation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-semibold text-slate-600">
                {myTasks.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-12 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <CheckCircle2 className="w-8 h-8 text-slate-200" />
                        <div>
                          <p className="font-bold text-slate-600">No Active Tasks Assigned</p>
                          <p className="text-[10px] text-slate-400">All cases matching your role qualifications are resolved.</p>
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  myTasks.map(t => {
                    const respCountdown = calculateCountdown(t.responseDueDate, t.response_date);
                    const resCountdown = calculateCountdown(t.resolutionDueDate, t.completion_date);

                    return (
                      <tr key={t.voc_number} className="hover:bg-slate-50/50 transition-colors">
                        <td className="p-3.5 pl-5 font-bold">
                          <span 
                            onClick={() => onNavigate('detail', t.voc_number)}
                            title="Klik untuk melihat detail VOC"
                            className="text-slate-800 hover:text-emerald-600 hover:underline cursor-pointer font-mono block"
                          >
                            {t.voc_number}
                          </span>
                          <span className="text-[9px] text-slate-400 font-normal block mt-0.5 flex items-center gap-1">
                            <MapPin className="w-2.5 h-2.5" />
                            {t.branch} Branch
                          </span>
                        </td>
                        <td className="p-3.5">
                          <div className="flex flex-col gap-1">
                            <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase inline-block w-max ${
                              t.priority === 'HIGH' ? 'bg-red-50 text-red-600 border border-red-100' :
                              'bg-blue-50 text-blue-600 border border-blue-100'
                            }`}>
                              {t.priority}
                            </span>
                            {t.smart_value && (
                              <span className="text-[10px] font-bold text-slate-500">
                                🌟 SMART: <span className="text-slate-800 font-black">{t.smart_value}</span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3.5">
                          <div>
                            <span className="text-slate-800 font-bold block">{t.customer}</span>
                            <span className="text-[10px] text-slate-400 block mt-0.5">👤 Driver: {t.driver_name || 'N/A'}</span>
                          </div>
                        </td>
                        <td className="p-3.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                            (t.status === 'Open' || t.status === 'NEW') ? 'bg-blue-50 text-blue-600 border border-blue-100' :
                            t.status === 'UNDER INVESTIGATION' ? 'bg-amber-50 text-amber-600 border border-amber-100' :
                            t.status === 'ACTION IN PROGRESS' ? 'bg-indigo-50 text-indigo-600 border border-indigo-100' :
                            (t.status === 'Pending Review' || t.status === 'WAITING APPROVAL') ? 'bg-purple-50 text-purple-600 border border-purple-100 animate-pulse' :
                            t.status === 'RETURNED' ? 'bg-rose-50 text-rose-600 border border-rose-100' :
                            'bg-emerald-50 text-emerald-600 border border-emerald-100'
                          }`}>
                            {t.status}
                          </span>
                        </td>
                        <td className="p-3.5 text-center">
                          <span className={`px-2.5 py-1 rounded-lg text-[10px] font-mono border ${respCountdown.color}`}>
                            {respCountdown.text}
                          </span>
                        </td>
                        <td className="p-3.5 text-center">
                          <span className={`px-2.5 py-1 rounded-lg text-[10px] font-mono border ${resCountdown.color}`}>
                            {resCountdown.text}
                          </span>
                        </td>
                        <td className="p-3.5 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <span className="text-sm font-black text-slate-800">{t.healthScore}</span>
                            <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase text-white bg-${t.healthColor}-500`}>
                              {t.healthLevel}
                            </span>
                          </div>
                        </td>
                        <td className="p-3.5 text-right pr-5">
                          <button
                            onClick={() => onNavigate('wizard', t.voc_number)}
                            className="p-1.5 bg-slate-50 hover:bg-blue-50 text-slate-500 hover:text-blue-600 rounded-lg border border-slate-200 hover:border-blue-200 transition-colors flex items-center gap-1 text-[10px] font-bold"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Run Action</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'executive' && (
        <div className="space-y-6">
          {/* Executive Analytics Metrics row */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Completed Inside SLA</span>
              <span className="text-2xl font-black text-slate-800 block">
                {tickets.filter(t => t.slaStatus === 'Completed' && t.responseSLAStatus === 'MET' && t.resolutionSLAStatus === 'MET').length} Cases
              </span>
              <span className="text-[10px] text-emerald-500 font-bold uppercase">100% SLA Compliant</span>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Average SLA Response Time</span>
              <span className="text-2xl font-black text-slate-800 block">
                {Math.round((tickets.reduce((sum, t) => sum + (t.responseSLARemainingHrs ? (t.responseSLALimitHours - t.responseSLARemainingHrs) : t.responseSLALimitHours), 0) / (tickets.length || 1)) * 10) / 10} hours
              </span>
              <span className="text-[10px] text-blue-500 font-bold uppercase">Enterprise Mean Time</span>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Active Escalated Cases</span>
              <span className="text-2xl font-black text-slate-800 block">
                {tickets.filter(t => t.escalated && (t.status || '').toUpperCase() !== 'DONE' && (t.status || '').toUpperCase() !== 'CLOSED').length} Cases
              </span>
              <span className="text-[10px] text-rose-500 font-bold uppercase tracking-wider animate-pulse">Needs Function Head Actions</span>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Mean Health Index</span>
              <span className="text-2xl font-black text-slate-800 block">
                {Math.round(tickets.reduce((sum, t) => sum + (t.healthScore || 100), 0) / (tickets.length || 1))}/100
              </span>
              <span className="text-[10px] text-indigo-500 font-bold uppercase">Excellent Standing</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* SLA Status Distribution Pie Chart (4 cols) */}
            <div className="lg:col-span-4 bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3 flex justify-between items-center">
                <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">SLA Status Distribution</h3>
                <span className="px-2 py-0.5 bg-blue-50 text-blue-600 rounded text-[9px] font-bold uppercase">Pie Chart</span>
              </div>
              <div className="h-64 flex items-center justify-center relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.name] || '#cbd5e1'} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ fontSize: '11px', borderRadius: '12px' }} />
                    <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: '10px', fontWeight: 'bold' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* SLA Mean Resolution Times by Branch Bar Chart (8 cols) */}
            <div className="lg:col-span-8 bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3 flex justify-between items-center">
                <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">Average Response & Resolution Times by Branch</h3>
                <span className="px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded text-[9px] font-bold uppercase">SLA Hour limits</span>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={branchChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="branch" stroke="#94a3b8" fontSize={10} tickLine={false} />
                    <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} label={{ value: 'Hours', angle: -90, position: 'insideLeft', style: { fontSize: 10, fill: '#94a3b8' } }} />
                    <Tooltip contentStyle={{ fontSize: '11px', borderRadius: '12px' }} />
                    <Legend iconType="square" wrapperStyle={{ fontSize: '10px', fontWeight: 'bold' }} />
                    <Bar dataKey="Avg Response (hrs)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Avg Resolution (hrs)" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Daily SLA Breach line trend */}
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">SLA Breach Overdue Volume Trend (Last 7 Days)</h3>
            </div>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendChartData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                  <CartesianGrid stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <Tooltip contentStyle={{ fontSize: '11px', borderRadius: '12px' }} />
                  <Line type="monotone" dataKey="Breaches" stroke="#ef4444" strokeWidth={3} activeDot={{ r: 6 }} name="Breached Cases" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'heatmap' && (
        <div className="space-y-6">
          {/* Heatmap 1: Branch vs SLA Priority Compliance */}
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3 flex justify-between items-center">
              <div>
                <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">SLA Compliance Heatmap: Branch vs. Priority</h3>
                <p className="text-[11px] text-slate-400 font-semibold mt-0.5">Value represents % of tickets fully resolving SLA deadlines</p>
              </div>
              <div className="flex gap-1 text-[9px] font-extrabold uppercase">
                <span className="px-2 py-1 rounded bg-emerald-500 text-white">&gt;90% Great</span>
                <span className="px-2 py-1 rounded bg-amber-400 text-slate-800">60-89% Warn</span>
                <span className="px-2 py-1 rounded bg-red-500 text-white">&lt;60% Danger</span>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-150">
              <table className="w-full text-center border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-extrabold text-[10px] tracking-wider border-b border-slate-150">
                    <th className="p-4 border-r border-slate-150 text-left bg-slate-50">SLA PRIORITY</th>
                    {heatmap.branches.map(b => (
                      <th key={b} className="p-4 border-r border-slate-150 uppercase">{b}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="text-xs font-bold text-slate-700 divide-y divide-slate-150">
                  {heatmap.matrix.map((row, idx) => (
                    <tr key={idx} className="border-b border-slate-150">
                      <td className="p-4 border-r border-slate-150 text-left font-extrabold bg-slate-50 uppercase tracking-wider">{row.priority}</td>
                      {heatmap.branches.map(b => {
                        const cell = row[b];
                        return (
                          <td key={b} className={`p-6 border-r border-slate-150 transition-colors ${getComplianceColor(cell.rate)}`}>
                            <div className="space-y-0.5">
                              <span className="text-sm block">{cell.rate !== null ? `${cell.rate}%` : 'N/A'}</span>
                              <span className="text-[8px] font-semibold uppercase tracking-wider block opacity-75">{cell.count} cases</span>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Heatmap 2: SMART Value vs Wizard Step status */}
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3 flex justify-between items-center">
              <div>
                <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">Operational Health Index Matrix: SMART vs. Status</h3>
                <p className="text-[11px] text-slate-400 font-semibold mt-0.5">Average Customer/SLA Health Score per intersection</p>
              </div>
              <div className="flex gap-1 text-[9px] font-extrabold uppercase">
                <span className="px-2 py-1 rounded bg-indigo-600 text-white">&gt;90 Excellent</span>
                <span className="px-2 py-1 rounded bg-blue-400 text-slate-800">75-89 Good</span>
                <span className="px-2 py-1 rounded bg-rose-500 text-white">&lt;40 Fail</span>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-150">
              <table className="w-full text-center border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-extrabold text-[10px] tracking-wider border-b border-slate-150">
                    <th className="p-4 border-r border-slate-150 text-left bg-slate-50">SMART VALUE</th>
                    {heatmap.statuses.map(st => (
                      <th key={st} className="p-4 border-r border-slate-150 uppercase">{st}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="text-xs font-bold text-slate-700 divide-y divide-slate-150">
                  {heatmap.smartMatrix.map((row, idx) => (
                    <tr key={idx} className="border-b border-slate-150">
                      <td className="p-4 border-r border-slate-150 text-left font-extrabold bg-slate-50 uppercase tracking-wider">{row.smart_value}</td>
                      {heatmap.statuses.map(st => {
                        const cell = row[st];
                        return (
                          <td key={st} className={`p-6 border-r border-slate-150 transition-colors ${getHealthScoreColor(cell.score)}`}>
                            <div className="space-y-0.5">
                              <span className="text-sm block">{cell.score !== null ? `${cell.score}/100` : 'N/A'}</span>
                              <span className="text-[8px] font-semibold uppercase tracking-wider block opacity-75">{cell.count} cases</span>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'config' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-6">
          <div className="border-b border-slate-100 pb-3 flex justify-between items-center">
            <div>
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">SLA Master Parameter Configurations</h3>
              <p className="text-[11px] text-slate-400 font-semibold mt-0.5">Configured thresholds directly control live calculation countdowns and automated escalations</p>
            </div>
            <span className="px-2 py-1 bg-amber-50 text-amber-700 border border-amber-100 rounded text-[9px] font-bold uppercase">
              No Hardcoded Limits
            </span>
          </div>

          {editingSla && (
            <form onSubmit={handleUpdateSlaSubmit} className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-4 animate-in fade-in duration-200">
              <div className="flex justify-between items-center border-b border-slate-200 pb-2">
                <span className="text-xs font-black text-slate-700 uppercase">Edit SLA Priority: {editingSla.priority}</span>
                <button type="button" onClick={() => setEditingSla(null)} className="text-slate-400 hover:text-slate-600 font-bold text-xs uppercase">Cancel</button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">Response SLA Limit (Hours)</label>
                  <input
                    type="number"
                    value={formResponseHours}
                    onChange={e => setFormResponseHours(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-hidden focus:border-blue-500"
                    min={1}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">Resolution SLA Limit (Hours)</label>
                  <input
                    type="number"
                    value={formResolutionHours}
                    onChange={e => setFormResolutionHours(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-hidden focus:border-blue-500"
                    min={1}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">Reminder Alarm Triggers (Hours comma-separated)</label>
                  <input
                    type="text"
                    value={formReminderTriggers}
                    onChange={e => setFormReminderTriggers(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-hidden focus:border-blue-500"
                    placeholder="e.g. 24,12,4,1"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">Escalation Threshold (Hours)</label>
                  <input
                    type="number"
                    value={formEscalationHours}
                    onChange={e => setFormEscalationHours(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-hidden focus:border-blue-500"
                    min={1}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">Escalation Role Target Receiver</label>
                  <select
                    value={formEscalationRole}
                    onChange={e => setFormEscalationRole(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-hidden focus:border-blue-500"
                  >
                    <option value="Administrator">Administrator</option>
                    <option value="Function Head">Function Head</option>
                    <option value="Head Of Business Operation">Head Of Business Operation</option>
                    <option value="Operation Support">Operation Support</option>
                    <option value="System Support">System Support</option>
                    <option value="Driver Section Head">Driver Section Head</option>
                    <option value="Operation Lead">Operation Lead</option>
                    <option value="Koordinator Area">Koordinator Area</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-100 flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" /> Save SLA Parameters
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-100">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-400 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-100">
                  <th className="p-4 pl-5">Priority Level</th>
                  <th className="p-4 text-center">Response Limit</th>
                  <th className="p-4 text-center">Resolution Limit</th>
                  <th className="p-4 text-center">Reminders (Hours before limit)</th>
                  <th className="p-4 text-center">Escalation Threshold</th>
                  <th className="p-4">Target Escalated Role</th>
                  {user.role === 'Administrator' && <th className="p-4 text-right pr-5">Control</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-semibold text-slate-600">
                {slas.map(s => (
                  <tr key={s.priority} className="hover:bg-slate-50/50 transition-colors">
                    <td className="p-4 pl-5 font-bold uppercase text-slate-800">{s.priority}</td>
                    <td className="p-4 text-center font-mono text-blue-600 font-bold">{s.response_hours} hours</td>
                    <td className="p-4 text-center font-mono text-purple-600 font-bold">{s.resolution_hours} hours</td>
                    <td className="p-4 text-center font-mono text-amber-600">{s.reminder_triggers || '24,12,4,1'} hours</td>
                    <td className="p-4 text-center font-mono text-rose-500 font-bold">{s.escalation_hours || 24} hours</td>
                    <td className="p-4 font-bold text-slate-700">{s.escalation_role || 'Administrator'}</td>
                    {user.role === 'Administrator' && (
                      <td className="p-4 text-right pr-5">
                        <button
                          onClick={() => handleEditSlaClick(s)}
                          className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-lg border border-slate-200 text-[10px] font-bold"
                        >
                          Modify Parameters
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
