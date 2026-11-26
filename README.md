# Facilicea v2 — Sprint 1 Frontend Prototype

Sprint 1 standalone, hostable frontend for **Facilicea (IUT Campus Medical Center)** built from scratch with zero backend lock-in.

## Implemented Sprint 1 Scope

1. **Isolated Clinical Staff Portal (`/staff-login/`)**
   - Employees enter credentials (`Email` or `Staff ID` + `Password`) with **zero role-selector dropdown**.
   - Credentials automatically detect the employee's true role (`DOCTOR`, `NURSE`, `RECEPTION_STAFF`, `PHARMACIST`, `LAB_TECHNICIAN`, `MEDICAL_ADMIN`).
   - Completely hidden from student/patient navigation (`noindex` + separate entry chunk).
   - Enforces progressive brute-force lockout and 15-minute sliding idle lock.

2. **Reception Patient Entrance Registration (`/entrance/` & `/`)**
   - Automatically selects **NFC Tap** on NFC-enabled Android Chrome tablets or **Camera QR** / **USB Scanner** on Linux/Windows/iOS devices (`lazy-loaded` `jsQR` fallback when native `BarcodeDetector` is unavailable).
   - Enforces signed `IUT:<CHANNEL>:<ROLE>:<ID>:V1:<SIG>` card payloads with channel matching, blocks plain ID impersonation, and mints single-use SHA-256 verification proofs per check-in.
   - Displays uniform **Identity & Contact Details** and **Admission Medical Information** groups and prevents duplicate active queue tokens within a 10-minute cooldown window.

3. **Abstracted "Forgot ID" Fallback (`/forgot-id/`)**
   - Allows students and faculty without physical ID cards to verify via `@iut-dhaka.edu` email + password, strictly isolated from clinic staff accounts.

4. **Cross-OS & Display Adaptation**
   - Responds automatically to phone viewports, old `4:3` monitors (`1024x768`), high zoom (`enlarged` / `high-zoom`), `constrained` low-RAM devices, and coarse touch devices.

## Local Commands (Windows, Linux, macOS)

Requires **Node.js `^20.19.0` or `>=22.12.0`** (matching Vite 8):

```bash
npm install
npm run typecheck
npm test
npm run dev      # Dev server: http://127.0.0.1:5173/
npm run build
npm run preview  # Built app + strict CSP + HTTP 404 handling: http://127.0.0.1:4173/
```

For Android testing over USB cable (`127.0.0.1` secure context unlocks Camera QR & Web NFC):

```bash
adb reverse tcp:4173 tcp:4173
```

## Hosting & Sprint 2 Migration (GitHub Pages / PostgreSQL / Flutter)

- **GitHub Pages (Automatic):** [.github/workflows/ci-deploy.yml](.github/workflows/ci-deploy.yml) runs `npm audit --audit-level=high`, `typecheck`, `test`, computes `VITE_BASE_PATH`, injects production CSP `<meta>` tags, and deploys `dist/` via `actions/deploy-pages@v4`. Enable **Settings -> Pages -> Source: GitHub Actions** after pushing `main`.
- **Optional Absolute SEO (`sitemap.xml` & `canonical`):** Set `VITE_SITE_URL=https://your-domain.example` at build time to emit valid `dist/sitemap.xml` and canonical tags.
- **Full HTTP Security Headers:** Use `vercel.json`, `netlify.toml`, or `public/_headers` (Cloudflare Pages) when deploying outside GitHub Pages; update `connect-src` or proxy `/api/*` on the same origin when switching to `VITE_DATA_MODE=rest`.
- **Swapping to PostgreSQL REST API (Sprint 2):** Set `VITE_DATA_MODE=rest` and `VITE_API_BASE_URL` in `.env` (`mockRecords.ts` & `mockStaffDirectory.ts` are dynamically excluded from REST production builds).
