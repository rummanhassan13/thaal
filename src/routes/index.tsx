import { createFileRoute, Link } from "@tanstack/react-router";
import menuScreenshot from "../../docs/screenshots/guest-menu-mobile.jpg";
import { motion } from "framer-motion";
import { buttonVariants } from "@/components/thaal/primitives";
import { SiteFooter, SiteNav } from "@/components/landing/SiteNav";
import { MenuView, Phone } from "@/components/landing/DemoMenu";
import { getPublicMenu } from "@/lib/menu/menu.functions";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { OwnerSide } from "@/components/landing/OwnerSide";
import { Pricing } from "@/components/landing/Pricing";
import { img } from "@/lib/unsplash";
import { InstallBanner } from "@/components/thaal/InstallBanner";
import { getRequestOrigin } from "@/lib/origin.functions";
import {
  Bird,
  ChamakPatti,
  Drift,
  Paisley,
  Reveal,
  Rosette,
  TilePattern,
} from "@/components/landing/TruckArt";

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
  loader: async () => {
    const [sample, origin] = await Promise.all([
      Promise.race([
        getPublicMenu({ data: { slug: "lemon-and-rye" } }).catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
      ]),
      getRequestOrigin().catch(() => null),
    ]);
    const menu = sample?.menus.find((m) => m.id === sample.activeMenuId) ?? sample?.menus[0];
    const demo = menu?.categories.some((c) => c.dishes.length) ? sample : null;
    return { demo, origin };
  },
  component: Landing,
});

function Landing() {
  const { demo } = Route.useLoaderData();
  return (
    <div className="overflow-x-clip">
      <InstallBanner />
      <SiteNav />
      <section className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 pt-10 pb-20 md:grid-cols-12 md:px-10 md:pt-16 md:pb-32">
        <motion.div
          className="md:col-span-7"
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 120, damping: 20 }}
        >
          <p className="eyebrow mb-8">For restaurants, cafés and dhabas</p>
          <h1 className="text-[2.9rem] leading-[0.98] sm:text-6xl lg:text-[5.6rem]">
            QR menus and table ordering for <em>restaurants.</em>
          </h1>
          <p className="mt-8 max-w-md text-base text-muted-foreground md:text-lg">
            Give guests one QR code to browse your photo menu for free. With Pro or Business, they
            can order from the table and send tickets straight to your kitchen.
          </p>
          <div className="mt-10 flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:gap-6">
            <Link to="/signup" className={buttonVariants({ variant: "accent", size: "lg" })}>
              Create your menu free
            </Link>
            {demo ? (
              <Link
                to="/m/$slug"
                params={{ slug: demo.restaurant.slug }}
                className={buttonVariants({ variant: "link" })}
              >
                See a live menu
              </Link>
            ) : (
              <a href="#how" className={buttonVariants({ variant: "link" })}>
                See how it works
              </a>
            )}
          </div>
          <p className="mt-5 text-sm text-muted-foreground">
            Unlimited dishes and photos. No card needed.
          </p>
        </motion.div>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/2 md:block [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_75%)]"
        >
          <TilePattern className="h-full w-full opacity-[0.07]" />
        </div>
        <motion.div
          className="relative md:col-span-5"
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 90, damping: 18, delay: 0.1 }}
        >
          <div
            aria-hidden
            className="absolute -top-8 -right-24 hidden h-[560px] w-[380px] rounded-xl bg-marigold/40 bg-cover bg-center opacity-90 lg:block"
            style={{ backgroundImage: `url("${img("1504674900247-0877df9cc836", 700, 900)}")` }}
          />
          <div className="relative">
            <Phone>
              {demo ? (
                <MenuView data={demo} inPhone />
              ) : (
                <img
                  src={menuScreenshot}
                  alt="Sample photo menu for Lemon & Rye"
                  className="h-full w-full bg-background object-cover object-top pt-8"
                />
              )}
            </Phone>
          </div>
        </motion.div>
      </section>

      <div className="mx-auto max-w-7xl px-5 opacity-80 md:px-10">
        <ChamakPatti />
      </div>
      <HowItWorks />
      <div className="relative overflow-hidden bg-secondary/50">
        <Drift
          className="absolute -right-6 top-16 hidden w-24 opacity-20 lg:block"
          range={30}
          rotate={4}
        >
          <Bird className="w-full" />
        </Drift>
        <OwnerSide />
      </div>
      <div className="mx-auto max-w-7xl px-5 opacity-80 md:px-10">
        <ChamakPatti />
      </div>
      <Pricing />

      <section className="mx-auto max-w-7xl px-5 pb-24 md:px-10 md:pb-32">
        <Reveal className="relative isolate grid items-end gap-10 overflow-hidden rounded-xl bg-ink p-8 text-paper md:grid-cols-12 md:p-16">
          <ChamakPatti onDark className="absolute inset-x-0 top-0" />
          <ChamakPatti onDark className="absolute inset-x-0 bottom-0 rotate-180" />
          <Drift
            className="absolute -bottom-24 -right-20 -z-10 w-52 opacity-20 md:-bottom-32 md:-left-24 md:right-auto md:w-80 md:opacity-25"
            range={20}
            rotate={10}
          >
            <Rosette className="w-full" />
          </Drift>
          <Drift
            className="absolute bottom-8 right-1/3 -z-10 hidden w-20 opacity-30 md:block"
            range={16}
            rotate={6}
          >
            <Paisley className="w-full" />
          </Drift>
          <h2 className="text-5xl leading-[0.98] md:col-span-8 md:text-7xl">
            Your menu online <br />
            by tonight.
          </h2>
          <div className="md:col-span-4">
            <p className="mb-6 text-sm text-paper/70">
              Add your dishes and print your free menu QR code. Upgrade when you’re ready to take
              table orders.
            </p>
            <Link to="/signup" className={buttonVariants({ variant: "accent", size: "lg" })}>
              Create your menu free
            </Link>
          </div>
        </Reveal>
      </section>
      <SiteFooter />
    </div>
  );
}
