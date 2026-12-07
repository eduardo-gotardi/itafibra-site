-- ITAFIBRA · Envio automático do cadastro ao SGP (pré-cadastro)
--
-- O que esta migração faz:
--  1. Tabela sgp_plan_links: qual plano do SGP corresponde a cada plano do
--     site. Sem essa ligação, o pedido não é enviado ao SGP.
--  2. Na assinatura, o andamento do envio ao SGP (enviando, enviado,
--     pendente, erro) e os números que o SGP devolveu.
--
-- Nada disso é liberado para a API pública: o site lê e grava com a chave de
-- serviço, depois de conferir a permissão da equipe no servidor.
-- Nenhum dado é apagado.

begin;

create table if not exists public.sgp_plan_links (
  plan_id text primary key references public.plans (id) on delete cascade,
  sgp_plan_id integer not null check (sgp_plan_id > 0),
  sgp_plan_name text check (sgp_plan_name is null or char_length(sgp_plan_name) <= 160),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

create index if not exists sgp_plan_links_updated_by_idx on public.sgp_plan_links (updated_by);

alter table public.sgp_plan_links enable row level security;
revoke all on public.sgp_plan_links from anon, authenticated;

alter table public.subscriptions
  add column if not exists sgp_sync_status text
    check (sgp_sync_status is null or sgp_sync_status in ('enviando', 'enviado', 'pendente', 'erro'));
alter table public.subscriptions
  add column if not exists sgp_sync_message text
    check (sgp_sync_message is null or char_length(sgp_sync_message) <= 300);
alter table public.subscriptions
  add column if not exists sgp_sync_at timestamptz;
alter table public.subscriptions
  add column if not exists sgp_precadastro_id integer check (sgp_precadastro_id is null or sgp_precadastro_id > 0);
alter table public.subscriptions
  add column if not exists sgp_client_id integer check (sgp_client_id is null or sgp_client_id > 0);
alter table public.subscriptions
  add column if not exists sgp_pppoe_login text check (sgp_pppoe_login is null or char_length(sgp_pppoe_login) <= 40);

-- Reforço (a leitura de subscriptions é por coluna desde a Fase 4; as
-- colunas novas ficam de fora de propósito).
revoke update, insert, delete on public.subscriptions from anon, authenticated;

commit;
