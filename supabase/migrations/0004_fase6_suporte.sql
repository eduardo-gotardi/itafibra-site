-- ITAFIBRA · Fase 6 · chamados de suporte (versão básica)
--
-- O que esta migração faz:
--  1. Chamados: uma resposta curta da equipe (o cliente vê), quando foi
--     respondido e quem da equipe está cuidando.
--  2. Registro de atividades: passa a aceitar ações em chamados.
--
-- Leitura continua como na Fase 4: o cliente vê só os próprios chamados e a
-- equipe vê todos. Ninguém altera chamados direto pela API; as mudanças
-- passam pelo painel, que confere o perfil e registra a ação.
-- Nenhum dado é apagado.

begin;

-- ---------------------------------------------------------------------------
-- 1. Chamados
-- ---------------------------------------------------------------------------
-- Atenção: o cliente consegue ler TODAS as colunas dos próprios chamados.
-- Não guarde aqui nada que seja só da equipe (nomes, notas internas).
alter table public.support_requests
  add column if not exists staff_reply text
  check (staff_reply is null or char_length(staff_reply) between 1 and 1000);
alter table public.support_requests
  add column if not exists staff_reply_at timestamptz;
alter table public.support_requests
  add column if not exists handled_by uuid references auth.users (id) on delete set null;
alter table public.support_requests
  add column if not exists handled_at timestamptz;

create index if not exists support_requests_handled_by_idx on public.support_requests (handled_by);

-- Reforço: pela API, chamados são somente leitura
revoke insert, update, delete on public.support_requests from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Registro de atividades aceita chamados
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select conname
      from pg_constraint
     where conrelid = 'public.staff_audit_log'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%target_type%'
  loop
    execute format('alter table public.staff_audit_log drop constraint %I', r.conname);
  end loop;
end
$$;

alter table public.staff_audit_log
  add constraint staff_audit_log_target_type_check
  check (target_type in ('service_request', 'lead', 'customer', 'subscription', 'plan', 'staff', 'support_request'));

commit;
