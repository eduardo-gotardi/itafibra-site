import "server-only";

import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

import { SupabaseNotConfiguredError } from "./admin-client";
import { supabasePublicEnv } from "./env";

/**
 * Cliente com a sessão do usuário (cookies). Usa a chave publishable, então
 * toda leitura passa pela RLS do banco. Criar um por requisição.
 */
export async function createSessionClient(): Promise<SupabaseClient> {
  const env = supabasePublicEnv();
  if (!env) throw new SupabaseNotConfiguredError();
  const cookieStore = await cookies();

  return createServerClient(env.url, env.publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Server Components não gravam cookies; o middleware renova a sessão.
        }
      },
    },
  });
}
