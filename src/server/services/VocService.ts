import { repos, PrismaService } from './PrismaService.js';
import { generateUUID } from '../db.js';
import { isPrismaActive, getPrismaClient } from '../dbPrisma.js';

const isDoneOrClosed = (s?: string) => ['DONE', 'CLOSED', 'APPROVED'].includes((s || '').toUpperCase()) || s === 'Done';
const isReviewOrWaiting = (s?: string) => ['REVIEW', 'NEED REVIEW', 'NEED_REVIEW', 'PENDING REVIEW', 'PENDING_REVIEW', 'WAITING APPROVAL', 'WAITING_APPROVAL'].includes((s || '').toUpperCase()) || s === 'Review';

const REVIEWER_ROLES = [
  'Function Head', 'Koordinator Area', 'Driver Coordinator',
  'Operation Support', 'Head Of Business Operation', 'System Support', 'Driver Section Head'
];

function getDefaultPermsForRole(role?: string): string[] {
  if (role === 'Administrator' || role === 'Admin' || role === 'SUPERADMIN') {
    return [
      'view_dashboard', 'view_voc_registry', 'view_reports', 'view_master_data', 'view_system_security',
      'create_voc', 'edit_step1', 'edit_step2', 'edit_step3', 'approve_reject_voc', 'delete_voc',
      'manage_master_data', 'manage_operators', 'manage_rbac', 'view_audit_log', 'view_login_history',
      'restore_backup', 'export_reports', 'import_voc_bulk', 'view_customer_feedback',
      'assign_ticket_to_ol', 'view_voc_wizard_demo'
    ];
  }
  if (role && REVIEWER_ROLES.includes(role)) {
    return [
      'view_dashboard', 'view_voc_registry', 'view_reports', 'edit_step1', 'edit_step2', 'edit_step3',
      'approve_reject_voc', 'view_customer_feedback', 'export_reports'
    ];
  }
  if (role === 'Operation Lead') {
    return [
      'view_dashboard', 'view_voc_registry', 'view_reports', 'create_voc', 'edit_step1', 'edit_step2',
      'edit_step3', 'export_reports'
    ];
  }
  return ['view_dashboard', 'view_voc_registry', 'view_reports', 'export_reports'];
}

export function userHasStepPermission(
  user: { role?: string; permissions?: string[] } | null | undefined,
  keys: string[]
): boolean {
  if (!user) return false;
  if (user.role === 'Administrator' || user.role === 'Admin' || user.role === 'SUPERADMIN') {
    return true;
  }
  const userPerms = (Array.isArray(user.permissions) && user.permissions.length > 0)
    ? user.permissions
    : getDefaultPermsForRole(user.role);

  return keys.some(k => userPerms.includes(k));
}

export function assertTicketScope(user: any, ticket: any): void {
  if (!user) throw new Error('Unauthorized.');
  if (user.role === 'Operation Lead' && ticket) {
    const ticketOpLead = ticket.operation_lead ? String(ticket.operation_lead).trim().toLowerCase() : '';
    const userFullName = user.full_name ? String(user.full_name).trim().toLowerCase() : '';
    const userUsername = user.username ? String(user.username).trim().toLowerCase() : '';
    if (ticketOpLead && ticketOpLead !== userFullName && ticketOpLead !== userUsername) {
      throw new Error('Forbidden: Anda tidak memiliki akses untuk mengubah tiket VOC ini.');
    }
  }
}

export interface WorkflowValidationResult {
  valid: boolean;
  message?: string;
  errors?: string[];
}

export class VocService {
  
