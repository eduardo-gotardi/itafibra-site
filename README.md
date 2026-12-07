# ITAFIBRA — Site institucional e sistema de gestão

MVP da plataforma web da ITAFIBRA (provedor de internet). Desenvolvido em fases;
concluídas: **Fase 1** (site institucional) e **Fase 2** (cadastro e contratação).

## Stack

- Next.js 15 (App Router) · React 19 · TypeScript
- Tailwind CSS v4 · shadcn/ui (base Base UI) · Lucide React
- Supabase (a partir da Fase 3)

## Como rodar

```bash
npm install
cp .env.example .env.local
npm run dev        # http://localhost:3000
npm run build      # build de produção
npm run lint
npm run typecheck
npm test           # validadores e regras da contratação
```

Requer Node.js 20+.

## Estrutura

```
src/
  app/
    layout.tsx              # fontes, metadados, idioma pt-BR
    globals.css             # design tokens (cores, raio, animações)
    (site)/                 # site público (header + footer)
      page.tsx              # página inicial
      contratar/            # formulário de contratação (Fase 2)
      area-do-cliente/      # área do cliente (Fase 4)
      politica-de-privacidade/, termos-de-uso/   # aguardando textos oficiais
    admin/                  # painel da equipe (Fase 5), sem o header do site
  components/
    ui/                     # componentes shadcn/ui
    layout/                 # header, menu mobile, footer
    sections/               # seções da home
    plans/                  # card e navegador de planos
    shared/                 # container, logo, títulos, página "em breve"
  config/site.ts            # nome, telefones, navegação, rotas
  config/hiring.ts          # regras provisórias da contratação (vencimentos, idade mínima)
  features/hiring/          # contratação: schemas, regra de negócio, server action, formulário
  features/leads/           # cadastros incompletos (nome + telefone da etapa 1)
  features/admin/           # painel: permissões, regras, sessão da equipe, ações e telas
  content/contract.ts       # texto do contrato (aguardando o texto oficial)
  server/                   # código só de servidor: criptografia, limitador, gravação
  components/motion/        # animações (entrada ao rolar, sequência)
  data/plans.seed.ts        # carga inicial dos planos (o site lê da tabela `plans`)
  lib/                      # acesso a dados, formatação, links de contato
  types/plan.ts             # modelo de plano (espelha a futura tabela `plans`)
tests/                      # testes (node --test)
```

## Contratação (Fase 2)

- Formulário em 5 etapas em `/contratar` (`src/features/hiring/`).
- Validação no cliente (por etapa) e **no servidor** (schema completo, fonte da verdade).
- O servidor relê o plano pelo id, copia nome e preço, e grava sempre com status **PENDENTE**.
- Proteções: chave de idempotência por formulário, botão bloqueado durante o envio, limite de 10 envios a cada 10 min por IP (em memória, provisório), campo-isca para bots, mensagem neutra para CPF com pedido em aberto.
- Senha do Wi-Fi criptografada com AES-256-GCM (`WIFI_ENCRYPTION_KEY`), nunca em texto puro.
- **Armazenamento provisório**: com `SERVICE_REQUESTS_STORE=local-file` as solicitações vão para `.data/service-requests.json` (fora do git). Só para demonstração local; na Fase 3 será trocado pelo Supabase.
- CEP: preenchimento automático opcional pela base pública ViaCEP (feito no navegador do visitante; se falhar, preenche-se manualmente).
- RG é opcional. Senha do Wi-Fi: 8 a 16 caracteres, com letras e números (exemplo exibido: `MinhaCasa2026`, configurável em `config/hiring.ts`).
- **Cadastro incompleto**: ao avançar da etapa 1, nome e telefone são gravados como lead `INCOMPLETO` (`.data/leads.json` no modo local). Se o cliente concluir, o lead vira `CONVERTIDO` com o protocolo. O formulário avisa o visitante dessa gravação.
- **Contrato**: a revisão mostra o painel do contrato. Para publicar, cole o texto em `src/content/contract.ts`, defina `version` e `available: true`; a partir daí o aceite do contrato passa a ser obrigatório e a versão aceita é gravada na solicitação.

## Banco de dados (Fase 3)

- Esquema: `supabase/migrations/0001_fase3_init.sql`. Aplique no SQL Editor do Supabase.
- RLS ligado em tudo. O público não acessa tabelas direto; o servidor grava com a chave `service_role`.
- A senha do Wi-Fi nunca é liberada para o papel `authenticated`.
- Para usar: `SERVICE_REQUESTS_STORE=supabase` no `.env.local`, com as chaves do projeto.
- Equipe (carga inicial): `node --env-file=.env.local scripts/seed-staff.mjs` cria as contas com a senha de `STAFF_SEED_PASSWORD` e marca a troca obrigatória no primeiro acesso. Não altera perfis que já existem. Nenhuma senha fica no código. Depois disso, use o painel.
- Planos (carga inicial): `node --env-file=.env.local --import ./tests/register.mjs scripts/sync-plans.ts` só insere planos que ainda não existem; nunca sobrescreve o que foi editado no painel.

