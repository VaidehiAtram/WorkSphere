import express from "express";
import createUserController from "../controllers/userController.js";
import authenticate from "../middleware/authenticate.js";
import authorizeRoles from "../middleware/authorizeRoles.js";
import validateRequest from "../middleware/validateRequest.js";
import verifyRequestOrigin from "../middleware/verifyRequestOrigin.js";
import {
  adminUserUpdateSchema,
  createUserSchema,
  selfProfileSchema,
  userDirectoryQuerySchema,
  userIdParamsSchema,
  userStatusSchema
} from "../validators/userValidators.js";

const createUserRoutes = ({ authService, userService, config }) => {
  const router = express.Router();
  const controller = createUserController(authService, userService);

  router.get(
    "/",
    authenticate(authService, config),
    validateRequest(userDirectoryQuerySchema, "query"),
    controller.list
  );
  router.get("/me", authenticate(authService, config), controller.getSelf);
  router.patch(
    "/me",
    verifyRequestOrigin(config.clientOrigin),
    authenticate(authService, config),
    validateRequest(selfProfileSchema),
    controller.updateSelf
  );
  router.get(
    "/:id",
    authenticate(authService, config),
    validateRequest(userIdParamsSchema, "params"),
    controller.getById
  );
  router.patch(
    "/:id/status",
    verifyRequestOrigin(config.clientOrigin),
    authenticate(authService, config),
    authorizeRoles("admin"),
    validateRequest(userIdParamsSchema, "params"),
    validateRequest(userStatusSchema),
    controller.setStatus
  );
  router.patch(
    "/:id",
    verifyRequestOrigin(config.clientOrigin),
    authenticate(authService, config),
    authorizeRoles("admin"),
    validateRequest(userIdParamsSchema, "params"),
    validateRequest(adminUserUpdateSchema),
    controller.updateByAdmin
  );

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
