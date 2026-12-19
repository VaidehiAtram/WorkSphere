
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import User from "./models/User.js";
import Department from "./models/Department.js";
import Team from "./models/Team.js";
import Project from "./models/Project.js";
import Task from "./models/Task.js";
import { getAuthConfig } from "./config/auth.js";
import { createAuthService } from "./services/authService.js";
import createUserService from "./services/userService.js";
import createAuthRoutes from "./routes/authRoutes.js";
import createUserRoutes from "./routes/userRoutes.js";
import createDepartmentRoutes from "./routes/departmentRoutes.js";
import createTeamRoutes from "./routes/teamRoutes.js";
import createProjectRoutes from "./routes/projectRoutes.js";
import createTaskRoutes from "./routes/taskRoutes.js";
import createDashboardRoutes from "./routes/dashboardRoutes.js";
import createDepartmentService from "./services/departmentService.js";
import createTeamService from "./services/teamService.js";
import createProjectService from "./services/projectService.js";
import createTaskService from "./services/taskService.js";
import createDashboardService from "./services/dashboardService.js";
import errorHandler from "./middleware/errorHandler.js";

export const createApp = ({
  UserModel = User,
  DepartmentModel = Department,
  TeamModel = Team,
  ProjectModel = Project,
  TaskModel = Task,
  config = getAuthConfig(),
  loginLimit = 5
} = {}) => {
  const app = express();
  const authService = createAuthService(UserModel, config, DepartmentModel);
  const userService = createUserService({ UserModel, TeamModel, DepartmentModel, ProjectModel, TaskModel });
  const departmentService = createDepartmentService({ DepartmentModel, TeamModel, ProjectModel });
  const teamService = createTeamService({ TeamModel, DepartmentModel, UserModel, ProjectModel, TaskModel });
  const projectService = createProjectService({ ProjectModel, DepartmentModel, TeamModel, UserModel, TaskModel });
  const taskService = createTaskService({ TaskModel, ProjectModel, TeamModel, UserModel });
  const dashboardService = createDashboardService({
    UserModel,
    DepartmentModel,
    TeamModel,
    ProjectModel,
    TaskModel
  });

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
  app.use("/api/v1/users", createUserRoutes({ authService, userService, config }));
  app.use(
    "/api/v1/departments",
    createDepartmentRoutes({ authService, departmentService, config })
  );
  app.use("/api/v1/teams", createTeamRoutes({ authService, teamService, config }));
  app.use("/api/v1/projects", createProjectRoutes({ authService, projectService, config }));
  app.use("/api/v1/tasks", createTaskRoutes({ authService, taskService, config }));
  app.use("/api/v1/dashboard", createDashboardRoutes({ authService, dashboardService, config }));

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