## Área do cliente (Fase 4)

- Migração: `supabase/migrations/0002_fase4_area_cliente.sql` (clientes, assinaturas, solicitações de suporte; e-mail no pedido).
- Rotas em `/area-do-cliente`: entrar, início, meu plano, Wi-Fi, suporte, meus dados, troca de senha.
- Login por e-mail e senha (Supabase Auth, sessão em cookies). `src/middleware.ts` só renova a sessão; cada página e cada ação confere a sessão com `getClaims()` e exige cadastro de cliente.
- O cliente só **lê** pelo banco (RLS por conta). Abrir chamado, mostrar a senha do Wi-Fi e trocar a senha passam pelo servidor, com limite de tentativas.
- Senha do Wi-Fi: buscada só ao clicar em "Mostrar", some em 1 minuto, nunca vai no HTML.
- Aprovação: pelo painel (Contratações → Aprovar). Script de emergência, com a mesma regra: `node --env-file=.env.local --import ./tests/register.mjs scripts/approve-request.ts ITF-...` (não entra no registro de atividades). Cria a conta com senha provisória (mostrada uma vez) e troca obrigatória no primeiro acesso. Se o cliente já tiver acesso (segundo contrato), reaproveita a conta dele; se existir uma conta com o mesmo e-mail que não foi criada pela aprovação, recusa.
- Recomendado: desligar o cadastro público em Supabase → Authentication → Sign In / Providers ("Allow new users to sign up"). As contas de clientes são criadas só pela aprovação.
- Não incluído: recuperação de senha por e-mail. Pagamentos: ver Fase 7 (SGP).

## Painel da equipe (Fase 5)

- Migração: `supabase/migrations/0003_fase5_painel.sql` (conta ativa/inativa, observação da análise, registro de atividades; fecha as escritas diretas pela API).
- Rotas em `/admin`: entrar, painel, contratações (pedidos e cadastros não concluídos), clientes, planos, funcionários, atividades, minha conta.
- Perfis: **Administrador** (tudo) e **Atendente** (pedidos, clientes e chamados de suporte; sem planos, funcionários, atividades nem CPF/nascimento/e-mail do cliente). Regra única em `src/features/admin/permissions.ts`, conferida em cada Server Action.
- Toda escrita passa pelo servidor (chave `service_role`) depois da conferência de sessão e permissão; o banco não aceita escrita direta da equipe pela API.
- Registro de atividades: quem fez o quê e em qual registro, sem valores de dados pessoais. Ver a senha do Wi-Fi só funciona se o registro for gravado.
- Senhas provisórias (aprovação, nova senha do cliente, funcionário novo) aparecem uma única vez na tela; nunca em URL, log ou registro.
- Desativar funcionário bloqueia o login e o acesso ao banco na hora. Ninguém rebaixa nem desativa a própria conta, e sempre resta um administrador ativo.
- Planos: editados no painel, valem no site na hora (`revalidatePath`); não são apagados, só marcados como indisponíveis.
- Não incluído: mensagens prontas de WhatsApp (Fase 8). Mensalidades e vencimentos vêm do SGP (Fase 7).

## Chamados de suporte (Fase 6)

- Migração: `supabase/migrations/0004_fase6_suporte.sql` (resposta da equipe, data da resposta, responsável; registro de atividades aceita chamados).
- Versão básica de propósito: a conversa com o cliente acontece pelo **WhatsApp**. O site não tem chat.
- Painel → **Suporte** (`/admin/suporte`): todos os chamados de todos os clientes, abas (em aberto, novos, resolvidos e encerrados, todos) e busca por protocolo SUP-…, nome, CPF, telefone ou e-mail. Cada chamado mostra há quanto tempo está aberto, o responsável e um botão **Chamar no WhatsApp**.
- Atendimento (administrador e atendente): mudar a situação (em atendimento, resolvido, encerrado; resolvidos e encerrados podem ser reabertos) e, se quiser, deixar uma **resposta curta** que o cliente vê na Área do cliente. Quem salva passa a ser o responsável. Se outra pessoa alterou o chamado antes, nada é sobrescrito.
- O registro de atividades guarda a mudança de situação e se houve resposta, nunca o texto da resposta.
- O cliente lê todas as colunas dos próprios chamados: não guardar ali nada que seja só da equipe.
- Não incluído: conversa com várias mensagens, anexos, avisos automáticos por e-mail ou WhatsApp.

## Envio automático do cadastro ao SGP

Ao **aprovar** um pedido, o site também cria o cliente e o contrato no SGP (rota de pré-cadastro com ativação, **sem OS**) e liga o contrato à assinatura. Requisitos:

