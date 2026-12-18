import { z } from "zod";

const passwordWithinBcryptLimit = (password) =>
  new TextEncoder().encode(password).length <= 72;

export const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).refine(passwordWithinBcryptLimit, {
    message: "Password must not exceed 72 UTF-8 bytes"
  })
});
