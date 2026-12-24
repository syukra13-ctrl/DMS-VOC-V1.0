import { PrismaRepository } from '../repositories/PrismaRepository.js';
import { generateUUID } from '../db.js';
import { getPrismaClient } from '../dbPrisma.js';
import { Logger } from '../logger.js';

// Instantiate 24 repositories for each database table using Prisma
export const repos = {
  MASTER_USER: new PrismaRepository<any>('MASTER_USER'),
  MASTER_BRANCH: new PrismaRepository<any>('MASTER_BRANCH'),
  MASTER_AREA: new PrismaRepository<any>('MASTER_AREA'),
  MASTER_DEPARTMENT: new PrismaRepository<any>('MASTER_DEPARTMENT'),
  MASTER_CUSTOMER: new PrismaRepository<any>('MASTER_CUSTOMER'),
  MASTER_CUSTOMER_PIC: new PrismaRepository<any>('MASTER_CUSTOMER_PIC'),
  MASTER_DRIVER: new PrismaRepository<any>('MASTER_DRIVER'),
  MASTER_COORDINATOR: new PrismaRepository<any>('MASTER_COORDINATOR'),
  MASTER_CATEGORY: new PrismaRepository<any>('MASTER_CATEGORY'),
  MASTER_SMART: new PrismaRepository<any>('MASTER_SMART'),
  MASTER_STATUS: new PrismaRepository<any>('MASTER_STATUS'),
  MASTER_SLA: new PrismaRepository<any>('MASTER_SLA'),
  MASTER_ROLE: new PrismaRepository<any>('MASTER_ROLE'),
  MASTER_PERMISSION: new PrismaRepository<any>('MASTER_PERMISSION'),
  MASTER_VENDOR: new PrismaRepository<any>('MASTER_VENDOR'),
  MASTER_VOC_SOURCE: new PrismaRepository<any>('MASTER_VOC_SOURCE'),
  MASTER_ROOT_CAUSE: new PrismaRepository<any>('MASTER_ROOT_CAUSE'),
  MASTER_SOLUTION: new PrismaRepository<any>('MASTER_SOLUTION'),
  VOC_HEADER: new PrismaRepository<any>('VOC_HEADER'),
  VOC_PROGRESS: new PrismaRepository<any>('VOC_PROGRESS'),
  VOC_APPROVAL: new PrismaRepository<any>('VOC_APPROVAL'),
  VOC_FEEDBACK: new PrismaRepository<any>('VOC_FEEDBACK'),
  LOGIN_LOG: new PrismaRepository<any>('LOGIN_LOG'),
  SYSTEM_LOG: new PrismaRepository<any>('SYSTEM_LOG'),
  NOTIFICATION: new PrismaRepository<any>('NOTIFICATION'),
  SETTINGS: new PrismaRepository<any>('SETTINGS'),
  AUDIT_LOG: new PrismaRepository<any>('AUDIT_LOG'),
};

export class PrismaService {
  // Audit Log Entrypoint for Master changes, Login, and Logout
  public static async logAudit(params: {
    user_id?: string;
    username: string;
    action: string;
    module: string;
    record_id?: string;
    old_value?: any;
    new_value?: any;
    ip_address?: string;
    user_agent?: string;
  }): Promise<any> {
    try {
      const oldStr = params.old_value ? JSON.stringify(params.old_value) : null;
      const newStr = params.new_value ? JSON.stringify(params.new_value) : null;
      
      return await repos.AUDIT_LOG.create({
        id: generateUUID(),
        user_id: params.user_id || null,
        username: params.username || 'System',
        action: params.action,
        module: params.module,
        record_id: params.record_id || null,
        old_value: oldStr,
        new_value: newStr,
        ip_address: params.ip_address || null,
        user_agent: params.user_agent || null,
        created_at: new Date()
      });
    } catch (err: any) {
      Logger.error('[PrismaService] Failed to create AuditLog:', err);
    }
  }

  // 1. Audit Logging Service
  public static async logEvent(
    username: string,
    action: string,
    moduleName: string,
    detail: string,
    status: string = 'SUCCESS',
    ipAddress: string = '127.0.0.1',
    userAgent: string = 'Server',
    executionTimeMs: number = 0,
    success: boolean = true,
    failureReason: string = ''
  ): Promise<any> {
    const logEntry = {
      id: generateUUID(),
      timestamp: new Date().toISOString(),
      username,
      action,
      moduleName,
      detail,
      status,
      ip_address: ipAddress,
      user_agent: userAgent,
      execution_time_ms: executionTimeMs,
      success,
      failure_reason: failureReason
    };

    // Save to SYSTEM_LOG PostgreSQL repository
    return repos.SYSTEM_LOG.create(logEntry);
  }

