import {
  Clock3,
  FolderKanban,
  IndianRupee,
  Layers,
  Users,
} from "lucide-react";

import { ThemeToggle } from "@/components/shared/theme-toggle";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const stats = [
  {
    title: "Total Revenue",
    value: "₹1,24,500",
    description: "+18.2% this month",
    icon: IndianRupee,
    color: "text-success",
    background: "bg-success/10",
  },
  {
    title: "Active Projects",
    value: "12",
    description: "3 due this week",
    icon: FolderKanban,
    color: "text-primary",
    background: "bg-primary/10",
  },
  {
    title: "Total Clients",
    value: "24",
    description: "4 new clients",
    icon: Users,
    color: "text-info",
    background: "bg-info/10",
  },
  {
    title: "Pending Payments",
    value: "₹32,000",
    description: "5 unpaid invoices",
    icon: Clock3,
    color: "text-warning",
    background: "bg-warning/10",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Layers className="size-6" />
            </div>

            <h1 className="text-xl font-bold tracking-tight">
              ClientFlow
            </h1>
          </div>

          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-8 px-5 py-10 lg:px-8">
        <section>
          <Badge variant="secondary">
            Design System Preview
          </Badge>

          <h2 className="mt-4 text-3xl font-bold">
            Welcome back, Sagar
          </h2>

          <p className="mt-2 text-muted-foreground">
            Here&apos;s an overview of your freelance business.
          </p>
        </section>

        <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => {
            const Icon = stat.icon;

            return (
              <Card
                key={stat.title}
                className="transition-shadow hover:shadow-md"
              >
                <CardHeader className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {stat.title}
                  </CardTitle>

                  <div
                    className={`rounded-xl p-2.5 ${stat.background}`}
                  >
                    <Icon
                      className={`size-5 ${stat.color}`}
                    />
                  </div>
                </CardHeader>

                <CardContent>
                  <p className="text-3xl font-bold tracking-tight">
                    {stat.value}
                  </p>

                  <p className="mt-2 text-sm text-muted-foreground">
                    {stat.description}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Button Variants</CardTitle>
            </CardHeader>

            <CardContent className="flex flex-wrap gap-3">
              <Button>Primary</Button>

              <Button variant="secondary">
                Secondary
              </Button>

              <Button variant="outline">
                Outline
              </Button>

              <Button variant="destructive">
                Delete
              </Button>

              <Button variant="ghost">
                Ghost
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Payment Status</CardTitle>
            </CardHeader>

            <CardContent className="flex flex-wrap gap-3">
              <Badge className="bg-success/10 text-success">
                Paid
              </Badge>

              <Badge className="bg-warning/10 text-warning">
                Pending
              </Badge>

              <Badge className="bg-destructive/10 text-destructive">
                Overdue
              </Badge>

              <Badge className="bg-info/10 text-info">
                Processing
              </Badge>

              <Badge variant="secondary">
                Draft
              </Badge>
            </CardContent>
          </Card>
        </section>

        <Card>
          <CardHeader>
            <CardTitle>Colour Palette</CardTitle>
          </CardHeader>

          <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <div className="h-20 rounded-xl bg-primary" />
              <p className="mt-2 text-sm">Primary</p>
            </div>

            <div>
              <div className="h-20 rounded-xl bg-success" />
              <p className="mt-2 text-sm">Success</p>
            </div>

            <div>
              <div className="h-20 rounded-xl bg-warning" />
              <p className="mt-2 text-sm">Warning</p>
            </div>

            <div>
              <div className="h-20 rounded-xl bg-destructive" />
              <p className="mt-2 text-sm">Danger</p>
            </div>

            <div>
              <div className="h-20 rounded-xl bg-info" />
              <p className="mt-2 text-sm">Information</p>
            </div>

            <div>
              <div className="h-20 rounded-xl border bg-muted" />
              <p className="mt-2 text-sm">Muted</p>
            </div>
          </CardContent>
        </Card>

        <footer className="text-center text-sm text-muted-foreground">
          ClientFlow · Design System v1.0
        </footer>
      </div>
    </main>
  );
}