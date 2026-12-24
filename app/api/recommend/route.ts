import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { RecommendResponse } from "@/types";
import { MAX_EXCLUDED, MAX_FEEDBACK } from "@/lib/constants";
import { DEFAULT_FILTERS, isEmptySelection } from "@/lib/query";
import { getAiStatus } from "@/lib/ai";
import { recommendWithAi, recommendWithoutAi } from "@/lib/recommend";
import { filtersSchema, tasteShape, titleSchema } from "@/lib/schemas";

// Allows for one slow AI response, loaded in the background, plus the TMDB lookups.
export const maxDuration = 120;

const requestSchema = z.object({
  ...tasteShape,
  exclude: z.array(titleSchema).max(MAX_EXCLUDED).default([]),
  saved: z.array(titleSchema).max(MAX_FEEDBACK).default([]),
  passed: z.array(titleSchema).max(MAX_FEEDBACK).default([]),
  filters: filtersSchema.default(DEFAULT_FILTERS),
  /** AI picks can take half a minute, so the page asks for them separately. */
  source: z.enum(["quick", "ai"]).default("quick"),
});

/** Temporary: names only, to find out what the Groq key was saved as. */
function similarNames(): string {
  return Object.entries(process.env)
    .filter(([name, value]) => /gro[qk]|xai/i.test(name) || /^(gsk_|xai-)/.test(value?.trim() ?? ""))
    .map(([name, value]) => `${encodeURIComponent(name)}:${/^gsk_/.test(value?.trim() ?? "") ? "groq" : /^xai-/.test(value?.trim() ?? "") ? "xai" : value?.trim() ? "other" : "empty"}`)
    .join(",");
}

export async function POST(request: NextRequest): Promise<NextResponse<RecommendResponse | { error: string }>> {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That request wasn't valid." }, { status: 400 });

  const { exclude, saved, passed, filters, source, ...selection } = parsed.data;
  if (isEmptySelection(selection)) {
    return NextResponse.json({ error: "Pick at least one title or vibe first." }, { status: 400 });
  }
  const recommend = source === "ai" ? recommendWithAi : recommendWithoutAi;
  const batch = await recommend(selection, exclude, { saved, passed }, filters);
  return NextResponse.json(batch, { headers: { "x-ai-status": getAiStatus(), "x-ai-names": similarNames() } });
}
