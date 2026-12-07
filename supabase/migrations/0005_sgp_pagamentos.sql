-- ITAFIBRA · Fase SGP · central de pagamentos
--
-- O que esta migração faz:
--  Liga cada assinatura do site a um contrato do SGP (sistema de gestão do
--  provedor). É por esse vínculo que a Área do cliente busca as mensalidades
--  e gera o PIX: o número do contrato vem SEMPRE daqui, nunca do navegador.
--
-- O vínculo é feito pela equipe no painel (ficha do cliente), depois de
-- conferir que o CPF do contrato no SGP é o mesmo do cliente.
-- Os campos novos não são liberados para leitura pela API pública: o site
-- lê com a chave de serviço, só depois de conferir quem está pedindo.
-- Nenhum dado é apagado.

begin;

alter table public.subscriptions
  add column if not exists sgp_contract_id integer check (sgp_contract_id is null or sgp_contract_id > 0);
alter table public.subscriptions
  add column if not exists sgp_linked_at timestamptz;
alter table public.subscriptions
  add column if not exists sgp_linked_by uuid references auth.users (id) on delete set null;

-- Um contrato do SGP só pode estar ligado a uma assinatura do site.
create unique index if not exists subscriptions_sgp_contract_uidx
  on public.subscriptions (sgp_contract_id)
  where sgp_contract_id is not null;

create index if not exists subscriptions_sgp_linked_by_idx on public.subscriptions (sgp_linked_by);

-- Reforço: os campos do vínculo não aparecem para clientes nem visitantes.
-- (As permissões de leitura de subscriptions são por coluna desde a Fase 4;
-- as colunas novas ficam de fora de propósito.)
revoke update, insert, delete on public.subscriptions from anon, authenticated;

commit;
