import React, { useMemo, useState } from 'react';
import {
  LayoutGrid, AlertCircle, CheckCircle2, Clock, TrendingUp, HelpCircle,
  Truck, User, Activity, MapPin, Circle, Loader2, BadgeCheck, Star, X, Info, UserCheck
} from 'lucide-react';
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip as ReChartsTooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, LineChart, Line, LabelList
} from 'recharts';
import { VOCTicket } from '../types.js';
import { GlobalFilterState } from './GlobalFilterBar.js';
import { t, translateStatus, translatePriority, formatDate } from '../locales/id.js';
import { SkeletonLoader } from './SkeletonLoader.js';

interface DashboardProps {
  tickets: VOCTicket[];
  filteredTickets: VOCTicket[];
  filters: GlobalFilterState;
  setFilters: React.Dispatch<React.SetStateAction<GlobalFilterState>>;
  onNavigate: (route: string, ticketNum?: string | null) => void;
  onShowToast: (msg: string, type: 'success' | 'error') => void;
  loading: boolean;
  onRefresh: () => void;
}

export default function Dashboard({
  tickets,
  filteredTickets,
  filters,
  setFilters,
  onNavigate,
  onShowToast,
  loading,
  onRefresh
}: DashboardProps) {
  const [showSlaModal, setShowSlaModal] = useState(false);

  // Calculate current month VOC metrics for the HERO card
  const monthStats = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    const monthLabel = `${monthNames[currentMonth]} ${currentYear}`;

    let monthTotal = 0;
    let monthKomplain = 0;
    let monthPujian = 0;
    let monthKritikSaran = 0;

    filteredTickets.forEach(t => {
      if (t.received_date) {
        const d = new Date(t.received_date);
        if (!isNaN(d.getTime()) && d.getFullYear() === currentYear && d.getMonth() === currentMonth) {
          monthTotal++;
          const vt = (t.voc_type || 'Komplain').trim().toLowerCase();
          if (vt === 'pujian') monthPujian++;
          else if (vt === 'kritik' || vt === 'saran') monthKritikSaran++;
          else monthKomplain++;
        }
      }
    });

    // If no tickets in current calendar month in filtered data, fallback to total filtered breakdown
    if (monthTotal === 0 && filteredTickets.length > 0) {
      filteredTickets.forEach(t => {
        const vt = (t.voc_type || 'Komplain').trim().toLowerCase();
        if (vt === 'pujian') monthPujian++;
        else if (vt === 'kritik' || vt === 'saran') monthKritikSaran++;
        else monthKomplain++;
      });
      return {
        total: filteredTickets.length,
        komplain: monthKomplain,
        pujian: monthPujian,
        kritikSaran: monthKritikSaran,
        label: 'Total Filtered VOC'
      };
    }

    return {
      total: monthTotal,
      komplain: monthKomplain,
      pujian: monthPujian,
      kritikSaran: monthKritikSaran,
      label: monthLabel
    };
  }, [filteredTickets]);

  // Compute operational KPIs based on the filtered list of tickets
  const kpis = useMemo(() => {
    const total = filteredTickets.length;
    
    // Status counts: Open, On Progress, Complete, Done
    const open = filteredTickets.filter(t => {
      const s = t.status ? t.status.toUpperCase() : '';
      return s === 'OPEN' || s === 'NEW';
    }).length;

    const onProgress = filteredTickets.filter(t => {
      const s = t.status ? t.status.toUpperCase() : '';
      return s === 'ON PROGRESS' || s === 'ON_PROGRESS' || s === 'UNDER INVESTIGATION' || s === 'ACTION IN PROGRESS' || s === 'RETURNED';
    }).length;

    const complete = filteredTickets.filter(t => {
      const s = t.status ? t.status.toUpperCase() : '';
      return s === 'COMPLETE' || s === 'REVIEW' || s === 'NEED REVIEW' || s === 'NEED_REVIEW' || s === 'PENDING REVIEW' || s === 'PENDING_REVIEW' || s === 'WAITING APPROVAL';
    }).length;

    const done = filteredTickets.filter(t => {
      const s = t.status ? t.status.toUpperCase() : '';
      return s === 'DONE' || s === 'CLOSED' || s === 'APPROVED';
    }).length;

    const overSla = filteredTickets.filter(t => 
      t.responseSLAStatus === 'OVER_SLA' || t.resolutionSLAStatus === 'OVER_SLA'
    ).length;

    // Response time calculation — HANYA Komplain (non-komplain di-exclude total)
    let totalResponseMs = 0;
    let responseCount = 0;
    filteredTickets.forEach(t => {
      const isKomplain = (t.voc_type || 'Komplain').trim().toLowerCase() === 'komplain';
      if (isKomplain && t.response_date && t.received_date) {
        const start = new Date(t.received_date).getTime();
        const end = new Date(t.response_date).getTime();
        if (!isNaN(start) && !isNaN(end) && end >= start) {
          totalResponseMs += (end - start);
          responseCount++;
        }
      }
    });
    const avgResponseTime = responseCount > 0 
      ? Math.round((totalResponseMs / (3600 * 1000 * responseCount)) * 10) / 10 
      : 0;

    // Resolution time calculation — HANYA Komplain (non-komplain di-exclude total)
    let totalResolutionMs = 0;
    let resolutionCount = 0;
    filteredTickets.forEach(t => {
      const isKomplain = (t.voc_type || 'Komplain').trim().toLowerCase() === 'komplain';
      if (isKomplain && t.completion_date && t.received_date) {
        const start = new Date(t.received_date).getTime();
        const end = new Date(t.completion_date).getTime();
        if (!isNaN(start) && !isNaN(end) && end >= start) {
          totalResolutionMs += (end - start);
          resolutionCount++;
        }
      }
    });
    const avgResolutionTime = resolutionCount > 0 
      ? Math.round((totalResolutionMs / (3600 * 1000 * resolutionCount)) * 10) / 10 
      : 0;

    // Customer Satisfaction (CSAT) rating average (1 to 5)
    const ratedTickets = filteredTickets.filter(t => t.rating !== null && t.rating !== undefined && t.rating > 0);
    const avgRating = ratedTickets.length > 0 
      ? (ratedTickets.reduce((sum, t) => sum + Number(t.rating), 0) / ratedTickets.length).toFixed(1)
      : 'N/A';

    // Metrik khusus Kritik & Saran (Pujian di-exclude)
    const kritikSaranTickets = filteredTickets.filter(t => {
      const vt = (t.voc_type || '').trim().toLowerCase();
      return vt === 'kritik' || vt === 'saran';
    });

    const totalKritikSaran = kritikSaranTickets.length;
    const doneKritikSaran = kritikSaranTickets.filter(t => {
      const s = (t.status || '').toUpperCase();
      return s === 'DONE' || s === 'CLOSED' || s === 'APPROVED';
    }).length;

    const kritikSaranFollowUpRate = totalKritikSaran > 0 
      ? Math.round((doneKritikSaran / totalKritikSaran) * 100) 
      : 0;

    const pendingKritikSaran = kritikSaranTickets.filter(t => {
      const s = (t.status || '').toUpperCase();
      const action = (t.non_complaint_status_action || '').trim();
      return (
        s === 'UNDER REVIEW' ||
        s === 'UNDER_REVIEW' ||
        s === 'MENUNGGU TINDAK LANJUT' ||
        action === 'Menunggu Tindak Lanjut' ||
        (s !== 'DONE' && s !== 'CLOSED' && s !== 'APPROVED')
      );
    }).length;

    return {
      total,
      open,
      onProgress,
      complete,
      done,
      overSla,
      avgResponseTime,
      responseCount,
      avgResolutionTime,
      resolutionCount,
      avgRating,
      totalKritikSaran,
      doneKritikSaran,
      kritikSaranFollowUpRate,
      pendingKritikSaran
    };
  }, [filteredTickets]);

  // Compute Donut stats for "VOC berdasarkan Jenis"
  const vocTypeStats = useMemo(() => {
    const counts: Record<string, number> = {
      'Komplain': 0,
      'Pujian': 0,
      'Kritik': 0,
      'Saran': 0
    };
    
    filteredTickets.forEach(t => {
      const rawType = t.voc_type || 'Komplain';
      const type = rawType.charAt(0).toUpperCase() + rawType.slice(1).toLowerCase();
      if (counts[type] !== undefined) {
        counts[type]++;
      } else if (counts[rawType] !== undefined) {
        counts[rawType]++;
      } else {
        counts['Komplain']++;
      }
    });

    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      percentage: total > 0 ? Math.round((value / total) * 100) : 0
    }));
  }, [filteredTickets]);

  // Compute stats for "VOC per Cabang" (Sorted desc)
  const branchStats = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredTickets.forEach(t => {
      const b = t.branch || 'Lainnya';
      counts[b] = (counts[b] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [filteredTickets]);

  // Compute stats for "Distribusi VOC per Operation Lead" (Sorted desc)
  const operationLeadStats = useMemo(() => {
    const counts: Record<string, { name: string; count: number; branches: Record<string, number> }> = {};
    filteredTickets.forEach(t => {
      const lead = (t.operation_lead && t.operation_lead.trim() !== '' && t.operation_lead !== 'N/A')
        ? t.operation_lead.trim()
        : 'Belum Ditentukan';
      if (!counts[lead]) {
        counts[lead] = { name: lead, count: 0, branches: {} };
      }
      counts[lead].count++;
      const branch = t.branch || 'Lainnya';
      counts[lead].branches[branch] = (counts[lead].branches[branch] || 0) + 1;
    });

    return Object.values(counts)
      .map(item => {
        const sortedBranches = Object.entries(item.branches).sort((a, b) => b[1] - a[1]);
        const dominantBranch = sortedBranches.length > 0 ? sortedBranches[0][0] : '-';
        const otherBranchCount = sortedBranches.length - 1;
        const branchLabel = otherBranchCount > 0 ? `${dominantBranch} (+${otherBranchCount})` : dominantBranch;
        return {
          ...item,
          dominantBranch,
          branchLabel
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [filteredTickets]);

  // Compute top 5 drivers with 'Komplain' type
  const topDrivers = useMemo(() => {
    const counts: Record<string, { name: string; count: number }> = {};
    filteredTickets.forEach(t => {
      const rawType = (t.voc_type || 'Komplain').trim().toLowerCase();
      const isKomplain = rawType === 'komplain';
      if (isKomplain && t.driver_name && t.driver_name.trim() !== '' && t.driver_name !== 'N/A') {
        const name = t.driver_name.trim();
        if (!counts[name]) {
          counts[name] = { name, count: 0 };
        }
        counts[name].count++;
      }
    });

    return Object.values(counts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [filteredTickets]);

  // Compute top 5 customers with most VOCs (all types)
  const topCustomers = useMemo(() => {
    const counts: Record<string, { name: string; count: number }> = {};
    filteredTickets.forEach(t => {
      if (t.customer && t.customer.trim() !== '' && t.customer !== 'N/A') {
        const name = t.customer.trim();
        if (!counts[name]) {
          counts[name] = { name, count: 0 };
        }
        counts[name].count++;
      }
    });

    return Object.values(counts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [filteredTickets]);

  // Compute daily trend for the last 30 days
  const dailyTrendStats = useMemo(() => {
    const dates: { label: string; dateStr: string; count: number }[] = [];
    
    let refDate = new Date();
    filteredTickets.forEach(t => {
      if (t.received_date) {
        const d = new Date(t.received_date);
        if (!isNaN(d.getTime()) && d > refDate) {
          refDate = d;
        }
      }
    });

    const now = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
    
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;
      
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
      const label = `${d.getDate()} ${monthNames[d.getMonth()]}`;
      dates.push({ label, dateStr, count: 0 });
    }

    filteredTickets.forEach(t => {
      if (t.received_date) {
        const ticketDateStr = t.received_date.substring(0, 10);
        const found = dates.find(d => d.dateStr === ticketDateStr);
        if (found) {
          found.count++;
        }
      }
    });

    return dates;
  }, [filteredTickets]);

  const handleKpiClick = (statusFilterValue: string, vocTypeFilterValue?: string) => {
    if (statusFilterValue === 'ALL') {
      setFilters(prev => ({
        ...prev,
        status: 'ALL',
        priority: 'ALL',
        vocType: vocTypeFilterValue || 'ALL'
      }));
    } else if (statusFilterValue === 'OVER_SLA') {
      setFilters(prev => ({
        ...prev,
        status: 'ALL',
        vocType: vocTypeFilterValue || prev.vocType
      })); 
    } else {
      setFilters(prev => ({
        ...prev,
        status: statusFilterValue,
        vocType: vocTypeFilterValue || prev.vocType
      }));
    }
    onNavigate('registry');
  };

  if (loading && tickets.length === 0) {
    return <SkeletonLoader type="dashboard" />;
  }

  // Color config for Donut Chart cells (Komplain, Pujian, Kritik, Saran)
  const PIE_COLORS = ['#EF4444', '#10B981', '#F59E0B', '#3B82F6'];

  // Calculate dynamic style for Tindak Lanjut Kritik & Saran KPI
  const followUpRate = kpis.kritikSaranFollowUpRate;
  let followUpIconStyle = 'bg-emerald-50 text-emerald-600';
  let followUpBadgeStyle = 'text-emerald-700 bg-emerald-50 border-emerald-200';
  if (followUpRate < 30) {
    followUpIconStyle = 'bg-rose-50 text-rose-600';
    followUpBadgeStyle = 'text-rose-700 bg-rose-50 border-rose-200';
  } else if (followUpRate < 70) {
    followUpIconStyle = 'bg-amber-50 text-amber-600';
    followUpBadgeStyle = 'text-amber-700 bg-amber-50 border-amber-200';
  }

  // Active VOC types check for donut chart edge cases
  const totalVocTypeCount = vocTypeStats.reduce((sum, item) => sum + item.value, 0);
  const activeVocTypeItems = vocTypeStats.filter(item => item.value > 0);

  return (
    <div className="space-y-6 font-sans">
      {/* SLA Info Modal */}
      {showSlaModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                  <Info className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Komitmen SLA & Pedoman Operasional</h3>
              </div>
              <button
                onClick={() => setShowSlaModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">SLA Prioritas LOW</span>
                <p className="text-[11px] text-slate-700">
                  Respon Awal: <span className="font-semibold text-blue-600">24 Jam</span> • Penyelesaian: <span className="font-semibold text-blue-600">24 Jam</span>
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">SLA Prioritas HIGH</span>
                <p className="text-[11px] text-slate-700">
                  Respon Awal: <span className="font-semibold text-rose-600">24 Jam</span> • Penyelesaian: <span className="font-semibold text-rose-600">48 Jam</span>
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Kritik & Saran</span>
                <p className="text-[11px] text-slate-700">
                  Ditindaklanjuti tanpa batasan SLA jam, namun wajib berstatus <span className="font-semibold text-emerald-600">Done</span> setelah tindakan selesai.
                </p>
              </div>
            </div>
            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setShowSlaModal(false)}
                className="px-4 py-2 bg-emerald-600 text-white font-semibold rounded-xl text-xs hover:bg-emerald-700 transition-colors cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dashboard Top Header Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-2xl border border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <LayoutGrid className="w-5 h-5 text-emerald-600" />
              VOC Operational Dashboard
            </h2>
            <button
              onClick={() => setShowSlaModal(true)}
              className="p-1 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
              title="Lihat Komitmen SLA"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Ringkasan indikator kinerja utama dan pemantauan status penanganan Voice of Customer secara real-time.
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="px-4 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl border border-slate-200/60 text-xs font-semibold transition-all flex items-center gap-2 shrink-0 cursor-pointer"
        >
          <Clock className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Loading...' : 'Refresh Metrics'}
        </button>
      </div>

      {/* HERO CARD + STATUS OPERASIONAL SECTION */}
      <div className="@container space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
            STATUS OPERASIONAL
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 @min-[800px]:grid-cols-7 gap-3 items-stretch">
          {/* HERO CARD (2 Columns wide on 7-col layout) */}
          <div
            onClick={() => handleKpiClick('ALL')}
            className="sm:col-span-2 @min-[800px]:col-span-2 bg-linear-to-br from-emerald-600 to-teal-700 text-white p-3.5 rounded-2xl border border-emerald-500/20 shadow-xs flex flex-col justify-between transition-all hover:opacity-95 cursor-pointer group h-full"
          >
            <div className="flex justify-between items-start">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                  Total VOC ({monthStats.label})
                </span>
                <span className="text-2xl font-black block mt-0.5 tracking-tight">
                  {monthStats.total}
                </span>
              </div>
              <div className="p-1.5 bg-white/10 rounded-xl backdrop-blur-xs text-white group-hover:bg-white/20 transition-colors">
                <Activity className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 pt-2 border-t border-emerald-500/30 flex items-center gap-1.5 text-[10px] text-emerald-100 font-medium">
              <span className="font-bold text-white">{monthStats.komplain}</span> Komplain
              <span>•</span>
              <span className="font-bold text-white">{monthStats.pujian}</span> Pujian
              <span>•</span>
              <span className="font-bold text-white">{monthStats.kritikSaran}</span> Kritik/Saran
            </div>
          </div>

          {/* Card 1: Open */}
          <div
            onClick={() => handleKpiClick('Open')}
            className="bg-white p-3.5 rounded-2xl border border-slate-100 flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:border-slate-300 cursor-pointer group h-full @min-[800px]:col-span-1"
          >
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Open</span>
              <div className="p-1.5 bg-blue-50 text-blue-600 rounded-xl group-hover:bg-blue-100 transition-colors shrink-0">
                <Circle className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-auto pt-2">
              <span className="text-xl font-bold text-slate-900 tracking-tight">{kpis.open}</span>
              <span className="text-[10px] text-slate-400 block mt-0.5 font-normal leading-tight">Menunggu diproses</span>
            </div>
          </div>

          {/* Card 2: On Progress */}
          <div
            onClick={() => handleKpiClick('On Progress')}
            className="bg-white p-3.5 rounded-2xl border border-slate-100 flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:border-blue-300 cursor-pointer group h-full @min-[800px]:col-span-1"
          >
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">On Progress</span>
              <div className="p-1.5 bg-blue-50 text-blue-600 rounded-xl group-hover:bg-blue-100 transition-colors shrink-0">
                <Loader2 className="w-3.5 h-3.5 group-hover:animate-spin" />
              </div>
            </div>
            <div className="mt-auto pt-2">
              <span className="text-xl font-bold text-slate-900 tracking-tight">{kpis.onProgress}</span>
              <span className="text-[10px] text-slate-400 block mt-0.5 font-normal leading-tight">Dalam penanganan</span>
            </div>
          </div>

          {/* Card 3: Complete */}
          <div
            onClick={() => handleKpiClick('Complete')}
            className="bg-white p-3.5 rounded-2xl border border-slate-100 flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:border-blue-300 cursor-pointer group h-full @min-[800px]:col-span-1"
          >
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Complete</span>
              <div className="p-1.5 bg-blue-50 text-blue-600 rounded-xl group-hover:bg-blue-100 transition-colors shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-auto pt-2">
              <span className="text-xl font-bold text-slate-900 tracking-tight">{kpis.complete}</span>
              <span className="text-[10px] text-slate-400 block mt-0.5 font-normal leading-tight">Menunggu verifikasi</span>
            </div>
          </div>

          {/* Card 4: Done */}
          <div
            onClick={() => handleKpiClick('Done')}
            className="bg-white p-3.5 rounded-2xl border border-slate-100 flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:border-emerald-300 cursor-pointer group h-full @min-[800px]:col-span-1"
          >
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Done</span>
              <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-xl group-hover:bg-emerald-100 transition-colors shrink-0">
                <BadgeCheck className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-auto pt-2">
              <span className="text-xl font-bold text-slate-900 tracking-tight">{kpis.done}</span>
              <span className="text-[10px] text-slate-400 block mt-0.5 font-normal leading-tight">Selesai ditangani</span>
            </div>
          </div>

          {/* Card 5: Over SLA */}
          <div
            onClick={() => handleKpiClick('OVER_SLA')}
            className="bg-white p-3.5 rounded-2xl border border-slate-100 flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:border-rose-300 cursor-pointer group h-full @min-[800px]:col-span-1"
          >
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.status.overSla}</span>
              <div className="p-1.5 bg-rose-50 text-rose-600 rounded-xl group-hover:bg-rose-100 transition-colors shrink-0">
                <Clock className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-auto pt-2">
              <span className="text-xl font-bold text-rose-600 tracking-tight">{kpis.overSla}</span>
              <span className="text-[10px] text-slate-400 block mt-0.5 font-normal leading-tight">Melebihi batas SLA</span>
            </div>
          </div>
        </div>
      </div>

      {/* PERFORMA PENANGANAN & KRITIK SARAN SECTIONS */}
      <div className="@container grid grid-cols-1 @min-[800px]:grid-cols-5 gap-5 pt-1">
        {/* SECTION 2: PERFORMA PENANGANAN (3 Columns) */}
        <div className="@min-[800px]:col-span-3 space-y-3 @min-[800px]:border-r @min-[800px]:border-slate-200 @min-[800px]:pr-5">
          <span className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400 block">
            PERFORMA PENANGANAN
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch">
            {/* Card 6: Response Time (Komplain Only) */}
            <div className="bg-white p-3.5 rounded-2xl border border-slate-100 flex flex-col justify-between h-full">
              <div className="flex justify-between items-start">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate" title="Response Time">Response Time</span>
                <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-xl shrink-0">
                  <TrendingUp className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-auto pt-2">
                {kpis.responseCount < 3 ? (
                  <span className="text-xs font-semibold text-slate-400 italic block">Belum cukup data</span>
                ) : (
                  <>
                    <span className={`text-xl font-bold tracking-tight ${kpis.avgResponseTime <= 24 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {kpis.avgResponseTime}h
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500 block mt-0.5">Target: ≤ 24h</span>
                  </>
                )}
                <span className="text-[10px] text-slate-400 block mt-0.5 font-normal leading-tight">Respon awal komplain</span>
              </div>
            </div>

            {/* Card 7: Resolution Time (Komplain Only) */}
            <div className="bg-white p-3.5 rounded-2xl border border-slate-100 flex flex-col justify-between h-full">
              <div className="flex justify-between items-start">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate" title="Resolution Time">Resolution Time</span>
                <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-xl shrink-0">
                  <Clock className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-auto pt-2">
                {kpis.resolutionCount < 3 ? (
                  <span className="text-xs font-semibold text-slate-400 italic block">Belum cukup data</span>
                ) : (
                  <>
                    <span className={`text-xl font-bold tracking-tight ${kpis.avgResolutionTime <= 36 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {kpis.avgResolutionTime}h
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500 block mt-0.5">Target: 24h - 48h</span>
                  </>
                )}
                <span className="text-[10px] text-slate-400 block mt-0.5 font-normal leading-tight">Penyelesaian komplain</span>
              </div>
            </div>

            {/* Card 8: Customer Satisfaction */}
            <div className="bg-white p-3.5 rounded-2xl border border-slate-100 flex flex-col justify-between h-full">
              <div className="flex justify-between items-start">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate" title="Satisfaction">Satisfaction</span>
                <div className="p-1.5 bg-amber-50 text-amber-500 rounded-xl shrink-0">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                </div>
              </div>
              <div className="mt-auto pt-2">
                <span className="text-xl font-bold text-slate-900 tracking-tight">
                  {kpis.avgRating === 'N/A' ? 'N/A' : `${kpis.avgRating} / 5`}
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5 font-normal leading-tight">Rata-rata CSAT rating</span>
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 3: KRITIK & SARAN (2 Columns) */}
        <div className="@min-[800px]:col-span-2 space-y-3 @min-[800px]:pl-1">
          <span className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400 block">
            KRITIK & SARAN
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
            {/* Card 9: Tindak Lanjut Kritik & Saran */}
            <div
              onClick={() => handleKpiClick('ALL', 'KRITIK_SARAN')}
              className="bg-white p-3.5 rounded-2xl border border-slate-100 flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:border-slate-300 cursor-pointer group h-full"
            >
              <div className="flex justify-between items-start">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tindak Lanjut</span>
                <div className={`p-1.5 rounded-xl transition-colors shrink-0 ${followUpIconStyle}`}>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-auto pt-2">
                <span className="text-lg font-bold text-slate-900 tracking-tight">
                  {kpis.doneKritikSaran}/{kpis.totalKritikSaran} ({kpis.kritikSaranFollowUpRate}%)
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5 font-normal leading-tight">Kritik/saran tuntas</span>
              </div>
            </div>

            {/* Card 10: Kritik/Saran Menunggu Tindak Lanjut */}
            <div
              onClick={() => handleKpiClick('UNDER REVIEW', 'KRITIK_SARAN')}
              className={`p-3.5 rounded-2xl border flex flex-col justify-between transition-all hover:-translate-y-0.5 cursor-pointer group h-full ${
                kpis.pendingKritikSaran > 0 
                  ? 'border-amber-200 bg-amber-50/30 hover:border-amber-400' 
                  : 'border-slate-100 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex justify-between items-start">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Menunggu TL</span>
                <div className={`p-1.5 rounded-xl transition-colors shrink-0 ${
                  kpis.pendingKritikSaran > 0 
                    ? 'bg-amber-100 text-amber-700' 
                    : 'bg-slate-50 text-slate-400'
                }`}>
                  <AlertCircle className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-auto pt-2">
                <span className={`text-xl font-bold tracking-tight ${
                  kpis.pendingKritikSaran > 0 ? 'text-amber-700' : 'text-slate-900'
                }`}>
                  {kpis.pendingKritikSaran}
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5 font-normal leading-tight">
                  {kpis.pendingKritikSaran > 0 ? 'Perlu tindakan review' : 'Semua tuntas'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* LINE CHART: Daily Trend of VOC Volume */}
      <div className="bg-white p-6 rounded-2xl border border-slate-100">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-emerald-600" />
              Trend Volume VOC Harian (30 Hari Terakhir)
            </h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Melihat pergerakan laporan keluhan/saran masuk secara real-time</p>
          </div>
          <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full font-semibold border border-emerald-200/50">
            Total {filteredTickets.length} tiket terdata
          </span>
        </div>
        <div className="h-[230px] w-full">
          {filteredTickets.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">
              Tidak ada data dalam range filter saat ini
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailyTrendStats} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: '#94A3B8', fontSize: 9 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: '#94A3B8', fontSize: 9 }} allowDecimals={false} />
                <ReChartsTooltip 
                  contentStyle={{ backgroundColor: '#1E293B', borderRadius: '12px', border: 'none', color: '#fff', fontSize: '11px' }} 
                  labelStyle={{ fontWeight: 'bold', fontSize: '10px', color: '#94A3B8' }}
                  itemStyle={{ fontSize: '11px', color: '#fff' }}
                />
                <Line type="monotone" dataKey="count" name="Tiket Baru" stroke="#059669" strokeWidth={2.5} dot={{ r: 3, strokeWidth: 1 }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* TWO CHARTS SIDE-BY-SIDE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* DONUT CHART: VOC berdasarkan Jenis */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-3 mb-4">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              VOC Berdasarkan Jenis
            </h3>
            
            {/* Custom Interactive Percentages Grid */}
            <div className="grid grid-cols-2 gap-2 text-xs font-medium mb-4">
              {vocTypeStats.map((item, idx) => {
                const colors = ['#EF4444', '#10B981', '#F59E0B', '#3B82F6'];
                const textColors = ['text-rose-600', 'text-emerald-600', 'text-amber-600', 'text-blue-600'];
                const bgColors = ['bg-rose-50/70 border-rose-100', 'bg-emerald-50/70 border-emerald-100', 'bg-amber-50/70 border-amber-100', 'bg-blue-50/70 border-blue-100'];
                return (
                  <div key={item.name} className={`flex items-center justify-between p-2 rounded-xl border ${bgColors[idx]}`}>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: colors[idx] }} />
                      <span className="text-slate-600 text-[11px] font-semibold">{item.name}</span>
                    </div>
                    <span className={`text-[11px] font-bold ${textColors[idx]}`}>{item.value} ({item.percentage}%)</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="h-[200px] w-full flex items-center justify-center relative">
            {totalVocTypeCount === 0 ? (
              <div className="relative w-[150px] h-[150px] flex items-center justify-center">
                {/* Clean placeholder gray ring when 0 data */}
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="35" fill="none" stroke="#F1F5F9" strokeWidth="16" />
                </svg>
                <span className="absolute text-xs text-slate-400 font-medium italic text-center px-2">
                  Belum ada data
                </span>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={vocTypeStats}
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={activeVocTypeItems.length === 1 ? 0 : 3}
                    dataKey="value"
                  >
                    {vocTypeStats.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <ReChartsTooltip 
                    contentStyle={{ backgroundColor: '#1E293B', borderRadius: '10px', border: 'none', color: '#fff', fontSize: '11px' }}
                    itemStyle={{ fontSize: '11px', color: '#fff' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* BAR CHART: VOC per Cabang */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-3 mb-4">
              <MapPin className="w-4 h-4 text-emerald-600" />
              VOC per Cabang (Tertinggi)
            </h3>
          </div>
          
          <div className="h-[240px] w-full mt-2">
            {branchStats.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">
                Tidak ada data cabang
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={branchStats} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#64748B', fontSize: 10 }} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fill: '#64748B', fontSize: 10 }} allowDecimals={false} />
                  <ReChartsTooltip 
                    cursor={{ fill: '#F8FAFC' }}
                    contentStyle={{ backgroundColor: '#1E293B', borderRadius: '10px', border: 'none', color: '#fff', fontSize: '11px' }}
                    itemStyle={{ fontSize: '11px', color: '#fff' }}
                  />
                  <Bar dataKey="value" name="Jumlah Tiket" fill="#10B981" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* CARD: Distribusi VOC per Operation Lead */}
      <div className="bg-white p-6 rounded-2xl border border-slate-100 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-emerald-600" />
            Distribusi VOC per Operation Lead
          </h3>
          <span className="text-[11px] font-semibold text-slate-400">
            Total {operationLeadStats.reduce((acc, curr) => acc + curr.count, 0)} Tiket
          </span>
        </div>

        {operationLeadStats.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400 italic">
            Tidak ada data Operation Lead dalam filter saat ini.
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <div style={{ height: `${Math.max(500, operationLeadStats.length * 36)}px`, minWidth: '450px' }} className="w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={operationLeadStats}
                  margin={{ top: 10, right: 40, left: 20, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#F1F5F9" />
                  <XAxis
                    type="number"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#64748B', fontSize: 10 }}
                    allowDecimals={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={180}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                    interval={0}
                  />
                  <ReChartsTooltip
                    cursor={{ fill: '#F8FAFC' }}
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="bg-slate-900 text-white p-2.5 rounded-xl text-xs shadow-lg border border-slate-800 space-y-1">
                            <p className="font-bold text-indigo-300">{data.name}</p>
                            <p className="text-slate-200">
                              Jumlah Tiket: <strong className="text-white font-bold">{data.count}</strong>
                            </p>
                            <p className="text-slate-400 text-[10px]">
                              Cabang Dominan: <span className="text-slate-200 font-medium">{data.branchLabel}</span>
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar dataKey="count" name="Jumlah Tiket" fill="#6366F1" radius={[0, 6, 6, 0]} barSize={18}>
                    <LabelList dataKey="count" position="right" fill="#475569" fontSize={11} fontWeight={700} offset={10} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM SECTION: TOP CUSTOMER, TOP DRIVER, ACTIVE INCIDENTS */}
      {/* 1 & 2. TOP CUSTOMER & TOP DRIVER TERBANYAK KOMPLAIN (Sejajar 2 Kolom) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. TOP CUSTOMER (Posisi Pertama, Kiri) */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 space-y-4 flex flex-col">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-3">
            <User className="w-4 h-4 text-emerald-600" />
            Top Customer (Semua Jenis VOC)
          </h3>
          <div className="space-y-3 flex-1">
            {topCustomers.length === 0 ? (
              <p className="text-xs text-slate-400 py-10 text-center italic">Tidak ada customer terdata saat ini.</p>
            ) : (
              topCustomers.map((item, idx) => (
                <div key={item.name} className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-100 rounded-xl hover:bg-slate-100/50 transition-colors gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-6.5 h-6.5 flex items-center justify-center bg-emerald-50 border border-emerald-100 text-emerald-600 text-xs font-bold rounded-lg shrink-0">
                      #{idx + 1}
                    </span>
                    <span className="text-xs font-bold text-slate-800 whitespace-nowrap min-w-0">{item.name}</span>
                  </div>
                  <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-full shrink-0 whitespace-nowrap">
                    {item.count} Tiket
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* 2. TOP DRIVER TERBANYAK KOMPLAIN (Posisi Kedua, Kanan) */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 space-y-4 flex flex-col">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-3">
            <Truck className="w-4 h-4 text-rose-600" />
            TOP DRIVER TERBANYAK KOMPLAIN
          </h3>
          <div className="space-y-3 flex-1">
            {topDrivers.length === 0 ? (
              <p className="text-xs text-slate-400 py-10 text-center italic">Tidak ada driver dengan tiket Komplain saat ini.</p>
            ) : (
              topDrivers.map((item, idx) => (
                <div key={item.name} className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-100 rounded-xl hover:bg-slate-100/50 transition-colors gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-6.5 h-6.5 flex items-center justify-center bg-rose-50 border border-rose-100 text-rose-600 text-xs font-bold rounded-lg shrink-0">
                      #{idx + 1}
                    </span>
                    <span className="text-xs font-bold text-slate-800 whitespace-nowrap min-w-0">{item.name}</span>
                  </div>
                  <span className="text-xs font-extrabold text-rose-700 bg-rose-50 border border-rose-100 px-2.5 py-1 rounded-full shrink-0 whitespace-nowrap">
                    {item.count} Komplain
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 3. ACTIVE HIGH PRIORITY INCIDENTS (Posisi Ketiga, Paling Bawah, Full Width) */}
      <div className="bg-white p-6 rounded-2xl border border-slate-100 space-y-4">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-3">
          <AlertCircle className="w-4 h-4 text-rose-600" />
          Active High Priority Incidents ({filteredTickets.filter(t => t.priority === 'HIGH' && (t.status || '').toUpperCase() !== 'DONE' && (t.status || '').toUpperCase() !== 'CLOSED').length})
        </h3>
        <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
          {filteredTickets.filter(t => t.priority === 'HIGH' && (t.status || '').toUpperCase() !== 'DONE' && (t.status || '').toUpperCase() !== 'CLOSED').length === 0 ? (
            <p className="text-xs text-slate-400 py-10 text-center italic">Tidak ada insiden prioritas tinggi yang aktif saat ini.</p>
          ) : (
            filteredTickets
              .filter(t => t.priority === 'HIGH' && (t.status || '').toUpperCase() !== 'DONE' && (t.status || '').toUpperCase() !== 'CLOSED')
              .slice(0, 8)
              .map(t => (
                <div
                  key={t.voc_number}
                  onClick={() => onNavigate('detail', t.voc_number)}
                  className="p-3.5 bg-slate-50 hover:bg-slate-100/80 border border-slate-100 rounded-xl transition-all cursor-pointer flex justify-between items-center text-xs group"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-emerald-600 font-bold group-hover:underline">{t.voc_number}</span>
                      {t.voc_type && t.voc_type !== 'Komplain' ? (
                        <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase ${
                          t.voc_type === 'Pujian' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/50' :
                          t.voc_type === 'Kritik' ? 'bg-amber-50 text-amber-700 border border-amber-200/50' :
                          'bg-sky-50 text-sky-700 border border-sky-200/50'
                        }`}>
                          {t.voc_type === 'Pujian' ? '💖 Pujian' : t.voc_type === 'Kritik' ? '💬 Kritik' : '💡 Saran'}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase bg-rose-50 text-rose-700 border border-rose-200/50">
                          ⚠️ Komplain
                        </span>
                      )}
                    </div>
                    <span className="block text-slate-800 font-semibold text-sm">{t.customer}</span>
                    <span className="block text-[11px] text-slate-500">Driver: <span className="font-medium text-slate-700">{t.driver_name}</span> • Received: {formatDate(t.received_date, true)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold border bg-rose-50 text-rose-700 border-rose-200/60">
                      {translatePriority(t.priority)}
                    </span>
                    <span className="text-[10px] bg-slate-200 border border-slate-300/40 px-2.5 py-0.5 rounded-full text-slate-600 font-semibold uppercase">
                      {translateStatus(t.status)}
                    </span>
                  </div>
                </div>
              ))
          )}
        </div>
      </div>
    </div>
  );
}


