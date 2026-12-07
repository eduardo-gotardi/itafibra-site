import {
  buildPppoeLogin,
  buildPrecadastroFields,
  findDueDayId,
  interpretPrecadastro,
  type PrecadastroConfig,
} from "@/features/payments/sgp-precadastro";

/**
 * Envia ao SGP a assinatura de um pedido aprovado: cria cliente + contrato
 * (pré-cadastro com ativação) e liga o contrato à assinatura do site.
 *
 * Usada logo depois da aprovação e pelo botão "Enviar ao SGP" da ficha.
 * Reenviar é seguro: o SGP recusa um segundo cliente com o mesmo CPF.
 *
 * Estados gravados na assinatura:
 *  - enviado  → contrato criado e ligado;
 *  - pendente → algo foi criado (ou já existia) no SGP e precisa ser
 *               conferido lá; depois a equipe liga o contrato pela ficha.
 *               Não oferece reenvio;
 *  - erro     → nada foi criado (configuração, recusa, SGP fora do ar);
 *               pode tentar de novo.
 */

export type SyncStatus = "enviando" | "enviado" | "pendente" | "erro";

export type SubscriptionForSgp = {
  id: string;
  protocol: string | null;
  planId: string;
  planName: string;
  dueDay: number;
  contractId: number | null;
  syncStatus: SyncStatus | null;
  syncMessage: string | null;
  syncAt: string | null;
  customer: { fullName: string; cpf: string; rg: string | null; birthDate: string; phone: string; email: string };
  address: {
    cep: string;
    state: string;
    city: string;
    district: string;
    street: string;
    number: string;
    complement: string | null;
    reference: string | null;
  };
  wifi: { ssid: string; passwordEncrypted: string } | null;
};

export type SyncPatch = {
  status: Exclude<SyncStatus, "enviando">;
  message: string;
  precadastroId?: number | null;
  clientId?: number | null;
  login?: string | null;
};

export type SendToSgpDeps = {
  config: PrecadastroConfig | null;
  loadSubscription: (id: string) => Promise<SubscriptionForSgp | null>;
  findSgpPlanId: (planId: string) => Promise<number | null>;
  /** Marca "enviando" só se o estado ainda for o lido (evita dois envios ao mesmo tempo). */
  claim: (id: string, seen: { status: SyncStatus | null; at: string | null }) => Promise<boolean>;
  finish: (id: string, patch: SyncPatch) => Promise<void>;
  /** Liga o contrato à assinatura se ela ainda não tiver contrato. */
  linkContract: (id: string, contractId: number) => Promise<"ok" | "taken" | "changed">;
  /** Números dos contratos deste CPF no SGP (já conferidos pelo CPF). */
  contractsOfCpf: (cpf: string) => Promise<number[]>;
  listDueDays: () => Promise<unknown>;
  createPrecadastro: (fields: Record<string, string | number>) => Promise<{ status: number; json: unknown }>;
  decrypt: (payload: string) => string;
  generateSecret: () => string;
  /** Tipo do erro de rede/SGP (para escolher a mensagem). */
  errorKind: (error: unknown) => "timeout" | "auth" | "other";
  now: () => Date;
};

export type SendToSgpResult =
  | { status: "enviado"; message: string; contractId: number; login: string | null; already: boolean }
  | { status: "pendente" | "erro"; message: string; already: boolean }
  | { status: "busy" | "skipped"; message: string };

const STALE_MS = 3 * 60_000;
const MAX_LOGIN_ATTEMPTS = 6;

