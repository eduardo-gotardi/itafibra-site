"use client";

import { motion, type Variants } from "motion/react";

import { duration, easeOutQuint, revealViewport, staggerStep } from "./tokens";

const tags = {
  div: motion.div,
  section: motion.section,
  ul: motion.ul,
  li: motion.li,
  article: motion.article,
  p: motion.p,
} as const;

type Tag = keyof typeof tags;

type BaseProps = {
  as?: Tag;
  className?: string;
  children?: React.ReactNode;
  id?: string;
  role?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
};

/* ------------------------------------------------------------------ */
/* Reveal — um único elemento entrando ao aparecer na tela             */
/* ------------------------------------------------------------------ */

type RevealProps = BaseProps & {
  delay?: number;
  /** Deslocamento vertical inicial em px */
  y?: number;
  /** Escala inicial (1 = sem escala) */
  scale?: number;
  /** "view": dispara ao rolar até o elemento; "mount": dispara ao carregar */
  trigger?: "view" | "mount";
};

export function Reveal({ as = "div", delay = 0, y = 16, scale = 1, trigger = "view", children, ...rest }: RevealProps) {
  const Component = tags[as];
  const hidden = { opacity: 0, y, scale };
  const shown = { opacity: 1, y: 0, scale: 1 };
  const transition = { duration: duration.reveal, ease: easeOutQuint, delay };

  return trigger === "mount" ? (
    <Component initial={hidden} animate={shown} transition={transition} {...rest}>
      {children}
    </Component>
  ) : (
    <Component
      initial={hidden}
      whileInView={shown}
      viewport={revealViewport}
      transition={transition}
      {...rest}
    >
      {children}
    </Component>
  );
}

/* ------------------------------------------------------------------ */
/* Stagger — grupo cujos filhos entram em sequência                    */
/* ------------------------------------------------------------------ */

type StaggerProps = BaseProps & {
  delay?: number;
  step?: number;
  trigger?: "view" | "mount";
};

export function Stagger({
  as = "div",
  delay = 0,
  step = staggerStep,
  trigger = "view",
  children,
  ...rest
}: StaggerProps) {
  const Component = tags[as];
  const variants: Variants = {
    hidden: {},
    shown: { transition: { delayChildren: delay, staggerChildren: step } },
  };

  return trigger === "mount" ? (
    <Component variants={variants} initial="hidden" animate="shown" {...rest}>
      {children}
    </Component>
  ) : (
    <Component
      variants={variants}
      initial="hidden"
      whileInView="shown"
      viewport={revealViewport}
      {...rest}
    >
      {children}
    </Component>
  );
}

type StaggerItemProps = BaseProps & {
  y?: number;
  scale?: number;
};

export function StaggerItem({ as = "div", y = 16, scale = 1, children, ...rest }: StaggerItemProps) {
  const Component = tags[as];
  const variants: Variants = {
    hidden: { opacity: 0, y, scale },
    shown: { opacity: 1, y: 0, scale: 1, transition: { duration: duration.reveal, ease: easeOutQuint } },
  };

  return (
    <Component variants={variants} {...rest}>
      {children}
    </Component>
  );
}
