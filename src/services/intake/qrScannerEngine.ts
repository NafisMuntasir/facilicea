/**
 * Dual-engine Camera QR Decoder:
 * 1) Uses native BarcodeDetector when available for low CPU on Android tablets.
 * 2) Lazily imports jsQR only when BarcodeDetector is unavailable or unsupported (Linux/Firefox/Safari),
 *    keeping jsQR completely out of initial reception page JS execution when not scanning QR.
 */

export interface QrCameraController {
  stop: () => void;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

type JsQrFn = typeof import("jsqr").default;

export function isCameraQrSupported(): boolean {
  return Boolean(
    typeof window !== "undefined" &&
      window.isSecureContext !== false &&
      typeof navigator !== "undefined" &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === "function"
  );
}

export async function startCameraQrScanner(
  videoEl: HTMLVideoElement,
  onDecoded: (rawText: string) => void,
  onError: (msg: string) => void
): Promise<QrCameraController | null> {
  if (typeof window !== "undefined" && window.isSecureContext === false) {
    onError("Camera QR requires HTTPS or localhost. Over plain HTTP LAN, switch to USB Scanner or Forgot ID.");
    return null;
  }
  if (!isCameraQrSupported()) {
    onError("Camera access is unavailable in this browser context. Use a USB scanner or IUT Mail Forgot-ID.");
    return null;
  }

  let stream: MediaStream | null = null;
  let stopped = false;
  let rafId = 0;
  let jsQrDecoder: JsQrFn | null = null;

  const stop = (): void => {
    stopped = true;
    if (rafId) cancelAnimationFrame(rafId);
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      stream = null;
    }
    videoEl.srcObject = null;
  };

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 640 },
        height: { ideal: 480 }
      },
      audio: false
    });
    if (stopped) {
      stop();
      return null;
    }

    videoEl.srcObject = stream;
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.setAttribute("playsinline", "true");
    videoEl.setAttribute("webkit-playsinline", "true");
    await videoEl.play();

    const winWithDetector = window as Window & {
      BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
    };
    let nativeDetector: BarcodeDetectorLike | null = null;
    if (typeof winWithDetector.BarcodeDetector === "function") {
      try {
        nativeDetector = new winWithDetector.BarcodeDetector({ formats: ["qr_code"] });
      } catch {
        nativeDetector = null;
      }
    }

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let lastCheckMs = 0;

    const tick = async (ts: number): Promise<void> => {
      if (stopped) return;
      if (ts - lastCheckMs >= 160 && videoEl.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        lastCheckMs = ts;
        if (nativeDetector) {
          try {
            const found = await nativeDetector.detect(videoEl);
            const value = found[0]?.rawValue?.trim();
            if (value) {
              stop();
              onDecoded(value);
              return;
            }
          } catch {
            nativeDetector = null;
          }
        }
        if (!nativeDetector && ctx && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
          try {
            if (!jsQrDecoder) {
              const mod = await import("jsqr");
              jsQrDecoder = mod.default;
            }
            if (stopped) return;
            const scale = Math.min(1, 480 / Math.max(videoEl.videoWidth, videoEl.videoHeight));
            canvas.width = Math.max(1, Math.round(videoEl.videoWidth * scale));
            canvas.height = Math.max(1, Math.round(videoEl.videoHeight * scale));
            ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const result = jsQrDecoder(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: "dontInvert"
            });
            if (result && result.data.trim()) {
              stop();
              onDecoded(result.data.trim());
              return;
            }
          } catch {
            // Keep scanning frames cleanly
          }
        }
      }
      rafId = requestAnimationFrame((nextTs) => {
        void tick(nextTs);
      });
    };

    rafId = requestAnimationFrame((nextTs) => {
      void tick(nextTs);
    });
    return { stop };
  } catch (err) {
    stop();
    const errName = err instanceof Error ? err.name : "";
    let message = "Unable to initialize reception camera. Use USB QR scanner or Forgot ID fallback.";
    if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
      message = "Camera permission denied. Allow camera access or use Forgot ID with IUT Mail.";
    } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
      message = "No camera detected on this device. Switch to USB Scanner or Forgot ID.";
    } else if (errName === "NotReadableError" || errName === "AbortError") {
      message = "Camera is in use by another app or locked by OS permissions. Close the other app or use USB Scanner.";
    }
    onError(message);
    return null;
  }
}