  // 1. Centralized Validation Engine
  public static validateWorkflowStep(
    step: number,
    data: any,
    user: { username: string; role: string; permissions: string[] }
  ): WorkflowValidationResult {
    const errors: string[] = [];

    // Check permissions strictly (no blind role bypass when explicit permissions are set)
    const hasP = (keys: string[]) => userHasStepPermission(user, keys);

    if (step === 1 && !hasP(['create_voc', 'Create VOC', 'edit_step1', 'Edit Wizard Step 1'])) {
      errors.push('User is not authorized to create or edit VOC Step 1 complaints.');
    }
    if (step === 2 && !hasP(['edit_step2', 'Edit Wizard Step 2'])) {
      errors.push('User is not authorized to complete Step 2 (Investigation).');
    }
    if (step === 3 && !hasP(['edit_step3', 'Edit Wizard Step 3'])) {
      errors.push('User is not authorized to edit actions or progress logs (Step 3).');
    }
    if (step === 4 && !hasP(['edit_step4', 'Edit Wizard Step 4', 'approve_reject_voc'])) {
      // Step 4 is no longer active in wizard, bypass
    }

    // Required fields check
    if (step === 1) {
      if (data.status === 'DRAFT' || data.is_draft) {
        // Skip validation for drafts
      } else {
        if (!data.branch) errors.push('Branch location is strictly required.');
        if (!data.received_date) errors.push('Received Date is strictly required.');
        if (!data.source) errors.push('Complaint Source is strictly required.');
        if (!data.customer) errors.push('Customer account name is strictly required.');
        if (!data.driver_id) errors.push('Assigned Driver selection is strictly required.');
        if (!data.priority) errors.push('Priority level is strictly required.');
        
        const vType = data.voc_type || 'Komplain';
        if (vType === 'Komplain') {
          if (!data.category) errors.push('Complaint Category selection is strictly required.');
        }
        
        if (!data.complaint_detail) errors.push('Detailed complaint description is strictly required.');
        if (!data.operation_lead) errors.push('Operation Lead username is strictly required.');
      }
    }

    if (step === 2) {
      if (data.is_draft) {
        // Skip validation for drafts
      } else {
        const vType = data.voc_type || 'Komplain';
        if (vType !== 'Komplain') {
          // non-complaints (Pujian/Kritik/Saran) are simple
        } else {
          const valRes = data.validation_result || 'VALID';
          if (valRes === 'VALID') {
            if (!data.problem_id) errors.push('Specific identified problem statement is required.');
            if (!data.smart_value) errors.push('SMART Value selection is required.');
            if (!data.root_cause_category) errors.push('Root Cause Category selection is required.');
            if (!data.corrective_action) errors.push('Corrective Action details are strictly required.');
            if (!data.preventive_action) errors.push('Preventive Action plan is strictly required.');
            if (!data.solution) errors.push('Proposed customer solution is strictly required.');
            if (!data.progress_notes) errors.push('Progress and milestone notes are required.');
          }
        }
      }
    }

    if (step === 3) {
      if (data.is_draft) {
        // Skip
      } else {
        if (!data.closing_notes) {
          errors.push('Catatan Penutupan is strictly required.');
        }
      }
    }

    if (step === 4) {
      // Step 4 is no longer active in wizard, bypass
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  // 2. Dynamic SLA & Health Calculations (PURE READ by default; pass runSlaSideEffects=true only from dedicated SLA job)
  public static async getProcessedTickets(
    options?: { take?: number; skip?: number; where?: any },
    runSlaSideEffects: boolean = false
  ): Promise<any[]> {
    const tickets = await repos.VOC_HEADER.findAll(options);
    const slas = await repos.MASTER_SLA.findAll({ take: 100 });

    const processed = [];
    for (const t of tickets) {
      const slaConfig = slas.find(s => s.priority === t.priority) || { 
        response_hours: 24, 
        resolution_hours: 48, 
        reminder_triggers: "24,12,4,1", 
        escalation_hours: 24, 
        escalation_role: "Administrator" 
      };

      const receivedTime = new Date(t.received_date).getTime();
      
      const isComplaint = !t.voc_type || t.voc_type === 'Komplain';

      // Calculate Due Dates
      const responseDueDate = new Date(receivedTime + slaConfig.response_hours * 3600 * 1000);
      const resolutionDueDate = new Date(receivedTime + slaConfig.resolution_hours * 3600 * 1000);

      // Remaining Times (ms)
      let remainingResponseMs = 0;
      let responseStatus = 'PENDING';
      let remainingResolutionMs = 0;
      let resolutionStatus = 'PENDING';
      let slaStatus = 'On Track';

      const resolutionTimeAnchor = t.completion_date;

      if (isComplaint) {
        if (t.response_date) {
          const respTime = new Date(t.response_date).getTime();
          remainingResponseMs = 0;
          responseStatus = (respTime - receivedTime) <= slaConfig.response_hours * 3600 * 1000 ? 'MET' : 'OVER_SLA';
        } else {
          remainingResponseMs = Math.max(0, responseDueDate.getTime() - Date.now());
          responseStatus = Date.now() > responseDueDate.getTime() ? 'OVER_SLA' : 'IN_PROGRESS';
        }

        if (resolutionTimeAnchor) {
          const compTime = new Date(resolutionTimeAnchor).getTime();
          remainingResolutionMs = 0;
          resolutionStatus = (compTime - receivedTime) <= slaConfig.resolution_hours * 3600 * 1000 ? 'MET' : 'OVER_SLA';
        } else {
          remainingResolutionMs = Math.max(0, resolutionDueDate.getTime() - Date.now());
          resolutionStatus = Date.now() > resolutionDueDate.getTime() ? 'OVER_SLA' : 'IN_PROGRESS';
        }

        // Compute SLA Status (On Track, Warning, Critical, Over SLA, Completed)
        if (isDoneOrClosed(t.status)) {
          slaStatus = 'Completed';
        } else if (responseStatus === 'OVER_SLA' || resolutionStatus === 'OVER_SLA') {
          slaStatus = 'Over SLA';
        } else {
          // Evaluate warning thresholds
          const activeResponseRatio = !t.response_date ? (remainingResponseMs / (slaConfig.response_hours * 3600 * 1000)) : 1;
          const activeResolutionRatio = !resolutionTimeAnchor ? (remainingResolutionMs / (slaConfig.resolution_hours * 3600 * 1000)) : 1;
          const minRatio = Math.min(activeResponseRatio, activeResolutionRatio);

          if (minRatio <= 0.15) {
            slaStatus = 'Critical';
          } else if (minRatio <= 0.35) {
            slaStatus = 'Warning';
          } else {
            slaStatus = 'On Track';
          }
        }
      } else {
        responseStatus = 'MET';
        resolutionStatus = 'MET';
        slaStatus = 'Non-SLA';
      }

      // Over SLA Duration (ms)
      let overSlaDurationMs = 0;
      if (isComplaint) {
        if (responseStatus === 'OVER_SLA' && !t.response_date) {
          overSlaDurationMs += (Date.now() - responseDueDate.getTime());
        } else if (responseStatus === 'OVER_SLA' && t.response_date) {
          overSlaDurationMs += (new Date(t.response_date).getTime() - responseDueDate.getTime());
        }

        if (resolutionStatus === 'OVER_SLA' && !resolutionTimeAnchor) {
          overSlaDurationMs += (Date.now() - resolutionDueDate.getTime());
        } else if (resolutionStatus === 'OVER_SLA' && resolutionTimeAnchor) {
          overSlaDurationMs += (new Date(resolutionTimeAnchor).getTime() - resolutionDueDate.getTime());
        }
      }

      // Response & Resolution Percentages (elapsed consumption)
      const elapsedResponse = t.response_date 
        ? (new Date(t.response_date).getTime() - receivedTime) 
        : (Date.now() - receivedTime);
      const responsePercentage = Math.min(100, Math.max(0, Math.round((elapsedResponse / (slaConfig.response_hours * 3600 * 1000)) * 1000) / 10));

      const elapsedResolution = resolutionTimeAnchor 
        ? (new Date(resolutionTimeAnchor).getTime() - receivedTime) 
        : (Date.now() - receivedTime);
      const resolutionPercentage = Math.min(100, Math.max(0, Math.round((elapsedResolution / (slaConfig.resolution_hours * 3600 * 1000)) * 1000) / 10));

      // Calculate approval turnaround hours metric
      let approvalTurnaroundHrs: number | null = null;
      if (t.submitted_for_approval_date) {
        const startApproval = new Date(t.submitted_for_approval_date).getTime();
        const endApproval = t.completion_date ? new Date(t.completion_date).getTime() : Date.now();
        approvalTurnaroundHrs = Math.max(0, Math.round(((endApproval - startApproval) / 3600000) * 10) / 10);
      }

      // Compute Health Score (0 - 100)
      let healthScore = 100;
      if (responseStatus === 'OVER_SLA') healthScore -= 20;
      if (resolutionStatus === 'OVER_SLA') healthScore -= 30;
      
      // Workflow Progress penalties
      const elapsedTotalMs = Date.now() - receivedTime;
      if (t.status === 'Open' && elapsedTotalMs > 12 * 3600 * 1000) {
        healthScore -= 10;
      } else if ((t.status === 'UNDER INVESTIGATION' || t.status === 'ACTION IN PROGRESS') && elapsedTotalMs > 48 * 3600 * 1000) {
        healthScore -= 15;
      }

      // Approval Status penalty
      if (t.status === 'RETURNED') {
        healthScore -= 15;
      }

      // Customer feedback rating
      if (t.rating) {
        if (t.rating <= 2) healthScore -= 20;
        else if (t.rating === 3) healthScore -= 10;
        else if (t.rating === 4) healthScore += 5;
        else if (t.rating === 5) healthScore += 10;
      }
      healthScore = Math.max(0, Math.min(100, healthScore));

      // Health Category mappings
      let healthLevel = 'Excellent';
      let healthColor = 'green';
      if (healthScore >= 90) {
        healthLevel = 'Excellent';
        healthColor = 'green';
      } else if (healthScore >= 75) {
        healthLevel = 'Good';
        healthColor = 'blue';
      } else if (healthScore >= 60) {
        healthLevel = 'Warning';
        healthColor = 'yellow';
      } else if (healthScore >= 40) {
        healthLevel = 'Critical';
        healthColor = 'orange';
      } else {
        healthLevel = 'Failed';
        healthColor = 'red';
      }

      // ---------------------------------------------------------
      // OPERATIONAL ENGINES: Escalations & Reminders checks
      // ONLY executed when explicitly triggered (never on GET) and ONLY for Complaints!
      // ---------------------------------------------------------
      let updatedFields: any = {};
      let needsDatabaseWrite = false;

      if (runSlaSideEffects && isComplaint && !isDoneOrClosed(t.status) && !isReviewOrWaiting(t.status)) {
        // 1. ESCALATION ENGINE CHECK
        let escalationRole = slaConfig.escalation_role || 'Administrator';
        let escalationHours = slaConfig.escalation_hours || 24;

        let isEscalationTriggered = false;
        if (t.priority === 'HIGH' && elapsedTotalMs > 48 * 3600 * 1000) {
          escalationRole = 'Function Head';
          isEscalationTriggered = true;
        } else if (elapsedTotalMs > escalationHours * 3600 * 1000) {
          isEscalationTriggered = true;
        }

        if (isEscalationTriggered && t.escalation_level !== escalationRole) {
          updatedFields.escalation_level = escalationRole;
          updatedFields.escalated = true;
          needsDatabaseWrite = true;

          await repos.VOC_PROGRESS.create({
            id: generateUUID(),
            voc_number: t.voc_number,
            user: 'SYSTEM_SLA',
            activity: 'ESCALATION',
            timestamp: new Date().toISOString(),
            comment: `SLA escalation triggered. Ticket escalated to ${escalationRole} due to unresolved SLA threshold breach.`
          });

          await repos.NOTIFICATION.create({
            id: generateUUID(),
            timestamp: new Date().toISOString(),
            title: `Escalated Case: ${t.voc_number}`,
            message: `VOC ticket ${t.voc_number} has been escalated to ${escalationRole} due to SLA breach.`,
            type: 'escalated',
            voc_number: t.voc_number,
            roles: [escalationRole, 'Administrator'],
            users: [],
            read_by: []
          });

          await PrismaService.logEvent(
            'SYSTEM_SLA',
            'ESCALATE_VOC',
            'SLA_ENGINE',
            `VOC ${t.voc_number} automatically escalated to ${escalationRole} due to SLA breach.`,
            'SUCCESS',
            '127.0.0.1',
            'Server',
            18,
            true,
            ''
          );
        }

        // 2. REMINDER ENGINE CHECK (exact Set token match so '24h' never matches '4h')
        const activeRemainingMs = !t.response_date ? remainingResponseMs : remainingResolutionMs;
        const activeRemainingHrs = activeRemainingMs / (3600 * 1000);
        
        const triggers = (slaConfig.reminder_triggers || "24,12,4,1")
          .split(',')
          .map((x: string) => parseInt(x.trim(), 10))
          .filter((n: number) => !isNaN(n) && n > 0);
        const sentSet = new Set(
          String(t.sent_reminders || '')
            .split(',')
            .map((s: string) => s.trim())
            .filter(Boolean)
        );
        let reminderChanged = false;

        for (const trig of triggers) {
          if (activeRemainingHrs <= trig && activeRemainingHrs > 0) {
            const token = `${trig}h`;
            if (!sentSet.has(token)) {
              sentSet.add(token);
              reminderChanged = true;
              needsDatabaseWrite = true;

              await repos.NOTIFICATION.create({
                id: generateUUID(),
                timestamp: new Date().toISOString(),
                title: `SLA Warning: ${t.voc_number}`,
                message: `VOC ticket ${t.voc_number} has less than ${trig} hours remaining before SLA limit.`,
                type: 'over_sla',
                voc_number: t.voc_number,
                roles: ['Operation Lead', 'Koordinator Area', 'Function Head', 'Administrator'],
                users: [],
                read_by: []
              });

              await PrismaService.logEvent(
                'SYSTEM_SLA',
                'REMINDER_GENERATION',
                'REMINDER_ENGINE',
                `SLA reminder generated for VOC ${t.voc_number} at ${trig}h remaining.`,
                'SUCCESS',
                '127.0.0.1',
                'Server',
                8,
                true,
                ''
              );
            }
          }
        }

        // Over SLA reminder
        if (activeRemainingMs === 0 && !sentSet.has('over_sla')) {
          sentSet.add('over_sla');
          reminderChanged = true;
          needsDatabaseWrite = true;

          await repos.NOTIFICATION.create({
            id: generateUUID(),
            timestamp: new Date().toISOString(),
            title: `SLA Breached: ${t.voc_number}`,
            message: `VOC ticket ${t.voc_number} has breached its SLA threshold.`,
            type: 'over_sla',
            voc_number: t.voc_number,
            roles: ['Operation Lead', 'Function Head', 'Administrator'],
            users: [],
            read_by: []
          });

          await PrismaService.logEvent(
            'SYSTEM_SLA',
            'SLA_BREACH_REMINDER',
            'REMINDER_ENGINE',
            `SLA breach alert triggered for VOC ${t.voc_number}.`,
            'SUCCESS',
            '127.0.0.1',
            'Server',
            10,
            true,
            ''
          );
        }

        if (reminderChanged) {
          updatedFields.sent_reminders = Array.from(sentSet).join(',');
        }
      }

      // If changes occurred, save back to VOC_HEADER
      if (needsDatabaseWrite) {
        await repos.VOC_HEADER.update('voc_number', t.voc_number, updatedFields);
      }

      processed.push({
        ...t,
        ...updatedFields,
        responseDueDate: responseDueDate.toISOString(),
        resolutionDueDate: resolutionDueDate.toISOString(),
        remainingResponseMs,
        remainingResolutionMs,
        slaStatus,
        overSlaDurationMs,
        responsePercentage,
        resolutionPercentage,
        healthScore,
        healthLevel,
        healthColor,
        responseSLAStatus: responseStatus,
        resolutionSLAStatus: resolutionStatus,
        responseSLARemainingHrs: Math.round((remainingResponseMs / 3600000) * 10) / 10,
        resolutionSLARemainingHrs: Math.round((remainingResolutionMs / 3600000) * 10) / 10,
        responseSLALimitHours: slaConfig.response_hours,
        resolutionSLALimitHours: slaConfig.resolution_hours,
        approvalTurnaroundHrs
      });
    }

    return processed;
  }

  // 2.5 Batch Load all tickets with details (SLA config, progress timeline, approval history, and customer feedback)
  public static async getProcessedTicketsWithDetails(options?: { take?: number; skip?: number; where?: any }): Promise<any[]> {
    const processed = await this.getProcessedTickets(options);
    
    // Batch fetch other related records in one go
    const allProgress = await repos.VOC_PROGRESS.findAll({ take: 5000 });
    const allApprovals = await repos.VOC_APPROVAL.findAll({ take: 5000 });
    const allFeedback = await repos.VOC_FEEDBACK.findAll({ take: 5000 });
    const slas = await repos.MASTER_SLA.findAll({ take: 500 });
    const allUsers = await repos.MASTER_USER.findAll({ take: 2000 });

    const userMap: Record<string, string> = {};
    (allUsers || []).forEach(u => {
      if (u.username) userMap[String(u.username).trim().toLowerCase()] = u.full_name || u.username;
      if (u.employee_id) userMap[String(u.employee_id).trim().toLowerCase()] = u.full_name || u.username;
      if (u.email) userMap[String(u.email).trim().toLowerCase()] = u.full_name || u.username;
      if (u.full_name) userMap[String(u.full_name).trim().toLowerCase()] = u.full_name;
    });

    // Grouping by voc_number for efficient O(N) mapping in memory
    const progressMap: Record<string, any[]> = {};
    const approvalsMap: Record<string, any[]> = {};
    const feedbackMap: Record<string, any> = {};

    allProgress.forEach(p => {
      if (!p.voc_number) return;
      if (!progressMap[p.voc_number]) {
        progressMap[p.voc_number] = [];
      }
      progressMap[p.voc_number].push(p);
    });

    allApprovals.forEach(a => {
      if (!a.voc_number) return;
      if (!approvalsMap[a.voc_number]) {
        approvalsMap[a.voc_number] = [];
      }
      approvalsMap[a.voc_number].push(a);
    });

    allFeedback.forEach(f => {
      if (!f.voc_number) return;
      feedbackMap[f.voc_number] = f;
    });

    // Map back to each processed ticket
    const mapped = processed.map(t => {
      const timeline = (progressMap[t.voc_number] || [])
        .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

      const approvals = (approvalsMap[t.voc_number] || [])
        .sort((a, b) => new Date(a.request_date).getTime() - new Date(b.request_date).getTime());

      const feedback = feedbackMap[t.voc_number] || null;

      const slaConfig = slas.find(s => s.priority === t.priority) || { 
        response_hours: 24, 
        resolution_hours: 48,
        reminder_triggers: "24,12,4,1",
        escalation_hours: 24,
        escalation_role: "Administrator"
      };

      const creatorRaw = String(t.created_by || timeline[0]?.user || '').trim();
      const resolvedCreatedBy = userMap[creatorRaw.toLowerCase()] || creatorRaw || '';

      const reviewerRaw = String(t.reviewer || '').trim();
      const resolvedReviewer = userMap[reviewerRaw.toLowerCase()] || reviewerRaw || '';

      const updatedByRaw = String(t.updated_by || '').trim();
      const resolvedUpdatedBy = userMap[updatedByRaw.toLowerCase()] || updatedByRaw || '';

      const resolvedTimeline = timeline.map(p => {
        const uRaw = String(p.user || '').trim();
        const resolvedUser = userMap[uRaw.toLowerCase()] || userMap[uRaw] || uRaw;
        return {
          ...p,
          user: resolvedUser,
          user_name: resolvedUser
        };
      });

      return {
        ...t,
        created_by: resolvedCreatedBy || t.created_by,
        created_by_name: resolvedCreatedBy || t.created_by,
        reviewer: resolvedReviewer || t.reviewer,
        reviewer_name: resolvedReviewer || t.reviewer,
        updated_by: resolvedUpdatedBy || t.updated_by,
        updated_by_name: resolvedUpdatedBy || t.updated_by,
        timeline: resolvedTimeline,
        approvals,
        feedback,
        slaConfig
      };
    });

    // Sort newest first: primarily by received_date/created_at descending, secondarily by voc_number descending
    return mapped.sort((a, b) => {
      const dateA = new Date(a.created_at || a.received_date).getTime();
      const dateB = new Date(b.created_at || b.received_date).getTime();
      if (dateB !== dateA) {
        return dateB - dateA;
      }
      return (b.voc_number || '').localeCompare(a.voc_number || '');
    });
  }

  // 3. KPI Analytics Dashboard Builder
  public static async getDashboardStats(): Promise<any> {
    const tickets = await repos.VOC_HEADER.findAll();
    const slas = await repos.MASTER_SLA.findAll();
    const progressLogs = await repos.VOC_PROGRESS.findAll();

    // 1. Basic Counts
    const total = tickets.length;
    const closed = tickets.filter(t => isDoneOrClosed(t.status)).length;
    const open = total - closed;
    const highPriority = tickets.filter(t => t.priority === 'HIGH' && !isDoneOrClosed(t.status)).length;
    const waitingApproval = tickets.filter(t => isReviewOrWaiting(t.status)).length;

    // 2. SLA calculations
    let overSlaCount = 0;
    let totalResponseTimeMs = 0;
    let responseSlaComputedCount = 0;
    let totalResolutionTimeMs = 0;
    let resolutionSlaComputedCount = 0;
    let totalRatings = 0;
    let ratingCount = 0;

    tickets.forEach(t => {
      const slaConfig = slas.find(s => s.priority === t.priority) || { response_hours: 24, resolution_hours: 48 };
      const recTime = new Date(t.received_date).getTime();

      // Check Response SLA Limit
      if (t.response_date) {
        const respTime = new Date(t.response_date).getTime();
        const actualResponseHrs = (respTime - recTime) / (3600 * 1000);
        if (actualResponseHrs > slaConfig.response_hours) overSlaCount++;
        totalResponseTimeMs += (respTime - recTime);
        responseSlaComputedCount++;
      } else {
        const limitTime = recTime + slaConfig.response_hours * 3600 * 1000;
        if (Date.now() > limitTime) overSlaCount++;
      }

      // Check Resolution SLA Limit
      if (t.completion_date) {
        const compTime = new Date(t.completion_date).getTime();
        const actualResolutionHrs = (compTime - recTime) / (3600 * 1000);
        if (actualResolutionHrs > slaConfig.resolution_hours) overSlaCount++;
        totalResolutionTimeMs += (compTime - recTime);
        resolutionSlaComputedCount++;
      } else {
        const limitTime = recTime + slaConfig.resolution_hours * 3600 * 1000;
        if (Date.now() > limitTime) overSlaCount++;
      }

      // CSI Ratings Average
      if (t.rating) {
        totalRatings += t.rating;
        ratingCount++;
      }
    });

    const avgResponseTimeHrs = responseSlaComputedCount > 0 
      ? Math.round((totalResponseTimeMs / (3600 * 1000 * responseSlaComputedCount)) * 10) / 10 
      : 0;

    const avgResolutionTimeHrs = resolutionSlaComputedCount > 0 
      ? Math.round((totalResolutionTimeMs / (3600 * 1000 * resolutionSlaComputedCount)) * 10) / 10 
      : 0;

    const csatPercent = ratingCount > 0 
      ? Math.round((totalRatings / (ratingCount * 5)) * 100) 
      : 0;

    // 3. Trends (Last 7 days or weeks)
    const trendMap: Record<string, { total: number; closed: number }> = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      trendMap[key] = { total: 0, closed: 0 };
    }

    tickets.forEach(t => {
      const dateKey = t.created_at ? t.created_at.slice(0, 10) : new Date().toISOString().slice(0, 10);
      if (trendMap[dateKey]) {
        trendMap[dateKey].total++;
        if (isDoneOrClosed(t.status)) {
          trendMap[dateKey].closed++;
        }
      }
    });

    const trend = Object.entries(trendMap).map(([date, counts]) => ({
      date,
      ...counts
    }));

    // 4. Branch distributions
    const branches: Record<string, number> = {};
    tickets.forEach(t => {
      if (t.branch) branches[t.branch] = (branches[t.branch] || 0) + 1;
    });
    const branchDist = Object.entries(branches).map(([name, count]) => ({ name, count }));

    // 5. Category distribution
    const categories: Record<string, number> = {};
    tickets.forEach(t => {
      if (t.category) categories[t.category] = (categories[t.category] || 0) + 1;
    });
    const categoryDist = Object.entries(categories).map(([name, count]) => ({ name, count }));

    // 6. SMART distribution
    const smart: Record<string, number> = {};
    tickets.forEach(t => {
      if (t.smart_value) {
        smart[t.smart_value] = (smart[t.smart_value] || 0) + 1;
      }
    });
    const smartDist = Object.entries(smart).map(([name, count]) => ({ name, count }));

    // 7. Priority distribution
    const priorities: Record<string, number> = {};
    tickets.forEach(t => {
      if (t.priority) priorities[t.priority] = (priorities[t.priority] || 0) + 1;
    });
    const priorityDist = Object.entries(priorities).map(([name, count]) => ({ name, count }));

    // 8. Top drivers involved
    const drivers: Record<string, number> = {};
    tickets.forEach(t => {
      if (t.driver_name) drivers[t.driver_name] = (drivers[t.driver_name] || 0) + 1;
    });
    const topDrivers = Object.entries(drivers)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // 9. Top Customers reporting
    const customers: Record<string, number> = {};
    tickets.forEach(t => {
      if (t.customer) customers[t.customer] = (customers[t.customer] || 0) + 1;
    });
    const topCustomers = Object.entries(customers)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // 10. Recent logs / activities
    const recentActivities = progressLogs
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 10);

    // SMART Analytics computation
    let mostCommonSmartValue = "N/A";
    let maxSmartCount = 0;
    Object.entries(smart).forEach(([val, count]) => {
      if (count > maxSmartCount) {
        maxSmartCount = count;
        mostCommonSmartValue = val;
      }
    });

    const totalWithSmart = Object.values(smart).reduce((a, b) => a + b, 0);
    const smartDistPercent = Object.entries(smart).map(([name, count]) => ({
      name,
      count,
      percentage: totalWithSmart > 0 ? Math.round((count / totalWithSmart) * 100) : 0
    }));

    const smartTrendByMonth: Record<string, Record<string, number>> = {};
    tickets.forEach(t => {
      if (t.smart_value) {
        const dateObj = t.created_at ? new Date(t.created_at) : new Date();
        const monthKey = dateObj.toLocaleString('en-US', { month: 'short', year: 'numeric' });
        if (!smartTrendByMonth[monthKey]) {
          smartTrendByMonth[monthKey] = { Sehat: 0, Melayani: 0, Ahli: 0, Rapi: 0, Terpercaya: 0 };
        }
        if (smartTrendByMonth[monthKey][t.smart_value] !== undefined) {
          smartTrendByMonth[monthKey][t.smart_value]++;
        }
      }
    });
    const smartTrendByMonthList = Object.entries(smartTrendByMonth).map(([month, values]) => ({
      month,
      ...values
    }));

    const smartTrendByBranch: Record<string, Record<string, number>> = {};
    tickets.forEach(t => {
      if (t.branch && t.smart_value) {
        if (!smartTrendByBranch[t.branch]) {
          smartTrendByBranch[t.branch] = { Sehat: 0, Melayani: 0, Ahli: 0, Rapi: 0, Terpercaya: 0 };
        }
        if (smartTrendByBranch[t.branch][t.smart_value] !== undefined) {
          smartTrendByBranch[t.branch][t.smart_value]++;
        }
      }
    });
    const smartTrendByBranchList = Object.entries(smartTrendByBranch).map(([branch, values]) => ({
      branch,
      ...values
    }));

    const smartTrendByCustomer: Record<string, Record<string, number>> = {};
    tickets.forEach(t => {
      if (t.customer && t.smart_value) {
        if (!smartTrendByCustomer[t.customer]) {
          smartTrendByCustomer[t.customer] = { Sehat: 0, Melayani: 0, Ahli: 0, Rapi: 0, Terpercaya: 0 };
        }
        if (smartTrendByCustomer[t.customer][t.smart_value] !== undefined) {
          smartTrendByCustomer[t.customer][t.smart_value]++;
        }
      }
    });
    const smartTrendByCustomerList = Object.entries(smartTrendByCustomer).map(([customer, values]) => ({
      customer,
      ...values
    }));

    const smartTrendByDriver: Record<string, Record<string, number>> = {};
    tickets.forEach(t => {
      if (t.driver_name && t.smart_value) {
        if (!smartTrendByDriver[t.driver_name]) {
          smartTrendByDriver[t.driver_name] = { Sehat: 0, Melayani: 0, Ahli: 0, Rapi: 0, Terpercaya: 0 };
        }
        if (smartTrendByDriver[t.driver_name][t.smart_value] !== undefined) {
          smartTrendByDriver[t.driver_name][t.smart_value]++;
        }
      }
    });
    const smartTrendByDriverList = Object.entries(smartTrendByDriver).map(([driver, values]) => ({
      driver,
      ...values
    }));

    const smartPerformanceIndex: Record<string, { total: number; closed: number; score: number }> = {
      Sehat: { total: 0, closed: 0, score: 100 },
      Melayani: { total: 0, closed: 0, score: 100 },
      Ahli: { total: 0, closed: 0, score: 100 },
      Rapi: { total: 0, closed: 0, score: 100 },
      Terpercaya: { total: 0, closed: 0, score: 100 }
    };
    tickets.forEach(t => {
      if (t.smart_value && smartPerformanceIndex[t.smart_value]) {
        smartPerformanceIndex[t.smart_value].total++;
        if (isDoneOrClosed(t.status)) {
          smartPerformanceIndex[t.smart_value].closed++;
        }
      }
    });
    Object.keys(smartPerformanceIndex).forEach(key => {
      const spi = smartPerformanceIndex[key];
      spi.score = spi.total > 0 ? Math.round((spi.closed / spi.total) * 100) : 100;
    });

    const topSmartIssues = tickets
      .filter(t => t.smart_value && t.problem_id)
      .slice(0, 10)
      .map(t => ({
        voc_number: t.voc_number,
        problem_id: t.problem_id,
        smart_value: t.smart_value,
        status: t.status,
        driver_name: t.driver_name,
        customer: t.customer
      }));

    return {
      kpis: {
        total,
        open,
        closed,
        highPriority,
        waitingApproval,
        overSla: overSlaCount,
        avgResponseTime: avgResponseTimeHrs,
        avgResolutionTime: avgResolutionTimeHrs,
        csat: csatPercent
      },
      trend,
      branchDist,
      categoryDist,
      smartDist,
      priorityDist,
      topDrivers,
      topCustomers,
      recentActivities,
      smartAnalytics: {
        mostCommonSmartValue,
        smartDistPercent,
        smartTrendByMonth: smartTrendByMonthList,
        smartTrendByBranch: smartTrendByBranchList,
        smartTrendByCustomer: smartTrendByCustomerList,
        smartTrendByDriver: smartTrendByDriverList,
        smartPerformanceIndex,
        topSmartIssues
      }
    };
  }

