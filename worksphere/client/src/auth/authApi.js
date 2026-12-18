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
  VALIDATION_ERROR: "Check the submitted details and try again."
};

const request = async (path, options = {}) => {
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
    request("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials)
    }),
  logout: () => request("/auth/logout", { method: "POST" }),
  me: () => request("/auth/me"),
  createUser: (input) =>
    request("/users", {
      method: "POST",
      body: JSON.stringify(input)
    })
};
