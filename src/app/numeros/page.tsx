import type { Metadata } from "next";
import { NumerosHome } from "@/components/numeros/NumerosHome";

export const metadata: Metadata = {
  title: "Números de intenção | Palavras do Universo",
  description:
    "Explore sequências de Grabovoi como prática simbólica de intenção, com uma pausa guiada de três minutos para reflexão.",
  alternates: { canonical: "/numeros" },
};

export default function NumerosPage() {
  return <NumerosHome />;
}
