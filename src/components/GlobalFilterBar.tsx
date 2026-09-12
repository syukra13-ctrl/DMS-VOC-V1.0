import React, { useMemo, useState, useEffect, useRef } from 'react';
import { Search, RotateCcw, User as UserIcon, MapPin, Briefcase, ChevronDown, SlidersHorizontal, Calendar } from 'lucide-react';
import { VOCTicket } from '../types.js';
import { translateStatus } from '../locales/id.js';

export interface GlobalFilterState {
  dateRange: { start: string; end: string };
  branch: string;
  customer: string;
  driver: string;
  priority: string;
  smartValue: string;
  status: string;
  assignedUser: string;
  vocType: string;
}

interface GlobalFilterBarProps {
  filters: GlobalFilterState;
  setFilters: React.Dispatch<React.SetStateAction<GlobalFilterState>>;
  search: string;
  setSearch: (val: string) => void;
  tickets: VOCTicket[];
  rightActions?: React.ReactNode;
}

export default function GlobalFilterBar({
  filters,
  setFilters,
  search,
  setSearch,
  tickets,
  rightActions
}: GlobalFilterBarProps) {
  const [localSearch, setLocalSearch] = useState(search);
  const [showMore, setShowMore] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Debounce local search input
  useEffect(() => {
    const handler = setTimeout(() => {
      setSearch(localSearch);
    }, 300);
    return () => clearTimeout(handler);
  }, [localSearch, setSearch]);

  // Sync if search changes externally (e.g. Reset)
  useEffect(() => {
    setLocalSearch(search);
  }, [search]);

  // Handle click outside to close "More Filters" popover
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setShowMore(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const dropdownOptions = useMemo(() => {
    const branches = new Set<string>();
    const customers = new Set<string>();
    const drivers = new Set<string>();
    const statuses = new Set<string>();
    const users = new Set<string>();

    tickets.forEach(t => {
      if (t.branch) branches.add(t.branch);
      if (t.customer) customers.add(t.customer);
      if (t.driver_name) drivers.add(t.driver_name);
      if (t.status) statuses.add(t.status);
      if (t.operation_lead) users.add(t.operation_lead);
    });

    return {
      branches: Array.from(branches).sort(),
      customers: Array.from(customers).sort(),
      drivers: Array.from(drivers).sort(),
      statuses: Array.from(statuses).sort(),
      users: Array.from(users).sort()
    };
  }, [tickets]);

  const handleReset = () => {
    setFilters({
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
    setLocalSearch('');
    setSearch('');
  };

  const updateFilter = (key: keyof GlobalFilterState, val: any) => {
    setFilters(prev => {
      const next = { ...prev, [key]: val };
      if (key === 'vocType') {
        if (prev.status === 'UNDER REVIEW' || prev.status === 'UNDER_REVIEW') {
          next.status = 'ALL';
        }
      }
      return next;
    });
  };

  const updateDateRange = (key: 'start' | 'end', val: string) => {
    setFilters(prev => ({
      ...prev,
      dateRange: { ...prev.dateRange, [key]: val }
    }));
  };

  // Count active extra filters to show count badge on "More Filters"
  const activeExtraCount = useMemo(() => {
    let count = 0;
    if (filters.dateRange.start) count++;
    if (filters.dateRange.end) count++;
    if (filters.driver !== 'ALL') count++;
    if (filters.smartValue !== 'ALL') count++;
    if (filters.assignedUser !== 'ALL') count++;
    return count;
  }, [filters]);

  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-xs font-sans text-xs">
      <div className="flex flex-wrap items-center gap-2 flex-1">
        {/* Compact Instant Search */}
        <div className="relative w-full sm:w-[260px] md:w-[280px]">
          <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-400">
            <Search className="w-3.5 h-3.5 text-slate-400/80" />
          </div>
          <input
            type="text"
            id="workspace-search-input"
            placeholder="Search VOC Number, Driver, Customer..."
            value={localSearch}
            onChange={e => setLocalSearch(e.target.value)}
            className="w-full pl-9 pr-8 py-1.5 bg-slate-50/60 hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-normal focus:outline-none focus:border-emerald-500 focus:bg-white focus:ring-1 focus:ring-emerald-500/20 transition-all text-slate-800 placeholder:text-slate-400"
          />
          {localSearch && (
            <button
              onClick={() => { setLocalSearch(''); setSearch(''); }}
              className="absolute inset-y-0 right-2.5 flex items-center text-[10px] font-semibold text-slate-400 hover:text-slate-600 transition-colors"
            >
              Clear
            </button>
          )}
        </div>

        {/* Primary Select Filters */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Jenis VOC */}
          <select
            value={filters.vocType || 'ALL'}
            onChange={e => updateFilter('vocType', e.target.value)}
            className="px-2 py-1.5 bg-slate-50/40 hover:bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-xs text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer min-w-[100px]"
          >
            <option value="ALL">Semua Jenis</option>
            <option value="Komplain">Komplain</option>
            <option value="Pujian">Pujian</option>
            <option value="Kritik">Kritik</option>
            <option value="Saran">Saran</option>
            <option value="KRITIK_SARAN">Kritik & Saran</option>
          </select>

          {/* Branch */}
          <select
            value={filters.branch}
            onChange={e => updateFilter('branch', e.target.value)}
            className="px-2 py-1.5 bg-slate-50/40 hover:bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-xs text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer min-w-[100px] max-w-[140px]"
          >
            <option value="ALL">Semua Cabang</option>
            {dropdownOptions.branches.map(b => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>

          {/* Customer */}
          <select
            value={filters.customer}
            onChange={e => updateFilter('customer', e.target.value)}
            className="px-2 py-1.5 bg-slate-50/40 hover:bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-xs text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer min-w-[110px] max-w-[160px] truncate"
          >
            <option value="ALL">Semua Pelanggan</option>
            {dropdownOptions.customers.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          {/* Priority */}
          <select
            value={filters.priority}
            onChange={e => updateFilter('priority', e.target.value)}
            className="px-2 py-1.5 bg-slate-50/40 hover:bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-xs text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
          >
            <option value="ALL">Semua Prioritas</option>
            <option value="HIGH">High (Prioritas Tinggi)</option>
            <option value="LOW">Low (Prioritas Normal)</option>
          </select>

          {/* Status */}
          <select
            value={filters.status}
            onChange={e => updateFilter('status', e.target.value)}
            className="px-2 py-1.5 bg-slate-50/40 hover:bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-xs text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
          >
            <option value="ALL">Semua Status</option>
            {dropdownOptions.statuses.map(s => (
              <option key={s} value={s}>{translateStatus(s)}</option>
            ))}
          </select>
        </div>

        {/* More Filters Toggle */}
        <div className="relative inline-block" ref={popoverRef}>
          <button
            onClick={() => setShowMore(!showMore)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
              showMore || activeExtraCount > 0
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>More Filters</span>
            {activeExtraCount > 0 && (
              <span className="bg-emerald-600 text-white rounded-full w-4 h-4 text-[9px] flex items-center justify-center font-bold">
                {activeExtraCount}
              </span>
            )}
            <ChevronDown className={`w-3 h-3 transition-transform ${showMore ? 'rotate-180' : ''}`} />
          </button>

          {/* Popover overlay */}
          {showMore && (
            <div className="absolute left-0 mt-1.5 w-72 bg-white rounded-xl border border-slate-200 shadow-lg z-30 p-4 space-y-3.5 animate-in fade-in duration-100">
              <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                <span className="font-bold text-slate-800">Secondary Filters</span>
                {activeExtraCount > 0 && (
                  <button
                    onClick={() => {
                      setFilters(prev => ({
                        ...prev,
                        dateRange: { start: '', end: '' },
                        driver: 'ALL',
                        smartValue: 'ALL',
                        assignedUser: 'ALL'
                      }));
                    }}
                    className="text-[10px] text-emerald-600 font-bold hover:underline"
                  >
                    Clear Subsection
                  </button>
                )}
              </div>

              {/* Date Range Start */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> Start Date
                </label>
                <input
                  type="date"
                  value={filters.dateRange.start}
                  onChange={e => updateDateRange('start', e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-normal focus:outline-none focus:border-emerald-500 text-slate-700"
                />
              </div>

              {/* Date Range End */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> End Date
                </label>
                <input
                  type="date"
                  value={filters.dateRange.end}
                  onChange={e => updateDateRange('end', e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-normal focus:outline-none focus:border-emerald-500 text-slate-700"
                />
              </div>

              {/* Driver */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  👤 Driver
                </label>
                <select
                  value={filters.driver}
                  onChange={e => updateFilter('driver', e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 cursor-pointer"
                >
                  <option value="ALL">All Drivers</option>
                  {dropdownOptions.drivers.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              {/* SMART Value */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  ⭐ SMART Value
                </label>
                <select
                  value={filters.smartValue}
                  onChange={e => updateFilter('smartValue', e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 cursor-pointer"
                >
                  <option value="ALL">All SMART</option>
                  <option value="Sehat">Sehat</option>
                  <option value="Melayani">Melayani</option>
                  <option value="Ahli">Ahli</option>
                  <option value="Rapi">Rapi</option>
                  <option value="Terpercaya">Terpercaya</option>
                </select>
              </div>

              {/* Assigned PIC */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <UserIcon className="w-3 h-3 text-slate-400" /> Assigned PIC
                </label>
                <select
                  value={filters.assignedUser}
                  onChange={e => updateFilter('assignedUser', e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 cursor-pointer"
                >
                  <option value="ALL">All PICs</option>
                  {dropdownOptions.users.map(u => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Reset Action & Right Utility Actions */}
      <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
        <button
          onClick={handleReset}
          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200/80 text-slate-600 hover:text-slate-800 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer border border-slate-200/60"
          title="Reset filter values"
        >
          <RotateCcw className="w-3 h-3 text-slate-500" />
          <span>Reset</span>
        </button>

        {rightActions && (
          <>
            <div className="h-4 w-[1px] bg-slate-200 hidden sm:block"></div>
            {rightActions}
          </>
        )}
      </div>
    </div>
  );
}
