"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FilePlus2,
  FolderLock,
  Info,
  Layers,
  ListChecks,
  MapPin,
  Menu,
  Pin,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { DynamicIcon } from "@/lib/icon-map";
import { usePortal } from "@/lib/portal-store";
import { ALL_INITIAL_SERVICES } from "@/lib/services-catalog";
import type { CustomBoxStyle, ServiceCustomBox, ServiceItem } from "@/lib/types";
import { MEESEVA_ICON_BG, MeesevaVectorIcon } from "../customer/meeseva-services";

interface ServiceConfigViewProps {
  service: ServiceItem;
  onBack: () => void;
}

const BOX_STYLE_OPTIONS: Array<{
  id: CustomBoxStyle;
  label: string;
  badgeClass: string;
  cardBorder: string;
  cardBg: string;
}> = [
  {
    id: "info",
    label: "Info Box",
    badgeClass: "badge-sky",
    cardBorder: "border-sky-500/35",
    cardBg: "bg-sky-500/8",
  },
  {
    id: "note",
    label: "Note Box",
    badgeClass: "badge-amber",
    cardBorder: "border-amber-500/35",
    cardBg: "bg-amber-500/8",
  },
  {
    id: "checklist",
    label: "Checklist/Field Box",
    badgeClass: "badge-emerald",
    cardBorder: "border-emerald-500/35",
    cardBg: "bg-emerald-500/8",
  },
];

