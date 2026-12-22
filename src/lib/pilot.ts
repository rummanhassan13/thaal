import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { CartLine } from "./menu/cart";
import { toOrderItems } from "./menu/cart";

type Table<Row, Insert = never> = {
  Row: Row;
  Insert: Insert;
  Update: Partial<Row>;
  Relationships: [];
};
type Call<Args, Returns = undefined> = { Args: Args; Returns: Returns };
type Invite = { restaurant_id: string; email: string };
type Request = { restaurant_id: string; subject: string; body: string };
type Receipt = {
  ticket: string;
  kind: "paid" | "refund" | "cancelled";
  amount: number;
  currency: string;
  at: string;
  reason: string | null;
  refunded: boolean;
};
export type Day = { day: string; unpaid: number; entries: Receipt[] };
export const pricedItems = (lines: CartLine[]) =>
  toOrderItems(lines).map((item, i) => ({
    ...item,
    price: lines[i]!.basePrice,
    prices: Object.fromEntries(lines[i]!.addons.map((a) => [a.id, a.price])),
  }));
type Pilot = {
  Tables: {
    staff_invites: Table<Invite & { id: string; expires_at: string }, Invite>;
    help_requests: Table<
      Request & { id: string; created_at: string; reply: string | null },
      Request
    >;
    billing_log: Table<{
      id: string;
      restaurant_id: string;
      reference: string;
      amount_gbp: number;
      plan: string;
      paid_until: string | null;
      recorded_at: string;
    }>;
  };
  Functions: {
    overview_totals: Call<
      { p_branch: string; p_from: string },
      {
        orders: number;
        revenue: number;
        tables: number;
        waiter: number;
        bill: number;
        byStatus: { new: number; preparing: number; served: number; cancelled: number };
      }
    >;
    start_restaurant: Call<
      { p_name: string; p_slug: string; p_currency: string; p_branch: string; p_zone: string },
      string
    >;
    find_receipt: Call<
      { p_key: string; p_branch: string; p_table: string },
      { id: string; token: string }[]
    >;
    checkout: Call<
      {
        p_key: string;
        p_branch: string;
        p_table: string;
        p_items: ReturnType<typeof pricedItems>;
        p_note: string | null;
        p_currency: string;
      },
      { order_id: string; tracking_token: string; total: number }[]
    >;
    team_list: Call<{ p_id: string }, { member_id: string; email: string }[]>;
    accept_staff: Call<{ p_code: string }, string>;
    remove_staff: Call<{ p_member: string }>;
    withdraw_upgrade: Call<{ p_id: string }>;
    record_refund: Call<{ p_ticket: string; p_reason: string }>;
    till_day: Call<{ p_branch: string; p_day: string | null }, Day | null>;
  };
};
export const pilot = supabase as unknown as SupabaseClient<Database & { public: Pilot }>;
