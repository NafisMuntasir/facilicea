-- Facilicea Sprint 2 — Queue Token History, Doctor Acceptance & Delayed Flag
-- Run: psql -f server/src/migrations/001_queue_schema.sql

BEGIN;

-- ================================================================
-- PATIENT (maps to ERD PATIENT entity)
-- ================================================================
CREATE TABLE IF NOT EXISTS patient (
  patient_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id     VARCHAR(20)  UNIQUE NOT NULL,
  full_name     VARCHAR(120) NOT NULL,
  category      VARCHAR(10)  NOT NULL CHECK (category IN ('STUDENT', 'FACULTY')),
  iut_email     VARCHAR(120),
  department    VARCHAR(120),
  created_at    TIMESTAMPTZ  DEFAULT NOW()
);

-- ================================================================
-- STAFF_ACCOUNT (maps to ERD DOCTOR / USER_ACCOUNT entities)
-- ================================================================
CREATE TABLE IF NOT EXISTS staff_account (
  staff_id      VARCHAR(20)  PRIMARY KEY,
  email         VARCHAR(120) UNIQUE NOT NULL,
  full_name     VARCHAR(120) NOT NULL,
  role          VARCHAR(30)  NOT NULL,
  department    VARCHAR(120),
  assigned_station VARCHAR(80),
  status        VARCHAR(10)  DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
  created_at    TIMESTAMPTZ  DEFAULT NOW()
);

-- ================================================================
-- VISIT (maps to ERD VISIT entity)
-- ================================================================
CREATE TABLE IF NOT EXISTS visit (
  visit_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_member_id   VARCHAR(20)  NOT NULL,
  checkin_at          TIMESTAMPTZ  DEFAULT NOW(),
  checkout_at         TIMESTAMPTZ,
  status              VARCHAR(20)  DEFAULT 'CHECKED_IN'
                      CHECK (status IN ('CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'))
);

CREATE INDEX IF NOT EXISTS idx_visit_patient ON visit (patient_member_id);

-- ================================================================
-- QUEUE_ENTRY (maps to ERD QUEUE_ENTRY entity)
-- ================================================================
CREATE TABLE IF NOT EXISTS queue_entry (
  queue_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_id            UUID         REFERENCES visit(visit_id),
  patient_member_id   VARCHAR(20)  NOT NULL,
  patient_name        VARCHAR(120) NOT NULL DEFAULT '',
  token_number        VARCHAR(20)  NOT NULL,
  chief_complaint     VARCHAR(200) NOT NULL DEFAULT 'General medical consultation',
  urgency_level       VARCHAR(20)  NOT NULL DEFAULT 'ROUTINE'
                      CHECK (urgency_level IN ('ROUTINE', 'PRIORITY_URGENT')),
  channel             VARCHAR(30)  NOT NULL,
  verification_proof  VARCHAR(128),
  queue_status        VARCHAR(20)  NOT NULL DEFAULT 'WAITING'
                      CHECK (queue_status IN ('WAITING', 'ACCEPTED', 'COMPLETED', 'CANCELLED', 'DELAYED')),
  assigned_doctor_id  VARCHAR(20)  REFERENCES staff_account(staff_id),
  category            VARCHAR(10)  NOT NULL DEFAULT 'STUDENT'
                      CHECK (category IN ('STUDENT', 'FACULTY')),
  issued_at           TIMESTAMPTZ  DEFAULT NOW(),
  updated_at          TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_queue_patient   ON queue_entry (patient_member_id);
CREATE INDEX IF NOT EXISTS idx_queue_status    ON queue_entry (queue_status);
CREATE INDEX IF NOT EXISTS idx_queue_doctor    ON queue_entry (assigned_doctor_id);

-- ================================================================
-- QUEUE_REJECTION (tracks each doctor's rejection per token)
-- ================================================================
CREATE TABLE IF NOT EXISTS queue_rejection (
  rejection_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_id      UUID        NOT NULL REFERENCES queue_entry(queue_id) ON DELETE CASCADE,
  staff_id      VARCHAR(20) NOT NULL REFERENCES staff_account(staff_id),
  rejected_at   TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(queue_id, staff_id)
);

CREATE INDEX IF NOT EXISTS idx_rejection_queue ON queue_rejection (queue_id);

-- ================================================================
-- SEED DATA — Staff accounts matching mockStaffDirectory.ts fixtures
-- ================================================================
INSERT INTO staff_account (staff_id, email, full_name, role, department, assigned_station) VALUES
  ('MED-DOC-01', 'k.hasan@clinic.iut-dhaka.edu',   'Dr. Kamrul Hasan',              'DOCTOR',           'General & Emergency Medicine',      'Consultation Room 01'),
  ('MED-NUR-04', 's.akther@clinic.iut-dhaka.edu',   'Shamima Akther (Senior Nurse)',  'NURSE',            'Triage & 5-Bed Observation Ward',   'Nursing Station & Ward Beds 1–5'),
  ('MED-STF-09', 'm.rahman@clinic.iut-dhaka.edu',   'Mahfuz Rahman',                 'RECEPTION_STAFF',  'Front Desk & Patient Registration', 'Reception Counter A'),
  ('MED-PHM-02', 't.islam@clinic.iut-dhaka.edu',    'Tasnim Islam',                  'PHARMACIST',       'Campus Dispensary & FEFO Inventory', 'Dispensary Window 01'),
  ('MED-LAB-03', 'a.karim@clinic.iut-dhaka.edu',    'Ariful Karim',                  'LAB_TECHNICIAN',   'Pathology & Diagnostics',           'Sample Collection Desk'),
  ('MED-ADM-01', 'cmo@clinic.iut-dhaka.edu',        'Dr. Faruq Chowdhury (CMO)',     'MEDICAL_ADMIN',    'Medical Center Governance',          'Chief Medical Officer Office')
ON CONFLICT (staff_id) DO NOTHING;

-- ================================================================
-- SEED DATA — Patient records matching mockRecords.ts fixtures
-- ================================================================
INSERT INTO patient (member_id, full_name, category, iut_email, department) VALUES
  ('220041412', 'Imran Hossain',    'STUDENT', 'imran.hossain@iut-dhaka.edu', 'Computer Science and Engineering (CSE)'),
  ('230041901', 'Tariqul Alam',     'STUDENT', 'tariqul.alam@iut-dhaka.edu',  'Computer Science and Engineering (CSE)'),
  ('240042815', 'Samira Haque',     'STUDENT', 'samira.haque@iut-dhaka.edu',  'Electrical and Electronic Engineering (EEE)'),
  ('250041108', 'Farhan Sadik',     'STUDENT', 'farhan.sadik@iut-dhaka.edu',  'Software Engineering (SWE)'),
  ('210041777', 'Zayed Hossain',    'STUDENT', 'zayed.hossain@iut-dhaka.edu', 'Mechanical and Production Engineering (MPE)'),
  ('FAC-204',   'Prof. Rafiqul Bari',  'FACULTY', 'r.bari@iut-dhaka.edu',    'Computer Science and Engineering (CSE)'),
  ('FAC-319',   'Dr. Nusrat Jahan',    'FACULTY', 'nusrat.jahan@iut-dhaka.edu', 'Software Engineering (SWE)')
ON CONFLICT (member_id) DO NOTHING;

COMMIT;
