"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, ArrowLeft, ArrowRight, Check, Loader2, MessageCircle, Send } from "lucide-react";
import { motion } from "motion/react";
import { type FieldPath, FormProvider, type Resolver, useForm, useWatch } from "react-hook-form";

import { buttonVariants } from "@/components/ui/button";
import { easeOutQuint } from "@/components/motion/tokens";
import { siteConfig } from "@/config/site";
import { whatsappHref } from "@/lib/contact";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import { uuidV4 } from "@/lib/uuid";
import { type Plan, planCategoryLabels } from "@/types/plan";

import { saveIncompleteLeadAction, submitHiringRequest } from "../actions";
import {
  addressSchema,
  confirmationSchema,
  type HiringFormValues,
  personalSchema,
  planSchema,
  stepFields,
  wifiSchema,
} from "../schema";
import { ReviewStep } from "./review-step";
import { AddressStep, PersonalStep, PlanStep, WifiStep } from "./steps";

const STEPS = [
  {
    key: "personal",
    title: "Dados pessoais",
    description: "Informe os dados do titular do contrato.",
    schema: personalSchema,
  },
  { key: "address", title: "Endereço", description: "Onde a internet será instalada.", schema: addressSchema },
  { key: "plan", title: "Plano", description: "Escolha o plano e o dia de vencimento.", schema: planSchema },
  { key: "wifi", title: "Wi-Fi", description: "Como você quer que a sua rede apareça.", schema: wifiSchema },
  {
    key: "confirmation",
    title: "Confirmação",
    description: "Revise os dados antes de enviar.",
    schema: confirmationSchema,
  },
] as const;

const LAST = STEPS.length - 1;

function emptyValues(planId: string): HiringFormValues {
  return {
    fullName: "",
    cpf: "",
    rg: "",
    birthDate: "",
    phone: "",
    email: "",
    cep: "",
    state: "",
    city: "",
    district: "",
    street: "",
    number: "",
    complement: "",
    reference: "",
    planId,
    dueDay: "",
    wifiSsid: "",
    wifiPassword: "",
    acceptTerms: false,
    acceptContract: false,
    submissionKey: uuidV4(),
    hpExtra: "",
  };
}

function stepOfField(field: string): number {
  const index = STEPS.findIndex((s) => (stepFields[s.key] as readonly string[]).includes(field));
  return index === -1 ? 0 : index;
}

