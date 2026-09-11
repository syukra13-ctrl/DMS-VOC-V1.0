# Driver Management Services (DMS) — VOC Portal User Guide

Welcome to the DMS Voice of Customer (VOC) Portal. This guide details the step-by-step procedures for handling cargo and driver complaints from receipt to closure.

---

## 🔐 1. Logging Into the System

The VOC Portal uses a secure **Role-Based Access Control (RBAC)** model. Based on your department and role, different tabs and capabilities will be visible to you:

1. Open the portal URL in your web browser.
2. Enter your assigned **Username** and secure **Password**.
3. Click **Sign in to Console**.
4. In case of 5 consecutive failed login attempts, your account will lock automatically for **15 minutes** to prevent brute-force attacks.

### Quick Login Profiles:
- **Admin**: Complete system-wide control, raw DB console, and security logs access.
- **Section Head**: Oversees regional performance, approves corrective actions, and reviews returned/rejected cases.
- **Operation Lead**: Registers complaints (Step 1), assigns coordinators (Step 2), and manages overall closure checks (Step 4).
- **Driver Coordinator**: Conducts investigations on the ground, enters problem statement findings, and updates action/progress notes (Step 3).

---

## 📊 2. Care Dashboard & SLA Intelligence

Upon logging in, you will be greeted by the **Care Dashboard**:

- **Summary Cards**: Displays live tallies of total complaints, active cases (In-Progress), breaches (Over SLA), and the overall Fleet Health Score.
- **Dynamic SLA Alerts**: Warns of pending deadlines. Tickets on track are highlighted in green, warnings in amber (less than 35% time remaining), criticals in red (less than 15% remaining), and breaches in blinking dark red.
- **Global Filters**: Narrow down tickets by branch location, customer accounts, driver name, priority level, SMART value, status, or assignee.
- **SLA Intelligence Tab**: View response/resolution timers, average performance scores, and escalations lists in real-time.

---

## 📋 3. Registering a Complaint (VOC Wizard - Step 1)

**Role Required**: Operation Lead, Administrator

When a client reports a complaint (via WhatsApp, Call, Email, or Letter):
1. Navigate to the **VOC Registry** and click **Register New Complaint**.
2. **Step 1: Receipt & Registration**:
   - Select the **Branch** location.
   - Set the **Received Date** and select the **Source**.
   - Input the **Customer Name** and the client's **PIC Contact Name**.
   - Select the involved **Driver** from the dropdown.
   - Choose the **Priority Level** (Critical, High, Medium, Low) which immediately defines response/resolution timelines.
   - Choose the **Complaint Category** and type the **Complaint Detail** description.
   - Select the assigned **Operation Lead** who will oversee the ticket.
   - Upload any attachment file (e.g., photo of damaged cargo) if available.
3. Click **Next Step: Validation & Root Cause** to submit.

---

## 🔍 4. Verification & Assignment (VOC Wizard - Step 2)

**Role Required**: Operation Lead, Section Head, Administrator

Before starting an investigation, the complaint must be validated:
1. Open the ticket in the wizard and go to **Step 2: Verification**:
2. Set the **Validation Result** to `VALID` or `INVALID`.
3. If `INVALID`, the ticket can be directly finalized with closing remarks.
4. If `VALID`:
   - Select the **Assigned Coordinator** on the ground.
   - Define a concrete **Problem Statement** summarizing the issue.
   - Tag the appropriate **SMART Value** (Sehat, Melayani, Ahli, Rapi, Terpercaya) representing the violated operational pillar.
   - Select the **Root Cause Category** (e.g., Process, Human Error, Vehicle Failure).
5. Click **Next Step** to proceed.

---

## 🛠️ 5. Investigation & Actions (VOC Wizard - Step 3)

**Role Required**: Driver Coordinator, Administrator

Coordinators on the ground conduct investigations and log progress:
1. Navigate to **Step 3: Corrective Actions**:
2. Type the **Corrective Action** (immediate fix, e.g., repacked cargo, issued replacement).
3. Type the **Preventive Action** (long-term protection, e.g., retraining driver on secure strapping).
4. Enter the **Proposed Customer Solution**.
5. Log **Progress Notes** detailing milestones and set the **Progress Percentage** (0% to 100%).
6. Once the physical actions are 100% completed, set the progress to 100% and proceed.

---

## 🛡️ 6. Section Head Approval Workflow

**Role Required**: Section Head, Administrator

When a ticket is submitted with 100% progress, it moves into `WAITING APPROVAL` status:
1. Go to the **VOC Registry** list.
2. Under the Actions column for the ticket, click the yellow **Review** button.
3. Review the ticket details, driver notes, and action plans.
4. Select one of three actions:
   - **🟢 Approve**: Sign off on the corrective actions. Ticket transitions to `APPROVED` or `CUSTOMER FEEDBACK`.
   - **🟡 Return**: Send the ticket back to `RETURNED` status, requiring the Driver Coordinator to re-work investigations or actions.
   - **🔴 Reject**: Permanently dismiss the complaint.
5. Provide detailed manager comments and click **Submit Decision**.

---

## 📝 7. Final Review & Closure (VOC Wizard - Step 4)

**Role Required**: Operation Lead, Section Head, Administrator

After Section Head approval, the ticket undergoes formal operational closure checks:
1. Open **Step 4: Operational Closure**:
2. Enter comprehensive **Closing Notes**.
3. Set the **Actual Completion Date** (when actions completed).
4. Set the **Driver Coaching Agreement Date** (driver signed training acknowledgment).
5. Set the **Action Execution Date** and the **Operational Review Date**.
6. Submit to officially transition the ticket to `CUSTOMER FEEDBACK` or `CLOSED`.

---

## ⭐ 8. Collecting Customer Feedback

To ensure absolute service quality, the system generates a secure, tokenized **Public Feedback Link**:

1. After a case is approved, copy the public feedback link from the **VOC Detail View**.
2. Send the link to the client.
3. The client opens the link (no login credentials required) and sees a clean, high-contrast feedback interface:
   - Displays complaint summaries, corrective/preventive action resolutions, and milestones.
   - Allows the client to select a **Star Rating (1 to 5 Stars)**.
   - Allows the client to submit qualitative **Comments & Feedback**.
4. Upon clicking **Submit Feedback**, the client's entries are synchronized instantly to the spreadsheet database, updating the ticket status automatically to `CLOSED`.
