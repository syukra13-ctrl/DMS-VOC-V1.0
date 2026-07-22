import React from 'react';

interface SkeletonProps {
  type: 'dashboard' | 'table' | 'detail' | 'master';
}

export function SkeletonLoader({ type }: SkeletonProps) {
  if (type === 'dashboard') {
    return (
      <div className="space-y-6 animate-pulse">
        {/* Intro bar skeleton */}
        <div className="bg-slate-100 h-20 rounded-2xl border border-slate-200/40" />

        {/* 7 KPI Cards skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="bg-slate-100 p-5 rounded-2xl border border-slate-200/40 h-28 flex flex-col justify-between" />
          ))}
        </div>

        {/* 2 columns split skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-slate-100 rounded-2xl border border-slate-200/40 h-80" />
          <div className="bg-slate-100 rounded-2xl border border-slate-200/40 h-80" />
        </div>
      </div>
    );
  }

  if (type === 'table') {
    return (
      <div className="space-y-4 animate-pulse w-full">
        {/* Search header / filters */}
        <div className="flex justify-between items-center bg-slate-50 p-4 rounded-xl h-14" />
        
        {/* Mock table rows */}
        <div className="bg-white border border-slate-100 rounded-2xl overflow-hidden divide-y divide-slate-100">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="p-4 flex items-center justify-between space-x-4">
              <div className="flex items-center space-x-3 w-1/3">
                <div className="w-8 h-8 rounded-full bg-slate-100 shrink-0" />
                <div className="h-4 bg-slate-100 rounded w-24" />
              </div>
              <div className="h-4 bg-slate-100 rounded w-1/4" />
              <div className="h-4 bg-slate-100 rounded w-12" />
              <div className="h-7 bg-slate-100 rounded-full w-20 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === 'master') {
    return (
      <div className="space-y-4 animate-pulse">
        {/* Toolbar */}
        <div className="bg-slate-100 h-16 rounded-xl border border-slate-200/40" />
        
        {/* Master Table Structure */}
        <div className="bg-white rounded-2xl border border-slate-200/40 divide-y divide-slate-100">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="p-4 flex justify-between items-center">
              <div className="space-y-2">
                <div className="h-3 bg-slate-100 rounded w-32" />
                <div className="h-2 bg-slate-100 rounded w-20" />
              </div>
              <div className="h-7 bg-slate-100 rounded-full w-14" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === 'detail') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-pulse">
        {/* Left column (ticket info) */}
        <div className="lg:col-span-2 bg-slate-50 p-6 rounded-2xl border border-slate-200/40 space-y-6 h-[450px]">
          <div className="h-6 bg-slate-100 rounded w-1/3" />
          <div className="space-y-3">
            <div className="h-3 bg-slate-100 rounded w-full" />
            <div className="h-3 bg-slate-100 rounded w-5/6" />
            <div className="h-3 bg-slate-100 rounded w-4/6" />
          </div>
          <div className="grid grid-cols-2 gap-4 pt-4">
            <div className="h-10 bg-slate-100 rounded" />
            <div className="h-10 bg-slate-100 rounded" />
          </div>
        </div>

        {/* Right column (sidebar stats/status) */}
        <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200/40 space-y-6 h-[450px]">
          <div className="h-6 bg-slate-100 rounded w-1/2" />
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex justify-between items-center border-b border-slate-100 pb-2">
                <div className="h-3 bg-slate-100 rounded w-16" />
                <div className="h-3 bg-slate-100 rounded w-24" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