export function HiringForm({ plans, initialPlanId }: { plans: Plan[]; initialPlanId?: string }) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const [protocol, setProtocol] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const submittingRef = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  const alertRef = useRef<HTMLDivElement>(null);

  // Leva o aviso do servidor para a área visível (no celular ele fica abaixo da revisão).
  useEffect(() => {
    if (serverMessage) alertRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [serverMessage]);

  // O resolver valida apenas o schema da etapa atual.
  const stepRef = useRef(0);
  stepRef.current = step;
  const resolver = useCallback<Resolver<HiringFormValues>>(
    (values, context, options) =>
      (zodResolver(STEPS[stepRef.current].schema) as unknown as Resolver<HiringFormValues>)(values, context, options),
    [],
  );

  const [initialValues] = useState(() => emptyValues(initialPlanId ?? ""));
  const form = useForm<HiringFormValues>({
    resolver,
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: initialValues,
  });

  const goTo = useCallback((target: number) => {
    setServerMessage(null);
    setDirection(target > stepRef.current ? 1 : -1);
    setStep(target);
  }, []);

  // Acessibilidade: ao trocar de etapa, leva o foco ao título e o topo do formulário à vista.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const top = topRef.current;
    if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ behavior: "smooth", block: "start" });
    headingRef.current?.focus({ preventScroll: true });
  }, [step, protocol]);

  const next = async () => {
    const fields = stepFields[STEPS[step].key] as unknown as FieldPath<HiringFormValues>[];
    const valid = await form.trigger(fields, { shouldFocus: true });
    if (!valid) return;
    if (step === 0) {
      // Guarda nome + telefone como cadastro incompleto, sem travar a navegação.
      const v = form.getValues();
      void saveIncompleteLeadAction({
        submissionKey: v.submissionKey,
        fullName: v.fullName,
        phone: v.phone,
        planId: v.planId,
        hpExtra: v.hpExtra,
      }).catch(() => undefined);
    }
    goTo(Math.min(step + 1, LAST));
  };

  // handleSubmit valida a etapa final; os valores enviados são os do formulário inteiro
  // (o resolver por etapa devolve apenas os campos da etapa atual).
  const onSubmit = form.handleSubmit(() => {
    if (submittingRef.current) return; // proteção extra contra duplo clique
    const values = form.getValues();
    submittingRef.current = true;
    setServerMessage(null);

    startTransition(async () => {
      try {
        const result = await submitHiringRequest(values);
        if (result.ok) {
          setProtocol(result.protocol);
          form.reset(emptyValues("")); // remove os dados pessoais da memória do formulário
          return;
        }
        setServerMessage(result.message);
        if (result.fieldErrors) {
          const entries = Object.entries(result.fieldErrors);
          for (const [field, message] of entries) {
            form.setError(field as FieldPath<HiringFormValues>, { type: "server", message });
          }
          const firstStep = Math.min(...entries.map(([field]) => stepOfField(field)));
          if (firstStep < LAST) goTo(firstStep);
        }
      } catch {
        setServerMessage("Não foi possível enviar agora. Verifique sua conexão e tente novamente.");
      } finally {
        submittingRef.current = false;
      }
    });
  });

  if (protocol) return <SuccessView protocol={protocol} headingRef={headingRef} />;

  const current = STEPS[step];

  return (
    <FormProvider {...form}>
      <div ref={topRef} className="grid scroll-mt-24 gap-8 lg:grid-cols-[1fr_320px] lg:items-start">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (step === LAST) void onSubmit(e);
            else void next();
          }}
          className="min-w-0 rounded-xl border bg-white shadow-sm shadow-navy-900/[0.03]"
        >
          <Stepper step={step} onGoBack={goTo} />

          <div className="px-5 py-7 sm:px-8 sm:py-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-brand-600">
              Etapa {step + 1} de {STEPS.length}
            </p>
            <h2 ref={headingRef} tabIndex={-1} className="mt-2 text-2xl font-semibold text-navy-900 outline-none">
              {current.title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{current.description}</p>

            {/* Campo-isca para bots: invisível para pessoas e leitores de tela */}
            <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>
                Não preencha
                <input tabIndex={-1} autoComplete="off" {...form.register("hpExtra")} />
              </label>
            </div>

            <div className="relative mt-7">
              {/* A etapa nova entra na hora (sem esperar a saída da anterior): mais ágil e não trava se o navegador pausar animações. */}
              <motion.div
                key={current.key}
                initial={firstRender.current ? false : { opacity: 0, x: direction * 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.25, ease: easeOutQuint }}
              >
                {step === 0 && <PersonalStep />}
                {step === 1 && <AddressStep />}
                {step === 2 && <PlanStep plans={plans} />}
                {step === 3 && <WifiStep />}
                {step === 4 && <ReviewStep plans={plans} goTo={goTo} />}
              </motion.div>
            </div>

            {serverMessage ? (
              <div
                ref={alertRef}
                role="alert"
                className="mt-6 flex gap-2.5 rounded-md border border-destructive/30 bg-destructive/5 p-3.5 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                {serverMessage}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col-reverse gap-3 border-t bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => goTo(step - 1)}
                disabled={isPending}
                className={cn(buttonVariants({ variant: "ghost" }), "h-11 px-4 text-slate-700")}
              >
                <ArrowLeft aria-hidden />
                Voltar
              </button>
            ) : (
              <span className="hidden sm:block" />
            )}

            {step < LAST ? (
              <button type="submit" className={cn(buttonVariants(), "h-11 px-6 font-semibold")}>
                Continuar
                <ArrowRight
                  aria-hidden
                  className="transition-transform duration-200 group-hover/button:translate-x-0.5"
                />
              </button>
            ) : (
              <button
                type="submit"
                disabled={isPending}
                aria-busy={isPending}
                className={cn(buttonVariants(), "h-11 px-6 font-semibold")}
              >
                {isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
                {isPending ? "Enviando…" : "Enviar solicitação"}
              </button>
            )}
          </div>
        </form>

        <PlanSummary plans={plans} control={form.control} />
      </div>
    </FormProvider>
  );
}

/* --------------------------- Indicador ----------------------------- */

