import express from "express";
import createTeamController from "../controllers/teamController.js";
import authenticate from "../middleware/authenticate.js";
import authorizeRoles from "../middleware/authorizeRoles.js";
import validateRequest from "../middleware/validateRequest.js";
import verifyRequestOrigin from "../middleware/verifyRequestOrigin.js";
import {
  addTeamMemberSchema,
  createTeamSchema,
  setTeamManagerSchema,
  teamIdParamsSchema,
  teamListQuerySchema,
  teamMemberParamsSchema,
  updateTeamSchema
} from "../validators/teamValidators.js";

const createTeamRoutes = ({ authService, teamService, config }) => {
  const router = express.Router();
  const controller = createTeamController(teamService);
  const admin = authorizeRoles("admin");
  const authenticated = authenticate(authService, config);
  const origin = verifyRequestOrigin(config.clientOrigin);

  router.get("/", authenticated, validateRequest(teamListQuerySchema, "query"), controller.list);
  router.get(
    "/:id",
    authenticated,
    validateRequest(teamIdParamsSchema, "params"),
    controller.get
  );
  router.post(
    "/",
    origin,
    authenticated,
    admin,
    validateRequest(createTeamSchema),
    controller.create
  );
  router.patch(
    "/:id/archive",
    origin,
    authenticated,
    admin,
    validateRequest(teamIdParamsSchema, "params"),
    controller.archive
  );
  router.put(
    "/:id/manager",
    origin,
    authenticated,
    admin,
    validateRequest(teamIdParamsSchema, "params"),
    validateRequest(setTeamManagerSchema),
    controller.setManager
  );
  router.post(
    "/:id/members",
    origin,
    authenticated,
    admin,
    validateRequest(teamIdParamsSchema, "params"),
    validateRequest(addTeamMemberSchema),
    controller.addMember
  );
  router.delete(
    "/:id/members/:userId",
    origin,
    authenticated,
    admin,
    validateRequest(teamMemberParamsSchema, "params"),
    controller.removeMember
  );
  router.patch(
    "/:id",
    origin,
    authenticated,
    admin,
    validateRequest(teamIdParamsSchema, "params"),
    validateRequest(updateTeamSchema),
    controller.update
  );

  return router;
};

export default createTeamRoutes;
