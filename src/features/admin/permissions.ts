/**
 * Perfis da equipe e o que cada um pode fazer. Regra única, usada pelas
 * telas (para esconder o que não se aplica) e — principalmente — por cada
 * Server Action, que confere a permissão de novo no servidor.
 */

export type StaffRole = "admin" | "atendente";

export const staffRoleLabels: Record<StaffRole, string> = {
  admin: "Administrador",
  atendente: "Atendente",
};

const BOTH: readonly StaffRole[] = ["admin", "atendente"];
const ADMIN: readonly StaffRole[] = ["admin"];

export const PERMISSIONS = {
  /** Ver e analisar pedidos de contratação e cadastros incompletos */
  "requests.manage": BOTH,
  /** Aprovar pedido (cria o acesso do cliente) */
  "requests.approve": BOTH,
  /** Ver clientes, assinaturas e solicitações de suporte */
  "customers.view": BOTH,
  /** Corrigir nome, telefone e RG */
  "customers.edit-basic": BOTH,
  /** Corrigir CPF, data de nascimento e e-mail de login */
  "customers.edit-identity": ADMIN,
  /** Gerar nova senha provisória para o cliente */
  "customers.reset-access": BOTH,
  /** Mudar status da assinatura (instalada, suspensa, cancelada) */
  "subscriptions.status": BOTH,
  /** Ver a senha do Wi-Fi do cliente (sempre registrado) */
  "wifi.reveal": BOTH,
  /** Atender chamados de suporte (situação e resposta curta ao cliente) */
  "support.manage": BOTH,
  /** Ver os dados do cliente no SGP (contratos e mensalidades) */
  "sgp.view": BOTH,
  /** Ligar/desligar a assinatura do site a um contrato do SGP (sempre registrado) */
  "sgp.link": BOTH,
  /** Importar do SGP um cliente que ainda não está no site (cria o acesso) */
  "sgp.import": BOTH,
  /** Criar e editar planos */
  "plans.manage": ADMIN,
  /** Cadastrar, desativar e trocar perfil de funcionários */
  "staff.manage": ADMIN,
  /** Ver o registro de atividades da equipe */
  "audit.view": ADMIN,
} as const satisfies Record<string, readonly StaffRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: StaffRole | null | undefined, permission: Permission): boolean {
  if (role !== "admin" && role !== "atendente") return false;
  return (PERMISSIONS[permission] as readonly StaffRole[]).includes(role);
}

/* ---------------------- Regras para gerir a equipe ---------------------- */

export type StaffChange = {
  actorId: string;
  target: { userId: string; role: StaffRole; active: boolean };
  next: { role: StaffRole; active: boolean };
  /** Administradores ativos hoje (incluindo o alvo, se for um) */
  activeAdminCount: number;
};

/**
 * Impede que a equipe fique sem administrador ou que alguém se tranque
 * para fora: ninguém rebaixa nem desativa a própria conta, e sempre resta
 * pelo menos um administrador ativo.
 */
export function checkStaffChange(change: StaffChange): { ok: true } | { ok: false; message: string } {
  const { actorId, target, next, activeAdminCount } = change;
  const isSelf = actorId === target.userId;

  if (isSelf && !next.active) return { ok: false, message: "Você não pode desativar a sua própria conta." };
  if (isSelf && target.role === "admin" && next.role !== "admin") {
    return { ok: false, message: "Você não pode tirar o seu próprio perfil de administrador." };
  }

  const wasActiveAdmin = target.role === "admin" && target.active;
  const staysActiveAdmin = next.role === "admin" && next.active;
  if (wasActiveAdmin && !staysActiveAdmin && activeAdminCount <= 1) {
    return { ok: false, message: "A equipe precisa de pelo menos um administrador ativo." };
  }
  return { ok: true };
}
