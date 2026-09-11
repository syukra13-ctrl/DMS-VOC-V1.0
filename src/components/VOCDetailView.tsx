import React, { useState } from 'react';
import {
  Printer, FileText, FileSpreadsheet, ArrowLeft, Clock, ShieldCheck,
  CheckCircle2, AlertOctagon, HelpCircle, User, Award, RefreshCw, UserCheck,
  Circle, Loader2, BadgeCheck, Shield, ChevronDown, ChevronUp, Star, Activity, FileSpreadsheet as ExcelIcon,
  Eye, ExternalLink, X, AlertCircle, Search, Wrench
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';

import { VOCTicket } from '../types.js';
import { formatDate, formatTimeWIB } from '../locales/id.js';

interface VOCDetailViewProps {
  ticket: VOCTicket | null | undefined;
  onNavigate: (route: string, ticketNum?: string | null) => void;
  onShowToast: (msg: string, type: 'success' | 'error') => void;
  user?: any;
  onUpdateTicket?: (ticket: VOCTicket) => void;
}

export default function VOCDetailView({ ticket: ticketProp, onNavigate, onShowToast, user, onUpdateTicket }: VOCDetailViewProps) {
  const [approvalDecision, setApprovalDecision] = useState<'Approve' | 'Return' | 'Reject' | null>(null);
  const [approvalComment, setApprovalComment] = useState('');
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [submitting, setSubmitting] = useState(false);
  const [isTimelineExpanded, setIsTimelineExpanded] = useState(true);
  const [masterUsersList, setMasterUsersList] = useState<any[]>([]);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{ url: string; title: string } | null>(null);
  const [imageLoadError, setImageLoadError] = useState(false);
  const [activeReviewTab, setActiveReviewTab] = useState<'complaint' | 'attendance' | 'minutes'>('complaint');

  const openPreview = (url: string, title: string) => {
    setImageLoadError(false);
    setPreviewDoc({ url, title });
    setIsPreviewOpen(true);
  };

  const formatAttachmentUrl = (rawUrl?: string): string => {
    if (!rawUrl) return '';
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    // Private Vercel Blob URLs cannot be fetched directly by the browser (auth required).
    // Route them through our authenticated proxy instead.
    if (trimmed.includes('.private.blob.vercel-storage.com')) {
      return `/api/attachments/proxy?url=${encodeURIComponent(trimmed)}`;
    }
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
      return trimmed;
    }
    if (trimmed.startsWith('/uploads/')) {
      return trimmed;
    }
    if (trimmed.startsWith('uploads/')) {
      return '/' + trimmed;
    }
    return `/uploads/${trimmed}`;
  };

  React.useEffect(() => {
    fetch('/api/sheets/MASTER_USER')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          setMasterUsersList(data);
        }
      })
      .catch(() => {});
  }, []);

  const userMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    (masterUsersList || []).forEach((u: any) => {
      if (u.username) {
        map[String(u.username).trim().toLowerCase()] = u.full_name || u.username;
        map[String(u.username).trim()] = u.full_name || u.username;
      }
      if (u.employee_id) {
        map[String(u.employee_id).trim().toLowerCase()] = u.full_name || u.username;
        map[String(u.employee_id).trim()] = u.full_name || u.username;
      }
      if (u.email) {
        map[String(u.email).trim().toLowerCase()] = u.full_name || u.username;
      }
      if (u.full_name) {
        map[String(u.full_name).trim().toLowerCase()] = u.full_name;
        map[String(u.full_name).trim()] = u.full_name;
      }
    });
    return map;
  }, [masterUsersList]);

  const resolveUserFullName = React.useCallback((rawUser: string | null | undefined) => {
    if (!rawUser) return 'System';
    const trimmed = String(rawUser).trim();
    if (!trimmed) return 'System';
    if (trimmed === 'SYSTEM_SLA' || trimmed === 'System') return 'System SLA';
    return userMap[trimmed.toLowerCase()] || userMap[trimmed] || trimmed;
  }, [userMap]);

  const data = ticketProp ? {
    ticket: ticketProp,
    timeline: ticketProp.timeline || [],
    approvals: ticketProp.approvals || [],
    feedback: ticketProp.feedback || null,
    slaConfig: ticketProp.slaConfig || { response_hours: 24, resolution_hours: 72 }
  } : null;

  // Effective timeline items with fallbacks & normalized keys
  const effectiveTimeline = React.useMemo(() => {
    const items: Array<{
      id?: string;
      timestamp: string;
      user: string;
      activity: string;
      comment: string;
      rating?: number | null;
    }> = [];

    if (ticketProp?.timeline && ticketProp.timeline.length > 0) {
      ticketProp.timeline.forEach((t: any, idx: number) => {
        let ratingVal = t.rating || null;
        if (!ratingVal && t.comment) {
          const match = t.comment.match(/Rating\s*(\d)\/5/i);
          if (match) ratingVal = parseInt(match[1], 10);
        }
        const rawUser = t.user || t.user_name || t.created_by || 'System';
        items.push({
          id: t.id || `tl-${idx}`,
          timestamp: t.timestamp || t.created_at || new Date().toISOString(),
          user: resolveUserFullName(rawUser),
          activity: t.activity || t.action || 'Workflow Log',
          comment: t.comment || t.notes || '',
          rating: ratingVal
        });
      });
    } else if (ticketProp) {
      if (ticketProp.created_at || ticketProp.received_date) {
        items.push({
          id: 'ms-created',
          timestamp: ticketProp.created_at || ticketProp.received_date,
          user: resolveUserFullName(ticketProp.created_by_name || ticketProp.created_by || 'System'),
          activity: 'VOC Registered / Created',
          comment: `Complaint registered under branch ${ticketProp.branch || '-'}. Source: ${ticketProp.source || '-'}.`
        });
      }
      if (ticketProp.response_date) {
        items.push({
          id: 'ms-response',
          timestamp: ticketProp.response_date,
          user: resolveUserFullName(ticketProp.assigned_coordinator || ticketProp.operation_lead || 'System'),
          activity: 'Investigation & Action Plan',
          comment: `Assigned coordinator: ${resolveUserFullName(ticketProp.assigned_coordinator) || '-'}. Issue: ${ticketProp.problem_id || '-'}. Root cause: ${ticketProp.root_cause_category || '-'}.`
        });
      }
      if (ticketProp.completion_date) {
        items.push({
          id: 'ms-completion',
          timestamp: ticketProp.completion_date,
          user: resolveUserFullName(ticketProp.operation_lead || 'System'),
          activity: 'VOC Action Completed',
          comment: `Corrective action executed: "${ticketProp.corrective_action || '-'}"`
        });
      }
      if (ticketProp.review_date) {
        items.push({
          id: 'ms-review',
          timestamp: ticketProp.review_date,
          user: resolveUserFullName(ticketProp.reviewer_name || ticketProp.reviewer || 'Reviewer'),
          activity: 'Review Completed',
          comment: `Reviewed ${ticketProp.reviewer_rating ? `with Rating ${ticketProp.reviewer_rating}/5` : 'and Approved'}. Review notes: "${ticketProp.review_notes || 'Approved'}"`,
          rating: ticketProp.reviewer_rating
        });
      }
      if (ticketProp.feedback && ticketProp.feedback.submitted_at) {
        items.push({
          id: 'ms-feedback',
          timestamp: ticketProp.feedback.submitted_at,
          user: resolveUserFullName(ticketProp.feedback.customer_pic || ticketProp.customer_pic || 'Customer'),
          activity: 'Customer Feedback Submitted',
          comment: `Customer rating: ${ticketProp.feedback.rating}/5. Comment: "${ticketProp.feedback.comment || ticketProp.feedback_comment || '-'}"`,
          rating: ticketProp.feedback.rating
        });
      } else if (ticketProp.rating && !ticketProp.feedback) {
        items.push({
          id: 'ms-feedback-direct',
          timestamp: ticketProp.updated_at || ticketProp.completion_date || new Date().toISOString(),
          user: resolveUserFullName(ticketProp.customer_pic || 'Customer'),
          activity: 'Customer Feedback Submitted',
          comment: `Customer rating: ${ticketProp.rating}/5. Comment: "${ticketProp.feedback_comment || '-'}"`,
          rating: ticketProp.rating
        });
      }
    }

    return items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [ticketProp, resolveUserFullName]);

  if (!data) {
    return (
      <div className="py-24 text-center text-slate-400 bg-white rounded-3xl border border-slate-100">
        <AlertOctagon className="w-8 h-8 mx-auto text-amber-500 mb-2" />
        <span className="text-xs font-semibold block">Data tiket VOC tidak ditemukan atau telah dihapus.</span>
        <button
          onClick={() => onNavigate('registry')}
          className="mt-4 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold border border-slate-200"
        >
          Kembali ke VOC Registry
        </button>
      </div>
    );
  }

  const { ticket, timeline, approvals, feedback, slaConfig } = data;

  // Helpers to check status step index
  const getStatusStepIndex = (statusStr: string) => {
    const s = (statusStr || '').toUpperCase();
    if (['DONE', 'CLOSED', 'APPROVED'].includes(s)) return 4;
    if (['REVIEW', 'NEED REVIEW', 'NEED_REVIEW', 'PENDING REVIEW', 'PENDING_REVIEW', 'WAITING APPROVAL', 'WAITING_APPROVAL'].includes(s)) return 3;
    if (s === 'COMPLETE') return 2;
    if (['ON PROGRESS', 'ON_PROGRESS', 'UNDER INVESTIGATION', 'ACTION IN PROGRESS', 'RETURNED'].includes(s)) return 1;
    return 0; // Default to Open
  };

  const getDisplayStatus = (statusStr: string) => {
    const s = (statusStr || '').toUpperCase();
    if (['DONE', 'CLOSED', 'APPROVED'].includes(s)) return 'Done';
    if (['REVIEW', 'NEED REVIEW', 'NEED_REVIEW', 'PENDING REVIEW', 'PENDING_REVIEW', 'WAITING APPROVAL', 'WAITING_APPROVAL'].includes(s)) return 'Need Review';
    if (s === 'COMPLETE') return 'Complete';
    if (['ON PROGRESS', 'ON_PROGRESS', 'UNDER INVESTIGATION', 'ACTION IN PROGRESS', 'RETURNED'].includes(s)) return 'On Progress';
    if (['OPEN', 'NEW', 'DRAFT'].includes(s)) return 'Open';
    return statusStr || 'Open';
  };

  const getReviewerRole = (reviewerName: string) => {
    if (!reviewerName) return '—';
    const nameLower = (reviewerName || '').toLowerCase();
    if (nameLower.includes('head') || nameLower.includes('mgr') || nameLower.includes('manager')) {
      return 'Function Head';
    }
    return 'Koordinator Area';
  };

  // Submit Review / Approval decision
  const handleApprovalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketProp || !approvalDecision) return;

    if ((approvalDecision === 'Reject' || approvalDecision === 'Return') && !approvalComment.trim()) {
      onShowToast('Alasan penolakan / pengembalian wajib diisi', 'error');
      return;
    }

    setSubmitting(true);

    try {
      const res = await fetch(`/api/voc/${ticketProp.voc_number}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: approvalDecision === 'Approve' ? 'Approve' : 'Return',
          comment: approvalComment,
          rating: approvalDecision === 'Approve' ? reviewRating : undefined
        })
      });

      if (res.ok) {
        const json = await res.json();
        const updatedTicket = json.data || (json.success ? json.data : json);
        if (onUpdateTicket) {
          onUpdateTicket(updatedTicket);
        }
        if (approvalDecision === 'Approve') {
          onShowToast(`Review approved & VOC marked as Done!`, 'success');
        } else {
          onShowToast(`VOC rejected & returned to On Progress.`, 'success');
        }
        setApprovalDecision(null);
        setApprovalComment('');
        setReviewRating(5);
      } else {
        const errJson = await res.json().catch(() => ({}));
        onShowToast(errJson.message || 'Failed to record review decision', 'error');
      }
    } catch (err) {
      onShowToast('Connection error', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // V3 Workflow Transitions
  const handleStartInvestigation = async () => {
    if (!ticketProp) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/voc/${ticketProp.voc_number}/start-investigation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.ok) {
        const json = await res.json();
        if (onUpdateTicket) onUpdateTicket(json.data);
        onShowToast('Investigation successfully started. Status changed to On Progress.', 'success');
      } else {
        const err = await res.json().catch(() => ({}));
        onShowToast(err.message || 'Failed to start investigation', 'error');
      }
    } catch (err) {
      onShowToast('Connection error', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteVoc = async () => {
    if (!ticketProp) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/voc/${ticketProp.voc_number}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.ok) {
        const json = await res.json();
        if (onUpdateTicket) onUpdateTicket(json.data);
        onShowToast('VOC successfully completed. Status changed to Complete.', 'success');
      } else {
        const err = await res.json().catch(() => ({}));
        onShowToast(err.message || 'Failed to complete VOC', 'error');
      }
    } catch (err) {
      onShowToast('Connection error', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrint = () => {
    console.log("handlePrint triggered. Invoking window.print().");
    try {
      window.focus();
      window.print();
    } catch (e: any) {
      console.error("Print failed:", e);
      onShowToast(`Print failed: ${e.message}`, 'error');
    }
  };

  // Executive-Grade PDF Generator
  const handleExportPDF = () => {
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });
      
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

      // Top Executive Header Banner (Slate-900)
      doc.setFillColor(15, 23, 42); // slate-900
      doc.rect(0, 0, pageWidth, 28, 'F');

      // Thin Emerald Accent Stripe
      doc.setFillColor(16, 185, 129); // emerald-500
      doc.rect(0, 28, pageWidth, 2, 'F');

      // Company Title & System Name
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(255, 255, 255);
      doc.text('PT DUTA MITRA SOLUSINDO', 14, 12);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(148, 163, 184); // slate-400
      doc.text('VOICE OF CUSTOMER (VOC) MANAGEMENT SYSTEM — OFFICIAL INCIDENT DOSSIER', 14, 18);

      // Document Code / Date in Top Right
      doc.setFontSize(8);
      doc.setTextColor(203, 213, 225); // slate-300
      doc.text(`TANGGAL CETAK: ${new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }).toUpperCase()}`, pageWidth - 14, 12, { align: 'right' });
      doc.text(`STATUS: ${getDisplayStatus(ticket.status).toUpperCase()} | HEALTH SCORE: ${ticket.healthScore !== undefined ? ticket.healthScore : 100}%`, pageWidth - 14, 18, { align: 'right' });

      // Dossier Subject Bar
      doc.setFillColor(248, 250, 252); // slate-50
      doc.rect(14, 34, pageWidth - 28, 15, 'F');
      doc.setDrawColor(226, 232, 240); // slate-200
      doc.rect(14, 34, pageWidth - 28, 15, 'S');

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(`TIKET #${ticket.voc_number}`, 18, 41);

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(16, 185, 129); // emerald-600
      doc.text(`[${(ticket.voc_type || 'Komplain').toUpperCase()}]`, 68, 41);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(`Customer: ${ticket.customer || '—'}  •  Cabang: ${ticket.branch || '—'}  •  Prioritas: ${ticket.priority || '—'}`, 18, 46);

      // Section Helper
      const addSection = (title: string, startYPos: number, bodyRows: string[][]) => {
        autoTable(doc, {
          startY: startYPos,
          head: [[title, '']],
          body: bodyRows,
          theme: 'striped',
          headStyles: {
            fillColor: [30, 41, 59], // slate-800
            textColor: [255, 255, 255],
            fontSize: 8.5,
            fontStyle: 'bold',
            cellPadding: 2.2
          },
          alternateRowStyles: {
            fillColor: [248, 250, 252] // slate-50
          },
          styles: {
            fontSize: 8,
            cellPadding: 2,
            textColor: [30, 41, 59],
            lineColor: [226, 232, 240],
            lineWidth: 0.2
          },
          columnStyles: {
            0: { cellWidth: 55, fontStyle: 'bold', textColor: [71, 85, 105] },
            1: { cellWidth: 'auto', textColor: [15, 23, 42] }
          },
          margin: { left: 14, right: 14 }
        });
      };

      // 1. Informasi Dasar
      const sec1Data = [
        ['Nomor VOC', ticket.voc_number || '—'],
        ['Jenis VOC', ticket.voc_type || 'Komplain'],
        ['Customer Account', ticket.customer || '—'],
        ['Customer PIC', ticket.customer_pic || '—'],
        ['Cabang / Branch', ticket.branch || '—'],
        ['Waktu Diterima', ticket.received_date ? formatDate(ticket.received_date, true) : '—'],
        ['Waktu Kejadian', ticket.received_date ? formatTimeWIB(ticket.received_date) : '—'],
        ['Sumber Pengaduan', ticket.source || '—'],
        ['Kategori & Prioritas', `${ticket.category || '—'} | Prioritas: ${ticket.priority || '—'}`],
        ['Operation Lead', ticket.operation_lead || '—'],
        ['PIC Follow Up', ticket.pic_followup ? `${ticket.pic_followup} (${ticket.pic_followup_role || '—'})` : '—'],
        ['Driver / Pengemudi', `${ticket.driver_name || '—'} (ID: ${ticket.driver_id || '—'})`],
        ['Detail Keluhan Pelanggan', ticket.complaint_detail || '—']
      ];
      addSection('1. INFORMASI DASAR & KELUHAN PELANGGAN', 52, sec1Data);

      // 2. Investigasi & Solusi
      let currentY = (doc as any).lastAutoTable?.finalY || 120;
      if (currentY > 210) { doc.addPage(); currentY = 15; } else { currentY += 5; }

      const sec2Data = [
        ['Hasil Validasi', ticket.validation_result || '—'],
        ['Kategori Akar Masalah', ticket.root_cause_category || '—'],
        ['SMART Value Compliance', ticket.smart_value || '—'],
        ['Catatan Investigasi', ticket.investigation_notes || '—'],
        ['Tindakan Korektif (CAPA)', ticket.corrective_action || '—'],
        ['Tindakan Preventif', ticket.preventive_action || '—'],
        ['Solusi Akhir Pelanggan', ticket.solution || '—'],
        ['Progress Notes', ticket.progress_notes || '—'],
        ['Waktu Respon (Response Date)', ticket.response_date ? formatDate(ticket.response_date, true) : '—']
      ];
      addSection('2. INVESTIGASI & TINDAKAN KOREKTIF (CAPA)', currentY, sec2Data);

      // 3. Penutupan & Bimbingan
      currentY = (doc as any).lastAutoTable?.finalY || 180;
      if (currentY > 210) { doc.addPage(); currentY = 15; } else { currentY += 5; }

      const sec3Data = [
        ['Kesepakatan Bimbingan', ticket.agreement_date ? formatDate(ticket.agreement_date) : '—'],
        ['Pelaksanaan Bimbingan', ticket.execution_date ? formatDate(ticket.execution_date) : '—'],
        ['Catatan Penutupan Kasus', ticket.closing_notes || '—'],
        ['Catatan Internal', ticket.internal_notes || '—'],
        ['Waktu Penyelesaian (Completion)', ticket.completion_date ? formatDate(ticket.completion_date, true) : '—']
      ];
      addSection('3. PENUTUPAN & EVALUASI OPERASIONAL', currentY, sec3Data);

      // 4. Review Operasional & CSAT
      currentY = (doc as any).lastAutoTable?.finalY || 200;
      if (currentY > 210) { doc.addPage(); currentY = 15; } else { currentY += 5; }

      const ratingVal = ticket.rating || feedback?.rating;
      const sec4Data = [
        ['Direview Oleh', ticket.reviewer || '—'],
        ['Jabatan Reviewer', ticket.reviewer ? getReviewerRole(ticket.reviewer) : '—'],
        ['Tanggal Review', ticket.review_date ? formatDate(ticket.review_date, true) : '—'],
        ['Catatan Review Operasional', ticket.review_notes || '—'],
        ['Rating Kepuasan (CSAT)', ratingVal ? `${ratingVal} / 5 Bintang` : 'Menunggu Feedback'],
        ['Komentar Pelanggan', ticket.feedback_comment || feedback?.comment || '—']
      ];
      addSection('4. REVIEW MANAJEMEN & UMPAN BALIK (CSAT)', currentY, sec4Data);

      // 5. Linimasa Aktivitas
      const timelineRows = (effectiveTimeline || []).map((item: any) => [
        item.timestamp ? formatDate(item.timestamp, true) : '',
        item.user || '',
        item.activity || item.action || '',
        item.comment || item.notes || ''
      ]);

      if (timelineRows.length > 0) {
        currentY = (doc as any).lastAutoTable?.finalY || 200;
        if (currentY > 210) { doc.addPage(); currentY = 15; } else { currentY += 5; }

        autoTable(doc, {
          startY: currentY,
          head: [['Waktu', 'Pengguna', 'Aksi / Tahap', 'Catatan']],
          body: timelineRows,
          theme: 'striped',
          headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontSize: 8, fontStyle: 'bold' },
          styles: { fontSize: 7.5, cellPadding: 2, textColor: [30, 41, 59], lineColor: [226, 232, 240], lineWidth: 0.2 },
          columnStyles: { 0: { cellWidth: 32 }, 1: { cellWidth: 30, fontStyle: 'bold' }, 2: { cellWidth: 42 } },
          margin: { left: 14, right: 14 }
        });
      }

      // Add Footer with Page Numbers to All Pages
      const totalPages = (doc.internal as any).getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFontSize(7.5);
        doc.setFont('Helvetica', 'normal');
        doc.setTextColor(148, 163, 184); // slate-400
        
        doc.setDrawColor(226, 232, 240);
        doc.line(14, pageHeight - 12, pageWidth - 14, pageHeight - 12);

        doc.text('DMS VOC System — Dokumen Rahasia & Hak Milik PT Duta Mitra Solusindo', 14, pageHeight - 7);
        doc.text(`Halaman ${i} dari ${totalPages}`, pageWidth - 14, pageHeight - 7, { align: 'right' });
      }

      doc.save(`Laporan_VOC_${ticket.voc_number}.pdf`);
      onShowToast(`Laporan PDF eksekutif berhasil dibuat untuk ${ticket.voc_number}`, 'success');
    } catch (error: any) {
      console.error('PDF generation error:', error);
      onShowToast(`Gagal membuat PDF: ${error.message}`, 'error');
    }
  };

  // Executive-Grade Excel (.xlsx) Generator
  const handleExportExcel = async () => {
    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'DMS VOC Executive Portal';
      workbook.lastModifiedBy = 'PT Duta Mitra Solusindo';
      workbook.created = new Date();

      const worksheet = workbook.addWorksheet('Detail Kasus VOC', {
        views: [{ showGridLines: true }]
      });

      worksheet.columns = [
        { key: 'colA', width: 26 },
        { key: 'colB', width: 44 },
        { key: 'colC', width: 26 },
        { key: 'colD', width: 44 }
      ];

      // Header Banner Row 1: Slate 900
      const row1 = worksheet.addRow(['PT DUTA MITRA SOLUSINDO - EXECUTIVE VOC DOSSIER']);
      row1.height = 26;
      row1.getCell(1).font = { name: 'Segoe UI', size: 13, bold: true, color: { argb: 'FFFFFF' } };
      row1.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '0F172A' } };
      row1.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      worksheet.mergeCells(row1.number, 1, row1.number, 4);

      // Header Banner Row 2: Emerald 800 Subtitle
      const row2 = worksheet.addRow([`TIKET: #${ticket.voc_number}   |   STATUS: ${getDisplayStatus(ticket.status).toUpperCase()}   |   JENIS: ${(ticket.voc_type || 'Komplain').toUpperCase()}   |   HEALTH SCORE: ${ticket.healthScore !== undefined ? ticket.healthScore : 100}%   |   DICETAK: ${new Date().toLocaleDateString('id-ID')}`]);
      row2.height = 18;
      row2.getCell(1).font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: 'FFFFFF' } };
      row2.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '047857' } };
      row2.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      worksheet.mergeCells(row2.number, 1, row2.number, 4);

      worksheet.addRow([]); // Blank spacing row

      // Section Header Helper
      const addSectionHeader = (title: string) => {
        const row = worksheet.addRow([title]);
        row.height = 20;
        row.getCell(1).font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: 'FFFFFF' } };
        row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1E293B' } }; // slate-800
        row.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
        worksheet.mergeCells(row.number, 1, row.number, 4);
      };

      // Detail Row Helper
      let isEvenRow = false;
      const addDetailRow = (label1: string, val1: any, label2?: string, val2?: any) => {
        const row = worksheet.addRow(label2 ? [label1, val1 ?? '—', label2, val2 ?? '—'] : [label1, val1 ?? '—']);
        row.height = 19;
        const bgFill = isEvenRow ? 'F8FAFC' : 'FFFFFF';
        isEvenRow = !isEvenRow;

        row.getCell(1).font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: '475569' } };
        row.getCell(2).font = { name: 'Segoe UI', size: 8.5, color: { argb: '0F172A' } };
        row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgFill } };
        row.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgFill } };

        if (label2) {
          row.getCell(3).font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: '475569' } };
          row.getCell(4).font = { name: 'Segoe UI', size: 8.5, color: { argb: '0F172A' } };
          row.getCell(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgFill } };
          row.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgFill } };
        } else {
          worksheet.mergeCells(row.number, 2, row.number, 4);
        }
      };

      // 1. INFORMASI VOC
      addSectionHeader('1. INFORMASI DASAR & METADATA VOC');
      addDetailRow('Nomor Tiket', ticket.voc_number, 'Status Tiket', getDisplayStatus(ticket.status));
      addDetailRow('Jenis VOC', ticket.voc_type || 'Komplain', 'Cabang / Branch', ticket.branch);
      addDetailRow('Tanggal Diterima', ticket.received_date ? formatDate(ticket.received_date, true) : '—', 'Jam Kejadian', ticket.received_date ? formatTimeWIB(ticket.received_date) : '—');
      addDetailRow('Sumber Pengaduan', ticket.source, 'Prioritas', ticket.priority);
      addDetailRow('Customer Account', ticket.customer, 'Customer PIC', ticket.customer_pic);
      addDetailRow('Driver / Pengemudi', ticket.driver_name, 'Driver ID', ticket.driver_id);
      addDetailRow('Operation Lead', ticket.operation_lead, 'Kategori', ticket.category);
      addDetailRow('PIC Follow Up', ticket.pic_followup ? `${ticket.pic_followup} (${ticket.pic_followup_role || '—'})` : '—', 'Health Score', `${ticket.healthScore !== undefined ? ticket.healthScore : 100}%`);
      addDetailRow('Detail Keluhan', ticket.complaint_detail);
      worksheet.addRow([]);

      // 2. INVESTIGASI & RESOLUSI
      addSectionHeader('2. INVESTIGASI, VALIDASI & SOLUSI (CAPA)');
      addDetailRow('Hasil Validasi', ticket.validation_result || '—', 'Kategori Akar Masalah', ticket.root_cause_category || '—');
      addDetailRow('SMART Value Compliance', ticket.smart_value || '—', 'Problem ID / Issue', ticket.problem_id || '—');
      addDetailRow('Tanggal Respon (SLA)', ticket.response_date ? formatDate(ticket.response_date, true) : '—', 'Progress Status', ticket.progress_status || '—');
      addDetailRow('Catatan Investigasi', ticket.investigation_notes);
      addDetailRow('Tindakan Korektif (CAPA)', ticket.corrective_action);
      addDetailRow('Tindakan Preventif', ticket.preventive_action);
      addDetailRow('Solusi Akhir Pelanggan', ticket.solution);
      addDetailRow('Progress Notes', ticket.progress_notes);
      worksheet.addRow([]);

      // 3. PENUTUPAN & EVALUASI
      addSectionHeader('3. PENUTUPAN & EVALUASI BIMBINGAN DRIVER');
      addDetailRow('Tanggal Kesepakatan', ticket.agreement_date ? formatDate(ticket.agreement_date) : '—', 'Tanggal Pelaksanaan', ticket.execution_date ? formatDate(ticket.execution_date) : '—');
      addDetailRow('Tanggal Selesai (Completion)', ticket.completion_date ? formatDate(ticket.completion_date, true) : '—', 'Catatan Penutupan', ticket.closing_notes || '—');
      if (ticket.internal_notes) {
        addDetailRow('Catatan Internal', ticket.internal_notes);
      }
      worksheet.addRow([]);

      // 4. REVIEW MANAJEMEN & CSAT
      addSectionHeader('4. REVIEW OPERASIONAL & KEPUASAN PELANGGAN (CSAT)');
      addDetailRow('Direview Oleh', ticket.reviewer_name || ticket.reviewer || '—', 'Jabatan Reviewer', ticket.reviewer ? getReviewerRole(ticket.reviewer) : '—');
      addDetailRow('Tanggal Review', ticket.review_date ? formatDate(ticket.review_date, true) : '—', 'Evaluasi Reviewer', ticket.reviewer_rating ? `${ticket.reviewer_rating}/5 Bintang` : '—');
      addDetailRow('Catatan Reviewer', ticket.review_notes);
      const ratingVal = ticket.rating || feedback?.rating;
      addDetailRow('Rating CSAT Pelanggan', ratingVal ? `${ratingVal}/5 Bintang` : 'Menunggu Feedback', 'PIC Customer Feedback', feedback?.customer_pic || ticket.customer_pic || '—');
      addDetailRow('Komentar Pelanggan', ticket.feedback_comment || feedback?.comment || '—');
      worksheet.addRow([]);

      // 5. WORKFLOW TIMELINE LOGS
      addSectionHeader('5. WORKFLOW TIMELINE LOGS');
      const subHeader = worksheet.addRow(['Waktu & Tanggal', 'Pengguna', 'Aksi / Tahap', 'Catatan Detail']);
      subHeader.height = 19;
      subHeader.eachCell(cell => {
        cell.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: 'FFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '334155' } }; // slate-700
      });

      if (effectiveTimeline && effectiveTimeline.length > 0) {
        effectiveTimeline.forEach((item: any) => {
          const tRow = worksheet.addRow([
            item.timestamp ? formatDate(item.timestamp, true) : '',
            item.user || '',
            item.activity || item.action || '',
            item.comment || item.notes || ''
          ]);
          tRow.height = 18;
          tRow.eachCell(cell => {
            cell.font = { name: 'Segoe UI', size: 8.5 };
          });
        });
      } else {
        worksheet.addRow(['Tidak ada entri log linimasa.']);
      }

      // Add borders
      worksheet.eachRow(row => {
        row.eachCell(cell => {
          if (!cell.font) cell.font = { name: 'Segoe UI', size: 8.5 };
          cell.border = {
            top: { style: 'thin', color: { argb: 'E2E8F0' } },
            left: { style: 'thin', color: { argb: 'E2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'E2E8F0' } },
            right: { style: 'thin', color: { argb: 'E2E8F0' } }
          };
        });
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Laporan_Eksekutif_VOC_${ticket.voc_number}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      onShowToast(`Laporan Excel eksekutif berhasil dibuat untuk ${ticket.voc_number}`, 'success');
    } catch (err: any) {
      console.error('Error exporting Excel:', err);
      onShowToast(`Gagal mengekspor Excel: ${err.message}`, 'error');
    }
  };

  // Active status step calculation for visual stepper
  const activeIndex = getStatusStepIndex(ticket.status);

  // Stepper steps
  const stepsList = [
    { label: 'Open', key: 'OPEN' },
    { label: 'On Progress', key: 'ON PROGRESS' },
    { label: 'Complete', key: 'COMPLETE' },
    { label: 'Need Review', key: 'REVIEW' },
    { label: 'Done', key: 'DONE' }
  ];

  // Render priority badges helper
  let priorityBadge = 'bg-blue-50 text-blue-600 border-blue-100';
  if (ticket.priority === 'HIGH') priorityBadge = 'bg-rose-50 text-rose-600 border-rose-100 font-bold';

  let priorityText = 'Low';
  if (ticket.priority === 'HIGH') priorityText = 'High';

  // Render VOC Type badge helper
  const vocTypeVal = ticket.voc_type || 'Komplain';
  let vocTypeBadgeStyle = 'bg-purple-50 text-purple-700 border-purple-200';
  const normVocType = (ticket.voc_type || '').toUpperCase();
  if (normVocType === 'PRAISE' || normVocType === 'PUJIAN') {
    vocTypeBadgeStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  } else if (normVocType === 'SUGGESTION' || normVocType === 'SARAN') {
    vocTypeBadgeStyle = 'bg-blue-50 text-blue-700 border-blue-200';
  } else if (normVocType === 'CRITIQUE' || normVocType === 'KRITIK') {
    vocTypeBadgeStyle = 'bg-amber-50 text-amber-700 border-amber-200';
  }

  // Get mapped status style & icon
  const normalizedStatus = ticket.status ? ticket.status.toUpperCase() : 'OPEN';
  let statusBadgeStyle = 'bg-slate-100 text-slate-600 border-slate-200';
  if (normalizedStatus === 'OPEN' || normalizedStatus === 'NEW' || normalizedStatus === 'DRAFT') {
    statusBadgeStyle = 'bg-slate-100 text-slate-600 border-slate-200';
  } else if (['ON PROGRESS', 'ON_PROGRESS', 'UNDER INVESTIGATION', 'ACTION IN PROGRESS', 'RETURNED'].includes(normalizedStatus)) {
    statusBadgeStyle = 'bg-blue-50 text-blue-600 border-blue-200';
  } else if (normalizedStatus === 'COMPLETE') {
    statusBadgeStyle = 'bg-green-50 text-green-600 border-green-200';
  } else if (['REVIEW', 'NEED REVIEW', 'NEED_REVIEW', 'PENDING REVIEW', 'PENDING_REVIEW', 'WAITING APPROVAL'].includes(normalizedStatus)) {
    statusBadgeStyle = 'bg-orange-50 text-orange-600 border-orange-200';
  } else if (['DONE', 'CLOSED', 'APPROVED'].includes(normalizedStatus)) {
    statusBadgeStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }

  // Executive-Grade Reusable Field Renderers
  const InfoField = ({ label, value, fullWidth = false, className = '' }: { label: string; value: React.ReactNode; fullWidth?: boolean; className?: string }) => (
    <div className={`space-y-0.5 ${fullWidth ? 'col-span-full' : ''} ${className}`}>
      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
        {label}
      </span>
      <div className="text-slate-800 text-xs font-semibold leading-snug">
        {value !== undefined && value !== null && value !== '' ? value : <span className="text-slate-300 font-normal">—</span>}
      </div>
    </div>
  );

  const TextBoxField = ({ label, value, highlight = false }: { label: string; value: string | null | undefined; highlight?: boolean }) => (
    <div className="space-y-1">
      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
        {label}
      </span>
      <div className={`p-2.5 rounded-xl text-xs leading-relaxed whitespace-pre-wrap ${
        highlight 
          ? 'bg-blue-50/50 border border-blue-100 text-blue-950 font-normal' 
          : 'bg-slate-50/70 border border-slate-200/70 text-slate-700 font-normal'
      }`}>
        {value && value.trim() ? value : <span className="text-slate-300 italic font-normal">—</span>}
      </div>
    </div>
  );

  return (
    <div className="space-y-4 font-sans print:bg-white print:p-0 print:space-y-4">
      {/* Printable page styling injection */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #print-area, #print-area * {
            visibility: visible;
          }
          #print-area {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: white;
            color: black;
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Control Actions Header (Hidden during Print) */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-3.5 md:p-4 rounded-2xl border border-slate-200/80 shadow-xs no-print">
        <button
          onClick={() => onNavigate('registry')}
          className="px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-xl border border-slate-200 transition-colors flex items-center gap-2 text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to VOC Registry
        </button>

        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          {/* Active Workflow Action Button */}
          {(() => {
            const norm = ticket.status ? ticket.status.toUpperCase() : 'OPEN';
            if (norm === 'COMPLETE' || norm === 'REVIEW' || norm === 'NEED REVIEW' || norm === 'NEED_REVIEW' || norm === 'PENDING REVIEW' || norm === 'PENDING_REVIEW' || norm === 'WAITING APPROVAL') {
              return (
                <button
                  onClick={() => {
                    setApprovalDecision('Approve');
                    setApprovalComment('');
                  }}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-100 flex items-center gap-1.5 cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5" />
                  Review VOC
                </button>
              );
            }
            return null;
          })()}

          <button
            onClick={handlePrint}
            className="flex-1 sm:flex-initial px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-100 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print Case
          </button>

          <button
            onClick={handleExportPDF}
            className="flex-1 sm:flex-initial px-3.5 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl border border-slate-200 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-rose-500" />
            Export PDF
          </button>

          <button
            onClick={handleExportExcel}
            className="flex-1 sm:flex-initial px-3.5 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl border border-slate-200 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Redesigned 2-Column Command Detail Layout */}
      <div id="print-area" className="bg-white p-5 md:p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5 print:p-0 print:border-none print:shadow-none">
        
        {/* EXECUTIVE COMMAND HEADER */}
        <div className="pb-4 border-b border-slate-150">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 bg-slate-900 text-white rounded text-[10px] font-black uppercase tracking-wider">
                  DMS VOC DOSSIER
                </span>
                <span className={`px-2.5 py-0.5 border rounded-full text-[10px] font-bold uppercase tracking-wider ${statusBadgeStyle}`}>
                  Status: {getDisplayStatus(ticket.status)}
                </span>
                <span className={`px-2.5 py-0.5 border rounded-full text-[10px] font-bold uppercase tracking-wider ${vocTypeBadgeStyle}`}>
                  Jenis: {vocTypeVal}
                </span>
                <span className={`px-2.5 py-0.5 border rounded-full text-[10px] font-bold uppercase tracking-wider ${priorityBadge}`}>
                  Prioritas {priorityText}
                </span>
              </div>
              
              <div className="flex items-baseline gap-3">
                <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight font-mono">
                  #{ticket.voc_number}
                </h1>
                <span className="text-xs text-slate-500 font-bold hidden sm:inline">
                  {ticket.customer ? `• ${ticket.customer}` : ''} {ticket.branch ? `(${ticket.branch})` : ''}
                </span>
              </div>
            </div>

            {/* Health Score Pill Widget */}
            <div className="flex items-center gap-3 bg-slate-50/80 border border-slate-200/70 px-4 py-2 rounded-xl no-print shrink-0">
              <div className="text-right">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Health Index</span>
                <span className="text-xs font-bold text-slate-600">
                  {(ticket.healthScore || 100) >= 80 ? '🟢 Prima' : (ticket.healthScore || 100) >= 60 ? '🟡 Perhatian' : '🔴 Kritis'}
                </span>
              </div>
              <div className="h-8 w-px bg-slate-200" />
              <div className="text-center">
                <span className={`text-2xl font-black font-mono leading-none ${
                  (ticket.healthScore || 100) >= 80 ? 'text-emerald-600' :
                  (ticket.healthScore || 100) >= 60 ? 'text-amber-600' : 'text-rose-600'
                }`}>
                  {ticket.healthScore !== undefined ? ticket.healthScore : 100}%
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 2-COLUMN EXECUTIVE GRID */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          
          {/* KOLOM KIRI (KONTEN UTAMA KASUS, lg:col-span-7 xl:col-span-8 space-y-4) */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-4">
            
            {/* CARD 1: INFORMASI DASAR & KELUHAN (STEP 1) */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-4 space-y-3.5 shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-black text-xs">
                    1
                  </div>
                  <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Informasi Tiket & Keluhan Pelanggan
                  </h2>
                </div>
                <div className="text-[11px] text-slate-400 font-medium">
                  {ticket.received_date ? formatDate(ticket.received_date, true) : '—'}
                </div>
              </div>

              {/* Rapat 4-Kolom Metadata Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                <InfoField label="Customer Account" value={ticket.customer} />
                <InfoField label="Customer PIC" value={ticket.customer_pic} />
                <InfoField label="Cabang / Branch" value={ticket.branch} />
                <InfoField label="Sumber Pengaduan" value={ticket.source} />
                <InfoField label="Driver / Pengemudi" value={ticket.driver_name ? `${ticket.driver_name} (ID: ${ticket.driver_id || '—'})` : '—'} />
                <InfoField label="Operation Lead" value={ticket.operation_lead} />
                <InfoField label="Kategori Keluhan" value={ticket.category} />
                <InfoField label="PIC Follow Up" value={ticket.pic_followup ? `${ticket.pic_followup} (${ticket.pic_followup_role || '—'})` : '—'} />
              </div>

              {/* Detail Keluhan Pelanggan */}
              <div className="pt-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
                  Ringkasan / Detail Masalah Pelanggan
                </span>
                <div className="p-3 bg-slate-50/70 border border-slate-200/70 rounded-xl text-xs text-slate-800 leading-relaxed font-normal whitespace-pre-wrap">
                  {ticket.complaint_detail && ticket.complaint_detail.trim() ? ticket.complaint_detail : <span className="text-slate-300 italic">—</span>}
                </div>
              </div>

              {/* Lampiran Bukti Mini Widget */}
              <div className="pt-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
                  Bukti Lampiran
                </span>
                {ticket.attachment_url ? (
                  <div className="p-2.5 bg-slate-50 border border-slate-200/70 rounded-xl flex items-center justify-between gap-3 max-w-md">
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      {ticket.attachment_url.toLowerCase().match(/\.(jpg|jpeg|png|webp|gif)/) || ticket.attachment_url.startsWith('data:image') ? (
                        <button
                          type="button"
                          onClick={() => openPreview(ticket.attachment_url!, 'Lampiran Bukti Keluhan')}
                          className="shrink-0 group relative block cursor-pointer"
                          title="Klik untuk memperbesar gambar"
                        >
                          <img
                            src={formatAttachmentUrl(ticket.attachment_url)}
                            alt="Lampiran"
                            referrerPolicy="no-referrer"
                            onError={() => setImageLoadError(true)}
                            className="w-9 h-9 rounded-lg object-cover border border-slate-200 group-hover:opacity-85 transition-opacity"
                          />
                        </button>
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-500 shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                      )}
                      <div className="text-left overflow-hidden">
                        <button
                          type="button"
                          onClick={() => openPreview(ticket.attachment_url!, 'Lampiran Bukti Keluhan')}
                          className="text-xs text-blue-600 font-bold hover:underline truncate block text-left cursor-pointer"
                        >
                          {ticket.attachment_url.split('/').pop() || 'Lihat Lampiran'}
                        </button>
                        <span className="text-[10px] text-slate-400 block">Dokumen / Foto Pendukung</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openPreview(ticket.attachment_url!, 'Lampiran Bukti Keluhan')}
                      className="px-2.5 py-1 bg-white hover:bg-blue-50 text-blue-700 text-xs font-bold rounded-lg border border-slate-200 transition-colors flex items-center gap-1 shrink-0 cursor-pointer shadow-2xs"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Preview
                    </button>
                  </div>
                ) : (
                  <div className="text-xs text-slate-400 italic font-medium">Tidak ada berkas lampiran terunggah.</div>
                )}
              </div>
            </div>

            {/* CARD 2: INVESTIGASI & CAPA (STEP 2) */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-4 space-y-3.5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-2.5 gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-black text-xs">
                    2
                  </div>
                  <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Investigasi & Tindakan Korektif (CAPA)
                  </h2>
                </div>
                {ticket.response_date && (
                  <div className="flex items-center gap-1 text-[11px] text-slate-500 font-medium">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Respon: <strong>{formatDate(ticket.response_date, true)}</strong></span>
                  </div>
                )}
              </div>

              {/* Strip Validasi & SMART Value */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/50 p-2.5 rounded-xl border border-slate-100">
                <InfoField 
                  label="Hasil Validasi" 
                  value={
                    ticket.validation_result ? (
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase tracking-wider ${
                        ticket.validation_result === 'VALID' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}>
                        {ticket.validation_result}
                      </span>
                    ) : '—'
                  } 
                />
                <InfoField label="Akar Masalah" value={ticket.root_cause_category} />
                <InfoField 
                  label="SMART Value" 
                  value={
                    ticket.smart_value ? (
                      <span className="font-extrabold text-slate-700">
                        {ticket.smart_value}
                      </span>
                    ) : '—'
                  } 
                />
                <InfoField label="Status Progress" value={ticket.progress_status || '—'} />
              </div>

              {/* Grid 2-Kolom CAPA & Solusi */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <TextBoxField label="Catatan Investigasi Lapangan" value={ticket.investigation_notes} />
                <TextBoxField label="Solusi Akhir Pelanggan" value={ticket.solution} highlight />
                <TextBoxField label="Tindakan Korektif (Corrective)" value={ticket.corrective_action} />
                <TextBoxField label="Tindakan Preventif (Preventive)" value={ticket.preventive_action} />
              </div>

              {ticket.progress_notes && (
                <div className="pt-1">
                  <TextBoxField label="Catatan Perkembangan (Progress Notes)" value={ticket.progress_notes} />
                </div>
              )}

              {/* Dokumen Bukti Pembinaan Driver (Absen & Notulensi) */}
              <div className="pt-2 border-t border-slate-100/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                    Dokumen Bukti Pembinaan Driver (Step 2)
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">Absen & Notulensi</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Dokumen Absen */}
                  <div className="p-2.5 bg-slate-50 border border-slate-200/70 rounded-xl flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      {ticket.attendance_doc_url ? (
                        !(ticket.attendance_doc_url || '').toLowerCase().endsWith('.pdf') ? (
                          <button
                            type="button"
                            onClick={() => openPreview(ticket.attendance_doc_url!, 'Dokumen Absen Pembinaan Driver')}
                            className="shrink-0 group cursor-pointer"
                          >
                            <img
                              src={formatAttachmentUrl(ticket.attendance_doc_url)}
                              alt="Absen"
                              onError={() => setImageLoadError(true)}
                              className="w-9 h-9 rounded-lg object-cover border border-slate-200 group-hover:opacity-85"
                            />
                          </button>
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-500 shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                        )
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                      )}
                      <div className="text-left overflow-hidden">
                        <span className="text-xs font-bold text-slate-700 block truncate">
                          {ticket.attendance_doc_url ? (ticket.attendance_doc_url.split('/').pop() || 'Dokumen Absen') : 'Dokumen Absen'}
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          {ticket.attendance_doc_url ? 'Daftar Hadir Driver' : 'Belum diunggah'}
                        </span>
                      </div>
                    </div>
                    {ticket.attendance_doc_url && (
                      <button
                        type="button"
                        onClick={() => openPreview(ticket.attendance_doc_url!, 'Dokumen Absen Pembinaan Driver')}
                        className="px-2.5 py-1 bg-white hover:bg-blue-50 text-blue-700 text-xs font-bold rounded-lg border border-slate-200 transition-colors flex items-center gap-1 shrink-0 cursor-pointer shadow-2xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Preview
                      </button>
                    )}
                  </div>

                  {/* Dokumen Notulensi */}
                  <div className="p-2.5 bg-slate-50 border border-slate-200/70 rounded-xl flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      {ticket.minutes_doc_url ? (
                        !(ticket.minutes_doc_url || '').toLowerCase().endsWith('.pdf') ? (
                          <button
                            type="button"
                            onClick={() => openPreview(ticket.minutes_doc_url!, 'Dokumen Notulensi Pembinaan Driver')}
                            className="shrink-0 group cursor-pointer"
                          >
                            <img
                              src={formatAttachmentUrl(ticket.minutes_doc_url)}
                              alt="Notulensi"
                              onError={() => setImageLoadError(true)}
                              className="w-9 h-9 rounded-lg object-cover border border-slate-200 group-hover:opacity-85"
                            />
                          </button>
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-teal-50 border border-teal-100 flex items-center justify-center text-teal-600 shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                        )
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                      )}
                      <div className="text-left overflow-hidden">
                        <span className="text-xs font-bold text-slate-700 block truncate">
                          {ticket.minutes_doc_url ? (ticket.minutes_doc_url.split('/').pop() || 'Dokumen Notulensi') : 'Dokumen Notulensi'}
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          {ticket.minutes_doc_url ? 'Notulensi Coaching' : 'Belum diunggah'}
                        </span>
                      </div>
                    </div>
                    {ticket.minutes_doc_url && (
                      <button
                        type="button"
                        onClick={() => openPreview(ticket.minutes_doc_url!, 'Dokumen Notulensi Pembinaan Driver')}
                        className="px-2.5 py-1 bg-white hover:bg-blue-50 text-blue-700 text-xs font-bold rounded-lg border border-slate-200 transition-colors flex items-center gap-1 shrink-0 cursor-pointer shadow-2xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Preview
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* CARD 3: PENUTUPAN KASUS & BIMBINGAN (STEP 3) */}
            {(() => {
              const isStep3Pending = activeIndex < 2;
              return (
                <div className={`bg-white rounded-xl border border-slate-200/80 p-4 space-y-3.5 shadow-2xs ${isStep3Pending ? 'opacity-65' : ''}`}>
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-black text-xs">
                        3
                      </div>
                      <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                        Penutupan Kasus & Bimbingan Pengemudi
                        {isStep3Pending && <span className="text-[10px] text-slate-400 font-normal normal-case">(Pending)</span>}
                      </h2>
                    </div>
                    {!isStep3Pending && ticket.completion_date && (
                      <div className="text-[11px] text-slate-500 font-medium">
                        Selesai: <strong>{formatDate(ticket.completion_date, true)}</strong>
                      </div>
                    )}
                  </div>

                  {isStep3Pending ? (
                    <div className="p-3 bg-slate-50 rounded-xl text-xs text-slate-400 italic">
                      🔒 Belum mencapai tahap penutupan. Selesaikan investigasi & tindakan korektif terlebih dahulu.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <InfoField 
                          label="Kesepakatan Bimbingan Driver" 
                          value={ticket.agreement_date ? formatDate(ticket.agreement_date) : '—'} 
                        />
                        <InfoField 
                          label="Pelaksanaan Bimbingan Driver" 
                          value={ticket.execution_date ? formatDate(ticket.execution_date) : '—'} 
                        />
                      </div>
                      <TextBoxField label="Catatan Penutupan Kasus" value={ticket.closing_notes} />

                      {/* Catatan Internal (Khusus Admin / OL) */}
                      {(user?.role === 'Administrator' || user?.role === 'Operation Lead') && ticket.internal_notes && (
                        <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/70 space-y-1">
                          <span className="text-[10px] uppercase font-bold text-amber-900 tracking-wider flex items-center gap-1.5">
                            <Shield className="w-3 h-3 text-amber-700" />
                            Catatan Internal (Khusus Admin & Lead)
                          </span>
                          <p className="text-xs text-slate-800 whitespace-pre-wrap font-medium">
                            {ticket.internal_notes}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

          </div>

          {/* KOLOM KANAN (SIDEBAR EKSEKUTIF / COMMAND & CONTROLS, lg:col-span-5 xl:col-span-4 space-y-4) */}
          <div className="lg:col-span-5 xl:col-span-4 space-y-4">
            
            {/* WIDGET 1: STEPPER STATUS ALUR KERJA */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-4 space-y-3 shadow-2xs no-print">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Alur Tahapan Kasus (Workflow)
              </span>
              <div className="space-y-2">
                {stepsList.map((step, idx) => {
                  const isCompleted = idx < activeIndex;
                  const isActive = idx === activeIndex;

                  return (
                    <div 
                      key={step.key} 
                      className={`flex items-center gap-3 p-2 rounded-xl transition-colors ${
                        isActive ? 'bg-blue-50/80 border border-blue-200' :
                        isCompleted ? 'bg-slate-50/60' : 'opacity-40'
                      }`}
                    >
                      <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                        isCompleted ? 'bg-emerald-500 text-white' :
                        isActive ? 'bg-blue-600 text-white ring-2 ring-blue-200' :
                        'bg-slate-200 text-slate-500'
                      }`}>
                        {isCompleted ? <CheckCircle2 className="w-3.5 h-3.5 text-white" /> : idx + 1}
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className={`text-xs block truncate ${
                          isActive ? 'font-black text-blue-900' :
                          isCompleted ? 'font-bold text-slate-800' :
                          'font-medium text-slate-400'
                        }`}>
                          {step.label}
                        </span>
                      </div>
                      {isActive && (
                        <span className="text-[10px] font-black uppercase tracking-wider text-blue-600 bg-blue-100/80 px-2 py-0.5 rounded-full shrink-0">
                          Active
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* WIDGET 2: SLA MONITOR STRIP */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-4 space-y-3 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                SLA Compliance Tracking
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/60 space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Respon (24h)</span>
                  <div className="font-extrabold text-xs">
                    {ticket.responseSLAStatus === 'MET_SLA' ? (
                      <span className="text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Met SLA
                      </span>
                    ) : ticket.responseSLAStatus === 'BREACHED' ? (
                      <span className="text-rose-600 flex items-center gap-1">
                        <AlertOctagon className="w-3.5 h-3.5 text-rose-600" /> Over SLA
                      </span>
                    ) : (
                      <span className="text-slate-500">Dalam Target</span>
                    )}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/60 space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Resolusi (72h)</span>
                  <div className="font-extrabold text-xs">
                    {ticket.resolutionSLAStatus === 'MET_SLA' ? (
                      <span className="text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Met SLA
                      </span>
                    ) : ticket.resolutionSLAStatus === 'BREACHED' ? (
                      <span className="text-rose-600 flex items-center gap-1">
                        <AlertOctagon className="w-3.5 h-3.5 text-rose-600" /> Over SLA
                      </span>
                    ) : (
                      <span className="text-slate-500">Dalam Target</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* WIDGET 3: REVIEW OPERASIONAL & EVALUASI */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Review & Pengesahan
                </span>
                {ticket.review_date ? (
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    Approved ✓
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                    {activeIndex >= 3 ? 'Siap Direview' : 'Menunggu Selesai'}
                  </span>
                )}
              </div>

              {ticket.review_date ? (
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-bold">Reviewer:</span>
                    <span className="font-bold text-slate-800">{ticket.reviewer_name || ticket.reviewer || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-bold">Jabatan:</span>
                    <span className="font-medium text-slate-600">{ticket.reviewer ? getReviewerRole(ticket.reviewer) : '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-bold">Tanggal:</span>
                    <span className="font-mono text-slate-700">{formatDate(ticket.review_date, true)}</span>
                  </div>
                  {ticket.reviewer_rating && (
                    <div className="flex justify-between items-center pt-1 border-t border-slate-100">
                      <span className="text-slate-400 font-bold">Skor Evaluasi:</span>
                      <span className="font-black text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                        {ticket.reviewer_rating} / 5 ⭐
                      </span>
                    </div>
                  )}
                  {ticket.review_notes && (
                    <div className="p-2.5 bg-slate-50 rounded-xl text-xs text-slate-700 italic border border-slate-100">
                      "{ticket.review_notes}"
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Tiket ini belum melalui peninjauan review operasional oleh Function Head atau Operation Lead.
                  </p>
                  {/* Action Review Button if applicable */}
                  {(() => {
                    const norm = ticket.status ? ticket.status.toUpperCase() : 'OPEN';
                    if (norm === 'COMPLETE' || norm === 'REVIEW' || norm === 'NEED REVIEW' || norm === 'NEED_REVIEW' || norm === 'PENDING REVIEW' || norm === 'PENDING_REVIEW' || norm === 'WAITING APPROVAL') {
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            setApprovalDecision('Approve');
                            setApprovalComment('');
                          }}
                          className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          Lakukan Review Sekarang
                        </button>
                      );
                    }
                    return null;
                  })()}
                </div>
              )}
            </div>

            {/* WIDGET 4: CUSTOMER FEEDBACK (CSAT) */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Kepuasan Pelanggan (CSAT)
                </span>
                {(ticket.rating || feedback?.rating) ? (
                  <span className="text-[10px] font-black text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                    {ticket.rating || feedback?.rating}/5 ⭐
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                    Pending
                  </span>
                )}
              </div>

              {(ticket.rating || feedback?.rating) ? (
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 text-amber-500 text-base">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <span key={i}>{i < (ticket.rating || feedback?.rating || 0) ? '★' : '☆'}</span>
                    ))}
                    <span className="text-xs font-bold text-slate-700 ml-1">
                      ({ticket.rating || feedback?.rating} dari 5)
                    </span>
                  </div>
                  {(ticket.feedback_comment || feedback?.comment) && (
                    <div className="p-2.5 bg-emerald-50/50 rounded-xl border border-emerald-100 text-xs text-slate-800 italic">
                      "{ticket.feedback_comment || feedback?.comment}"
                    </div>
                  )}
                  <div className="text-[11px] text-slate-400 flex justify-between pt-1">
                    <span>PIC: <strong>{feedback?.customer_pic || ticket.customer_pic || '—'}</strong></span>
                    <span>{feedback?.submitted_at ? formatDate(feedback.submitted_at, true) : '—'}</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 text-xs text-slate-500">
                  <p className="text-[11px]">Bagikan tautan ini ke pelanggan untuk rating kepuasan:</p>
                  <div className="flex items-center gap-1.5 no-print">
                    <input
                      type="text"
                      readOnly
                      value={`${typeof window !== 'undefined' ? window.location.origin : ''}/?feedback=${ticket.voc_number}`}
                      className="bg-slate-50 border border-slate-200 px-2 py-1.5 rounded-lg text-[11px] font-mono select-all focus:outline-none flex-1 text-slate-700 truncate"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof window !== 'undefined') {
                          navigator.clipboard.writeText(`${window.location.origin}/?feedback=${ticket.voc_number}`);
                        }
                        onShowToast('Tautan feedback berhasil disalin!', 'success');
                      }}
                      className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shrink-0 transition-colors cursor-pointer"
                    >
                      Salin
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* WIDGET 5: LIVE TIMELINE AUDIT LOG (Collapsible) */}
            <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden shadow-2xs">
              <button
                type="button"
                onClick={() => setIsTimelineExpanded(!isTimelineExpanded)}
                className="w-full flex items-center justify-between p-3.5 bg-slate-50/60 hover:bg-slate-100/80 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-500" />
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Timeline Audit Logs
                  </span>
                  <span className="text-[11px] text-slate-400 font-semibold">
                    ({effectiveTimeline.length})
                  </span>
                </div>
                {isTimelineExpanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
              </button>

              {isTimelineExpanded && (
                <div className="p-3.5 space-y-3 max-h-80 overflow-y-auto border-t border-slate-100">
                  {effectiveTimeline.length > 0 ? (
                    effectiveTimeline.map((time: any, idx: number) => (
                      <div key={time.id || idx} className="text-xs pb-2.5 border-b border-slate-100 last:border-b-0 last:pb-0 space-y-1">
                        <div className="flex items-center justify-between gap-1 text-[10px]">
                          <span className="font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                            {time.activity}
                          </span>
                          <span className="font-mono text-slate-400">{formatDate(time.timestamp, true)}</span>
                        </div>
                        <p className="text-slate-600 font-medium text-[11px] leading-relaxed">
                          <strong className="text-slate-800">{time.user}:</strong> "{time.comment}"
                        </p>
                      </div>
                    ))
                  ) : (
                    <div className="text-xs text-slate-400 italic text-center py-2">Tidak ada log.</div>
                  )}
                </div>
              )}
            </div>

          </div>

        </div>

      </div>

      {/* Detail View Executive 2-Panel Review Modal Overlay */}
      {approvalDecision && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4 animate-fade-in no-print overflow-y-auto">
          <form
            onSubmit={handleApprovalSubmit}
            className="bg-white rounded-2xl md:rounded-3xl shadow-2xl border border-slate-200 max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-slide-up"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-50/90 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-800">Verifikasi & Review VOC #{ticket.voc_number}</h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                      {ticket.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Tinjau 3 dokumen pembuktian dan tetapkan evaluasi penanganan operasional.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setApprovalDecision(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
                title="Tutup Modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body: 2 Panel Grid */}
            <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-y-auto divide-y md:divide-y-0 md:divide-x divide-slate-200">
              {/* Left Panel: 3 Dokumen Bukti Pratinjau (md:col-span-6) */}
              <div className="md:col-span-6 p-5 bg-slate-50/40 flex flex-col space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-blue-600" />
                    Pratinjau Dokumen Bukti (3 Lampiran)
                  </span>
                  <span className="text-[10px] text-slate-400 font-semibold">
                    {[ticket.attachment_url, ticket.attendance_doc_url, ticket.minutes_doc_url].filter(Boolean).length}/3 Tersedia
                  </span>
                </div>

                {/* 3 Document Tabs */}
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-200/70 rounded-xl">
                  {/* Tab 1: Bukti Keluhan */}
                  <button
                    type="button"
                    onClick={() => { setActiveReviewTab('complaint'); setImageLoadError(false); }}
                    className={`py-2 px-2 rounded-lg text-left transition-all cursor-pointer flex flex-col ${
                      activeReviewTab === 'complaint'
                        ? 'bg-white text-blue-900 shadow-xs font-bold'
                        : 'text-slate-600 hover:bg-white/60 font-medium'
                    }`}
                  >
                    <span className="text-[11px] truncate">1. Bukti Keluhan</span>
                    <span className="text-[9px] flex items-center gap-1 mt-0.5">
                      {ticket.attachment_url ? (
                        <span className="text-emerald-600 font-bold">● Ada</span>
                      ) : (
                        <span className="text-slate-400">○ Kosong</span>
                      )}
                    </span>
                  </button>

                  {/* Tab 2: Dokumen Absen */}
                  <button
                    type="button"
                    onClick={() => { setActiveReviewTab('attendance'); setImageLoadError(false); }}
                    className={`py-2 px-2 rounded-lg text-left transition-all cursor-pointer flex flex-col ${
                      activeReviewTab === 'attendance'
                        ? 'bg-white text-indigo-900 shadow-xs font-bold'
                        : 'text-slate-600 hover:bg-white/60 font-medium'
                    }`}
                  >
                    <span className="text-[11px] truncate">2. Dokumen Absen</span>
                    <span className="text-[9px] flex items-center gap-1 mt-0.5">
                      {ticket.attendance_doc_url ? (
                        <span className="text-emerald-600 font-bold">● Ada</span>
                      ) : (
                        <span className="text-slate-400">○ Kosong</span>
                      )}
                    </span>
                  </button>

                  {/* Tab 3: Dokumen Notulensi */}
                  <button
                    type="button"
                    onClick={() => { setActiveReviewTab('minutes'); setImageLoadError(false); }}
                    className={`py-2 px-2 rounded-lg text-left transition-all cursor-pointer flex flex-col ${
                      activeReviewTab === 'minutes'
                        ? 'bg-white text-teal-900 shadow-xs font-bold'
                        : 'text-slate-600 hover:bg-white/60 font-medium'
                    }`}
                  >
                    <span className="text-[11px] truncate">3. Notulensi</span>
                    <span className="text-[9px] flex items-center gap-1 mt-0.5">
                      {ticket.minutes_doc_url ? (
                        <span className="text-emerald-600 font-bold">● Ada</span>
                      ) : (
                        <span className="text-slate-400">○ Kosong</span>
                      )}
                    </span>
                  </button>
                </div>

                {/* Document Viewer Frame */}
                <div className="flex-1 min-h-[300px] bg-slate-900/5 rounded-2xl border border-slate-200/80 p-3 flex flex-col items-center justify-center relative overflow-hidden">
                  {(() => {
                    const currentDocUrl = activeReviewTab === 'complaint'
                      ? ticket.attachment_url
                      : activeReviewTab === 'attendance'
                      ? ticket.attendance_doc_url
                      : ticket.minutes_doc_url;

                    const docLabel = activeReviewTab === 'complaint'
                      ? 'Lampiran Bukti Keluhan'
                      : activeReviewTab === 'attendance'
                      ? 'Dokumen Absen Pembinaan Driver'
                      : 'Dokumen Notulensi Pembinaan Driver';

                    if (!currentDocUrl) {
                      return (
                        <div className="flex flex-col items-center justify-center text-center p-6 space-y-2">
                          <div className="w-12 h-12 rounded-full bg-slate-200/80 flex items-center justify-center text-slate-400">
                            <FileText className="w-6 h-6" />
                          </div>
                          <h4 className="text-xs font-bold text-slate-700">Berkas Belum Diunggah</h4>
                          <p className="text-[11px] text-slate-400 max-w-xs leading-relaxed">
                            {activeReviewTab === 'complaint'
                              ? 'Tidak ada bukti keluhan awal yang dilampirkan pada Step 1.'
                              : activeReviewTab === 'attendance'
                              ? 'Operation Lead belum melampirkan dokumen absen pembinaan di Step 2.'
                              : 'Operation Lead belum melampirkan dokumen notulensi bimbingan di Step 2.'}
                          </p>
                        </div>
                      );
                    }

                    const isPdf = currentDocUrl.toLowerCase().endsWith('.pdf');
                    const isImg = currentDocUrl.toLowerCase().match(/\.(jpg|jpeg|png|webp|gif)/) || currentDocUrl.startsWith('data:image');

                    return (
                      <div className="w-full h-full flex flex-col items-center justify-between space-y-2">
                        <div className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-600 px-1">
                          <span className="truncate max-w-[200px] font-mono text-[10px]">
                            {currentDocUrl.split('/').pop() || currentDocUrl}
                          </span>
                          <a
                            href={formatAttachmentUrl(currentDocUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-600 hover:underline flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Buka di Tab Baru
                          </a>
                        </div>

                        <div className="flex-1 w-full flex items-center justify-center overflow-hidden max-h-[300px]">
                          {isImg ? (
                            <img
                              src={formatAttachmentUrl(currentDocUrl)}
                              alt={docLabel}
                              onError={() => setImageLoadError(true)}
                              className="max-h-[290px] max-w-full rounded-xl object-contain shadow-xs border border-slate-200 bg-white"
                            />
                          ) : isPdf ? (
                            <iframe
                              src={formatAttachmentUrl(currentDocUrl)}
                              title={docLabel}
                              className="w-full h-[290px] rounded-xl border border-slate-200 bg-white"
                            />
                          ) : (
                            <div className="text-center p-4">
                              <FileText className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                              <span className="text-xs font-bold text-slate-700 block mb-2">{docLabel}</span>
                              <a
                                href={formatAttachmentUrl(currentDocUrl)}
                                target="_blank"
                                rel="noreferrer"
                                className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1"
                              >
                                Unduh / Lihat Berkas
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Right Panel: Keputusan & Evaluasi Reviewer (md:col-span-6) */}
              <div className="md:col-span-6 p-5 bg-white flex flex-col justify-between space-y-4">
                <div className="space-y-3.5">
                  {/* Executive Briefing Card */}
                  <div className="bg-slate-50/90 rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
                    {/* Header Context: Customer, Driver, OL & Badges */}
                    <div className="p-3 bg-slate-100/80 border-b border-slate-200/80 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                          Ringkasan Penanganan & Resolusi OL
                        </span>
                        <div className="flex items-center gap-1.5">
                          {ticket.category && (
                            <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200/60">
                              {ticket.category}
                            </span>
                          )}
                          <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                            ticket.priority === 'HIGH'
                              ? 'bg-rose-100 text-rose-700 border border-rose-200'
                              : 'bg-slate-200 text-slate-700 border border-slate-300/60'
                          }`}>
                            {ticket.priority || 'NORMAL'}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-[11px] pt-0.5">
                        <div className="min-w-0">
                          <span className="text-[9px] text-slate-400 block font-medium">Customer</span>
                          <span className="font-bold text-slate-800 truncate block" title={ticket.customer}>
                            {ticket.customer}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[9px] text-slate-400 block font-medium">Pengemudi</span>
                          <span className="font-bold text-slate-800 truncate block" title={ticket.driver_name || ticket.driver_id || '—'}>
                            {ticket.driver_name || ticket.driver_id || '—'}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[9px] text-slate-400 block font-medium">Operation Lead</span>
                          <span className="font-bold text-slate-800 truncate block" title={ticket.operation_lead || '—'}>
                            {ticket.operation_lead || '—'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 4 Strategic Key Points (Scannable for Reviewer) */}
                    <div className="p-3 space-y-2.5 max-h-[220px] overflow-y-auto text-xs">
                      {/* Poin 1: Kronologi Keluhan */}
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold text-amber-800 uppercase tracking-wide">
                          <AlertCircle className="w-3 h-3 text-amber-600 shrink-0" />
                          <span>1. Kronologi Keluhan Customer</span>
                        </div>
                        <div className="text-[11px] font-medium text-slate-700 bg-white p-2.5 rounded-xl border border-amber-200/50 leading-relaxed shadow-2xs">
                          {ticket.complaint_detail || <span className="text-slate-400 italic">— Belum diisi oleh OL —</span>}
                        </div>
                      </div>

                      {/* Poin 2: Analisis Akar Masalah (Root Cause) */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-bold text-indigo-800 uppercase tracking-wide">
                          <span className="flex items-center gap-1.5">
                            <Search className="w-3 h-3 text-indigo-600 shrink-0" />
                            <span>2. Analisis Akar Masalah (Root Cause)</span>
                          </span>
                          {ticket.root_cause_category && (
                            <span className="text-[9px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/60 normal-case">
                              {ticket.root_cause_category}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-medium text-slate-700 bg-white p-2.5 rounded-xl border border-indigo-200/50 leading-relaxed shadow-2xs">
                          {ticket.investigation_notes || <span className="text-slate-400 italic">— Belum diisi oleh OL —</span>}
                        </div>
                      </div>

                      {/* Poin 3: Tindakan Korektif (CAPA) */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-bold text-blue-800 uppercase tracking-wide">
                          <span className="flex items-center gap-1.5">
                            <Wrench className="w-3 h-3 text-blue-600 shrink-0" />
                            <span>3. Tindakan Korektif (CAPA)</span>
                          </span>
                          <span className="text-[9px] text-emerald-600 font-semibold normal-case">
                            ✓ Cross-check Bukti di Panel Kiri
                          </span>
                        </div>
                        <div className="text-[11px] font-medium text-slate-700 bg-white p-2.5 rounded-xl border border-blue-200/50 leading-relaxed shadow-2xs">
                          {ticket.corrective_action || <span className="text-slate-400 italic">— Belum diisi oleh OL —</span>}
                        </div>
                      </div>

                      {/* Poin 4: Tindakan Preventif & Kesepakatan Customer */}
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-800 uppercase tracking-wide">
                          <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span>4. Tindakan Preventif & Kesepakatan Customer</span>
                        </div>
                        <div className="text-[11px] font-medium text-slate-700 bg-white p-2.5 rounded-xl border border-emerald-200/50 leading-relaxed shadow-2xs">
                          {ticket.preventive_action || ticket.solution || <span className="text-slate-400 italic">— Belum diisi oleh OL —</span>}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Decision Selector */}
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Keputusan Reviewer *
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setApprovalDecision('Approve')}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          approvalDecision === 'Approve'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-400 ring-2 ring-emerald-100 shadow-xs'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        🟢 Setujui (Approve)
                      </button>
                      <button
                        type="button"
                        onClick={() => setApprovalDecision('Return')}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          approvalDecision === 'Return' || approvalDecision === 'Reject'
                            ? 'bg-rose-50 text-rose-700 border-rose-400 ring-2 ring-rose-100 shadow-xs'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        🔴 Kembalikan (Return)
                      </button>
                    </div>
                  </div>

                  {/* Rating Performa OL (Hanya jika Approve) */}
                  {approvalDecision === 'Approve' && (
                    <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] font-bold text-amber-900 uppercase tracking-wide">
                          Penilaian Evaluasi OL *
                        </label>
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                          {reviewRating === 1 && '⭐1 - Sangat Buruk'}
                          {reviewRating === 2 && '⭐2 - Buruk'}
                          {reviewRating === 3 && '⭐3 - Cukup'}
                          {reviewRating === 4 && '⭐4 - Baik'}
                          {reviewRating === 5 && '⭐5 - Sangat Baik'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 pt-0.5">
                        {[1, 2, 3, 4, 5].map(star => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setReviewRating(star)}
                            className={`p-1 rounded-lg text-xl transition-transform hover:scale-125 cursor-pointer ${
                              star <= reviewRating ? 'text-amber-500 font-bold' : 'text-slate-300'
                            }`}
                            title={`Rating ${star} Bintang`}
                          >
                            ★
                          </button>
                        ))}
                        <span className="text-xs font-black text-slate-700 ml-2">
                          {reviewRating} / 5
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Review / Return Notes */}
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      {approvalDecision === 'Approve' ? 'Catatan Review Penutupan (Opsional)' : 'Alasan Pengembalian / Revisi ke OL *'}
                    </label>
                    <textarea
                      required={approvalDecision === 'Return' || approvalDecision === 'Reject'}
                      rows={3}
                      value={approvalComment}
                      onChange={e => setApprovalComment(e.target.value)}
                      placeholder={
                        approvalDecision === 'Approve'
                          ? 'Tuliskan catatan verifikasi atau arahan penutupan (opsional)...'
                          : 'Tuliskan bagian mana yang perlu diperbaiki oleh OL (wajib)...'
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors resize-none placeholder:text-slate-400 font-semibold text-slate-800"
                    />
                  </div>

                  {/* Reviewer Metadata */}
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200/60 text-[11px] text-slate-600">
                    <div>
                      <span className="text-[9px] uppercase text-slate-400 block font-bold">Reviewer</span>
                      <span className="font-semibold text-slate-800">{user?.full_name || user?.username || 'You'}</span>
                    </div>
                    <div>
                      <span className="text-[9px] uppercase text-slate-400 block font-bold">Jabatan</span>
                      <span className="font-semibold text-slate-800">{user?.role || 'Reviewer'}</span>
                    </div>
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="flex justify-end items-center gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setApprovalDecision(null)}
                    className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold border border-slate-200 transition-colors cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`px-5 py-2 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md ${
                      approvalDecision === 'Approve'
                        ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200'
                        : 'bg-rose-600 hover:bg-rose-700 shadow-rose-200'
                    }`}
                  >
                    {submitting
                      ? 'Menyimpan...'
                      : approvalDecision === 'Approve'
                      ? '✓ Konfirmasi Selesai & Tutup'
                      : '✕ Konfirmasi Kembalikan ke OL'}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal Lightbox Preview Dokumen Bukti */}
      {isPreviewOpen && previewDoc && previewDoc.url && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="overflow-hidden">
                  <h3 className="text-sm font-bold text-slate-800">{previewDoc.title || 'Preview Dokumen'}</h3>
                  <p className="text-xs text-slate-500 font-mono truncate max-w-xs sm:max-w-md">
                    {previewDoc.url.split('/').pop() || previewDoc.url}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors cursor-pointer shrink-0"
                title="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto flex-1 flex flex-col items-center justify-center bg-slate-950/5 min-h-[260px]">
              {imageLoadError ? (
                <div className="text-center p-6 bg-amber-50 border border-amber-200 rounded-xl max-w-md my-4 shadow-sm">
                  <AlertCircle className="w-10 h-10 text-amber-500 mx-auto mb-3" />
                  <h4 className="text-sm font-bold text-amber-900 mb-1">File Fisik Belum Tersedia di Storage Server</h4>
                  <p className="text-xs text-amber-800 leading-relaxed mb-3">
                    Nama file terdaftar sebagai <code className="bg-amber-100/80 px-1.5 py-0.5 rounded font-mono font-bold text-amber-950">{previewDoc.url}</code>, namun file fisik belum tersimpan di folder penyimpanan server. Hal ini normal untuk data simulasi/populasi awal.
                  </p>
                  <p className="text-[11px] text-amber-700 italic bg-white/60 p-2 rounded-lg border border-amber-200/60">
                    Tips: Anda dapat mengunggah file gambar/dokumen nyata melalui menu Edit / Revisi Tiket.
                  </p>
                </div>
              ) : (previewDoc.url.toLowerCase().match(/\.(jpg|jpeg|png|webp|gif)/) || previewDoc.url.startsWith('data:image')) ? (
                <div className="relative group max-w-full flex items-center justify-center">
                  <img
                    src={formatAttachmentUrl(previewDoc.url)}
                    alt="Lampiran Bukti Full"
                    onError={() => setImageLoadError(true)}
                    className="max-h-[60vh] max-w-full rounded-xl object-contain shadow-lg border border-slate-200 bg-white"
                  />
                </div>
              ) : (
                <div className="w-full h-[55vh] flex flex-col items-center justify-center">
                  <iframe
                    src={formatAttachmentUrl(previewDoc.url)}
                    title="Dokumen Preview"
                    className="w-full h-full rounded-xl border border-slate-200 bg-white shadow-sm"
                  />
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500 font-medium">
                Sistem Peninjau Dokumen Internal
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={formatAttachmentUrl(previewDoc.url)}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-lg border border-slate-200 flex items-center gap-1.5 transition-colors shadow-2xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Buka Tab Baru
                </a>
                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(false)}
                  className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-xs"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
