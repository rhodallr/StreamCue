import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GroupRoom } from "@/components/group/GroupRoom";
import { CODE_PATTERN } from "@/lib/group/constants";
import { getStarterTitles } from "@/lib/starters";

const title = "Swipe with friends";
const description = "Join in, swipe the same titles and find something you all want to watch.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title: `${title} on StreamCue`, description, siteName: "StreamCue" },
  robots: { index: false },
};

export default async function GroupPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!CODE_PATTERN.test(code)) notFound();
  return <GroupRoom code={code} starters={await getStarterTitles()} />;
}
