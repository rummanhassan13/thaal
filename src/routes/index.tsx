import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { ArrowRight, CirclePlay, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/thaal/primitives";
import { SiteFooter, SiteNav } from "@/components/landing/SiteNav";
import { DemoMenu } from "@/components/landing/DemoMenu";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { OwnerSide } from "@/components/landing/OwnerSide";
import { Pricing } from "@/components/landing/Pricing";
import { Rosette, ChamakPatti } from "@/components/landing/TruckArt";
import { getRequestOrigin } from "@/lib/origin.functions";

export const Route = createFileRoute("/")({
  head: ({ loaderData }) => {
    const title = "Thaal — QR menus and table ordering for restaurants";
    const desc =
      "Publish a free photo menu with one QR code. Upgrade to Pro or Business for table ordering, branded QR codes and a live kitchen dashboard.";
    const image = loaderData?.origin ? `${loaderData.origin}/og-image.jpg` : null;
    return {
      meta: [
        { title },
        { name: "description", content: desc },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(image
          ? [
              { property: "og:image", content: image },
              { name: "twitter:image", content: image },
            ]
          : []),
      ],
    };
  },
  loader: async () => ({ origin: await getRequestOrigin().catch(() => null) }),
  component: Landing,
});
function Landing() {
  const [open, setOpen] = useState(false);
  const show = () => setOpen(true);
  useEffect(() => {
    if (new URLSearchParams(location.search).get("demo") === "1") setOpen(true);
  }, []);
  return (
    <div className="landing">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-paper focus:p-4"
      >
        Skip to content
      </a>
      <SiteNav />
      <main id="main">
        <section className="site-width hero">
          <div className="hero-copy">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Rosette className="size-7" /> QR menus for restaurants & cafés
            </div>
            <h1>
              Your menu,
              <br />
              <span>
                one scan
                <svg viewBox="0 0 320 22" aria-hidden preserveAspectRatio="none">
                  <path
                    d="M4 18Q143 -2 315 12Q256 4 210 4Q106 -2 4 18"
                    stroke="var(--marigold)"
                    fill="var(--marigold)"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>{" "}
              away.
            </h1>
            <p className="mt-6 max-w-[28rem] text-[1.08rem] leading-[1.55] text-muted-foreground lg:mt-8 lg:text-xl">
              Create a free photo menu guests can open with a QR code. Upgrade to let them order
              from the table, straight to your kitchen.
            </p>
            <div className="hero-actions mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 lg:mt-9">
              <Link
                to="/signup"
                className={cn(
                  buttonVariants({ variant: "accent", size: "lg" }),
                  "gap-4 rounded-full px-6 font-bold",
                )}
              >
                Create a free menu <ArrowRight size={19} />
              </Link>
              <button
                onClick={show}
                type="button"
                className="flex min-h-12 items-center gap-2 font-semibold hover:underline hover:underline-offset-4"
              >
                <CirclePlay size={21} />
                Try the demo
              </button>
            </div>
            <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
              <Check size={16} className="text-teal-ink" /> No credit card or app download needed.
            </p>
          </div>
          <DemoMenu open={open} show={show} close={() => setOpen(false)} />
        </section>
        <div className="site-width">
          <ChamakPatti />
        </div>
        <HowItWorks />
        <div className="bg-mist/70">
          <Pricing />
        </div>
        <OwnerSide show={show} />
        <section className="bg-ink py-12 text-paper md:py-16">
          <div className="site-width flex flex-wrap items-center justify-between gap-7">
            <h2 className="text-4xl leading-none md:text-5xl">Ready to put your menu online?</h2>
            <Link
              to="/signup"
              className={cn(
                buttonVariants({ variant: "accent", size: "lg" }),
                "rounded-full font-bold",
              )}
            >
              Create a free menu <ArrowRight size={18} />
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
