-- ITAFIBRA · Fase 5 · painel da equipe
--
-- O que esta migração faz:
--  1. Equipe: conta ativa/inativa e e-mail no perfil. Conta inativa deixa de
--     ser tratada como equipe pelas regras do banco.
--  2. Fecha as escritas diretas pela API que a Fase 3 permitia à equipe
--     (planos, status de pedidos e de cadastros incompletos). A partir daqui
--     toda alteração passa pelo painel, que confere o perfil (administrador ou
--     atendente) e registra a ação.
--  3. Pedidos: observação da análise, quem analisou e quando.
--  4. Registro de atividades da equipe (somente o servidor grava e lê).
--
-- Os comandos "drop" abaixo removem apenas regras de acesso (políticas) de
-- escrita. Nenhum dado é apagado.

begin;

-- ---------------------------------------------------------------------------
-- 1. Equipe
-- ---------------------------------------------------------------------------
alter table public.staff_profiles add column if not exists active boolean not null default true;
alter table public.staff_profiles add column if not exists email text;
alter table public.staff_profiles add column if not exists updated_at timestamptz not null default now();

update public.staff_profiles s
   set email = lower(u.email)
  from auth.users u
 where u.id = s.user_id and s.email is null;

drop trigger if exists staff_profiles_touch on public.staff_profiles;
create trigger staff_profiles_touch before update on public.staff_profiles
  for each row execute function public.touch_updated_at();

-- Conta desativada deixa de ser equipe para a RLS
create or replace function private.is_staff()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_profiles
     where user_id = (select auth.uid()) and active
  );
$$;

-- ---------------------------------------------------------------------------
-- 2. Sem escrita direta pela API (tudo passa pelo servidor)
-- ---------------------------------------------------------------------------
drop policy if exists plans_staff_write on public.plans;
revoke insert, update, delete on public.plans from authenticated;

drop policy if exists requests_staff_update on public.service_requests;
revoke update (status) on public.service_requests from authenticated;
revoke update on public.service_requests from authenticated;

drop policy if exists leads_staff_update on public.leads;
revoke update (status) on public.leads from authenticated;
revoke update on public.leads from authenticated;

-- ---------------------------------------------------------------------------
-- 3. Análise dos pedidos
-- ---------------------------------------------------------------------------
alter table public.service_requests
  add column if not exists status_note text
  check (status_note is null or char_length(status_note) <= 500);
alter table public.service_requests
  add column if not exists reviewed_by uuid references auth.users (id) on delete set null;
alter table public.service_requests
  add column if not exists reviewed_at timestamptz;

grant select (status_note, reviewed_by, reviewed_at) on public.service_requests to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Registro de atividades
-- ---------------------------------------------------------------------------
-- Guarda quem fez o quê e em qual registro. Nunca o conteúdo de dados
-- pessoais: só identificadores, protocolos e nomes dos campos alterados.
create table if not exists public.staff_audit_log (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users (id) on delete set null,
  actor_name text not null,
  action text not null check (char_length(action) between 3 and 60),
  target_type text not null check (target_type in ('service_request', 'lead', 'customer', 'subscription', 'plan', 'staff')),
  target_id text,
  target_label text check (target_label is null or char_length(target_label) <= 120),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists staff_audit_log_created_idx on public.staff_audit_log (created_at desc);
create index if not exists staff_audit_log_target_idx on public.staff_audit_log (target_type, target_id);

alter table public.staff_audit_log enable row level security;
revoke all on public.staff_audit_log from anon, authenticated;

commit;
