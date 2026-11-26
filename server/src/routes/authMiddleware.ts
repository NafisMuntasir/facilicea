import type { Request, Response, NextFunction } from "express";

/**
 * Lightweight session-header middleware for Sprint 2.
 * In production, replace with HttpOnly cookie / JWT verification.
 *
 * Patient pages send:  X-Patient-Member-Id: <memberId>
 * Staff pages send:    X-Staff-Id: <staffId>
 */

export interface AuthLocals {
  patientMemberId?: string;
  staffId?: string;
}

export function requirePatient(req: Request, res: Response, next: NextFunction): void {
  const memberId = (req.headers["x-patient-member-id"] as string | undefined)?.trim();
  if (!memberId) {
    res.status(401).json({ ok: false, message: "Missing patient identity header." });
    return;
  }
  (res.locals as AuthLocals).patientMemberId = memberId.toUpperCase();
  next();
}

export function requireStaff(req: Request, res: Response, next: NextFunction): void {
  const staffId = (req.headers["x-staff-id"] as string | undefined)?.trim();
  if (!staffId) {
    res.status(401).json({ ok: false, message: "Missing staff identity header." });
    return;
  }
  (res.locals as AuthLocals).staffId = staffId.toUpperCase();
  next();
}
