import type { CheckInTicket, VerifiedEntranceRecord } from "../core/contracts/sprint1.ts";
import { clearNode, el } from "../core/security/sanitize.ts";
import { Icons, makeIcon } from "./icons.ts";

export function renderStatusBanner(
  container: HTMLElement,
  tone: "ok" | "warn" | "danger" | "info",
  title: string,
  detail: string,
  bannerId?: string
): void {
  clearNode(container);
  const icon =
    tone === "ok"
      ? Icons.Check
      : tone === "info"
        ? Icons.ShieldCheck
        : Icons.KeyRound;
  const attrs: Record<string, string> = {
    role: tone === "danger" ? "alert" : "status"
  };
  if (bannerId) attrs.id = bannerId;

  const banner = el(
    "div",
    { className: `status-banner is-${tone}`, attrs },
    makeIcon(icon, 18),
    el("div", {}, el("strong", { text: `${title}: ` }), el("span", { text: detail }))
  );
  container.appendChild(banner);
}

export function renderVerifiedIntakeCard(
  container: HTMLElement,
  record: VerifiedEntranceRecord,
  onConfirmCheckIn: (complaint: string, urgency: "ROUTINE" | "PRIORITY_URGENT") => Promise<CheckInTicket>,
  onResetScan?: () => void
): void {
  clearNode(container);
  const { directory, medicalBaseline } = record;

  const pageHeading = el("h1", {
    className: "panel-title mb-3",
    text: "Verified Patient Profile",
    attrs: { tabindex: "-1" }
  });

  // Group 1: Identity, Academic/Role Info & Emergency Contact (uniform visual outlook)
  const identityGroup = el(
    "div",
    { className: "panel-inset mb-3" },
    el("h2", { className: "section-heading" }, makeIcon(Icons.UserCheck, 18), "Identity & Contact Details"),
    el(
      "div",
      { className: "data-grid mb-0" },
      el("div", { className: "data-cell" }, el("div", { className: "data-label", text: "Full Name" }), el("div", { className: "data-value", text: directory.fullName })),
      el("div", { className: "data-cell" }, el("div", { className: "data-label", text: "University ID" }), el("div", { className: "data-value mono", text: `${directory.memberId} (${directory.category})` })),
      el("div", { className: "data-cell" }, el("div", { className: "data-label", text: "Department" }), el("div", { className: "data-value", text: directory.department })),
      el("div", { className: "data-cell" }, el("div", { className: "data-label", text: "Semester / Designation" }), el("div", { className: "data-value", text: directory.designationOrBatch })),
      el("div", { className: "data-cell" }, el("div", { className: "data-label", text: "Campus Location" }), el("div", { className: "data-value", text: directory.campusLocation })),
      el("div", { className: "data-cell" }, el("div", { className: "data-label", text: "Emergency Contact" }), el("div", { className: "data-value", text: `${directory.emergencyContactName} (${directory.emergencyContactPhone})` }))
    )
  );

  // Group 2: Admission Medical Information (Blood Group, Allergies, Baseline grouped uniformly)
  const medicalGroup = el(
    "div",
    { className: "panel-inset mb-3" },
    el("h2", { className: "section-heading" }, makeIcon(Icons.HeartPulse, 18), "Admission Medical Information"),
    el(
      "div",
      { className: "data-grid mb-0" },
      el("div", { className: "data-cell" }, el("div", { className: "data-label", text: "Blood Group" }), el("div", { className: "data-value mono", text: medicalBaseline.bloodGroup })),
      el("div", { className: "data-cell" }, el("div", { className: "data-label", text: "Known Allergies" }), el("div", { className: "data-value", text: medicalBaseline.knownAllergies.join(", ") })),
      el("div", { className: "data-cell" }, el("div", { className: "data-label", text: "Chronic Conditions" }), el("div", { className: "data-value", text: medicalBaseline.chronicConditions.join(", ") })),
      el("div", { className: "data-cell" }, el("div", { className: "data-label", text: "Baseline Vitals" }), el("div", { className: "data-value mono", text: `BP ${medicalBaseline.baselineBpMmHg} mmHg · BMI ${medicalBaseline.baselineBmi}` })),
      el("div", { className: "data-cell" }, el("div", { className: "data-label", text: "Admission Lab & Vision" }), el("div", { className: "data-value", text: `CBC: ${medicalBaseline.baselineCbcStatus} · Vision: ${medicalBaseline.visionStatus}` })),
      el("div", { className: "data-cell" }, el("div", { className: "data-label", text: "Immunization & Exam Date" }), el("div", { className: "data-value", text: `${medicalBaseline.vaccinationSummary} (${medicalBaseline.admissionExamDate})` }))
    )
  );

  // Group 3: Check-In Ticket Submission (accessible novalidate form)
  const complaintInput = el("input", {
    className: "text-input",
    attrs: {
      id: "intake-complaint",
      type: "text",
      maxlength: "180",
      enterkeyhint: "done",
      placeholder: "e.g., Fever, headache, injury, routine visit",
      required: "true"
    }
  }) as HTMLInputElement;

  const urgencySelect = el(
    "select",
    { className: "text-input", attrs: { id: "intake-urgency" } },
    el("option", { text: "Routine Check-In", attrs: { value: "ROUTINE" } }),
    el("option", { text: "Emergency (Priority #0)", attrs: { value: "PRIORITY_URGENT" } })
  ) as HTMLSelectElement;

  const submitBtn = el(
    "button",
    { className: "btn btn-primary btn-block", attrs: { type: "submit" } },
    makeIcon(Icons.UserCheck, 18),
    "Confirm Check-In"
  ) as HTMLButtonElement;

  const ticketSlot = el("div", { className: "mt-3" });

  complaintInput.addEventListener("input", () => {
    complaintInput.removeAttribute("aria-invalid");
    complaintInput.removeAttribute("aria-describedby");
  });

  const checkinForm = el(
    "form",
    { className: "panel-inset", attrs: { novalidate: "true" } },
    el(
      "div",
      { className: "field-group" },
      el("label", { className: "field-label", text: "Reason for Visit", attrs: { for: "intake-complaint" } }),
      complaintInput
    ),
    el(
      "div",
      { className: "field-group" },
      el("label", { className: "field-label", text: "Priority", attrs: { for: "intake-urgency" } }),
      urgencySelect
    ),
    submitBtn
  );

  checkinForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!complaintInput.value.trim()) {
      complaintInput.setAttribute("aria-invalid", "true");
      complaintInput.setAttribute("aria-describedby", "checkin-complaint-alert");
      renderStatusBanner(
        ticketSlot,
        "danger",
        "Reason Required",
        "Enter the reason for your clinic visit before confirming check-in.",
        "checkin-complaint-alert"
      );
      complaintInput.focus();
      return;
    }

    complaintInput.removeAttribute("aria-invalid");
    complaintInput.removeAttribute("aria-describedby");

    void (async () => {
      submitBtn.disabled = true;
      clearNode(ticketSlot);
      try {
        const ticket = await onConfirmCheckIn(
          complaintInput.value,
          urgencySelect.value === "PRIORITY_URGENT" ? "PRIORITY_URGENT" : "ROUTINE"
        );
        ticketSlot.append(
          el(
            "div",
            { className: `status-banner ${ticket.alreadyActiveDuplicate ? "is-warn" : "is-ok"}`, attrs: { role: "status" } },
            makeIcon(Icons.Check, 20),
            el(
              "div",
              {},
              el("div", { className: "mono token-heading", text: `Token: ${ticket.tokenNumber}` }),
              el("p", { className: "mt-1 mb-0", text: ticket.message })
            )
          ),
          el(
            "a",
            { className: "btn btn-primary btn-block mt-3", attrs: { href: "../patient-tokens/" } },
            makeIcon(Icons.UserCheck, 18),
            "View My Token History"
          )
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unable to complete check-in.";
        renderStatusBanner(ticketSlot, "danger", "Check-In Blocked", msg);
      } finally {
        submitBtn.disabled = false;
      }
    })();
  });

  const historyLink = el(
    "a",
    { className: "btn btn-secondary btn-block mt-3", attrs: { href: "../patient-tokens/" } },
    "View Token History"
  );

  const resetBtn = onResetScan
    ? el(
        "button",
        { className: "btn btn-secondary btn-block mt-3", attrs: { type: "button" } },
        "Scan Another ID"
      )
    : null;
  if (resetBtn && onResetScan) {
    resetBtn.addEventListener("click", onResetScan);
  }

  container.append(pageHeading, identityGroup, medicalGroup, checkinForm, ticketSlot, historyLink);
  if (resetBtn) container.appendChild(resetBtn);
  pageHeading.focus();
}
