
import express from "express";
import cors from "cors";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json({ limit: '50mb' }));

  // In-memory store for demo purposes
  const syncStore: Record<string, any> = {};

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", message: "MDRO Sync API is active" });
  });

  app.post("/sync", (req, res) => {
    console.log("Received data:", req.body);
    res.status(200).json({
      success: true,
      message: "Sync received successfully",
      data: req.body
    });
  });

  app.get("/api/status", (req, res) => {
    res.json({ status: "MDRO Sync API Running" });
  });

  // Push data to sync store
  app.post("/api/sync/push", (req, res) => {
    const { id, data } = req.body;
    if (!id || !data) {
      return res.status(400).json({ error: "Missing id or data" });
    }
    syncStore[id] = {
      data,
      timestamp: new Date().toISOString()
    };
    res.json({ success: true, message: "Data pushed to sync vault" });
  });

  // Pull data from sync store
  app.get("/api/sync/pull/:id", (req, res) => {
    const { id } = req.params;
    const record = syncStore[id];
    if (!record) {
      return res.status(404).json({ error: "Sync record not found" });
    }
    res.json(record);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Serve static files in production
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
