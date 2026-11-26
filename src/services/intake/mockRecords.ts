import type { AdmissionMedicalBaseline, IutDirectoryRecord } from "../../core/contracts/sprint1.ts";

/**
 * Synthetic Sprint 1 fixtures for mock mode only (excluded automatically when VITE_DATA_MODE=rest).
 * Odd semester alignment: Batch 22 -> 7th, Batch 23 -> 5th, Batch 24 -> 3rd, Batch 25 -> 1st.
 */
export const MOCK_MEMBER_SECRET_SEED = "CampusCare#26";

export const SYNTHETIC_STUDENT_DIRECTORY: readonly (IutDirectoryRecord & {
  salt: string;
})[] = [
  {
    memberId: "220041412",
    fullName: "Imran Hossain",
    category: "STUDENT",
    iutEmail: "imran.hossain@iut-dhaka.edu",
    department: "Computer Science and Engineering (CSE)",
    designationOrBatch: "BSc CSE · Batch 22 · 7th Semester",
    campusLocation: "North Hall of Residence · Wing A · Room 406",
    emergencyContactName: "Rafiqul Islam (Father)",
    emergencyContactPhone: "+880 1711-880010",
    cardStatus: "ACTIVE",
    issuedCardToken: "IUT:QR:STU:220041412:V1:A7C41E",
    salt: "stu-412"
  },
  {
    memberId: "230041901",
    fullName: "Tariqul Alam",
    category: "STUDENT",
    iutEmail: "tariqul.alam@iut-dhaka.edu",
    department: "Computer Science and Engineering (CSE)",
    designationOrBatch: "BSc CSE · Batch 23 · 5th Semester",
    campusLocation: "North Hall of Residence · Wing B · Room 312",
    emergencyContactName: "Mahmudul Alam (Father)",
    emergencyContactPhone: "+880 1700-910011",
    cardStatus: "ACTIVE",
    issuedCardToken: "IUT:QR:STU:230041901:V1:9F4A1C",
    salt: "stu-901"
  },
  {
    memberId: "240042815",
    fullName: "Samira Haque",
    category: "STUDENT",
    iutEmail: "samira.haque@iut-dhaka.edu",
    department: "Electrical and Electronic Engineering (EEE)",
    designationOrBatch: "BSc EEE · Batch 24 · 3rd Semester",
    campusLocation: "Female Hall of Residence · Floor 2 · Room 208",
    emergencyContactName: "Nasrin Haque (Mother)",
    emergencyContactPhone: "+880 1800-910022",
    cardStatus: "ACTIVE",
    issuedCardToken: "IUT:QR:STU:240042815:V1:4D2B8E",
    salt: "stu-815"
  },
  {
    memberId: "250041108",
    fullName: "Farhan Sadik",
    category: "STUDENT",
    iutEmail: "farhan.sadik@iut-dhaka.edu",
    department: "Software Engineering (SWE)",
    designationOrBatch: "BSc SWE · Batch 25 · 1st Semester",
    campusLocation: "South Hall of Residence · Wing C · Room 105",
    emergencyContactName: "Kamal Uddin (Father)",
    emergencyContactPhone: "+880 1722-770088",
    cardStatus: "ACTIVE",
    issuedCardToken: "IUT:NFC:STU:250041108:V1:E31B7A",
    salt: "stu-108"
  },
  {
    memberId: "210041777",
    fullName: "Zayed Hossain",
    category: "STUDENT",
    iutEmail: "zayed.hossain@iut-dhaka.edu",
    department: "Mechanical and Production Engineering (MPE)",
    designationOrBatch: "Graduated · Batch 21 (Card Expired)",
    campusLocation: "Non-Residential",
    emergencyContactName: "Karim Hossain (Brother)",
    emergencyContactPhone: "+880 1900-910033",
    cardStatus: "EXPIRED",
    issuedCardToken: "IUT:QR:STU:210041777:V1:81E04C",
    salt: "stu-777"
  }
];

