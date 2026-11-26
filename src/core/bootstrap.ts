import "@fontsource/plus-jakarta-sans/latin-400.css";
import "@fontsource/plus-jakarta-sans/latin-600.css";
import "@fontsource/plus-jakarta-sans/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "../styles/tokens.css";
import "../styles/reset.css";
import "../styles/app.css";

import { attachDisplayMonitor } from "./display/displayAdapter.ts";

/** Initialize base typography, responsive styles, and display telemetry without pulling intake UI code. */
export function initAppShell(): () => void {
  return attachDisplayMonitor();
}
