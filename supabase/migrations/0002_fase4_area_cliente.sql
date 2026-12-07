-- ITAFIBRA · Fase 4 · área do cliente
--
-- O que esta migração faz:
--  1. Move a função is_staff() para um schema privado (fora da API) e a
--     torna SECURITY INVOKER. As políticas da Fase 3 passam a usá-la.
--  2. Adiciona o e-mail (login da área do cliente) às solicitações.
--  3. Cria clientes, assinaturas e solicitações de suporte.
--
-- Regras de acesso:
--  * Cliente logado: SOMENTE LEITURA dos próprios dados (RLS por auth.uid()).
--  * Toda escrita (abrir chamado, revelar Wi-Fi, trocar senha) passa pelo
--    servidor, que valida a sessão e grava com a chave service_role.
--  * A senha do Wi-Fi criptografada não é liberada para nenhum papel da API.
--
-- Os comandos "drop" abaixo removem apenas a função antiga is_staff() do
-- schema público, depois que as políticas deixam de usá-la. Nenhum dado é apagado.

begin;

-- ---------------------------------------------------------------------------
-- 1. Função de equipe em schema privado
-- ---------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- SECURITY INVOKER: a própria RLS de staff_profiles (staff_read_own) permite
-- que o usuário veja somente a sua linha, então não é preciso contorná-la.
create or replace function private.is_staff()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_profiles where user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_staff() from public;
grant execute on function private.is_staff() to authenticated;

alter policy plans_staff_write on public.plans
  using (private.is_staff())
  with check (private.is_staff());

alter policy requests_staff_read on public.service_requests
  using (private.is_staff());

alter policy requests_staff_update on public.service_requests
  using (private.is_staff())
  with check (private.is_staff());

alter policy leads_staff_read on public.leads
  using (private.is_staff());

alter policy leads_staff_update on public.leads
  using (private.is_staff())
  with check (private.is_staff());

drop function if exists public.is_staff();

-- ---------------------------------------------------------------------------
-- 2. E-mail na solicitação (usado como login do cliente)
-- ---------------------------------------------------------------------------
alter table public.service_requests
  add column if not exists email text
  check (
    email is null
    or (email = lower(email) and char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
  );

grant select (email) on public.service_requests to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Clientes
-- ---------------------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  -- Conta de acesso (Supabase Auth). Nula se a conta for removida.
  user_id uuid unique references auth.users (id) on delete set null,
  -- Solicitação que originou o cadastro (nula para cadastros manuais futuros)
  service_request_id uuid unique references public.service_requests (id) on delete set null,
  full_name text not null check (char_length(full_name) between 2 and 120),
  cpf char(11) not null unique check (cpf ~ '^[0-9]{11}$'),
  rg text,
  birth_date date not null,
  phone char(11) not null check (phone ~ '^[0-9]{10,11}$'),
  email text not null check (
    email = lower(email) and char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ),
  -- Conta criada com senha provisória: troca obrigatória no primeiro acesso
  must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4. Assinaturas (plano contratado + endereço de instalação + Wi-Fi)
-- ---------------------------------------------------------------------------
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  service_request_id uuid unique references public.service_requests (id) on delete set null,
  -- Status provisórios; o fluxo de instalação é definido nas Fases 5 e 7
  status text not null default 'AGUARDANDO_INSTALACAO'
    check (status in ('AGUARDANDO_INSTALACAO', 'ATIVA', 'SUSPENSA', 'CANCELADA')),

  plan_id text not null references public.plans (id),
  plan_name text not null,
  plan_speed_mbps integer,
  monthly_price_cents integer not null check (monthly_price_cents > 0),
  due_day smallint not null check (due_day in (5, 10, 15, 20, 25)),

  cep char(8) not null check (cep ~ '^[0-9]{8}$'),
  state char(2) not null,
  city text not null,
  district text not null,
  street text not null,
  number text not null,
  complement text,
  reference text,

  wifi_ssid text not null,
  wifi_password_encrypted text not null,

  installed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists subscriptions_customer_idx on public.subscriptions (customer_id);

-- ---------------------------------------------------------------------------
-- 5. Solicitações de suporte (a Fase 6 acrescenta mensagens e histórico)
-- ---------------------------------------------------------------------------
create table if not exists public.support_requests (
  id uuid primary key default gen_random_uuid(),
  protocol text not null unique check (protocol ~ '^SUP-[0-9]{8}-[A-Z0-9]{6}$'),
  customer_id uuid not null references public.customers (id) on delete cascade,
  subscription_id uuid references public.subscriptions (id) on delete set null,
  category text not null check (
    category in ('SEM_CONEXAO', 'LENTIDAO', 'WIFI', 'ALTERACAO_CADASTRAL', 'FINANCEIRO', 'OUTRO')
  ),
  subject text not null check (char_length(subject) between 3 and 120),
  description text not null check (char_length(description) between 10 and 2000),
  status text not null default 'ABERTO'
    check (status in ('ABERTO', 'EM_ATENDIMENTO', 'AGUARDANDO_CLIENTE', 'RESOLVIDO', 'FECHADO')),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists support_requests_customer_created_idx
  on public.support_requests (customer_id, created_at desc);
create index if not exists support_requests_status_created_idx
  on public.support_requests (status, created_at desc);
create index if not exists support_requests_subscription_idx
  on public.support_requests (subscription_id);

-- ---------------------------------------------------------------------------
-- 6. updated_at automático
-- ---------------------------------------------------------------------------
drop trigger if exists customers_touch on public.customers;
create trigger customers_touch before update on public.customers
  for each row execute function public.touch_updated_at();

drop trigger if exists subscriptions_touch on public.subscriptions;
create trigger subscriptions_touch before update on public.subscriptions
  for each row execute function public.touch_updated_at();

drop trigger if exists support_requests_touch on public.support_requests;
create trigger support_requests_touch before update on public.support_requests
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 7. RLS: cliente lê só o que é dele; equipe lê tudo
-- ---------------------------------------------------------------------------
alter table public.customers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.support_requests enable row level security;

drop policy if exists customers_read on public.customers;
create policy customers_read on public.customers
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));

drop policy if exists subscriptions_read on public.subscriptions;
create policy subscriptions_read on public.subscriptions
  for select to authenticated
  using (
    customer_id in (select c.id from public.customers c where c.user_id = (select auth.uid()))
    or (select private.is_staff())
  );

drop policy if exists support_requests_read on public.support_requests;
create policy support_requests_read on public.support_requests
  for select to authenticated
  using (
    customer_id in (select c.id from public.customers c where c.user_id = (select auth.uid()))
    or (select private.is_staff())
  );

-- ---------------------------------------------------------------------------
-- 8. Privilégios: somente leitura pela API; senha do Wi-Fi nunca liberada
-- ---------------------------------------------------------------------------
revoke all on public.customers from anon, authenticated;
grant select on public.customers to authenticated;

revoke all on public.subscriptions from anon, authenticated;
grant select (
  id, customer_id, service_request_id, status,
  plan_id, plan_name, plan_speed_mbps, monthly_price_cents, due_day,
  cep, state, city, district, street, number, complement, reference,
  wifi_ssid, installed_at, created_at, updated_at
) on public.subscriptions to authenticated;

revoke all on public.support_requests from anon, authenticated;
grant select on public.support_requests to authenticated;

commit;
