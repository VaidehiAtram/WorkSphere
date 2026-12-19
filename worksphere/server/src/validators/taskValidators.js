import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid identifier");
const status = z.enum(["todo", "in_progress", "in_review", "blocked", "done", "cancelled"]);
const priority = z.enum(["low", "medium", "high", "critical"]);
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}, "Use a valid YYYY-MM-DD date").transform((value) => new Date(`${value}T00:00:00.000Z`));

export const taskIdParamsSchema = z.object({ id: objectId }).strict();
export const taskListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(100).optional(),
  status: status.optional(),
  priority: priority.optional(),
  projectId: objectId.optional(),
  assigneeId: objectId.optional(),
  overdue: z.enum(["true", "false"]).optional()
}).strict();
export const createTaskSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(4000).optional(),
  projectId: objectId,
  assigneeId: objectId,
  priority: priority.optional(),
  dueDate: dateOnly.optional()
}).strict();
export const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(4000).optional(),
  priority: priority.optional(),
  dueDate: dateOnly.nullable().optional()
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: "At least one task field is required"
});
export const taskAssignmentSchema = z.object({ assigneeId: objectId }).strict();
export const taskStatusSchema = z.object({
  status,
  blockedReason: z.string().trim().max(1000).optional()
}).strict().refine((value) => value.status !== "blocked" || Boolean(value.blockedReason), {
  path: ["blockedReason"],
  message: "A blocked reason is required"
});
