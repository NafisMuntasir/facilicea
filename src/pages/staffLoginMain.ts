import { initAppShell } from "../core/bootstrap.ts";
import type { StaffProfileSession } from "../core/contracts/sprint1.ts";
import { clearNode, el } from "../core/security/sanitize.ts";
import { startIdleMonitor } from "../core/security/sessionStore.ts";
import { FaciliceaStaffAuthService, STAFF_SESSION_SCOPE } from "../services/staff/staffAuthService.ts";
import { renderStatusBanner } from "../ui/components.ts";
import { Icons, makeIcon } from "../ui/icons.ts";

/**
 * Isolated Medical Center Employee Login (/staff-login/).
 * Credentials automatically resolve the employee's role without a role dropdown.
 */

initAppShell();

const authService = new FaciliceaStaffAuthService();

const loginSection = document.getElementById("staff-login-section");
const workspaceSection = document.getElementById("staff-workspace-section");
const form = document.getElementById("staff-login-form") as HTMLFormElement | null;
const idInput = document.getElementById("staff-identifier") as HTMLInputElement | null;
const pwInput = document.getElementById("staff-password") as HTMLInputElement | null;
const togglePwBtn = document.getElementById("toggle-staff-pw") as HTMLButtonElement | null;
const honeypotInput = document.getElementById("staff-hp") as HTMLInputElement | null;
const submitBtn = document.getElementById("staff-submit-btn") as HTMLButtonElement | null;
const statusBox = document.getElementById("staff-status-box");

let pwVisible = false;
let stopIdleWatcher: (() => void) | null = null;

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
  idInput?.removeAttribute("aria-invalid");
  idInput?.removeAttribute("aria-describedby");
  pwInput?.removeAttribute("aria-invalid");
  pwInput?.removeAttribute("aria-describedby");
}

idInput?.addEventListener("input", clearFieldErrors);
pwInput?.addEventListener("input", clearFieldErrors);

function renderStaffWorkspace(session: StaffProfileSession): void {
  if (!loginSection || !workspaceSection) return;
  clearFieldErrors();
  if (statusBox) clearNode(statusBox);
  loginSection.classList.add("hidden");
  workspaceSection.classList.remove("hidden");
  clearNode(workspaceSection);

  const staffNameHeading = el("h1", {
    className: "panel-title mt-2",
    text: session.fullName,
    attrs: { tabindex: "-1" }
  });

  const headerCard = el(
    "section",
    { className: "panel mb-4" },
    el(
      "div",
      { className: "flex-between" },
      el(
        "div",
        {},
        el("span", { className: "chip is-accent", text: session.detectedRole }),
        staffNameHeading,
        el("p", {
          className: "panel-lead mb-0",
          text: `${session.department} · ${session.assignedStation} · ${session.shiftWindow}`
        })
      ),
      el(
        "div",
        { className: "stack-actions" },
        el(
          "a",
          {
            className: "btn btn-primary",
            attrs: { href: "../staff-queue/", id: "btn-staff-queue-history" }
          },
          makeIcon(Icons.UserCheck, 17),
          "Queue & Token History"
        ),
        el(
          "button",
          {
            className: "btn btn-secondary",
            attrs: { type: "button", id: "btn-staff-signout" }
          },
          makeIcon(Icons.LogOut, 17),
          "Sign Out"
        )
      )
    )
  );

  const permList = el("ul", { className: "list-clean" });
  for (const mod of session.permittedModules) {
    permList.appendChild(el("li", { text: mod }));
  }

  const workspaceCard = el(
    "section",
    { className: "panel" },
    el("h2", { className: "section-heading" }, makeIcon(Icons.ShieldCheck, 18), "Assigned Workspace"),
    permList
  );

  workspaceSection.append(headerCard, workspaceCard);
  staffNameHeading.focus();

  document.getElementById("btn-staff-signout")?.addEventListener("click", () => {
    void handleSignOut("Signed out cleanly.");
  });

  stopIdleWatcher?.();
  stopIdleWatcher = startIdleMonitor(STAFF_SESSION_SCOPE, () => {
    void handleSignOut("Session locked after 15 minutes of inactivity.");
  });
}

async function handleSignOut(notice: string): Promise<void> {
  stopIdleWatcher?.();
  stopIdleWatcher = null;
  await authService.signOut();
  workspaceSection?.classList.add("hidden");
  if (workspaceSection) clearNode(workspaceSection);
  loginSection?.classList.remove("hidden");
  if (statusBox) {
    renderStatusBanner(statusBox, "info", "Signed Out", notice);
  }
  idInput?.focus();
}

form?.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!idInput || !pwInput || !statusBox || !submitBtn) return;

  void (async () => {
    submitBtn.disabled = true;
    clearFieldErrors();
    try {
      const trapValue = honeypotInput?.checked ? "bot-checked" : "";
      const res = await authService.authenticateByCredentials(idInput.value, pwInput.value, trapValue);

      if (!res.ok || !res.data) {
        renderStatusBanner(statusBox, "danger", "Sign-In Failed", res.message, "staff-status-banner");
        const target = res.errorCode === "VALIDATION_ERROR" ? idInput : pwInput;
        target.setAttribute("aria-invalid", "true");
        target.setAttribute("aria-describedby", "staff-status-banner");
        target.focus();
        return;
      }

      pwInput.value = "";
      renderStaffWorkspace(res.data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to reach staff authentication service.";
      renderStatusBanner(statusBox, "danger", "Connection Error", msg, "staff-status-banner");
      idInput.focus();
    } finally {
      submitBtn.disabled = false;
    }
  })();
});

const existingStaffSession = authService.getActiveSession();
if (existingStaffSession) {
  renderStaffWorkspace(existingStaffSession);
}

const existingSession = authService.getActiveSession();
if (existingSession) {
  renderStaffWorkspace(existingSession);
}
