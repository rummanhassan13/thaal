import { Link } from "@tanstack/react-router";
import { buttonVariants, SectionHeading } from "@/components/thaal/primitives";
import { formatPlanPrice, PLANS } from "@/lib/plan";
import { cn } from "@/lib/utils";
import { Reveal } from "@/components/landing/TruckArt";

export function Pricing() {
  return (
    <section id="pricing" className="site-width scroll-mt-5 py-16 md:py-24">
      <Reveal>
        <SectionHeading eyebrow="Pricing" title="Choose how guests order.">
          Start with a free menu. To take table orders, request a paid plan in Plan & billing. We’ll
          contact you to arrange payment and activate your plan.
        </SectionHeading>
      </Reveal>
      <PlanColumns
        animate
        renderCta={(p) =>
          p.id === "free" ? (
            <Link
              to="/signup"
              onClick={() => localStorage.removeItem("thaal.intent")}
              className={cn(
                buttonVariants({ variant: "outline" }),
                "mt-8 w-full whitespace-normal text-center",
              )}
            >
              Start free
            </Link>
          ) : (
            <Link
              to="/signup"
              onClick={() => localStorage.setItem("thaal.intent", p.id)}
              className={cn(
                buttonVariants({ variant: p.highlight ? "accent" : "outline" }),
                "mt-8 w-full whitespace-normal text-center",
              )}
            >
              Start free, then request {p.name}
            </Link>
          )
        }
      />
    </section>
  );
}

/** Shared plan columns (landing + billing). */
export function PlanColumns({
  renderCta,
  current,
  animate,
}: {
  renderCta: (p: (typeof PLANS)[number]) => React.ReactNode;
  current?: string;
  animate?: boolean;
}) {
  return (
    <div className={cn("mt-10 grid gap-4", current ? "xl:grid-cols-3" : "lg:grid-cols-3")}>
      {PLANS.map((p, i) => (
        <Reveal
          key={p.id}
          delay={animate ? i * 0.1 : 0}
          {...(animate ? {} : { initial: false as const })}
          className={cn(
            "flex flex-col rounded-2xl border bg-card p-6 md:p-8",
            p.highlight ? "border-marigold ring-1 ring-marigold" : "border-hairline",
          )}
        >
          <div className="flex flex-wrap items-center gap-3">
            <h3 className={cn("text-2xl", p.highlight && "text-highlight")}>{p.name}</h3>
            {current === p.id ? (
              <span className="rounded-full border border-hairline px-2 py-0.5 text-[11px] uppercase tracking-widest">
                Your plan
              </span>
            ) : (
              p.highlight && (
                <span className="text-[11px] uppercase tracking-widest text-highlight">
                  For table orders
                </span>
              )
            )}
          </div>
          <p className="mt-1 text-base text-muted-foreground">{p.blurb}</p>
          <p className="mt-8 flex flex-wrap items-baseline gap-2">
            <span className="font-display text-6xl">{formatPlanPrice(p)}</span>
            <span className="text-sm text-muted-foreground">{p.period}</span>
          </p>
          <ul className="mt-8 flex-1 space-y-3 text-sm">
            {p.features.map((f) => (
              <li key={f} className="flex gap-3">
                <span
                  className={cn(
                    "mt-2 h-px w-3 shrink-0",
                    p.highlight ? "bg-marigold" : "bg-ink/40",
                  )}
                />
                {f}
              </li>
            ))}
          </ul>
          {renderCta(p)}
        </Reveal>
      ))}
    </div>
  );
}
