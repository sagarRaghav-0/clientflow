"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import type { TDocumentDefinitions, TableCell } from "pdfmake/interfaces";
type Data = {
  code: string;
  status: string;
  title: string;
  dates: string[];
  from: string[];
  to: string[];
  rows: string[][];
  totals: string[][];
  notes: string;
  currency: string;
};
export function definition(d: Data): TDocumentDefinitions {
  const ink = "#182139",
    muted = "#54627a",
    accent = "#5145cd";
  const table: TableCell[][] = [
    ["Service", "Qty", "Rate", "Amount"].map((text, i) => ({
      text,
      color: "#ffffff",
      bold: true,
      fillColor: ink,
      alignment: i ? "right" : "left",
      margin: [4, 6, 4, 6],
    })),
  ];
  for (const row of d.rows)
    table.push(
      row.map((text, i) => ({
        text,
        alignment: i ? "right" : "left",
        margin: [4, 6, 4, 6],
      })),
    );
  return {
    pageSize: "A4",
    pageMargins: [40, 44, 40, 58],
    info: { title: "Invoice " + d.code },
    defaultStyle: {
      font: "Roboto",
      fontSize: 10,
      color: ink,
      lineHeight: 1.22,
    },
    footer: (n, pages) => ({
      columns: [
        { text: d.code + "   /   " + d.status },
        { text: n + " / " + pages, alignment: "right" },
      ],
      margin: [40, 16, 40, 0],
      color: muted,
      fontSize: 9,
    }),
    content: [
      {
        canvas: [{ type: "rect", x: 0, y: 0, w: 515, h: 4, color: accent }],
        margin: [0, 0, 0, 20],
      },
      {
        columns: [
          {
            width: "*",
            stack: [
              {
                text: "INVOICE",
                characterSpacing: 2,
                fontSize: 22,
                bold: true,
              },
              { text: d.code, color: accent, bold: true, fontSize: 13 },
            ],
          },
          {
            width: 180,
            alignment: "right",
            stack: [
              { text: d.status.toUpperCase(), color: accent, bold: true },
              ...d.dates,
            ],
          },
        ],
      },
      { text: d.title, fontSize: 13, bold: true, margin: [0, 14, 0, 18] },
      {
        columns: [d.from, d.to].map((lines, i) => ({
          width: "*",
          stack: [
            {
              text: i ? "BILL TO" : "FROM",
              fontSize: 9,
              color: muted,
              bold: true,
              margin: [0, 0, 0, 5] as [number, number, number, number],
            },
            ...lines.map((text, k) => ({ text, bold: k === 0 })),
          ],
        })),
        columnGap: 25,
        margin: [0, 0, 0, 20],
      },
      {
        text: "Currency  ·  " + d.currency,
        alignment: "right",
        color: muted,
        margin: [0, 0, 0, 6],
      },
      {
        table: { headerRows: 1, widths: ["*", 44, 92, 102], body: table },
        layout: "lightHorizontalLines",
      },
      {
        unbreakable: true,
        stack: d.totals.map(([label, value], i) => ({
          columns: [
            { text: label, alignment: "right" },
            { text: value, width: 150, alignment: "right" },
          ],
          bold: i === d.totals.length - 1 || label === "Total",
          color: i === d.totals.length - 1 ? accent : ink,
          margin: [0, 5, 0, 0],
        })),
        margin: [0, 12, 0, 18],
      },
      ...(d.notes
        ? [{ text: "Notes", bold: true, color: muted }, { text: d.notes }]
        : []),
    ],
  };
}
export function InvoiceDownload({
  data,
  disabled,
}: {
  data: Data;
  disabled: boolean;
}) {
  const [working, setWorking] = useState(false);
  async function download() {
    if (working || disabled) return;
    setWorking(true);
    try {
      const [lib, fonts] = await Promise.all([
        import("pdfmake/build/pdfmake"),
        import("pdfmake/build/vfs_fonts"),
      ]);
      const pdf = lib.default ?? lib;
      pdf.addVirtualFileSystem(fonts.default ?? fonts);
      await pdf
        .createPdf(definition(data))
        .download(
          (data.code.replace(/[^a-z0-9_-]/gi, "-") || "Invoice") + ".pdf",
        );
    } catch {
      toast.error("PDF download failed. Use Print to save a copy.");
    } finally {
      setWorking(false);
    }
  }
  return (
    <button
      type="button"
      className="inline-flex items-center gap-2 rounded-lg border bg-card px-4 py-2 text-sm font-medium text-primary disabled:opacity-50"
      disabled={working || disabled}
      onClick={download}
    >
      <Download size={16} />
      {working ? "Preparing PDF…" : "Download PDF"}
    </button>
  );
}
