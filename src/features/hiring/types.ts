/**
 * Solicitação de contratação. Espelha a futura tabela `service_requests`
 * (Fase 3). Dados pessoais ficam aqui até a aprovação; ao aprovar (Fase 5)
 * eles geram registros em `customers` e `subscriptions`.
 */

export type ServiceRequestStatus =
  | "PENDENTE"
  | "EM_ANALISE"
  | "CORRECAO_SOLICITADA"
  | "APROVADA"
  | "REJEITADA"
  | "CANCELADA";

/** Status que contam como "pedido em aberto" para evitar duplicidade. */
export const OPEN_STATUSES: readonly ServiceRequestStatus[] = ["PENDENTE", "EM_ANALISE", "CORRECAO_SOLICITADA"];

export type ServiceRequest = {
  id: string;
  protocol: string;
  status: ServiceRequestStatus;
  submissionKey: string;

  applicant: {
    fullName: string;
    /** Somente dígitos */
    cpf: string;
    /** Normalizado (dígitos e X). Opcional. */
    rg: string | null;
    /** ISO YYYY-MM-DD */
    birthDate: string;
    /** Somente dígitos, com DDD */
    phone: string;
    /** Minúsculo. Login da área do cliente. */
    email: string;
  };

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

  /** Plano escolhido + cópia dos dados no momento do pedido */
  plan: {
    id: string;
    name: string;
    speedMbps: number | null;
    monthlyPriceCents: number;
  };
  dueDay: number;

  wifi: {
    ssid: string;
    /** Senha criptografada (AES-256-GCM). Nunca exibir em listagens. */
    passwordEncrypted: string;
  };

  consent: {
    acceptedAt: string;
    /** Versão do texto de consentimento/termos */
    version: string;
    /** Versão do contrato aceito; null enquanto o contrato oficial não foi publicado */
    contractVersion: string | null;
  };

  createdAt: string;
  updatedAt: string;
};

export type NewServiceRequest = Omit<ServiceRequest, "id" | "createdAt" | "updatedAt">;