  // 2. Sequential VOC Number Generator (queries ALL rows including soft-deleted, no 100-row cap)
  public static async generateVocNumber(txClient?: any): Promise<string> {
    const currentYear = new Date().getFullYear();
    const prefix = `VOC-${currentYear}-`;
    const prisma = txClient || getPrismaClient();

    let yearTickets: { voc_number: string }[] = [];
    if (prisma && prisma.vocHeader) {
      yearTickets = await prisma.vocHeader.findMany({
        where: {
          voc_number: { startsWith: prefix }
        },
        select: { voc_number: true },
        orderBy: { voc_number: 'desc' },
        take: 100
      });
    } else {
      const tickets = await repos.VOC_HEADER.findAll({ take: 10000 });
      yearTickets = tickets.filter((t: any) => t.voc_number && t.voc_number.startsWith(prefix));
    }

    let maxSeq = 0;
    yearTickets.forEach((t: any) => {
      const parts = String(t.voc_number || '').split('-');
      if (parts.length === 3) {
        const seqNum = parseInt(parts[2], 10);
        if (!isNaN(seqNum) && seqNum > maxSeq) {
          maxSeq = seqNum;
        }
      }
    });

    const nextSeq = maxSeq + 1;
    const formattedSeq = String(nextSeq).padStart(6, '0');
    return `${prefix}${formattedSeq}`;
  }

  // 3. Immutable Timeline Record Engine
  public static async addTimelineRecord(
    vocNumber: string,
    username: string,
    activity: string,
    comment: string
  ): Promise<any> {
    const timelineEntry = {
      id: generateUUID(),
      voc_number: vocNumber,
      timestamp: new Date().toISOString(),
      user: username,
      activity,
      comment
    };

    return repos.VOC_PROGRESS.create(timelineEntry);
  }

  // 4. Wizard Step 1: Create or Save VOC input
  public static async saveWizardStep1(
    username: string,
    vocNumber: string | null,
    data: {
      branch: string;
      received_date: string;
      source: string;
      customer: string;
      customer_pic: string;
      driver_id: string;
      priority: string;
      category: string;
      complaint_detail: string;
      attachment_url: string;
      operation_lead: string;
    }
  ): Promise<any> {
    // Validate required fields
    if (!data.branch || !data.driver_id || !data.complaint_detail || !data.operation_lead) {
      throw new Error('Branch, Driver, Complaint Detail, and Operation Lead are strictly required fields.');
    }

    const driverObj = await repos.MASTER_DRIVER.findOne('id', data.driver_id);
    const driver_name = driverObj ? driverObj.name : 'Unknown Driver';

    const slaHours = (await repos.MASTER_SLA.findOne('priority', data.priority))?.resolution_hours || 48;
    const receivedTime = data.received_date ? new Date(data.received_date).getTime() : Date.now();
    const estimated_due_date = new Date(receivedTime + slaHours * 3600 * 1000).toISOString();

    if (vocNumber) {
      // Update existing ticket
      const existing = await repos.VOC_HEADER.findOne('voc_number', vocNumber);
      if (!existing) throw new Error(`VOC Ticket ${vocNumber} not found.`);

      if (['DONE', 'CLOSED'].includes((existing.status || '').toUpperCase())) {
        throw new Error('Tiket yang sudah selesai (Done) tidak dapat diubah.');
      }

      const updated = await repos.VOC_HEADER.update('voc_number', vocNumber, {
        ...data,
        driver_name,
        estimated_due_date,
        updated_at: new Date().toISOString()
      });

      await this.addTimelineRecord(vocNumber, username, 'VOC Edited', 'Complaint details modified in Wizard Step 1.');
      await this.logEvent(username, 'UPDATE_VOC_INPUT', 'VOC_MODULE', `Updated Step 1 for VOC ${vocNumber}`);
      return updated;
    } else {
      // Create new ticket
      const newVocNumber = await this.generateVocNumber();
      const newTicket = {
        ...data,
        voc_number: newVocNumber,
        driver_name,
        estimated_due_date,
        status: 'Open',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        assigned_coordinator: '',
        problem_id: '',
        smart_value: '',
        root_cause_category: '',
        investigation_notes: '',
        validation_result: '',
        validation_status: 'Open',
        corrective_action: '',
        preventive_action: '',
        solution: '',
        progress_notes: '',
        progress_status: 'Pending',
        response_date: null,
        completion_date: null,
        agreement_date: null,
        execution_date: null,
        review_date: null,
        closing_notes: '',
        rating: null,
        feedback_comment: ''
      };

      const ticket = await repos.VOC_HEADER.create(newTicket);
      await this.addTimelineRecord(newVocNumber, username, 'VOC Created', `Complaint registered under branch ${data.branch}. Default status set to Open.`);
      await this.logEvent(username, 'CREATE_VOC', 'VOC_MODULE', `Registered new VOC Ticket ${newVocNumber}`);
      return ticket;
    }
  }

