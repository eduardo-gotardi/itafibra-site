"use client";

import { MotionConfig } from "motion/react";

/**
 * Respeita a preferência do sistema "reduzir movimento": com ela ativa,
 * transform/scale são desligados e só restam transições de opacidade.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
