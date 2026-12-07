import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/utils";

import logo from "../../../../public/brand/itafibra-logo.png";

/** Página centrada de autenticação do painel (sem o cabeçalho do site). */
export function AdminAuthShell({
  title,
  description,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="grid min-h-dvh place-items-center bg-slate-100 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-3">
          <Image src={logo} alt="ITAFIBRA" className="h-8 w-auto" sizes="120px" priority />
          <span className="rounded bg-navy-900 px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-[0.14em] text-white uppercase">
            Equipe
          </span>
        </div>
        <h1 className="mt-6 text-xl font-semibold text-navy-900">{title}</h1>
        {description ? <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
        <div className="mt-6 rounded-lg border bg-white p-6 shadow-sm">{children}</div>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          Acesso restrito à equipe ITAFIBRA. <Link href="/" className="underline underline-offset-2">Ir para o site</Link>
        </p>
      </div>
    </main>
  );
}

/** Título de página do painel. */
export function PageHeader({
  title,
  description,
  action,
  back,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {back ? (
          <Link href={back.href} className="text-sm text-brand-600 hover:underline">
            ← {back.label}
          </Link>
        ) : null}
        <h1 className={cn("text-2xl font-semibold text-navy-900", back && "mt-1")}>{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </header>
  );
}

/** Abas por link (?aba=…), funcionam sem JavaScript. */
export function TabLinks({ tabs, current }: { tabs: { key: string; label: string; href: string; count?: number }[]; current: string }) {
  return (
    <nav aria-label="Filtros" className="-mx-1 mb-4 overflow-x-auto px-1">
      <ul className="flex gap-1 border-b">
        {tabs.map((t) => {
          const active = t.key === current;
          return (
            <li key={t.key} className="shrink-0">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px flex h-10 items-center gap-2 border-b-2 px-3 text-sm font-medium",
                  active ? "border-brand-600 text-brand-700" : "border-transparent text-slate-600 hover:text-navy-900",
                )}
              >
                {t.label}
                {t.count !== undefined ? (
                  <span className="rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-600 tabular-nums">{t.count}</span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Busca por GET (?q=…), sem JavaScript. */
export function SearchForm({ action, defaultValue, placeholder, hidden }: {
  action: string;
  defaultValue?: string;
  placeholder: string;
  hidden?: Record<string, string>;
}) {
  return (
    <form action={action} method="get" role="search" className="mb-4 flex gap-2">
      {Object.entries(hidden ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label className="sr-only" htmlFor="busca">
        Buscar
      </label>
      <input
        id="busca"
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder={placeholder}
        maxLength={80}
        className="h-10 w-full max-w-md rounded-md border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />
      <button
        type="submit"
        className="h-10 shrink-0 rounded-md border bg-white px-4 text-sm font-medium text-navy-900 hover:bg-slate-50"
      >
        Buscar
      </button>
    </form>
  );
}

/** Tabela simples com rolagem horizontal no celular. */
export function DataTable({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: string | false }) {
  return (
    <div className="overflow-x-auto rounded-lg border bg-white">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b bg-slate-50 text-xs text-slate-500 uppercase">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="px-4 py-2.5 font-medium tracking-wide">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">{children}</tbody>
      </table>
      {empty ? <p className="px-4 py-8 text-center text-sm text-muted-foreground">{empty}</p> : null}
    </div>
  );
}

export function StatCard({ label, value, href, hint }: { label: string; value: number; href: string; hint?: string }) {
  return (
    <Link href={href} className="group rounded-lg border bg-white p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/40">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 font-heading text-3xl font-semibold text-navy-900 tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground group-hover:text-brand-700">{hint}</p> : null}
    </Link>
  );
}