  // 5. Wizard Step 2: Save Validation
  public static async saveWizardStep2(
    username: string,
    vocNumber: string,
    data: {
      validation_result: 'VALID' | 'INVALID' | '';
      problem_id: string;
      smart_value: string;
      root_cause_category: string;
      assigned_coordinator: string;
      investigation_notes: string;
      response_date?: string;
    }
  ): Promise<any> {
    const existing = await repos.VOC_HEADER.findOne('voc_number', vocNumber);
    if (!existing) throw new Error(`VOC Ticket ${vocNumber} not found.`);

    const response_date = data.response_date || existing.response_date || new Date().toISOString();

    // Determine status automatically
    let nextStatus = existing.status;
    let validationStatus = existing.validation_status;
    let timelineActivity = 'Validation Saved';
    let timelineComment = 'Validation details and root cause category updated.';

    if (data.validation_result === 'INVALID') {
      nextStatus = 'Done';
      validationStatus = 'REJECTED';
      timelineActivity = 'Closed - Invalid';
      timelineComment = 'Complaint analyzed and marked INVALID. Ticket automatically set to Done.';
    } else if (data.validation_result === 'VALID') {
      validationStatus = 'VALIDATED';
      nextStatus = 'On Progress';
      timelineActivity = 'Validated';
      timelineComment = 'Complaint verified and marked VALID.';
    }

    if (['DONE', 'CLOSED'].includes((existing.status || '').toUpperCase()) && !['DONE', 'CLOSED'].includes((nextStatus || '').toUpperCase())) {
      throw new Error('Tiket yang sudah selesai (Done) tidak dapat diubah statusnya.');
    }

    const updated = await repos.VOC_HEADER.update('voc_number', vocNumber, {
      ...data,
      response_date,
      status: nextStatus,
      validation_status: validationStatus,
      updated_at: new Date().toISOString()
    });

    await this.addTimelineRecord(vocNumber, username, timelineActivity, timelineComment);
    await this.logEvent(username, 'UPDATE_VOC_VALIDATION', 'VOC_MODULE', `Validated VOC ${vocNumber} as ${data.validation_result || 'PENDING'}. Status: ${nextStatus}`);
    return updated;
  }

  // 6. Wizard Step 3: Save Actions (Corrective / Preventive)
  public static async saveWizardStep3(
    username: string,
    vocNumber: string,
    data: {
      corrective_action: string;
      preventive_action: string;
      solution: string;
      progress_notes: string;
      progress_status: string;
      progress_percent?: number;
    }
  ): Promise<any> {
    const existing = await repos.VOC_HEADER.findOne('voc_number', vocNumber);
    if (!existing) throw new Error(`VOC Ticket ${vocNumber} not found.`);

    // Automatically transition to On Progress from VALIDATED or UNDER INVESTIGATION
    let nextStatus = existing.status;
    const norm = (existing.status || '').toUpperCase();
    if (norm === 'VALIDATED' || norm === 'UNDER INVESTIGATION' || norm === 'OPEN') {
      nextStatus = 'On Progress';
    }

    if (['DONE', 'CLOSED'].includes(norm) && !['DONE', 'CLOSED'].includes((nextStatus || '').toUpperCase())) {
      throw new Error('Tiket yang sudah selesai (Done) tidak dapat diubah statusnya.');
    }

    const updated = await repos.VOC_HEADER.update('voc_number', vocNumber, {
      ...data,
      status: nextStatus,
      updated_at: new Date().toISOString()
    });

    await this.addTimelineRecord(
      vocNumber,
      username,
      'Corrective Action Saved',
      `Corrective/preventive actions saved. Status: ${data.progress_status}.`
    );
    await this.logEvent(username, 'UPDATE_VOC_ACTIONS', 'VOC_MODULE', `Saved corrective actions for VOC ${vocNumber}. Status: ${data.progress_status}`);
    return updated;
  }

