import express from "express";
import createProjectController from "../controllers/projectController.js";
import authenticate from "../middleware/authenticate.js";
import authorizeRoles from "../middleware/authorizeRoles.js";
import validateRequest from "../middleware/validateRequest.js";
import verifyRequestOrigin from "../middleware/verifyRequestOrigin.js";
import {
  createProjectSchema,
  projectIdParamsSchema,
  projectListQuerySchema,
  projectUpdateStatusSchema,
  updateProjectSchema
} from "../validators/projectValidators.js";

const createProjectRoutes = ({ authService, projectService, config }) => {
  const router = express.Router();
  const controller = createProjectController(projectService);
  const authenticated = authenticate(authService, config);
  const origin = verifyRequestOrigin(config.clientOrigin);

  router.get("/", authenticated, validateRequest(projectListQuerySchema, "query"), controller.list);
  router.get(
    "/:id",
    authenticated,
    validateRequest(projectIdParamsSchema, "params"),
    controller.get
  );
  router.post(
    "/",
    origin,
    authenticated,
    authorizeRoles("admin", "manager"),
    validateRequest(createProjectSchema),
    controller.create
  );
  router.patch(
    "/:id/archive",
    origin,
    authenticated,
    authorizeRoles("admin"),
    validateRequest(projectIdParamsSchema, "params"),
    controller.archive
  );
  router.patch(
    "/:id/status",
    origin,
    authenticated,
    authorizeRoles("admin", "manager"),
    validateRequest(projectIdParamsSchema, "params"),
    validateRequest(projectUpdateStatusSchema),
    controller.updateStatus
  );
  router.patch(
    "/:id",
    origin,
    authenticated,
    authorizeRoles("admin", "manager"),
    validateRequest(projectIdParamsSchema, "params"),
    validateRequest(updateProjectSchema),
    controller.update
  );
  return router;
};

export default createProjectRoutes;
