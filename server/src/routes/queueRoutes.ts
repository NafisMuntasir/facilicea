import { Router } from "express";
import type { Request, Response } from "express";
import pool from "../db.js";
import { requirePatient, requireStaff, type AuthLocals } from "./authMiddleware.js";

const router = Router();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/* ------------------------------------------------------------------ */
/*  POST /api/v1/queue/checkin — Create a queue entry                  */
/* ------------------------------------------------------------------ */
router.post("/checkin", async (req: Request, res: Response) => {
  try {
    const {
      memberId, memberName, category, channel,
      chiefComplaint, urgencyLevel, verificationProof, tokenNumber
    } = req.body as Record<string, string>;

    if (!memberId || !tokenNumber || !channel) {
      res.status(400).json({ ok: false, message: "Missing required fields." });
      return;
    }

    const normalizedMemberId = memberId.trim().toUpperCase();

    // Prevent duplicate active tokens within 10 minutes
    const existingRes = await pool.query(
      `SELECT queue_id, token_number, issued_at
       FROM queue_entry
       WHERE patient_member_id = $1
         AND queue_status IN ('WAITING', 'DELAYED', 'ACCEPTED')
         AND issued_at >= NOW() - INTERVAL '10 minutes'
       ORDER BY issued_at DESC
       LIMIT 1`,
      [normalizedMemberId]
    );
    if (existingRes.rows.length > 0) {
      const existing = existingRes.rows[0];
      res.status(200).json({
        ok: true,
        data: {
          queueId: existing.queue_id,
          tokenNumber: existing.token_number,
          issuedAt: existing.issued_at,
          alreadyActiveDuplicate: true
        },
        message: "Already checked in within the last 10 minutes. Returning existing active queue token."
      });
      return;
    }

    // Upsert patient record
    await pool.query(
      `INSERT INTO patient (member_id, full_name, category)
       VALUES ($1, $2, $3)
       ON CONFLICT (member_id) DO UPDATE SET full_name = EXCLUDED.full_name`,
      [normalizedMemberId, memberName ?? normalizedMemberId, category ?? "STUDENT"]
    );

    // Create visit
    const visitRes = await pool.query(
      `INSERT INTO visit (patient_member_id) VALUES ($1) RETURNING visit_id`,
      [normalizedMemberId]
    );
    const visitId = visitRes.rows[0].visit_id as string;

    // Create queue entry
    const queueRes = await pool.query(
      `INSERT INTO queue_entry
        (visit_id, patient_member_id, patient_name, token_number,
         chief_complaint, urgency_level, channel, verification_proof, category)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING queue_id, issued_at`,
      [
        visitId,
        normalizedMemberId,
        memberName ?? normalizedMemberId,
        tokenNumber,
        chiefComplaint ?? "General medical consultation",
        urgencyLevel ?? "ROUTINE",
        channel,
        verificationProof ?? null,
        category ?? "STUDENT"
      ]
    );

    res.status(201).json({
      ok: true,
      data: {
        queueId: queueRes.rows[0].queue_id,
        tokenNumber,
        issuedAt: queueRes.rows[0].issued_at,
        alreadyActiveDuplicate: false
      },
      message: "Queued successfully."
    });
  } catch (err) {
    console.error("[queue/checkin]", err);
    res.status(500).json({ ok: false, message: "Internal server error." });
  }
});

/* ------------------------------------------------------------------ */
/*  GET /api/v1/queue/patient — Patient's own token history            */
/* ------------------------------------------------------------------ */
router.get("/patient", requirePatient, async (_req: Request, res: Response) => {
  try {
    const { patientMemberId } = res.locals as AuthLocals;
    const result = await pool.query(
      `SELECT
         q.queue_id,
         q.token_number,
         q.patient_member_id,
         q.patient_name,
         q.category,
         q.chief_complaint,
         q.urgency_level,
         q.channel,
         q.queue_status,
         q.assigned_doctor_id,
         s.full_name AS assigned_doctor_name,
         (SELECT COUNT(*)::int FROM queue_rejection r WHERE r.queue_id = q.queue_id) AS rejection_count,
         q.issued_at,
         q.updated_at
       FROM queue_entry q
       LEFT JOIN staff_account s ON s.staff_id = q.assigned_doctor_id
       WHERE q.patient_member_id = $1
       ORDER BY q.issued_at DESC`,
      [patientMemberId]
    );

    const entries = result.rows.map(mapRowToQueueEntry);
    res.json({ ok: true, data: entries });
  } catch (err) {
    console.error("[queue/patient]", err);
    res.status(500).json({ ok: false, message: "Internal server error." });
  }
});

