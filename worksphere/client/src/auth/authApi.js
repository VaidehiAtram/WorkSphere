export const resolveApiBaseUrl = (configuredUrl, isProduction) => {
  if (!configuredUrl) {
    if (isProduction) {
      return null;
    }

    return "http://localhost:5000/api/v1";
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(configuredUrl);
  } catch {
    throw new Error("VITE_API_URL must be an absolute HTTP(S) URL.");
  }

  if (
    !["http:", "https:"].includes(parsedUrl.protocol) ||
    parsedUrl.username ||
    parsedUrl.password ||
    (isProduction && parsedUrl.protocol !== "https:")
  ) {
    throw new Error("VITE_API_URL must use HTTPS in production and must not contain credentials.");
  }

  return configuredUrl.replace(/\/+$/, "");
};

const API_BASE_URL = resolveApiBaseUrl(
  import.meta.env.VITE_API_URL,
  import.meta.env.PROD
);

const SAFE_ERROR_MESSAGES = {
  AUTHENTICATION_REQUIRED: "Your session has ended. Please sign in again.",
  EMAIL_ALREADY_EXISTS: "An account with this email already exists.",
  FORBIDDEN: "Your account does not have permission to do that.",
  INVALID_CREDENTIALS: "The email or password is incorrect. Check your details and try again.",
  INVALID_REQUEST_ORIGIN: "This request could not be verified. Reload the page and try again.",
  LOGIN_RATE_LIMITED: "Too many sign-in attempts. Wait a few minutes and try again.",
  VALIDATION_ERROR: "Check the submitted details and try again.",
  ACTIVE_TEAM_ASSIGNMENT_CONFLICT: "Resolve the affected active team assignments before making this change.",
  ACTIVE_TEAMS_EXIST: "Archive or move active teams before archiving this department.",
  ACTIVE_PROJECTS_EXIST: "Resolve active project assignments before changing this organization record.",
  DEPARTMENT_EXISTS: "A department with this name already exists.",
  INVALID_DEPARTMENT: "Choose an existing active department.",
  INVALID_TEAM_ASSIGNMENT: "Choose active users with the required role in this department.",
  INVALID_PROJECT_DATES: "The due date must be on or after the start date.",
  INVALID_PROJECT_MANAGER: "Choose an active manager in the selected department.",
  INVALID_PROJECT_TEAM: "Choose an active team in the selected department.",
  INVALID_PROJECT: "Choose an active project.",
  INVALID_TASK_ASSIGNEE: "Choose an active employee assigned to the project team.",
  INVALID_TASK_TRANSITION: "That task status transition is not allowed.",
  ACTIVE_TASKS_EXIST: "Complete or cancel outstanding tasks before changing the project.",
  ACTIVE_TASK_ASSIGNMENTS_EXIST: "Resolve outstanding tasks assigned to this employee first.",
  BLOCKED_REASON_REQUIRED: "Add a reason before marking a task blocked.",
  LAST_ACTIVE_ADMIN: "At least one other active administrator must remain.",
  SELF_DEACTIVATION: "You cannot deactivate your own account.",
  TEAM_ASSIGNMENT_CONFLICT: "Resolve the user's current team membership before assigning them as manager.",
  TEAM_EXISTS: "An active team with this name already exists in this department.",
  TEAM_MEMBER_EXISTS: "This user is already a member of the team.",
  TRANSACTION_REQUIRED: "This change requires MongoDB transaction support; contact your administrator."
};

export const apiRequest = async (path, options = {}) => {
  if (!API_BASE_URL) {
    throw new Error("VITE_API_URL must be configured for production.");
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      credentials: "include",
      headers: {
        ...(options.body ? { "content-type": "application/json" } : {}),
        ...options.headers
      }
    });
  } catch {
    throw new Error("Unable to reach WorkSphere. Check your connection and try again.");
  }

  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error("The server returned an invalid response.");
  }

  if (!response.ok || body.success !== true) {
    const error = new Error(
      SAFE_ERROR_MESSAGES[body.error?.code] ||
        "We could not complete that request. Please try again."
    );
    error.status = response.status;
    throw error;
  }

  return body.data;
};

export const authApi = {
  login: (credentials) =>
    apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials)
    }),
  logout: () => apiRequest("/auth/logout", { method: "POST" }),
  me: () => apiRequest("/auth/me"),
  createUser: (input) =>
    apiRequest("/users", {
      method: "POST",
      body: JSON.stringify(input)
    })
};
