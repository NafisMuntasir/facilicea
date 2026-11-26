/**
 * Automatic Display, Aspect Ratio, Zoom & Performance Profile Detector.
 * Sets active CSS root attributes (data-viewport, data-aspect, data-zoom-tier, data-perf)
 * while relying natively on CSS media queries for pointer modality and reduced motion.
 */

interface DisplayTelemetry {
  readonly width: number;
  readonly height: number;
  readonly aspectRatio: number;
  readonly dpr: number;
  readonly deviceClass: "phone" | "tablet" | "laptop" | "desktop" | "ultrawide";
  readonly aspectClass: "portrait" | "square-4-3" | "widescreen" | "ultrawide";
  readonly zoomTier: "standard" | "enlarged" | "high-zoom";
  readonly perfProfile: "standard" | "constrained";
}

export function computeDisplayTelemetry(win: Window = window): DisplayTelemetry {
  const width = Math.max(240, win.innerWidth || 1024);
  const height = Math.max(240, win.innerHeight || 768);
  const aspectRatio = Number((width / height).toFixed(2));
  const dpr = Number((win.devicePixelRatio || 1).toFixed(2));

  let deviceClass: DisplayTelemetry["deviceClass"] = "desktop";
  if (width < 600) deviceClass = "phone";
  else if (width < 1024) deviceClass = "tablet";
  else if (width < 1366) deviceClass = "laptop";
  else if (width >= 1920 && aspectRatio >= 2.0) deviceClass = "ultrawide";

  let aspectClass: DisplayTelemetry["aspectClass"] = "widescreen";
  if (aspectRatio < 0.95) aspectClass = "portrait";
  else if (aspectRatio <= 1.45) aspectClass = "square-4-3";
  else if (aspectRatio >= 2.1) aspectClass = "ultrawide";

  const outerW = win.outerWidth || 0;
  const availW = win.screen?.availWidth || outerW;
  const pinchScale = win.visualViewport?.scale ?? 1;
  const isNearMaximized = availW > 0 ? outerW >= availW * 0.85 : true;
  const estZoom = outerW >= width && width >= 600 && isNearMaximized ? outerW / width : 1;

  let zoomTier: DisplayTelemetry["zoomTier"] = "standard";
  if (pinchScale >= 1.7 || (estZoom >= 1.7 && dpr >= 1.5)) {
    zoomTier = "high-zoom";
  } else if (pinchScale >= 1.3 || (estZoom >= 1.3 && dpr >= 1.25)) {
    zoomTier = "enlarged";
  }

  const navAny = win.navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  const lowRam = typeof navAny?.deviceMemory === "number" && navAny.deviceMemory <= 2;
  const saveData = Boolean(navAny?.connection?.saveData);
  const perfProfile: DisplayTelemetry["perfProfile"] = lowRam || saveData ? "constrained" : "standard";

  return {
    width,
    height,
    aspectRatio,
    dpr,
    deviceClass,
    aspectClass,
    zoomTier,
    perfProfile
  };
}

export function applyDisplayAttributes(telemetry: DisplayTelemetry, doc: Document = document): void {
  const root = doc.documentElement;
  root.setAttribute("data-viewport", telemetry.deviceClass);
  root.setAttribute("data-aspect", telemetry.aspectClass);
  root.setAttribute("data-zoom-tier", telemetry.zoomTier);
  root.setAttribute("data-perf", telemetry.perfProfile);
}

export function attachDisplayMonitor(
  onUpdate?: (telemetry: DisplayTelemetry) => void,
  win: Window = window
): () => void {
  const sync = (): void => {
    const t = computeDisplayTelemetry(win);
    applyDisplayAttributes(t, win.document);
    if (onUpdate) onUpdate(t);
  };

  sync();

  let rafPending = false;
  const scheduleSync = (): void => {
    if (rafPending) return;
    rafPending = true;
    win.requestAnimationFrame(() => {
      rafPending = false;
      sync();
    });
  };

  win.addEventListener("resize", scheduleSync, { passive: true });
  win.addEventListener("orientationchange", scheduleSync, { passive: true });

  return () => {
    win.removeEventListener("resize", scheduleSync);
    win.removeEventListener("orientationchange", scheduleSync);
  };
}
