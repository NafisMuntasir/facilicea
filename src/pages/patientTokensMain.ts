import { initAppShell } from "../core/bootstrap.ts";
import type { PatientSession } from "../core/contracts/sprint1.ts";
import { clearNode } from "../core/security/sanitize.ts";
import {
  clearEphemeralSession,
  loadEphemeralSession,
  PATIENT_SESSION_SCOPE,
  saveEphemeralSession
} from "../core/security/sessionStore.ts";
import { verifyForgotIdCredentials } from "../services/intake/forgotIdService.ts";
import { cancelPatientToken, fetchPatientTokens } from "../services/queue/queueService.ts";
import { renderStatusBanner } from "../ui/components.ts";
import { Icons, makeIcon } from "../ui/icons.ts";
import { renderPatientTokenList } from "../ui/queueComponents.ts";

/**
 * Patient Waiting Token History (/patient-tokens/).
 * Allows logged-in patients to view their check-in token history, see DELAYED
 * staff-unavailable flags, and delete (cancel) active waiting tokens.
 */

initAppShell();

const statusBox = document.getElementById("patient-tokens-status-box");
const loginCard = document.getElementById("patient-tokens-login-card");
const loginForm = document.getElementById("patient-tokens-login-form") as HTMLFormElement | null;
const emailInput = document.getElementById("pt-email") as HTMLInputElement | null;
const pwInput = document.getElementById("pt-password") as HTMLInputElement | null;
const togglePwBtn = document.getElementById("toggle-pt-pw") as HTMLButtonElement | null;
const honeypotInput = document.getElementById("pt-hp") as HTMLInputElement | null;
const submitBtn = document.getElementById("pt-submit-btn") as HTMLButtonElement | null;

const workspaceSection = document.getElementById("patient-tokens-workspace");
const memberChip = document.getElementById("pt-member-chip");
const workspaceHeading = document.getElementById("patient-tokens-heading") as HTMLElement | null;
const memberSubtitle = document.getElementById("pt-member-subtitle");
const refreshBtn = document.getElementById("btn-pt-refresh") as HTMLButtonElement | null;
const signOutBtn = document.getElementById("btn-pt-signout") as HTMLButtonElement | null;
const tokenListEl = document.getElementById("patient-tokens-list");

let pwVisible = false;
let activePatient: PatientSession | null = null;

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

async function loadAndRenderTokens(): Promise<void> {
  if (!activePatient || !tokenListEl || !statusBox) return;
  if (refreshBtn) refreshBtn.disabled = true;

  try {
    const res = await fetchPatientTokens(activePatient.memberId);
    if (!res.ok) {
      renderStatusBanner(statusBox, "danger", "Unable to Load Tokens", res.message);
      clearNode(tokenListEl);
      return;
    }

    renderPatientTokenList(tokenListEl, res.data ?? [], async (queueId) => {
      if (!activePatient || !statusBox) return;
      const cancelRes = await cancelPatientToken(activePatient.memberId, queueId);
      if (!cancelRes.ok) {
        renderStatusBanner(statusBox, "danger", "Cancel Failed", cancelRes.message);
        return;
      }
      renderStatusBanner(statusBox, "ok", "Token Cancelled", cancelRes.message);
      await loadAndRenderTokens();
    });
  } finally {
    if (refreshBtn) refreshBtn.disabled = false;
  }
}

function showWorkspace(session: PatientSession): void {
  activePatient = session;
  loginCard?.classList.add("hidden");
  workspaceSection?.classList.remove("hidden");
  if (memberChip) memberChip.textContent = `${session.memberId} · ${session.category}`;
  if (memberSubtitle) memberSubtitle.textContent = `${session.fullName} · ${session.department}`;
  workspaceHeading?.focus();
  void loadAndRenderTokens();
}

function signOutPatient(notice?: string): void {
  activePatient = null;
  clearEphemeralSession(PATIENT_SESSION_SCOPE);
  workspaceSection?.classList.add("hidden");
  if (tokenListEl) clearNode(tokenListEl);
  loginCard?.classList.remove("hidden");
  if (statusBox) {
    if (notice) {
      renderStatusBanner(statusBox, "info", "Signed Out", notice);
    } else {
      clearNode(statusBox);
    }
  }
  emailInput?.focus();
}

refreshBtn?.addEventListener("click", () => {
  if (statusBox) clearNode(statusBox);
  void loadAndRenderTokens();
});

signOutBtn?.addEventListener("click", () => {
  signOutPatient("Signed out of token history.");
});

loginForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!emailInput || !pwInput || !statusBox || !submitBtn) return;

  void (async () => {
    submitBtn.disabled = true;
    clearFieldErrors();
    try {
      const trapValue = honeypotInput?.checked ? "bot-checked" : "";
      const res = await verifyForgotIdCredentials(emailInput.value, pwInput.value, trapValue);
      if (!res.ok || !res.data) {
        renderStatusBanner(statusBox, "danger", "Sign-In Failed", res.message, "pt-status-banner");
        const target = res.errorCode === "VALIDATION_ERROR" ? emailInput : pwInput;
        target.setAttribute("aria-invalid", "true");
        target.setAttribute("aria-describedby", "pt-status-banner");
        target.focus();
        return;
      }

      pwInput.value = "";
      clearNode(statusBox);
      const { directory } = res.data;
      const session: PatientSession = {
        memberId: directory.memberId,
        fullName: directory.fullName,
        category: directory.category,
        department: directory.department
      };
      saveEphemeralSession(PATIENT_SESSION_SCOPE, session);
      showWorkspace(session);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to contact authentication service.";
      renderStatusBanner(statusBox, "danger", "Connection Error", msg, "pt-status-banner");
      emailInput.focus();
    } finally {
      submitBtn.disabled = false;
    }
  })();
});

const existingSession = loadEphemeralSession<PatientSession>(PATIENT_SESSION_SCOPE);
if (existingSession) {
  showWorkspace(existingSession);
}