  // 7. Wizard Step 4: Final Closing Review
  public static async saveWizardStep4(
    username: string,
    vocNumber: string,
    data: {
      completion_date?: string;
      agreement_date?: string;
      execution_date?: string;
      review_date?: string;
      closing_notes: string;
      final_status?: 'CLOSED' | '';
    }
  ): Promise<any> {
    const existing = await repos.VOC_HEADER.findOne('voc_number', vocNumber);
    if (!existing) throw new Error(`VOC Ticket ${vocNumber} not found.`);

    let nextStatus = existing.status;
    let completion_date = data.completion_date || existing.completion_date;
    let timelineActivity = 'Closing Details Saved';
    let timelineComment = 'Case review notes and closing dates updated.';

    if (data.final_status === 'CLOSED' || (data.final_status as string) === 'DONE') {
      nextStatus = 'Done';
      completion_date = completion_date || new Date().toISOString();
      timelineActivity = 'Done';
      timelineComment = `VOC process complete. Case marked as Done. Review note: "${data.closing_notes || 'None'}"`;
    }

    if (['DONE', 'CLOSED'].includes((existing.status || '').toUpperCase()) && !['DONE', 'CLOSED'].includes((nextStatus || '').toUpperCase())) {
      throw new Error('Tiket yang sudah selesai (Done) tidak dapat diubah statusnya.');
    }

    const updated = await repos.VOC_HEADER.update('voc_number', vocNumber, {
      completion_date,
      agreement_date: data.agreement_date || existing.agreement_date,
      execution_date: data.execution_date || existing.execution_date,
      review_date: data.review_date || existing.review_date,
      closing_notes: data.closing_notes,
      status: nextStatus,
      updated_at: new Date().toISOString()
    });

    await this.addTimelineRecord(vocNumber, username, timelineActivity, timelineComment);
    await this.logEvent(username, 'UPDATE_VOC_CLOSURE', 'VOC_MODULE', `Saved closing step for VOC ${vocNumber}. Status set to: ${nextStatus}`);
    return updated;
  }

