import type { ContactPhone } from "@/config/site";

export function telHref(phone: ContactPhone): string {
  return `tel:+${phone.e164}`;
}

/**
 * Link oficial do WhatsApp (wa.me). Apenas abre a conversa no app do
 * visitante; nenhuma mensagem é enviada automaticamente.
 */
export function whatsappHref(phone: ContactPhone, message?: string): string {
  const base = `https://wa.me/${phone.e164}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
