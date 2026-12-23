import type { Metadata } from "next";
import { SavedList } from "@/components/SavedList";

export const metadata: Metadata = { title: "My list" };

export default function ListPage() {
  return (
    <div className="max-w-2xl pt-8 sm:pt-10">
      <h1 className="mb-6 text-3xl font-bold tracking-tight sm:text-4xl">My list</h1>
      <SavedList />
    </div>
  );
}
