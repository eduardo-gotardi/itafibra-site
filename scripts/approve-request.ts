// Aprova uma solicitação de contratação e libera a Área do cliente, sem
// passar pelo painel. Uso de emergência: o caminho normal é o painel da
// equipe (/admin → Contratações), que usa exatamente a mesma regra.
//
// Uso:
//   node --env-file=.env.local --import ./tests/register.mjs scripts/approve-request.ts ITF-AAAAMMDD-XXXXXX
//
// - Cria a conta de acesso com o e-mail do pedido e uma SENHA PROVISÓRIA,
//   exibida uma única vez aqui. Entregue ao cliente por um canal seguro.
// - Cliente que já tem acesso (segundo contrato) mantém a própria senha.
// - Pode rodar de novo: nada é duplicado.
// - Ações feitas por aqui NÃO entram no registro de atividades do painel.

import { createClient } from "@supabase/supabase-js";

import { approveServiceRequest } from "@/features/customers/approve-service-request";
import { supabaseApprovalDeps } from "@/server/customers/approval-deps";

const protocol = process.argv[2]?.trim().toUpperCase();
if (!protocol || !/^ITF-\d{8}-[A-Z0-9]{6}$/.test(protocol)) {
  console.error("✖ Informe o protocolo. Ex.: scripts/approve-request.ts ITF-20261206-ABC234");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("✖ Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local.");
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const result = await approveServiceRequest(protocol, supabaseApprovalDeps(db));

if (!result.ok) {
  console.error(`✖ ${result.message}`);
  process.exit(1);
}

console.log(`✔ Solicitação ${protocol} aprovada. Área do cliente liberada.`);
if (result.temporaryPassword) {
  console.log("");
  console.log(`  Senha provisória: ${result.temporaryPassword}`);
  console.log("  Mostrada só agora. Entregue ao cliente por um canal seguro;");
  console.log("  ele vai criar a própria senha no primeiro acesso.");
} else {
  console.log("  O cliente já tinha acesso: a senha dele não mudou.");
}
