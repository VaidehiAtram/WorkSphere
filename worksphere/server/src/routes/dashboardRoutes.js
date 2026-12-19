import express from "express";
import createDashboardController from "../controllers/dashboardController.js";
import authenticate from "../middleware/authenticate.js";

const createDashboardRoutes = ({ authService, dashboardService, config }) => {
  const router = express.Router();
  router.get("/", authenticate(authService, config), createDashboardController(dashboardService).get);
  return router;
};

export default createDashboardRoutes;