function Stepper({ step, onGoBack }: { step: number; onGoBack: (s: number) => void }) {
  return (
    <div className="border-b px-5 pt-5 pb-4 sm:px-8">
      <div className="h-1 overflow-hidden rounded-full bg-slate-100" aria-hidden>
        <motion.div
          className="h-full origin-left rounded-full bg-brand-600"
          initial={false}
          animate={{ scaleX: (step + 1) / STEPS.length }}
          transition={{ duration: 0.4, ease: easeOutQuint }}
        />
      </div>
      <ol className="mt-4 flex justify-between gap-2" aria-label="Etapas da contratação">
        {STEPS.map((s, i) => {
          const done = i < step;
          const active = i === step;
          const content = (
            <>
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors duration-300",
                  done && "border-brand-600 bg-brand-600 text-white",
                  active && "border-brand-600 bg-white text-brand-700 ring-3 ring-brand-100",
                  !done && !active && "border-slate-200 bg-white text-slate-400",
                )}
              >
                {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : i + 1}
              </span>
              <span
                className={cn(
                  "hidden text-[13px] font-medium md:inline",
                  active ? "text-navy-900" : done ? "text-slate-600" : "text-slate-400",
                )}
              >
                {s.title}
              </span>
              <span className="sr-only">
                {s.title}
                {done ? " (concluída)" : active ? " (atual)" : ""}
              </span>
            </>
          );
          return (
            <li key={s.key} aria-current={active ? "step" : undefined} className="flex min-w-0 items-center">
              {done ? (
                <button
                  type="button"
                  onClick={() => onGoBack(i)}
                  className="flex items-center gap-2 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {content}
                </button>
              ) : (
                <span className="flex items-center gap-2">{content}</span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ---------------------------- Resumo ------------------------------- */

function PlanSummary({
  plans,
  control,
}: {
  plans: Plan[];
  control: ReturnType<typeof useForm<HiringFormValues>>["control"];
}) {
  const planId = useWatch({ control, name: "planId" });
  const dueDay = useWatch({ control, name: "dueDay" });
  const plan = plans.find((p) => p.id === planId);

  return (
    <aside className="space-y-4 lg:sticky lg:top-24">
      <div className="rounded-xl border bg-white p-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Plano escolhido</p>
        {plan ? (
          <div className="mt-3">
            <p className="text-xs text-muted-foreground">{planCategoryLabels[plan.category]}</p>
            <p className="mt-0.5 text-lg font-semibold text-navy-900">
              {plan.name}
              {plan.speedMbps ? (
                <span className="ml-2 font-mono text-sm text-brand-600">{plan.speedMbps} Mbps</span>
              ) : null}
            </p>
            <p className="mt-3 font-heading text-2xl font-semibold text-navy-900">
              {formatBRL(plan.monthlyPriceCents)}
              <span className="ml-1 font-sans text-sm font-normal text-muted-foreground">/mês</span>
            </p>
            {dueDay ? <p className="mt-1 text-sm text-muted-foreground">Vencimento todo dia {dueDay}</p> : null}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">Você escolhe o plano na etapa 3.</p>
        )}
      </div>
      <div className="rounded-xl border bg-slate-50 p-5 text-sm text-slate-600">
        <p className="font-medium text-navy-900">Como funciona</p>
        <ol className="mt-3 list-decimal space-y-1.5 pl-4">
          <li>Você envia a solicitação.</li>
          <li>Nossa equipe confere os dados e a disponibilidade no seu endereço.</li>
          <li>Entramos em contato para confirmar e agendar a instalação.</li>
        </ol>
        <p className="mt-3 text-xs">O envio não ativa o serviço automaticamente.</p>
      </div>
    </aside>
  );
}

/* ---------------------------- Sucesso ------------------------------ */

function SuccessView({
  protocol,
  headingRef,
}: {
  protocol: string;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const phone = siteConfig.phones[0];
  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: easeOutQuint }}
      className="mx-auto max-w-2xl rounded-xl border bg-white p-8 text-center shadow-sm sm:p-12"
    >
      <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
        <Check className="size-7" strokeWidth={2.5} aria-hidden />
      </span>
      <h2 ref={headingRef} tabIndex={-1} className="mt-6 text-2xl font-semibold text-navy-900 outline-none sm:text-3xl">
        Solicitação enviada!
      </h2>
      <p className="mt-3 text-muted-foreground">
        Recebemos o seu pedido e ele está <strong className="text-navy-900">em análise</strong>. Nossa equipe vai
        conferir os dados e entrar em contato pelo telefone informado para confirmar e agendar a instalação.
      </p>
      <div className="mx-auto mt-8 max-w-sm rounded-lg border bg-slate-50 px-5 py-4">
        <p className="text-xs text-muted-foreground">Número de protocolo</p>
        <p className="mt-1 font-mono text-xl font-semibold tracking-wide text-navy-900">{protocol}</p>
        <p className="mt-1 text-xs text-muted-foreground">Guarde este número para acompanhar o atendimento.</p>
      </div>
      <a
        href={whatsappHref(phone, `Olá! Enviei uma solicitação de contratação pelo site. Protocolo: ${protocol}`)}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(buttonVariants({ variant: "outline" }), "mt-8 h-11 px-5")}
      >
        <MessageCircle aria-hidden />
        Falar com a equipe pelo WhatsApp
      </a>
    </motion.div>
  );
}
