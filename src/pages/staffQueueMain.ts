import { initAppShell } from "../core/bootstrap.ts";
import type { StaffProfileSession } from "../core/contracts/sprint1.ts";
import { clearNode } from "../core/security/sanitize.ts";
import { startIdleMonitor } from "../core/security/sessionStore.ts";
import {
  acceptQueueToken,
  completeQueueToken,
  fetchDoctorHistory,
  fetchQueueBoard,
  rejectQueueToken
} from "../services/queue/queueService.ts";
import { FaciliceaStaffAuthService, STAFF_SESSION_SCOPE } from "../services/staff/staffAuthService.ts";
import { renderStatusBanner } from "../ui/components.ts";
import { renderDoctorHistoryList, renderStaffQueueBoard } from "../ui/queueComponents.ts";

/**
 * Staff Queue Board (/staff-queue/).
 * Displays unassigned WAITING and DELAYED patient tokens so doctors and clinic staff
 * can accept or reject them. If all active doctors reject a token, it is flagged DELAYED.
 */

initAppShell();

const authService = new FaciliceaStaffAuthService();

const statusBox = document.getElementById("staff-queue-status-box");
const authRequiredSection = document.getElementById("staff-queue-auth-required");
const workspaceSection = document.getElementById("staff-queue-workspace");
const roleChip = document.getElementById("sq-role-chip");
const headingEl = document.getElementById("sq-heading") as HTMLElement | null;
const subtitleEl = document.getElementById("sq-staff-subtitle");
const refreshBtn = document.getElementById("btn-sq-refresh") as HTMLButtonElement | null;
const signOutBtn = document.getElementById("btn-sq-signout") as HTMLButtonElement | null;
const queueListEl = document.getElementById("staff-queue-list");
const historyListEl = document.getElementById("staff-history-list");

let activeStaff: StaffProfileSession | null = null;
let stopIdleWatcher: (() => void) | null = null;

async function loadAndRenderQueue(): Promise<void> {
  if (!activeStaff || !queueListEl || !statusBox) return;
  if (refreshBtn) refreshBtn.disabled = true;

  try {
    const [boardRes, historyRes] = await Promise.all([
      fetchQueueBoard(activeStaff.staffId),
      fetchDoctorHistory(activeStaff.staffId)
    ]);

    if (!boardRes.ok) {
      renderStatusBanner(statusBox, "danger", "Queue Load Failed", boardRes.message);
      clearNode(queueListEl);
      if (historyListEl) clearNode(historyListEl);
      return;
    }

    renderStaffQueueBoard(
      queueListEl,
      boardRes.data ?? [],
      async (queueId) => {
        if (!activeStaff || !statusBox) return;
        const acceptRes = await acceptQueueToken(activeStaff.staffId, queueId);
        if (!acceptRes.ok) {
          renderStatusBanner(statusBox, "danger", "Accept Failed", acceptRes.message);
        } else {
          renderStatusBanner(statusBox, "ok", "Token Accepted", acceptRes.message);
        }
        await loadAndRenderQueue();
      },
      async (queueId) => {
        if (!activeStaff || !statusBox) return;
        const rejectRes = await rejectQueueToken(activeStaff.staffId, queueId);
        if (!rejectRes.ok) {
          renderStatusBanner(statusBox, "danger", "Reject Failed", rejectRes.message);
        } else {
          const isDelayed = rejectRes.data?.queueStatus === "DELAYED";
          renderStatusBanner(
            statusBox,
            isDelayed ? "warn" : "info",
            isDelayed ? "Token Delayed" : "Token Rejected",
            rejectRes.message
          );
        }
        await loadAndRenderQueue();
      }
    );

    if (historyListEl) {
      if (historyRes.ok) {
        renderDoctorHistoryList(historyListEl, historyRes.data ?? [], async (queueId) => {
          if (!activeStaff || !statusBox) return;
          const completeRes = await completeQueueToken(activeStaff.staffId, queueId);
          if (!completeRes.ok) {
            renderStatusBanner(statusBox, "danger", "Complete Failed", completeRes.message);
          } else {
            renderStatusBanner(statusBox, "ok", "Token Completed", completeRes.message);
          }
          await loadAndRenderQueue();
        });
      } else {
        clearNode(historyListEl);
      }
    }
  } finally {
    if (refreshBtn) refreshBtn.disabled = false;
  }
}

async function handleSignOut(notice: string): Promise<void> {
  stopIdleWatcher?.();
  stopIdleWatcher = null;
  activeStaff = null;
  await authService.signOut();
  workspaceSection?.classList.add("hidden");
  if (queueListEl) clearNode(queueListEl);
  if (historyListEl) clearNode(historyListEl);
  authRequiredSection?.classList.remove("hidden");
  if (statusBox) {
    renderStatusBanner(statusBox, "info", "Signed Out", notice);
  }
}

function showStaffQueue(session: StaffProfileSession): void {
  activeStaff = session;
  authRequiredSection?.classList.add("hidden");
  workspaceSection?.classList.remove("hidden");
  if (roleChip) roleChip.textContent = session.detectedRole;
  if (subtitleEl) {
    subtitleEl.textContent = `${session.fullName} · ${session.department} · ${session.assignedStation}`;
  }
  headingEl?.focus();

  stopIdleWatcher?.();
  stopIdleWatcher = startIdleMonitor(STAFF_SESSION_SCOPE, () => {
    void handleSignOut("Session locked after 15 minutes of inactivity.");
  });

  void loadAndRenderQueue();
}

refreshBtn?.addEventListener("click", () => {
  if (statusBox) clearNode(statusBox);
  void loadAndRenderQueue();
});

signOutBtn?.addEventListener("click", () => {
  void handleSignOut("Signed out cleanly.");
});

const existingSession = authService.getActiveSession();
if (existingSession) {
  showStaffQueue(existingSession);
} else {
  authRequiredSection?.classList.remove("hidden");
}
