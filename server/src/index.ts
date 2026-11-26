import express from "express";
import cors from "cors";
import queueRoutes from "./routes/queueRoutes.js";

const app = express();
const PORT = parseInt(process.env.PORT ?? "3100", 10);
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? "http://127.0.0.1:5173";

app.use(cors({ origin: CORS_ORIGIN, credentials: true }));
app.use(express.json({ limit: "64kb" }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// API routes
app.use("/api/v1/queue", queueRoutes);

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "facilicea-api", timestamp: new Date().toISOString() });
});

app.listen(PORT, "127.0.0.1", () => {
  console.log(`[Facilicea API] Listening on http://127.0.0.1:${PORT}`);
  console.log(`[Facilicea API] CORS origin: ${CORS_ORIGIN}`);
});
