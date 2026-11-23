import type { Metadata } from "next";
import ReadingExperience from "@/components/home/ReadingExperience";

export const metadata: Metadata = {
  title: "Abrir leitura | Palavras do Universo",
  description: "Prepare sua pergunta e abra a tirada escolhida.",
  robots: { index: false, follow: true },
};

export default async function ReadingPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  // Next reuses this route between products. Remount the reading state when
  // its intent changes so a previous spread/result cannot replace the choice.
  return <ReadingExperience key={JSON.stringify(params)} readingOnly />;
}
