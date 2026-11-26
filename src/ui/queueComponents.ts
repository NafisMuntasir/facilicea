/**
 * Queue-specific UI renderers for Patient Token History and Staff Queue Board.
 * Uses the same el() / clearNode() / icon builders as the rest of the app — no new styles.
 */

import type { QueueEntry } from "../core/contracts/sprint1.ts";
import { clearNode, el } from "../core/security/sanitize.ts";
import { Icons, makeIcon } from "./icons.ts";

/* ------------------------------------------------------------------ */
/*  Status label & badge helpers                                       */
/* ------------------------------------------------------------------ */

function statusTone(status: string): "ok" | "warn" | "danger" | "info" {
  switch (status) {
    case "ACCEPTED":  return "ok";
    case "COMPLETED": return "ok";
    case "WAITING":   return "info";
    case "DELAYED":   return "warn";
    case "CANCELLED": return "danger";
    default:          return "info";
  }
}

function statusLabel(status: string): string {
  switch (status) {
    case "WAITING":   return "Waiting";
    case "ACCEPTED":  return "Accepted";
    case "COMPLETED": return "Completed";
    case "CANCELLED": return "Cancelled";
    case "DELAYED":   return "Delayed — Staff Unavailable";
    default:          return status;
  }
}

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString("en-GB", {
      day: "2-digit", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: true
    });
  } catch {
    return iso;
  }
}

/* ------------------------------------------------------------------ */
/*  Patient Token History List                                         */
/* ------------------------------------------------------------------ */

export function renderPatientTokenList(
  container: HTMLElement,
  tokens: QueueEntry[],
  onCancel: (queueId: string) => Promise<void>
): void {
  clearNode(container);

  if (tokens.length === 0) {
    container.appendChild(
      el("div", { className: "panel-inset", text: "No check-in tokens found for your account." })
    );
    return;
  }

  for (const token of tokens) {
    const tone = statusTone(token.queueStatus);
    const canCancel = token.queueStatus === "WAITING" || token.queueStatus === "DELAYED";

    const statusChip = el("span", {
      className: `chip ${tone === "ok" ? "is-accent" : ""}`,
      text: statusLabel(token.queueStatus)
    });

    // Delayed banner for the patient
    let delayedBanner: HTMLElement | null = null;
    if (token.queueStatus === "DELAYED") {
      delayedBanner = el(
        "div",
        { className: "status-banner is-warn", attrs: { role: "status" } },
        makeIcon(Icons.KeyRound, 18),
        el("div", {},
          el("strong", { text: "Staff Unavailable: " }),
          el("span", { text: "All available medical staff have declined this token. Please wait for new availability or cancel and re-check in later." })
        )
      );
    }

    const doctorInfo = token.assignedDoctorName
      ? el("div", { className: "data-cell" },
          el("div", { className: "data-label", text: "Assigned Doctor" }),
          el("div", { className: "data-value", text: token.assignedDoctorName })
        )
      : null;

    const cancelBtn = canCancel
      ? el("button", {
          className: "btn btn-secondary",
          attrs: { type: "button", "data-queue-id": token.queueId }
        }, makeIcon(Icons.LogOut, 17), "Cancel Token")
      : null;

    const card = el(
      "div",
      { className: "panel mb-3" },
      el(
        "div",
        { className: "flex-between mb-3" },
        el("div", {},
          statusChip,
          el("div", { className: "mono token-heading mt-1", text: `Token: ${token.tokenNumber}` })
        ),
        cancelBtn
      ),
      delayedBanner,
      el(
        "div",
        { className: "data-grid mb-0" },
        el("div", { className: "data-cell" },
          el("div", { className: "data-label", text: "Reason for Visit" }),
          el("div", { className: "data-value", text: token.chiefComplaint })
        ),
        el("div", { className: "data-cell" },
          el("div", { className: "data-label", text: "Priority" }),
          el("div", { className: "data-value", text: token.urgencyLevel === "PRIORITY_URGENT" ? "Emergency" : "Routine" })
        ),
        el("div", { className: "data-cell" },
          el("div", { className: "data-label", text: "Issued" }),
          el("div", { className: "data-value", text: formatTime(token.issuedAtIso) })
        ),
        doctorInfo,
        el("div", { className: "data-cell" },
          el("div", { className: "data-label", text: "Channel" }),
          el("div", { className: "data-value mono", text: token.channel.replace(/_/g, " ") })
        )
      )
    );

    if (cancelBtn) {
      cancelBtn.addEventListener("click", () => {
        cancelBtn.disabled = true;
        void onCancel(token.queueId).finally(() => {
          cancelBtn.disabled = false;
        });
      });
    }

    container.appendChild(card);
  }
}

/* ------------------------------------------------------------------ */
/*  Staff Queue Board                                                  */
/* ------------------------------------------------------------------ */

