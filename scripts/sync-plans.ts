// Carga inicial: copia os planos do arquivo de dados (src/data/plans.seed.ts)
// para a tabela `plans` do Supabase.
//
// Desde a Fase 5 os planos são editados no painel (/admin/planos). Por isso
// este script só INSERE planos que ainda não existem no banco — nunca
// sobrescreve preços ou textos alterados pela equipe.
//
// Uso:
//   node --env-file=.env.local --import ./tests/register.mjs scripts/sync-plans.ts

import { createClient } from "@supabase/supabase-js";

import { plansSeed } from "@/data/plans.seed";
import { planToRow } from "@/lib/plan-row";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("✖ Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local.");
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const { data, error } = await db
  .from("plans")
  .upsert(plansSeed.map(planToRow), { onConflict: "id", ignoreDuplicates: true })
  .select("id");
if (error) {
  console.error(`✖ Falha ao gravar planos: ${error.message}`);
  process.exit(1);
}

const inserted = data?.length ?? 0;
console.log(`✔ ${inserted} plano(s) novo(s) inserido(s); ${plansSeed.length - inserted} já existia(m) e não foram alterados.`);
