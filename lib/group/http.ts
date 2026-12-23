import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import type { GroupCredentials } from "@/types/group";
import { CODE_PATTERN } from "@/lib/group/constants";
import { GroupError } from "@/lib/group/service";

export function readCredentials(request: NextRequest): GroupCredentials | null {
  const match = /^Bearer ([0-9a-f]{12})\.([0-9a-f]{48})$/.exec(request.headers.get("authorization") ?? "");
  return match?.[1] && match[2] ? { memberId: match[1], token: match[2] } : null;
}

export function checkCode(code: string): string {
  if (!CODE_PATTERN.test(code)) throw new GroupError(404, "This group has ended.");
  return code;
}

/** Turns expected errors into messages for the person, and hides the rest. */
export async function respond<T>(work: () => Promise<T>): Promise<NextResponse<T | { error: string }>> {
  try {
    return NextResponse.json(await work(), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof GroupError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("[group] request failed:", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
