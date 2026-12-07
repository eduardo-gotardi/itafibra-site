// Cria (ou atualiza) os usuários da equipe no Supabase Auth.
//
// Uso (depois de preencher o .env.local e aplicar a migração):
//   node --env-file=.env.local scripts/seed-staff.mjs
//
// Variáveis necessárias no .env.local (nunca commitar):
//   NEXT_PUBLIC_SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
//   STAFF_SEED_PASSWORD            senha inicial (mín. 12 caracteres)
//   STAFF_EDERSON_EMAIL            e-mail de login de cada pessoa
//   STAFF_EDUARDO_EMAIL
//   STAFF_EVELIZE_EMAIL
//
// Uso só para a CARGA INICIAL da equipe. Depois disso, cadastre e gerencie
// funcionários pelo painel (/admin/funcionarios).
//
// Cada usuário novo entra como administrador, com must_change_password = true:
// o painel obriga a troca da senha inicial no primeiro acesso. Perfis que já
// existem NÃO são alterados (perfil, situação e senha ficam como estão).

import { createClient } from "@supabase/supabase-js";

// Quem não tiver e-mail definido é pulado (ex.: Evelize, por enquanto).
const STAFF = [
  { name: "Ederson", emailVar: "STAFF_EDERSON_EMAIL" },
  { name: "Eduardo", emailVar: "STAFF_EDUARDO_EMAIL" },
  { name: "Evelize", emailVar: "STAFF_EVELIZE_EMAIL" },
].filter((s) => (process.env[s.emailVar] ?? "").trim() !== "");

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.STAFF_SEED_PASSWORD;

if (!url || !serviceKey) fail("Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local.");
if (!password || password.length < 12) fail("Defina STAFF_SEED_PASSWORD com pelo menos 12 caracteres.");

if (STAFF.length === 0) fail("Defina pelo menos um e-mail de equipe (STAFF_*_EMAIL) no .env.local.");

const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function findUserIdByEmail(email) {
  // Lista paginada: a base da equipe é pequena.
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const found = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (found) return found.id;
    if (data.users.length < 200) break;
  }
  return null;
}

for (const person of STAFF) {
  const email = process.env[person.emailVar].trim();

  let userId;
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: person.name },
    app_metadata: { itafibra_origin: "staff" },
  });

  if (error) {
    // Já existe: reaproveita a conta sem trocar a senha.
    userId = await findUserIdByEmail(email);
    if (!userId) fail(`Não foi possível criar nem localizar a conta de ${person.name}: ${error.message}`);
    console.log(`• ${person.name}: conta já existia, senha mantida.`);
  } else {
    userId = data.user.id;
    console.log(`• ${person.name}: conta criada.`);
  }

  const { error: profileError } = await db.from("staff_profiles").upsert(
    {
      user_id: userId,
      full_name: person.name,
      email: email.toLowerCase(),
      role: "admin",
      active: true,
      must_change_password: true,
    },
    { onConflict: "user_id", ignoreDuplicates: true },
  );
  if (profileError) fail(`Perfil de ${person.name}: ${profileError.message}`);
}

console.log("Equipe configurada. Lembrete: a senha inicial não foi exibida e deve ser trocada no primeiro acesso.");