export async function sendSubscriptionToSgp(subscriptionId: string, deps: SendToSgpDeps): Promise<SendToSgpResult> {
  if (!deps.config) return { status: "skipped", message: "O envio automático ao SGP não está configurado." };

  const sub = await deps.loadSubscription(subscriptionId);
  if (!sub) return { status: "skipped", message: "Assinatura não encontrada." };

  if (sub.contractId) {
    return { status: "enviado", message: `Já ligada ao contrato ${sub.contractId} do SGP.`, contractId: sub.contractId, login: null, already: true };
  }
  if (sub.syncStatus === "pendente") {
    return { status: "pendente", message: sub.syncMessage ?? "Pendente de conferência no SGP.", already: true };
  }
  if (sub.syncStatus === "enviando" || sub.syncStatus === "enviado") {
    // "enviado" sem contrato = vínculo desfeito pela equipe depois: não reenviar sozinho.
    const age = sub.syncAt ? deps.now().getTime() - new Date(sub.syncAt).getTime() : Infinity;
    if (sub.syncStatus === "enviado" || age < STALE_MS) {
      return sub.syncStatus === "enviado"
        ? { status: "pendente", message: "Já foi enviado ao SGP antes. Vincule o contrato pelo quadro Dados no SGP.", already: true }
        : { status: "busy", message: "O envio ao SGP já está em andamento. Recarregue a página em instantes." };
    }
  }

  if (!(await deps.claim(sub.id, { status: sub.syncStatus, at: sub.syncAt }))) {
    return { status: "busy", message: "O envio ao SGP já está em andamento. Recarregue a página em instantes." };
  }

  const done = async (patch: SyncPatch): Promise<SendToSgpResult> => {
    await deps.finish(sub.id, patch);
    return { status: patch.status, message: patch.message, already: false } as SendToSgpResult;
  };

  try {
    const sgpPlanId = await deps.findSgpPlanId(sub.planId);
    if (!sgpPlanId) {
      return done({
        status: "erro",
        message: `O plano "${sub.planName}" não está ligado a um plano do SGP. Ligue em Planos → editar plano e tente de novo.`,
      });
    }

    const existing = await deps.contractsOfCpf(sub.customer.cpf);
    if (existing.length) {
      return done({
        status: "pendente",
        message: `Este CPF já tem contrato no SGP (${existing.slice(0, 3).join(", ")}). Nada foi criado: vincule o contrato certo no quadro Dados no SGP.`,
      });
    }

    const dueDayId = findDueDayId(await deps.listDueDays(), sub.dueDay);
    if (!dueDayId) return done({ status: "erro", message: `O SGP não tem vencimento no dia ${sub.dueDay}. Cadastre esse dia no SGP e tente de novo.` });

    let wifi: { ssid: string; password: string } | null = null;
    if (sub.wifi) {
      try {
        wifi = { ssid: sub.wifi.ssid, password: deps.decrypt(sub.wifi.passwordEncrypted) };
      } catch {
        wifi = null; // sem a senha, o cadastro segue; a equipe vê o Wi-Fi pelo painel
      }
    }

    const serviceSecret = deps.generateSecret();
    let lastLogin = "";
    for (let attempt = 1; attempt <= MAX_LOGIN_ATTEMPTS; attempt++) {
      const login = buildPppoeLogin(sub.customer.fullName, attempt);
      if (!login) return done({ status: "erro", message: "Não foi possível montar o login PPPoE a partir do nome do cliente." });
      lastLogin = login;

      const response = await deps.createPrecadastro(
        buildPrecadastroFields(
          {
            protocol: sub.protocol,
            fullName: sub.customer.fullName,
            cpf: sub.customer.cpf,
            rg: sub.customer.rg,
            birthDate: sub.customer.birthDate,
            phone: sub.customer.phone,
            email: sub.customer.email,
            address: sub.address,
            sgpPlanId,
            dueDayId,
            login,
            serviceSecret,
            wifi,
          },
          deps.config,
        ),
      );
      const outcome = interpretPrecadastro(response.status, response.json);

      switch (outcome.kind) {
        case "login-exists":
          continue;
        case "contract": {
          const ids = { precadastroId: outcome.precadastroId, clientId: outcome.clientId, login };
          const confirmed = (await deps.contractsOfCpf(sub.customer.cpf)).includes(outcome.contractId);
          if (!confirmed) {
            return done({
              ...ids,
              status: "pendente",
              message: `O SGP informou o contrato ${outcome.contractId}, mas ele não aparece pelo CPF do cliente. Confira no SGP antes de vincular.`,
            });
          }
          const link = await deps.linkContract(sub.id, outcome.contractId);
          if (link !== "ok") {
            return done({
              ...ids,
              status: "pendente",
              message: `Contrato ${outcome.contractId} criado no SGP, mas não foi possível ligá-lo a esta assinatura. Confira no quadro Dados no SGP.`,
            });
          }
          await deps.finish(sub.id, { ...ids, status: "enviado", message: `Contrato ${outcome.contractId} criado no SGP (login ${login}).` });
          return {
            status: "enviado",
            message: `Contrato ${outcome.contractId} criado no SGP (login ${login}).`,
            contractId: outcome.contractId,
            login,
            already: false,
          };
        }
        case "client-only":
          return done({
            precadastroId: outcome.precadastroId,
            clientId: outcome.clientId,
            login,
            status: "pendente",
            message: `O SGP criou o cliente${outcome.clientId ? ` (ID ${outcome.clientId})` : ""}, mas não o contrato. Termine o cadastro no SGP e depois vincule o contrato aqui.`,
          });
        case "cpf-exists":
          return done({
            login,
            status: "pendente",
            message: "O SGP já tem um cliente com este CPF (talvez sem contrato). Confira no SGP e depois vincule o contrato aqui.",
          });
        case "rejected":
          return done({ status: "erro", message: `O SGP recusou o cadastro (código ${outcome.status}). Confira os dados do cliente e tente de novo.` });
        case "invalid":
          return done({
            status: "erro",
            message: "O SGP deu uma resposta inesperada. Confira no SGP se o cliente entrou; se não, tente de novo (CPF repetido é recusado, nada duplica).",
          });
      }
    }
    return done({ status: "erro", message: `Os logins ${buildPppoeLogin(sub.customer.fullName)} até ${lastLogin} já existem no SGP. Cadastre por lá.` });
  } catch (error) {
    const kind = deps.errorKind(error);
    const message =
      kind === "timeout"
        ? "O SGP não respondeu a tempo. Confira no SGP se o cliente entrou; se não, tente de novo (CPF repetido é recusado, nada duplica)."
        : kind === "auth"
          ? "O SGP recusou o token. Confira se o token tem permissão para as rotas de pré-cadastro."
          : "Não foi possível falar com o SGP agora. Tente de novo em instantes.";
    await deps.finish(sub.id, { status: "erro", message }).catch(() => undefined);
    return { status: "erro", message, already: false };
  }
}
