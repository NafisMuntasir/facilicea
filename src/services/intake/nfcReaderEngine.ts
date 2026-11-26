/**
 * Web NFC Hardware Adapter (for Android Chrome tablets at clinic reception).
 * Detects hardware/browser capability gracefully and exits cleanly when unsupported.
 */

export interface NfcSessionController {
  stop: () => void;
}

interface NdefReadingEventLike extends Event {
  serialNumber?: string;
  message?: {
    records: ReadonlyArray<{
      recordType: string;
      data?: DataView;
      encoding?: string;
    }>;
  };
}

interface NdefReaderLike {
  scan: (options?: { signal?: AbortSignal }) => Promise<void>;
  addEventListener: (type: string, listener: (evt: Event) => void) => void;
}

export function isWebNfcSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext !== false &&
    "NDEFReader" in window
  );
}

export async function startNfcReader(
  onTagRead: (payload: string) => void,
  onError: (msg: string) => void
): Promise<NfcSessionController | null> {
  if (typeof window !== "undefined" && window.isSecureContext === false) {
    onError("Web NFC requires HTTPS or localhost on Android Chrome. Use USB Scanner or Forgot ID over plain HTTP.");
    return null;
  }
  if (!isWebNfcSupported()) {
    onError(
      "Web NFC works on Android Chrome over HTTPS or localhost. On Linux, Windows, or iOS, use Camera QR, USB Scanner, or Forgot ID."
    );
    return null;
  }

  const controller = new AbortController();
  try {
    const winWithNfc = window as unknown as { NDEFReader: new () => NdefReaderLike };
    const reader = new winWithNfc.NDEFReader();

    reader.addEventListener("reading", (evt: Event) => {
      const nfcEvt = evt as NdefReadingEventLike;
      const records = nfcEvt.message?.records ?? [];
      if (records.length > 0) {
        for (const rec of records) {
          if (rec.recordType === "text" && rec.data) {
            const text = new TextDecoder(rec.encoding ?? "utf-8").decode(rec.data).trim();
            if (text) {
              controller.abort();
              onTagRead(text);
              return;
            }
          }
        }
      }
      controller.abort();
      onError("ID card lacks a signed IUT NFC text record. Switch to Camera QR or Forgot ID.");
    });

    reader.addEventListener("readingerror", () => {
      onError("Could not read NFC tag clearly. Hold the IUT ID card steady against the back of the tablet.");
    });

    await reader.scan({ signal: controller.signal });
    return {
      stop: () => controller.abort()
    };
  } catch (err) {
    controller.abort();
    const message =
      err instanceof Error && err.name === "NotAllowedError"
        ? "NFC permission denied on this device."
        : "NFC reader could not start. Switch to Camera QR or IUT Mail Forgot ID.";
    onError(message);
    return null;
  }
}
