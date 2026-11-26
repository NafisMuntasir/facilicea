import { initAppShell } from "../core/bootstrap.ts";
import type { PatientSession } from "../core/contracts/sprint1.ts";
import { clearNode } from "../core/security/sanitize.ts";
import { PATIENT_SESSION_SCOPE, saveEphemeralSession } from "../core/security/sessionStore.ts";
import { verifyForgotIdCredentials } from "../services/intake/forgotIdService.ts";
import { IutIntakeAdapter } from "../services/intake/iutDirectoryAdapter.ts";
import { renderStatusBanner, renderVerifiedIntakeCard } from "../ui/components.ts";
import { Icons, makeIcon } from "../ui/icons.ts";

/**
 * Isolated Forgot-ID Login (/forgot-id/).
 * Allows Students and Faculty without physical ID cards to verify via @iut-dhaka.edu email + password.
 */

initAppShell();

const intakeGateway = new IutIntakeAdapter();

const loginCardSection = document.getElementById("forgot-login-card");
const profilePanel = document.getElementById("forgot-profile-panel");
const form = document.getElementById("forgot-id-form") as HTMLFormElement | null;
const emailInput = document.getElementById("forgot-email") as HTMLInputElement | null;
const pwInput = document.getElementById("forgot-password") as HTMLInputElement | null;
const togglePwBtn = document.getElementById("toggle-forgot-pw") as HTMLButtonElement | null;
const honeypotInput = document.getElementById("forgot-website-hp") as HTMLInputElement | null;
const submitBtn = document.getElementById("forgot-submit-btn") as HTMLButtonElement | null;
const statusBox = document.getElementById("forgot-status-box");

let pwVisible = false;

togglePwBtn?.addEventListener("click", () => {
  if (!pwInput || !togglePwBtn) return;
  pwVisible = !pwVisible;
  pwInput.type = pwVisible ? "text" : "password";
  togglePwBtn.setAttribute("aria-pressed", String(pwVisible));
  togglePwBtn.setAttribute("aria-label", pwVisible ? "Hide password" : "Show password");
  clearNode(togglePwBtn);
  togglePwBtn.appendChild(makeIcon(pwVisible ? Icons.EyeOff : Icons.Eye, 18));
});

function clearFieldErrors(): void {
  emailInput?.removeAttribute("aria-invalid");
  emailInput?.removeAttribute("aria-describedby");
  pwInput?.removeAttribute("aria-invalid");
  pwInput?.removeAttribute("aria-describedby");
}

emailInput?.addEventListener("input", clearFieldErrors);
pwInput?.addEventListener("input", clearFieldErrors);

function resetToLogin(): void {
  clearFieldErrors();
  if (statusBox) clearNode(statusBox);
  if (profilePanel) {
    profilePanel.classList.add("hidden");
    clearNode(profilePanel);
  }
  loginCardSection?.classList.remove("hidden");
  emailInput?.focus();
}

form?.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!emailInput || !pwInput || !statusBox || !profilePanel || !submitBtn) return;

  void (async () => {
    submitBtn.disabled = true;
    clearFieldErrors();
    try {
      const trapValue = honeypotInput?.checked ? "bot-checked" : "";
      const res = await verifyForgotIdCredentials(emailInput.value, pwInput.value, trapValue);

      if (!res.ok || !res.data) {
        renderStatusBanner(statusBox, "danger", "Sign-In Failed", res.message, "forgot-status-banner");
        const target = res.errorCode === "VALIDATION_ERROR" ? emailInput : pwInput;
        target.setAttribute("aria-invalid", "true");
        target.setAttribute("aria-describedby", "forgot-status-banner");
        target.focus();
        return;
      }

      pwInput.value = "";
      clearNode(statusBox);
      const verifiedRecord = res.data;
      const patientSession: PatientSession = {
        memberId: verifiedRecord.directory.memberId,
        fullName: verifiedRecord.directory.fullName,
        category: verifiedRecord.directory.category,
        department: verifiedRecord.directory.department
      };
      saveEphemeralSession(PATIENT_SESSION_SCOPE, patientSession);

      loginCardSection?.classList.add("hidden");
      profilePanel.classList.remove("hidden");

      renderVerifiedIntakeCard(
        profilePanel,
        verifiedRecord,
        (complaint, urgency) =>
          intakeGateway.submitCheckIn({
            memberId: verifiedRecord.directory.memberId,
            category: verifiedRecord.directory.category,
            channel: "FORGOT_ID_IUT_MAIL",
            chiefComplaint: complaint,
            urgencyLevel: urgency,
            verificationProof: verifiedRecord.verificationProof
          }),
        resetToLogin
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to contact authentication service.";
      renderStatusBanner(statusBox, "danger", "Connection Error", msg, "forgot-status-banner");
      emailInput.focus();
    } finally {
      submitBtn.disabled = false;
    }
  })();
});
