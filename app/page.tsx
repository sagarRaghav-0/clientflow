import type { Metadata } from "next";
import Link from "next/link";
import {
  Layers,
  Users,
  Columns3,
  FileText,
  ChartNoAxesCombined,
  Check,
  Plus,
} from "lucide-react";
import { HomeActions } from "./home-actions";
import Preview from "./flow-preview";
import "./flow-home.css";

export const metadata: Metadata = {
  title: "Freelance business dashboard",
  description:
    "Manage clients, plan project work, create PDF invoices and track payments with ClientFlow.",
};
const tools = [
  {
    icon: Users,
    title: "Clients & proposals",
    copy: "Keep contact details and proposals together. Turn a won lead into a client without retyping their details.",
  },
  {
    icon: Columns3,
    title: "Project boards",
    copy: "Set deadlines, attach files and move tasks from backlog to done. Switch to a list when you need a closer look.",
  },
  {
    icon: FileText,
    title: "Invoices & payments",
    copy: "Create a PDF with itemized services, tax and discounts. Record partial payments and see the remaining balance.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Cash flow",
    copy: "Compare payments and expenses across months. Keep currencies separate and export a report for your records.",
  },
];
const faq = [
  [
    "Can I work with international clients?",
    "Yes. Choose a currency for each invoice and filter your reports by currency. ClientFlow keeps those totals separate and does not convert exchange rates.",
  ],
  [
    "Can I send a proposal or collect a payment here?",
    "ClientFlow tracks proposals and payments. Share proposals and invoice PDFs yourself, then record payments as they arrive.",
  ],
  [
    "What happens when I finish a project?",
    "Mark the project complete and keep its tasks and files in your workspace. The invoices and payment history stay available for review.",
  ],
  [
    "Can I use ClientFlow on my phone?",
    "Yes. Open the dashboard in your mobile browser. The project list view is useful on smaller screens.",
  ],
];
function Brand() {
  return (
    <Link className="fh-brand" href="/">
      <span>
        <Layers size={22} />
      </span>
      ClientFlow
    </Link>
  );
}
export default function Home() {
  return (
    <main className="fh">
      <header>
        <div className="fh-inner">
          <Brand />
          <nav aria-label="Main">
            <a href="#features">Features</a>
            <a href="#questions">FAQ</a>
          </nav>
          <HomeActions area="header" />
        </div>
      </header>
      <div className="fh-hero">
        <div className="fh-inner">
          <div className="fh-copy">
            <div className="fh-kicker">
              <i /> Built for freelancers
            </div>
            <h1>
              From first lead
              <br />
              to <em>final payment.</em>
            </h1>
            <p>
              Organize client work, stay ahead of deadlines and see what you’re
              owed. Run your freelance business from one dashboard.
            </p>
            <div className="fh-actions">
              <HomeActions area="hero" />
            </div>
          </div>
          <Preview />
        </div>
      </div>
      <section className="fh-inner fh-features" id="features">
        <div className="fh-kicker">Inside ClientFlow</div>
        <h2>One workspace for every job.</h2>
        <div>
          {tools.map(({ icon: Icon, title, copy }) => (
            <article key={title}>
              <span>
                <Icon size={22} />
              </span>
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="fh-inner fh-faq" id="questions">
        <div>
          <div className="fh-kicker">FAQ</div>
          <h2>Before you start</h2>
        </div>
        <div>
          {faq.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus size={18} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="fh-inner fh-end">
        <div>
          <h2>Start with your next client.</h2>
          <p>
            <Check size={17} /> Add a contact, plan the work and track the
            invoice.
          </p>
        </div>
        <HomeActions area="end" />
      </section>
      <footer className="fh-inner">
        <Brand />
        <HomeActions area="footer" />
      </footer>
    </main>
  );
}
