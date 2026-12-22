import { useEffect, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { Wordmark } from "./Logo";
import { Button, Input } from "./primitives";
import { ArrowLeft, ArrowRight, ArrowUpRight, MailCheck, Mail, Eye, EyeOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export function AuthCard({
  mode,
  redirectTo,
  reset = false,
}: {
  reset?: boolean;
  mode: "login" | "signup";
  redirectTo?: string | undefined;
}) {
  const signup = mode === "signup";
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [forgot, setForgot] = useState(false);
  const [magic, setMagic] = useState(false);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<null | "reset" | "confirm" | "magic">(null);

  const goOn = () => {
    const safe =
      redirectTo && /^\/dashboard(?:\/[a-z]+)?$/.test(redirectTo) ? redirectTo : "/dashboard";
    router.history.push(safe);
  };

  useEffect(() => {
    if (reset) return;
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) goOn();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((e) => {
      if (e === "SIGNED_IN") goOn();
    });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (signup && !fullName.trim()) return setError("Enter your name to continue.");
    setBusy(true);
    const back = `${window.location.origin}/login`;
    try {
      if (reset) {
        const { data } = await supabase.auth.getUser();
        if (!data.user) throw Error("Link expired. Request a new one from Log in.");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        goOn();
      } else if (forgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: back + "?reset=1",
        });
        if (error) throw error;
        setSent("reset");
      } else if (signup) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: back,
            data: {
              full_name: fullName.trim(),
              requested_plan: localStorage.getItem("thaal.intent"),
            },
          },
        });
        if (error) throw error;
        if (!data.session) setSent("confirm");
      } else if (magic) {
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: back, shouldCreateUser: false },
        });
        if (error) throw error;
        setSent("magic");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Please try again.";
      setError(
        /invalid login credentials/i.test(message)
          ? "The email or password didn’t match. Try again or reset your password."
          : /fetch|network/i.test(message)
            ? "We couldn’t connect. Check your internet connection and try again."
            : message,
      );
    } finally {
      setBusy(false);
    }
  };

  const regularLogin = !signup && !reset && !forgot && !magic;
  const heading = sent
    ? "Check your inbox"
    : reset
      ? "Choose a new password"
      : forgot
        ? "Reset your password"
        : signup
          ? "Create your account"
          : magic
            ? "Log in by email"
            : "Welcome back";
  const intro = reset
    ? "Choose a password with at least 8 characters."
    : forgot
      ? "We’ll email you a link to choose a new password."
      : signup
        ? "Build a free QR menu for your restaurant. No card needed."
        : magic
          ? "We’ll send a sign-in link to your account email."
          : "Log in to manage your menu and orders.";
  const action = reset
    ? "Save password"
    : forgot
      ? "Send reset link"
      : signup
        ? "Create free account"
        : magic
          ? "Send sign-in link"
          : "Log in";
  function setMethod(next: "forgot" | "magic" | "password") {
    setSent(null);
    setForgot(next === "forgot");
    setMagic(next === "magic");
    setError(null);
    setVisible(false);
    setPassword("");
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-[54fr_46fr]">
      <div className="flex min-w-0 flex-col px-5 py-5 sm:px-10 sm:py-8 lg:px-[5vw]">
        <header className="flex items-center justify-between gap-4">
          <Wordmark withMark />
          {!reset && (
            <Link
              to={signup ? "/login" : "/signup"}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium hover:underline"
            >
              <span className="hidden text-muted-foreground sm:inline">
                {signup ? "Already registered?" : "New to Thaal?"}
              </span>
              {signup ? "Log in" : "Start free"} <ArrowUpRight aria-hidden size={16} />
            </Link>
          )}
        </header>
        <div className="mx-auto my-auto w-full max-w-[25rem] py-9 sm:py-16">
          {sent && (
            <MailCheck size={40} strokeWidth={1.5} className="mb-5 text-teal-ink" aria-hidden />
          )}
          <h1 className="text-[clamp(2.2rem,4vw,3.25rem)] leading-[1.04] text-balance">
            {heading}
          </h1>
          {sent ? (
            <div role="status">
              <p className="mt-4 leading-relaxed text-muted-foreground">
                {sent === "confirm"
                  ? "Look for a confirmation link at "
                  : "If you have an account, we’ll send a " +
                    (sent === "reset" ? "password reset" : "sign-in") +
                    " link to "}
                <strong className="font-medium text-foreground [overflow-wrap:anywhere]">
                  {email}
                </strong>
                . Check your spam folder if it doesn’t arrive.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSent(null);
                  setEmail("");
                  setPassword("");
                  setVisible(false);
                }}
                className="mt-5 min-h-11 text-sm underline underline-offset-4"
              >
                Use a different email
              </button>
            </div>
          ) : (
            <>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">{intro}</p>
              <form
                className="mt-7 space-y-5 [&_label>span]:text-sm [&_label>span]:font-medium [&_label>span]:text-foreground [&_input]:h-12 [&_input]:text-base [&_input]:focus:ring-2 [&_input]:focus:ring-ink/15"
                onSubmit={submit}
                aria-busy={busy}
              >
                {signup && (
                  <Input
                    label="Your name"
                    name="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    autoComplete="name"
                    required
                    placeholder="Enter your full name"
                    maxLength={120}
                  />
                )}
                {!reset && (
                  <Input
                    label="Email address"
                    name="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    placeholder="you@restaurant.com"
                  />
                )}
                {(regularLogin || signup || reset) && (
                  <div>
                    <div className="relative">
                      <Input
                        label={reset ? "New password" : "Password"}
                        name="password"
                        style={{ minHeight: 48 }}
                        type={visible ? "text" : "password"}
                        placeholder={
                          signup || reset ? "At least 8 characters" : "Enter your password"
                        }
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete={signup || reset ? "new-password" : "current-password"}
                        required
                        minLength={signup || reset ? 8 : undefined}
                        className="pr-14"
                      />
                      <button
                        type="button"
                        aria-label={visible ? "Hide password" : "Show password"}
                        className="absolute right-0 bottom-0 grid size-12 place-content-center rounded-lg text-muted-foreground hover:text-ink"
                        onClick={() => setVisible(!visible)}
                      >
                        {visible ? <EyeOff aria-hidden size={19} /> : <Eye aria-hidden size={19} />}
                      </button>
                    </div>
                    {regularLogin && (
                      <button
                        type="button"
                        className="mt-0.5 -mb-2 flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline"
                        disabled={busy}
                        onClick={() => setMethod("forgot")}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                )}
                {error && (
                  <p role="alert" className="text-sm text-alert">
                    {error}
                  </p>
                )}
                <Button className="w-full" size="lg" type="submit" disabled={busy}>
                  {busy ? "Please wait…" : action}
                  {!busy && <ArrowRight size={18} aria-hidden />}
                </Button>
              </form>
              {regularLogin && (
                <Button
                  variant="outline"
                  className="mt-3 h-12 w-full"
                  disabled={busy}
                  onClick={() => setMethod("magic")}
                >
                  <Mail size={17} aria-hidden />
                  Email me a sign-in link
                </Button>
              )}
              {signup && (
                <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
                  Joining a team? Use your invited email, then enter your staff code after you sign
                  up.
                </p>
              )}
            </>
          )}
          {(reset || forgot || magic) && (
            <a
              className="mt-4 flex min-h-11 items-center gap-2 text-sm font-medium hover:underline"
              href="/login"
              onClick={(e) => {
                if (!reset) {
                  e.preventDefault();
                  if (!busy) setMethod("password");
                }
              }}
            >
              <ArrowLeft size={16} aria-hidden /> Back to login
            </a>
          )}
        </div>
      </div>
      <TeaPrint />
    </main>
  );
}
// A two-colour café print with a patterned saucer and a marigold cup.
function TeaPrint() {
  return (
    <aside
      aria-hidden
      className="relative hidden min-h-full items-center justify-center overflow-hidden bg-ink text-paper lg:flex"
    >
      <svg
        className="absolute h-full w-full"
        viewBox="0 0 540 770"
        preserveAspectRatio="none"
        fill="none"
      >
        <defs>
          <pattern id="cloth" width="60" height="60" patternUnits="userSpaceOnUse">
            <path fill="currentColor" d="M0 0h30v30H0zm30 30h30v30H30z" />
          </pattern>
        </defs>
        <path d="M0 540H540V770H0z" fill="url(#cloth)" opacity=".12" />
        <path stroke="currentColor" strokeWidth="1.5" opacity=".6" d="M0 540H540" />
      </svg>
      <svg
        viewBox="0 0 540 770"
        className="absolute h-full w-full"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <g transform="rotate(-7 270 485)">
          <ellipse fill="var(--ink)" cx="274" cy="530" rx="201" ry="64" stroke="none" />
          <path fill="var(--paper)" d="M65 482q19 84 204 83t202-83Z" />
          <ellipse cx="268" cy="480" rx="203" ry="68" fill="var(--ink)" />
          <ellipse cx="268" cy="480" rx="158" ry="49" strokeWidth="2" />
          {Array.from({ length: 54 }, (_, i) => {
            const a = (i * Math.PI) / 27;
            // Keep the SVG identical across server and browser math implementations.
            const x = Math.cos(a);
            const y = Math.sin(a);
            return (
              <path
                key={i}
                d={`M${(268 + 168 * x).toFixed(2)} ${(480 + 53 * y).toFixed(2)}l${(24 * x).toFixed(2)} ${(11 * y).toFixed(2)}`}
                strokeWidth="4"
              />
            );
          })}
          <path d="M376 347C482 288 493 418 355 423" stroke="var(--marigold)" strokeWidth="28" />
          <path
            fill="var(--marigold)"
            stroke="var(--ink)"
            strokeWidth="5"
            d="M106 307C106 422 174 455 193 471L195 488Q259 513 324 487L325 470C362 442 401 398 401 307Z"
          />
          <ellipse
            cx="253.5"
            cy="307"
            rx="147.5"
            ry="47"
            fill="var(--paper)"
            stroke="var(--ink)"
            strokeWidth="5"
          />
          <path
            d="M122 321c29-48 232-51 263-1C342 361 164 365 122 321Z"
            stroke="none"
            fill="var(--ink)"
          />
          <path d="M146 320Q201 288 288 301M307 303l16 3" strokeWidth="2.5" />
          <path d="M128 372Q151 438 230 465M192 470Q255 495 325 470" stroke="var(--ink)" />
          <g transform="translate(270 415)" stroke="var(--ink)" fill="var(--ink)">
            {Array.from({ length: 8 }, (_, i) => (
              <path key={i} d="M0-10C-15-36 15-36 0-10" transform={`rotate(${i * 45})`} />
            ))}
            <circle r="5" />
          </g>
        </g>
        <path
          strokeWidth="6"
          d="M212 236C236 203 152 205 198 157M267 228C315 181 192 172 258 106M320 235C367 190 278 193 322 146"
        />
        <g fill="var(--marigold)" stroke="none">
          <path d="M96 189Q99 220 122 224Q99 228 96 259Q93 228 70 224Q93 220 96 189M424 122Q427 150 448 154Q427 158 424 186Q421 158 400 154Q421 150 424 122" />
          <circle cx="396" cy="216" r="5" />
          <circle cx="126" cy="152" r="5" />
        </g>
      </svg>
    </aside>
  );
}
