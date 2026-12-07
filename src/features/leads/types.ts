/**
 * Cadastro incompleto (lead): nome e telefone de quem começou a contratação
 * e ainda não enviou o pedido. Usado pela equipe para retomar o contato.
 * Espelha a futura tabela `leads` (Fase 3). Guarda somente o mínimo
 * necessário — nada de CPF, RG ou endereço.
 */
export type LeadStatus = "INCOMPLETO" | "CONVERTIDO" | "CONTATADO" | "DESCARTADO";

export type Lead = {
  id: string;
  /** Mesma chave da sessão do formulário de contratação */
  submissionKey: string;
  source: "contratacao";
  status: LeadStatus;
  fullName: string;
  /** Somente dígitos, com DDD */
  phone: string;
  /** Plano que estava selecionado, se houver */
  planId: string | null;
  /** Protocolo do pedido, quando o cadastro é concluído */
  protocol: string | null;
  /** Versão do aviso exibido ao visitante no momento da coleta */
  noticeVersion: string;
  createdAt: string;
  updatedAt: string;
};

export type LeadInput = Pick<Lead, "submissionKey" | "fullName" | "phone" | "planId" | "noticeVersion">;
