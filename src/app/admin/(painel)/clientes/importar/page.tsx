import type { Metadata } from "next";

import { SgpImportFlow } from "@/features/admin/components/sgp-import";
import { PageHeader } from "@/features/admin/components/ui";
import { listPlansForAdmin } from "@/features/admin/data";
import { requireStaff } from "@/features/admin/session";
import { Panel } from "@/features/customer-area/components/ui";
import { formatBRL } from "@/lib/format";
import { isSgpConfigured } from "@/server/sgp/client";
import { planCategoryLabels } from "@/types/plan";

export const metadata: Metadata = { title: "Importar do SGP" };
// Página com sessão e dados do banco: nunca gerar no build.
export const dynamic = "force-dynamic";

export default async function ImportFromSgpPage() {
  const ctx = await requireStaff({ permission: "sgp.import" });
  const plans = await listPlansForAdmin(ctx);

  return (
    <>
      <PageHeader
        back={{ href: "/admin/clientes", label: "Clientes" }}
        title="Importar cliente do SGP"
        description="Traz para o site um cliente que já existe no SGP: cria o cadastro, a assinatura ligada ao contrato e o acesso à Área do cliente."
      />
      {isSgpConfigured() ? (
        <div className="max-w-4xl">
          <SgpImportFlow
            plans={plans.map((p) => ({
              id: p.id,
              name: `${p.name} (${planCategoryLabels[p.category].toLowerCase()})`,
              speedMbps: p.speedMbps ?? null,
              available: p.status === "disponivel",
              priceLabel: formatBRL(p.monthlyPriceCents),
            }))}
          />
        </div>
      ) : (
        <Panel title="SGP não configurado">
          <p className="text-sm text-muted-foreground">A integração com o SGP ainda não está configurada no servidor.</p>
        </Panel>
      )}
    </>
  );
}
