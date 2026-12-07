import type { Metadata } from "next";

import { ComingSoon } from "@/components/shared/coming-soon";

export const metadata: Metadata = { title: "Termos de uso" };

export default function TermsPage() {
  return (
    <ComingSoon
      eyebrow="Documento legal"
      title="Termos de uso"
      description="Os termos de uso do site e dos serviços ITAFIBRA estão em elaboração e serão publicados em breve."
    />
  );
}
