/**
 * Variáveis públicas do Supabase. A chave "publishable" substitui a antiga
 * "anon"; aceitamos os dois nomes para não exigir mudança no .env.local.
 * (Sem "server-only": este arquivo também é usado pelo middleware.)
 */
export function supabasePublicEnv(): { url: string; publishableKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !publishableKey) return null;
  return { url, publishableKey };
}
