-- ITAFIBRA · Fase 7 · importar clientes do SGP
--
-- O que esta migração faz:
--  1. Wi-Fi passa a ser opcional na assinatura. Clientes que já existem no
--     SGP podem ser trazidos para o site antes de a equipe cadastrar a rede.
--     Ou os dois campos (nome e senha) existem, ou nenhum.
--  2. O registro de atividades aceita a ação de importação (alvo "customer",
--     que já existia; nada muda na tabela).
--
-- Nenhum dado é apagado.

begin;

alter table public.subscriptions alter column wifi_ssid drop not null;
alter table public.subscriptions alter column wifi_password_encrypted drop not null;

alter table public.subscriptions drop constraint if exists subscriptions_wifi_pair_check;
alter table public.subscriptions
  add constraint subscriptions_wifi_pair_check
  check ((wifi_ssid is null) = (wifi_password_encrypted is null));

commit;
