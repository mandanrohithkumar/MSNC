"use client";

import { useState } from "react";
import { ChevronDown, FileText, Plus, ShieldCheck, Trash2 } from "lucide-react";
import {
  AADHAAR_REDACTED,
  type CertDraftState,
  type CertFieldDef,
  type CertSchema,
  type CertTableDef,
} from "@/lib/generic-cert-schema";

interface SchemaCertDetailsSectionsProps {
  schema: CertSchema;
  draft: CertDraftState;
  onChange: (updater: (prev: CertDraftState) => CertDraftState) => void;
  onSyncCoreField?: (
    target: NonNullable<CertFieldDef["syncCore"]>,
    value: string
  ) => void;
}

export function SchemaCertDetailsSections({
  schema,
  draft,
  onChange,
  onSyncCoreField,
}: SchemaCertDetailsSectionsProps) {
  const initialOpen =
    schema.sections.find((s) => s.defaultOpen)?.id ?? schema.sections[0]?.id ?? null;
  const [openSection, setOpenSection] = useState<string | null>(initialOpen);

  const toggle = (id: string) => {
    setOpenSection((prev) => (prev === id ? null : id));
  };

  const setValue = (field: CertFieldDef, rawVal: string) => {
    const val = field.uppercase ? rawVal.toUpperCase() : rawVal;
    onChange((prev) => ({
      ...prev,
      values: { ...prev.values, [field.key]: val },
    }));
    if (field.syncCore && onSyncCoreField) {
      onSyncCoreField(field.syncCore, val);
    }
  };

  const updateTableCell = (
    tableKey: string,
    rowIndex: number,
    colKey: string,
    value: string
  ) => {
    onChange((prev) => {
      const existing = prev.tables[tableKey] ?? [];
      const next = existing.map((row, idx) =>
        idx === rowIndex ? { ...row, [colKey]: value } : row
      );
      return {
        ...prev,
        tables: { ...prev.tables, [tableKey]: next },
      };
    });
  };

  const addTableRow = (table: CertTableDef) => {
    onChange((prev) => {
      const existing = prev.tables[table.key] ?? [];
      if (table.maxRows && existing.length >= table.maxRows) return prev;
      const blank: Record<string, string> = {};
      for (const col of table.columns) blank[col.key] = "";
      return {
        ...prev,
        tables: { ...prev.tables, [table.key]: [...existing, blank] },
      };
    });
  };

  const removeTableRow = (tableKey: string, rowIndex: number) => {
    onChange((prev) => {
      const existing = prev.tables[tableKey] ?? [];
      if (existing.length <= 1) return prev;
      return {
        ...prev,
        tables: {
          ...prev.tables,
          [tableKey]: existing.filter((_, idx) => idx !== rowIndex),
        },
      };
    });
  };

  return (
    <div className="mt-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          {schema.shortTitle} Form Details
        </p>
        <span className="text-[11px] font-medium text-[var(--text-muted)]">
          {schema.badgeText}
        </span>
      </div>

      {schema.sections.map((sec) => {
        const isOpen = openSection === sec.id;
        const fillableFields = sec.fields.filter(
          (f) => f.kind !== "readonly-note" && f.kind !== "masked-aadhaar"
        );
        const filledCount = fillableFields.filter((f) => {
          if (f.kind === "checkbox") return draft.values[f.key] === "true";
          return Boolean((draft.values[f.key] ?? "").trim());
        }).length;
        const badge =
          fillableFields.length > 0
            ? `${filledCount}/${fillableFields.length}`
            : sec.tables && sec.tables.length > 0
              ? `${sec.tables.reduce(
                  (s, t) => s + (draft.tables[t.key]?.length ?? 0),
                  0
                )} row(s)`
              : "Info";

        return (
          <div
            key={sec.id}
            className="overflow-hidden rounded-2xl border transition"
            style={{
              background: "var(--app-jurisdiction-bg)",
              borderColor: isOpen
                ? "var(--border-strong)"
                : "var(--app-jurisdiction-border)",
            }}
          >
            <button
              type="button"
              onClick={() => toggle(sec.id)}
              aria-expanded={isOpen}
              aria-controls={`sc-acc-${schema.serviceId}-${sec.id}`}
              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-[var(--bg-elevated)]/60"
            >
              <span className="flex min-w-0 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-sky-500" />
                <span className="truncate text-xs font-bold text-[var(--text-primary)] sm:text-[13px]">
                  {sec.title}
                  {sec.required && <span className="ml-0.5 text-rose-500">*</span>}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                  {badge}
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-[var(--text-muted)] transition-transform duration-200 ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </span>
            </button>

            {isOpen && (
              <div
                id={`sc-acc-${schema.serviceId}-${sec.id}`}
                className="space-y-3 border-t px-4 py-3.5"
                style={{ borderColor: "var(--locker-divider)" }}
              >
                {sec.fields.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {sec.fields.map((field) => {
                      if (
                        field.showWhen &&
                        (draft.values[field.showWhen.field] ?? "") !==
                          field.showWhen.equals
                      ) {
                        return null;
                      }

                      const colClass =
                        field.colSpan === 2 ? "sm:col-span-2" : "";
                      const val = draft.values[field.key] ?? "";

                      if (field.kind === "readonly-note") {
                        const toneCls =
                          field.tone === "amber"
                            ? "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-200"
                            : field.tone === "emerald"
                              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200"
                              : "border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-200";
                        return (
                          <div
                            key={field.key}
                            className={`rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${toneCls} ${colClass}`}
                          >
                            <strong>{field.label}:</strong>{" "}
                            {field.defaultValue ?? ""}
                          </div>
                        );
                      }

                      if (field.kind === "masked-aadhaar") {
                        return (
                          <div
                            key={field.key}
                            className={`flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] ${colClass}`}
                          >
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-secondary)]">
                              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                              {field.label}
                            </span>
                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-300">
                              {AADHAAR_REDACTED}
                            </span>
                          </div>
                        );
                      }

                      if (field.kind === "checkbox") {
                        const checked = val === "true";
                        return (
                          <label
                            key={field.key}
                            className={`flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs leading-relaxed text-[var(--text-secondary)] ${colClass}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setValue(field, e.target.checked ? "true" : "false")
                              }
                              className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-500"
                            />
                            <span>
                              {field.label}
                              {field.required && (
                                <span className="ml-0.5 text-rose-500">*</span>
                              )}
                            </span>
                          </label>
                        );
                      }

                      if (field.kind === "toggle") {
                        const opts = field.options ?? ["No", "Yes"];
                        return (
                          <div key={field.key} className={colClass}>
                            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                              {field.label}
                              {field.required && (
                                <span className="ml-0.5 text-rose-500">*</span>
                              )}
                            </label>
                            <div className="mt-1 inline-flex w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5">
                              {opts.map((opt) => {
                                const active = (val || opts[0]) === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() => setValue(field, opt)}
                                    className={`flex-1 rounded-md px-2.5 py-1.5 text-[11px] font-bold transition ${
                                      active
                                        ? "pill-nav-active shadow-2xs"
                                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      }

                      if (field.kind === "radio") {
                        const opts = field.options ?? [];
                        return (
                          <div key={field.key} className={colClass}>
                            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                              {field.label}
                              {field.required && (
                                <span className="ml-0.5 text-rose-500">*</span>
                              )}
                            </label>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {opts.map((opt) => {
                                const active = val === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      setValue(field, active ? "" : opt)
                                    }
                                    className={`h-9 flex-1 min-w-[60px] rounded-lg border px-2 text-[11px] font-bold transition ${
                                      active
                                        ? "border-orange-500/60 bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                                        : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-sky-500/40"
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      }

                      if (field.kind === "select") {
                        return (
                          <div key={field.key} className={colClass}>
                            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                              {field.label}
                              {field.required && (
                                <span className="ml-0.5 text-rose-500">*</span>
                              )}
                            </label>
                            <select
                              value={val}
                              onChange={(e) => setValue(field, e.target.value)}
                              className="portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold"
                            >
                              {(field.options ?? []).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      }

                      if (field.kind === "textarea") {
                        return (
                          <div key={field.key} className={colClass}>
                            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                              {field.label}
                              {field.required && (
                                <span className="ml-0.5 text-rose-500">*</span>
                              )}
                            </label>
                            <textarea
                              rows={2}
                              value={val}
                              onChange={(e) => setValue(field, e.target.value)}
                              placeholder={field.placeholder}
                              className={`portal-input mt-1 resize-none !rounded-lg !px-2.5 !py-2 !text-xs font-medium ${
                                field.uppercase ? "uppercase" : ""
                              }`}
                            />
                          </div>
                        );
                      }

                      return (
                        <div key={field.key} className={colClass}>
                          <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                            {field.label}
                            {field.required && (
                              <span className="ml-0.5 text-rose-500">*</span>
                            )}
                          </label>
                          <input
                            type={field.kind === "date" ? "date" : field.kind === "number" ? "number" : "text"}
                            value={val}
                            onChange={(e) => setValue(field, e.target.value)}
                            placeholder={field.placeholder}
                            className={`portal-input mt-1 !h-9 !rounded-lg !px-2.5 !text-xs font-semibold ${
                              field.uppercase ? "uppercase" : ""
                            }`}
                          />
                          {field.helper && (
                            <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                              {field.helper}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Repeatable Tables */}
                {(sec.tables ?? []).map((tbl) => {
                  if (
                    tbl.toggleField &&
                    (draft.values[tbl.toggleField] ?? "") !==
                      (tbl.toggleValue ?? "Available")
                  ) {
                    return null;
                  }
                  const rows = draft.tables[tbl.key] ?? [];
                  return (
                    <div
                      key={tbl.key}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/40 p-3"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-bold text-[var(--text-primary)]">
                          {tbl.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => addTableRow(tbl)}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2 py-1 text-[10.5px] font-bold text-sky-600 transition hover:bg-sky-500/20 dark:text-sky-300"
                        >
                          <Plus className="h-3 w-3" />
                          Add Row
                        </button>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[460px] border-collapse text-[11px]">
                          <thead>
                            <tr>
                              <th className="border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-1 text-center font-bold">
                                #
                              </th>
                              {tbl.columns.map((col) => (
                                <th
                                  key={col.key}
                                  className="border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-1 text-left font-bold"
                                >
                                  {col.label}
                                </th>
                              ))}
                              <th className="w-8 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 py-1" />
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map((row, rIdx) => (
                              <tr key={rIdx}>
                                <td className="border border-[var(--border-subtle)] px-1.5 py-1 text-center font-mono text-[10px]">
                                  {rIdx + 1}
                                </td>
                                {tbl.columns.map((col) => (
                                  <td
                                    key={col.key}
                                    className="border border-[var(--border-subtle)] p-0.5"
                                  >
                                    <input
                                      type="text"
                                      value={row[col.key] ?? ""}
                                      onChange={(e) =>
                                        updateTableCell(
                                          tbl.key,
                                          rIdx,
                                          col.key,
                                          e.target.value
                                        )
                                      }
                                      placeholder={col.placeholder ?? ""}
                                      className="w-full rounded bg-transparent px-1.5 py-1 text-[11px] font-medium text-[var(--text-primary)] focus:bg-[var(--bg-input)] focus:outline-none"
                                    />
                                  </td>
                                ))}
                                <td className="border border-[var(--border-subtle)] p-0.5 text-center">
                                  <button
                                    type="button"
                                    disabled={rows.length <= 1}
                                    onClick={() => removeTableRow(tbl.key, rIdx)}
                                    aria-label="Remove row"
                                    className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] transition hover:bg-rose-500/15 hover:text-rose-500 disabled:opacity-30"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
