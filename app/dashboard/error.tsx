"use client";
import Link from "next/link";
export default function DashboardError({reset}:{error:Error & {digest?:string};reset:()=>void}){
 return <main className="mx-auto my-16 max-w-lg rounded-2xl border bg-card p-6">
 <h1 className="text-xl font-semibold">This dashboard view couldn’t open</h1>
 <p role="alert" className="my-4 text-sm text-muted-foreground">Please try loading it again. If you just saved something, check the record before submitting again.</p>
 <button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground" onClick={reset}>Try again</button>
 <Link className="ml-4 text-sm text-primary" href="/dashboard">Overview</Link>
 </main>
}