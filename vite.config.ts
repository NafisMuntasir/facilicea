import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const rootDir = dirname(fileURLToPath(import.meta.url));
const siteUrl = (process.env.VITE_SITE_URL ?? "").replace(/\/+$/, "");
const apiBaseUrl = (process.env.VITE_API_BASE_URL ?? "").trim();

function buildConnectSrc(): string {
  if (!apiBaseUrl) return "'self'";
  try {
    const parsed = new URL(apiBaseUrl);
    return `'self' ${parsed.origin}`;
  } catch {
    return "'self'";
  }
}

function productionSecurityAndLinksPlugin(): Plugin {
  const canonicalPaths: Record<string, string> = {
    "/index.html": "/",
    "/entrance/index.html": "/entrance/",
    "/forgot-id/index.html": "/forgot-id/"
  };
  let resolvedBase = "/";
  let isBuildMode = false;

  return {
    name: "facilicea-prod-meta-and-404",
    configResolved(cfg) {
      resolvedBase = cfg.base.endsWith("/") ? cfg.base : `${cfg.base}/`;
      isBuildMode = cfg.command === "build";
    },
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        const posixPath = ctx.path.replace(/\\/g, "/");
        const key = posixPath.startsWith("/") ? posixPath : `/${posixPath}`;
        let updated = html;

        // Normalize root-home link in 404.html so project-subpath hosts (e.g. GitHub Pages) work cleanly
        if (key === "/404.html") {
          updated = updated.replace('href="/"', `href="${resolvedBase}"`);
        }

        // Inject strict CSP meta tag in production builds (covers static hosts like GitHub Pages)
        if (isBuildMode) {
          const connectSrc = buildConnectSrc();
          const cspMeta =
            `default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self' data:; img-src 'self' data: blob:; connect-src ${connectSrc}; object-src 'none'; base-uri 'self'; form-action 'self';`;
          updated = updated.replace(
            "</head>",
            `  <meta http-equiv="Content-Security-Policy" content="${cspMeta}" />\n</head>`
          );
        }

        // Only emit canonical links when an absolute site origin is configured
        const routeSuffix = canonicalPaths[key];
        if (siteUrl && routeSuffix) {
          const absCanonical = `${siteUrl}${routeSuffix}`;
          updated = updated.replace("</head>", `  <link rel="canonical" href="${absCanonical}" />\n</head>`);
        }
        return updated;
      }
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const urlPath = (req.url ?? "/").split("?")[0] ?? "/";
        const knownHtml = new Set([
          "/",
          "/index.html",
          "/entrance",
          "/entrance/",
          "/entrance/index.html",
          "/forgot-id",
          "/forgot-id/",
          "/forgot-id/index.html",
          "/patient-tokens",
          "/patient-tokens/",
          "/patient-tokens/index.html",
          "/staff-login",
          "/staff-login/",
          "/staff-login/index.html",
          "/staff-queue",
          "/staff-queue/",
          "/staff-queue/index.html"
        ]);
        const acceptsHtml = (req.headers.accept ?? "").includes("text/html");
        const looksLikeFile = /\.[a-z0-9]{1,8}$/i.test(urlPath) && !urlPath.endsWith(".html");
        if (acceptsHtml && !looksLikeFile && !knownHtml.has(urlPath)) {
          const notFoundHtml = resolve(rootDir, "dist", "404.html");
          if (existsSync(notFoundHtml)) {
            res.statusCode = 404;
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.end(readFileSync(notFoundHtml, "utf-8"));
            return;
          }
        }
        next();
      });
    },
    closeBundle() {
      if (!isBuildMode || !siteUrl) return;
      const today = new Date().toISOString().slice(0, 10);
      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        `  <url><loc>${siteUrl}/</loc><lastmod>${today}</lastmod><priority>1.0</priority></url>`,
        `  <url><loc>${siteUrl}/entrance/</loc><lastmod>${today}</lastmod><priority>0.9</priority></url>`,
        `  <url><loc>${siteUrl}/forgot-id/</loc><lastmod>${today}</lastmod><priority>0.7</priority></url>`,
        "</urlset>"
      ].join("\n");
      writeFileSync(resolve(rootDir, "dist", "sitemap.xml"), `${xml}\n`, "utf-8");
    }
  };
}

export default defineConfig({
  plugins: [productionSecurityAndLinksPlugin()],
  base: process.env.VITE_BASE_PATH ?? "/",
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    headers: {
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(self), microphone=(), geolocation=()"
    }
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true,
    headers: {
      "Content-Security-Policy": `default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self' data:; img-src 'self' data: blob:; connect-src ${buildConnectSrc()}; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self';`,
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(self), microphone=(), geolocation=()"
    }
  },
  build: {
    target: ["es2019", "chrome80", "firefox75", "safari13.1"],
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: {
        main: resolve(rootDir, "index.html"),
        entrance: resolve(rootDir, "entrance/index.html"),
        forgotId: resolve(rootDir, "forgot-id/index.html"),
        patientTokens: resolve(rootDir, "patient-tokens/index.html"),
        staffLogin: resolve(rootDir, "staff-login/index.html"),
        staffQueue: resolve(rootDir, "staff-queue/index.html"),
        notFound: resolve(rootDir, "404.html")
      }
    }
  }
});