export function ServiceConfigView({ service, onBack }: ServiceConfigViewProps) {
  const { updateService, pushToast } = usePortal();

  const defaultOwnerNote =
    service.ownerInstructions ??
    (service.group === "meeseva"
      ? `Note: ${service.description}`
      : `Note: Expected processing time ${service.waitingTime} · Online submission via ${service.categoryName}`);

  // Editable core configuration state (Base Service Price + Margin / My Work Price -> Total Price)
  const initialBasePrice =
    typeof service.servicePrice === "number" && Number.isFinite(service.servicePrice)
      ? service.servicePrice
      : service.price;
  const initialMarginPrice =
    typeof service.marginPrice === "number" && Number.isFinite(service.marginPrice)
      ? service.marginPrice
      : 0;

  const [draftTitle, setDraftTitle] = useState(service.title);
  const [draftDesc, setDraftDesc] = useState(service.description);
  const [draftServicePrice, setDraftServicePrice] = useState(String(initialBasePrice));
  const [draftMarginPrice, setDraftMarginPrice] = useState(String(initialMarginPrice));
  const [draftWait, setDraftWait] = useState(service.waitingTime);
  const [draftUrl, setDraftUrl] = useState(service.officialUrl);
  const [draftDocs, setDraftDocs] = useState<string[]>(service.requiredDocs);
  const [newDocInput, setNewDocInput] = useState("");
  const [draftOwnerInstructions, setDraftOwnerInstructions] = useState(defaultOwnerNote);

  // Add Text & Box state
  const [customBoxes, setCustomBoxes] = useState<ServiceCustomBox[]>(
    () => service.customBoxes ?? []
  );
  const [boxTitle, setBoxTitle] = useState("");
  const [boxContent, setBoxContent] = useState("");
  const [boxStyle, setBoxStyle] = useState<CustomBoxStyle>("info");
  const [editingBoxId, setEditingBoxId] = useState<string | null>(null);
  const [composerHighlight, setComposerHighlight] = useState(false);

  // Top-right dark navy menu state
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const addBoxSectionRef = useRef<HTMLElement | null>(null);
  const boxTitleInputRef = useRef<HTMLInputElement | null>(null);

  // Re-sync local draft state if parent service prop switches
  useEffect(() => {
    const nextBase =
      typeof service.servicePrice === "number" && Number.isFinite(service.servicePrice)
        ? service.servicePrice
        : service.price;
    const nextMargin =
      typeof service.marginPrice === "number" && Number.isFinite(service.marginPrice)
        ? service.marginPrice
        : 0;
    setDraftTitle(service.title);
    setDraftDesc(service.description);
    setDraftServicePrice(String(nextBase));
    setDraftMarginPrice(String(nextMargin));
    setDraftWait(service.waitingTime);
    setDraftUrl(service.officialUrl);
    setDraftDocs(service.requiredDocs);
    setDraftOwnerInstructions(
      service.ownerInstructions ??
        (service.group === "meeseva"
          ? `Note: ${service.description}`
          : `Note: Expected processing time ${service.waitingTime} · Online submission via ${service.categoryName}`)
    );
    setCustomBoxes(service.customBoxes ?? []);
    setBoxTitle("");
    setBoxContent("");
    setBoxStyle("info");
    setEditingBoxId(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [service.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setActionMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, []);

  const iconBg =
    service.group === "meeseva"
      ? MEESEVA_ICON_BG[service.id] ?? "rgba(59, 130, 246, 0.12)"
      : "var(--category-icon-bg)";

  const parsedBasePrice = Number(draftServicePrice);
  const parsedMarginPrice = Number(draftMarginPrice);
  const safeBasePrice = Number.isFinite(parsedBasePrice) ? Math.max(0, Math.round(parsedBasePrice)) : initialBasePrice;
  const safeMarginPrice = Number.isFinite(parsedMarginPrice) ? Math.max(0, Math.round(parsedMarginPrice)) : 0;
  const previewPrice = safeBasePrice + safeMarginPrice;

  const handleSaveMainConfig = (e?: React.FormEvent) => {
    e?.preventDefault();
    updateService({
      id: service.id,
      title: draftTitle,
      description: draftDesc,
      servicePrice: safeBasePrice,
      marginPrice: safeMarginPrice,
      totalPrice: previewPrice,
      price: previewPrice,
      waitingTime: draftWait,
      officialUrl: draftUrl,
      requiredDocs: draftDocs.filter((d) => d.trim().length > 0),
      ownerInstructions: draftOwnerInstructions.trim(),
      customBoxes,
    });
    void fetch("/api/services", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...service,
        title: draftTitle,
        description: draftDesc,
        servicePrice: safeBasePrice,
        marginPrice: safeMarginPrice,
        totalPrice: previewPrice,
        price: previewPrice,
        waitingTime: draftWait,
        officialUrl: draftUrl,
        requiredDocs: draftDocs.filter((d) => d.trim().length > 0),
        ownerInstructions: draftOwnerInstructions.trim(),
        customBoxes,
      }),
    }).catch(() => {
      // keep local portal state synced
    });
  };

  const handleAddRequiredDoc = () => {
    const clean = newDocInput.trim();
    if (!clean) return;
    if (draftDocs.some((d) => d.toLowerCase() === clean.toLowerCase())) {
      pushToast("Already Added", `"${clean}" is already in Required Documents.`, "warning");
      return;
    }
    const nextDocs = [...draftDocs, clean];
    setDraftDocs(nextDocs);
    setNewDocInput("");
    updateService({ id: service.id, requiredDocs: nextDocs });
  };

  const handleRemoveRequiredDoc = (idx: number) => {
    if (draftDocs.length <= 1) {
      pushToast("At Least 1 Required", "Keep at least one required document slot.", "warning");
      return;
    }
    const nextDocs = draftDocs.filter((_, i) => i !== idx);
    setDraftDocs(nextDocs);
    updateService({ id: service.id, requiredDocs: nextDocs });
  };

  const focusAddBoxComposer = () => {
    setEditingBoxId(null);
    setBoxTitle("");
    setBoxContent("");
    setBoxStyle("info");
    setComposerHighlight(true);
    addBoxSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => {
      boxTitleInputRef.current?.focus();
    }, 180);
    window.setTimeout(() => setComposerHighlight(false), 1200);
  };

  const handleSaveOrAddBox = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = boxTitle.trim();
    const cleanContent = boxContent.trim();
    if (!cleanTitle || !cleanContent) {
      pushToast(
        "Missing Box Details",
        "Please enter both Box Title / Heading and Box Text / Instructions.",
        "warning"
      );
      return;
    }

    const now = new Date().toISOString();
    let nextBoxes: ServiceCustomBox[];

    if (editingBoxId) {
      nextBoxes = customBoxes.map((b) =>
        b.id === editingBoxId
          ? { ...b, title: cleanTitle, content: cleanContent, style: boxStyle, updatedAt: now }
          : b
      );
      pushToast("Custom Box Updated", `"${cleanTitle}" saved for ${draftTitle}.`, "success");
    } else {
      const created: ServiceCustomBox = {
        id: `BOX-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        title: cleanTitle,
        content: cleanContent,
        style: boxStyle,
        createdAt: now,
        updatedAt: now,
      };
      nextBoxes = [...customBoxes, created];
    }

    setCustomBoxes(nextBoxes);
    updateService({ id: service.id, customBoxes: nextBoxes });

    setBoxTitle("");
    setBoxContent("");
    setBoxStyle("info");
    setEditingBoxId(null);
  };

  const handleEditExistingBox = (box: ServiceCustomBox) => {
    setEditingBoxId(box.id);
    setBoxTitle(box.title);
    setBoxContent(box.content);
    setBoxStyle(box.style);
    boxTitleInputRef.current?.focus();
    addBoxSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const handleDeleteBox = (boxId: string) => {
    const nextBoxes = customBoxes.filter((b) => b.id !== boxId);
    setCustomBoxes(nextBoxes);
    if (editingBoxId === boxId) {
      setEditingBoxId(null);
      setBoxTitle("");
      setBoxContent("");
    }
    updateService({ id: service.id, customBoxes: nextBoxes });
  };

  const handleResetServiceDefaults = () => {
    const initial = ALL_INITIAL_SERVICES.find((s) => s.id === service.id);
    setActionMenuOpen(false);
    if (!initial) return;
    const defaultNote =
      initial.group === "meeseva"
        ? `Note: ${initial.description}`
        : `Note: Expected processing time ${initial.waitingTime} · Online submission via ${initial.categoryName}`;

    setDraftTitle(initial.title);
    setDraftDesc(initial.description);
    setDraftServicePrice(String(initial.servicePrice ?? initial.price));
    setDraftMarginPrice(String(initial.marginPrice ?? 0));
    setDraftWait(initial.waitingTime);
    setDraftUrl(initial.officialUrl);
    setDraftDocs(initial.requiredDocs);
    setDraftOwnerInstructions(defaultNote);
    setCustomBoxes([]);
    updateService({
      id: service.id,
      title: initial.title,
      description: initial.description,
      servicePrice: initial.servicePrice ?? initial.price,
      marginPrice: initial.marginPrice ?? 0,
      totalPrice: initial.price,
      price: initial.price,
      waitingTime: initial.waitingTime,
      officialUrl: initial.officialUrl,
      requiredDocs: initial.requiredDocs,
      ownerInstructions: defaultNote,
      customBoxes: [],
      isActive: true,
    });
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 animate-fade-up">
      {/* Top Header Row: Left Back Pill + Center Title & Slug Badge + Top-Right Circular Dark Navy ≡ Menu */}
      <div className="relative flex flex-wrap items-center justify-between gap-4">
        <button type="button" onClick={onBack} className="back-pill-btn group shrink-0">
          <ArrowLeft className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
          <span>Back to Catalog</span>
        </button>

        {/* Centered Title + Slug Badge + Subtitle */}
        <div className="order-3 w-full text-center lg:order-2 lg:w-auto lg:flex-1">
          <div className="inline-flex flex-wrap items-center justify-center gap-2.5">
            <span
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ background: iconBg }}
            >
              {service.group === "meeseva" ? (
                <MeesevaVectorIcon id={service.id} />
              ) : (
                <DynamicIcon name={service.iconName} className="h-5 w-5 text-sky-500" />
              )}
            </span>
            <h2 className="text-xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-2xl">
              {draftTitle}
            </h2>
            <span className="badge-slate rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold">
              {service.id}
            </span>
            <span className="badge-sky rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
              {service.group === "meeseva" ? "MeeSeva" : service.categoryName}
            </span>
          </div>
          <p className="mx-auto mt-1.5 max-w-2xl text-xs text-[var(--text-muted)] sm:text-sm">
            Service Configuration · Manage required documents, owner instructions, citizen schema,
            and custom content boxes
          </p>
        </div>

        {/* Top-Right Circular Dark Navy Three-Lines ≡ Menu */}
        <div ref={menuRef} className="relative order-2 shrink-0 lg:order-3">
          <button
            type="button"
            onClick={() => setActionMenuOpen((v) => !v)}
            aria-label="Open service configuration menu"
            aria-expanded={actionMenuOpen}
            title="Service configuration quick menu"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0f172a] text-white shadow-md ring-1 ring-white/15 transition hover:scale-[1.04] hover:bg-[#1e293b] active:scale-95"
          >
            <Menu className="h-5 w-5" />
          </button>

          {actionMenuOpen && (
            <div className="glass-panel-strong absolute right-0 z-40 mt-2.5 w-60 rounded-2xl p-2 shadow-2xl animate-fade-up">
              <div className="mb-1.5 border-b border-[var(--border-subtle)] px-3 py-1.5">
                <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                  {draftTitle}
                </p>
                <p className="font-mono text-[10px] text-[var(--text-muted)]">{service.id}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActionMenuOpen(false);
                  focusAddBoxComposer();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <Plus className="h-3.5 w-3.5 text-amber-500" />
                <span>Jump to Add Text &amp; Box</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActionMenuOpen(false);
                  updateService({ id: service.id, isActive: !service.isActive });
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span>{service.isActive ? "Hide from Citizen Catalog" : "Activate in Catalog"}</span>
              </button>
              <a
                href={draftUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setActionMenuOpen(false)}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-sky-400 hover:bg-[var(--bg-elevated)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open Official Govt Portal</span>
              </a>
              <button
                type="button"
                onClick={handleResetServiceDefaults}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-rose-400 hover:bg-rose-500/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset to Catalog Defaults</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Two-Column Service Configuration Layout matching Reference 2 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT CARD: Required Documents + Owner Instructions + Live Fee/URL Settings */}
        <form
          onSubmit={handleSaveMainConfig}
          className="locker-section-card flex flex-col justify-between gap-5 lg:col-span-6"
        >
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-[var(--text-primary)]">
                  Required Documents
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {draftDocs.length} Required Document Slot(s) configured
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="service-price-pill">₹{previewPrice}</span>
                <span className="locker-progress-pill">{draftWait}</span>
              </div>
            </div>

            {/* Owner Instructions Box */}
            <div
              className="space-y-2 rounded-xl border p-3.5"
              style={{
                background: "var(--app-amber-bg)",
                borderColor: "var(--app-amber-border)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  <Pin className="h-3.5 w-3.5" />
                  <span>Owner Instructions</span>
                </label>
                <span className="text-[10px] font-semibold text-amber-600/90 dark:text-amber-300/80">
                  Shown on Application &amp; Desk
                </span>
              </div>
              <textarea
                rows={2}
                value={draftOwnerInstructions}
                onChange={(e) => setDraftOwnerInstructions(e.target.value)}
                placeholder="Instructions for citizens and center operators..."
                className="portal-input !bg-[var(--bg-surface-strong)] resize-none !text-xs font-medium"
              />
            </div>

            {/* Required Documents List & Add Document Control */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Document Upload Slots
                </span>
                <span className="text-[11px] font-semibold text-emerald-500">
                  Citizens can Upload or Use from Vault
                </span>
              </div>

              <div className="space-y-2">
                {draftDocs.map((docLabel, idx) => (
                  <div
                    key={`${docLabel}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-dashed px-3.5 py-2.5"
                    style={{
                      background: "var(--app-dropzone-bg)",
                      borderColor: "var(--app-dropzone-border)",
                    }}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                        {docLabel} <span className="text-rose-500">*</span>
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        PDF, JPG, PNG · Max 5 MB
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-500">
                        <FolderLock className="h-3 w-3" />
                        Vault
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-elevated)] px-2 py-1 text-[10px] font-semibold text-[var(--text-secondary)]">
                        <Upload className="h-3 w-3" />
                        Select
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveRequiredDoc(idx)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-rose-500/15 hover:text-rose-500"
                        title={`Remove ${docLabel}`}
                        aria-label={`Remove ${docLabel}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newDocInput}
                  onChange={(e) => setNewDocInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddRequiredDoc();
                    }
                  }}
                  placeholder="Add required document (e.g. Old Ration Card)..."
                  className="portal-input !h-10 flex-1 !rounded-xl !text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddRequiredDoc}
                  className="portal-btn-secondary !h-10 shrink-0 !rounded-xl !px-3.5 !text-xs font-bold"
                >
                  <FilePlus2 className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Add Doc</span>
                </button>
              </div>
            </div>

            {/* Service Fee, ETA, Official URL & Title Controls */}
            <div className="space-y-3 border-t border-[var(--locker-divider)] pt-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Service Metadata &amp; Official Portal URL
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    Service Title
                  </label>
                  <input
                    required
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="portal-input !h-10 !rounded-xl !text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    Base Service Price (₹)
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={draftServicePrice}
                    onChange={(e) => setDraftServicePrice(e.target.value)}
                    className="portal-input !h-10 !rounded-xl font-mono !text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    Margin / My Work Price (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={draftMarginPrice}
                    onChange={(e) => setDraftMarginPrice(e.target.value)}
                    className="portal-input !h-10 !rounded-xl font-mono !text-xs font-bold"
                  />
                </div>
                <div className="sm:col-span-2 flex items-center justify-between rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      Total Price (Customer Payable)
                    </p>
                    <p className="text-[10.5px] text-[var(--text-muted)]">
                      Base ₹{safeBasePrice} + Margin ₹{safeMarginPrice}
                    </p>
                  </div>
                  <span className="font-mono text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    ₹{previewPrice}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    Waiting Time (ETA)
                  </label>
                  <input
                    required
                    value={draftWait}
                    onChange={(e) => setDraftWait(e.target.value)}
                    className="portal-input !h-10 !rounded-xl !text-xs font-semibold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    Short Description / Office Note
                  </label>
                  <input
                    required
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                    className="portal-input !h-10 !rounded-xl !text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    Official Website URL
                  </label>
                  <input
                    required
                    type="url"
                    value={draftUrl}
                    onChange={(e) => setDraftUrl(e.target.value)}
                    className="portal-input !h-10 !rounded-xl font-mono !text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--locker-divider)] pt-4">
            <span className="text-[11px] text-[var(--text-muted)]">
              Updates apply live across Customer &amp; Owner portals
            </span>
            <button type="submit" className="app-submit-pill !min-h-[40px] !px-5 !text-xs">
              <Save className="h-3.5 w-3.5" />
              <span>Save Service Settings</span>
            </button>
          </div>
        </form>

        {/* RIGHT CARD: Applicant Information Preview & Custom Schema Overview */}
        <section className="locker-section-card flex flex-col justify-between gap-5 lg:col-span-6">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold text-[var(--text-primary)]">
                Applicant Information
              </h3>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500">
                <ShieldCheck className="h-3.5 w-3.5" />
                All fields verified by portal
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SchemaFieldPreview label="Full Name *" value="As per Aadhaar" spanTwo />
              <SchemaFieldPreview label="Phone Number *" value="10 Digits Validated" />
              <SchemaFieldPreview label="State *" value="Telangana (Fixed)" />
              <SchemaFieldPreview label="Aadhaar Number *" value="XXXX XXXX XXXX (12 digits)" />
              <SchemaFieldPreview label="Email ID *" value="citizen@example.com" />
            </div>

            {/* Telangana Jurisdiction (33 Districts) Preview */}
            <div
              className="rounded-2xl border p-4"
              style={{
                background: "var(--app-jurisdiction-bg)",
                borderColor: "var(--app-jurisdiction-border)",
              }}
            >
              <div
                className="flex flex-wrap items-center justify-between gap-2 pb-3"
                style={{ borderBottom: "1px solid var(--locker-divider)" }}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-orange-500"
                    style={{ background: "var(--app-pin-icon-bg)" }}
                  >
                    <MapPin className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    Telangana Jurisdiction (33 Districts)
                  </span>
                </div>
                <span
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold"
                  style={{
                    background: "var(--app-pin-pill-bg)",
                    borderColor: "var(--app-pin-pill-border)",
                    color: "var(--app-pin-pill-text)",
                  }}
                >
                  <Sparkles className="h-3 w-3" />
                  PIN Auto-Fill Active
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5 text-[11px]">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                  <span className="text-[var(--text-muted)]">PIN Code *</span>
                  <p className="font-mono font-bold text-[var(--text-primary)]">500081 · Verified</p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                  <span className="text-[var(--text-muted)]">Village / Locality *</span>
                  <p className="font-semibold text-[var(--text-primary)]">Cascading Linked</p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                  <span className="text-[var(--text-muted)]">District *</span>
                  <p className="font-semibold text-[var(--text-primary)]">33 TS Districts</p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                  <span className="text-[var(--text-muted)]">Mandal *</span>
                  <p className="font-semibold text-[var(--text-primary)]">All Mandals Mapped</p>
                </div>
              </div>
            </div>

            {/* Service-Specific Fields Summary */}
            {service.fields.length > 0 && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Department Specific Fields ({service.fields.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {service.fields.map((f) => (
                    <span
                      key={f.name}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-strong)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]"
                    >
                      {f.label} ({f.type})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            Need custom notices, document checklists, or field instructions below? Use the{" "}
            <button
              type="button"
              onClick={focusAddBoxComposer}
              className="font-bold text-amber-500 hover:underline"
            >
              Add Text &amp; Box
            </button>{" "}
            panel directly below.
          </div>
        </section>
      </div>

      {/* Dedicated "Add Text & Box" Section Card */}
      <section
        ref={addBoxSectionRef}
        className={`locker-section-card space-y-5 transition-all ${
          composerHighlight ? "ring-2 ring-amber-400" : ""
        }`}
      >
        <div className="flex flex-col gap-3 border-b border-[var(--locker-divider)] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="locker-header-icon flex shrink-0 items-center justify-center">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-extrabold text-[var(--text-primary)]">
                  Add Text &amp; Box
                </h3>
                <span className="locker-progress-pill">
                  {customBoxes.length} Custom {customBoxes.length === 1 ? "Box" : "Boxes"}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Add custom informational cards, instruction notes, or field checklists attached to{" "}
                <strong className="text-[var(--text-primary)]">{draftTitle}</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={focusAddBoxComposer}
            className="app-submit-pill !min-h-[40px] shrink-0 !rounded-xl !px-4 !text-xs font-bold"
          >
            <Layers className="h-4 w-4" />
            <span>+ Add Text &amp; Box</span>
          </button>
        </div>

        {/* Box Composer Form */}
        <form
          onSubmit={handleSaveOrAddBox}
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 sm:p-5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
              {editingBoxId ? "Edit Custom Box" : "New Custom Text & Content Box"}
            </span>
            {editingBoxId && (
              <button
                type="button"
                onClick={() => {
                  setEditingBoxId(null);
                  setBoxTitle("");
                  setBoxContent("");
                  setBoxStyle("info");
                }}
                className="text-xs font-semibold text-rose-500 hover:underline"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                Box Title / Heading <span className="text-rose-500">*</span>
              </label>
              <input
                ref={boxTitleInputRef}
                type="text"
                value={boxTitle}
                onChange={(e) => setBoxTitle(e.target.value)}
                placeholder="e.g. Original Verification Checklist or Special Fee Note"
                className="portal-input !h-11 !rounded-xl font-semibold"
              />
            </div>

            <div className="lg:col-span-5">
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                Box Style / Type
              </label>
              <select
                aria-label="Box style or type"
                value={boxStyle}
                onChange={(e) => setBoxStyle(e.target.value as CustomBoxStyle)}
                className="portal-input !h-11 !rounded-xl font-semibold"
              >
                {BOX_STYLE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-12">
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                Box Text / Instructions / Notes <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                value={boxContent}
                onChange={(e) => setBoxContent(e.target.value)}
                placeholder="Write instructions, bullet lines, or custom citizen guidance for this service..."
                className="portal-input resize-y !rounded-xl"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="submit"
              className="portal-btn-primary !h-10 !rounded-xl !px-5 !text-xs font-bold"
            >
              {editingBoxId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              <span>{editingBoxId ? "Update Custom Box" : "Save / Add Box"}</span>
            </button>
          </div>
        </form>

        {/* Added Custom Boxes List */}
        {customBoxes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
            No custom text boxes added to this service yet. Fill out the fields above and click{" "}
            <strong className="text-[var(--text-primary)]">Save / Add Box</strong>.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {customBoxes.map((box) => {
              const styleMeta =
                BOX_STYLE_OPTIONS.find((s) => s.id === box.style) ?? BOX_STYLE_OPTIONS[0];
              const BoxIcon =
                box.style === "note"
                  ? StickyNote
                  : box.style === "checklist"
                  ? ListChecks
                  : Info;

              return (
                <article
                  key={box.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 ${styleMeta.cardBorder} ${styleMeta.cardBg}`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <BoxIcon className="h-4 w-4 shrink-0 text-[var(--text-primary)]" />
                        <h4 className="text-sm font-extrabold text-[var(--text-primary)]">
                          {box.title}
                        </h4>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${styleMeta.badgeClass}`}
                      >
                        {styleMeta.label}
                      </span>
                    </div>

                    <p className="whitespace-pre-line text-xs leading-relaxed text-[var(--text-secondary)]">
                      {box.content}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                    <button
                      type="button"
                      onClick={() => handleEditExistingBox(box)}
                      className="portal-btn-secondary !h-8 !rounded-lg !px-3 !text-[11px] font-bold"
                    >
                      <Edit3 className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBox(box.id)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/12 px-3 text-[11px] font-bold text-rose-500 transition hover:bg-rose-500 hover:text-white"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function SchemaFieldPreview({
  label,
  value,
  spanTwo = false,
}: {
  label: string;
  value: string;
  spanTwo?: boolean;
}) {
  return (
    <div className={spanTwo ? "sm:col-span-2" : ""}>
      <p className="mb-1 text-[11px] font-semibold text-[var(--text-secondary)]">{label}</p>
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-muted)]">
        {value}
      </div>
    </div>
  );
}
