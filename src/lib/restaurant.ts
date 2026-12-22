import { supabase } from "@/integrations/supabase/client";

/** The signed-in user's selected restaurant (owner or staff), or null. */
export async function fetchMyRestaurant(userId: string) {
  const { data: rows, error } = await supabase
    .from("restaurant_members")
    .select(
      "role, restaurants(id, name, slug, description, currency, plan, published, logo_url, cover_url)",
    )
    .eq("user_id", userId)
    .order("created_at");
  if (error) throw error;
  const preferred =
    typeof window === "undefined" ? null : localStorage.getItem("thaal.workspace." + userId);
  const data = rows.find((row) => row.restaurants?.id === preferred) ?? rows[0];
  if (!data) return null;
  if (!data.restaurants) throw new Error("Restaurant unavailable. Please try again.");
  return {
    ...data.restaurants,
    role: data.role,
    workspaces: rows.flatMap((row) =>
      row.restaurants ? [{ id: row.restaurants.id, name: row.restaurants.name }] : [],
    ),
  };
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");

export const CURRENCIES = [
  "GBP",
  "EUR",
  "USD",
  "AUD",
  "CAD",
  "NZD",
  "INR",
  "PKR",
  "AED",
  "SGD",
  "ZAR",
  "CHF",
  "SEK",
  "NOK",
  "DKK",
  "JPY",
];