1. Migração `0007_sgp_precadastro.sql` aplicada.
2. `SGP_FORMA_COBRANCA_ID` definida (e, se quiser, `SGP_PORTADOR_ID`, `SGP_POP_ID`, `SGP_VENDEDOR_ID`). Sem ela o envio fica desligado.
3. Cada plano do site ligado ao plano correspondente do SGP (Planos → editar → "Plano no SGP"). O token do SGP precisa ter acesso às rotas `/api/precadastro/...`.

Detalhes:
- Login PPPoE no padrão `nome.sobrenome` (se já existir: `nome.sobrenome2`, `3`…). A senha do PPPoE é gerada e fica só no SGP.
- Rede e senha do Wi-Fi escolhidas pelo cliente vão na observação do cliente no SGP.
- O contrato nasce **Inativo** no SGP; as mensalidades só aparecem para o cliente depois que o contrato é ativado lá.
- Se o SGP falhar, a aprovação continua valendo. A ficha do cliente mostra o andamento: **Enviado**, **Conferir no SGP** (algo já existe lá: confira e vincule o contrato) ou **Não enviado** (botão "Tentar enviar de novo"). Reenviar é seguro: o SGP recusa CPF repetido.

## Importar cliente do SGP

Em **Clientes → Importar do SGP** (permissão `sgp.import`, migração `0006`), busca-se o CPF no SGP, escolhe-se o contrato e confere-se o formulário pré-preenchido. A importação cria cliente, assinatura ligada ao contrato e acesso com senha provisória (troca obrigatória no primeiro login). Se o CPF já tem cadastro, só a assinatura é adicionada. O Wi-Fi é opcional; sem ele as telas mostram "ainda não cadastrada".

## Central de pagamentos com o SGP (Fase 7)

- Escopo liberado pela empresa nesta fase (antes, SGP e PIX estavam fora): o cliente vê as mensalidades em aberto e paga com **PIX gerado pelo SGP** ou pelo boleto (2ª via). O pagamento vai direto do banco do cliente para a conta da empresa; o site não recebe nem guarda dinheiro, e a baixa é feita pelo próprio SGP.
- Migração: `supabase/migrations/0005_sgp_pagamentos.sql` (número do contrato do SGP na assinatura, quem vinculou e quando; um contrato só pode estar em uma assinatura).
- Configuração (somente servidor, no `.env.local`): `SGP_URL` (https), `SGP_APP` e `SGP_TOKEN` — token de aplicação gerado no SGP. Sem elas, as telas mostram "indisponível" e o WhatsApp.
- Painel → ficha do cliente → **Dados no SGP**: busca os contratos pelo CPF do cliente e mostra situação, plano e mensalidades em aberto. **Vincular** liga a assinatura do site ao contrato (o servidor confere de novo no SGP que o contrato é do mesmo CPF); **Desvincular** desfaz. As duas ações ficam no registro de atividades.
- Área do cliente → **Pagamentos** (`/area-do-cliente/pagamentos`): mensalidades em aberto (vencidas destacadas, valor atualizado pelo SGP), botão **Pagar com PIX** (QR Code + copia e cola), boleto e linha digitável, e as últimas pagas. O início mostra um resumo.
- Segurança: o token fica só no servidor; o número do contrato vem do vínculo gravado, nunca do navegador; cada fatura é conferida (mesmo contrato **e** mesmo CPF, ainda em aberto) antes de mostrar ou gerar o PIX; links do SGP só são exibidos se forem https e do mesmo endereço do SGP; das respostas do SGP só são lidos os campos usados (a consulta de cliente traz senhas que nunca saem do servidor); nada do conteúdo das respostas vai para o log.
- Chamadas usadas (`src/server/sgp/client.ts`): consultar cliente, listar títulos e gerar PIX de um título. Baixa, cancelamento, estorno, geração de títulos, ordens de serviço e chamados do SGP **não** são acessíveis pelo site.
- Não incluído: abrir chamados no SGP (depois), cartão de crédito, viabilidade por endereço (área rural segue pelo WhatsApp), gestão de ONU.

## Dados

- **Planos**: nomes, velocidades e preços vêm da tabela "PLANOS ITAFIBRA - MONTESE"
  fornecida pela empresa. Descrições e benefícios foram escritos de forma neutra e
  devem ser revisados pela direção. Ficam na tabela `plans` e são
  gerenciados pelo painel (`/admin/planos`).
- **Contato**: telefones (67) 99887-2422 e (67) 99901-0665. E-mail: em breve.
- Nenhuma informação institucional (história, CNPJ, endereço, números) foi inventada.

## Pendências de conteúdo

- Texto institucional oficial ("Sobre nós").
- E-mail oficial.
- Política de privacidade e termos de uso.
- Velocidade do plano "Sítio – via rádio" (preço: R$ 100,00).
- Texto oficial do contrato.
- Confirmação das descrições/benefícios dos planos.
