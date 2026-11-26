import { initAppShell } from "../core/bootstrap.ts";
import type { PatientSession } from "../core/contracts/sprint1.ts";
import { clearNode } from "../core/security/sanitize.ts";
import { PATIENT_SESSION_SCOPE, saveEphemeralSession } from "../core/security/sessionStore.ts";
import { IutIntakeAdapter } from "../services/intake/iutDirectoryAdapter.ts";
import { isWebNfcSupported, startNfcReader, type NfcSessionController } from "../services/intake/nfcReaderEngine.ts";
import { isCameraQrSupported, startCameraQrScanner, type QrCameraController } from "../services/intake/qrScannerEngine.ts";
import { renderStatusBanner, renderVerifiedIntakeCard } from "../ui/components.ts";

/**
 * Reception Patient Entrance Registration (/entrance/).
 * Focused single-task UI with WAI-ARIA tab keyboard navigation and race-free hardware lifecycle.
 */

initAppShell();

type ScanMode = "nfc" | "qr" | "wedge";
const TAB_ORDER: readonly ScanMode[] = ["nfc", "qr", "wedge"];

const intakeGateway = new IutIntakeAdapter();

const scanCardSection = document.getElementById("scanner-card");
const resultCardSection = document.getElementById("intake-result-panel");
const scanAlertBox = document.getElementById("scan-status-box");

const tabButtons: Record<ScanMode, HTMLButtonElement | null> = {
  nfc: document.getElementById("tab-nfc") as HTMLButtonElement | null,
  qr: document.getElementById("tab-qr") as HTMLButtonElement | null,
  wedge: document.getElementById("tab-wedge") as HTMLButtonElement | null
};

const panels: Record<ScanMode, HTMLElement | null> = {
  nfc: document.getElementById("panel-nfc"),
  qr: document.getElementById("panel-qr"),
  wedge: document.getElementById("panel-wedge")
};

const nfcStartBtn = document.getElementById("btn-start-nfc") as HTMLButtonElement | null;
const qrStartBtn = document.getElementById("btn-start-qr") as HTMLButtonElement | null;
const qrStopBtn = document.getElementById("btn-stop-qr") as HTMLButtonElement | null;
const videoEl = document.getElementById("qr-video") as HTMLVideoElement | null;
const wedgeForm = document.getElementById("wedge-form") as HTMLFormElement | null;
const wedgeInput = document.getElementById("wedge-input") as HTMLInputElement | null;

let activeMode: ScanMode = "qr";
let activeCamera: QrCameraController | null = null;
let activeNfc: NfcSessionController | null = null;
let hardwareSessionEpoch = 0;

function stopHardwareSessions(): void {
  hardwareSessionEpoch += 1;
  activeCamera?.stop();
  activeCamera = null;
  activeNfc?.stop();
  activeNfc = null;
  if (nfcStartBtn) nfcStartBtn.disabled = false;
  if (qrStartBtn) qrStartBtn.disabled = false;
  if (qrStopBtn) qrStopBtn.disabled = true;
}

function selectMode(mode: ScanMode, focusTarget: "none" | "wedge" | "tab" = "wedge"): void {
  stopHardwareSessions();
  activeMode = mode;
  if (scanAlertBox) clearNode(scanAlertBox);
  wedgeInput?.removeAttribute("aria-invalid");
  wedgeInput?.removeAttribute("aria-describedby");

  for (const key of TAB_ORDER) {
    const selected = key === mode;
    const btn = tabButtons[key];
    btn?.setAttribute("aria-selected", String(selected));
    btn?.setAttribute("tabindex", selected ? "0" : "-1");
    panels[key]?.classList.toggle("hidden", !selected);
  }

  if (focusTarget === "tab") {
    tabButtons[mode]?.focus();
  } else if (focusTarget === "wedge" && mode === "wedge") {
    wedgeInput?.focus();
  }
}

function resetToScanner(): void {
  stopHardwareSessions();
  if (scanAlertBox) clearNode(scanAlertBox);
  if (resultCardSection) {
    resultCardSection.classList.add("hidden");
    clearNode(resultCardSection);
  }
  scanCardSection?.classList.remove("hidden");
  tabButtons[activeMode]?.focus();
}

