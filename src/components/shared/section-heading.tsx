import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { cn } from "@/lib/utils";

type Props = {
  eyebrow: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  align?: "left" | "center";
  tone?: "light" | "dark";
  className?: string;
};

export function SectionHeading({ eyebrow, title, description, align = "left", tone = "light", className }: Props) {
  const dark = tone === "dark";
  return (
    <Stagger className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      <StaggerItem
        as="p"
        y={10}
        className={cn(
          "font-mono text-xs font-medium uppercase tracking-[0.18em]",
          dark ? "text-signal" : "text-brand-600",
        )}
      >
        {eyebrow}
      </StaggerItem>
      <StaggerItem y={14}>
        <h2
          className={cn(
            "mt-3 text-3xl font-semibold leading-[1.15] sm:text-4xl",
            dark ? "text-white" : "text-navy-900",
          )}
        >
          {title}
        </h2>
      </StaggerItem>
      {description ? (
        <StaggerItem
          as="p"
          y={14}
          className={cn("mt-4 text-base leading-relaxed sm:text-lg", dark ? "text-slate-300" : "text-muted-foreground")}
        >
          {description}
        </StaggerItem>
      ) : null}
    </Stagger>
  );
}
