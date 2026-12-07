import { LogOut, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { staffSignOutAction } from "@/features/admin/actions/auth";
import { AdminNav, type AdminNavItem } from "@/features/admin/components/admin-nav";
import { can, staffRoleLabels } from "@/features/admin/permissions";
import { requireStaff } from "@/features/admin/session";

import logo from "../../../../public/brand/itafibra-logo.png";

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireStaff();
  const role = ctx.staff.role;

  const [{ count: openRequests }, { count: newSupport }] = await Promise.all([
    ctx.supabase
      .from("service_requests")
      .select("id", { count: "exact", head: true })
      .in("status", ["PENDENTE", "EM_ANALISE", "CORRECAO_SOLICITADA"]),
    ctx.supabase.from("support_requests").select("id", { count: "exact", head: true }).eq("status", "ABERTO"),
  ]);

  const items: AdminNavItem[] = [
    { href: "/admin", label: "Painel", icon: "painel" },
    { href: "/admin/contratacoes", label: "Contratações", icon: "contratacoes", badge: openRequests ?? undefined },
    { href: "/admin/clientes", label: "Clientes", icon: "clientes" },
    ...(can(role, "support.manage")
      ? [{ href: "/admin/suporte", label: "Suporte", icon: "suporte" as const, badge: newSupport ?? undefined }]
      : []),
    ...(can(role, "plans.manage") ? [{ href: "/admin/planos", label: "Planos", icon: "planos" as const }] : []),
    ...(can(role, "staff.manage") ? [{ href: "/admin/funcionarios", label: "Funcionários", icon: "funcionarios" as const }] : []),
    ...(can(role, "audit.view") ? [{ href: "/admin/atividades", label: "Atividades", icon: "atividades" as const }] : []),
  ];

  return (
    <div className="min-h-dvh bg-slate-50 lg:grid lg:grid-cols-[232px_1fr]">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:shadow"
      >
        Pular para o conteúdo
      </a>
      <aside className="border-b bg-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-3 px-4 pt-4 lg:px-5 lg:pt-5">
          <Link href="/admin" className="flex items-center gap-2.5" aria-label="Painel ITAFIBRA — início">
            <Image src={logo} alt="ITAFIBRA" className="h-7 w-auto" sizes="110px" priority />
            <span className="rounded bg-navy-900 px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-[0.14em] text-white uppercase">
              Equipe
            </span>
          </Link>
        </div>
        <div className="px-4 py-3 lg:flex-1 lg:px-3 lg:py-5">
          <AdminNav items={items} />
        </div>
        <div className="hidden border-t px-5 py-4 text-sm lg:block">
          <p className="truncate font-medium text-navy-900">{ctx.staff.fullName}</p>
          <p className="text-xs text-muted-foreground">{staffRoleLabels[role]}</p>
          <div className="mt-3 flex items-center gap-3">
            <Link href="/admin/minha-conta" className="inline-flex items-center gap-1.5 text-slate-600 hover:text-navy-900">
              <UserRound className="size-3.5" aria-hidden /> Minha conta
            </Link>
            <form action={staffSignOutAction}>
              <button type="submit" className="inline-flex items-center gap-1.5 text-slate-600 hover:text-navy-900">
                <LogOut className="size-3.5" aria-hidden /> Sair
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        {/* Conta (telas pequenas) */}
        <div className="flex items-center justify-between gap-3 border-b bg-white px-4 py-2 text-sm lg:hidden">
          <span className="truncate text-slate-600">
            {ctx.staff.fullName} · {staffRoleLabels[role]}
          </span>
          <div className="flex shrink-0 items-center gap-3">
            <Link href="/admin/minha-conta" className="text-slate-600 hover:text-navy-900">
              Minha conta
            </Link>
            <form action={staffSignOutAction}>
              <button type="submit" className="text-slate-600 hover:text-navy-900">
                Sair
              </button>
            </form>
          </div>
        </div>
        <main id="conteudo" className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
