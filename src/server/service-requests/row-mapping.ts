import type { NewServiceRequest, ServiceRequest } from "@/features/hiring/types";

/**
 * Conversão entre a linha da tabela `service_requests` e o modelo do app.
 * Sem "server-only" para poder ser usada também pelos scripts.
 */

export type ServiceRequestRow = {
  id: string;
  protocol: string;
  submission_key: string;
  status: ServiceRequest["status"];
  full_name: string;
  cpf: string;
  rg: string | null;
  birth_date: string;
  phone: string;
  email: string | null;
  cep: string;
  state: string;
  city: string;
  district: string;
  street: string;
  number: string;
  complement: string | null;
  reference: string | null;
  plan_id: string;
  plan_name: string;
  plan_speed_mbps: number | null;
  plan_monthly_price_cents: number;
  due_day: number;
  wifi_ssid: string;
  wifi_password_encrypted: string;
  consent_accepted_at: string;
  consent_version: string;
  contract_version: string | null;
  created_at: string;
  updated_at: string;
};

export function toServiceRequest(row: ServiceRequestRow): ServiceRequest {
  return {
    id: row.id,
    protocol: row.protocol,
    status: row.status,
    submissionKey: row.submission_key,
    applicant: {
      fullName: row.full_name,
      cpf: row.cpf,
      rg: row.rg,
      birthDate: row.birth_date,
      phone: row.phone,
      email: row.email ?? "",
    },
    address: {
      cep: row.cep,
      state: row.state,
      city: row.city,
      district: row.district,
      street: row.street,
      number: row.number,
      complement: row.complement,
      reference: row.reference,
    },
    plan: {
      id: row.plan_id,
      name: row.plan_name,
      speedMbps: row.plan_speed_mbps,
      monthlyPriceCents: row.plan_monthly_price_cents,
    },
    dueDay: row.due_day,
    wifi: { ssid: row.wifi_ssid, passwordEncrypted: row.wifi_password_encrypted },
    consent: {
      acceptedAt: row.consent_accepted_at,
      version: row.consent_version,
      contractVersion: row.contract_version,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toServiceRequestRow(input: NewServiceRequest) {
  return {
    protocol: input.protocol,
    submission_key: input.submissionKey,
    status: input.status,
    full_name: input.applicant.fullName,
    cpf: input.applicant.cpf,
    rg: input.applicant.rg,
    birth_date: input.applicant.birthDate,
    phone: input.applicant.phone,
    email: input.applicant.email,
    cep: input.address.cep,
    state: input.address.state,
    city: input.address.city,
    district: input.address.district,
    street: input.address.street,
    number: input.address.number,
    complement: input.address.complement,
    reference: input.address.reference,
    plan_id: input.plan.id,
    plan_name: input.plan.name,
    plan_speed_mbps: input.plan.speedMbps,
    plan_monthly_price_cents: input.plan.monthlyPriceCents,
    due_day: input.dueDay,
    wifi_ssid: input.wifi.ssid,
    wifi_password_encrypted: input.wifi.passwordEncrypted,
    consent_accepted_at: input.consent.acceptedAt,
    consent_version: input.consent.version,
    contract_version: input.consent.contractVersion,
  };
}
