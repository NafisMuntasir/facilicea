/**
 * Shared TypeScript interfaces for Facilicea Sprint 1 & Sprint 2.
 * All page entries, services, and UI components import from this single contract file.
 */

/* ------------------------------------------------------------------ */
/*  Staff Domain                                                       */
/* ------------------------------------------------------------------ */

export type StaffRole =
  | "DOCTOR"
  | "NURSE"
  | "RECEPTION_STAFF"
  | "PHARMACIST"
  | "LAB_TECHNICIAN"
  | "MEDICAL_ADMIN";

export interface StaffProfileSession {
  readonly staffId: string;
  readonly email: string;
  readonly fullName: string;
  readonly detectedRole: StaffRole;
  readonly department: string;
  readonly assignedStation: string;
  readonly shiftWindow: string;
  readonly permittedModules: readonly string[];
  readonly restrictedModules: readonly string[];
  readonly authenticatedAtIso: string;
}

/* ------------------------------------------------------------------ */
/*  Intake / Patient Domain                                            */
/* ------------------------------------------------------------------ */

export type IntakeChannel = "QR_SCAN" | "NFC_TAP" | "USB_SCANNER_WEDGE" | "FORGOT_ID_IUT_MAIL";

export interface IutDirectoryRecord {
  readonly memberId: string;
  readonly fullName: string;
  readonly category: "STUDENT" | "FACULTY";
  readonly iutEmail: string;
  readonly department: string;
  readonly designationOrBatch: string;
  readonly campusLocation: string;
  readonly emergencyContactName: string;
  readonly emergencyContactPhone: string;
  readonly cardStatus: "ACTIVE" | "EXPIRED" | "SUSPENDED";
  readonly issuedCardToken: string;
}

export interface AdmissionMedicalBaseline {
  readonly memberId: string;
  readonly bloodGroup: string;
  readonly knownAllergies: readonly string[];
  readonly chronicConditions: readonly string[];
  readonly vaccinationSummary: string;
  readonly baselineBpMmHg: string;
  readonly baselineBmi: string;
  readonly baselineCbcStatus: string;
  readonly visionStatus: string;
  readonly admissionExamDate: string;
}

export interface VerifiedEntranceRecord {
  readonly directory: IutDirectoryRecord;
  readonly medicalBaseline: AdmissionMedicalBaseline;
  readonly retrievedVia: IntakeChannel;
  readonly retrievedAtIso: string;
  readonly verificationProof: string;
}

/* ------------------------------------------------------------------ */
/*  Check-In & Queue                                                   */
/* ------------------------------------------------------------------ */

export interface CheckInSubmission {
  readonly memberId: string;
  readonly category: "STUDENT" | "FACULTY";
  readonly channel: IntakeChannel;
  readonly chiefComplaint: string;
  readonly urgencyLevel: "ROUTINE" | "PRIORITY_URGENT";
  readonly verificationProof: string;
}

export interface CheckInTicket {
  readonly ticketId: string;
  readonly queueId?: string;
  readonly tokenNumber: string;
  readonly memberId: string;
  readonly memberName: string;
  readonly category: "STUDENT" | "FACULTY";
  readonly urgencyLevel: "ROUTINE" | "PRIORITY_URGENT";
  readonly issuedAtIso: string;
  readonly alreadyActiveDuplicate: boolean;
  readonly message: string;
}

export interface PatientSession {
  readonly memberId: string;
  readonly fullName: string;
  readonly category: "STUDENT" | "FACULTY";
  readonly department: string;
}

export type QueueStatus = "WAITING" | "ACCEPTED" | "COMPLETED" | "CANCELLED" | "DELAYED";

export interface QueueEntry {
  readonly queueId: string;
  readonly tokenNumber: string;
  readonly patientMemberId: string;
  readonly patientName: string;
  readonly category: "STUDENT" | "FACULTY";
  readonly chiefComplaint: string;
  readonly urgencyLevel: "ROUTINE" | "PRIORITY_URGENT";
  readonly channel: IntakeChannel;
  readonly queueStatus: QueueStatus;
  readonly assignedDoctorId: string | null;
  readonly assignedDoctorName: string | null;
  readonly rejectionCount: number;
  readonly issuedAtIso: string;
  readonly updatedAtIso: string;
}

/* ------------------------------------------------------------------ */
/*  Generic Auth Envelope                                              */
/* ------------------------------------------------------------------ */

export interface AuthResult<T> {
  readonly ok: boolean;
  readonly data?: T;
  readonly errorCode?: string;
  readonly retryAfterSeconds?: number;
  readonly message: string;
}
