import React, { useState, useMemo } from 'react';
import {
  FileText, FileSpreadsheet, Printer, TrendingUp, MapPin, Award,
  CheckCircle2, Clock, Users, ChevronRight, Info, Filter,
  AlertTriangle, ShieldCheck, Star, Building2, Calendar, Layers,
  BarChart3, Check, CheckCircle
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

interface ReportTabConfig {
  id: ReportType;
  label: string;
  icon: React.ElementType;
  title: string;
  desc: string;
  docCode: string;
}

const REPORT_TABS: ReportTabConfig[] = [
  {
    id: 'monthly',
    label: 'Rekap Bulanan',
    icon: TrendingUp,
    title: 'Laporan Rekapitulasi Bulanan Volume VOC',
    desc: 'Pemetaan tren asupan tiket, distribusi status penyelesaian, dan histori bulanan.',
    docCode: 'DMS-RPT-VOC-MTH'
  },
  {
    id: 'branch',
    label: 'Kinerja Cabang',
    icon: MapPin,
    title: 'Laporan Kinerja Operasional Kantor Cabang',
    desc: 'Beban penanganan wilayah, kecepatan resolusi rata-rata, dan efektivitas tim operasional.',
    docCode: 'DMS-RPT-VOC-BCH'
  },
  {
    id: 'smart',
    label: 'Pilar SMART',
    icon: Award,
    title: 'Audit Kepatuhan 5 Pilar Nilai Layanan SMART',
    desc: 'Pemantauan kepatuhan nilai layanan SPI: Sehat, Melayani, Ahli, Rapi, dan Terpercaya.',
    docCode: 'DMS-RPT-VOC-SMR'
  },
  {
    id: 'sla',
    label: 'Audit SLA',
    icon: Clock,
    title: 'Laporan Audit Kepatuhan Service Level Agreement (SLA)',
    desc: 'Evaluasi komprehensif kepatuhan waktu respon pertama dan durasi penyelesaian akhir tiket.',
    docCode: 'DMS-RPT-VOC-SLA'
  },
  {
    id: 'customer',
    label: 'Customer & CSAT',
    icon: Users,
    title: 'Laporan Insiden Akun Customer & Indeks Kepuasan (CSAT)',
    desc: 'Sebaran keluhan per entitas klien dan skor penilaian kepuasan layanan pelanggan.',
    docCode: 'DMS-RPT-VOC-CST'
  },
];

export default function Reporting({
  tickets,
  filteredTickets,
  hasActiveFilters,
  onNavigate,
  onShowToast
}: ReportingProps) {
  const [activeReport, setActiveReport] = useState<ReportType>('monthly');
  const [useFilteredData, setUseFilteredData] = useState(true);

  // Active report metadata config
  const activeReportTab = useMemo(() => {
    return REPORT_TABS.find(t => t.id === activeReport) || REPORT_TABS[0];
  }, [activeReport]);

  // Decide which dataset to use based on user selection and whether filters exist
  const activeDataset = useMemo(() => {
    return useFilteredData && hasActiveFilters ? filteredTickets : tickets;
  }, [useFilteredData, hasActiveFilters, filteredTickets, tickets]);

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

  // Overall dataset summary calculation
  const summary = useMemo(() => {
    const totalCases = activeDataset.length;
    let totalClosed = 0;
    let totalOpen = 0;
    let totalOverSla = 0;

    activeDataset.forEach(t => {
      const isClosed = (t.status || '').toUpperCase() === 'DONE' || (t.status || '').toUpperCase() === 'CLOSED' || t.status === 'Done';
      if (isClosed) totalClosed++;
      else totalOpen++;
      if (t.responseSLAStatus === 'OVER_SLA' || t.resolutionSLAStatus === 'OVER_SLA') {
        totalOverSla++;
      }
    });

    const resolutionRate = totalCases > 0 ? Math.round((totalClosed / totalCases) * 100) : 100;
    const slaComplianceRate = totalCases > 0 ? Math.round(((totalCases - totalOverSla) / totalCases) * 100) : 100;

    return {
      totalCases,
      totalClosed,
      totalOpen,
      totalOverSla,
      resolutionRate,
      slaComplianceRate
    };
  }, [activeDataset]);

  // Dynamic 4-KPI Executive Summary Strip
  const kpiCards = useMemo(() => {
    if (activeReport === 'monthly') {
      return [
        {
          label: 'Total Kasus Periode',
          value: `${summary.totalCases} Kasus`,
          sub: 'Total volume asupan registri',
          icon: TrendingUp,
          iconColor: 'text-blue-600',
          badge: `${reportsData.monthlyReport.length} Periode Bulan`
        },
        {
          label: 'Tingkat Resolusi',
          value: `${summary.resolutionRate}%`,
          sub: `${summary.totalClosed} dari ${summary.totalCases} kasus selesai`,
          icon: CheckCircle2,
          iconColor: 'text-emerald-600',
          badge: summary.resolutionRate >= 80 ? 'Status Optimal' : 'Perlu Atensi'
        },
        {
          label: 'Kasus Dalam Proses',
          value: `${summary.totalOpen} Kasus`,
          sub: 'Memerlukan tindak lanjut',
          icon: Clock,
          iconColor: 'text-amber-600',
          badge: summary.totalOpen > 0 ? 'Aktif' : 'Tuntas Sempurna'
        },
        {
          label: 'Pelanggaran SLA',
          value: `${summary.totalOverSla} Kasus`,
          sub: `Tingkat kepatuhan SLA ${summary.slaComplianceRate}%`,
          icon: AlertTriangle,
          iconColor: summary.totalOverSla === 0 ? 'text-emerald-600' : 'text-rose-600',
          badge: summary.totalOverSla === 0 ? 'Bebas Pelanggaran' : 'Melebihi Batas'
        }
      ];
    } else if (activeReport === 'branch') {
      const topBranch = reportsData.branchReport[0];
      return [
        {
          label: 'Kantor Cabang Aktif',
          value: `${reportsData.branchReport.length} Wilayah`,
          sub: 'Cabang dengan penanganan VOC',
          icon: MapPin,
          iconColor: 'text-indigo-600',
          badge: 'Cakupan Nasional'
        },
        {
          label: 'Volume Tertinggi',
          value: topBranch ? topBranch.branch : '-',
          sub: topBranch ? `${topBranch.total} kasus (${topBranch.open} aktif)` : '-',
          icon: Building2,
          iconColor: 'text-amber-600',
          badge: 'Beban Kerja Utama'
        },
        {
          label: 'Total Kasus Ditutup',
          value: `${summary.totalClosed} Kasus`,
          sub: `Rasio penyelesaian cabang ${summary.resolutionRate}%`,
          icon: CheckCircle2,
          iconColor: 'text-emerald-600',
          badge: 'Resolusi Wilayah'
        },
        {
          label: 'Kepatuhan SLA Cabang',
          value: `${summary.slaComplianceRate}%`,
          sub: `${summary.totalOverSla} kasus over SLA wilayah`,
          icon: ShieldCheck,
          iconColor: summary.totalOverSla === 0 ? 'text-emerald-600' : 'text-rose-600',
          badge: summary.totalOverSla === 0 ? '100% Sesuai' : 'Perlu Evaluasi'
        }
      ];
    } else if (activeReport === 'smart') {
      const topSmart = [...reportsData.smartReport].sort((a, b) => b.total - a.total)[0];
      return [
        {
          label: 'Pilar Nilai Standar SPI',
          value: '5 Pilar',
          sub: 'Sehat, Melayani, Ahli, Rapi, Terpercaya',
          icon: Award,
          iconColor: 'text-purple-600',
          badge: 'Standar Mutu DMS'
        },
        {
          label: 'Pilar Terbanyak Dilaporkan',
          value: topSmart ? topSmart.value.split(' ')[1] || topSmart.value : '-',
          sub: topSmart ? `${topSmart.total} kasus terkait pilar ini` : '-',
          icon: Award,
          iconColor: 'text-blue-600',
          badge: 'Fokus Perbaikan'
        },
        {
          label: 'Kasus Selesai Ditangani',
          value: `${summary.totalClosed} Kasus`,
          sub: `Tingkat tuntas ${summary.resolutionRate}%`,
          icon: CheckCircle2,
          iconColor: 'text-emerald-600',
          badge: 'Status Selesai'
        },
        {
          label: 'Kepatuhan Nilai Layanan',
          value: `${summary.slaComplianceRate}%`,
          sub: `${summary.totalOverSla} kasus melanggar SLA`,
          icon: ShieldCheck,
          iconColor: summary.totalOverSla === 0 ? 'text-emerald-600' : 'text-rose-600',
          badge: summary.totalOverSla === 0 ? 'Bebas Pelanggaran' : 'Audit Diperlukan'
        }
      ];
    } else if (activeReport === 'sla') {
      const respMet = reportsData.slaOverall.totalMetResponse;
      const respOver = reportsData.slaOverall.totalOverResponse;
      const respTotal = respMet + respOver;
      const respPct = respTotal > 0 ? Math.round((respMet / respTotal) * 100) : 100;

      const resMet = reportsData.slaOverall.totalMetResolution;
      const resOver = reportsData.slaOverall.totalOverResolution;
      const resTotal = resMet + resOver;
      const resPct = resTotal > 0 ? Math.round((resMet / resTotal) * 100) : 100;

      return [
        {
          label: 'Kepatuhan Respon Awal',
          value: `${respPct}%`,
          sub: `${respMet} Tepat Waktu / ${respOver} Melebihi`,
          icon: Clock,
          iconColor: respPct >= 90 ? 'text-emerald-600' : 'text-amber-600',
          badge: 'Target Standar'
        },
        {
          label: 'Rata-rata Respon Pertama',
          value: `${reportsData.slaOverall.avgResponseTimeHrs} Jam`,
          sub: 'Waktu tanggap sejak tiket terdaftar',
          icon: Clock,
          iconColor: 'text-blue-600',
          badge: 'First Response'
        },
        {
          label: 'Kepatuhan Resolusi Akhir',
          value: `${resPct}%`,
          sub: `${resMet} Selesai Tepat / ${resOver} Melebihi`,
          icon: ShieldCheck,
          iconColor: resPct >= 80 ? 'text-emerald-600' : 'text-rose-600',
          badge: 'Target Tuntas'
        },
        {
          label: 'Rata-rata Resolusi Akhir',
          value: `${reportsData.slaOverall.avgResolutionTimeHrs} Jam`,
          sub: 'Total durasi penanganan selesai',
          icon: ShieldCheck,
          iconColor: 'text-indigo-600',
          badge: 'Total Resolution'
        }
      ];
    } else {
      // customer
      let sumRating = 0;
      let countRating = 0;
      reportsData.customerReport.forEach(c => {
        sumRating += c.totalRating;
        countRating += c.ratingCount;
      });
      const avgRating = countRating > 0 ? (sumRating / countRating).toFixed(1) : 'N/A';
      const topCust = reportsData.customerReport[0];

      return [
        {
          label: 'Total Entitas Customer',
          value: `${reportsData.customerReport.length} Klien`,
          sub: 'Akun pelanggan terdaftar pada sistem',
          icon: Users,
          iconColor: 'text-blue-600',
          badge: 'Portofolio Mitra'
        },
        {
          label: 'Kepuasan Rata-rata (CSAT)',
          value: avgRating !== 'N/A' ? `⭐ ${avgRating} / 5.0` : 'Menunggu CSAT',
          sub: countRating > 0 ? `Dari ${countRating} responden ulasan` : 'Belum ada survey rating',
          icon: Star,
          iconColor: 'text-amber-500',
          badge: avgRating !== 'N/A' && Number(avgRating) >= 4 ? 'CSAT Sangat Baik' : 'Standar CSAT'
        },
        {
          label: 'Insiden Tertinggi',
          value: topCust ? topCust.customer : '-',
          sub: topCust ? `${topCust.total} total kasus tercatat` : '-',
          icon: AlertTriangle,
          iconColor: 'text-amber-600',
          badge: 'Perlu Pendampingan'
        },
        {
          label: 'Insiden Selesai Ditangani',
          value: `${summary.totalClosed} Kasus`,
          sub: `Tingkat penyelesaian klien ${summary.resolutionRate}%`,
          icon: CheckCircle2,
          iconColor: 'text-emerald-600',
          badge: 'Tuntas'
        }
      ];
    }
  }, [activeReport, summary, reportsData]);

  const handlePrint = () => {
    window.print();
  };

  const handleExportExcel = async () => {
    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet(`Laporan ${activeReport.toUpperCase()}`);

      // Set grid lines and freeze header row
      worksheet.views = [{ state: 'frozen', ySplit: 1, showGridLines: true }];

      let headers: string[] = [];
      let rows: (string | number)[][] = [];
      let summaryRow: (string | number)[] = [];

      if (activeReport === 'monthly') {
        headers = ['Periode Bulan', 'Total Kasus Diterima', 'Kasus Aktif (Open)', 'Kasus Selesai (Closed)', 'Pelanggaran SLA', 'Tingkat Resolusi %'];
        rows = reportsData.monthlyReport.map(r => {
          const pct = r.total > 0 ? Math.round((r.closed / r.total) * 100) : 100;
          return [r.month, r.total, r.open, r.closed, r.overSla, `${pct}%`];
        });
        summaryRow = ['TOTAL AKUMULASI', summary.totalCases, summary.totalOpen, summary.totalClosed, summary.totalOverSla, `${summary.resolutionRate}%`];
      } else if (activeReport === 'branch') {
        headers = ['Kantor Cabang', 'Total Keluhan', 'Kasus Aktif', 'Selesai', 'Melanggar SLA', 'Rata-rata Waktu Resolusi (Jam)'];
        rows = reportsData.branchReport.map(r => {
          const avg = r.resCount > 0 ? Number((r.totalResTimeMs / (r.resCount * 3600 * 1000)).toFixed(1)) : 0;
          return [r.branch, r.total, r.open, r.closed, r.overSla, avg];
        });
        const totalBranchResTime = reportsData.branchReport.reduce((acc, r) => acc + r.totalResTimeMs, 0);
        const totalBranchResCount = reportsData.branchReport.reduce((acc, r) => acc + r.resCount, 0);
        const overallBranchAvg = totalBranchResCount > 0 ? Number((totalBranchResTime / (totalBranchResCount * 3600 * 1000)).toFixed(1)) : 0;
        summaryRow = ['TOTAL AKUMULASI', summary.totalCases, summary.totalOpen, summary.totalClosed, summary.totalOverSla, overallBranchAvg];
      } else if (activeReport === 'smart') {
        headers = ['Pilar Nilai SMART', 'Total Kasus', 'Kasus Aktif', 'Kasus Selesai', 'Melanggar SLA', 'Tingkat Kepatuhan %'];
        rows = reportsData.smartReport.map(r => {
          const pct = r.total > 0 ? Math.round((r.closed / r.total) * 100) : 100;
          return [r.value, r.total, r.open, r.closed, r.overSla, `${pct}%`];
        });
        summaryRow = ['TOTAL AKUMULASI', summary.totalCases, summary.totalOpen, summary.totalClosed, summary.totalOverSla, `${summary.resolutionRate}%`];
      } else if (activeReport === 'sla') {
        headers = ['Parameter Metrik SLA', 'Nilai Pengukuran', 'Keterangan Evaluasi'];
        rows = [
          ['Respons Memenuhi SLA (MET)', reportsData.slaOverall.totalMetResponse, 'Kasus ditanggapi tepat waktu sesuai batas SLA'],
          ['Respons Melanggar SLA (OVER SLA)', reportsData.slaOverall.totalOverResponse, 'Kasus terlambat pada respon pertama'],
          ['Rata-rata Durasi Respons', `${reportsData.slaOverall.avgResponseTimeHrs} Jam`, 'Waktu tanggap awal rata-rata'],
          ['Resolusi Memenuhi SLA (MET)', reportsData.slaOverall.totalMetResolution, 'Kasus diselesaikan tepat waktu'],
          ['Resolusi Melanggar SLA (OVER SLA)', reportsData.slaOverall.totalOverResolution, 'Kasus melewati batas waktu penyelesaian'],
          ['Rata-rata Durasi Resolusi', `${reportsData.slaOverall.avgResolutionTimeHrs} Jam`, 'Durasi tuntas penanganan rata-rata']
        ];
      } else if (activeReport === 'customer') {
        headers = ['Akun Customer/Klien', 'Total Insiden', 'Kasus Aktif', 'Kasus Selesai', 'Melanggar SLA', 'Rata-rata Rating CSAT (1-5 Bintang)'];
        rows = reportsData.customerReport.map(r => {
          const avgRating = r.ratingCount > 0 ? Number((r.totalRating / r.ratingCount).toFixed(1)) : 'Menunggu Rating';
          return [r.customer, r.total, r.open, r.closed, r.overSla, avgRating];
        });
        summaryRow = ['TOTAL AKUMULASI', summary.totalCases, summary.totalOpen, summary.totalClosed, summary.totalOverSla, '-'];
      }

      // Add styled header row
      const headerRow = worksheet.addRow(headers);
      headerRow.height = 24;
      headerRow.eachCell(cell => {
        cell.font = { name: 'Inter', size: 10, bold: true, color: { argb: 'FFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '0F172A' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      });

      // Add data rows
      rows.forEach(r => {
        const row = worksheet.addRow(r);
        row.height = 20;
        row.eachCell((cell, colNum) => {
          cell.font = { name: 'Inter', size: 9 };
          cell.alignment = { vertical: 'middle', horizontal: colNum === 1 ? 'left' : 'center' };
        });
      });

      // Add summary row if applicable
      if (summaryRow.length > 0) {
        const totalRow = worksheet.addRow(summaryRow);
        totalRow.height = 22;
        totalRow.eachCell((cell, colNum) => {
          cell.font = { name: 'Inter', size: 9, bold: true, color: { argb: '0F172A' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F1F5F9' } };
          cell.alignment = { vertical: 'middle', horizontal: colNum === 1 ? 'left' : 'center' };
          cell.border = { top: { style: 'thin' }, bottom: { style: 'double' } };
        });
      }

      // Auto-fit column widths
      worksheet.columns.forEach((col, idx) => {
        let maxLen = headers[idx] ? headers[idx].length : 12;
        rows.forEach(r => {
          const valStr = String(r[idx] ?? '');
          if (valStr.length > maxLen) maxLen = valStr.length;
        });
        col.width = Math.max(maxLen + 4, 16);
      });

      // Generate buffer & trigger download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `DMS_${activeReportTab.docCode}_${Date.now()}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);

      onShowToast(`Laporan ${activeReportTab.label} berhasil diekspor ke format Excel (.xlsx)`, 'success');
    } catch (err: any) {
      console.error('Export Excel error:', err);
      onShowToast(`Gagal mengekspor Excel: ${err.message}`, 'error');
    }
  };

  return (
    <div className="space-y-3 font-sans print:bg-white print:p-0 print:space-y-4">
      {/* Print Media Styling Overrides */}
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
            background: white !important;
            color: black !important;
            padding: 16px !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Standar Universal Toolbar: Minimalist Single-Row Report Control Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200/80 shadow-xs no-print">
        {/* Sisi Kiri: Selektor Laporan (Segmented Tabs) + Filter Scope Indicator */}
        <div className="flex flex-wrap items-center gap-1.5">
          {REPORT_TABS.map(tab => {
            const Icon = tab.icon;
            const isActive = activeReport === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveReport(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-xs shadow-emerald-600/25'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200/60'
                }`}
                title={tab.desc}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}

          {/* Scope Filter Indicator Pill */}
          {hasActiveFilters && (
            <button
              onClick={() => setUseFilteredData(!useFilteredData)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer sm:ml-1 ${
                useFilteredData
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
              title={useFilteredData ? 'Klik untuk menampilkan seluruh data (abaikan filter aktif)' : 'Klik untuk menyaring data sesuai filter aktif'}
            >
              <Filter className="w-3.5 h-3.5 text-emerald-600" />
              <span>Filter: <strong className="font-bold">{useFilteredData ? 'Sinkron Aktif' : 'Semua Data'}</strong></span>
            </button>
          )}
        </div>

        {/* Sisi Kanan: Segmented Utility Buttons (Cetak/PDF & Excel) */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden divide-x divide-slate-200">
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
              title="Cetak atau simpan laporan sebagai dokumen PDF resmi"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Cetak / PDF</span>
            </button>
            <button
              onClick={handleExportExcel}
              className="px-3 py-1.5 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
              title="Unduh dataset laporan ini ke spreadsheet Microsoft Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Ekspor Excel</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Official Report Sheet (#print-report) */}
      <div id="print-report" className="bg-white p-5 sm:p-7 rounded-xl border border-slate-200/80 shadow-xs space-y-5">
        {/* 1. Official Corporate Document Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-slate-200">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                PT DUTA MITRA SOLUSINDO • CARE PORTAL
              </span>
              <span className="text-[10px] font-mono font-semibold text-slate-400">
                DOC: {activeReportTab.docCode}
              </span>
              <span className="text-[10px] font-semibold text-slate-500">
                {useFilteredData && hasActiveFilters ? '• Data Filter Aktif Terpilih' : '• Seluruh Data Registri'}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 uppercase tracking-tight">
              {activeReportTab.title}
            </h2>
            <p className="text-xs text-slate-500">
              {activeReportTab.desc}
            </p>
          </div>

          {/* Right Header Stamp & Metadata */}
          <div className="flex flex-col sm:items-end text-left sm:text-right shrink-0">
            <div className="text-[11px] font-mono text-slate-600 bg-slate-50 px-2.5 py-1 rounded-md border border-slate-200">
              WIB: <span className="font-bold text-slate-800">{formatDateTimeWIB(new Date())}</span>
            </div>
            <div className="text-[10px] text-slate-500 mt-1 flex items-center sm:justify-end gap-1.5 font-medium">
              <span>Sampel Dievaluasi:</span>
              <strong className="text-slate-900 font-bold font-mono">{activeDataset.length} Kasus</strong>
            </div>
          </div>
        </div>

        {/* 2. Executive KPI Summary Strip (Solves: "ini untuk apa") */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {kpiCards.map((kpi, idx) => (
            <div
              key={idx}
              className="bg-slate-50/70 hover:bg-slate-50 border border-slate-200/80 rounded-xl p-3 flex flex-col justify-between transition-colors shadow-2xs"
            >
              <div className="flex items-center justify-between text-slate-400 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{kpi.label}</span>
                <kpi.icon className={`w-4 h-4 ${kpi.iconColor || 'text-slate-400'}`} />
              </div>
              <div className="text-lg font-black text-slate-900 font-mono tracking-tight my-0.5">
                {kpi.value}
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 mt-1">
                <span className="text-[10px] text-slate-500 truncate max-w-[140px]" title={kpi.sub}>{kpi.sub}</span>
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white text-slate-600 border border-slate-200/80 shrink-0">
                  {kpi.badge}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* 3. Dynamic Data Tables */}
        <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
          {/* Monthly Report Table */}
          {activeReport === 'monthly' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3">Periode Bulan</th>
                    <th className="px-3 py-3 text-center">Total Kasus</th>
                    <th className="px-3 py-3 text-center">Dalam Proses (Open)</th>
                    <th className="px-3 py-3 text-center">Selesai (Closed)</th>
                    <th className="px-3 py-3 text-center">Pelanggaran SLA</th>
                    <th className="px-4 py-3 text-center">Tingkat Resolusi %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                  {reportsData.monthlyReport.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        Tidak ada data kasus VOC yang terdaftar pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    reportsData.monthlyReport.map(r => {
                      const pct = r.total > 0 ? Math.round((r.closed / r.total) * 100) : 100;
                      return (
                        <tr key={r.month} className="hover:bg-slate-50/60 transition-colors">
                          <td className="px-4 py-3 font-bold text-slate-900 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            {r.month}
                          </td>
                          <td className="px-3 py-3 text-center font-mono font-bold text-slate-800">{r.total}</td>
                          <td className="px-3 py-3 text-center font-mono font-semibold text-amber-600">{r.open}</td>
                          <td className="px-3 py-3 text-center font-mono font-semibold text-emerald-600">{r.closed}</td>
                          <td className="px-3 py-3 text-center">
                            {r.overSla === 0 ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-500">
                                0 (Nihil)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                {r.overSla} Kasus
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <div className="inline-flex items-center gap-2">
                              <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500'}`}
                                  style={{ width: `${pct}%` }}
                                ></div>
                              </div>
                              <span className={`font-mono text-xs font-bold ${pct >= 80 ? 'text-emerald-700' : 'text-amber-700'}`}>
                                {pct}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {reportsData.monthlyReport.length > 0 && (
                  <tfoot className="bg-slate-50/80 border-t border-slate-200 font-bold text-slate-900 text-xs">
                    <tr>
                      <td className="px-4 py-3 font-extrabold uppercase text-[11px] text-slate-700">Total Akumulasi</td>
                      <td className="px-3 py-3 text-center font-mono">{summary.totalCases}</td>
                      <td className="px-3 py-3 text-center font-mono text-amber-700">{summary.totalOpen}</td>
                      <td className="px-3 py-3 text-center font-mono text-emerald-700">{summary.totalClosed}</td>
                      <td className="px-3 py-3 text-center font-mono text-rose-700">{summary.totalOverSla}</td>
                      <td className="px-4 py-3 text-center font-mono text-emerald-700 font-black">{summary.resolutionRate}%</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}

          {/* Branch Report Table */}
          {activeReport === 'branch' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3">Kantor Cabang Operasional</th>
                    <th className="px-3 py-3 text-center">Total Beban Kasus</th>
                    <th className="px-3 py-3 text-center">Dalam Proses</th>
                    <th className="px-3 py-3 text-center">Selesai (Closed)</th>
                    <th className="px-3 py-3 text-center">Melanggar SLA</th>
                    <th className="px-4 py-3 text-center">Rata-rata Durasi Resolusi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                  {reportsData.branchReport.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        Tidak ada data operasional cabang yang tercatat.
                      </td>
                    </tr>
                  ) : (
                    reportsData.branchReport.map(r => {
                      const avg = r.resCount > 0 ? (r.totalResTimeMs / (r.resCount * 3600 * 1000)).toFixed(1) : '0';
                      return (
                        <tr key={r.branch} className="hover:bg-slate-50/60 transition-colors">
                          <td className="px-4 py-3 font-bold text-slate-900 flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-indigo-500" />
                            {r.branch}
                          </td>
                          <td className="px-3 py-3 text-center font-mono font-bold text-slate-800">{r.total}</td>
                          <td className="px-3 py-3 text-center font-mono font-semibold text-amber-600">{r.open}</td>
                          <td className="px-3 py-3 text-center font-mono font-semibold text-emerald-600">{r.closed}</td>
                          <td className="px-3 py-3 text-center">
                            {r.overSla === 0 ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-500">
                                0 (Nihil)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                {r.overSla} Over SLA
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center font-mono font-bold text-slate-700">
                            {avg} Jam
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {reportsData.branchReport.length > 0 && (
                  <tfoot className="bg-slate-50/80 border-t border-slate-200 font-bold text-slate-900 text-xs">
                    <tr>
                      <td className="px-4 py-3 font-extrabold uppercase text-[11px] text-slate-700">Total Akumulasi Wilayah</td>
                      <td className="px-3 py-3 text-center font-mono">{summary.totalCases}</td>
                      <td className="px-3 py-3 text-center font-mono text-amber-700">{summary.totalOpen}</td>
                      <td className="px-3 py-3 text-center font-mono text-emerald-700">{summary.totalClosed}</td>
                      <td className="px-3 py-3 text-center font-mono text-rose-700">{summary.totalOverSla}</td>
                      <td className="px-4 py-3 text-center font-mono text-slate-700 font-black">
                        {reportsData.branchReport.reduce((acc, r) => acc + r.resCount, 0) > 0
                          ? (reportsData.branchReport.reduce((acc, r) => acc + r.totalResTimeMs, 0) / (reportsData.branchReport.reduce((acc, r) => acc + r.resCount, 0) * 3600 * 1000)).toFixed(1)
                          : '0'} Jam
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}

          {/* SMART Pillars Report Table */}
          {activeReport === 'smart' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3">Pilar Utama Nilai SMART SPI</th>
                    <th className="px-3 py-3 text-center">Keluhan Terkait</th>
                    <th className="px-3 py-3 text-center">Dalam Proses</th>
                    <th className="px-3 py-3 text-center">Selesai Ditangani</th>
                    <th className="px-3 py-3 text-center">Melanggar SLA</th>
                    <th className="px-4 py-3 text-center">Tingkat Kepatuhan %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                  {reportsData.smartReport.map(r => {
                    const pct = r.total > 0 ? Math.round((r.closed / r.total) * 100) : 100;
                    return (
                      <tr key={r.value} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-4 py-3 font-bold text-slate-900 flex items-center gap-1.5">
                          <Award className="w-3.5 h-3.5 text-purple-600" />
                          {r.value}
                        </td>
                        <td className="px-3 py-3 text-center font-mono font-bold text-slate-800">{r.total}</td>
                        <td className="px-3 py-3 text-center font-mono font-semibold text-amber-600">{r.open}</td>
                        <td className="px-3 py-3 text-center font-mono font-semibold text-emerald-600">{r.closed}</td>
                        <td className="px-3 py-3 text-center">
                          {r.overSla === 0 ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-500">
                              0 (Nihil)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              {r.overSla} Kasus
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="inline-flex items-center gap-2">
                            <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${pct >= 80 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                                style={{ width: `${pct}%` }}
                              ></div>
                            </div>
                            <span className="font-mono text-xs font-bold text-slate-700">{pct}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-50/80 border-t border-slate-200 font-bold text-slate-900 text-xs">
                  <tr>
                    <td className="px-4 py-3 font-extrabold uppercase text-[11px] text-slate-700">Total Akumulasi 5 Pilar</td>
                    <td className="px-3 py-3 text-center font-mono">{summary.totalCases}</td>
                    <td className="px-3 py-3 text-center font-mono text-amber-700">{summary.totalOpen}</td>
                    <td className="px-3 py-3 text-center font-mono text-emerald-700">{summary.totalClosed}</td>
                    <td className="px-3 py-3 text-center font-mono text-rose-700">{summary.totalOverSla}</td>
                    <td className="px-4 py-3 text-center font-mono text-emerald-700 font-black">{summary.resolutionRate}%</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* SLA Audit Report Table & Panel */}
          {activeReport === 'sla' && (
            <div className="divide-y divide-slate-200">
              {/* Matrix Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/90 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                      <th className="px-4 py-3">Tahapan Pengukuran SLA</th>
                      <th className="px-3 py-3 text-center">Standar Target</th>
                      <th className="px-3 py-3 text-center">Tepat Waktu (MET)</th>
                      <th className="px-3 py-3 text-center">Melanggar (OVER SLA)</th>
                      <th className="px-3 py-3 text-center">Tingkat Kepatuhan</th>
                      <th className="px-4 py-3 text-center">Rata-rata Durasi Aktual</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                    {(() => {
                      const respMet = reportsData.slaOverall.totalMetResponse;
                      const respOver = reportsData.slaOverall.totalOverResponse;
                      const respTot = respMet + respOver;
                      const respPct = respTot > 0 ? Math.round((respMet / respTot) * 100) : 100;

                      const resMet = reportsData.slaOverall.totalMetResolution;
                      const resOver = reportsData.slaOverall.totalOverResolution;
                      const resTot = resMet + resOver;
                      const resPct = resTot > 0 ? Math.round((resMet / resTot) * 100) : 100;

                      return (
                        <>
                          <tr className="hover:bg-slate-50/60 transition-colors">
                            <td className="px-4 py-3.5 font-bold text-slate-900 flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-blue-600" />
                              SLA Respons Pertama (First Response)
                            </td>
                            <td className="px-3 py-3.5 text-center text-slate-500 font-mono">1 - 4 Jam (Sesuai Prioritas)</td>
                            <td className="px-3 py-3.5 text-center font-mono font-bold text-emerald-600">
                              {respMet} Kasus
                            </td>
                            <td className="px-3 py-3.5 text-center font-mono font-bold text-rose-600">
                              {respOver} Kasus
                            </td>
                            <td className="px-3 py-3.5 text-center">
                              <span className={`px-2.5 py-0.5 rounded-full font-mono text-xs font-bold ${
                                respPct >= 90 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}>
                                {respPct}%
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-center font-mono font-black text-slate-800">
                              {reportsData.slaOverall.avgResponseTimeHrs} Jam
                            </td>
                          </tr>
                          <tr className="hover:bg-slate-50/60 transition-colors">
                            <td className="px-4 py-3.5 font-bold text-slate-900 flex items-center gap-1.5">
                              <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                              SLA Resolusi Akhir (Final Resolution)
                            </td>
                            <td className="px-3 py-3.5 text-center text-slate-500 font-mono">24 - 72 Jam (Sesuai Kategori)</td>
                            <td className="px-3 py-3.5 text-center font-mono font-bold text-emerald-600">
                              {resMet} Kasus
                            </td>
                            <td className="px-3 py-3.5 text-center font-mono font-bold text-rose-600">
                              {resOver} Kasus
                            </td>
                            <td className="px-3 py-3.5 text-center">
                              <span className={`px-2.5 py-0.5 rounded-full font-mono text-xs font-bold ${
                                resPct >= 80 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}>
                                {resPct}%
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-center font-mono font-black text-slate-800">
                              {reportsData.slaOverall.avgResolutionTimeHrs} Jam
                            </td>
                          </tr>
                        </>
                      );
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Customer & CSAT Report Table */}
          {activeReport === 'customer' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3">Entitas Akun Customer / Klien</th>
                    <th className="px-3 py-3 text-center">Total Insiden</th>
                    <th className="px-3 py-3 text-center">Dalam Proses</th>
                    <th className="px-3 py-3 text-center">Selesai (Closed)</th>
                    <th className="px-3 py-3 text-center">Melanggar SLA</th>
                    <th className="px-4 py-3 text-center">Indeks Kepuasan CSAT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                  {reportsData.customerReport.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        Tidak ada catatan insiden customer yang terdaftar.
                      </td>
                    </tr>
                  ) : (
                    reportsData.customerReport.map(r => {
                      const avgRating = r.ratingCount > 0 ? (r.totalRating / r.ratingCount).toFixed(1) : 'Pending';
                      return (
                        <tr key={r.customer} className="hover:bg-slate-50/60 transition-colors">
                          <td className="px-4 py-3 font-bold text-slate-900 flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-slate-400" />
                            {r.customer}
                          </td>
                          <td className="px-3 py-3 text-center font-mono font-bold text-slate-800">{r.total}</td>
                          <td className="px-3 py-3 text-center font-mono font-semibold text-amber-600">{r.open}</td>
                          <td className="px-3 py-3 text-center font-mono font-semibold text-emerald-600">{r.closed}</td>
                          <td className="px-3 py-3 text-center">
                            {r.overSla === 0 ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-500">
                                0 (Nihil)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                {r.overSla} Over SLA
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {avgRating === 'Pending' ? (
                              <span className="text-[11px] text-slate-400 font-normal italic">Menunggu Masukan</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono font-bold text-xs bg-amber-50 text-amber-800 border border-amber-200">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                {avgRating} / 5.0
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {reportsData.customerReport.length > 0 && (
                  <tfoot className="bg-slate-50/80 border-t border-slate-200 font-bold text-slate-900 text-xs">
                    <tr>
                      <td className="px-4 py-3 font-extrabold uppercase text-[11px] text-slate-700">Total Akumulasi Customer</td>
                      <td className="px-3 py-3 text-center font-mono">{summary.totalCases}</td>
                      <td className="px-3 py-3 text-center font-mono text-amber-700">{summary.totalOpen}</td>
                      <td className="px-3 py-3 text-center font-mono text-emerald-700">{summary.totalClosed}</td>
                      <td className="px-3 py-3 text-center font-mono text-rose-700">{summary.totalOverSla}</td>
                      <td className="px-4 py-3 text-center font-mono text-slate-500 font-medium">
                        Portofolio Terdaftar: {reportsData.customerReport.length} Mitra
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>

        {/* 4. Official Audit Verification & Approval Sign-off Strip */}
        <div className="pt-6 border-t border-slate-200 grid grid-cols-3 gap-4 text-center text-xs text-slate-500">
          <div className="space-y-12">
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Dibuat Oleh (Operator)</span>
            <div>
              <div className="border-b border-slate-300 w-32 sm:w-40 mx-auto"></div>
              <span className="text-[10px] text-slate-600 font-semibold mt-1 block">Staff Customer Care</span>
            </div>
          </div>
          <div className="space-y-12">
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Diverifikasi Oleh</span>
            <div>
              <div className="border-b border-slate-300 w-32 sm:w-40 mx-auto"></div>
              <span className="text-[10px] text-slate-600 font-semibold mt-1 block">Supervisor Operasional</span>
            </div>
          </div>
          <div className="space-y-12">
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Disetujui Oleh</span>
            <div>
              <div className="border-b border-slate-300 w-32 sm:w-40 mx-auto"></div>
              <span className="text-[10px] text-slate-600 font-semibold mt-1 block">Head of Operations DMS</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