export function renderStaffQueueBoard(
  container: HTMLElement,
  tokens: QueueEntry[],
  onAccept: (queueId: string) => Promise<void>,
  onReject: (queueId: string) => Promise<void>
): void {
  clearNode(container);

  if (tokens.length === 0) {
    container.appendChild(
      el("div", { className: "panel-inset", text: "No waiting tokens in the queue." })
    );
    return;
  }

  for (const token of tokens) {
    const isDelayed = token.queueStatus === "DELAYED";

    const urgencyChip = token.urgencyLevel === "PRIORITY_URGENT"
      ? el("span", { className: "chip", text: "EMERGENCY", attrs: { style: "background:var(--status-danger-bg);color:var(--status-danger);border-color:var(--status-danger-border);" } })
      : el("span", { className: "chip", text: "Routine" });

    const statusChip = isDelayed
      ? el("span", { className: "chip", text: "DELAYED", attrs: { style: "background:var(--status-warn-bg);color:var(--status-warn);border-color:var(--status-warn-border);" } })
      : null;

    const acceptBtn = el("button", {
      className: "btn btn-primary",
      attrs: { type: "button" }
    }, makeIcon(Icons.UserCheck, 17), "Accept");

    const rejectBtn = el("button", {
      className: "btn btn-secondary",
      attrs: { type: "button" }
    }, makeIcon(Icons.LogOut, 17), "Reject");

    const card = el(
      "div",
      { className: "panel mb-3" },
      el(
        "div",
        { className: "flex-between mb-3" },
        el("div", {},
          el("div", { className: "mono token-heading", text: `Token: ${token.tokenNumber}` }),
          el("div", { className: "mt-1" }, urgencyChip, statusChip)
        ),
        el("div", { className: "equal-grid", attrs: { style: "gap:var(--space-2);width:auto;" } }, acceptBtn, rejectBtn)
      ),
      el(
        "div",
        { className: "data-grid mb-0" },
        el("div", { className: "data-cell" },
          el("div", { className: "data-label", text: "Patient" }),
          el("div", { className: "data-value", text: `${token.patientName} (${token.patientMemberId})` })
        ),
        el("div", { className: "data-cell" },
          el("div", { className: "data-label", text: "Category" }),
          el("div", { className: "data-value", text: token.category })
        ),
        el("div", { className: "data-cell" },
          el("div", { className: "data-label", text: "Reason for Visit" }),
          el("div", { className: "data-value", text: token.chiefComplaint })
        ),
        el("div", { className: "data-cell" },
          el("div", { className: "data-label", text: "Issued" }),
          el("div", { className: "data-value", text: formatTime(token.issuedAtIso) })
        ),
        el("div", { className: "data-cell" },
          el("div", { className: "data-label", text: "Channel" }),
          el("div", { className: "data-value mono", text: token.channel.replace(/_/g, " ") })
        ),
        isDelayed
          ? el("div", { className: "data-cell" },
              el("div", { className: "data-label", text: "Rejections" }),
              el("div", { className: "data-value", text: `${token.rejectionCount} doctor(s) declined` })
            )
          : null
      )
    );

    acceptBtn.addEventListener("click", () => {
      acceptBtn.disabled = true;
      rejectBtn.disabled = true;
      void onAccept(token.queueId);
    });

    rejectBtn.addEventListener("click", () => {
      acceptBtn.disabled = true;
      rejectBtn.disabled = true;
      void onReject(token.queueId);
    });

    container.appendChild(card);
  }
}

/* ------------------------------------------------------------------ */
/*  Doctor Accepted & Completed Token History                          */
/* ------------------------------------------------------------------ */

export function renderDoctorHistoryList(
  container: HTMLElement,
  tokens: QueueEntry[],
  onComplete: (queueId: string) => Promise<void>
): void {
  clearNode(container);

  if (tokens.length === 0) {
    container.appendChild(
      el("div", { className: "panel-inset", text: "No accepted or completed tokens found for your account." })
    );
    return;
  }

  for (const token of tokens) {
    const tone = statusTone(token.queueStatus);
    const statusChip = el("span", {
      className: `chip ${tone === "ok" ? "is-accent" : ""}`,
      text: statusLabel(token.queueStatus)
    });

    const completeBtn =
      token.queueStatus === "ACCEPTED"
        ? el(
            "button",
            {
              className: "btn btn-primary",
              attrs: { type: "button", "data-queue-id": token.queueId }
            },
            makeIcon(Icons.Check, 17),
            "Mark Completed"
          )
        : null;

    const card = el(
      "div",
      { className: "panel mb-3" },
      el(
        "div",
        { className: "flex-between mb-3" },
        el("div", {},
          statusChip,
          el("div", { className: "mono token-heading mt-1", text: `Token: ${token.tokenNumber}` })
        ),
        completeBtn
      ),
      el(
        "div",
        { className: "data-grid mb-0" },
        el("div", { className: "data-cell" },
          el("div", { className: "data-label", text: "Patient" }),
          el("div", { className: "data-value", text: `${token.patientName} (${token.patientMemberId})` })
        ),
        el("div", { className: "data-cell" },
          el("div", { className: "data-label", text: "Reason for Visit" }),
          el("div", { className: "data-value", text: token.chiefComplaint })
        ),
        el("div", { className: "data-cell" },
          el("div", { className: "data-label", text: "Priority" }),
          el("div", { className: "data-value", text: token.urgencyLevel === "PRIORITY_URGENT" ? "Emergency" : "Routine" })
        ),
        el("div", { className: "data-cell" },
          el("div", { className: "data-label", text: "Updated" }),
          el("div", { className: "data-value", text: formatTime(token.updatedAtIso) })
        )
      )
    );

    if (completeBtn) {
      completeBtn.addEventListener("click", () => {
        completeBtn.disabled = true;
        void onComplete(token.queueId).finally(() => {
          completeBtn.disabled = false;
        });
      });
    }

    container.appendChild(card);
  }
}
