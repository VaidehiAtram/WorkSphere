import express from "express";
import { rateLimit } from "express-rate-limit";
import createAuthController from "../controllers/authController.js";
import authenticate from "../middleware/authenticate.js";
import validateRequest from "../middleware/validateRequest.js";
import verifyRequestOrigin from "../middleware/verifyRequestOrigin.js";
import { loginSchema } from "../validators/authValidators.js";

const createAuthRoutes = ({ authService, config, loginLimit }) => {
  const router = express.Router();
  const controller = createAuthController(authService, config);
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: loginLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: { code: "LOGIN_RATE_LIMITED", message: "Too many login attempts" }
    }
  });

  router.post(
    "/login",
    verifyRequestOrigin(config.clientOrigin),
    loginLimiter,
    validateRequest(loginSchema),
    controller.login
  );
  router.post("/logout", verifyRequestOrigin(config.clientOrigin), controller.logout);
  router.get("/me", authenticate(authService, config), controller.me);

  return router;
};

export default createAuthRoutes;
