/**
 * Safe DOM element builders and strict QR/NFC/email input sanitization helpers.
 * All DOM updates flow through textContent rather than HTML string parsing.
 */

const ALLOWED_QR_NFC_REGEX = /^IUT:(QR|NFC):(STU|FAC):([A-Z0-9-]{4,20}):V\d+:([A-F0-9]{6,64})$/i;
const BARE_ID_PATTERN = /^([0-9]{6,12}|FAC-[0-9]{3,8}|STU-[0-9]{6,12})$/i;
const INSTITUTIONAL_EMAIL_REGEX = /^[a-z0-9._%+-]{2,64}@iut-dhaka\.edu$/i;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options?: {
    className?: string;
    text?: string;
    attrs?: Record<string, string>;
  },
  ...children: Array<Node | string | null | undefined>
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options?.className) node.className = options.className;
  if (options?.text !== undefined) node.textContent = options.text;
  if (options?.attrs) {
    for (const [k, v] of Object.entries(options.attrs)) {
      node.setAttribute(k, v);
    }
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return node;
}

export function clearNode(node: Element): void {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

export function sanitizeFreeText(raw: string, maxLen = 180): string {
  return raw
    .replace(/[\u0000-\u001F\u007F<>`]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function validateIutEmail(rawEmail: string): { valid: boolean; normalized: string } {
  const normalized = rawEmail.trim().toLowerCase();
  if (!normalized || normalized.length > 120) {
    return { valid: false, normalized: "" };
  }
  return {
    valid: INSTITUTIONAL_EMAIL_REGEX.test(normalized),
    normalized
  };
}

interface ParsedCardScan {
  readonly valid: boolean;
  readonly normalizedMemberId?: string;
  readonly normalizedToken?: string;
  readonly tokenChannel?: "QR" | "NFC";
  readonly cardScheme?: "STRUCTURED_TOKEN";
  readonly reason?: string;
}

export function parseHardwareCardScan(rawScan: string): ParsedCardScan {
  const trimmed = rawScan.trim();
  if (!trimmed || trimmed.length > 160) {
    return { valid: false, reason: "Empty or oversized scan payload rejected." };
  }
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    return { valid: false, reason: "Malformed control characters blocked." };
  }

  if (BARE_ID_PATTERN.test(trimmed)) {
    return {
      valid: false,
      reason:
        "Manual ID typing is disabled to prevent impersonation. Scan a signed ID card (QR/NFC) or verify via Forgot ID."
    };
  }

  const tokenMatch = ALLOWED_QR_NFC_REGEX.exec(trimmed);
  if (tokenMatch && tokenMatch[1] && tokenMatch[3]) {
    const tokenChannel = tokenMatch[1].toUpperCase() === "NFC" ? "NFC" : "QR";
    return {
      valid: true,
      normalizedMemberId: tokenMatch[3].toUpperCase(),
      normalizedToken: trimmed.toUpperCase(),
      tokenChannel,
      cardScheme: "STRUCTURED_TOKEN"
    };
  }

  return {
    valid: false,
    reason: "Unrecognized card token. Use an official signed IUT QR/NFC card or Forgot ID."
  };
}

/** SHA-256 digest via WebCrypto with deterministic UTF-8 fallback for plain HTTP LAN testing */
export async function sha256Hex(value: string): Promise<string> {
  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.subtle) {
    const encoded = new TextEncoder().encode(value);
    const hashBuffer = await globalThis.crypto.subtle.digest("SHA-256", encoded);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return fallbackSha256(value);
}

function fallbackSha256(value: string): string {
  const bytes = Array.from(new TextEncoder().encode(value));
  const rightRotate = (n: number, amount: number): number =>
    (n >>> amount) | (n << (32 - amount));

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = "";
  const words: number[] = [];
  const bitLength = bytes.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;
  const isComposite: Record<number, boolean> = {};

  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      primeCounter++;
    }
  }

  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0x00);
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i] ?? 0;
    words[i >> 2] = (words[i >> 2] ?? 0) | (b << (((3 - i) % 4) * 8));
  }
  words[words.length] = (bitLength / maxWord) | 0;
  words[words.length] = bitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15] ?? 0;
      const w2 = w[i - 2] ?? 0;
      const a = hash[0] ?? 0;
      const e = hash[4] ?? 0;
      const temp1 =
        (hash[7] ?? 0) +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & (hash[5] ?? 0)) ^ (~e & (hash[6] ?? 0))) +
        (k[i] ?? 0) +
        (w[i] =
          i < 16
            ? w[i] ?? 0
            : ((w[i - 16] ?? 0) +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                (w[i - 7] ?? 0) +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & (hash[1] ?? 0)) ^ (a & (hash[2] ?? 0)) ^ ((hash[1] ?? 0) & (hash[2] ?? 0)));

      hash.unshift((temp1 + temp2) | 0);
      hash[4] = ((hash[4] ?? 0) + temp1) | 0;
      hash.pop();
    }
    for (let i = 0; i < 8; i++) {
      hash[i] = ((hash[i] ?? 0) + (oldHash[i] ?? 0)) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = ((hash[i] ?? 0) >> (j * 8)) & 255;
      result += (b < 16 ? "0" : "") + b.toString(16);
    }
  }
  return result;
}
