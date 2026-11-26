import {
  CircleCheck,
  Eye,
  EyeOff,
  HeartPulse,
  KeyRound,
  LogOut,
  ShieldCheck,
  UserCheck
} from "lucide";

type LucideIconTuple = readonly [tag: string, attrs: Record<string, string | number | undefined>][];

export const Icons = {
  Check: CircleCheck as unknown as LucideIconTuple,
  Eye: Eye as unknown as LucideIconTuple,
  EyeOff: EyeOff as unknown as LucideIconTuple,
  HeartPulse: HeartPulse as unknown as LucideIconTuple,
  KeyRound: KeyRound as unknown as LucideIconTuple,
  LogOut: LogOut as unknown as LucideIconTuple,
  ShieldCheck: ShieldCheck as unknown as LucideIconTuple,
  UserCheck: UserCheck as unknown as LucideIconTuple
} as const;

const SVG_NS = "http://www.w3.org/2000/svg";

/** Render a crisp accessible Lucide SVG node safely via DOM APIs (zero innerHTML) */
export function makeIcon(iconDef: LucideIconTuple, size = 18): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.85");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.setAttribute("class", "icon-svg");

  for (const [tag, attrs] of iconDef) {
    const child = document.createElementNS(SVG_NS, tag);
    for (const [key, val] of Object.entries(attrs)) {
      if (val !== undefined) {
        child.setAttribute(key, String(val));
      }
    }
    svg.appendChild(child);
  }
  return svg;
}
