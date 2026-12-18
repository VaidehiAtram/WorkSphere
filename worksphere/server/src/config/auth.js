import { z } from "zod";

const authEnvironmentSchema = z.object({
  JWT_SECRET: z
    .string()
    .regex(/^[a-fA-F0-9]{64}$/, "JWT_SECRET must be 32 cryptographically random bytes encoded as hex"),
  CLIENT_URL: z.string().url().default("http://localhost:5173"),
  NODE_ENV: z.enum(["development", "test", "production"])
});

export const getAuthConfig = (env = process.env) => {
  const parsed = authEnvironmentSchema.safeParse(env);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map(({ path, message }) => `${path.join(".")}: ${message}`)
      .join("; ");
    throw new Error(`Invalid authentication configuration: ${details}`);
  }

  const clientUrl = new URL(parsed.data.CLIENT_URL);
  if (
    clientUrl.username ||
    clientUrl.password ||
    clientUrl.pathname !== "/" ||
    clientUrl.search ||
    clientUrl.hash
  ) {
    throw new Error("CLIENT_URL must contain only the frontend origin");
  }

  return {
    jwtSecret: parsed.data.JWT_SECRET,
    jwtExpiresIn: "1h",
    clientOrigin: clientUrl.origin,
    cookieName: "worksphere_token",
    cookieMaxAge: 60 * 60 * 1000,
    cookieSecure: parsed.data.NODE_ENV === "production"
  };
};

export const getAuthCookieOptions = (config) => ({
  httpOnly: true,
  secure: config.cookieSecure,
  sameSite: "lax",
  path: "/",
  maxAge: config.cookieMaxAge
});

export const getClearAuthCookieOptions = (config) => ({
  httpOnly: true,
  secure: config.cookieSecure,
  sameSite: "lax",
  path: "/"
});
