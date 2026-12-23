"use client";

import type { ApplicationStatus, PaymentStatus } from "@/lib/types";

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const clsMap: Record<ApplicationStatus, string> = {
    Pending: "badge-amber",
    Accepted: "badge-sky",
    "In Progress": "badge-sky",
    Completed: "badge-emerald",
    Rejected: "badge-rose",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${clsMap[status]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        status === "Paid" ? "badge-emerald" : "badge-amber"
      }`}
    >
      {status}
    </span>
  );
}