async function handleDecodedCard(
  rawPayload: string,
  channel: "QR_SCAN" | "NFC_TAP" | "USB_SCANNER_WEDGE"
): Promise<void> {
  if (!scanAlertBox || !resultCardSection) return;

  try {
    const lookup = await intakeGateway.lookupByCardToken(rawPayload, channel);
    if (!lookup.ok || !lookup.record) {
      renderStatusBanner(scanAlertBox, "danger", "Card Not Verified", lookup.message, "entrance-status-banner");
      if (channel === "USB_SCANNER_WEDGE" && wedgeInput) {
        wedgeInput.setAttribute("aria-invalid", "true");
        wedgeInput.setAttribute("aria-describedby", "entrance-status-banner");
        wedgeInput.focus();
      }
      return;
    }

    wedgeInput?.removeAttribute("aria-invalid");
    wedgeInput?.removeAttribute("aria-describedby");
    clearNode(scanAlertBox);
    const { directory } = lookup.record;
    const patientSession: PatientSession = {
      memberId: directory.memberId,
      fullName: directory.fullName,
      category: directory.category,
      department: directory.department
    };
    saveEphemeralSession(PATIENT_SESSION_SCOPE, patientSession);
    scanCardSection?.classList.add("hidden");
    resultCardSection.classList.remove("hidden");

    renderVerifiedIntakeCard(
      resultCardSection,
      lookup.record,
      (complaint, urgency) =>
        intakeGateway.submitCheckIn({
          memberId: lookup.record!.directory.memberId,
          category: lookup.record!.directory.category,
          channel,
          chiefComplaint: complaint,
          urgencyLevel: urgency,
          verificationProof: lookup.record!.verificationProof
        }),
      resetToScanner
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unable to verify ID card right now.";
    renderStatusBanner(scanAlertBox, "danger", "Verification Error", msg, "entrance-status-banner");
  }
}

for (const mode of TAB_ORDER) {
  const btn = tabButtons[mode];
  btn?.addEventListener("click", () => selectMode(mode, mode === "wedge" ? "wedge" : "none"));
  btn?.addEventListener("keydown", (e: KeyboardEvent) => {
    const idx = TAB_ORDER.indexOf(mode);
    let nextMode: ScanMode | undefined;
    if (e.key === "ArrowRight") nextMode = TAB_ORDER[(idx + 1) % TAB_ORDER.length];
    else if (e.key === "ArrowLeft") nextMode = TAB_ORDER[(idx - 1 + TAB_ORDER.length) % TAB_ORDER.length];
    else if (e.key === "Home") nextMode = TAB_ORDER[0];
    else if (e.key === "End") nextMode = TAB_ORDER[TAB_ORDER.length - 1];
    if (nextMode) {
      e.preventDefault();
      selectMode(nextMode, "tab");
    }
  });
}

nfcStartBtn?.addEventListener("click", () => {
  if (!scanAlertBox) return;
  stopHardwareSessions();
  if (!isWebNfcSupported()) {
    renderStatusBanner(
      scanAlertBox,
      "warn",
      "NFC Unavailable",
      "Use Camera QR, USB Scanner, or Forgot ID on devices without Web NFC."
    );
    return;
  }

  const startEpoch = hardwareSessionEpoch;
  if (nfcStartBtn) nfcStartBtn.disabled = true;
  renderStatusBanner(scanAlertBox, "info", "NFC Active", "Tap your IUT ID card on the reader.");

  void (async () => {
    const controller = await startNfcReader(
      (payload) => {
        if (nfcStartBtn) nfcStartBtn.disabled = false;
        void handleDecodedCard(payload, "NFC_TAP");
      },
      (errMsg) => {
        if (nfcStartBtn) nfcStartBtn.disabled = false;
        renderStatusBanner(scanAlertBox, "warn", "NFC Error", errMsg);
      }
    );
    if (startEpoch !== hardwareSessionEpoch) {
      controller?.stop();
      return;
    }
    activeNfc = controller;
    if (!controller && nfcStartBtn) {
      nfcStartBtn.disabled = false;
    }
  })();
});

qrStartBtn?.addEventListener("click", () => {
  if (!videoEl || !scanAlertBox) return;
  stopHardwareSessions();
  if (!isCameraQrSupported()) {
    renderStatusBanner(
      scanAlertBox,
      "warn",
      "Camera Unavailable",
      "Use the USB Scanner tab or Forgot ID."
    );
    return;
  }

  const startEpoch = hardwareSessionEpoch;
  if (qrStartBtn) qrStartBtn.disabled = true;
  if (qrStopBtn) qrStopBtn.disabled = false;
  clearNode(scanAlertBox);

  void (async () => {
    const controller = await startCameraQrScanner(
      videoEl,
      (decoded) => {
        if (qrStartBtn) qrStartBtn.disabled = false;
        if (qrStopBtn) qrStopBtn.disabled = true;
        void handleDecodedCard(decoded, "QR_SCAN");
      },
      (errMsg) => {
        if (qrStartBtn) qrStartBtn.disabled = false;
        if (qrStopBtn) qrStopBtn.disabled = true;
        renderStatusBanner(scanAlertBox, "warn", "Camera Notice", errMsg);
      }
    );
    if (startEpoch !== hardwareSessionEpoch) {
      controller?.stop();
      return;
    }
    activeCamera = controller;
    if (!controller) {
      if (qrStartBtn) qrStartBtn.disabled = false;
      if (qrStopBtn) qrStopBtn.disabled = true;
    }
  })();
});

qrStopBtn?.addEventListener("click", () => {
  stopHardwareSessions();
  if (scanAlertBox) clearNode(scanAlertBox);
});

wedgeInput?.addEventListener("input", () => {
  wedgeInput.removeAttribute("aria-invalid");
  wedgeInput.removeAttribute("aria-describedby");
});

wedgeForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!wedgeInput || !scanAlertBox) return;
  const val = wedgeInput.value;
  if (!val.trim()) {
    wedgeInput.setAttribute("aria-invalid", "true");
    wedgeInput.setAttribute("aria-describedby", "entrance-status-banner");
    renderStatusBanner(
      scanAlertBox,
      "danger",
      "Scan Required",
      "Scan an official QR/NFC ID card before continuing.",
      "entrance-status-banner"
    );
    wedgeInput.focus();
    return;
  }
  wedgeInput.value = "";
  void handleDecodedCard(val, "USB_SCANNER_WEDGE");
});

const initialMode: ScanMode = isWebNfcSupported()
  ? "nfc"
  : isCameraQrSupported()
    ? "qr"
    : "wedge";
selectMode(initialMode, "none");

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopHardwareSessions();
  }
});
window.addEventListener("pagehide", stopHardwareSessions);
window.addEventListener("beforeunload", stopHardwareSessions);
