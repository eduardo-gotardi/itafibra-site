import { Gamepad2, Laptop, Router, Smartphone, Tv } from "lucide-react";

import { Reveal } from "@/components/motion/reveal";

/**
 * Composição visual do hero: feixe de fibras convergindo para o ponto de
 * acesso da casa e distribuindo a conexão para os dispositivos.
 * Ilustrativa — não representa dados de rede reais.
 */

const fibers = [
  "M0 70 C 120 70, 150 190, 250 210",
  "M0 120 C 110 120, 160 200, 250 210",
  "M0 210 C 90 210, 170 210, 250 210",
  "M0 300 C 110 300, 160 220, 250 210",
  "M0 380 C 120 380, 150 230, 250 210",
];

const branches = [
  { d: "M250 210 C 330 210, 330 70, 410 70", icon: Tv, label: "TV", top: "16.7%" },
  { d: "M250 210 C 330 210, 340 165, 410 165", icon: Laptop, label: "Notebook", top: "39.3%" },
  { d: "M250 210 C 330 210, 340 255, 410 255", icon: Smartphone, label: "Celular", top: "60.7%" },
  { d: "M250 210 C 330 210, 330 350, 410 350", icon: Gamepad2, label: "Console", top: "83.3%" },
];

export function FiberIllustration() {
  return (
    <div className="relative mx-auto w-full max-w-[560px]" aria-hidden>
      <div className="relative aspect-[500/420] w-full rounded-xl border border-white/10 bg-gradient-to-b from-navy-900/80 to-navy-950/60 p-0 shadow-2xl shadow-black/40">
        <svg viewBox="0 0 500 420" className="absolute inset-0 h-full w-full" fill="none">
          <defs>
            <linearGradient id="fiber" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#4cc3ff" stopOpacity="0" />
              <stop offset="0.6" stopColor="#4cc3ff" stopOpacity="0.55" />
              <stop offset="1" stopColor="#4cc3ff" stopOpacity="0.9" />
            </linearGradient>
            <radialGradient id="node-glow">
              <stop offset="0" stopColor="#2563c9" stopOpacity="0.7" />
              <stop offset="1" stopColor="#2563c9" stopOpacity="0" />
            </radialGradient>
          </defs>

          {fibers.map((d) => (
            <path key={d} d={d} stroke="url(#fiber)" strokeWidth="1.5" />
          ))}
          {branches.map((b) => (
            <path key={b.d} d={b.d} stroke="#4cc3ff" strokeOpacity="0.35" strokeWidth="1.5" />
          ))}

          {[...fibers, ...branches.map((b) => b.d)].map((d, i) => (
            <path
              key={`pulse-${d}`}
              d={d}
              stroke="#a9e3ff"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="28 240"
              className="animate-pulse-line"
              style={{ animationDelay: `${(i * 0.45) % 3.2}s` }}
            />
          ))}

          <circle cx="250" cy="210" r="80" fill="url(#node-glow)" />
          <circle cx="250" cy="210" r="34" fill="#0f2a52" stroke="#4cc3ff" strokeOpacity="0.6" />
        </svg>

        <div className="absolute top-1/2 left-1/2 flex size-[13.6%] -translate-x-1/2 -translate-y-1/2 items-center justify-center text-white">
          <span className="absolute inset-0 animate-ring-soft rounded-full border border-signal/50" />
          <span className="absolute inset-0 animate-ring-soft rounded-full border border-signal/30 [animation-delay:1.4s]" />
          <Router className="relative size-[55%]" strokeWidth={1.6} />
        </div>

        {branches.map(({ icon: Icon, label, top }, i) => (
          <div key={label} className="absolute right-[3%] -translate-y-1/2" style={{ top }}>
            <Reveal
              trigger="mount"
              delay={0.55 + i * 0.08}
              y={0}
              scale={0.9}
              className="flex items-center gap-2 rounded-md border border-white/10 bg-navy-800/90 px-2.5 py-1.5 text-white shadow-lg backdrop-blur sm:px-3 sm:py-2"
            >
              <Icon className="size-3.5 text-signal sm:size-4" strokeWidth={1.8} />
              <span className="text-[11px] font-medium sm:text-xs">{label}</span>
            </Reveal>
          </div>
        ))}

        <div className="absolute top-[4%] left-[4%] rounded-md border border-white/10 bg-navy-950/70 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400 sm:text-[11px]">
          Fibra óptica · <span className="text-signal">casa conectada</span>
        </div>
      </div>
    </div>
  );
}
