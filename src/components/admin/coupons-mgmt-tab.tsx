"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Tag, Trash2 } from "lucide-react";
import { usePortal } from "@/lib/portal-store";
import type { CouponDiscountType, CouponRecord } from "@/lib/types";

export function CouponsMgmtTab() {
  const { pushToast } = usePortal();
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Create/Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<CouponDiscountType>("flat");
  const [discountValue, setDiscountValue] = useState("");
  const [minOrderAmount, setMinOrderAmount] = useState("0");
  const [maxDiscountAmount, setMaxDiscountAmount] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const fetchCoupons = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/coupons", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; coupons?: CouponRecord[] };
      if (data.ok && Array.isArray(data.coupons)) setCoupons(data.coupons);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCoupons();
  }, [fetchCoupons]);

  const resetForm = () => {
    setEditingId(null);
    setCode("");
    setDescription("");
    setDiscountType("flat");
    setDiscountValue("");
    setMinOrderAmount("0");
    setMaxDiscountAmount("");
    setExpiresAt("");
    setIsActive(true);
    setFormError("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    const cleanCode = code.trim().toUpperCase();
    const val = Number(discountValue);
    if (!cleanCode || cleanCode.length < 3) {
      setFormError("Coupon code must be at least 3 characters.");
      return;
    }
    if (!Number.isFinite(val) || val <= 0) {
      setFormError("Discount value must be greater than zero.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId || undefined,
          code: cleanCode,
          description: description.trim() || `${cleanCode} Discount`,
          discountType,
          discountValue: val,
          minOrderAmount: Number(minOrderAmount || "0"),
          maxDiscountAmount: maxDiscountAmount ? Number(maxDiscountAmount) : undefined,
          expiresAt: expiresAt || undefined,
          isActive,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; coupon?: CouponRecord; error?: string };
      if (!res.ok || !data.ok || !data.coupon) {
        setFormError(data.error || "Could not save coupon.");
        return;
      }
      pushToast("Coupon Saved", `${data.coupon.code} is now ${data.coupon.isActive ? "Active" : "Inactive"}.`, "success");
      resetForm();
      void fetchCoupons();
    } catch {
      setFormError("Network error saving coupon.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (coupon: CouponRecord) => {
    const res = await fetch(`/api/coupons?id=${encodeURIComponent(coupon.id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setCoupons((prev) => prev.filter((c) => c.id !== coupon.id));
      pushToast("Coupon Removed", `${coupon.code} deleted.`, "info");
    }
  };

  const handleEdit = (c: CouponRecord) => {
    setEditingId(c.id);
    setCode(c.code);
    setDescription(c.description);
    setDiscountType(c.discountType);
    setDiscountValue(String(c.discountValue));
    setMinOrderAmount(String(c.minOrderAmount ?? 0));
    setMaxDiscountAmount(c.maxDiscountAmount ? String(c.maxDiscountAmount) : "");
    setExpiresAt(c.expiresAt ? c.expiresAt.slice(0, 10) : "");
    setIsActive(c.isActive);
    setFormError("");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[var(--text-primary)]">Coupon Manager</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Create flat (₹) or percentage (%) discount codes applied before launching Cashfree Checkout.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchCoupons()}
          disabled={loading}
          className="portal-btn-secondary !min-h-[36px] !rounded-full !px-3.5 !text-xs font-bold"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Create / Edit Coupon Form */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="locker-section-card grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
            Coupon Code *
          </label>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="e.g. MSN20"
            className="portal-input !h-10 !rounded-xl font-mono !text-xs uppercase"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
            Discount Type
          </label>
          <select
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value as CouponDiscountType)}
            className="portal-input !h-10 !rounded-xl !text-xs"
          >
            <option value="flat">Flat (₹)</option>
            <option value="percent">Percentage (%)</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
            Value ({discountType === "percent" ? "%" : "₹"}) *
          </label>
          <input
            type="number"
            min={1}
            value={discountValue}
            onChange={(e) => setDiscountValue(e.target.value)}
            placeholder={discountType === "percent" ? "e.g. 10" : "e.g. 20"}
            className="portal-input !h-10 !rounded-xl font-mono !text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
            Min Bill (₹)
          </label>
          <input
            type="number"
            min={0}
            value={minOrderAmount}
            onChange={(e) => setMinOrderAmount(e.target.value)}
            className="portal-input !h-10 !rounded-xl font-mono !text-xs"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
            Description
          </label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Festive ₹20 off on MeeSeva services"
            className="portal-input !h-10 !rounded-xl !text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
            Max Discount (₹ optional)
          </label>
          <input
            type="number"
            min={0}
            value={maxDiscountAmount}
            onChange={(e) => setMaxDiscountAmount(e.target.value)}
            className="portal-input !h-10 !rounded-xl font-mono !text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
            Expiry Date (optional)
          </label>
          <input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="portal-input !h-10 !rounded-xl !text-xs"
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
            Active (customers can apply right now)
          </label>
          <div className="flex items-center gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="portal-btn-secondary !min-h-[36px] !text-xs"
              >
                Cancel Edit
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="app-submit-pill !min-h-[36px] !px-4 !text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              {saving ? "Saving..." : editingId ? "Update Coupon" : "Create Coupon"}
            </button>
          </div>
        </div>
        {formError && (
          <p className="sm:col-span-2 lg:col-span-4 text-xs font-semibold text-rose-500">
            {formError}
          </p>
        )}
      </form>

      {/* Coupon List */}
      <div className="locker-section-card !p-0 overflow-hidden">
        {coupons.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-[var(--text-muted)]">
            No coupons created yet. Add one above to offer discounts before Cashfree checkout.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {coupons.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-0.5 font-mono font-bold text-sky-600 dark:text-sky-300">
                      <Tag className="h-3 w-3" />
                      {c.code}
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {c.discountType === "percent"
                        ? `${c.discountValue}% OFF`
                        : `₹${c.discountValue} OFF`}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        c.isActive
                          ? "bg-emerald-500/15 text-emerald-500"
                          : "bg-slate-500/15 text-slate-400"
                      }`}
                    >
                      {c.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {c.description} · Min Bill ₹{c.minOrderAmount || 0}
                    {c.expiresAt ? ` · Expires ${c.expiresAt.slice(0, 10)}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleEdit(c)}
                    className="portal-btn-secondary !min-h-[30px] !px-2.5 !text-[11px]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(c)}
                    className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20"
                    title="Delete Coupon"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
