import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { PublicMenuData } from "@/lib/menu/types";
import { CustomerMenu } from "./CustomerMenu";
import { CartSheet } from "./CartSheet";

vi.mock("./events", () => ({ logScanOnce: vi.fn(), logEvent: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    channel: () => ({
      on() {
        return this;
      },
      subscribe() {},
    }),
    removeChannel: vi.fn(),
    rpc: vi.fn(async () => ({ data: [] })),
  },
}));

const dish = {
  id: "tea",
  name: "Masala chai",
  is_veg: true,
  is_spicy: false,
  spice_level: 0,
  price: 3,
  short_description: null,
  description: null,
  ingredients: ["Cardamom"],
  allergens: ["Milk"],
  photo_url: null,
  addons: [],
  is_special: false,
  is_sold_out: false,
};
const data: PublicMenuData = {
  restaurant: {
    id: "c",
    slug: "cafe",
    name: "Cafe",
    plan: "free",
    currency: "GBP",
    description: null,
    logo_url: null,
    cover_url: null,
  },
  branch: {
    id: "main",
    name: "Lahore",
    address: null,
    opening_hours: {},
    timezone: "Asia/Karachi",
  },
  generatedAt: "2026-01-01T09:00:00Z",
  theme: null,
  activeMenuId: "all",
  menus: [
    {
      id: "all",
      name: "All day",
      schedules: [],
      categories: [
        {
          id: "drinks",
          name: "Drinks",
          dishes: [dish, { ...dish, id: "water", name: "Water", ingredients: [] }],
        },
      ],
    },
  ],
};
it("combines ingredient search and dietary filters and offers one-step recovery", () => {
  render(<CustomerMenu table={undefined} data={data} />);
  expect(screen.getByText("Order directly with the restaurant.")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: " cardamom " } });
  expect(screen.queryByText("Water")).toBeNull();
  expect(screen.getByText("Masala chai")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Spicy" }));
  expect(screen.getByText("No matching dishes")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
  expect(screen.getByText("Water")).toBeVisible();
  expect(screen.getByRole("searchbox")).toHaveValue("");
});
it("keeps the cart editable after closing while preventing checkout", () => {
  const onQty = vi.fn(),
    onPlace = vi.fn();
  render(
    <CartSheet
      open
      onClose={vi.fn()}
      lines={[
        {
          key: "chai",
          dishId: "tea",
          name: "Masala chai",
          addons: [],
          basePrice: 3,
          qty: 1,
          note: "",
        },
      ]}
      currency="GBP"
      tableLabel="12"
      onQty={onQty}
      onNote={vi.fn()}
      onPlace={onPlace}
      placing={false}
      error={null}
      blockedReason="Ordering is closed."
    />,
  );
  expect(screen.getByRole("alert")).toHaveTextContent("Ordering is closed.");
  expect(screen.getByRole("button", { name: /Place order/ })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: /Remove Masala chai/ }));
  expect(onQty).toHaveBeenCalledWith("chai", 0);
  expect(onPlace).not.toHaveBeenCalled();
});
