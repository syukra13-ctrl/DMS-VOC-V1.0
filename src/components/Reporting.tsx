import React, { useState, useMemo } from 'react';
import {
  FileText, FileSpreadsheet, Printer, TrendingUp, MapPin, Award,
  CheckCircle2, Clock, Users, ChevronRight, Info, Filter
} from 'lucide-react';
import ExcelJS from 'exceljs';
import { VOCTicket } from '../types.js';
import { formatDateTimeWIB } from '../locales/id.js';

interface ReportingProps {
  tickets: VOCTicket[];
  filteredTickets: VOCTicket[];
  hasActiveFilters: boolean;
  onNavigate: (route: string, ticketNum?: string | null) => void;
  onShowToast: (msg: string, type: 'success' | 'error') => void;
}

type ReportType = 'monthly' | 'branch' | 'smart' | 'sla' | 'customer';

export default function Reporting({
  tickets,
  filteredTickets,
  hasActiveFilters,
  onNavigate,
  onShowToast
}: ReportingProps) {
  const [activeReport, setActiveReport] = useState<ReportType>('monthly');
  const [useFilteredData, setUseFilteredData] = useState(true);

  // Decide which dataset to use based on user selection and whether filters exist
  const activeDataset = useMemo(() => {
    return useFilteredData ? filteredTickets : tickets;
  }, [useFilteredData, filteredTickets, tickets]);

  // Compute Reports Data
  const reportsData = useMemo(() => {
    // 1. Monthly VOC Report
    const monthlyMap: Record<string, { month: string; total: number; open: number; closed: number; overSla: number }> = {};
    // 2. Branch Summary
    const branchMap: Record<string, { branch: string; total: number; open: number; closed: number; overSla: number; totalResTimeMs: number; resCount: number }> = {};
    // 3. SMART Value Summary
    const smartMap: Record<string, { value: string; total: number; open: number; closed: number; overSla: number }> = {
      Sehat: { value: '🟢 Sehat (Safety & Health)', total: 0, open: 0, closed: 0, overSla: 0 },
      Melayani: { value: '🔵 Melayani (Responsiveness)', total: 0, open: 0, closed: 0, overSla: 0 },
      Ahli: { value: '🟣 Ahli (Competence)', total: 0, open: 0, closed: 0, overSla: 0 },
      Rapi: { value: '🟠 Rapi (Cleanliness)', total: 0, open: 0, closed: 0, overSla: 0 },
      Terpercaya: { value: '🟡 Terpercaya (Trust)', total: 0, open: 0, closed: 0, overSla: 0 },
    };
    // 4. SLA Summary
    let totalMetResponse = 0;
    let totalOverResponse = 0;
    let totalMetResolution = 0;
    let totalOverResolution = 0;
    let sumResponseMs = 0;
    let responseCount = 0;
    let sumResolutionMs = 0;
    let resolutionCount = 0;
    // 5. Customer Summary
    const customerMap: Record<string, { customer: string; total: number; open: number; closed: number; overSla: number; totalRating: number; ratingCount: number }> = {};

    activeDataset.forEach(t => {
      const isClosed = (t.status || '').toUpperCase() === 'DONE' || (t.status || '').toUpperCase() === 'CLOSED' || t.status === 'Done';
      // Monthly Grouping
      const recDate = new Date(t.received_date);
      const year = isNaN(recDate.getTime()) ? new Date().getFullYear() : recDate.getFullYear();
      const monthNum = isNaN(recDate.getTime()) ? new Date().getMonth() : recDate.getMonth();
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
      const monthKey = `${year}-${monthNames[monthNum]}`;
      
      if (!monthlyMap[monthKey]) {
        monthlyMap[monthKey] = { month: monthKey, total: 0, open: 0, closed: 0, overSla: 0 };
      }
      monthlyMap[monthKey].total++;
      if (isClosed) monthlyMap[monthKey].closed++;
      else monthlyMap[monthKey].open++;
      if (t.responseSLAStatus === 'OVER_SLA' || t.resolutionSLAStatus === 'OVER_SLA') {
        monthlyMap[monthKey].overSla++;
      }

      // Branch Grouping
      const branchKey = t.branch || 'Tidak Diketahui';
      if (!branchMap[branchKey]) {
        branchMap[branchKey] = { branch: branchKey, total: 0, open: 0, closed: 0, overSla: 0, totalResTimeMs: 0, resCount: 0 };
      }
      branchMap[branchKey].total++;
      if (isClosed) {
        branchMap[branchKey].closed++;
        if (t.completion_date) {
          const resTime = new Date(t.completion_date).getTime() - new Date(t.received_date).getTime();
          branchMap[branchKey].totalResTimeMs += resTime;
          branchMap[branchKey].resCount++;
        }
      } else {
        branchMap[branchKey].open++;
      }
      if (t.responseSLAStatus === 'OVER_SLA' || t.resolutionSLAStatus === 'OVER_SLA') {
        branchMap[branchKey].overSla++;
      }

      // SMART Value Grouping
      const smartKey = t.smart_value;
      if (smartKey && smartMap[smartKey]) {
        smartMap[smartKey].total++;
        if (isClosed) smartMap[smartKey].closed++;
        else smartMap[smartKey].open++;
        if (t.responseSLAStatus === 'OVER_SLA' || t.resolutionSLAStatus === 'OVER_SLA') {
          smartMap[smartKey].overSla++;
        }
      }

      // SLA Summary calculations
      if (t.responseSLAStatus === 'MET') totalMetResponse++;
      else if (t.responseSLAStatus === 'OVER_SLA') totalOverResponse++;

      if (t.resolutionSLAStatus === 'MET') totalMetResolution++;
      else if (t.resolutionSLAStatus === 'OVER_SLA') totalOverResolution++;

      if (t.response_date) {
        const diff = new Date(t.response_date).getTime() - new Date(t.received_date).getTime();
        sumResponseMs += diff;
        responseCount++;
      }
      if (t.completion_date) {
        const diff = new Date(t.completion_date).getTime() - new Date(t.received_date).getTime();
        sumResolutionMs += diff;
        resolutionCount++;
      }

      // Customer Grouping
      const custKey = t.customer || 'Klien Tidak Diketahui';
      if (!customerMap[custKey]) {
        customerMap[custKey] = { customer: custKey, total: 0, open: 0, closed: 0, overSla: 0, totalRating: 0, ratingCount: 0 };
      }
      customerMap[custKey].total++;
      if (isClosed) customerMap[custKey].closed++;
      else customerMap[custKey].open++;
      if (t.responseSLAStatus === 'OVER_SLA' || t.resolutionSLAStatus === 'OVER_SLA') {
        customerMap[custKey].overSla++;
      }
      if (t.rating) {
        customerMap[custKey].totalRating += t.rating;
        customerMap[custKey].ratingCount++;
      }
    });

    const monthlyReport = Object.values(monthlyMap).sort((a, b) => a.month.localeCompare(b.month));
    const branchReport = Object.values(branchMap).sort((a, b) => b.total - a.total);
    const smartReport = Object.values(smartMap);
    const customerReport = Object.values(customerMap).sort((a, b) => b.total - a.total);

    const avgResponseTimeHrs = responseCount > 0 ? (sumResponseMs / (responseCount * 3600 * 1000)).toFixed(1) : '0';
    const avgResolutionTimeHrs = resolutionCount > 0 ? (sumResolutionMs / (resolutionCount * 3600 * 1000)).toFixed(1) : '0';

    return {
      monthlyReport,
      branchReport,
      smartReport,
      customerReport,
      slaOverall: {
        totalMetResponse,
        totalOverResponse,
        totalMetResolution,
        totalOverResolution,
        avgResponseTimeHrs,
        avgResolutionTimeHrs
      }
    };
  }, [activeDataset]);

  const handlePrint = () => {
    window.print();
  };

  const handleExportExcel = async () => {
    try {
      const workbook = new ExcelJS.Workbook();
      const sheetName = activeReport.charAt(0).toUpperCase() + activeReport.slice(1);
      const worksheet = workbook.addWorksheet(`Laporan ${sheetName}`);

      let headers: string[] = [];
      let rowsData: any[][] = [];

      if (activeReport === 'monthly') {
        headers = ['Periode Bulan', 'Total Kasus Diterima', 'Kasus Aktif (Open)', 'Kasus Selesai (Closed)', 'Pelanggaran SLA'];
        rowsData = reportsData.monthlyReport.map(r => [r.month, r.total, r.open, r.closed, r.overSla]);
      } else if (activeReport === 'branch') {
        headers = ['Kantor Cabang', 'Total Keluhan', 'Kasus Aktif', 'Selesai', 'Melanggar SLA', 'Rata-rata Waktu Resolusi (Jam)'];
        rowsData = reportsData.branchReport.map(r => [
          r.branch, r.total, r.open, r.closed, r.overSla,
          r.resCount > 0 ? Number((r.totalResTimeMs / (r.resCount * 3600 * 1000)).toFixed(1)) : 0
        ]);
      } else if (activeReport === 'smart') {
        headers = ['Pilar Nilai SMART', 'Total Kasus', 'Kasus Aktif', 'Kasus Selesai', 'Melanggar SLA'];
        rowsData = reportsData.smartReport.map(r => [r.value, r.total, r.open, r.closed, r.overSla]);
      } else if (activeReport === 'sla') {
        headers = ['Parameter Metrik SLA', 'Nilai Pengukuran'];
        rowsData = [
          ['Respons Memenuhi SLA (MET)', reportsData.slaOverall.totalMetResponse],
          ['Respons Melanggar SLA (OVER SLA)', reportsData.slaOverall.totalOverResponse],
          ['Rata-rata Durasi Respons (Jam)', Number(reportsData.slaOverall.avgResponseTimeHrs)],
          ['Resolusi Memenuhi SLA (MET)', reportsData.slaOverall.totalMetResolution],
          ['Resolusi Melanggar SLA (OVER SLA)', reportsData.slaOverall.totalOverResolution],
          ['Rata-rata Durasi Resolusi (Jam)', Number(reportsData.slaOverall.avgResolutionTimeHrs)]
        ];
      } else if (activeReport === 'customer') {
        headers = ['Akun Customer/Klien', 'Total Insiden', 'Kasus Aktif', 'Kasus Selesai', 'Melanggar SLA', 'Rata-rata Rating CSAT (1-5)'];
        rowsData = reportsData.customerReport.map(r => [
          r.customer, r.total, r.open, r.closed, r.overSla,
          r.ratingCount > 0 ? Number((r.totalRating / r.ratingCount).toFixed(1)) : 'Tertunda'
        ]);
      }

      // Add Header Row
      const headerRow = worksheet.addRow(headers);
      headerRow.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFF' } };
      headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1E293B' } };
      headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
      headerRow.height = 24;

      // Add Data Rows
      rowsData.forEach(rowData => {
        const row = worksheet.addRow(rowData);
        row.font = { name: 'Arial', size: 10 };
        row.alignment = { vertical: 'middle', horizontal: 'left' };
      });

      // Auto-fit Column Widths
      worksheet.columns.forEach((column, i) => {
        let maxLen = headers[i] ? headers[i].length : 12;
        rowsData.forEach(r => {
          const val = r[i] !== undefined && r[i] !== null ? String(r[i]) : '';
          if (val.length > maxLen) maxLen = val.length;
        });
        column.width = Math.min(Math.max(maxLen + 4, 15), 50);
      });

      // Export file
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `LAPORAN_${activeReport.toUpperCase()}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      anchor.click();
      window.URL.revokeObjectURL(url);

      onShowToast(`Laporan ${activeReport.toUpperCase()} berhasil diekspor ke Excel (.xlsx).`, 'success');
    } catch (err: any) {
      console.error('Export Excel Error:', err);
      onShowToast('Gagal mengekspor laporan ke Excel.', 'error');
    }
  };

  const handleExportCSV = () => {
    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += `DUTA MITRA SOLUSINDO LAPORAN OPERASIONAL - RINGKASAN ${activeReport.toUpperCase()}\r\n`;
    csvContent += `Dibuat Pada,${formatDateTimeWIB(new Date())}\r\n`;
    csvContent += `Memakai Filter Aktif,${useFilteredData ? 'YA' : 'TIDAK'}\r\n`;
    csvContent += `Jumlah Data Evaluasi,${activeDataset.length}\r\n\r\n`;

    if (activeReport === 'monthly') {
      csvContent += "Periode Bulan,Total Kasus Diterima,Kasus Aktif (Open),Kasus Selesai (Closed),Pelanggaran SLA\r\n";
      reportsData.monthlyReport.forEach(r => {
        csvContent += `${r.month},${r.total},${r.open},${r.closed},${r.overSla}\r\n`;
      });
    } else if (activeReport === 'branch') {
      csvContent += "Kantor Cabang,Total Keluhan,Kasus Aktif,Selesai,Melanggar SLA,Rata-rata Waktu Resolusi (Jam)\r\n";
      reportsData.branchReport.forEach(r => {
        const avg = r.resCount > 0 ? (r.totalResTimeMs / (r.resCount * 3600 * 1000)).toFixed(1) : '0';
        csvContent += `${r.branch},${r.total},${r.open},${r.closed},${r.overSla},${avg}\r\n`;
      });
    } else if (activeReport === 'smart') {
      csvContent += "Pilar Nilai SMART,Total Kasus,Kasus Aktif,Kasus Selesai,Melanggar SLA\r\n";
      reportsData.smartReport.forEach(r => {
        csvContent += `${r.value},${r.total},${r.open},${r.closed},${r.overSla}\r\n`;
      });
    } else if (activeReport === 'sla') {
      csvContent += "Parameter Metrik SLA,Nilai Pengukuran\r\n";
      csvContent += `Respons Memenuhi SLA (MET),${reportsData.slaOverall.totalMetResponse}\r\n`;
      csvContent += `Respons Melanggar SLA (OVER SLA),${reportsData.slaOverall.totalOverResponse}\r\n`;
      csvContent += `Rata-rata Durasi Respons,${reportsData.slaOverall.avgResponseTimeHrs} Jam\r\n`;
      csvContent += `Resolusi Memenuhi SLA (MET),${reportsData.slaOverall.totalMetResolution}\r\n`;
      csvContent += `Resolusi Melanggar SLA (OVER SLA),${reportsData.slaOverall.totalOverResolution}\r\n`;
      csvContent += `Rata-rata Durasi Resolusi,${reportsData.slaOverall.avgResolutionTimeHrs} Jam\r\n`;
    } else if (activeReport === 'customer') {
      csvContent += "Akun Customer/Klien,Total Insiden,Kasus Aktif,Kasus Selesai,Melanggar SLA,Rata-rata Rating CSAT (1-5 Bintang)\r\n";
      reportsData.customerReport.forEach(r => {
        const avgRating = r.ratingCount > 0 ? (r.totalRating / r.ratingCount).toFixed(1) : 'Tertunda';
        csvContent += `"${r.customer}",${r.total},${r.open},${r.closed},${r.overSla},${avgRating}\r\n`;
      });
    }

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `DUTA_MITRA_SOLUSINDO_Laporan_${activeReport}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onShowToast(`Laporan ${activeReport.toUpperCase()} berhasil diekspor ke CSV.`, 'success');
  };

  return (
    <div className="space-y-6 font-sans print:bg-white print:p-0 print:space-y-4">
      {/* Print Friendly CSS overrides */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #print-report, #print-report * {
            visibility: visible;
          }
          #print-report {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: white;
            color: black;
            padding: 0 !important;
            margin: 0 !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Header Controls */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-2xl border border-slate-100 shadow-xs no-print">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-600 animate-pulse" />
            Laporan Operasional Care
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Hasilkan ringkasan laporan harian, bulanan, dan wilayah berdasarkan database VOC PostgreSQL secara langsung.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {hasActiveFilters && (
            <button
              onClick={() => setUseFilteredData(!useFilteredData)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                useFilteredData
                  ? 'bg-blue-50 text-blue-700 border-blue-100'
                  : 'bg-slate-50 text-slate-500 border-slate-200'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              Pertahankan filter aktif: <span className="font-black underline">{useFilteredData ? 'YA' : 'TIDAK'}</span>
            </button>
          )}

          <button
            onClick={handlePrint}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-100 flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Laporan
          </button>

          <button
            onClick={handlePrint}
            className="px-4 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl border border-slate-200 text-xs font-bold transition-all flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-rose-500" />
            Ekspor PDF
          </button>

          <button
            onClick={handleExportExcel}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-100 flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-white" />
            Ekspor Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* Report Switcher Tabs */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 no-print">
        {[
          { id: 'monthly', label: 'Laporan Bulanan VOC', desc: 'Pengelompokan per periode', icon: TrendingUp },
          { id: 'branch', label: 'Ringkasan Cabang', desc: 'Operasional wilayah', icon: MapPin },
          { id: 'smart', label: 'Ringkasan Nilai SMART', desc: 'Pilar nilai layanan SPI', icon: Award },
          { id: 'sla', label: 'Kinerja Ketepatan SLA', desc: 'Sesuai atau melanggar SLA', icon: Clock },
          { id: 'customer', label: 'Ringkasan Customer', desc: 'Komplain & Nilai CSAT', icon: Users }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveReport(tab.id as ReportType)}
            className={`p-4 rounded-xl border text-left transition-all flex flex-col justify-between h-24 ${
              activeReport === tab.id
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-100'
                : 'bg-white text-slate-500 border-slate-100 hover:bg-slate-50 hover:text-slate-800'
            }`}
          >
            <div className="flex justify-between items-center w-full">
              <tab.icon className={`w-4 h-4 ${activeReport === tab.id ? 'text-white' : 'text-slate-400'}`} />
              <ChevronRight className="w-3.5 h-3.5 opacity-40" />
            </div>
            <div>
              <span className="text-xs font-black block leading-tight">{tab.label}</span>
              <span className={`text-[9px] block mt-0.5 ${activeReport === tab.id ? 'text-indigo-100 font-semibold' : 'text-slate-400'}`}>{tab.desc}</span>
            </div>
          </button>
        ))}
      </div>

      {/* Main Report View Canvas */}
      <div id="print-report" className="bg-white p-6 md:p-8 rounded-3xl border border-slate-100 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start gap-4 border-b border-slate-100 pb-5">
          <div>
            <span className="text-[10px] font-bold text-indigo-600 block uppercase tracking-wider">
              {useFilteredData && hasActiveFilters ? 'TAMPILAN FILTER AKTIF' : 'SEMUA DATA REGISTRI'}
            </span>
            <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">
              {activeReport === 'monthly' && 'Laporan Volume & Asupan Bulanan VOC'}
              {activeReport === 'branch' && 'Laporan Operasional Cabang Wilayah'}
              {activeReport === 'smart' && 'Ringkasan Kinerja Nilai SMART DUTA MITRA SOLUSINDO'}
              {activeReport === 'sla' && 'Log Kepatuhan SLA & Durasi Layanan Terukur'}
              {activeReport === 'customer' && 'Log Insiden & Kepuasan Customer (CSAT)'}
            </h3>
            <p className="text-xs text-slate-400 mt-1 font-semibold uppercase">
              Catatan Dievaluasi: <span className="text-slate-800 font-black">{activeDataset.length} Kasus</span>
            </p>
          </div>
          <div className="px-3.5 py-1.5 bg-slate-50 border rounded-xl text-[10px] font-mono text-slate-500 text-right">
            Dibuat Pada: {formatDateTimeWIB(new Date())}
          </div>
        </div>

        {/* Report Description notice */}
        <div className="p-4 bg-slate-50 rounded-xl border border-slate-150 flex items-start gap-2.5 text-xs text-slate-600">
          <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
          <div>
            {activeReport === 'monthly' && 'Rincian bulanan ini mengelompokkan data asupan VOC historis, kasus aktif, keluhan yang diselesaikan, dan jumlah pelanggaran SLA untuk mengevaluasi permintaan operasional dari waktu ke waktu.'}
            {activeReport === 'branch' && 'Metrik cabang melacak volume pengiriman wilayah, beban kerja aktif vs selesai, dan kecepatan resolusi rata-rata. Sangat penting untuk perencanaan staf operasional.'}
            {activeReport === 'smart' && 'Analisis pilar nilai layanan utama (Sehat, Melayani, Ahli, Rapi, Terpercaya), mengukur tingkat kepatuhan nilai, jumlah pelanggaran, dan statistik resolusi di seluruh kontrak aktif.'}
            {activeReport === 'sla' && 'Audit log kepatuhan SLA customer DUTA MITRA SOLUSINDO secara keseluruhan. Menyajikan durasi rata-rata respons pertama dan durasi resolusi akhir berdasarkan parameter prioritas.'}
            {activeReport === 'customer' && 'Catatan akun tingkat klien individu yang melacak total keluhan yang diajukan, investigasi aktif, pelanggaran SLA, dan nilai kepuasan layanan customer (CSAT).'}
          </div>
        </div>

        {/* Dynamic Tables rendering */}
        <div className="overflow-x-auto">
          {activeReport === 'monthly' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-4.5">Periode Bulan</th>
                  <th className="px-4 py-4.5 text-center">Total Kasus Diterima</th>
                  <th className="px-4 py-4.5 text-center">Kasus Aktif (Open)</th>
                  <th className="px-4 py-4.5 text-center">Kasus Selesai (Closed)</th>
                  <th className="px-4 py-4.5 text-center">Pelanggaran SLA</th>
                  <th className="px-5 py-4.5 text-center">Tingkat Resolusi %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 font-semibold">
                {reportsData.monthlyReport.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">Tidak ada kasus yang terdaftar untuk periode ini.</td>
                  </tr>
                ) : (
                  reportsData.monthlyReport.map(r => {
                    const pct = r.total > 0 ? Math.round((r.closed / r.total) * 100) : 100;
                    return (
                      <tr key={r.month} className="hover:bg-slate-50/30">
                        <td className="px-5 py-3.5 font-bold text-slate-800">{r.month}</td>
                        <td className="px-4 py-3.5 text-center font-mono text-sm">{r.total}</td>
                        <td className="px-4 py-3.5 text-center text-amber-600">{r.open}</td>
                        <td className="px-4 py-3.5 text-center text-emerald-600">{r.closed}</td>
                        <td className="px-4 py-3.5 text-center text-rose-600">{r.overSla}</td>
                        <td className="px-5 py-3.5 text-center">
                          <span className={`px-2 py-0.5 rounded font-mono ${pct >= 75 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                            {pct}%
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {activeReport === 'branch' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-4.5 font-bold">Nama Kantor Cabang</th>
                  <th className="px-4 py-4.5 text-center">Total Volume</th>
                  <th className="px-4 py-4.5 text-center">Kasus Aktif</th>
                  <th className="px-4 py-4.5 text-center">Selesai (Closed)</th>
                  <th className="px-4 py-4.5 text-center">Melanggar SLA</th>
                  <th className="px-5 py-4.5 text-center">Rata-rata Resolusi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 font-semibold">
                {reportsData.branchReport.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">Tidak ada data operasional cabang yang tercatat.</td>
                  </tr>
                ) : (
                  reportsData.branchReport.map(r => {
                    const avg = r.resCount > 0 ? (r.totalResTimeMs / (r.resCount * 3600 * 1000)).toFixed(1) : '0';
                    return (
                      <tr key={r.branch} className="hover:bg-slate-50/30">
                        <td className="px-5 py-3.5 font-bold text-slate-800 flex items-center gap-1.5">
                          📍 {r.branch}
                        </td>
                        <td className="px-4 py-3.5 text-center font-mono text-sm">{r.total}</td>
                        <td className="px-4 py-3.5 text-center text-amber-600">{r.open}</td>
                        <td className="px-4 py-3.5 text-center text-emerald-600">{r.closed}</td>
                        <td className="px-4 py-3.5 text-center text-rose-600">{r.overSla}</td>
                        <td className="px-5 py-3.5 text-center font-mono text-slate-600">{avg} Jam</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {activeReport === 'smart' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-4.5">Pilar Utama Nilai SMART</th>
                  <th className="px-4 py-4.5 text-center">Keluhan Terkait</th>
                  <th className="px-4 py-4.5 text-center">Kasus Aktif</th>
                  <th className="px-4 py-4.5 text-center">Kasus Selesai</th>
                  <th className="px-5 py-4.5 text-center">Melanggar SLA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 font-semibold">
                {reportsData.smartReport.map(r => (
                  <tr key={r.value} className="hover:bg-slate-50/30">
                    <td className="px-5 py-3.5 font-bold text-slate-800">{r.value}</td>
                    <td className="px-4 py-3.5 text-center font-mono text-sm">{r.total}</td>
                    <td className="px-4 py-3.5 text-center text-amber-600">{r.open}</td>
                    <td className="px-4 py-3.5 text-center text-emerald-600">{r.closed}</td>
                    <td className="px-5 py-3.5 text-center text-rose-600">{r.overSla}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeReport === 'sla' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-4">
              {/* Response SLA Panel */}
              <div className="bg-slate-50/60 p-5 rounded-2xl border border-slate-100 space-y-4">
                <h4 className="text-xs font-black text-slate-500 uppercase tracking-widest border-b border-slate-150 pb-2">
                  Analisis SLA Respons Pertama
                </h4>
                <div className="space-y-3.5 text-xs font-bold text-slate-600">
                  <div className="flex justify-between items-center bg-white p-3 rounded-xl border border-slate-100">
                    <span>Respons Memenuhi SLA (MET)</span>
                    <span className="text-emerald-600 font-mono text-sm font-black">{reportsData.slaOverall.totalMetResponse} Kasus</span>
                  </div>
                  <div className="flex justify-between items-center bg-white p-3 rounded-xl border border-slate-100">
                    <span>Respons Melanggar SLA (OVER SLA)</span>
                    <span className="text-rose-600 font-mono text-sm font-black">{reportsData.slaOverall.totalOverResponse} Kasus</span>
                  </div>
                  <div className="flex justify-between items-center bg-white p-3 rounded-xl border border-slate-100">
                    <span>Rata-rata Durasi Respons</span>
                    <span className="text-blue-600 font-mono text-sm font-black">{reportsData.slaOverall.avgResponseTimeHrs} Jam</span>
                  </div>
                </div>
              </div>

              {/* Resolution SLA Panel */}
              <div className="bg-slate-50/60 p-5 rounded-2xl border border-slate-100 space-y-4">
                <h4 className="text-xs font-black text-slate-500 uppercase tracking-widest border-b border-slate-150 pb-2">
                  Analisis SLA Resolusi Akhir
                </h4>
                <div className="space-y-3.5 text-xs font-bold text-slate-600">
                  <div className="flex justify-between items-center bg-white p-3 rounded-xl border border-slate-100">
                    <span>Resolusi Memenuhi SLA (MET)</span>
                    <span className="text-emerald-600 font-mono text-sm font-black">{reportsData.slaOverall.totalMetResolution} Kasus</span>
                  </div>
                  <div className="flex justify-between items-center bg-white p-3 rounded-xl border border-slate-100">
                    <span>Resolusi Melanggar SLA (OVER SLA)</span>
                    <span className="text-rose-600 font-mono text-sm font-black">{reportsData.slaOverall.totalOverResolution} Kasus</span>
                  </div>
                  <div className="flex justify-between items-center bg-white p-3 rounded-xl border border-slate-100">
                    <span>Rata-rata Durasi Resolusi</span>
                    <span className="text-blue-600 font-mono text-sm font-black">{reportsData.slaOverall.avgResolutionTimeHrs} Jam</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeReport === 'customer' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-4.5 font-bold">Nama Akun Customer / Klien</th>
                  <th className="px-4 py-4.5 text-center">Total Insiden</th>
                  <th className="px-4 py-4.5 text-center">Kasus Aktif</th>
                  <th className="px-4 py-4.5 text-center">Selesai (Closed)</th>
                  <th className="px-4 py-4.5 text-center">Melanggar SLA</th>
                  <th className="px-5 py-4.5 text-center">Kepuasan Customer CSAT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 font-semibold">
                {reportsData.customerReport.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">Tidak ada kasus customer yang terdaftar.</td>
                  </tr>
                ) : (
                  reportsData.customerReport.map(r => {
                    const avgRating = r.ratingCount > 0 ? (r.totalRating / r.ratingCount).toFixed(1) : 'Pending';
                    return (
                      <tr key={r.customer} className="hover:bg-slate-50/30">
                        <td className="px-5 py-3.5 font-bold text-slate-800">{r.customer}</td>
                        <td className="px-4 py-3.5 text-center font-mono text-sm">{r.total}</td>
                        <td className="px-4 py-3.5 text-center text-amber-600">{r.open}</td>
                        <td className="px-4 py-3.5 text-center text-emerald-600">{r.closed}</td>
                        <td className="px-4 py-3.5 text-center text-rose-600">{r.overSla}</td>
                        <td className="px-5 py-3.5 text-center">
                          {avgRating === 'Pending' ? (
                            <span className="text-slate-400 font-normal italic">Menunggu Masukan</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded font-mono font-black bg-pink-50 text-pink-700 border border-pink-100">
                              ⭐ {avgRating} / 5
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
