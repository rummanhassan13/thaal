import { useEffect, useState, useRef } from "react";
import { ArrowRight, Check, Minus, Plus, RotateCcw, QrCode } from "lucide-react";
import { BottomSheet, Button } from "@/components/thaal/primitives";
import { Rosette } from "./TruckArt";
import { INK } from "@/lib/qr/colour";

const dishes = [
  { name: "Masala eggs", detail: "Spiced tomatoes, sourdough", price: 8, position: "0% 0%" },
  { name: "Chicken paratha", detail: "Tikka, mint, pickled onion", price: 9, position: "100% 0%" },
  { name: "Berry pancakes", detail: "Maple syrup, pistachios", price: 7, position: "100% 100%" },
  { name: "Doodh patti", detail: "Milk tea with cardamom", price: 3, position: "0% 100%" },
];
function Photo({ index, className }: { index: number; className: string }) {
  return (
    <span
      aria-hidden
      className={className}
      style={{
        backgroundImage: "url(/demo/brunch.webp)",
        backgroundSize: "202% 202%",
        backgroundPosition: dishes[index]!.position,
      }}
    />
  );
}
function TableCode() {
  const [ready, setReady] = useState(false);
  const holder = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let active = true;
    void import("qr-code-styling")
      .then(({ default: QR }) => {
        if (!holder.current || !active) return;
        const qr = new QR({
          width: 280,
          height: 280,
          margin: 24,
          type: "svg",
          data: location.origin + "/?demo=1",
          dotsOptions: { color: INK },
          cornersSquareOptions: { type: "extra-rounded", color: INK },
        });
        holder.current.replaceChildren();
        qr.append(holder.current);
        setReady(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return (
    <span className="relative block aspect-square" aria-hidden>
      {!ready && <QrCode className="absolute inset-[15%] size-[70%]" />}
      <span ref={holder} className="block aspect-square bg-card [&>svg]:size-full" />
    </span>
  );
}

export function DemoMenu({
  open,
  show,
  close,
}: {
  open: boolean;
  show: () => void;
  close: () => void;
}) {
  const [basket, setBasket] = useState<number[]>([0, 0, 0, 0]);
  const [stage, setStage] = useState(0);
  const status = useRef<HTMLHeadingElement>(null);
  const count = basket.reduce((n, q) => n + q, 0);
  const total = basket.reduce((n, q, i) => n + q * dishes[i]!.price, 0);
  const adjust = (index: number, by: number) =>
    setBasket((old) => old.map((q, i) => (index === i ? Math.min(20, Math.max(0, q + by)) : q)));
  const advance = (step: number) => {
    setStage(step);
    requestAnimationFrame(() => status.current?.focus());
  };
  const start = (i: number) => {
    if (!stage) adjust(i, 1);
    show();
  };
  return (
    <>
      <div className="table-scene" aria-label="Sample menu for Gul Café" role="group">
        <div className="sun-print" aria-hidden>
          <svg viewBox="0 0 500 500" className="size-full">
            <circle cx="250" cy="250" r="227" fill="var(--marigold)" />
            {Array.from({ length: 40 }, (_, i) => (
              <g key={i} transform={`rotate(${i * 9} 250 250)`}>
                <circle cx="250" cy="24" r="19" fill="var(--marigold)" />
                <path d="M244 28Q250 6 256 28Q250 41 244 28" fill="var(--paper)" />
                <circle cx="250" cy="44" r="2.7" fill="var(--ink)" />
              </g>
            ))}
            <circle cx="250" cy="250" r="194" fill="none" stroke="var(--paper)" strokeWidth="2" />
          </svg>
        </div>
        <div className="cafe-phone">
          <div className="phone-page">
            <span className="flex h-[28%] items-center overflow-hidden">
              <Photo index={0} className="block aspect-square w-full shrink-0" />
            </span>
            <div
              aria-hidden
              className="absolute inset-x-[37%] top-[2%] h-[3.6%] rounded-full bg-ink"
            />
            <div className="px-[6%]">
              <div className="mt-[6%] flex items-center justify-between">
                <p className="font-display text-[1.95em] leading-none tracking-tight">Gul Café</p>
                <span className="text-[.85em] font-semibold text-teal-ink">Table 7</span>
              </div>
              <div className="mt-[4%] flex items-center gap-2 border-b border-hairline pb-[4%] text-[.82em] font-semibold uppercase tracking-[.16em] text-muted-foreground">
                All day brunch
              </div>
              {dishes.slice(0, 3).map((d, i) => (
                <button
                  type="button"
                  key={d.name}
                  onClick={() => start(i)}
                  aria-label={`Try adding ${d.name} to a sample order`}
                  className="group flex w-full items-center gap-[5%] border-b border-hairline py-[4.6%] text-left"
                >
                  <Photo index={i} className="aspect-square w-[24%] shrink-0 rounded-[18%]" />
                  <span className="flex-1">
                    <span className="block text-[1.04em] leading-tight font-bold">{d.name}</span>
                    <span className="mt-[3%] block text-[.95em]">£{d.price}</span>
                  </span>
                  <span className="grid aspect-square w-[13%] place-items-center rounded-full bg-marigold text-accent-foreground group-hover:bg-ink group-hover:text-paper">
                    <Plus size="1.2em" />
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={show}
                className="mt-[6%] flex w-full items-center justify-between rounded-lg bg-ink px-[7%] py-[5%] text-[1em] font-semibold text-paper hover:bg-ink-hover"
              >
                {stage ? "View sample ticket" : count ? `View basket · £${total}` : "Try the menu"}{" "}
                <ArrowRight size="1.15em" />
              </button>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={show}
          className="table-card"
          aria-label="Open sample menu for table seven"
        >
          <span className="mb-[7%] flex items-center justify-center gap-[5%] font-display text-[1.3em]">
            <Rosette className="w-[23%]" /> Gul Café
          </span>
          <TableCode />
          <span className="mt-[6%] block text-[.95em] font-bold">Scan for the menu</span>
          <span className="mt-[2%] block text-[.75em] font-semibold uppercase tracking-[.18em]">
            Table 7
          </span>
        </button>
      </div>
      <BottomSheet open={open} onClose={close} label="Try a sample order">
        <p className="eyebrow">Interactive demo · Table 7</p>
        <h2 ref={status} tabIndex={-1} className="mt-2 text-3xl focus:outline-none">
          {["Gul Café", "Kitchen ticket", "Preparing your order", "Order served"][stage]}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {
            [
              "Choose a dish to see what the kitchen receives. This is a demo, so nothing will be ordered or charged.",
              "This is what staff see when a guest places an order. Try accepting the ticket.",
              "Guests can check progress on their phone. Mark the order served once it reaches the table.",
              "The guest pays at the counter. Staff can record the payment on their kitchen board.",
            ][stage]
          }
        </p>
        <ul className="my-5 divide-y divide-hairline border-y border-hairline">
          {dishes.map((d, i) => {
            const qty = basket[i] ?? 0;
            return stage && !qty ? null : (
              <li key={d.name} className="flex items-center gap-3 py-3">
                {stage ? (
                  <span className="font-display text-2xl">{qty}×</span>
                ) : (
                  <Photo index={i} className="size-14 shrink-0 rounded-lg" />
                )}
                <div className="flex-1">
                  <p className="font-semibold">{d.name}</p>
                  {!stage && <p className="text-xs text-muted-foreground">{d.detail}</p>}
                  <p className="text-sm">£{d.price * (stage ? qty : 1)}</p>
                </div>
                {!stage && (
                  <div className="flex items-center">
                    {qty > 0 && (
                      <>
                        <button
                          type="button"
                          className="grid size-10 place-items-center"
                          aria-label={"Remove one " + d.name}
                          onClick={() => adjust(i, -1)}
                        >
                          <Minus size={16} />
                        </button>
                        <span className="min-w-5 text-center">{qty}</span>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={qty >= 20}
                      aria-label={"Add one " + d.name}
                      className="grid size-10 place-items-center rounded-full bg-marigold text-ink disabled:opacity-50"
                      onClick={() => adjust(i, 1)}
                    >
                      <Plus size={18} />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mb-5 flex justify-between font-semibold" aria-live="polite">
          <span>
            {count} {count === 1 ? "item" : "items"}
          </span>
          <span>£{total} total</span>
        </div>
        <Button
          className="w-full"
          variant="accent"
          disabled={!count}
          onClick={() => {
            if (stage === 3) {
              setBasket([0, 0, 0, 0]);
              advance(0);
            } else advance(stage + 1);
          }}
        >
          {["Send demo order to kitchen", "Start preparing", "Mark served", "Try again"][stage]}
          {stage === 3 ? (
            <RotateCcw size={17} />
          ) : stage === 2 ? (
            <Check size={17} />
          ) : (
            <ArrowRight size={17} />
          )}
        </Button>
      </BottomSheet>
    </>
  );
}