  // 4. Transaction Engine: Save Wizard Step 1
  public static async executeSaveStep1Transaction(
    username: string,
    vocNumber: string | null,
    body: any,
    user: any
  ): Promise<any> {
    const isDraft = body.status === 'DRAFT' || body.is_draft === true;

    if (!body.operation_lead) {
      body.operation_lead = user?.full_name || user?.username || username;
    }

    // A. Validate
    const valResult = this.validateWorkflowStep(1, { ...body, is_draft: isDraft }, user);
    if (!valResult.valid) {
      throw new Error(`Validation failed: ${valResult.errors?.join(', ')}`);
    }

    let resolvedVocNumber = vocNumber;
    let existingTicket = null;

    if (vocNumber) {
      existingTicket = await repos.VOC_HEADER.findOne('voc_number', vocNumber);
      if (!existingTicket) throw new Error(`VOC Ticket ${vocNumber} not found.`);
      assertTicketScope(user, existingTicket);
      if (isDoneOrClosed(existingTicket.status)) {
        throw new Error('Tiket yang sudah DONE tidak dapat diubah.');
      }
      if (!isDraft && !['DRAFT', 'OPEN', 'NEW', ''].includes((existingTicket.status || '').toUpperCase())) {
        // Prevent silently resetting advanced statuses back to OPEN
      }
    }

    try {
      // B. Resolve Driver & SLA dates
      const driverObj = await repos.MASTER_DRIVER.findOne('id', body.driver_id);
      const driver_name = driverObj ? driverObj.name : (body.driver_name || 'Unknown Driver');

      const slaConfig = await repos.MASTER_SLA.findOne('priority', body.priority);
      const slaHours = slaConfig ? slaConfig.resolution_hours : 48;
      const receivedTime = body.received_date ? new Date(body.received_date).getTime() : Date.now();
      const estimated_due_date = new Date(receivedTime + slaHours * 3600 * 1000).toISOString();

      let savedTicket;
      const voc_type = body.voc_type || 'Komplain';
      const category = voc_type === 'Komplain' ? (body.category || '') : '';
      // Never reset an already-progressed ticket back to OPEN/DRAFT on Step 1 edit
      let status = isDraft ? 'DRAFT' : 'OPEN';
      if (existingTicket) {
        const curUpper = String(existingTicket.status || '').toUpperCase();
        if (!['', 'DRAFT', 'OPEN', 'NEW'].includes(curUpper)) {
          status = existingTicket.status;
        }
      }

      const nowIso = new Date().toISOString();
      const updatedBody = {
        branch: body.branch || '',
        received_date: body.received_date || '',
        source: body.source || '',
        customer: body.customer || '',
        customer_pic: body.customer_pic || '',
        driver_id: body.driver_id || '',
        driver_name,
        priority: body.priority || 'LOW',
        category,
        complaint_detail: body.complaint_detail || '',
        attachment_url: body.attachment_url || '',
        operation_lead: body.operation_lead || '',
        voc_type,
        pic_followup_role: body.pic_followup_role || '',
        pic_followup: body.pic_followup || '',
        pic_followup_notes: body.pic_followup_notes || '',
        status,
        estimated_due_date,
        updated_by: username,
        updated_at: nowIso
      };

      const prisma = getPrismaClient();

      if (resolvedVocNumber && existingTicket) {
        const activity = isDraft ? 'Draft Saved' : 'VOC Submitted';
        const comment = isDraft ? 'VOC Draft details saved.' : 'VOC Submitted and set to OPEN.';
        if (prisma && typeof prisma.$transaction === 'function') {
          savedTicket = await prisma.$transaction(async (tx: any) => {
            await tx.vocHeader.updateMany({ where: { voc_number: resolvedVocNumber }, data: updatedBody });
            const row = await tx.vocHeader.findFirst({ where: { voc_number: resolvedVocNumber } });
            await tx.vocProgress.create({
              data: { id: generateUUID(), voc_number: resolvedVocNumber, timestamp: nowIso, user: username, activity, comment }
            });
            await tx.systemLog.create({
              data: {
                id: generateUUID(), timestamp: nowIso, username, action: 'UPDATE_VOC_INPUT', moduleName: 'VOC_MODULE',
                detail: `Updated Step 1 details for VOC ${resolvedVocNumber}`, status: 'SUCCESS',
                ip_address: '127.0.0.1', user_agent: 'Server', execution_time_ms: 0, success: true, failure_reason: ''
              }
            });
            return row;
          });
        } else {
          savedTicket = await repos.VOC_HEADER.update('voc_number', resolvedVocNumber, updatedBody);
          await PrismaService.addTimelineRecord(resolvedVocNumber, username, activity, comment);
          await PrismaService.logEvent(username, 'UPDATE_VOC_INPUT', 'VOC_MODULE', `Updated Step 1 details for VOC ${resolvedVocNumber}`);
        }
      } else {
        // Retry up to 3 times on unique-number collision (P2002) under concurrent submits
        let attempt = 0;
        while (attempt < 3) {
          attempt++;
          try {
            if (prisma && typeof prisma.$transaction === 'function') {
              savedTicket = await prisma.$transaction(async (tx: any) => {
                const nextVoc = await PrismaService.generateVocNumber(tx);
                resolvedVocNumber = nextVoc;
                const newTicket = {
                  ...updatedBody,
                  voc_number: nextVoc,
                  created_by: username,
                  updated_by: username,
                  created_at: nowIso,
                  assigned_coordinator: '',
                  problem_id: '',
                  smart_value: '',
                  root_cause_category: '',
                  investigation_notes: '',
                  validation_result: '',
                  validation_status: 'OPEN',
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
                  review_notes: '',
                  reviewer: '',
                  closing_notes: '',
                  internal_notes: '',
                  rating: null,
                  feedback_comment: ''
                };
                const created = await tx.vocHeader.create({ data: newTicket });
                await tx.vocProgress.create({
                  data: {
                    id: generateUUID(), voc_number: nextVoc, timestamp: nowIso, user: username,
                    activity: isDraft ? 'Draft Created' : 'VOC Created',
                    comment: isDraft ? 'VOC Draft initiated.' : `Complaint registered. Status set to OPEN.`
                  }
                });
                await tx.systemLog.create({
                  data: {
                    id: generateUUID(), timestamp: nowIso, username, action: 'CREATE_VOC', moduleName: 'VOC_MODULE',
                    detail: `Registered new VOC Ticket ${nextVoc}`, status: 'SUCCESS',
                    ip_address: '127.0.0.1', user_agent: 'Server', execution_time_ms: 0, success: true, failure_reason: ''
                  }
                });
                return created;
              });
            } else {
              resolvedVocNumber = await PrismaService.generateVocNumber();
              const newTicket = {
                ...updatedBody,
                voc_number: resolvedVocNumber,
                created_by: username,
                updated_by: username,
                created_at: nowIso,
                assigned_coordinator: '',
                problem_id: '',
                smart_value: '',
                root_cause_category: '',
                investigation_notes: '',
                validation_result: '',
                validation_status: 'OPEN',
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
                review_notes: '',
                reviewer: '',
                closing_notes: '',
                internal_notes: '',
                rating: null,
                feedback_comment: ''
              };
              savedTicket = await repos.VOC_HEADER.create(newTicket);
              await PrismaService.addTimelineRecord(resolvedVocNumber, username, isDraft ? 'Draft Created' : 'VOC Created', isDraft ? 'VOC Draft initiated.' : `Complaint registered. Status set to OPEN.`);
              await PrismaService.logEvent(username, 'CREATE_VOC', 'VOC_MODULE', `Registered new VOC Ticket ${resolvedVocNumber}`);
            }
            break;
          } catch (createErr: any) {
            const isUniqueConflict = createErr?.code === 'P2002' || String(createErr?.message || '').includes('Unique constraint');
            if (isUniqueConflict && attempt < 3) {
              continue;
            }
            throw createErr;
          }
        }
      }

      return savedTicket;
    } catch (err: any) {
      console.error(`[Transaction Engine] Rollback step 1 transaction for ${resolvedVocNumber}:`, err.message);
      throw new Error(`Transaction failed: ${err.message}`);
    }
  }

