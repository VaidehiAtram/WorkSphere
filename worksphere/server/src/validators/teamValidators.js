import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid identifier");
const uniqueObjectIds = z.array(objectId).max(100).refine(
  (ids) => new Set(ids).size === ids.length,
  "Memberships cannot contain duplicate users"
);

export const teamIdParamsSchema = z.object({ id: objectId }).strict();
export const teamMemberParamsSchema = z.object({
  id: objectId,
  userId: objectId
}).strict();

export const teamListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(100).optional(),
  departmentId: objectId.optional(),
  status: z.enum(["active", "inactive"]).optional()
}).strict();

export const createTeamSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional(),
  departmentId: objectId,
  managerId: objectId,
  memberIds: uniqueObjectIds.optional()
}).strict();

export const updateTeamSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(1000).optional(),
  departmentId: objectId.optional()
}).strict().refine(
  (value) => Object.keys(value).length > 0,
  "At least one team field is required"
);

export const setTeamManagerSchema = z.object({
  managerId: objectId.nullable()
}).strict();

export const addTeamMemberSchema = z.object({
  userId: objectId
}).strict();
