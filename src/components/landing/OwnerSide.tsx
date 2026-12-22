import { ArrowRight, Plus } from "lucide-react";
import { buttonVariants } from "@/components/thaal/primitives";
const questions = [
  [
    "Do guests need an app?",
    "No. They scan the code with their phone camera and open the menu in a browser. They don’t need a Thaal account.",
  ],
  [
    "What does the free plan include?",
    "One published photo menu with unlimited dishes and a printable QR code. Guests can browse and order with your staff as usual.",
  ],
  [
    "How do I receive orders?",
    "On Pro and Business, a separate code identifies each table. Open Orders on a phone, tablet or laptop to see tickets, waiter calls and bill requests. Both guests and staff need an internet connection.",
  ],
  [
    "Can guests pay on their phones?",
    "Guests pay your restaurant at the counter. Your team records the payment in Thaal. Thaal doesn’t process card payments.",
  ],
  [
    "What happens if I change a price?",
    "Keep your printed code. The next time someone opens the menu, they’ll see the new price. If an item changes during checkout, they’ll be asked to check their basket.",
  ],
];
export function OwnerSide({ show }: { show: () => void }) {
  return (
    <section
      id="questions"
      className="site-width grid scroll-mt-6 gap-9 py-16 md:grid-cols-[2fr_3fr] md:py-24"
    >
      <div>
        <h2 className="text-4xl leading-none md:text-5xl">Common questions</h2>
        <button
          type="button"
          onClick={show}
          className={buttonVariants({ variant: "link", className: "mt-7" })}
        >
          Try a sample order <ArrowRight size={16} />
        </button>
      </div>
      <div>
        {questions.map(([q, a]) => (
          <details key={q} className="group border-t border-hairline last:border-b">
            <summary className="flex list-none items-center justify-between gap-4 py-5 text-lg font-semibold [&::-webkit-details-marker]:hidden">
              {q}
              <Plus
                aria-hidden
                size={20}
                className="shrink-0 transition-transform group-open:rotate-45"
              />
            </summary>
            <p className="max-w-xl pb-6 text-base leading-relaxed text-muted-foreground">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