/* ------------------------------------------------------------------ */
/*  DELETE /api/v1/queue/:queueId — Patient cancels their token        */
/* ------------------------------------------------------------------ */
router.delete("/:queueId", requirePatient, async (req: Request, res: Response) => {
  try {
    const { patientMemberId } = res.locals as AuthLocals;
    const { queueId } = req.params;
    if (!isValidUuid(queueId)) {
      res.status(400).json({ ok: false, message: "Invalid token ID." });
      return;
    }

    const result = await pool.query(
      `UPDATE queue_entry
       SET queue_status = 'CANCELLED', updated_at = NOW()
       WHERE queue_id = $1
         AND patient_member_id = $2
         AND queue_status IN ('WAITING', 'DELAYED')
       RETURNING queue_id`,
      [queueId, patientMemberId]
    );

    if (result.rowCount === 0) {
      res.status(404).json({ ok: false, message: "Token not found or already processed." });
      return;
    }

    res.json({ ok: true, message: "Token cancelled." });
  } catch (err) {
    console.error("[queue/cancel]", err);
    res.status(500).json({ ok: false, message: "Internal server error." });
  }
});

/* ------------------------------------------------------------------ */
/*  GET /api/v1/queue/board — Staff: all WAITING + DELAYED tokens      */
/* ------------------------------------------------------------------ */
router.get("/board", requireStaff, async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT
         q.queue_id,
         q.token_number,
         q.patient_member_id,
         q.patient_name,
         q.category,
         q.chief_complaint,
         q.urgency_level,
         q.channel,
         q.queue_status,
         q.assigned_doctor_id,
         s.full_name AS assigned_doctor_name,
         (SELECT COUNT(*)::int FROM queue_rejection r WHERE r.queue_id = q.queue_id) AS rejection_count,
         q.issued_at,
         q.updated_at
       FROM queue_entry q
       LEFT JOIN staff_account s ON s.staff_id = q.assigned_doctor_id
       WHERE q.queue_status IN ('WAITING', 'DELAYED')
       ORDER BY
         CASE q.urgency_level WHEN 'PRIORITY_URGENT' THEN 0 ELSE 1 END,
         q.issued_at ASC`
    );

    const entries = result.rows.map(mapRowToQueueEntry);
    res.json({ ok: true, data: entries });
  } catch (err) {
    console.error("[queue/board]", err);
    res.status(500).json({ ok: false, message: "Internal server error." });
  }
});

/* ------------------------------------------------------------------ */
/*  GET /api/v1/queue/doctor/history — Doctor's accepted & completed   */
/* ------------------------------------------------------------------ */
router.get("/doctor/history", requireStaff, async (_req: Request, res: Response) => {
  try {
    const { staffId } = res.locals as AuthLocals;
    const result = await pool.query(
      `SELECT
         q.queue_id,
         q.token_number,
         q.patient_member_id,
         q.patient_name,
         q.category,
         q.chief_complaint,
         q.urgency_level,
         q.channel,
         q.queue_status,
         q.assigned_doctor_id,
         s.full_name AS assigned_doctor_name,
         (SELECT COUNT(*)::int FROM queue_rejection r WHERE r.queue_id = q.queue_id) AS rejection_count,
         q.issued_at,
         q.updated_at
       FROM queue_entry q
       LEFT JOIN staff_account s ON s.staff_id = q.assigned_doctor_id
       WHERE q.assigned_doctor_id = $1
         AND q.queue_status IN ('ACCEPTED', 'COMPLETED')
       ORDER BY
         CASE q.queue_status WHEN 'ACCEPTED' THEN 0 ELSE 1 END,
         q.updated_at DESC`,
      [staffId]
    );

    const entries = result.rows.map(mapRowToQueueEntry);
    res.json({ ok: true, data: entries });
  } catch (err) {
    console.error("[queue/doctor/history]", err);
    res.status(500).json({ ok: false, message: "Internal server error." });
  }
});

/* ------------------------------------------------------------------ */
/*  POST /api/v1/queue/:queueId/accept — Doctor accepts a token        */
/* ------------------------------------------------------------------ */
router.post("/:queueId/accept", requireStaff, async (req: Request, res: Response) => {
  try {
    const { staffId } = res.locals as AuthLocals;
    const { queueId } = req.params;
    if (!isValidUuid(queueId)) {
      res.status(400).json({ ok: false, message: "Invalid token ID." });
      return;
    }

    const result = await pool.query(
      `UPDATE queue_entry
       SET queue_status = 'ACCEPTED',
           assigned_doctor_id = $1,
           updated_at = NOW()
       WHERE queue_id = $2
         AND queue_status IN ('WAITING', 'DELAYED')
       RETURNING queue_id, token_number`,
      [staffId, queueId]
    );

    if (result.rowCount === 0) {
      res.status(404).json({ ok: false, message: "Token not found or already accepted/cancelled." });
      return;
    }

    // Also update the visit status
    await pool.query(
      `UPDATE visit SET status = 'IN_PROGRESS'
       WHERE visit_id = (SELECT visit_id FROM queue_entry WHERE queue_id = $1)`,
      [queueId]
    );

    res.json({
      ok: true,
      message: `Token ${result.rows[0].token_number} accepted.`,
      data: { queueId, assignedDoctorId: staffId }
    });
  } catch (err) {
    console.error("[queue/accept]", err);
    res.status(500).json({ ok: false, message: "Internal server error." });
  }
});

/* ------------------------------------------------------------------ */
/*  POST /api/v1/queue/:queueId/reject — Doctor rejects a token        */
/*  Auto-sets DELAYED when all active doctors have rejected.           */
/* ------------------------------------------------------------------ */
router.post("/:queueId/reject", requireStaff, async (req: Request, res: Response) => {
  const { staffId } = res.locals as AuthLocals;
  const { queueId } = req.params;
  if (!isValidUuid(queueId)) {
    res.status(400).json({ ok: false, message: "Invalid token ID." });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Only active doctors can reject tokens toward the DELAYED threshold
    const doctorCheck = await client.query(
      `SELECT staff_id FROM staff_account
       WHERE staff_id = $1 AND role = 'DOCTOR' AND status = 'ACTIVE'`,
      [staffId]
    );
    if (doctorCheck.rowCount === 0) {
      await client.query("ROLLBACK");
      res.status(403).json({ ok: false, message: "Only active doctors can reject queue tokens." });
      return;
    }

    // Verify the token is still actionable
    const tokenCheck = await client.query(
      `SELECT queue_id FROM queue_entry
       WHERE queue_id = $1 AND queue_status IN ('WAITING', 'DELAYED')`,
      [queueId]
    );
    if (tokenCheck.rowCount === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ ok: false, message: "Token not found or already processed." });
      return;
    }

    // Insert rejection (ignore duplicate)
    await client.query(
      `INSERT INTO queue_rejection (queue_id, staff_id)
       VALUES ($1, $2)
       ON CONFLICT (queue_id, staff_id) DO NOTHING`,
      [queueId, staffId]
    );

    // Count rejections vs active doctors
    const rejectionCount = await client.query(
      `SELECT COUNT(*)::int AS cnt FROM queue_rejection WHERE queue_id = $1`,
      [queueId]
    );
    const activeDoctors = await client.query(
      `SELECT COUNT(*)::int AS cnt FROM staff_account
       WHERE role = 'DOCTOR' AND status = 'ACTIVE'`
    );

    const rejections = rejectionCount.rows[0].cnt as number;
    const totalDocs = activeDoctors.rows[0].cnt as number;

    let newStatus: string = "WAITING";
    if (totalDocs > 0 && rejections >= totalDocs) {
      newStatus = "DELAYED";
      await client.query(
        `UPDATE queue_entry SET queue_status = 'DELAYED', updated_at = NOW()
         WHERE queue_id = $1`,
        [queueId]
      );
    }

    await client.query("COMMIT");

    res.json({
      ok: true,
      message: newStatus === "DELAYED"
        ? "All available doctors have declined. Token flagged as DELAYED."
        : "Rejection recorded.",
      data: { queueId, rejections, totalDocs, queueStatus: newStatus }
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("[queue/reject]", err);
    res.status(500).json({ ok: false, message: "Internal server error." });
  } finally {
    client.release();
  }
});

/* ------------------------------------------------------------------ */
/*  POST /api/v1/queue/:queueId/complete — Mark token as completed     */
/* ------------------------------------------------------------------ */
router.post("/:queueId/complete", requireStaff, async (req: Request, res: Response) => {
  try {
    const { staffId } = res.locals as AuthLocals;
    const { queueId } = req.params;
    if (!isValidUuid(queueId)) {
      res.status(400).json({ ok: false, message: "Invalid token ID." });
      return;
    }

    const result = await pool.query(
      `UPDATE queue_entry
       SET queue_status = 'COMPLETED', updated_at = NOW()
       WHERE queue_id = $1
         AND queue_status = 'ACCEPTED'
         AND assigned_doctor_id = $2
       RETURNING queue_id, token_number`,
      [queueId, staffId]
    );

    if (result.rowCount === 0) {
      res.status(404).json({ ok: false, message: "Token not found or not assigned to you." });
      return;
    }

    await pool.query(
      `UPDATE visit SET status = 'COMPLETED', checkout_at = NOW()
       WHERE visit_id = (SELECT visit_id FROM queue_entry WHERE queue_id = $1)`,
      [queueId]
    );

    res.json({ ok: true, message: `Token ${result.rows[0].token_number} completed.` });
  } catch (err) {
    console.error("[queue/complete]", err);
    res.status(500).json({ ok: false, message: "Internal server error." });
  }
});

/* ------------------------------------------------------------------ */
/*  Row → QueueEntry mapper                                            */
/* ------------------------------------------------------------------ */
function mapRowToQueueEntry(row: Record<string, unknown>) {
  return {
    queueId: row.queue_id,
    tokenNumber: row.token_number,
    patientMemberId: row.patient_member_id,
    patientName: row.patient_name,
    category: row.category,
    chiefComplaint: row.chief_complaint,
    urgencyLevel: row.urgency_level,
    channel: row.channel,
    queueStatus: row.queue_status,
    assignedDoctorId: row.assigned_doctor_id ?? null,
    assignedDoctorName: row.assigned_doctor_name ?? null,
    rejectionCount: row.rejection_count ?? 0,
    issuedAtIso: row.issued_at,
    updatedAtIso: row.updated_at
  };
}

export default router;
