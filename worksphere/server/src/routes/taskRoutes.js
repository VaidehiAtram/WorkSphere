import express from "express";
import createTaskController from "../controllers/taskController.js";
import authenticate from "../middleware/authenticate.js";
import authorizeRoles from "../middleware/authorizeRoles.js";
import validateRequest from "../middleware/validateRequest.js";
import verifyRequestOrigin from "../middleware/verifyRequestOrigin.js";
import {
  createTaskSchema,
  taskAssignmentSchema,
  taskIdParamsSchema,
  taskListQuerySchema,
  taskStatusSchema,
  updateTaskSchema
} from "../validators/taskValidators.js";

const createTaskRoutes = ({ authService, taskService, config }) => {
  const router = express.Router();
  const controller = createTaskController(taskService);
  const authenticated = authenticate(authService, config);
  const origin = verifyRequestOrigin(config.clientOrigin);
  const writers = authorizeRoles("admin", "manager");

  router.get("/", authenticated, validateRequest(taskListQuerySchema, "query"), controller.list);
  router.get("/my", authenticated, validateRequest(taskListQuerySchema, "query"), controller.mine);
  router.get("/:id", authenticated, validateRequest(taskIdParamsSchema, "params"), controller.get);
  router.post(
    "/", origin, authenticated, writers, validateRequest(createTaskSchema), controller.create
  );
  router.patch(
    "/:id/assignment", origin, authenticated, writers,
    validateRequest(taskIdParamsSchema, "params"),
    validateRequest(taskAssignmentSchema),
    controller.assign
  );
  router.patch(
    "/:id/status", origin, authenticated,
    validateRequest(taskIdParamsSchema, "params"),
    validateRequest(taskStatusSchema),
    controller.updateStatus
  );
  router.patch(
    "/:id/archive", origin, authenticated, writers,
    validateRequest(taskIdParamsSchema, "params"),
    controller.archive
  );
  router.patch(
    "/:id", origin, authenticated, writers,
    validateRequest(taskIdParamsSchema, "params"),
    validateRequest(updateTaskSchema),
    controller.update
  );
  return router;
};

export default createTaskRoutes;
