import HomeLink from "next/link";
import { SignIn } from "@clerk/nextjs";
import { ThemeToggle } from "@/components/shared/theme-toggle";

export default function Page() {
  return (
    <main className="mx-auto max-w-5xl p-5">
      <header className="flex items-center justify-between">
        <HomeLink href="/" aria-label="ClientFlow home" className="rounded-md hover:opacity-80 focus-visible:ring-2"><strong className="text-xl text-primary">ClientFlow</strong></HomeLink><ThemeToggle />
      </header>
      <div className="flex min-h-[80vh] justify-center items-center py-8">
        <SignIn routing="hash" signUpUrl="/register" fallbackRedirectUrl="/dashboard" />
      </div>
    </main>
  );
}
