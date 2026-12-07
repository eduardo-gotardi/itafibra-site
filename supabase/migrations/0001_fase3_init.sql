-- ITAFIBRA · Fase 3 · esquema inicial
--
-- Regras gerais:
--  * RLS ligado em todas as tabelas. Sem políticas para `anon`: o público não
--    lê nem grava direto no banco. As gravações vindas do formulário passam
--    pelo servidor (Server Actions) usando a chave `service_role`, que ignora RLS.
--  * A equipe (usuários do Supabase Auth com linha em `staff_profiles`) lê e
--    atualiza solicitações e cadastros incompletos.
--  * A senha do Wi-Fi (criptografada) nunca é liberada para o papel
--    `authenticated`: nem a equipe consegue selecioná-la pela API.

-- ---------------------------------------------------------------------------
-- Equipe
-- ---------------------------------------------------------------------------
create table if not exists public.staff_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  role text not null default 'atendente' check (role in ('admin', 'atendente')),
  must_change_password boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Planos (espelha src/types/plan.ts)
-- ---------------------------------------------------------------------------
create table if not exists public.plans (
  id text primary key,
  slug text not null unique,
  name text not null,
  category text not null check (category in ('fidelidade', 'sem-fidelidade', 'radio')),
  speed_mbps integer check (speed_mbps is null or speed_mbps > 0),
  monthly_price_cents integer not null check (monthly_price_cents > 0),
  description text not null default '',
  benefits text[] not null default '{}',
  featured boolean not null default false,
  featured_label text,
  status text not null default 'disponivel' check (status in ('disponivel', 'indisponivel', 'sob-consulta')),
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Solicitações de contratação (espelha ServiceRequest)
-- ---------------------------------------------------------------------------
create table if not exists public.service_requests (
  id uuid primary key default gen_random_uuid(),
  protocol text not null unique check (protocol ~ '^ITF-[0-9]{8}-[A-Z0-9]{6}$'),
  submission_key uuid not null unique,
  status text not null default 'PENDENTE'
    check (status in ('PENDENTE', 'EM_ANALISE', 'CORRECAO_SOLICITADA', 'APROVADA', 'REJEITADA', 'CANCELADA')),

  -- titular
  full_name text not null check (char_length(full_name) between 2 and 120),
  cpf char(11) not null check (cpf ~ '^[0-9]{11}$'),
  rg text,
  birth_date date not null,
  phone char(11) not null check (phone ~ '^[0-9]{10,11}$'),

  -- endereço de instalação
  cep char(8) not null check (cep ~ '^[0-9]{8}$'),
  state char(2) not null,
  city text not null,
  district text not null,
  street text not null,
  number text not null,
  complement text,
  reference text,

  -- plano (cópia no momento do pedido)
  plan_id text not null references public.plans (id),
  plan_name text not null,
  plan_speed_mbps integer,
  plan_monthly_price_cents integer not null,
  due_day smallint not null check (due_day in (5, 10, 15, 20, 25)),

  -- Wi-Fi: a senha fica criptografada e fora de qualquer leitura pela API
  wifi_ssid text not null,
  wifi_password_encrypted text not null,

  -- consentimento
  consent_accepted_at timestamptz not null,
  consent_version text not null,
  contract_version text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Um pedido em aberto por CPF (regra de duplicidade do Phase 2, agora no banco)
create unique index if not exists service_requests_one_open_per_cpf
  on public.service_requests (cpf)
  where status in ('PENDENTE', 'EM_ANALISE', 'CORRECAO_SOLICITADA');

create index if not exists service_requests_status_created_idx
  on public.service_requests (status, created_at desc);

-- ---------------------------------------------------------------------------
-- Cadastros incompletos (espelha Lead)
-- ---------------------------------------------------------------------------
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  submission_key uuid not null unique,
  source text not null default 'contratacao' check (source in ('contratacao')),
  status text not null default 'INCOMPLETO'
    check (status in ('INCOMPLETO', 'CONVERTIDO', 'CONTATADO', 'DESCARTADO')),
  full_name text not null check (char_length(full_name) between 2 and 120),
  phone char(11) not null check (phone ~ '^[0-9]{10,11}$'),
  plan_id text references public.plans (id),
  protocol text,
  notice_version text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists leads_status_updated_idx on public.leads (status, updated_at desc);

-- ---------------------------------------------------------------------------
-- Funções auxiliares
-- ---------------------------------------------------------------------------
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.staff_profiles where user_id = auth.uid());
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists service_requests_touch on public.service_requests;
create trigger service_requests_touch before update on public.service_requests
  for each row execute function public.touch_updated_at();

drop trigger if exists leads_touch on public.leads;
create trigger leads_touch before update on public.leads
  for each row execute function public.touch_updated_at();

drop trigger if exists plans_touch on public.plans;
create trigger plans_touch before update on public.plans
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.staff_profiles enable row level security;
alter table public.plans enable row level security;
alter table public.service_requests enable row level security;
alter table public.leads enable row level security;

-- Equipe: vê o próprio perfil
drop policy if exists staff_read_own on public.staff_profiles;
create policy staff_read_own on public.staff_profiles
  for select to authenticated
  using (user_id = auth.uid());

-- Planos: leitura pública (site); escrita só pela equipe
drop policy if exists plans_public_read on public.plans;
create policy plans_public_read on public.plans
  for select to anon, authenticated
  using (true);

drop policy if exists plans_staff_write on public.plans;
create policy plans_staff_write on public.plans
  for all to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- Solicitações e leads: somente equipe (público não tem política alguma)
drop policy if exists requests_staff_read on public.service_requests;
create policy requests_staff_read on public.service_requests
  for select to authenticated
  using (public.is_staff());

drop policy if exists requests_staff_update on public.service_requests;
create policy requests_staff_update on public.service_requests
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop policy if exists leads_staff_read on public.leads;
create policy leads_staff_read on public.leads
  for select to authenticated
  using (public.is_staff());

drop policy if exists leads_staff_update on public.leads;
create policy leads_staff_update on public.leads
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- ---------------------------------------------------------------------------
-- Privilégios de coluna (defesa em profundidade, além da RLS)
-- ---------------------------------------------------------------------------
revoke all on public.service_requests from anon, authenticated;
grant select (
  id, protocol, submission_key, status, full_name, cpf, rg, birth_date, phone,
  cep, state, city, district, street, number, complement, reference,
  plan_id, plan_name, plan_speed_mbps, plan_monthly_price_cents, due_day,
  wifi_ssid, consent_accepted_at, consent_version, contract_version,
  created_at, updated_at
) on public.service_requests to authenticated;
-- A equipe muda só o status (fluxo de análise na Fase 5)
grant update (status) on public.service_requests to authenticated;

revoke all on public.leads from anon, authenticated;
grant select on public.leads to authenticated;
grant update (status) on public.leads to authenticated;

revoke all on public.staff_profiles from anon, authenticated;
grant select on public.staff_profiles to authenticated;

grant select on public.plans to anon, authenticated;
grant insert, update, delete on public.plans to authenticated;
