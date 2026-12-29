"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";

export function HomeActions({ area }: { area: "header" | "hero" | "end" | "footer" }) {
  const { isSignedIn, isLoaded } = useAuth();
  const primary = area !== "footer";
  if (!isLoaded) return <Link href="/dashboard">Open dashboard</Link>;
  if (isSignedIn) {
    return (
      <>
        <Link href="/dashboard" className={area === "hero" || area === "end" ? "fh-cta" : undefined}>
          Open dashboard {area === "hero" && <ArrowRight size={17} />}
        </Link>
        {area === "hero" && <a href="#features">Explore features</a>}
      </>
    );
  }
  return (
    <>
      {(area === "header" || area === "footer") && <Link href="/login">Sign in</Link>}
      <Link className={primary ? "fh-cta" : undefined} href="/register">
        Create account {primary && <ArrowRight size={17} />}
      </Link>
      {area === "hero" && <Link href="/dashboard">Open dashboard <ArrowUpRight size={17} /></Link>}
    </>
  );
}
