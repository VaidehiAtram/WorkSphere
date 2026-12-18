import express from "express";
import createUserController from "../controllers/userController.js";
import authenticate from "../middleware/authenticate.js";
import authorizeRoles from "../middleware/authorizeRoles.js";
import validateRequest from "../middleware/validateRequest.js";
import verifyRequestOrigin from "../middleware/verifyRequestOrigin.js";
import { createUserSchema } from "../validators/userValidators.js";

const createUserRoutes = ({ authService, config }) => {
  const router = express.Router();
  const controller = createUserController(authService);

  router.post(
    "/",
    verifyRequestOrigin(config.clientOrigin),
    authenticate(authService, config),
    authorizeRoles("admin"),
    validateRequest(createUserSchema),
    controller.create
  );

  return router;
};

export default createUserRoutes;