export const SYNTHETIC_FACULTY_DIRECTORY: readonly (IutDirectoryRecord & { salt: string })[] = [
  {
    memberId: "FAC-204",
    fullName: "Prof. Rafiqul Bari",
    category: "FACULTY",
    iutEmail: "r.bari@iut-dhaka.edu",
    department: "Computer Science and Engineering (CSE)",
    designationOrBatch: "Professor · Academic Block 2",
    campusLocation: "Faculty Quarters · Apt B-4 / Room 409",
    emergencyContactName: "Salma Bari (Spouse)",
    emergencyContactPhone: "+880 1600-920044",
    cardStatus: "ACTIVE",
    issuedCardToken: "IUT:NFC:FAC:FAC-204:V1:7C2E9B",
    salt: "fac-204"
  },
  {
    memberId: "FAC-319",
    fullName: "Dr. Nusrat Jahan",
    category: "FACULTY",
    iutEmail: "nusrat.jahan@iut-dhaka.edu",
    department: "Software Engineering (SWE)",
    designationOrBatch: "Assistant Professor · Academic Block 1",
    campusLocation: "Faculty Lounge · Office 214",
    emergencyContactName: "Imran Kabir (Spouse)",
    emergencyContactPhone: "+880 1500-920055",
    cardStatus: "ACTIVE",
    issuedCardToken: "IUT:QR:FAC:FAC-319:V1:2B9D5F",
    salt: "fac-319"
  }
];

export const SYNTHETIC_ADMISSION_BASELINES: readonly AdmissionMedicalBaseline[] = [
  {
    memberId: "220041412",
    bloodGroup: "B+",
    knownAllergies: ["None Reported at Admission"],
    chronicConditions: ["Mild Astigmatism (Glasses)"],
    vaccinationSummary: "Hep-B Completed · Tetanus Boosted (2022)",
    baselineBpMmHg: "120/78",
    baselineBmi: "22.9",
    baselineCbcStatus: "NORMAL",
    visionStatus: "6/6 Corrected",
    admissionExamDate: "2022-07-12"
  },
  {
    memberId: "230041901",
    bloodGroup: "O+",
    knownAllergies: ["Penicillin (Severe Rash)", "Sulfa Drugs"],
    chronicConditions: ["Mild Seasonal Allergic Rhinitis"],
    vaccinationSummary: "Hep-B Completed · Tetanus Boosted (2023)",
    baselineBpMmHg: "118/76",
    baselineBmi: "22.1",
    baselineCbcStatus: "NORMAL",
    visionStatus: "6/6 Bilateral (Corrected)",
    admissionExamDate: "2023-08-19"
  },
  {
    memberId: "240042815",
    bloodGroup: "A+",
    knownAllergies: ["None Reported at Admission"],
    chronicConditions: ["Mild Iron-Deficiency Anemia (Dietary Follow-up)"],
    vaccinationSummary: "Hep-B Completed · Typhoid (2024)",
    baselineBpMmHg: "110/70",
    baselineBmi: "20.4",
    baselineCbcStatus: "FOLLOW_UP_ADVISED",
    visionStatus: "6/6 Normal",
    admissionExamDate: "2024-07-14"
  },
  {
    memberId: "250041108",
    bloodGroup: "AB-",
    knownAllergies: ["Cephalosporins (Hives)", "Shellfish"],
    chronicConditions: ["Exercise-Induced Asthma"],
    vaccinationSummary: "Hep-B Completed · Td Verified (2025)",
    baselineBpMmHg: "116/74",
    baselineBmi: "21.2",
    baselineCbcStatus: "NORMAL",
    visionStatus: "6/6 Normal",
    admissionExamDate: "2025-07-28"
  },
  {
    memberId: "210041777",
    bloodGroup: "B+",
    knownAllergies: ["NSAIDs / Ibuprofen Sensitivity"],
    chronicConditions: ["None Reported"],
    vaccinationSummary: "Admission Immunization Verified (2021)",
    baselineBpMmHg: "122/80",
    baselineBmi: "23.5",
    baselineCbcStatus: "NORMAL",
    visionStatus: "6/9 Left · 6/6 Right",
    admissionExamDate: "2021-09-04"
  },
  {
    memberId: "FAC-204",
    bloodGroup: "AB+",
    knownAllergies: ["Aspirin (Bronchospasm Risk)"],
    chronicConditions: ["Stage-1 Hypertension (Monitored)"],
    vaccinationSummary: "Annual Influenza · Hep-B Verified",
    baselineBpMmHg: "132/84",
    baselineBmi: "24.8",
    baselineCbcStatus: "NORMAL",
    visionStatus: "Presbyopia Corrected",
    admissionExamDate: "2018-03-11"
  },
  {
    memberId: "FAC-319",
    bloodGroup: "O-",
    knownAllergies: ["Latex Gloves"],
    chronicConditions: ["None Reported"],
    vaccinationSummary: "Hep-B · Td Booster Verified",
    baselineBpMmHg: "114/74",
    baselineBmi: "21.6",
    baselineCbcStatus: "NORMAL",
    visionStatus: "6/6 Normal",
    admissionExamDate: "2022-01-22"
  }
];
