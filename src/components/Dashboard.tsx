import React, { useMemo } from 'react';
import {
  LayoutGrid, AlertCircle, CheckCircle2, ShieldAlert, Clock, TrendingUp, HelpCircle,
  Truck, User, Activity, MapPin, ChevronRight, Circle, Loader2, BadgeCheck, Star
} from 'lucide-react';
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip as ReChartsTooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, LineChart, Line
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

    // Response time calculation
    let totalResponseMs = 0;
    let responseCount = 0;
    filteredTickets.forEach(t => {
      if (t.response_date) {
        const diff = new Date(t.response_date).getTime() - new Date(t.received_date).getTime();
        totalResponseMs += diff;
        responseCount++;
      }
    });
    const avgResponseTime = responseCount > 0 
      ? Math.round((totalResponseMs / (3600 * 1000 * responseCount)) * 10) / 10 
      : 0;

    // Resolution time calculation
    let totalResolutionMs = 0;
    let resolutionCount = 0;
    filteredTickets.forEach(t => {
      if (t.completion_date) {
        const diff = new Date(t.completion_date).getTime() - new Date(t.received_date).getTime();
        totalResolutionMs += diff;
        resolutionCount++;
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

    return {
      total,
      open,
      onProgress,
      complete,
      done,
      overSla,
      avgResponseTime,
      avgResolutionTime,
      avgRating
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
      // Normalize casing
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
      .slice(0, 8); // show top 8 branches for neat fit
  }, [filteredTickets]);

  // Compute top 5 drivers with 'Komplain' type
  const topDrivers = useMemo(() => {
    const counts: Record<string, { name: string; count: number; driver_id: string }> = {};
    filteredTickets.forEach(t => {
      const rawType = t.voc_type || 'Komplain';
      const isKomplain = rawType.toLowerCase() === 'komplain';
      if (isKomplain && t.driver_name && t.driver_name.trim() !== '' && t.driver_name !== 'N/A') {
        const name = t.driver_name.trim();
        if (!counts[name]) {
          counts[name] = { name, count: 0, driver_id: t.driver_id || 'N/A' };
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
    
    // Use maximum of today or the latest ticket date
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
    
    // Generate the last 30 days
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

    // Map tickets count per date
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

  const handleKpiClick = (statusFilterValue: string) => {
    if (statusFilterValue === 'ALL') {
      setFilters(prev => ({ ...prev, status: 'ALL', priority: 'ALL' }));
    } else if (statusFilterValue === 'OVER_SLA') {
      setFilters(prev => ({ ...prev, status: 'ALL' })); 
    } else {
      setFilters(prev => ({ ...prev, status: statusFilterValue }));
    }
    onNavigate('registry');
  };

  if (loading && tickets.length === 0) {
    return <SkeletonLoader type="dashboard" />;
  }

  // Color config for Donut Chart cells
  const PIE_COLORS = ['#EF4444', '#10B981', '#F59E0B', '#3B82F6'];

  return (
    <div className="space-y-6 font-sans">
      {/* Dashboard Top Intro Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <LayoutGrid className="w-5 h-5 text-emerald-600" />
            VOC Operational Dashboard
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Real-time metrics calculated from your synchronized memory. High-precision display of operational volumes.
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200/80 text-slate-700 rounded-xl border border-slate-200/50 text-xs font-semibold transition-all flex items-center gap-2 shrink-0 cursor-pointer"
        >
          <Clock className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Loading...' : t.buttons.refresh + ' Metrics'}
        </button>
      </div>

      {/* Primary KPI Grid (8 operational cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-4">
        {/* Card 1: Open */}
        <div
          onClick={() => handleKpiClick('Open')}
          className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-sm cursor-pointer hover:border-slate-400 group"
        >
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Open</span>
            <div className="p-2 bg-slate-100 text-slate-500 rounded-xl group-hover:bg-slate-200/80 transition-colors">
              <Circle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">{kpis.open}</span>
            <span className="text-[10px] text-slate-400 block mt-1 font-normal">Waiting to process</span>
          </div>
        </div>

        {/* Card 2: On Progress */}
        <div
          onClick={() => handleKpiClick('On Progress')}
          className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-sm cursor-pointer hover:border-amber-500/30 group"
        >
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">On Progress</span>
            <div className="p-2 bg-slate-100 text-slate-600 rounded-xl group-hover:bg-amber-50 group-hover:text-amber-600 transition-colors">
              <Loader2 className="w-4 h-4 group-hover:animate-spin" />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">{kpis.onProgress}</span>
            <span className="text-[10px] text-slate-400 block mt-1 font-normal">Investigation active</span>
          </div>
        </div>

        {/* Card 3: Complete */}
        <div
          onClick={() => handleKpiClick('Complete')}
          className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-sm cursor-pointer hover:border-blue-500/30 group"
        >
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Complete</span>
            <div className="p-2 bg-slate-100 text-slate-600 rounded-xl group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">{kpis.complete}</span>
            <span className="text-[10px] text-slate-400 block mt-1 font-normal">Awaiting review</span>
          </div>
        </div>

        {/* Card 4: Done */}
        <div
          onClick={() => handleKpiClick('Done')}
          className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-sm cursor-pointer hover:border-emerald-500/30 group"
        >
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Done</span>
            <div className="p-2 bg-slate-100 text-slate-600 rounded-xl group-hover:bg-emerald-50 group-hover:text-emerald-600 transition-colors">
              <BadgeCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">{kpis.done}</span>
            <span className="text-[10px] text-slate-400 block mt-1 font-normal">Resolved cases</span>
          </div>
        </div>

        {/* Card 5: Over SLA */}
        <div
          onClick={() => handleKpiClick('OVER_SLA')}
          className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-sm cursor-pointer hover:border-rose-500/30 group"
        >
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.status.overSla}</span>
            <div className="p-2 bg-slate-100 text-rose-600 rounded-xl group-hover:bg-rose-50 group-hover:text-rose-600 transition-colors">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-2xl font-bold text-rose-600 tracking-tight">{kpis.overSla}</span>
            <span className="text-[10px] text-slate-400 block mt-1 font-normal">Limit exceeded</span>
          </div>
        </div>

        {/* Card 6: Average Response */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-sm">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Avg Response Time</span>
            <div className="p-2 bg-slate-100 text-slate-600 rounded-xl">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">{kpis.avgResponseTime}h</span>
            <span className="text-[10px] text-slate-400 block mt-1 font-normal">First action</span>
          </div>
        </div>

        {/* Card 7: Average Resolution */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-sm">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Avg Resolution Time</span>
            <div className="p-2 bg-slate-100 text-slate-600 rounded-xl">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">{kpis.avgResolutionTime}h</span>
            <span className="text-[10px] text-slate-400 block mt-1 font-normal">Resolution time</span>
          </div>
        </div>

        {/* Card 8: Customer Satisfaction */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-sm group hover:border-amber-400">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Satisfaction</span>
            <div className="p-2 bg-slate-100 text-amber-500 rounded-xl group-hover:bg-amber-50 group-hover:text-amber-500 transition-colors">
              <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">
              {kpis.avgRating === 'N/A' ? 'N/A' : `${kpis.avgRating} / 5`}
            </span>
            <span className="text-[10px] text-slate-400 block mt-1 font-normal">Average CSAT rating</span>
          </div>
        </div>
      </div>

      {/* LINE CHART: Daily Trend of VOC Volume */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs">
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
        <div className="h-[220px] w-full">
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
        <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between">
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

          <div className="h-[180px] w-full flex items-center justify-center">
            {filteredTickets.length === 0 ? (
              <p className="text-xs text-slate-400 italic">Tidak ada data</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={vocTypeStats}
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={3}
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
        <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-3 mb-4">
              <MapPin className="w-4 h-4 text-emerald-600" />
              VOC per Cabang (Tertinggi)
            </h3>
          </div>
          
          <div className="h-[230px] w-full mt-2">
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

      {/* TOP DATA CARDS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Driver Kena Komplain */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs space-y-4">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-3">
            <Truck className="w-4 h-4 text-rose-600" />
            Top Driver Kena Komplain
          </h3>
          <div className="space-y-3">
            {topDrivers.length === 0 ? (
              <p className="text-xs text-slate-400 py-10 text-center italic">Tidak ada driver dengan tiket Komplain saat ini.</p>
            ) : (
              topDrivers.map((item, idx) => (
                <div key={item.name} className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-200/50 rounded-xl hover:bg-slate-100/50 transition-colors">
                  <div className="flex items-center gap-3">
                    <span className="w-6.5 h-6.5 flex items-center justify-center bg-rose-50 border border-rose-100 text-rose-600 text-xs font-bold rounded-lg">
                      #{idx + 1}
                    </span>
                    <div>
                      <span className="text-xs font-bold text-slate-800 block">{item.name}</span>
                      <span className="text-[10px] text-slate-400 block">Driver ID: {item.driver_id}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-extrabold text-rose-700 bg-rose-50 border border-rose-100 px-2.5 py-1 rounded-full">
                      {item.count} Komplain
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Top Customer (Semua Jenis VOC) */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs space-y-4">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-3">
            <User className="w-4 h-4 text-emerald-600" />
            Top Customer (Semua Jenis VOC)
          </h3>
          <div className="space-y-3">
            {topCustomers.length === 0 ? (
              <p className="text-xs text-slate-400 py-10 text-center italic">Tidak ada customer terdata saat ini.</p>
            ) : (
              topCustomers.map((item, idx) => (
                <div key={item.name} className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-200/50 rounded-xl hover:bg-slate-100/50 transition-colors">
                  <div className="flex items-center gap-3">
                    <span className="w-6.5 h-6.5 flex items-center justify-center bg-emerald-50 border border-emerald-100 text-emerald-600 text-xs font-bold rounded-lg">
                      #{idx + 1}
                    </span>
                    <span className="text-xs font-bold text-slate-800 block">{item.name}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-full">
                      {item.count} Tiket
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Secondary Fast Loading Grid list of Priority Items & Operator Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Critical Cases List */}
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs space-y-4">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-3">
            ⚠️ Active High Priority Incidents ({filteredTickets.filter(t => t.priority === 'HIGH' && (t.status || '').toUpperCase() !== 'DONE' && (t.status || '').toUpperCase() !== 'CLOSED').length})
          </h3>
          <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
            {filteredTickets.filter(t => t.priority === 'HIGH' && (t.status || '').toUpperCase() !== 'DONE' && (t.status || '').toUpperCase() !== 'CLOSED').length === 0 ? (
              <p className="text-xs text-slate-400 py-10 text-center italic">No active high-priority incidents.</p>
            ) : (
              filteredTickets
                .filter(t => t.priority === 'HIGH' && (t.status || '').toUpperCase() !== 'DONE' && (t.status || '').toUpperCase() !== 'CLOSED')
                .slice(0, 8)
                .map(t => (
                  <div
                    key={t.voc_number}
                    onClick={() => onNavigate('detail', t.voc_number)}
                    className="p-3.5 bg-slate-50 hover:bg-slate-100/80 border border-slate-200/60 rounded-xl transition-all cursor-pointer flex justify-between items-center text-xs group"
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

        {/* Helpful Resources Section (Slightly Simplified / Optimized Space) */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs space-y-4">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-3">
            <HelpCircle className="w-4 h-4 text-emerald-600" />
            Operator Guide
          </h3>
          <div className="space-y-4 text-xs text-slate-600 leading-relaxed font-normal">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/60">
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Standard SLA Commitment</span>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Tickets <span className="font-semibold text-blue-600">LOW</span> priority require <span className="font-semibold text-blue-600">Response in 24h & Resolution in 24h</span>. Tickets <span className="font-semibold text-rose-600">HIGH</span> priority require <span className="font-semibold text-rose-600">Response in 24h & Resolution in 48h</span>.
              </p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/60">
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">User Acceptance Testing (UAT)</span>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Certified for UAT readiness. This system maintains full database schema compatibility for <span className="font-semibold">VOC_HEADER</span> and progression logs.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

