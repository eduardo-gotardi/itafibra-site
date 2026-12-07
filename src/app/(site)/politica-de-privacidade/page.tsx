import type { Metadata } from "next";

import { ComingSoon } from "@/components/shared/coming-soon";

export const metadata: Metadata = { title: "Política de privacidade" };

export default function PrivacyPage() {
  return (
    <ComingSoon
      eyebrow="Documento legal"
      title="Política de privacidade"
      description="A versão completa da política de privacidade da ITAFIBRA, em conformidade com a LGPD, está em elaboração. Os dados enviados pelo formulário de contratação são usados somente para analisar a solicitação, agendar a instalação e entrar em contato com o titular, e ficam restritos à equipe da ITAFIBRA. Para dúvidas sobre seus dados, fale com a nossa equipe."
    />
  );
}
