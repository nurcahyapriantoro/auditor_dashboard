"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { CHART_DOCS } from "../lib/chartDocs";

type Props = {
  className?: string;
};

export default function ChartGuideNav({ className }: Props) {
  const pathname = usePathname();

  const items = [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/docs/charts", label: "Index" },
    ...CHART_DOCS.map((doc) => ({ href: `/docs/charts/${doc.slug}`, label: doc.title })),
  ];

  return (
    <div
      className={`w-full overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm ${
        className ?? ""
      }`}
    >
      <div className="flex min-w-max items-center gap-2 p-2">
        {items.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                active
                  ? "bg-brand-navy text-white"
                  : "text-brand-navy hover:bg-slate-100"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
