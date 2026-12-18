import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid identifier");

export const departmentIdParamsSchema = z.object({ id: objectId }).strict();

export const departmentListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(100).optional(),
  status: z.enum(["active", "inactive"]).optional()
}).strict();

const departmentFields = {
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000)
};

export const createDepartmentSchema = z.object({
  name: departmentFields.name,
  description: departmentFields.description.optional()
}).strict();

export const updateDepartmentSchema = z.object({
  ...Object.fromEntries(
    Object.entries(departmentFields).map(([field, schema]) => [field, schema.optional()])
  ),
  isActive: z.boolean().optional()
}).strict().refine(
  (value) => Object.keys(value).length > 0,
  "At least one department field is required"
);
