import type { NextConfig } from "next";

/**
 * Cabeçalhos de segurança em todas as páginas.
 * A CSP é parcial de propósito: só regras que não dependem dos scripts do
 * Next (proibir o site dentro de outro site, plugins e formulários externos).
 */
const securityHeaders = [
  // Ninguém pode abrir o site dentro de outro (evita golpe de "clique escondido")
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  // O navegador não "adivinha" o tipo dos arquivos
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Links para fora levam só o domínio, nunca o caminho (que pode ter protocolo, IDs…)
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // O site não usa câmera, microfone, localização nem pagamento pelo navegador
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  // Sempre https (2 anos)
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
