import type { NextRequest } from "next/server";
import { checkCode, readCredentials, respond } from "@/lib/group/http";
import { actionSchema } from "@/lib/group/requests";
import { actOnGroup, GroupError, joinGroup, viewGroup } from "@/lib/group/service";

// Starting a round and choosing a bridge pick can wait on the AI and TMDB.
export const maxDuration = 60;

interface Context {
  params: Promise<{ code: string }>;
}

export async function GET(request: NextRequest, { params }: Context) {
  return respond(async () => viewGroup(checkCode((await params).code), readCredentials(request)));
}

export async function POST(request: NextRequest, { params }: Context) {
  return respond(async () => {
    const code = checkCode((await params).code);
    const parsed = actionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new GroupError(400, "That request wasn’t valid.");
    if (parsed.data.action === "join") return joinGroup(code, parsed.data.name, parsed.data.taste);
    return actOnGroup(code, readCredentials(request), parsed.data);
  });
}
