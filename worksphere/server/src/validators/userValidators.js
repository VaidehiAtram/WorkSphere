import { z } from "zod";

const passwordWithinBcryptLimit = (password) =>
  new TextEncoder().encode(password).length <= 72;

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z
    .string()
    .min(12, "Password must be at least 12 characters")
    .refine(passwordWithinBcryptLimit, {
      message: "Password must not exceed 72 UTF-8 bytes"
    }),
  role: z.enum(["admin", "manager", "employee"])
});
