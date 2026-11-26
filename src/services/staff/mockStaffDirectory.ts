import type { StaffRole } from "../../core/contracts/sprint1.ts";

/**
 * Isolated Staff Directory Fixture — dynamically loaded ONLY in mock mode and strictly isolated
 * from patient /entrance/ and /forgot-id/ entry points.
 */
export const MOCK_STAFF_PASSPHRASE = "MedStaff#26";

interface StaffDirectoryRecord {
  readonly staffId: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: StaffRole;
  readonly department: string;
  readonly assignedStation: string;
  readonly shiftWindow: string;
  readonly status: "ACTIVE" | "SUSPENDED";
  readonly salt: string;
  readonly permittedModules: readonly string[];
  readonly restrictedModules: readonly string[];
}

export const SYNTHETIC_STAFF_ACCOUNTS: readonly StaffDirectoryRecord[] = [
  {
    staffId: "MED-DOC-01",
    email: "k.hasan@clinic.iut-dhaka.edu",
    fullName: "Dr. Kamrul Hasan",
    role: "DOCTOR",
    department: "General & Emergency Medicine",
    assignedStation: "Consultation Room 01",
    shiftWindow: "08:00 – 16:00 BST",
    status: "ACTIVE",
    salt: "stf-doc01",
    permittedModules: [
      "Clinical Consultation Workspace",
      "Patient Longitudinal History",
      "Audited Break-Glass Override",
      "E-Prescription Order Entry",
      "Observation Ward Bed Allocation"
    ],
    restrictedModules: ["Direct Pharmacy Batch Stock Override", "Audit Log Deletion"]
  },
  {
    staffId: "MED-NUR-04",
    email: "s.akther@clinic.iut-dhaka.edu",
    fullName: "Shamima Akther (Senior Nurse)",
    role: "NURSE",
    department: "Triage & 5-Bed Observation Ward",
    assignedStation: "Nursing Station & Ward Beds 1–5",
    shiftWindow: "08:00 – 16:00 BST",
    status: "ACTIVE",
    salt: "stf-nur04",
    permittedModules: [
      "Live Triage Vitals Entry (SpO2, BP, Temp)",
      "Emergency Queue Confirmation",
      "Bed Sanitization -> Vacant Transitions"
    ],
    restrictedModules: [
      "Private Physician Clinical Notes",
      "Doctor Prescription Issuance",
      "System Audit Log Administration"
    ]
  },
  {
    staffId: "MED-STF-09",
    email: "m.rahman@clinic.iut-dhaka.edu",
    fullName: "Mahfuz Rahman",
    role: "RECEPTION_STAFF",
    department: "Front Desk & Patient Registration",
    assignedStation: "Reception Counter A",
    shiftWindow: "08:00 – 16:00 BST",
    status: "ACTIVE",
    salt: "stf-stf09",
    permittedModules: [
      "Manual ID Verification Support (Forgot ID)",
      "External Visitor / Guest Registration",
      "Live Queue Token Re-Printing"
    ],
    restrictedModules: [
      "Allergies, Blood Group & Clinical Records",
      "Pharmacy Stock Deduction",
      "Audit Log Administration"
    ]
  },
  {
    staffId: "MED-PHM-02",
    email: "t.islam@clinic.iut-dhaka.edu",
    fullName: "Tasnim Islam",
    role: "PHARMACIST",
    department: "Campus Dispensary & FEFO Inventory",
    assignedStation: "Dispensary Window 01",
    shiftWindow: "09:00 – 17:00 BST",
    status: "ACTIVE",
    salt: "stf-phm02",
    permittedModules: [
      "Active Prescriptions Fulfillment Queue",
      "FEFO Batch Checkout & Stock Alerts",
      "Medicine Strip Vision Scanner Assist"
    ],
    restrictedModules: [
      "Patient Diagnosis & Clinical Notes",
      "Ward Bed Allocation"
    ]
  },
  {
    staffId: "MED-LAB-03",
    email: "a.karim@clinic.iut-dhaka.edu",
    fullName: "Ariful Karim",
    role: "LAB_TECHNICIAN",
    department: "Pathology & Diagnostics",
    assignedStation: "Sample Collection Desk",
    shiftWindow: "08:30 – 16:30 BST",
    status: "ACTIVE",
    salt: "stf-lab03",
    permittedModules: [
      "Lab Sample Tracking & Result Upload",
      "OCR Draft Submission (Awaiting MD Review)"
    ],
    restrictedModules: [
      "Sick-Leave Certificate Approval",
      "Prescription Dispensing"
    ]
  },
  {
    staffId: "MED-ADM-01",
    email: "cmo@clinic.iut-dhaka.edu",
    fullName: "Dr. Faruq Chowdhury (CMO)",
    role: "MEDICAL_ADMIN",
    department: "Medical Center Governance",
    assignedStation: "Chief Medical Officer Office",
    shiftWindow: "09:00 – 17:00 BST",
    status: "ACTIVE",
    salt: "stf-adm01",
    permittedModules: [
      "Immutable Audit Log Inspector",
      "Staff Shift Roster & Governance",
      "24h+ Sick-Leave Override Supervision"
    ],
    restrictedModules: ["Modifying or Deleting Historical Audit Logs"]
  }
];
