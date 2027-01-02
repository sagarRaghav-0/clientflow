import { SignIn, SignUp } from "@clerk/nextjs";
import { Layers } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "./theme-toggle";

const appearance = {
  variables: {
    colorPrimary: "var(--primary)",
    colorPrimaryForeground: "var(--primary-foreground)",
    colorBackground: "var(--card)",
    colorForeground: "var(--foreground)",
    colorNeutral: "var(--foreground)",
    colorMuted: "var(--muted)",
    colorMutedForeground: "var(--muted-foreground)",
    colorInput: "var(--background)",
    colorInputForeground: "var(--foreground)",
    colorBorder: "var(--border)",
    colorRing: "var(--ring)",
    fontFamily: "var(--font-geist-sans), sans-serif",
    borderRadius: "0.75rem",
  },
  elements: {
    rootBox: { width: "100%" },
    cardBox: {
      width: "100%",
      borderRadius: "1.25rem",
      border: "1px solid var(--border)",
      boxShadow: "0 18px 60px -24px rgb(49 46 129 / 25%)",
    },
    card: { background: "var(--card)" },
    footer: { background: "var(--card)" },
    headerTitle: { fontSize: "1.4rem", letterSpacing: "-0.035em" },
    formFieldInput: { minHeight: "2.75rem" },
    socialButtonsBlockButton: { minHeight: "2.75rem" },
    formButtonPrimary: {
      minHeight: "2.75rem",
      background: "var(--primary)",
      color: "var(--primary-foreground)",
      boxShadow: "none",
      fontWeight: 600,
      "&:hover": { filter: "brightness(1.08)" },
    },
    footerActionLink: { color: "var(--primary)", fontWeight: 600 },
  },
} as const;

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-3 sm:px-8">
          <Link href="/" aria-label="ClientFlow home"
            className="flex items-center gap-2 rounded-xl text-lg font-bold tracking-tight hover:opacity-80 focus-visible:ring-2 sm:text-xl">
            <span className="grid size-9 place-items-center rounded-xl bg-[#574ce1] text-white">
              <Layers size={22} aria-hidden />
            </span>
            ClientFlow
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main className="grid flex-1 place-items-center bg-radial-[ellipse_at_50%_30%] from-primary/10 to-transparent to-70% px-3 py-8 sm:py-12">
        <div className="w-full min-w-0 max-w-[26rem]">
          {mode === "login" ? (
            <SignIn appearance={appearance} routing="hash" signUpUrl="/register" fallbackRedirectUrl="/dashboard" />
          ) : (
            <SignUp appearance={appearance} routing="hash" signInUrl="/login" fallbackRedirectUrl="/dashboard" />
          )}
        </div>
      </main>
    </div>
  );
}
