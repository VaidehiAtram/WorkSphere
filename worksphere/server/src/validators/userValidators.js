import { z } from "zod";

const passwordWithinBcryptLimit = (password) =>
  new TextEncoder().encode(password).length <= 72;
const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid identifier");

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z
    .string()
    .min(12, "Password must be at least 12 characters")
    .refine(passwordWithinBcryptLimit, {
      message: "Password must not exceed 72 UTF-8 bytes"
    }),
    role: z.enum(["admin", "manager", "employee"]),
    departmentId: objectId.optional()
}).strict();

export const userIdParamsSchema = z.object({ id: objectId }).strict();

export const userDirectoryQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    search: z.string().trim().max(100).optional(),
    role: z.enum(["admin", "manager", "employee"]).optional(),
    status: z.enum(["active", "inactive"]).optional(),
    departmentId: objectId.optional()
}).strict();

const profileFields = {
    name: z.string().trim().min(2).max(100).optional(),
    email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()).optional()
};

export const selfProfileSchema = z.object(profileFields).strict().refine(
    (value) => Object.keys(value).length > 0,
    "At least one profile field is required"
);

export const adminUserUpdateSchema = z.object({
    ...profileFields,
    role: z.enum(["admin", "manager", "employee"]).optional(),
    departmentId: objectId.nullable().optional()
}).strict().refine(
    (value) => Object.keys(value).length > 0,
    "At least one user field is required"
);

export const userStatusSchema = z.object({
    isActive: z.boolean()
}).strict();
