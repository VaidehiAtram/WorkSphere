import { z } from "zod";

const withinBcryptLimit = (value) => new TextEncoder().encode(value).length <= 72;

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid work email address").max(254),
  password: z
    .string()
    .min(1, "Enter your password")
    .refine(withinBcryptLimit, "Password exceeds the supported length")
});

export const createUserSchema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(100),
  email: z.string().trim().email("Enter a valid work email address").max(254),
  password: z
    .string()
    .min(12, "Use at least 12 characters")
    .refine(withinBcryptLimit, "Password must not exceed 72 UTF-8 bytes"),
  role: z.enum(["admin", "manager", "employee"]),
  departmentId: z.string().regex(/^[a-f\d]{24}$/i).optional()
});