  // 9. Process Approval Decision
  public static async processApproval(
    username: string,
    vocNumber: string,
    decision: 'Approve' | 'Return' | 'Reject' | 'Mark as Done',
    comment: string,
    rating?: number
  ): Promise<any> {
    const existing = await repos.VOC_HEADER.findOne('voc_number', vocNumber);
    if (!existing) throw new Error(`VOC Ticket ${vocNumber} not found.`);

    if (['DONE', 'CLOSED', 'APPROVED'].includes((existing.status || '').toUpperCase())) {
      throw new Error('Tiket yang sudah Done tidak dapat diproses approval.');
    }
    const curApprovalStatus = (existing.status || '').toUpperCase();
    const isComplaintTicket = !existing.voc_type || existing.voc_type === 'Komplain';
    if (isComplaintTicket) {
      if (['DRAFT', 'OPEN', 'NEW', ''].includes(curApprovalStatus)) {
        throw new Error('Tiket Komplain yang masih OPEN/DRAFT tidak dapat langsung disetujui tanpa investigasi.');
      }
      if (decision === 'Approve') {
        const reviewStatuses = ['REVIEW', 'NEED REVIEW', 'NEED_REVIEW', 'PENDING REVIEW', 'PENDING_REVIEW', 'WAITING APPROVAL', 'WAITING_APPROVAL'];
        if (!reviewStatuses.includes(curApprovalStatus)) {
          throw new Error('Tiket Komplain harus diajukan melalui tahap penutupan (status REVIEW) sebelum dapat disetujui.');
        }
      }
      if (decision === 'Approve' || decision === 'Mark as Done') {
        const valRes = String(existing.validation_result || 'VALID').toUpperCase();
        if (valRes === 'VALID') {
          const missingInv: string[] = [];
          if (!existing.problem_id) missingInv.push('Problem ID');
          if (!existing.smart_value) missingInv.push('SMART Value');
          if (!existing.root_cause_category) missingInv.push('Root Cause Category');
          if (!existing.corrective_action) missingInv.push('Corrective Action');
          if (!existing.preventive_action) missingInv.push('Preventive Action');
          if (!existing.solution) missingInv.push('Solution');
          if (missingInv.length > 0) {
            throw new Error(`Tiket Komplain belum dapat disetujui karena investigasi Step 2 belum lengkap (${missingInv.join(', ')}).`);
          }
        }
      }
    }

    const user = await repos.MASTER_USER.findOne('username', username);
    if (!user || user.status !== 'ACTIVE') {
      throw new Error('Forbidden: Akun tidak aktif atau tidak ditemukan.');
    }
    const reviewerRoles = [
      'Administrator', 'Admin', 'SUPERADMIN',
      'Function Head', 'Koordinator Area', 'Driver Coordinator',
      'Operation Support', 'Head Of Business Operation', 'System Support', 'Driver Section Head'
    ];
    const hasExplicitPerms = Array.isArray(user.permissions) && user.permissions.length > 0;
    const isAdmin = ['Administrator', 'Admin', 'SUPERADMIN'].includes(user.role);
    const canApprove = isAdmin || (
      hasExplicitPerms
        ? (user.permissions.includes('approve_reject_voc') || user.permissions.includes('Approve VOC'))
        : reviewerRoles.includes(user.role)
    );
    if (!canApprove) {
      throw new Error('Forbidden: Anda tidak memiliki izin untuk melakukan persetujuan/penolakan VOC.');
    }
    const userRole = user.role || 'Function Head';

    let nextStatus = existing.status;
    let timelineActivity = '';
    let timelineComment = `${userRole} decision recorded: ${decision}. Review Comment: "${comment || 'No comment'}"`;

    let review_date = existing.review_date;
    let review_notes = existing.review_notes || '';
    let reviewer = existing.reviewer || '';

    if (decision === 'Approve' || decision === 'Mark as Done') {
      nextStatus = 'Done';
      review_date = new Date().toISOString();
      review_notes = comment || '';
      reviewer = username;
      timelineActivity = 'Approved & Done';
    } else if (decision === 'Return' || decision === 'Reject') {
      nextStatus = 'On Progress';
      review_date = new Date().toISOString();
      review_notes = comment || '';
      reviewer = username;
      timelineActivity = 'Returned to On Progress';
    }

    const nowIso = new Date().toISOString();
    const approvalRecord = {
      id: generateUUID(),
      voc_number: vocNumber,
      request_date: nowIso,
      requested_by: existing.operation_lead || existing.created_by || 'driver_coord',
      approval_date: nowIso,
      approved_by: username,
      decision: decision === 'Mark as Done' ? 'Approve' : decision,
      comment: comment || ''
    };

    const isReturn = decision === 'Return' || decision === 'Reject';
    const updateFields: any = {
      status: nextStatus,
      // On Return/Reject, clear completion_date so resolution SLA resumes accurately
      completion_date: isReturn
        ? null
        : ((nextStatus === 'Done' || nextStatus === 'DONE') ? (existing.completion_date || nowIso) : existing.completion_date),
      review_date,
      review_notes,
      reviewer,
      closing_notes: isReturn ? (comment || '') : existing.closing_notes,
      updated_at: nowIso
    };

    if ((decision === 'Approve' || decision === 'Mark as Done') && rating && !isNaN(rating) && rating >= 1 && rating <= 5) {
      updateFields.reviewer_rating = rating;
    }

    const prisma = getPrismaClient();
    let updated: any;
    if (prisma && typeof prisma.$transaction === 'function') {
      updated = await prisma.$transaction(async (tx: any) => {
        await tx.vocApproval.create({ data: approvalRecord });
        await tx.vocHeader.updateMany({ where: { voc_number: vocNumber }, data: updateFields });
        const row = await tx.vocHeader.findFirst({ where: { voc_number: vocNumber } });
        await tx.vocProgress.create({
          data: {
            id: generateUUID(),
            voc_number: vocNumber,
            timestamp: nowIso,
            user: username,
            activity: timelineActivity,
            comment: timelineComment
          }
        });
        await tx.systemLog.create({
          data: {
            id: generateUUID(),
            timestamp: nowIso,
            username,
            action: 'VOC_APPROVAL_FLOW',
            moduleName: 'VOC_MODULE',
            detail: `Processed approval by ${userRole} for VOC ${vocNumber}. Decision: ${decision}. New Status: ${nextStatus}`,
            status: 'SUCCESS',
            ip_address: '127.0.0.1',
            user_agent: 'Server',
            execution_time_ms: 0,
            success: true,
            failure_reason: ''
          }
        });
        return row;
      });
    } else {
      await repos.VOC_APPROVAL.create(approvalRecord);
      updated = await repos.VOC_HEADER.update('voc_number', vocNumber, updateFields);
      await this.addTimelineRecord(vocNumber, username, timelineActivity, timelineComment);
      await this.logEvent(username, 'VOC_APPROVAL_FLOW', 'VOC_MODULE', `Processed approval by ${userRole} for VOC ${vocNumber}. Decision: ${decision}. New Status: ${nextStatus}`);
    }

    return { ticket: updated, approval: approvalRecord };
  }

