"use client";

import { Check, Copy, Eye, EyeOff, KeyRound, Loader2, Save } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Field, FormAlert, inputClass } from "@/features/customer-area/components/form-bits";

import { resetCustomerAccessAction, revealCustomerWifiAction, updateCustomerAction } from "../actions/customers";
import { TemporaryPassword } from "./temporary-password";

type CustomerFormValues = {
  fullName: string;
  cpf: string;
  rg: string;
  birthDate: string;
  phone: string;
  email: string;
};

/**
 * Correção de dados. Campos de identidade ficam bloqueados para quem não é
 * administrador — e o servidor recusa de qualquer forma.
 */
export function CustomerEditForm({
  customerId,
  initial,
  canEditIdentity,
}: {
  customerId: string;
  initial: CustomerFormValues;
  canEditIdentity: boolean;
}) {
  const [state, action, pending] = useActionState(updateCustomerAction, undefined);
  const values = (state && !state.ok ? state.values : undefined) as Partial<CustomerFormValues> | undefined;
  const v = { ...initial, ...values };
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  // Recria os campos quando o servidor devolve valores (React 19 reseta o formulário).
  const formKey = state ? (state.ok ? "salvo" : JSON.stringify(values ?? {})) : "inicial";

  const field = (name: keyof CustomerFormValues, label: string, props: React.ComponentProps<"input"> = {}, locked = false) => (
    <Field label={label} error={errors?.[name]} hint={locked ? "Só administrador pode alterar." : undefined}>
      {(a11y) => (
        <input {...a11y} {...props} name={name} defaultValue={v[name]} readOnly={locked} aria-readonly={locked} className={`${inputClass} read-only:bg-slate-50 read-only:text-slate-500`} />
      )}
    </Field>
  );

  return (
    <form key={formKey} action={action} noValidate className="space-y-5">
      <input type="hidden" name="customerId" value={customerId} />
      {state ? <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert> : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">{field("fullName", "Nome completo", { autoComplete: "off" })}</div>
        {field("cpf", "CPF", { inputMode: "numeric" }, !canEditIdentity)}
        {field("rg", "RG (opcional)")}
        {field("birthDate", "Data de nascimento (DD/MM/AAAA)", { inputMode: "numeric" }, !canEditIdentity)}
        {field("phone", "Telefone", { inputMode: "tel" })}
        <div className="sm:col-span-2">{field("email", "E-mail (login da Área do cliente)", { type: "email" }, !canEditIdentity)}</div>
      </div>
      <Button type="submit" disabled={pending} className="h-10 bg-brand-600 px-4 font-semibold hover:bg-brand-700">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
        {pending ? "Salvando…" : "Salvar alterações"}
      </Button>
    </form>
  );
}

/** Senha do Wi-Fi: só com clique, registrada, some sozinha em 60 s. */
export function StaffWifiSecret({ subscriptionId }: { subscriptionId: string }) {
  const [password, setPassword] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function hide() {
    if (timer.current) clearTimeout(timer.current);
    setPassword(null);
    setCopied(false);
  }

  function reveal() {
    setError(null);
    startTransition(async () => {
      const result = await revealCustomerWifiAction(subscriptionId);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setPassword(result.password);
      timer.current = setTimeout(hide, 60_000);
    });
  }

  async function copy() {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {password ? (
        <>
          <code className="rounded border bg-slate-50 px-2 py-1 font-mono text-sm text-navy-900">{password}</code>
          <Button type="button" variant="outline" size="sm" className="h-8" onClick={copy}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? "Copiada" : "Copiar"}
          </Button>
          <Button type="button" variant="ghost" size="sm" className="h-8" onClick={hide}>
            <EyeOff aria-hidden /> Ocultar
          </Button>
        </>
      ) : (
        <>
          <span className="font-mono text-sm tracking-widest text-slate-400" aria-hidden>
            ••••••••••
          </span>
          <Button type="button" variant="outline" size="sm" className="h-8" onClick={reveal} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Eye aria-hidden />}
            Mostrar senha
          </Button>
        </>
      )}
      {error ? <span role="alert" className="text-xs text-red-700">{error}</span> : null}
      {password ? <span className="w-full text-xs text-muted-foreground">Consulta registrada no histórico. Some em 1 minuto.</span> : null}
    </div>
  );
}

/** Nova senha provisória para o cliente (ex.: esqueceu a senha). */
export function ResetCustomerAccess({ customerId, email }: { customerId: string; email: string }) {
  const [state, action, pending] = useActionState(resetCustomerAccessAction, undefined);
  if (state?.ok && state.temporaryPassword) {
    return (
      <div className="space-y-3">
        <FormAlert tone="success">{state.message}</FormAlert>
        <TemporaryPassword password={state.temporaryPassword} login={email} />
      </div>
    );
  }
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm("Gerar nova senha provisória? A senha atual do cliente deixa de funcionar.")) e.preventDefault();
      }}
      className="space-y-3"
    >
      <input type="hidden" name="customerId" value={customerId} />
      {state && !state.ok ? <FormAlert>{state.message}</FormAlert> : null}
      <p className="text-sm text-muted-foreground">
        Para quando o cliente esquecer a senha. Ele vai criar uma nova no próximo acesso.
      </p>
      <Button type="submit" variant="outline" disabled={pending} className="h-9">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />}
        Gerar nova senha provisória
      </Button>
    </form>
  );
}
