import { z } from "zod";
import { BATCH_SIZE } from "@/lib/constants";
import { MAX_NAME_LENGTH } from "@/lib/group/constants";
import { filtersSchema, tasteShape } from "@/lib/schemas";

const personShape = {
  name: z.string().trim().min(1).max(MAX_NAME_LENGTH),
  taste: z.object(tasteShape),
};

export const createSchema = z.object({ ...personShape, filters: filtersSchema });

export const joinSchema = z.object({ action: z.literal("join"), ...personShape });

export const actionSchema = z.discriminatedUnion("action", [
  joinSchema,
  z.object({ action: z.literal("start") }),
  z.object({
    action: z.literal("vote"),
    round: z.number().int().min(1),
    votes: z.record(z.coerce.number().int().min(0).max(BATCH_SIZE - 1), z.boolean().nullable()),
  }),
  z.object({ action: z.literal("remove"), memberId: z.string().regex(/^[0-9a-f]{12}$/) }),
  z.object({ action: z.literal("bridge") }),
  z.object({ action: z.literal("restart") }),
]);
