import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Panel } from "@/features/customer-area/components/ui";
import { WifiSecret } from "@/features/customer-area/components/wifi-secret";
import { addressLine, getSubscriptions } from "@/features/customer-area/data";
import { requireCustomer } from "@/features/customer-area/session";

export const metadata: Metadata = { title: "Wi-Fi · Área do cliente" };

export default async function WifiPage() {
  const context = await requireCustomer();
  const subscriptions = await getSubscriptions(context);

  return (
    <>
      {subscriptions.length === 0 ? (
        <Panel title="Wi-Fi">
          <p className="text-sm text-muted-foreground">Nenhuma rede cadastrada para a sua conta.</p>
        </Panel>
      ) : (
        subscriptions.map((s) => (
          <Panel
            key={s.id}
            title="Sua rede Wi-Fi"
            description={subscriptions.length > 1 ? addressLine(s.address) : undefined}
          >
            {s.wifiSsid ? (
              <div className="space-y-5">
                <div>
                  <p className="text-[13px] text-muted-foreground">Nome da rede</p>
                  <p className="mt-0.5 font-mono text-[15px] font-medium text-navy-900">{s.wifiSsid}</p>
                </div>
                <div>
                  <p className="mb-1.5 text-[13px] text-muted-foreground">Senha</p>
                  <WifiSecret subscriptionId={s.id} />
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Os dados do seu Wi-Fi ainda não foram cadastrados aqui. Se precisar do nome ou da senha da rede, fale com a
                equipe pelo WhatsApp.
              </p>
            )}
          </Panel>
        ))
      )}

      <div className="flex items-start gap-3 rounded-lg border bg-white p-5 text-sm leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
        <p>
          A senha fica guardada de forma criptografada e só aparece quando você pede. Para trocar o nome ou a senha
          da rede,{" "}
          <Link href="/area-do-cliente/suporte" className="font-medium text-brand-600 underline-offset-4 hover:underline">
            abra uma solicitação
          </Link>{" "}
          com o assunto “Wi-Fi”.
        </p>
      </div>
    </>
  );
}
