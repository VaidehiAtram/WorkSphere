import "dotenv/config";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { getAuthConfig } from "../src/config/auth.js";
import connectDB from "../src/config/database.js";
import User from "../src/models/User.js";
import { createAuthService } from "../src/services/authService.js";

const bootstrapSchema = z.object({
  ADMIN_NAME: z.string().trim().min(2).max(100),
  ADMIN_EMAIL: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  ADMIN_PASSWORD: z
    .string()
    .min(12)
    .refine((password) => new TextEncoder().encode(password).length <= 72)
});

export const bootstrapAdmin = async (env = process.env) => {
  const config = getAuthConfig(env);
  const bootstrap = bootstrapSchema.safeParse(env);

  if (!bootstrap.success) {
    const details = bootstrap.error.issues
      .map(({ path, message }) => `${path.join(".")}: ${message}`)
      .join("; ");
    throw new Error(`Invalid initial admin configuration: ${details}`);
  }

  if (!env.MONGO_URI) {
    throw new Error("MONGO_URI is required to bootstrap the initial admin");
  }

  await connectDB();

  try {
    if (await User.exists({ role: "admin" })) {
      throw new Error("An admin account already exists; bootstrap will not modify it");
    }

    const authService = createAuthService(User, config);
    await authService.createUser(
      {
        name: bootstrap.data.ADMIN_NAME,
        email: bootstrap.data.ADMIN_EMAIL,
        password: bootstrap.data.ADMIN_PASSWORD,
        role: "admin"
      },
      null
    );

    console.log("Initial admin account created.");
  } finally {
    await User.db.close();
  }
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  bootstrapAdmin().catch((error) => {
    console.error(`Admin bootstrap failed: ${error.message}`);
    process.exitCode = 1;
  });
}
