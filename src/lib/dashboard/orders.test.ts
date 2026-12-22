import { describe, expect, it } from "vitest";
import { canMarkPaid, nextStatus, readQueue, timeAgo } from "./orders";

describe("order flow", () => {
  it("advances new → preparing → served and stops", () => {
    expect(nextStatus("new")).toBe("preparing");
    expect(nextStatus("preparing")).toBe("served");
    expect(nextStatus("served")).toBeNull();
    expect(nextStatus("cancelled")).toBeNull();
  });
  it("only counter, unpaid, live orders can be marked paid", () => {
    expect(
      canMarkPaid({ payment_method: "counter", payment_status: "unpaid", status: "new" }),
    ).toBe(true);
    expect(canMarkPaid({ payment_method: "online", payment_status: "unpaid", status: "new" })).toBe(
      false,
    );
    expect(
      canMarkPaid({ payment_method: "counter", payment_status: "paid", status: "served" }),
    ).toBe(false);
    expect(
      canMarkPaid({ payment_method: "counter", payment_status: "unpaid", status: "cancelled" }),
    ).toBe(false);
  });
  it("shows minutes since placed", () => {
    const now = Date.parse("2026-11-05T12:00:00Z");
    expect(timeAgo("2026-11-05T11:56:00Z", now)).toBe("4 min");
    expect(timeAgo("2026-11-05T11:59:40Z", now)).toBe("just now");
  });
});

describe("kitchen queues", () => {
  const rows = Array.from({ length: 231 }, (_, i) => ({
    id: String(i).padStart(3, "0"),
    created_at: new Date(1000 * (231 - i)).toISOString(),
  }));
  it("keeps all outstanding work across pages even as earlier rows leave", async () => {
    const queue = await readQueue(
      async (after, size) => rows.filter((row) => !after || row.id > after).slice(0, size),
      Promise.resolve([]),
    );
    expect(queue).toEqual([...rows].reverse());
  });
  it("deduplicates a ticket completed between reads", async () => {
    const ticket = { ...rows[0]!, status: "preparing" };
    const completed = { ...ticket, status: "served" };
    expect(await readQueue(async () => [ticket], Promise.resolve([completed]))).toEqual([
      completed,
    ]);
  });
  it("reports a failed later page instead of showing a partial queue as current", async () => {
    await expect(
      readQueue(async (after, size) => {
        if (after) throw new Error("offline");
        return rows.slice(0, size);
      }, Promise.resolve([])),
    ).rejects.toThrow("offline");
  });
});
