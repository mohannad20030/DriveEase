import "dotenv/config";
import path from "node:path";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import authRoutes from "./auth/authRoutes.js";
import userRoutes from "./users/userRoutes.js";
import { errorHandler } from "./middleware/errorHandler.js";

const corsOrigin = process.env.CORS_ORIGIN ?? "http://localhost:5173";

export const app: Express = express();

app.disable("x-powered-by");
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);
app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Authorization", "Content-Type"],
  })
);
app.use(express.json({ limit: "10kb" }));

app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads")));

app.get("/health", (_req, res) => {
  return res.json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);

app.use((_req, res) => {
  return res.status(404).json({ error: "Route not found." });
});

app.use(errorHandler);