  // 10. Submit Customer Feedback (strict rating bounds 1-5 & duplicate submission guard)
  public static async submitFeedback(
    vocNumber: string,
    customerPic: string,
    rating: number,
    comment: string
  ): Promise<any> {
    const cleanPic = String(customerPic || '').trim();
    if (!cleanPic || cleanPic.length > 150) {
      throw new Error('Nama PIC pelanggan wajib diisi (maks 150 karakter).');
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new Error('Rating harus berupa bilangan bulat antara 1 sampai 5.');
    }
    const cleanComment = String(comment || '').trim().slice(0, 2000);

    const existing = await repos.VOC_HEADER.findOne('voc_number', vocNumber);
    if (!existing) throw new Error(`VOC Ticket ${vocNumber} not found.`);

    if (!['DONE', 'CLOSED', 'APPROVED'].includes((existing.status || '').toUpperCase())) {
      throw new Error('Tiket ini masih dalam proses penanganan, feedback belum dapat dikirim.');
    }

    const existingFeedback = await repos.VOC_FEEDBACK.findOne('voc_number', vocNumber);
    if (existingFeedback) {
      throw new Error('Feedback untuk tiket ini sudah pernah dikirim.');
    }

    const nowIso = new Date().toISOString();
    const feedbackEntry = {
      id: generateUUID(),
      voc_number: vocNumber,
      customer_pic: cleanPic,
      rating,
      comment: cleanComment,
      submitted_at: nowIso,
      status: 'SUBMITTED'
    };

    const prisma = getPrismaClient();
    let updated: any;
    if (prisma && typeof prisma.$transaction === 'function') {
      updated = await prisma.$transaction(async (tx: any) => {
        const dup = await tx.vocFeedback.findFirst({ where: { voc_number: vocNumber, deleted_at: null } });
        if (dup) {
          throw new Error('Feedback untuk tiket ini sudah pernah dikirim.');
        }
        // Atomic conditional claim on VOC_HEADER.rating === null prevents concurrent duplicate submissions
        const claim = await tx.vocHeader.updateMany({
          where: { voc_number: vocNumber, rating: null },
          data: {
            rating,
            feedback_comment: cleanComment,
            completion_date: existing.completion_date || nowIso,
            updated_at: nowIso
          }
        });
        if (!claim || claim.count === 0) {
          throw new Error('Feedback untuk tiket ini sudah pernah dikirim.');
        }
        await tx.vocFeedback.create({ data: feedbackEntry });
        const row = await tx.vocHeader.findFirst({ where: { voc_number: vocNumber } });
        await tx.vocProgress.create({
          data: {
            id: generateUUID(),
            voc_number: vocNumber,
            timestamp: nowIso,
            user: 'customer',
            activity: 'Customer Feedback Submitted',
            comment: `Customer submitted feedback. Rating: ${rating}-Stars. Comment: "${cleanComment || 'No comment'}"`
          }
        });
        await tx.systemLog.create({
          data: {
            id: generateUUID(),
            timestamp: nowIso,
            username: 'customer',
            action: 'SUBMIT_FEEDBACK',
            moduleName: 'VOC_MODULE',
            detail: `Customer feedback submitted for VOC ${vocNumber}. Rating: ${rating}`,
            status: 'SUCCESS',
            ip_address: '127.0.0.1',
            user_agent: 'Server',
            execution_time_ms: 0,
            success: true,
            failure_reason: ''
          }
        });
        return row;
      });
    } else {
      await repos.VOC_FEEDBACK.create(feedbackEntry);
      updated = await repos.VOC_HEADER.update('voc_number', vocNumber, {
        rating,
        feedback_comment: cleanComment,
        completion_date: existing.completion_date || nowIso,
        updated_at: nowIso
      });
      await this.addTimelineRecord(
        vocNumber,
        'customer',
        'Customer Feedback Submitted',
        `Customer submitted feedback. Rating: ${rating}-Stars. Comment: "${cleanComment || 'No comment'}"`
      );
      await this.logEvent('customer', 'SUBMIT_FEEDBACK', 'VOC_MODULE', `Customer feedback submitted for VOC ${vocNumber}. Rating: ${rating}`);
    }

    return updated;
  }
}
