import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NumerosShell } from "@/components/numeros/NumerosShell";

export const metadata: Metadata = {
  title: "Números de intenção | Palavras do Universo",
  description:
    "Sequências de Grabovoi como símbolos para reflexão: escrever, observar e dedicar uma pausa à intenção escolhida, sem promessa de resultado.",
  alternates: { canonical: "/numeros" },
};

export default function NumerosLayout({ children }: { children: ReactNode }) {
  return <NumerosShell>{children}</NumerosShell>;
}
