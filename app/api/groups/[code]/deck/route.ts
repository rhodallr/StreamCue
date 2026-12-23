import type { NextRequest } from "next/server";
import { checkCode, readCredentials, respond } from "@/lib/group/http";
import { getDeck } from "@/lib/group/service";

export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  return respond(async () => getDeck(checkCode((await params).code), readCredentials(request)));
}
