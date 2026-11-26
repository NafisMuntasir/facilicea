import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PATIENT_SESSION_SCOPE, refreshEphemeralSession, saveEphemeralSession, startIdleMonitor } from "../core/security/sessionStore.ts";
import { clearEntranceCooldownForTests, IutIntakeAdapter, mintSingleUseVerificationProof } from "../services/intake/iutDirectoryAdapter.ts";
import { STAFF_SESSION_SCOPE } from "../services/staff/staffAuthService.ts";
import { startNfcReader } from "../services/intake/nfcReaderEngine.ts";

function mountHtml(relPath: string): void {
  const html = readFileSync(resolve(process.cwd(), relPath), "utf-8");
  const bodyMatch = /<body>([\s\S]*)<\/body>/i.exec(html);
  document.body.innerHTML = bodyMatch?.[1] ?? "";
}

describe("DOM, WAI-ARIA, Hardware Race & Session Lifecycle Integration", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    sessionStorage.clear();
    clearEntranceCooldownForTests();
    window.HTMLElement.prototype.focus = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("supports ArrowRight/ArrowLeft/Home/End roving tabindex, blocks empty USB wedge submit, and cancels racing getUserMedia on tab switch", async () => {
    mountHtml("entrance/index.html");

    const stopTrackSpy = vi.fn();
    let resolveMedia: ((stream: MediaStream) => void) | null = null;
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("navigator", {
      mediaDevices: {
        getUserMedia: vi.fn(
          () =>
            new Promise<MediaStream>((resolve) => {
              resolveMedia = resolve;
            })
        )
      }
    });

    await import("../pages/entranceMain.ts");

    const qrVideo = document.getElementById("qr-video") as HTMLVideoElement;
    qrVideo.play = vi.fn().mockResolvedValue(undefined);
    const tabNfc = document.getElementById("tab-nfc") as HTMLButtonElement;
    const tabQr = document.getElementById("tab-qr") as HTMLButtonElement;
    const tabWedge = document.getElementById("tab-wedge") as HTMLButtonElement;
    const qrStartBtn = document.getElementById("btn-start-qr") as HTMLButtonElement;
    const wedgeForm = document.getElementById("wedge-form") as HTMLFormElement;
    const wedgeInput = document.getElementById("wedge-input") as HTMLInputElement;

    // Smart default selects Camera QR when NFC absent
    expect(tabQr.getAttribute("aria-selected")).toBe("true");
    expect(tabQr.getAttribute("tabindex")).toBe("0");
    expect(tabNfc.getAttribute("tabindex")).toBe("-1");

    // Start async camera request, then immediately switch tabs via keyboard ArrowRight before camera opens
    qrStartBtn.click();
    tabQr.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(tabWedge.getAttribute("aria-selected")).toBe("true");
    expect(tabWedge.getAttribute("tabindex")).toBe("0");

    // Late camera stream resolves AFTER switching away -> must be stopped immediately
    const fireMedia = resolveMedia as ((stream: MediaStream) => void) | null;
    fireMedia?.({
      getTracks: () => [{ stop: stopTrackSpy }]
    } as unknown as MediaStream);
    for (let i = 0; i < 6; i++) await Promise.resolve();
    expect(stopTrackSpy).toHaveBeenCalledTimes(1);

    // Home/End keyboard navigation
    tabWedge.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
    expect(tabNfc.getAttribute("aria-selected")).toBe("true");
    tabNfc.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    expect(tabWedge.getAttribute("aria-selected")).toBe("true");

    // Empty USB wedge form submit renders alert & marks aria-invalid instead of no-op
    wedgeInput.value = "";
    wedgeForm.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    expect(wedgeInput.getAttribute("aria-invalid")).toBe("true");
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("Scan Required");
  });

  it("re-enables staff submit button and shows connection alert when REST login throws", async () => {
    mountHtml("staff-login/index.html");
    vi.stubGlobal("import", {});
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network offline")));

    const authMod = await import("../core/config/apiClient.ts");
    vi.spyOn(authMod, "getRuntimeConfig").mockReturnValue({
      dataMode: "rest",
      apiBaseUrl: "https://clinic.example.test"
    });

    await import("../pages/staffLoginMain.ts");

    const idInput = document.getElementById("staff-identifier") as HTMLInputElement;
    const pwInput = document.getElementById("staff-password") as HTMLInputElement;
    const form = document.getElementById("staff-login-form") as HTMLFormElement;
    const submitBtn = document.getElementById("staff-submit-btn") as HTMLButtonElement;

    idInput.value = "MED-DOC-01";
    pwInput.value = "MedStaff#26";
    form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));

    // Flush microtasks for async submit handler
    for (let i = 0; i < 6; i++) await Promise.resolve();

    expect(submitBtn.disabled).toBe(false);
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("Network offline");
  });

  it("refreshes sessionStorage TTL on user activity instead of expiring mid-shift", () => {
    const scope = "test_idle_scope";
    saveEphemeralSession(scope, { user: "doc" }, 60_000);
    const before = JSON.parse(sessionStorage.getItem(`facilicea_sess_${scope}`)!) as { expiresAtMs: number };

    const onTimeout = vi.fn();
    const stop = startIdleMonitor(scope, onTimeout, 60_000);

    vi.advanceTimersByTime(35_000);
    window.dispatchEvent(new Event("pointerdown"));

    const after = JSON.parse(sessionStorage.getItem(`facilicea_sess_${scope}`)!) as { expiresAtMs: number };
    expect(after.expiresAtMs).toBeGreaterThan(before.expiresAtMs);

    refreshEphemeralSession(scope, 60_000);
    stop();
  });

  it("rejects raw NFC serialNumber UIDs without signed NDEF text records", async () => {
    let readingCb: ((evt: Event) => void) | null = null;
    class MockNdefReader {
      addEventListener(type: string, cb: (evt: Event) => void): void {
        if (type === "reading") readingCb = cb;
      }
      async scan(): Promise<void> {
        // Ready
      }
    }
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("NDEFReader", MockNdefReader);

    const onTag = vi.fn();
    const onError = vi.fn();
    await startNfcReader(onTag, onError);

    const fireReading = readingCb as ((evt: Event) => void) | null;
    fireReading?.({
      serialNumber: "04:A1:BC:99",
      message: { records: [] }
    } as unknown as Event);

    expect(onTag).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(expect.stringContaining("lacks a signed IUT NFC text record"));
  });

  it("persists check-in submissions to /api/v1/queue/checkin", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        data: { queueId: "11111111-1111-1111-1111-111111111111", tokenNumber: "STU-105", issuedAt: "2026-11-26T15:00:00.000Z" },
        message: "Queued successfully."
      })
    });
    vi.stubGlobal("fetch", fetchMock);

    const adapter = new IutIntakeAdapter();
    const proof = await mintSingleUseVerificationProof("220041412", "QR_SCAN");
    const ticket = await adapter.submitCheckIn({
      memberId: "220041412",
      category: "STUDENT",
      channel: "QR_SCAN",
      chiefComplaint: "Fever and headache",
      urgencyLevel: "ROUTINE",
      verificationProof: proof
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/queue/checkin"),
      expect.objectContaining({ method: "POST" })
    );
    expect(ticket.queueId).toBe("11111111-1111-1111-1111-111111111111");
    expect(ticket.tokenNumber).toBe("STU-105");
  });

  it("auto-loads patient token history from shared session without showing login form", async () => {
    mountHtml("patient-tokens/index.html");
    saveEphemeralSession(PATIENT_SESSION_SCOPE, {
      memberId: "220041412",
      fullName: "Imran Hossain",
      category: "STUDENT",
      department: "CSE"
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ ok: true, data: [] })
      })
    );

    await import("../pages/patientTokensMain.ts");
    for (let i = 0; i < 6; i++) await Promise.resolve();

    expect(document.getElementById("patient-tokens-login-card")?.classList.contains("hidden")).toBe(true);
    expect(document.getElementById("patient-tokens-workspace")?.classList.contains("hidden")).toBe(false);
  });

  it("renders direct Queue & Token History button in staff workspace when signed in", async () => {
    mountHtml("staff-login/index.html");
    saveEphemeralSession(STAFF_SESSION_SCOPE, {
      staffId: "MED-DOC-01",
      email: "k.hasan@clinic.iut-dhaka.edu",
      fullName: "Dr. Kamrul Hasan",
      detectedRole: "DOCTOR",
      department: "General & Emergency Medicine",
      assignedStation: "Consultation Room 01",
      shiftWindow: "08:00 - 16:00",
      permittedModules: ["Queue Board"],
      restrictedModules: [],
      authenticatedAtIso: "2026-11-26T10:00:00.000Z"
    });

    await import("../pages/staffLoginMain.ts");

    const queueBtn = document.getElementById("btn-staff-queue-history") as HTMLAnchorElement | null;
    expect(queueBtn).not.toBeNull();
    expect(queueBtn?.getAttribute("href")).toBe("../staff-queue/");
  });
});