  // 5. Transaction Engine: Save Wizard Step 2 Investigation & Resolution
  public static async executeSaveStep2Transaction(
    username: string,
    vocNumber: string,
    body: any,
    user: any
  ): Promise<any> {
    if (!userHasStepPermission(user, ['edit_step2', 'Edit Wizard Step 2'])) {
      throw new Error('Forbidden: Anda tidak memiliki izin untuk mengubah Step 2 (Investigasi).');
    }

    const existing = await repos.VOC_HEADER.findOne('voc_number', vocNumber);
    if (!existing) throw new Error(`VOC Ticket ${vocNumber} not found.`);

    assertTicketScope(user, existing);
    if (isDoneOrClosed(existing.status)) {
      throw new Error('Tiket yang sudah DONE tidak dapat diubah.');
    }

    const isDraft = body.is_draft === true;

    // A. Validate if not saving draft
    if (!isDraft) {
      const valResult = this.validateWorkflowStep(2, { ...existing, ...body }, user);
      if (!valResult.valid) {
        throw new Error(`Validation failed: ${valResult.errors?.join(', ')}`);
      }
    }

    try {
      // SYSTEM BEHAVIOR: Save response_date once on first save in step 2
      const response_date = existing.response_date || new Date().toISOString();
      const nextStatus = isDraft ? 'ON PROGRESS' : 'COMPLETE';

      const valResVal = body.validation_result || existing.validation_result || 'VALID';
      const updatedFields: any = {
        validation_result: valResVal,
        validation_status: valResVal === 'VALID' ? 'VALIDATED' : (valResVal === 'INVALID' ? 'REJECTED' : 'VALIDATED'),
        problem_id: body.problem_id || existing.problem_id,
        smart_value: body.smart_value || existing.smart_value,
        root_cause_category: body.root_cause_category || existing.root_cause_category,
        investigation_notes: body.investigation_notes || existing.investigation_notes,
        corrective_action: body.corrective_action || existing.corrective_action,
        preventive_action: body.preventive_action || existing.preventive_action,
        solution: body.solution || existing.solution,
        progress_notes: body.progress_notes || existing.progress_notes,
        progress_status: body.progress_status || existing.progress_status,
        attendance_doc_url: body.attendance_doc_url !== undefined ? body.attendance_doc_url : existing.attendance_doc_url,
        minutes_doc_url: body.minutes_doc_url !== undefined ? body.minutes_doc_url : existing.minutes_doc_url,
        response_date,
        status: nextStatus,
        updated_by: username,
        updated_at: new Date().toISOString()
      };

      const nowIso = new Date().toISOString();
      const timelineActivity = isDraft ? 'Investigation Updated' : 'Investigation Completed';
      const timelineComment = isDraft 
        ? `Investigation progress updated and status set to ON PROGRESS.`
        : `Investigation progress completed and status set to COMPLETE.`;

      const prisma = getPrismaClient();
      let updated: any;
      if (prisma && typeof prisma.$transaction === 'function') {
        updated = await prisma.$transaction(async (tx: any) => {
          await tx.vocHeader.updateMany({ where: { voc_number: vocNumber }, data: updatedFields });
          const row = await tx.vocHeader.findFirst({ where: { voc_number: vocNumber } });
          await tx.vocProgress.create({
            data: { id: generateUUID(), voc_number: vocNumber, timestamp: nowIso, user: username, activity: timelineActivity, comment: timelineComment }
          });
          await tx.systemLog.create({
            data: {
              id: generateUUID(), timestamp: nowIso, username, action: 'UPDATE_VOC_VALIDATION', moduleName: 'VOC_MODULE',
              detail: `Updated Step 2 for VOC ${vocNumber}`, status: 'SUCCESS',
              ip_address: '127.0.0.1', user_agent: 'Server', execution_time_ms: 0, success: true, failure_reason: ''
            }
          });
          return row;
        });
      } else {
        updated = await repos.VOC_HEADER.update('voc_number', vocNumber, updatedFields);
        await PrismaService.addTimelineRecord(vocNumber, username, timelineActivity, timelineComment);
        await PrismaService.logEvent(username, 'UPDATE_VOC_VALIDATION', 'VOC_MODULE', `Updated Step 2 for VOC ${vocNumber}`);
      }

      return updated;
    } catch (err: any) {
      console.error(`[Transaction Engine] Rollback step 2 for ${vocNumber}:`, err.message);
      throw new Error(`Transaction failed: ${err.message}`);
    }
  }

