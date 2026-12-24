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

export type TrendPeriod = '1D' | '1W' | '1M' | '3M' | '6M' | 'YTD';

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
  const [trendPeriod, setTrendPeriod] = useState<TrendPeriod>('1M');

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

  // Compute trend stats based on selected period: 1D, 1W, 1M, 3M, 6M, YTD
  const trendStats = useMemo(() => {
    let anchor = new Date();
    filteredTickets.forEach(t => {
      if (t.received_date) {
        const d = new Date(t.received_date);
        if (!isNaN(d.getTime()) && d > anchor) {
          anchor = d;
        }
      }
    });

    const monthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const dayNames = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

    let data: { label: string; tooltipLabel: string; count: number; dateKey?: string }[] = [];
    let periodTitle = "Trend Volume VOC Harian (30 Hari Terakhir)";
    let periodSubtitle = "Melihat pergerakan laporan keluhan/saran masuk per hari";
    let interval: number | 'preserveStartEnd' = 0;

    if (trendPeriod === '1D') {
      periodTitle = "Trend Volume VOC 24 Jam";
      periodSubtitle = `Pergerakan tiket per jam (${anchor.getDate()} ${monthNames[anchor.getMonth()]} ${anchor.getFullYear()})`;
      interval = 2; // Show every 3 hours on axis

      const targetYear = anchor.getFullYear();
      const targetMonth = anchor.getMonth();
      const targetDate = anchor.getDate();

      for (let h = 0; h < 24; h++) {
        const hourStr = String(h).padStart(2, '0');
        data.push({
          label: `${hourStr}:00`,
          tooltipLabel: `Jam ${hourStr}:00 - ${hourStr}:59 (${anchor.getDate()} ${monthNames[targetMonth]})`,
          count: 0
        });
      }

      filteredTickets.forEach(t => {
        if (t.received_date) {
          const d = new Date(t.received_date);
          if (
            !isNaN(d.getTime()) &&
            d.getFullYear() === targetYear &&
            d.getMonth() === targetMonth &&
            d.getDate() === targetDate
          ) {
            const h = d.getHours();
            if (data[h]) {
              data[h].count++;
            }
          }
        }
      });
    } else if (trendPeriod === '1W') {
      periodTitle = "Trend Volume VOC Mingguan (7 Hari Terakhir)";
      periodSubtitle = "Pergerakan volume tiket dalam 7 hari terakhir";
      interval = 0; // Show all 7 days

      const now = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const dateKey = `${y}-${m}-${day}`;
        const dayName = dayNames[d.getDay()];
        const label = `${dayName}, ${d.getDate()} ${monthNames[d.getMonth()]}`;
        data.push({
          label,
          tooltipLabel: `${dayName}, ${d.getDate()} ${monthNames[d.getMonth()]} ${y}`,
          dateKey,
          count: 0
        });
      }

      filteredTickets.forEach(t => {
        if (t.received_date) {
          const dateStr = t.received_date.substring(0, 10);
          const found = data.find(item => item.dateKey === dateStr);
          if (found) {
            found.count++;
          }
        }
      });
    } else if (trendPeriod === '1M') {
      periodTitle = "Trend Volume VOC Harian (30 Hari Terakhir)";
      periodSubtitle = "Melihat pergerakan laporan keluhan/saran masuk per hari";
      interval = 3; // Show every 4 days on axis

      const now = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
      for (let i = 29; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const dateKey = `${y}-${m}-${day}`;
        const label = `${d.getDate()} ${monthNames[d.getMonth()]}`;
        data.push({
          label,
          tooltipLabel: `${d.getDate()} ${monthNames[d.getMonth()]} ${y}`,
          dateKey,
          count: 0
        });
      }

      filteredTickets.forEach(t => {
        if (t.received_date) {
          const dateStr = t.received_date.substring(0, 10);
          const found = data.find(item => item.dateKey === dateStr);
          if (found) {
            found.count++;
          }
        }
      });
    } else if (trendPeriod === '3M') {
      periodTitle = "Trend Volume VOC 3 Bulan Terakhir";
      periodSubtitle = "Pergerakan tiket harian dalam 90 hari terakhir";
      interval = 8; // Show roughly every 9-10 days on axis

      const now = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
      for (let i = 89; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const dateKey = `${y}-${m}-${day}`;
        const label = `${d.getDate()} ${monthNames[d.getMonth()]}`;
        data.push({
          label,
          tooltipLabel: `${d.getDate()} ${monthNames[d.getMonth()]} ${y}`,
          dateKey,
          count: 0
        });
      }

      filteredTickets.forEach(t => {
        if (t.received_date) {
          const dateStr = t.received_date.substring(0, 10);
          const found = data.find(item => item.dateKey === dateStr);
          if (found) {
            found.count++;
          }
        }
      });
    } else if (trendPeriod === '6M') {
      periodTitle = "Trend Volume VOC 6 Bulan Terakhir";
      periodSubtitle = "Agregasi volume tiket per bulan dalam 6 bulan terakhir";
      interval = 0; // Show all 6 months

      const currentMonth = anchor.getMonth();
      const currentYear = anchor.getFullYear();

      for (let i = 5; i >= 0; i--) {
        const d = new Date(currentYear, currentMonth - i, 1);
        const y = d.getFullYear();
        const m = d.getMonth();
        const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;
        const label = `${monthNames[m]} ${y}`;
        data.push({
          label,
          tooltipLabel: `Bulan ${monthNames[m]} ${y}`,
          dateKey: monthKey,
          count: 0
        });
      }

      filteredTickets.forEach(t => {
        if (t.received_date) {
          const monthKey = t.received_date.substring(0, 7);
          const found = data.find(item => item.dateKey === monthKey);
          if (found) {
            found.count++;
          }
        }
      });
    } else if (trendPeriod === 'YTD') {
      const currentYear = anchor.getFullYear();
      const currentMonth = anchor.getMonth();
      periodTitle = `Trend Volume VOC Year-to-Date (${currentYear})`;
      periodSubtitle = `Akumulasi bulanan dari Januari hingga saat ini (${currentYear})`;
      interval = 0; // Show all months up to current month

      for (let m = 0; m <= currentMonth; m++) {
        const monthKey = `${currentYear}-${String(m + 1).padStart(2, '0')}`;
        const label = `${monthNames[m]} ${currentYear}`;
        data.push({
          label,
          tooltipLabel: `Bulan ${monthNames[m]} ${currentYear}`,
          dateKey: monthKey,
          count: 0
        });
      }

      filteredTickets.forEach(t => {
        if (t.received_date) {
          const monthKey = t.received_date.substring(0, 7);
          const found = data.find(item => item.dateKey === monthKey);
          if (found) {
            found.count++;
          }
        }
      });
    }

    const totalInPeriod = data.reduce((acc, curr) => acc + curr.count, 0);

    return {
      data,
      periodTitle,
      periodSubtitle,
      interval,
      totalInPeriod
    };
  }, [filteredTickets, trendPeriod]);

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
        status: 'OVER_SLA',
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
    <div className="space-y-4 font-sans">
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

      {/* 1. Executive Top Header Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white px-4 py-3 sm:px-5 sm:py-3.5 rounded-xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-50 text-emerald-700 rounded-lg border border-emerald-100">
            <LayoutGrid className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 leading-tight">VOC Executive Dashboard</h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                Live Monitoring
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Panel kendali terpadu indikator kinerja operasional dan penyelesaian Voice of Customer.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <button
            onClick={() => setShowSlaModal(true)}
            className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-lg border border-slate-200 text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
            title="Pedoman SLA & Kebijakan Operasional"
          >
            <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
            <span>Pedoman SLA</span>
          </button>
          <button
            onClick={onRefresh}
            disabled={loading}
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-lg border border-slate-200 text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
            title="Muat Ulang Data Terkini"
          >
            <Clock className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Menyinkronkan...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* 2. Unified Executive Precision KPI Cockpit (4 Pilar Rapat & Mewah) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Pilar 1: Total Volume VOC */}
        <div
          onClick={() => handleKpiClick('ALL')}
          className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs hover:border-emerald-300 transition-all flex flex-col justify-between cursor-pointer group h-full"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Volume VOC</span>
            <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-md">
              {monthStats.label}
            </span>
          </div>
          <div className="my-2">
            <span className="text-2xl font-bold tracking-tight text-slate-900 group-hover:text-emerald-700 transition-colors">
              {monthStats.total} <span className="text-xs font-normal text-slate-500">Tiket</span>
            </span>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span><strong className="text-slate-800 font-semibold">{monthStats.komplain}</strong> Komplain</span>
            <span>•</span>
            <span><strong className="text-slate-800 font-semibold">{monthStats.kritikSaran}</strong> Saran</span>
            <span>•</span>
            <span><strong className="text-slate-800 font-semibold">{monthStats.pujian}</strong> Pujian</span>
          </div>
        </div>

        {/* Pilar 2: Pipeline Operasional (Status Alur) */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col justify-between h-full">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Pipeline Operasional</span>
            <span className="text-[10px] font-semibold text-slate-400">Live Status</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5 my-1.5">
            <div
              onClick={() => handleKpiClick('Open')}
              className="p-1 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/60 cursor-pointer text-center transition-colors"
              title="Filter tiket Open"
            >
              <span className="text-sm font-bold text-slate-800 block leading-tight">{kpis.open}</span>
              <span className="text-[9px] font-medium text-slate-500 block">Open</span>
            </div>
            <div
              onClick={() => handleKpiClick('On Progress')}
              className="p-1 rounded-lg bg-blue-50/70 hover:bg-blue-100/70 border border-blue-100 cursor-pointer text-center transition-colors"
              title="Filter tiket On Progress"
            >
              <span className="text-sm font-bold text-blue-700 block leading-tight">{kpis.onProgress}</span>
              <span className="text-[9px] font-medium text-blue-600 block">Proses</span>
            </div>
            <div
              onClick={() => handleKpiClick('Complete')}
              className="p-1 rounded-lg bg-amber-50/70 hover:bg-amber-100/70 border border-amber-100 cursor-pointer text-center transition-colors"
              title="Filter tiket Review"
            >
              <span className="text-sm font-bold text-amber-800 block leading-tight">{kpis.complete}</span>
              <span className="text-[9px] font-medium text-amber-700 block">Review</span>
            </div>
            <div
              onClick={() => handleKpiClick('Done')}
              className="p-1 rounded-lg bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-100 cursor-pointer text-center transition-colors"
              title="Filter tiket Selesai"
            >
              <span className="text-sm font-bold text-emerald-800 block leading-tight">{kpis.done}</span>
              <span className="text-[9px] font-medium text-emerald-700 block">Done</span>
            </div>
          </div>
          <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
            <span>Rasio tuntas: <strong className="text-emerald-700 font-semibold">{filteredTickets.length > 0 ? Math.round((kpis.done / filteredTickets.length) * 100) : 0}%</strong></span>
            <span>Aktif: <strong className="text-slate-700 font-semibold">{kpis.open + kpis.onProgress + kpis.complete}</strong></span>
          </div>
        </div>

        {/* Pilar 3: Monitoring SLA & Resiko */}
        <div
          onClick={() => handleKpiClick('OVER_SLA')}
          className={`p-3.5 rounded-xl border shadow-xs transition-all flex flex-col justify-between cursor-pointer group h-full ${
            kpis.overSla > 0
              ? 'bg-white border-rose-200 hover:border-rose-400'
              : 'bg-white border-slate-200/80 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Kepatuhan SLA</span>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
              kpis.overSla > 0
                ? 'bg-rose-50 text-rose-700 border-rose-200/80'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
            }`}>
              {kpis.overSla > 0 ? 'Perlu Eskalasi' : '100% On-Track'}
            </span>
          </div>
          <div className="my-2">
            <span className={`text-2xl font-bold tracking-tight ${kpis.overSla > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
              {kpis.overSla} <span className="text-xs font-normal text-slate-500">Tiket Terlambat</span>
            </span>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
            {kpis.overSla > 0 ? (
              <span className="text-rose-700 font-medium flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></span>
                Melebihi batas jam SLA komplain
              </span>
            ) : (
              <span className="text-emerald-700 font-medium flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                Seluruh tiket ditangani tepat waktu
              </span>
            )}
          </div>
        </div>

        {/* Pilar 4: Kualitas Layanan & Respon (Clean fallback: NO N/A) */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col justify-between h-full">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Efisiensi & Kepuasan</span>
            <span className="text-[10px] font-semibold text-slate-400">Target SLA</span>
          </div>
          <div className="grid grid-cols-3 gap-1 my-1.5 text-center">
            <div className="p-1 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-xs font-bold text-slate-900 block leading-tight">
                {kpis.responseCount < 1 ? '-' : `${kpis.avgResponseTime}h`}
              </span>
              <span className="text-[9px] text-slate-400 block">Respon (≤24h)</span>
            </div>
            <div className="p-1 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-xs font-bold text-slate-900 block leading-tight">
                {kpis.resolutionCount < 1 ? '-' : `${kpis.avgResolutionTime}h`}
              </span>
              <span className="text-[9px] text-slate-400 block">Resolusi (≤48h)</span>
            </div>
            <div className="p-1 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-xs font-bold text-slate-900 block leading-tight">
                {kpis.avgRating === 'N/A' ? '-' : `${kpis.avgRating} ★`}
              </span>
              <span className="text-[9px] text-slate-400 block">CSAT (1-5)</span>
            </div>
          </div>
          <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500">
            <span>Tindak Lanjut Saran: <strong className="text-slate-800 font-semibold">{kpis.doneKritikSaran}/{kpis.totalKritikSaran}</strong></span>
            <span className="font-semibold text-emerald-700">{kpis.kritikSaranFollowUpRate}% Tuntas</span>
          </div>
        </div>
      </div>

      {/* LINE CHART: Daily Trend of VOC Volume */}
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200/80 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-600" />
              {trendStats.periodTitle}
            </h3>
            <p className="text-[10px] text-slate-400 mt-0.5">{trendStats.periodSubtitle}</p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Pill Filter Buttons: 1D, 1W, 1M, 3M, 6M, YTD */}
            <div className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200/70 shadow-2xs">
              {(['1D', '1W', '1M', '3M', '6M', 'YTD'] as TrendPeriod[]).map((period) => {
                const isActive = trendPeriod === period;
                return (
                  <button
                    key={period}
                    type="button"
                    onClick={() => setTrendPeriod(period)}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-all ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                    }`}
                  >
                    {period}
                  </button>
                );
              })}
            </div>

            <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-md font-semibold border border-emerald-200/50 whitespace-nowrap">
              Total {trendStats.totalInPeriod} tiket
            </span>
          </div>
        </div>

        <div className="h-[200px] w-full">
          {filteredTickets.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">
              Tidak ada data dalam range filter saat ini
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendStats.data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                <XAxis 
                  dataKey="label" 
                  tickLine={false} 
                  axisLine={false} 
                  tick={{ fill: '#94A3B8', fontSize: 9 }} 
                  interval={trendStats.interval}
                />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: '#94A3B8', fontSize: 9 }} allowDecimals={false} />
                <ReChartsTooltip 
                  contentStyle={{ backgroundColor: '#1E293B', borderRadius: '12px', border: 'none', color: '#fff', fontSize: '11px' }} 
                  labelStyle={{ fontWeight: 'bold', fontSize: '10px', color: '#94A3B8' }}
                  itemStyle={{ fontSize: '11px', color: '#fff' }}
                  formatter={(value: any) => [`${value} Tiket`, 'Tiket Masuk']}
                  labelFormatter={(_label: string, payload: any) => {
                    if (payload && payload[0] && payload[0].payload && payload[0].payload.tooltipLabel) {
                      return payload[0].payload.tooltipLabel;
                    }
                    return _label;
                  }}
                />
                <Line 
                  type="monotone" 
                  dataKey="count" 
                  name="Tiket Baru" 
                  stroke="#059669" 
                  strokeWidth={2.5} 
                  dot={trendStats.data.length > 31 ? false : { r: 3, strokeWidth: 1 }} 
                  activeDot={{ r: 5 }} 
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* TWO CHARTS SIDE-BY-SIDE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {/* DONUT CHART: VOC berdasarkan Jenis */}
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              VOC Berdasarkan Jenis
            </h3>
            <span className="text-[11px] font-semibold text-slate-400">
              Total {totalVocTypeCount} Tiket
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center flex-1">
            {/* Donut Chart with Center KPI Total */}
            <div className="sm:col-span-6 h-[175px] relative flex items-center justify-center">
              {totalVocTypeCount === 0 ? (
                <div className="relative w-[130px] h-[130px] flex items-center justify-center">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="35" fill="none" stroke="#F1F5F9" strokeWidth="16" />
                  </svg>
                  <span className="absolute text-xs text-slate-400 font-medium italic text-center px-2">
                    Belum ada data
                  </span>
                </div>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={vocTypeStats}
                        innerRadius={50}
                        outerRadius={72}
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
                  {/* Centered KPI total badge */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-2xl font-black text-slate-800 tracking-tight leading-none">{totalVocTypeCount}</span>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-1">Total VOC</span>
                  </div>
                </>
              )}
            </div>

            {/* Clean, Sleek Legend List */}
            <div className="sm:col-span-6 space-y-2">
              {vocTypeStats.map((item, idx) => {
                const textColors = ['text-rose-600', 'text-emerald-600', 'text-amber-600', 'text-blue-600'];
                const bgDots = ['bg-rose-500', 'bg-emerald-500', 'bg-amber-500', 'bg-blue-500'];
                const borderLight = ['border-rose-100/70', 'border-emerald-100/70', 'border-amber-100/70', 'border-blue-100/70'];
                return (
                  <div key={item.name} className={`flex items-center justify-between p-2 rounded-lg bg-slate-50/70 border ${borderLight[idx]} transition-all`}>
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${bgDots[idx]}`} />
                      <span className="text-slate-700 text-xs font-semibold">{item.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`text-xs font-bold ${textColors[idx]}`}>{item.value}</span>
                      <span className="text-[10px] font-medium text-slate-400">({item.percentage}%)</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* BAR CHART: VOC per Cabang */}
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-emerald-600" />
              VOC per Cabang (Tertinggi)
            </h3>
            <span className="text-[11px] font-semibold text-slate-400">
              Top 5 Cabang
            </span>
          </div>
          
          <div className="h-[175px] w-full mt-1">
            {branchStats.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">
                Tidak ada data cabang
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={branchStats} margin={{ top: 14, right: 10, left: -25, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#64748B', fontSize: 10, fontWeight: 600 }} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fill: '#94A3B8', fontSize: 10 }} allowDecimals={false} />
                  <ReChartsTooltip 
                    cursor={{ fill: '#F8FAFC' }}
                    contentStyle={{ backgroundColor: '#1E293B', borderRadius: '10px', border: 'none', color: '#fff', fontSize: '11px' }}
                    itemStyle={{ fontSize: '11px', color: '#fff' }}
                  />
                  <Bar dataKey="value" name="Jumlah Tiket" fill="#10B981" radius={[4, 4, 0, 0]} barSize={22}>
                    <LabelList dataKey="value" position="top" fill="#475569" fontSize={10} fontWeight={700} offset={4} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* CARD: Distribusi VOC per Operation Lead */}
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200/80 shadow-xs space-y-3">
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
          <div className="py-8 text-center text-xs text-slate-400 italic">
            Tidak ada data Operation Lead dalam filter saat ini.
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <div style={{ height: `${Math.min(260, Math.max(100, operationLeadStats.length * 36))}px`, minWidth: '450px' }} className="w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={operationLeadStats}
                  margin={{ top: 6, right: 35, left: 10, bottom: 6 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#F1F5F9" />
                  <XAxis
                    type="number"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#94A3B8', fontSize: 10 }}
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
                  <Bar dataKey="count" name="Jumlah Tiket" fill="#6366F1" radius={[0, 4, 4, 0]} barSize={16}>
                    <LabelList dataKey="count" position="right" fill="#475569" fontSize={11} fontWeight={700} offset={8} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM SECTION: TOP CUSTOMER, TOP DRIVER, ACTIVE INCIDENTS */}
      {/* 1 & 2. TOP CUSTOMER & TOP DRIVER TERBANYAK KOMPLAIN (Sejajar 2 Kolom) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {/* 1. TOP CUSTOMER (Posisi Pertama, Kiri) */}
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <User className="w-4 h-4 text-emerald-600" />
              Top Customer (Semua Jenis VOC)
            </h3>
            <span className="text-[11px] font-semibold text-slate-400">
              5 Teratas
            </span>
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {topCustomers.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center italic">Tidak ada customer terdata saat ini.</p>
            ) : (
              topCustomers.map((item, idx) => {
                const maxCount = Math.max(...topCustomers.map(c => c.count), 1);
                const percent = Math.round((item.count / maxCount) * 100);
                return (
                  <div key={item.name} className="py-2.5 px-1.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 rounded-lg transition-colors group">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className={`w-5 h-5 flex items-center justify-center text-[10px] font-bold rounded-md shrink-0 ${
                        idx === 0 ? 'bg-emerald-600 text-white shadow-xs' :
                        idx === 1 ? 'bg-emerald-100 text-emerald-800 font-semibold' :
                        'bg-slate-100 text-slate-600 font-medium'
                      }`}>
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-semibold text-slate-800 truncate block" title={item.name}>
                            {item.name}
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                          <div
                            className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-100/80 px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap">
                      {item.count} <span className="text-[10px] font-medium text-emerald-600">Tiket</span>
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* 2. TOP DRIVER TERBANYAK KOMPLAIN (Posisi Kedua, Kanan) */}
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Truck className="w-4 h-4 text-rose-600" />
              Top Driver Terbanyak Komplain
            </h3>
            <span className="text-[11px] font-semibold text-slate-400">
              5 Teratas
            </span>
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {topDrivers.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center italic">Tidak ada driver dengan tiket Komplain saat ini.</p>
            ) : (
              topDrivers.map((item, idx) => {
                const maxCount = Math.max(...topDrivers.map(d => d.count), 1);
                const percent = Math.round((item.count / maxCount) * 100);
                return (
                  <div key={item.name} className="py-2.5 px-1.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 rounded-lg transition-colors group">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className={`w-5 h-5 flex items-center justify-center text-[10px] font-bold rounded-md shrink-0 ${
                        idx === 0 ? 'bg-rose-600 text-white shadow-xs' :
                        idx === 1 ? 'bg-rose-100 text-rose-800 font-semibold' :
                        'bg-slate-100 text-slate-600 font-medium'
                      }`}>
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-semibold text-slate-800 truncate block" title={item.name}>
                            {item.name}
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                          <div
                            className="bg-rose-500 h-full rounded-full transition-all duration-500"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-100/80 px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap">
                      {item.count} <span className="text-[10px] font-medium text-rose-600">Komplain</span>
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* 3. ACTIVE HIGH PRIORITY INCIDENTS (Posisi Ketiga, Paling Bawah, Full Width) */}
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            Active High Priority Incidents ({filteredTickets.filter(t => t.priority === 'HIGH' && (t.status || '').toUpperCase() !== 'DONE' && (t.status || '').toUpperCase() !== 'CLOSED').length})
          </h3>
          <span className="text-[11px] font-medium text-slate-400">
            Perlu Eskalasi Cepat
          </span>
        </div>
        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
          {filteredTickets.filter(t => t.priority === 'HIGH' && (t.status || '').toUpperCase() !== 'DONE' && (t.status || '').toUpperCase() !== 'CLOSED').length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center italic">Tidak ada insiden prioritas tinggi yang aktif saat ini.</p>
          ) : (
            filteredTickets
              .filter(t => t.priority === 'HIGH' && (t.status || '').toUpperCase() !== 'DONE' && (t.status || '').toUpperCase() !== 'CLOSED')
              .slice(0, 8)
              .map(t => (
                <div
                  key={t.voc_number}
                  onClick={() => onNavigate('detail', t.voc_number)}
                  className="p-3 bg-slate-50/70 hover:bg-slate-100/80 border border-slate-100 rounded-xl transition-all cursor-pointer flex justify-between items-center text-xs group"
                >
                  <div className="space-y-1 min-w-0 flex-1 pr-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-emerald-600 font-bold group-hover:underline text-xs">{t.voc_number}</span>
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
                      <span className="text-slate-800 font-semibold text-xs truncate max-w-[280px]">{t.customer}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Driver: <span className="font-medium text-slate-700">{t.driver_name || '-'}</span> • Cabang: <span className="font-medium text-slate-700">{t.branch || '-'}</span> • Diterima: {formatDate(t.received_date, true)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold border bg-rose-50 text-rose-700 border-rose-200/60">
                      {translatePriority(t.priority)}
                    </span>
                    <span className="text-[10px] bg-slate-200/80 border border-slate-300/40 px-2 py-0.5 rounded-full text-slate-600 font-semibold uppercase">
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


