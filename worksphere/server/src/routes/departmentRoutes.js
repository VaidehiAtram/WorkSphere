import express from "express";
import createDepartmentController from "../controllers/departmentController.js";
import authenticate from "../middleware/authenticate.js";
import authorizeRoles from "../middleware/authorizeRoles.js";
import validateRequest from "../middleware/validateRequest.js";
import verifyRequestOrigin from "../middleware/verifyRequestOrigin.js";
import {
  createDepartmentSchema,
  departmentIdParamsSchema,
  departmentListQuerySchema,
  updateDepartmentSchema
} from "../validators/departmentValidators.js";

const createDepartmentRoutes = ({ authService, departmentService, config }) => {
  const router = express.Router();
  const controller = createDepartmentController(departmentService);
  const admin = authorizeRoles("admin");
  const authenticated = authenticate(authService, config);
  const origin = verifyRequestOrigin(config.clientOrigin);

  router.get("/", authenticated, validateRequest(departmentListQuerySchema, "query"), controller.list);
  router.get(
    "/:id",
    authenticated,
    validateRequest(departmentIdParamsSchema, "params"),
    controller.get
  );
  router.post(
    "/",
    origin,
    authenticated,
    admin,
    validateRequest(createDepartmentSchema),
    controller.create
  );
  router.patch(
    "/:id/archive",
    origin,
    authenticated,
    admin,
    validateRequest(departmentIdParamsSchema, "params"),
    controller.archive
  );
  router.patch(
    "/:id",
    origin,
    authenticated,
    admin,
    validateRequest(departmentIdParamsSchema, "params"),
    validateRequest(updateDepartmentSchema),
    controller.update
  );

  return router;
};

export default createDepartmentRoutes;
