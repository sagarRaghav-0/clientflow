# ClientFlow

A freelance business dashboard for tracking leads, managing client projects, and keeping invoices and payments in one place.

[**Explore the live demo**](https://clientflow-rosy-phi.vercel.app/) · [Run locally](#run-locally) · [Architecture](#architecture)

**Try it without an account.** On the homepage, switch between **Overview**, **Projects**, and **Invoices** to explore the sample workspace. The full dashboard requires sign-in. The public demo uses Clerk development mode. Use fictional records and sample files only.

## A workflow to try

Imagine a client hires you to redesign a website.

1. Add the prospect in **Leads**, create a proposal, and convert the won lead into a client.
2. Create a project for that client. Add design and development tasks, set due dates, and move the cards across the Kanban board.
3. Draft an invoice with $500 for design and $1,000 for development. Leave tax and discount at zero. Review the PDF and issue the invoice.
4. Record a $500 payment. The invoice should show **$1,000 outstanding**.
5. Add a $35 expense in USD. With just those transactions in the selected period, **Analytics** should show **$465 net cash flow**. The unpaid balance stays separate from cash received.

## Features

| Area | What you can do |
| --- | --- |
| Overview | Review payment trends, project status, upcoming deadlines, and recent activity. |
| Clients | Search, filter, sort, and page through contacts. Open a client profile to review work and payment history. |
| Sales | Track deal stages, estimated value, follow-ups, proposals, and conversions. |
| Projects | Switch between board and list views, drag tasks between stages, and attach files to projects or tasks. |
| Invoicing | Create itemized drafts, apply discounts and taxes, download PDFs, and record partial payments. |
| Analytics | Compare periods, review project cash flow, filter by currency, and export CSV reports. |
| Settings | Update business details, default currency, invoice prefix, theme, and notification preferences. |

Payments are recorded manually. ClientFlow does not process cards or automatically send invoices. Reports keep currencies separate and do not apply exchange rates. Notification preferences are saved, but automated delivery is pending.

## Architecture

| Layer | Implementation |
| --- | --- |
| Application | Next.js 16 App Router, React 19, TypeScript |
| Interface | Tailwind CSS, shadcn/ui, Lucide, next-themes |
| Data and interaction | TanStack Query, TanStack Table, dnd kit, Recharts |
| Identity | Clerk with Supabase third-party authentication |
| Persistence | PostgreSQL, Supabase Storage, SQL migrations |
| Documents and hosting | pdfmake, Vercel |

### How a workspace is selected

[Clerk middleware](proxy.ts) provides session context. The [dashboard server component](app/dashboard/page.tsx) checks the session and redirects signed-out visitors to login. It calls `cf_ensure_workspace()` to find or create the workspace for the Clerk issuer and subject.

The browser and server [Supabase clients](lib/supabase) pass Clerk session tokens to Supabase. PostgreSQL row-level security policies use `cf_workspace_id()` to scope records. Storage policies check the workspace UUID at the start of each object path. The same email on a different Clerk instance can map to a different workspace.

### How billing works

The [billing migration](supabase/migrations/20261228000900_billing.sql) creates an invoice draft and its items in a single database function. The payment trigger serializes payments for each invoice and checks the remaining balance before insertion. The [invoice summary view](supabase/migrations/20261228000400_financial_management.sql) calculates totals, outstanding balances, and payment status.

## Run locally

Use Node.js 24, npm, Git, a Clerk application, and a separate Supabase project for development.

### 1. Install dependencies

```sh
git clone https://github.com/sagarRaghav-0/clientflow.git
cd clientflow
npm ci
```

### 2. Connect Clerk and Supabase

Enable the Supabase integration for your Clerk instance. In Supabase, add Clerk as a third-party authentication provider using the matching Clerk domain. Follow the [Clerk and Supabase setup guide](https://supabase.com/docs/guides/auth/third-party/clerk).

### 3. Initialize a fresh database

Run the SQL files in [supabase/migrations](supabase/migrations) once, in ascending filename order, using the Supabase SQL Editor. Skip this step if the database already has these migrations.

1. Run migrations **01–06** to create the application tables, policies, activity triggers, and invoice view.
2. Before migration **07**, create three **private** Storage buckets named `avatars`, `project-files`, and `expense-receipts`.
3. Run **07** for Storage policies, **08** for Clerk identity mapping, and **09** for invoice creation and payment checks.

Migration 08 expects the policies created by the preceding migrations. If a migration fails, resolve the error before continuing.

### 4. Configure the environment

Create `.env.local` in the project root. Replace the first four placeholders with values from your own Supabase project and Clerk instance.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=<supabase-project-url>
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<supabase-publishable-key>
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=<clerk-publishable-key>
CLERK_SECRET_KEY=<clerk-secret-key>
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/login
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/register
NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL=/dashboard
NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL=/dashboard
```

Keep `CLERK_SECRET_KEY` server-side. Never commit `.env.local` or use a Supabase service-role key in the browser.

### 5. Start the app

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000), register a test account, and visit [the dashboard](http://localhost:3000/dashboard). A new workspace starts empty. The sample data on the homepage is independent of your database.

## Verification

```sh
npx tsc --noEmit
npm run lint
npm run build
npm run start
```

Stop the development server before starting the production build on the same port. These commands check types, lint the source, build the app, and serve it locally. For an end-to-end check, run the sample workflow above, refresh to confirm persistence, and verify that a second test account cannot see the first account’s records or files.

## Source guide

- [Dashboard modules](app/dashboard) include the workspace shell, client directory, project board, billing, sales, analytics, and settings.
- [Shared UI](components/ui) contains reusable controls and dialogs.
- [Providers](providers) configure application-wide theme and interface behavior.
- [Database types](types/database.types.ts) describe the Supabase schema used by TypeScript.

## Author

Built by [Sagar Raghav](https://github.com/sagarRaghav-0).
