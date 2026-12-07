import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { supabasePublicEnv } from "@/server/supabase/env";

/**
 * Renova a sessão do Supabase na área do cliente e no painel da equipe. A
 * proteção de verdade (sessão válida + cadastro de cliente ou perfil da
 * equipe + permissão) é feita em cada página e em cada Server Action; aqui
 * só mantemos os cookies em dia.
 */
export async function middleware(request: NextRequest) {
  const env = supabasePublicEnv();
  if (!env) return NextResponse.next({ request });

  let response = NextResponse.next({ request });

  const supabase = createServerClient(env.url, env.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
      },
    },
  });

  // Valida e, se preciso, renova o token. Não confiar em getSession() aqui.
  await supabase.auth.getClaims();

  return response;
}

export const config = {
  matcher: ["/area-do-cliente/:path*", "/admin/:path*"],
};
