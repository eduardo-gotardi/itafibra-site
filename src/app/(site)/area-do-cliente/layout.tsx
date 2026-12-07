import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Área do cliente",
  // Área privada: fora dos buscadores
  robots: { index: false, follow: false },
};

export default function CustomerAreaLayout({ children }: { children: React.ReactNode }) {
  return children;
}