  // 6. Transaction Engine: Save Wizard Step 3 Closing & Submit to Reviewer
  public static async executeSaveStep3Transaction(
    username: string,
    vocNumber: string,
    body: any,
    user: any
  ): Promise<any> {
    if (!userHasStepPermission(user, ['edit_step3', 'Edit Wizard Step 3'])) {
      throw new Error('Forbidden: Anda tidak memiliki izin untuk mengubah Step 3 (Penutupan).');
    }

    const existing = await repos.VOC_HEADER.findOne('voc_number', vocNumber);
    if (!existing) throw new Error(`VOC Ticket ${vocNumber} not found.`);

    assertTicketScope(user, existing);
    if (isDoneOrClosed(existing.status)) {
      throw new Error('Tiket yang sudah DONE tidak dapat diubah.');
    }
    const curStep3Status = String(existing.status || '').toUpperCase();
    const isComplete = body.is_complete === true;
    const isComplaintTicket = !existing.voc_type || existing.voc_type === 'Komplain';
    if (isComplete && isComplaintTicket) {
      if (['DRAFT', 'OPEN', 'NEW', ''].includes(curStep3Status)) {
        throw new Error('Tiket Komplain harus melalui Step 2 (Investigasi) terlebih dahulu sebelum diajukan ke Reviewer.');
      }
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
          throw new Error(`Investigasi Step 2 belum lengkap (${missingInv.join(', ')}). Lengkapi Step 2 terlebih dahulu sebelum mengajukan ke Reviewer.`);
        }
      }
    }

    // A. Validate if completing
    if (isComplete) {
      const valResult = this.validateWorkflowStep(3, { ...existing, ...body }, user);
      if (!valResult.valid) {
        throw new Error(`Validation failed: ${valResult.errors?.join(', ')}`);
      }
    }

    try {
      const completion_date = isComplete ? new Date().toISOString() : existing.completion_date;
      const nextStatus = isComplete ? 'REVIEW' : existing.status;

      const updatedFields: any = {
        agreement_date: body.agreement_date || existing.agreement_date,
        execution_date: body.execution_date || existing.execution_date,
        closing_notes: body.closing_notes || existing.closing_notes,
        internal_notes: body.internal_notes || existing.internal_notes,
        attendance_doc_url: body.attendance_doc_url !== undefined ? body.attendance_doc_url : existing.attendance_doc_url,
        minutes_doc_url: body.minutes_doc_url !== undefined ? body.minutes_doc_url : existing.minutes_doc_url,
        completion_date,
        status: nextStatus,
        updated_by: username,
        updated_at: new Date().toISOString()
      };

      const nowIso = new Date().toISOString();
      const timelineActivity = isComplete ? 'Diajukan ke Reviewer' : 'Catatan Penutupan Disimpan';
      const timelineComment = isComplete ? 'Penanganan selesai dan tiket diajukan ke Reviewer untuk peninjauan akhir.' : 'Draft catatan penutupan kasus disimpan.';

      const prisma = getPrismaClient();
      let updated: any;
      if (prisma && typeof prisma.$transaction === 'function') {
        updated = await prisma.$transaction(async (tx: any) => {
          await tx.vocHeader.updateMany({ where: { voc_number: vocNumber }, data: updatedFields });
          const row = await tx.vocHeader.findFirst({ where: { voc_number: vocNumber } });
          await tx.vocProgress.create({
            data: { id: generateUUID(), voc_number: vocNumber, timestamp: nowIso, user: username, activity: timelineActivity, comment: timelineComment }
          });
          await tx.systemLog.create({
            data: {
              id: generateUUID(), timestamp: nowIso, username, action: 'UPDATE_VOC_ACTIONS', moduleName: 'VOC_MODULE',
              detail: `Saved step 3 details for VOC ${vocNumber}. Is Complete: ${isComplete}`, status: 'SUCCESS',
              ip_address: '127.0.0.1', user_agent: 'Server', execution_time_ms: 0, success: true, failure_reason: ''
            }
          });
          return row;
        });
      } else {
        updated = await repos.VOC_HEADER.update('voc_number', vocNumber, updatedFields);
        await PrismaService.addTimelineRecord(vocNumber, username, timelineActivity, timelineComment);
        await PrismaService.logEvent(username, 'UPDATE_VOC_ACTIONS', 'VOC_MODULE', `Saved step 3 details for VOC ${vocNumber}. Is Complete: ${isComplete}`);
      }

      return updated;
    } catch (err: any) {
      console.error(`[Transaction Engine] Rollback step 3 for ${vocNumber}:`, err.message);
      throw new Error(`Transaction failed: ${err.message}`);
    }
  }

  // 7. Transaction Engine: Save Wizard Step 4 Closure Review (Fallback wrapper for CJS)
  public static async executeSaveStep4Transaction(
    username: string,
    vocNumber: string,
    body: any,
    user: any
  ): Promise<any> {
    return this.executeSaveStep3Transaction(username, vocNumber, body, user);
  }
}
export default VocService;
