import type { NextRequest } from "next/server";
import { respond } from "@/lib/group/http";
import { createSchema } from "@/lib/group/requests";
import { createGroup, GroupError } from "@/lib/group/service";

export async function POST(request: NextRequest) {
  return respond(async () => {
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new GroupError(400, "That request wasn’t valid.");
    const { name, taste, filters } = parsed.data;
    return createGroup(name, taste, filters);
  });
}
