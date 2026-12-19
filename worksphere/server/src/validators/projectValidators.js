import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid identifier");
const status = z.enum(["planned", "active", "on_hold", "completed", "cancelled"]);
const priority = z.enum(["low", "medium", "high", "critical"]);
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}, "Use a valid YYYY-MM-DD date").transform((value) => new Date(`${value}T00:00:00.000Z`));

const validateDateRange = (value) =>
  !value.startDate || !value.dueDate || value.startDate <= value.dueDate;

export const projectIdParamsSchema = z.object({ id: objectId }).strict();
export const projectListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(100).optional(),
  status: status.optional(),
  priority: priority.optional(),
  departmentId: objectId.optional(),
  teamId: objectId.optional(),
  managerId: objectId.optional(),
  isActive: z.enum(["active", "archived"]).optional()
}).strict();

export const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  departmentId: objectId,
  teamId: objectId,
  managerId: objectId.optional(),
  status: status.optional(),
  priority: priority.optional(),
  startDate: dateOnly.optional(),
  dueDate: dateOnly.optional()
}).strict().refine(validateDateRange, {
  path: ["dueDate"],
  message: "Due date must be on or after the start date"
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  departmentId: objectId.optional(),
  teamId: objectId.optional(),
  managerId: objectId.optional(),
  priority: priority.optional(),
  startDate: dateOnly.nullable().optional(),
  dueDate: dateOnly.nullable().optional()
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: "At least one project field is required"
});

export const projectUpdateStatusSchema = z.object({ status }).strict();

export const validateEffectiveProjectDates = (changes, project) => {
  const startDate = Object.hasOwn(changes, "startDate") ? changes.startDate : project.startDate;
  const dueDate = Object.hasOwn(changes, "dueDate") ? changes.dueDate : project.dueDate;
  return validateDateRange({ startDate, dueDate });
};
