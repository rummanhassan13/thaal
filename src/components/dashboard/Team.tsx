import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { pilot } from "@/lib/pilot";
import { Button, Input } from "@/components/thaal/primitives";

async function switchTo(id: string) {
  const { data } = await pilot.auth.getUser();
  if (!data.user) return location.assign("/login");
  localStorage.setItem("thaal.workspace." + data.user.id, id);
  location.assign("/dashboard");
}
export function WorkspaceSelect({
  choices,
  current,
}: {
  choices: { id: string; name: string }[];
  current: string;
}) {
  if (choices.length < 2) return null;
  return (
    <select
      className="max-w-full rounded-md border border-hairline bg-card p-2"
      aria-label="Restaurant"
      value={current}
      onChange={(e) => void switchTo(e.target.value)}
    >
      {choices.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  );
}
export function JoinTeam() {
  const [code, setCode] = useState("");
  const [busy, wait] = useState(false);
  return (
    <details className="text-sm">
      <summary className="cursor-pointer underline underline-offset-4">
        Join a restaurant with a staff code
      </summary>
      <form
        className="mt-4 space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          const { data, error } = await pilot.rpc("accept_staff", { p_code: code.trim() });
          wait(false);
          if (error || !data)
            return void toast.error("Check your code, its expiry and your verified email.");
          await switchTo(data);
        }}
      >
        <Input
          label="Use the account with the invited email address"
          placeholder="Paste invite code"
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <Button type="submit" disabled={busy}>
          Join team
        </Button>
      </form>
    </details>
  );
}
export function Team({ id }: { id: string }) {
  const [email, set] = useState("");
  const [busy, wait] = useState(false);
  const list = useQuery({
    queryKey: ["team", id],
    queryFn: async () => {
      const [{ data: team }, { data: invites }] = await Promise.all([
        pilot.rpc("team_list", { p_id: id }).throwOnError(),
        pilot.from("staff_invites").select("*").eq("restaurant_id", id).throwOnError(),
      ]);
      return { team, invites };
    },
  });
  const run = async (action: () => PromiseLike<{ error: unknown }>) => {
    wait(true);
    try {
      const { error } = await action();
      if (error) throw error;
      set("");
      await list.refetch();
    } catch {
      toast.error("Team change failed. Check for an existing invitation and try again.");
    } finally {
      wait(false);
    }
  };
  return (
    <section className="mt-12 max-w-xl space-y-4 border-t border-hairline pt-8">
      <h2 className="text-3xl">Kitchen team</h2>
      <p className="text-sm">
        Staff can handle orders, counter payments and service calls across all branches. Share each
        code privately. Only the invited email can use it, within 48 hours.
      </p>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() =>
            pilot
              .from("staff_invites")
              .insert({ restaurant_id: id, email: email.trim().toLowerCase() }),
          );
        }}
      >
        <Input
          type="email"
          label="Staff email"
          value={email}
          required
          onChange={(e) => set(e.target.value)}
        />
        <Button disabled={busy} type="submit">
          Create invite code
        </Button>
      </form>
      {list.isError && (
        <button className="underline" onClick={() => list.refetch()}>
          Couldn’t load team. Retry
        </button>
      )}
      {list.data?.invites.map((i) => (
        <div className="break-all rounded-lg bg-secondary p-4 text-sm" key={i.id}>
          {i.email} · Expires {new Date(i.expires_at).toLocaleString()}
          <code className="my-2 block select-all">{i.id}</code>
          <button
            className="underline"
            disabled={busy}
            onClick={() => run(() => pilot.from("staff_invites").delete().eq("id", i.id))}
          >
            Revoke code
          </button>
        </div>
      ))}
      {list.data?.team.map((m) => (
        <div key={m.member_id} className="flex flex-wrap justify-between gap-3 text-sm">
          <span>{m.email}</span>
          <button
            className="text-alert"
            disabled={busy}
            onClick={() => {
              if (confirm("Remove access for " + m.email + "?"))
                void run(() => pilot.rpc("remove_staff", { p_member: m.member_id }));
            }}
          >
            Remove access
          </button>
        </div>
      ))}
    </section>
  );
}
