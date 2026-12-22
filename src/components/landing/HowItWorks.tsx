import { BookOpen, QrCode, ConciergeBell } from "lucide-react";
const steps = [
  {
    Icon: BookOpen,
    title: "Build your menu",
    body: "Add dishes, prices and photos from your phone. Set your opening hours, then publish when you’re ready.",
  },
  {
    Icon: QrCode,
    title: "Print one QR code",
    body: "Put it on the table or by the till. Edit a price or mark a dish sold out without printing another code.",
  },
  {
    Icon: ConciergeBell,
    title: "Serve each table",
    body: "Guests browse free in their browser. On Pro, give each table its own code so orders go straight to your kitchen.",
  },
];
export function HowItWorks() {
  return (
    <section id="how" className="site-width scroll-mt-6 py-16 md:py-24">
      <p className="eyebrow font-bold">How it works</p>
      <h2 className="mt-4 max-w-3xl text-[clamp(2.25rem,4.5vw,4rem)] leading-none">
        From your phone to their table.
      </h2>
      <ol className="mt-10 grid gap-9 md:grid-cols-3 md:gap-12">
        {steps.map(({ Icon, title, body }, i) => (
          <li key={title} className="border-t border-ink/20 pt-6">
            <div className="mb-6 flex items-center justify-between">
              <Icon size={32} strokeWidth={1.6} aria-hidden />
              <span className="font-display text-lg text-highlight">0{i + 1}</span>
            </div>
            <h3 className="text-2xl">{title}</h3>
            <p className="mt-2 max-w-sm text-base leading-relaxed text-muted-foreground">{body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
