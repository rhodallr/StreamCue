import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { RecommendResponse } from "@/types";
import { MAX_EXCLUDED, MAX_FEEDBACK } from "@/lib/constants";
import { DEFAULT_FILTERS, isEmptySelection } from "@/lib/query";
import { getAiStatus } from "@/lib/ai";
import { getRecommendations } from "@/lib/recommend";
import { filtersSchema, tasteShape, titleSchema } from "@/lib/schemas";

// Allows for one slow AI response plus the TMDB lookups.
export const maxDuration = 60;

const requestSchema = z.object({
  ...tasteShape,
  exclude: z.array(titleSchema).max(MAX_EXCLUDED).default([]),
  saved: z.array(titleSchema).max(MAX_FEEDBACK).default([]),
  passed: z.array(titleSchema).max(MAX_FEEDBACK).default([]),
  filters: filtersSchema.default(DEFAULT_FILTERS),
});

export async function POST(request: NextRequest): Promise<NextResponse<RecommendResponse | { error: string }>> {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That request wasn't valid." }, { status: 400 });

  const { exclude, saved, passed, filters, ...selection } = parsed.data;
  if (isEmptySelection(selection)) {
    return NextResponse.json({ error: "Pick at least one title or vibe first." }, { status: 400 });
  }
  const batch = await getRecommendations(selection, exclude, { saved, passed }, filters);
  return NextResponse.json(batch, { headers: { "x-ai-status": getAiStatus() } });
}
