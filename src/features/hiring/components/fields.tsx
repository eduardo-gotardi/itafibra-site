"use client";

import { useId } from "react";
import { type FieldPath, useController, useFormContext } from "react-hook-form";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import type { HiringFormValues } from "../schema";

type Name = FieldPath<HiringFormValues>;

const inputBase = "h-11 rounded-md bg-white px-3 text-[15px] md:text-[15px]";

export function FieldShell({
  id,
  label,
  optional,
  hint,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-navy-900">
        {label}
        {optional ? <span className="ml-1 font-normal text-muted-foreground">(opcional)</span> : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-[13px] leading-snug text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] leading-snug text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type TextFieldProps = {
  name: Name;
  label: string;
  optional?: boolean;
  hint?: string;
  mask?: (value: string) => string;
  className?: string;
} & Omit<React.ComponentProps<"input">, "name" | "value" | "onChange" | "onBlur" | "ref" | "className">;

/** Campo de texto ligado ao react-hook-form, com máscara opcional aplicada ao digitar. */
export function TextField({ name, label, optional, hint, mask, className, ...inputProps }: TextFieldProps) {
  const id = useId();
  const { control, trigger } = useFormContext<HiringFormValues>();
  const { field, fieldState } = useController({ name, control });
  /** Com erro visível, revalida a cada alteração para o aviso sumir assim que corrigido. */
  const change = (value: string) => {
    field.onChange(value);
    if (fieldState.error) void trigger(name);
  };
  const error = fieldState.error?.message;

  return (
    <FieldShell id={id} label={label} optional={optional} hint={hint} error={error} className={className}>
      <Input
        id={id}
        ref={field.ref}
        name={field.name}
        value={typeof field.value === "string" ? field.value : ""}
        onChange={(e) => change(mask ? mask(e.target.value) : e.target.value)}
        onBlur={field.onBlur}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={inputBase}
        {...inputProps}
      />
    </FieldShell>
  );
}

/** Select nativo estilizado: melhor experiência em celulares. */
export function SelectField({
  name,
  label,
  options,
  placeholder,
  className,
}: {
  name: Name;
  label: string;
  options: readonly { value: string; label: string }[];
  placeholder: string;
  className?: string;
}) {
  const id = useId();
  const { control, trigger } = useFormContext<HiringFormValues>();
  const { field, fieldState } = useController({ name, control });
  /** Com erro visível, revalida a cada alteração para o aviso sumir assim que corrigido. */
  const change = (value: string) => {
    field.onChange(value);
    if (fieldState.error) void trigger(name);
  };
  const error = fieldState.error?.message;

  return (
    <FieldShell id={id} label={label} error={error} className={className}>
      <select
        id={id}
        ref={field.ref}
        name={field.name}
        value={typeof field.value === "string" ? field.value : ""}
        onChange={(e) => change(e.target.value)}
        onBlur={field.onBlur}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(
          inputBase,
          "w-full appearance-none border border-input bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%235a6478%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:14px] bg-[right_12px_center] bg-no-repeat pr-9 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
          !field.value && "text-muted-foreground",
        )}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((o) => (
          <option key={o.value} value={o.value} className="text-foreground">
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}
