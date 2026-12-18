
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import User from "./models/User.js";
import { getAuthConfig } from "./config/auth.js";
import { createAuthService } from "./services/authService.js";
import createAuthRoutes from "./routes/authRoutes.js";
import createUserRoutes from "./routes/userRoutes.js";
import errorHandler from "./middleware/errorHandler.js";

export const createApp = ({
  UserModel = User,
  config = getAuthConfig(),
  loginLimit = 5
} = {}) => {
  const app = express();
  const authService = createAuthService(UserModel, config);

  app.use(helmet());
  app.use(cors({
    origin: config.clientOrigin,
    credentials: true
  }));
  app.use(express.json({ limit: "10kb" }));
  app.use(express.urlencoded({ extended: true, limit: "10kb" }));
  app.use(cookieParser());

  app.get("/api/v1/health", (_req, res) => {
    res.status(200).json({
      success: true,
      message: "WorkSphere API is running",
      data: {
        status: "healthy",
        environment: process.env.NODE_ENV || "development"
      }
    });
  });

  app.use("/api/v1/auth", createAuthRoutes({
    authService,
    config,
    loginLimit
  }));
  app.use("/api/v1/users", createUserRoutes({ authService, config }));

  app.use((_req, _res, next) => {
    const error = new Error("Route not found");
    error.status = 404;
    error.code = "NOT_FOUND";
    next(error);
  });
  app.use(errorHandler);

  return app;
};

const app = createApp();

export default app;
