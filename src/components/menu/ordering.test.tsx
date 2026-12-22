import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DishSheet } from "./DishSheet";
import { OrderStatusSheet, useOrderStatus } from "./OrderStatus";

const { rpc, notify } = vi.hoisted(() => ({ rpc: vi.fn(), notify: { current: () => {} } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc,
    channel: () => ({
      on(_event: string, _filter: unknown, callback: () => void) {
        notify.current = callback;
        return this;
      },
      subscribe() {},
    }),
    removeChannel() {},
  },
}));

const order = { id: "order", token: "token" };
const row = { status: "preparing" as const, total: 12, table_label: "2", items: [] };
beforeEach(() => {
  rpc.mockReset();
});

describe("guest ordering", () => {
  it("preserves customization through a live update to the same dish", async () => {
    rpc.mockResolvedValue({ data: [] });
    const dish = {
      id: "1",
      name: "Chai",
      price: 3,
      addons: [{ id: "milk", name: "Oat milk", price: 1 }],
      photo_url: null,
      short_description: null,
      description: null,
      is_veg: true,
      is_spicy: false,
      spice_level: 0,
      ingredients: [],
      allergens: [],
      is_special: false,
      is_sold_out: false,
    };
    const props = {
      currency: "GBP",
      canOrder: true,
      blockedReason: null,
      onClose: vi.fn(),
      onAdd: vi.fn(),
    };
    const { rerender } = render(<DishSheet {...props} dish={dish} />);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByLabelText("One more"));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Less sugar" } });
    rerender(<DishSheet {...props} dish={{ ...dish, is_special: true }} />);
    fireEvent.click(screen.getByRole("button", { name: /Add ·/ }));
    expect(props.onAdd).toHaveBeenCalledWith(
      expect.objectContaining({ id: "1" }),
      ["milk"],
      2,
      "Less sugar",
    );
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("keeps tracking after a transport error and retires only a confirmed missing order", async () => {
    rpc
      .mockResolvedValueOnce({ data: [row] })
      .mockResolvedValueOnce({ error: { message: "Offline" }, data: null })
      .mockRejectedValueOnce(new Error("Timeout"))
      .mockResolvedValueOnce({ data: [{ ...row, status: "served" }] })
      .mockResolvedValueOnce({ data: [] });
    const { result } = renderHook(() => useOrderStatus(order));
    await waitFor(() => expect(result.current.info?.status).toBe("preparing"));
    for (let i = 0; i < 2; i++) {
      await act(async () => {
        notify.current();
      });
      expect(result.current).toMatchObject({ reconnecting: true, missing: false, info: row });
    }
    await act(async () => {
      notify.current();
    });
    expect(result.current).toMatchObject({ reconnecting: false, info: { status: "served" } });
    await act(async () => {
      notify.current();
    });
    expect(result.current.missing).toBe(true);
  });

  it("does not ask for payment on a cancelled order", () => {
    render(
      <OrderStatusSheet
        open
        order={order}
        info={{ ...row, status: "cancelled" }}
        reconnecting={false}
        currency="GBP"
        onClose={vi.fn()}
        onNewOrder={vi.fn()}
      />,
    );
    expect(screen.getByText("Cancelled order total")).toBeInTheDocument();
    expect(screen.queryByText(/pay at the counter/i)).toBeNull();
  });
  it("does not ask for payment on a paid order", () => {
    render(
      <OrderStatusSheet
        open
        order={order}
        info={{ ...row, paid: true }}
        reconnecting={false}
        currency="GBP"
        onClose={vi.fn()}
        onNewOrder={vi.fn()}
      />,
    );
    expect(screen.getByText("Payment recorded")).toBeInTheDocument();
    expect(screen.queryByText(/pay at the counter/i)).toBeNull();
  });
});
