import React, { useState, useEffect } from 'react';
import { Star, Send, ShieldCheck, Heart, Truck, CheckCircle2, RefreshCw } from 'lucide-react';
import { VOCTicket } from '../types.js';
import { formatDate } from '../locales/id.js';
import companyLogo from '../assets/images/company_logo_1786602426434.jpg';

interface CustomerFeedbackProps {
  vocNumber: string;
  onShowToast: (msg: string, type: 'success' | 'error') => void;
}

export default function CustomerFeedback({ vocNumber, onShowToast }: CustomerFeedbackProps) {
  const [ticket, setTicket] = useState<VOCTicket | null>(null);
  const [loading, setLoading] = useState(false);
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [picName, setPicName] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);

  // Fetch VOC summary
  const fetchSummary = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/public/voc/${encodeURIComponent(vocNumber)}/feedback-info`);
      if (res.ok) {
        const json = await res.json();
        const data = json.success ? json.data : json;
        setTicket(data.ticket);
        
        // If feedback already submitted (or legacy/imported ticket already has a rating), lock the form
        if (data.feedback) {
          setIsSubmitted(true);
          setRating(data.feedback.rating);
          setComment(data.feedback.comment || data.ticket?.feedback_comment || '');
          setPicName(data.feedback.customer_pic || data.ticket?.customer_pic || '');
        } else if (data.ticket?.rating != null) {
          setIsSubmitted(true);
          setRating(Number(data.ticket.rating));
          setComment(data.ticket.feedback_comment || '');
          setPicName(data.ticket.customer_pic || '');
        }
      } else {
        onShowToast('Invalid Feedback URL reference', 'error');
      }
    } catch (err) {
      onShowToast('Error loading ticket summary', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (vocNumber) {
      fetchSummary();
    }
  }, [vocNumber]);

  // Handle feedback submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!picName) {
      onShowToast('Please enter your PIC Name', 'error');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/voc/${encodeURIComponent(vocNumber)}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_pic: picName,
          rating,
          comment
        })
      });

      if (res.ok) {
        onShowToast('Feedback submitted successfully! Thank you!', 'success');
        setIsSubmitted(true);
        fetchSummary();
      } else {
        let errorMsg = 'Failed to record feedback review';
        try {
          const errData = await res.json();
          if (errData && errData.message) {
            errorMsg = errData.message;
          }
        } catch (_) {}
        onShowToast(errorMsg, 'error');
      }
    } catch (err) {
      onShowToast('Connection error', 'error');
    } finally {
      setLoading(false);
    }
  };

  if (loading && !ticket) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-slate-400 gap-2">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
        <span className="text-xs font-semibold">Loading Feedback Gateway...</span>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-slate-500 gap-3">
        <div className="w-16 h-16 rounded-full bg-red-100 text-red-500 flex items-center justify-center font-bold text-2xl">
          !
        </div>
        <h3 className="font-bold text-slate-800">Invalid VOC Reference Link</h3>
        <p className="text-xs text-slate-400">This feedback ticket link does not exist or has been deleted.</p>
      </div>
    );
  }

  const normStatus = ticket.status ? ticket.status.toUpperCase() : '';
  if (normStatus !== 'DONE' && normStatus !== 'CLOSED' && ticket.status !== 'Done') {
    return (
      <div className="min-h-screen bg-slate-50/50 flex flex-col items-center justify-center p-4">
        <div className="max-w-xl w-full bg-white rounded-3xl border border-slate-100 shadow-xl overflow-hidden animate-in fade-in zoom-in duration-300">
          <div className="bg-slate-900 p-6 text-white text-center space-y-2.5">
            <div className="bg-white p-2.5 rounded-2xl shadow-sm inline-block mx-auto">
              <img
                src={companyLogo}
                alt="PT Duta Mitra Solusindo"
                referrerPolicy="no-referrer"
                className="h-12 w-auto object-contain mx-auto"
              />
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight text-white">DUTA MITRA SOLUSINDO</h2>
              <p className="text-xs text-amber-400 font-semibold uppercase tracking-wider">Voice of Customer Satisfaction Survey</p>
            </div>
          </div>
          <div className="p-8 space-y-4 text-center">
            <div className="w-16 h-16 mx-auto rounded-full bg-blue-50 text-blue-500 flex items-center justify-center font-bold text-2xl">
              i
            </div>
            <h3 className="font-bold text-slate-800 text-base">Tiket Sedang Diproses</h3>
            <p className="text-sm text-slate-600 leading-relaxed font-medium px-4">
              Terima kasih atas perhatian Anda. Tiket VOC ini masih dalam proses penanganan oleh tim kami. Kami akan mengirimkan link penilaian setelah kasus selesai ditangani.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/50 flex flex-col items-center justify-center p-4">
      <div className="max-w-xl w-full bg-white rounded-3xl border border-slate-100 shadow-xl overflow-hidden animate-in fade-in zoom-in duration-300">
        {/* Banner header */}
        <div className="bg-slate-900 p-6 text-white text-center space-y-2.5">
          <div className="bg-white p-2.5 rounded-2xl shadow-sm inline-block mx-auto">
            <img
              src={companyLogo}
              alt="PT Duta Mitra Solusindo"
              referrerPolicy="no-referrer"
              className="h-12 w-auto object-contain mx-auto"
            />
          </div>
          <div>
            <h2 className="text-base font-black tracking-tight text-white">DUTA MITRA SOLUSINDO</h2>
            <p className="text-xs text-amber-400 font-semibold uppercase tracking-wider">Voice of Customer Satisfaction Survey</p>
          </div>
        </div>

        {/* Content body */}
        <div className="p-6 md:p-8 space-y-6">
          <div className="text-center space-y-2">
            <h3 className="text-base font-bold text-slate-800">Your Opinion Matters</h3>
            <p className="text-xs text-slate-500">
              {ticket.voc_type && ticket.voc_type !== 'Komplain' ? (
                <>
                  We have received your {(ticket.voc_type || '').toLowerCase()} <span className="font-mono font-bold text-blue-600">{ticket.voc_number}</span>. Please rate your overall satisfaction with our response and handling.
                </>
              ) : (
                <>
                  We recently resolved your complaint ticket <span className="font-mono font-bold text-blue-600">{ticket.voc_number}</span> regarding our driver <span className="font-bold text-slate-700">{ticket.driver_name}</span>. Please rate our speed and quality of resolution.
                </>
              )}
            </p>
          </div>

          {/* Ticket context details */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-150 text-xs text-slate-600 space-y-2">
            <div className="flex justify-between border-b border-slate-200 pb-1.5 last:border-0 last:pb-0">
              <span className="font-bold text-slate-800">Registered Date</span>
              <span className="font-mono text-[10px]">{formatDate(ticket.received_date, true)}</span>
            </div>
            <div className="flex justify-between border-b border-slate-200 pb-1.5 last:border-0 last:pb-0">
              <span className="font-bold text-slate-800">Branch & Destination</span>
              <span>📍 {ticket.branch}</span>
            </div>
            {(!ticket.voc_type || ticket.voc_type === 'Komplain') && (
              <div className="flex justify-between last:border-0">
                <span className="font-bold text-slate-800">Complaint Category</span>
                <span>{ticket.category}</span>
              </div>
            )}
          </div>

          {/* Rangkuman Tindakan Penyelesaian */}
          {(() => {
            const isComplaint = !ticket.voc_type || ticket.voc_type === 'Komplain';
            const hasAnyComplaintAction = isComplaint && (
              (ticket.corrective_action && ticket.corrective_action.trim()) ||
              (ticket.preventive_action && ticket.preventive_action.trim()) ||
              (ticket.solution && ticket.solution.trim())
            );
            const hasNonComplaintAction = !isComplaint && ticket.closing_notes && ticket.closing_notes.trim();

            return (
              <div className="p-4 bg-blue-50/50 border border-blue-100 rounded-2xl text-xs space-y-2.5">
                <span className="block font-extrabold text-blue-900 uppercase tracking-wide text-[10px]">
                  {isComplaint ? 'Rangkuman Tindakan Penyelesaian' : 'Catatan Tindak Lanjut'}
                </span>
                {isComplaint ? (
                  hasAnyComplaintAction ? (
                    <div className="space-y-2 text-slate-700">
                      {ticket.corrective_action && ticket.corrective_action.trim() && (
                        <div className="flex items-start gap-2">
                          <span className="text-blue-500 font-bold shrink-0 mt-0.5">✓</span>
                          <div className="leading-relaxed">
                            <span className="font-bold text-slate-800">Tindakan yang Dilakukan:</span>{' '}
                            {ticket.corrective_action.trim()}
                          </div>
                        </div>
                      )}
                      {ticket.preventive_action && ticket.preventive_action.trim() && (
                        <div className="flex items-start gap-2">
                          <span className="text-blue-500 font-bold shrink-0 mt-0.5">✓</span>
                          <div className="leading-relaxed">
                            <span className="font-bold text-slate-800">Tindakan Pencegahan:</span>{' '}
                            {ticket.preventive_action.trim()}
                          </div>
                        </div>
                      )}
                      {ticket.solution && ticket.solution.trim() && (
                        <div className="flex items-start gap-2">
                          <span className="text-blue-500 font-bold shrink-0 mt-0.5">✓</span>
                          <div className="leading-relaxed">
                            <span className="font-bold text-slate-800">Solusi yang Diberikan:</span>{' '}
                            {ticket.solution.trim()}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-slate-500 italic font-medium">
                      <span className="text-slate-400 font-bold shrink-0">✓</span>
                      <span>Detail penanganan telah dicatat secara internal oleh tim kami.</span>
                    </div>
                  )
                ) : (
                  hasNonComplaintAction ? (
                    <div className="flex items-start gap-2 text-slate-700">
                      <span className="text-blue-500 font-bold shrink-0 mt-0.5">✓</span>
                      <div className="leading-relaxed">
                        <span className="font-bold text-slate-800">Action / Review Notes:</span>{' '}
                        {ticket.closing_notes.trim()}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-slate-500 italic font-medium">
                      <span className="text-slate-400 font-bold shrink-0">✓</span>
                      <span>Catatan tindak lanjut telah dicatat secara internal.</span>
                    </div>
                  )
                )}
              </div>
            );
          })()}

          {/* Feedback Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Star selector */}
            <div className="space-y-2 text-center">
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Star Rating Evaluation</label>
              <div className="flex justify-center gap-1.5">
                {[1, 2, 3, 4, 5].map(star => {
                  const filled = hoverRating !== null ? star <= hoverRating : star <= rating;
                  return (
                    <button
                      key={star}
                      type="button"
                      disabled={isSubmitted}
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(null)}
                      className={`p-1.5 rounded-lg transition-all ${
                        isSubmitted ? 'cursor-default' : 'hover:scale-110 active:scale-95'
                      }`}
                    >
                      <Star
                        className={`w-8 h-8 ${
                          filled ? 'text-amber-400 fill-amber-400' : 'text-slate-200'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <span className="text-[10px] text-slate-400 block font-bold">
                {rating === 5 ? '🌟 EXCELLENT RESOLUTION' : rating === 4 ? '✨ SATISFACTORY' : rating === 3 ? '⚙️ MODERATE' : '⚠️ UNSATISFACTORY'}
              </span>
            </div>

            {/* Input elements */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Your Name / Company PIC *</label>
                <input
                  type="text"
                  required
                  disabled={isSubmitted}
                  placeholder="e.g. Budi Wijaya"
                  value={picName}
                  onChange={e => setPicName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors disabled:bg-slate-100 disabled:text-slate-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Feedback Comments</label>
                <textarea
                  rows={3}
                  disabled={isSubmitted}
                  placeholder="Tell us what you liked or how we can improve our cargo services..."
                  value={comment}
                  onChange={e => setComment(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors disabled:bg-slate-100 disabled:text-slate-400"
                ></textarea>
              </div>
            </div>

            {/* Submit / Completed block */}
            {isSubmitted ? (
              <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl text-center space-y-1 text-emerald-800 animate-pulse">
                <CheckCircle2 className="w-7 h-7 mx-auto text-emerald-500" />
                <h4 className="text-xs font-bold">Feedback Submitted</h4>
                <p className="text-[11px] text-emerald-600">This feedback is locked and marked as read-only. Thank you for choosing DUTA MITRA SOLUSINDO.</p>
              </div>
            ) : (
              <button
                type="submit"
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-blue-100 flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                Submit Verification Feedback
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
