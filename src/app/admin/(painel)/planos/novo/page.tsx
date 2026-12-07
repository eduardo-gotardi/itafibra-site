import type { Metadata } from "next";

import { PlanForm } from "@/features/admin/components/plan-form";
import { PageHeader } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/session";
import { Panel } from "@/features/customer-area/components/ui";

export const metadata: Metadata = { title: "Novo plano" };

export default async function AdminNewPlanPage() {
  await requireStaff({ permission: "plans.manage" });
  return (
    <>
      <PageHeader back={{ href: "/admin/planos", label: "Planos" }} title="Novo plano" />
      <Panel title="Dados do plano" className="max-w-3xl">
        <PlanForm
          initial={{
            id: "",
            name: "",
            category: "fidelidade",
            speedMbps: "",
            price: "",
            description: "",
            benefits: "",
            featured: false,
            featuredLabel: "",
            status: "disponivel",
            sortOrder: "10",
          }}
        />
      </Panel>
    </>
  );
}
