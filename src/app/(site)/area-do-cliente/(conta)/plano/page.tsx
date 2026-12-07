import type { Metadata } from "next";
import Link from "next/link";

import { InfoList, Panel, StatusBadge } from "@/features/customer-area/components/ui";
import {
  addressLine,
  getSubscriptions,
  subscriptionStatusLabels,
  subscriptionTone,
} from "@/features/customer-area/data";
import { requireCustomer } from "@/features/customer-area/session";
import { formatBRL, formatDateTime } from "@/lib/format";
import { formatCep } from "@/lib/validation/br";

export const metadata: Metadata = { title: "Meu plano · Área do cliente" };

export default async function PlanPage() {
  const context = await requireCustomer();
  const subscriptions = await getSubscriptions(context);

  if (subscriptions.length === 0) {
    return (
      <Panel title="Meu plano">
        <p className="text-sm text-muted-foreground">Nenhum plano vinculado à sua conta ainda.</p>
      </Panel>
    );
  }

  return (
    <>
      {subscriptions.map((s) => (
        <Panel
          key={s.id}
          title={s.planName}
          description={`Contratado em ${formatDateTime(s.createdAt)}`}
          action={<StatusBadge tone={subscriptionTone[s.status]}>{subscriptionStatusLabels[s.status]}</StatusBadge>}
        >
          <InfoList
            items={[
              { label: "Velocidade", value: s.speedMbps ? `${s.speedMbps} Mega` : "Conforme o plano" },
              { label: "Mensalidade", value: formatBRL(s.monthlyPriceCents) },
              { label: "Vencimento", value: `Todo dia ${s.dueDay}` },
              { label: "Instalação", value: s.installedAt ? formatDateTime(s.installedAt) : "Ainda não realizada" },
              { label: "Endereço de instalação", value: addressLine(s.address) },
              { label: "CEP", value: formatCep(s.address.cep) },
              ...(s.address.reference ? [{ label: "Ponto de referência", value: s.address.reference }] : []),
            ]}
          />
        </Panel>
      ))}
      <p className="text-sm text-muted-foreground">
        Para mudar de plano, de endereço ou de dia de vencimento,{" "}
        <Link href="/area-do-cliente/suporte" className="font-medium text-brand-600 underline-offset-4 hover:underline">
          abra uma solicitação de suporte
        </Link>
        .
      </p>
    </>
  );
}
