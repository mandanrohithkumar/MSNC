"use client";

import { useEffect, useState } from "react";
import { LogIn, ShieldAlert, UserCheck } from "lucide-react";
import { CENTER_SUPPORT, SUPER_ADMIN_ALLOWED_EMAILS, getOperatorDisplayLabel } from "@/lib/constants";
import {
  startDirectCashfreePayment,
  verifyCashfreeOrderStatus,
  type DirectCashfreeResult,
} from "@/lib/cashfree-client";
import { usePortal } from "@/lib/portal-store";
import type {
  ApplicationRecord,
  CustomerTab,
  OwnerNavSection,
  ServiceItem,
  TransactionRecord,
} from "@/lib/types";
import { AdminDashboard } from "./admin/admin-dashboard";
import { AuthView } from "./auth-view";
import { CustomerDashboard } from "./customer/customer-dashboard";
import { CustomerExitGuard } from "./customer/customer-exit-guard";
import { CustomerLanguageTranslator } from "./customer/customer-language-translator";
import { CustomerLiveAlert } from "./customer/customer-live-alert";
import { ServiceApplicationView } from "./customer/service-application-view";
import { GrievanceModal } from "./modals/grievance-modal";
import { InboxModal } from "./modals/inbox-modal";
import { ProfileModal } from "./modals/profile-modal";
import { ReceiptModal } from "./modals/receipt-modal";
import { SecurityModal } from "./modals/security-modal";
import { SupportModal } from "./modals/support-modal";
import { Navbar } from "./navbar";
import { OwnerDashboard } from "./owner/owner-dashboard";
import { ToastContainer } from "./toast-container";

export function PortalShell() {
  const {
    state,
    hydrated,
    isGuest,
    guestPromptAction,
    promptGuestSignIn,
    dismissGuestPrompt,
    recordPayment,
    pushToast,
    signOut,
  } = usePortal();
  const [customerTab, setCustomerTab] = useState<CustomerTab>("meeseva");
  const [ownerSection, setOwnerSection] = useState<OwnerNavSection>("all");
  const [workspaceView, setWorkspaceView] = useState<"customer" | "owner" | "admin">("customer");
  const [searchQuery, setSearchQuery] = useState("");
  const [adminResetSignal, setAdminResetSignal] = useState(0);

  // Modals
  const [inboxOpen, setInboxOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [grievanceOpen, setGrievanceOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);

  const [applyService, setApplyService] = useState<ServiceItem | null>(null);
  const [receiptTxn, setReceiptTxn] = useState<TransactionRecord | null>(null);

  const user = state.currentUser;

  useEffect(() => {
    // Always reset workspace view on load/refresh/account change — never persist activeView="admin"
    setWorkspaceView("customer");
    setApplyService(null);
  }, [user?.id, user?.role]);

  const applyCashfreeOutcome = (app: ApplicationRecord, result: DirectCashfreeResult) => {
    if (result.status === "paid") {
      const txn = recordPayment({
        applicationId: app.id,
        applicationSnapshot: app,
        method: result.method,
        detail: result.detail,
        status: "Success",
        orderId: result.orderId,
        transactionId: result.transactionId,
        paidAt: result.paidAt,
      });
      pushToast(
        "Payment Successful",
        `Verified payment of ₹${result.amountInr} for ${app.serviceTitle}.`,
        "success"
      );
      if (txn) setReceiptTxn(txn);
      return;
    }
    if (result.status === "pending") {
      recordPayment({
        applicationId: app.id,
        applicationSnapshot: app,
        method: "UPI",
        detail: result.message,
        status: "Pending",
        orderId: result.orderId,
      });
      pushToast("Payment Pending", result.message, "info");
      return;
    }
    if (result.status === "cancelled") {
      recordPayment({
        applicationId: app.id,
        applicationSnapshot: app,
        method: "UPI",
        detail: result.message,
        status: "Failed",
        orderId: result.orderId,
      });
      pushToast("Payment Cancelled", result.message, "warning");
      return;
    }
    recordPayment({
      applicationId: app.id,
      applicationSnapshot: app,
      method: "UPI",
      detail: result.message,
      status: "Failed",
      orderId: result.orderId,
    });
    pushToast("Payment Failed", result.message, "error");
  };

  const handleDirectCashfreePay = async (app: ApplicationRecord) => {
    if (isGuest) {
      promptGuestSignIn("complete payments");
      return;
    }
    const result = await startDirectCashfreePayment(app);
    applyCashfreeOutcome(app, result);
  };

  // Auto-verify payment when returning from a Cashfree redirect URL (no intermediate modal)
  useEffect(() => {
    if (!hydrated || !user) return;
    const url = new URL(window.location.href);
    const paymentOrderId = url.searchParams.get("paymentOrderId")?.trim();
    const applicationId = url.searchParams.get("applicationId")?.trim();
    if (!paymentOrderId || !applicationId) return;
    url.searchParams.delete("paymentOrderId");
    url.searchParams.delete("applicationId");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);

    const matchedApp = state.applications.find((a) => a.id === applicationId) ?? null;
    if (!matchedApp) return;

    void verifyCashfreeOrderStatus(paymentOrderId, matchedApp.fee, 3).then((result) => {
      applyCashfreeOutcome(matchedApp, result);
    });
  }, [hydrated, user, state.applications]);

  if (!hydrated) {
    return (
      <div className="relative z-10 flex min-h-dvh items-center justify-center px-4">
        <div className="glass-panel rounded-2xl px-6 py-4 text-sm font-medium text-[var(--text-secondary)]">
          Initializing MSN Communication &amp; MeeSeva Portal...
        </div>
      </div>
    );
  }

  const effectiveWorkspace: "customer" | "owner" | "admin" =
    !user || user.isGuest || user.role === "customer"
      ? "customer"
      : user.role === "owner"
        ? workspaceView === "owner"
          ? "owner"
          : "customer"
        : workspaceView;

  const handleSelectCustomerTab = (tab: CustomerTab) => {
    setApplyService(null);
    setWorkspaceView("customer");
    setCustomerTab(tab);
  };

  const handleSwitchOwnerWorkspace = (view: "owner" | "customer") => {
    if (!user || user.isGuest || user.role === "customer") return;
    setApplyService(null);
    setWorkspaceView(view);
  };

  const handleSearchChange = (value: string) => {
    if (value.trim() && applyService) {
      setApplyService(null);
    }
    setSearchQuery(value);
  };

  const isAuthorizedSuperAdmin = Boolean(
    user &&
      !user.isGuest &&
      user.role === "admin" &&
      SUPER_ADMIN_ALLOWED_EMAILS.includes(user.email.trim().toLowerCase())
  );

  const handleOpenAdminConsole = () => {
    // Strictly require a verified, allowlisted Super Admin email session
    if (!isAuthorizedSuperAdmin) {
      pushToast(
        "Access Restricted",
        "Super Admin console is restricted strictly to authorized Google email accounts.",
        "error"
      );
      return;
    }
    setApplyService(null);
    setWorkspaceView("admin");
    setAdminResetSignal((n) => n + 1);
  };

  const isServiceGridTab =
    effectiveWorkspace === "customer" &&
    (Boolean(applyService) || customerTab === "meeseva" || customerTab === "online");

  return (
    <div className="relative z-10 flex min-h-dvh w-full flex-col overflow-x-clip">
      <div className="flex min-h-dvh w-full flex-col">
      {!user ? (
        <AuthView />
      ) : (
        <>
          <Navbar
            customerTab={customerTab}
            onSelectCustomerTab={handleSelectCustomerTab}
            ownerSection={ownerSection}
            onSelectOwnerSection={(sec) => setOwnerSection(sec)}
            ownerWorkspaceView={effectiveWorkspace}
            onSwitchOwnerWorkspace={handleSwitchOwnerWorkspace}
            searchQuery={searchQuery}
            onSearchChange={handleSearchChange}
            onOpenInbox={() => {
              if (isGuest) {
                promptGuestSignIn("view your inbox and messages");
                return;
              }
              setInboxOpen(true);
            }}
            onOpenProfile={() => {
              if (isGuest) {
                promptGuestSignIn("view or edit your profile");
                return;
              }
              setProfileOpen(true);
            }}
            onOpenSupport={() => setSupportOpen(true)}
            onOpenGrievance={() => {
              if (isGuest) {
                promptGuestSignIn("submit a complaint or grievance");
                return;
              }
              setGrievanceOpen(true);
            }}
            onOpenSecurity={() => setSecurityOpen(true)}
            onOpenAdminConsole={handleOpenAdminConsole}
            onViewReceipt={(txn) => setReceiptTxn(txn)}
          />

          <main
            className={`portal-main-container portal-main-offset mx-auto w-full max-w-[1280px] flex-1 px-5 sm:px-8 ${
              isServiceGridTab ? "pb-10" : ""
            }`}
          >
            {isGuest && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs no-print">
                <div className="flex min-w-0 items-center gap-2.5 text-[var(--text-primary)]">
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                    <UserCheck className="h-3.5 w-3.5" />
                    Guest Mode
                  </span>
                  <span className="truncate font-medium text-[var(--text-secondary)]">
                    Browsing catalog &amp; service previews. Sign in to save applications, upload documents, or pay.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={signOut}
                  className="app-submit-pill !h-8 shrink-0 !rounded-full !px-3.5 !text-xs"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Sign In</span>
                </button>
              </div>
            )}

            {effectiveWorkspace === "customer" && (
              <>
                {/* Keep CustomerDashboard mounted when viewing full-page application so Back preserves exact previous list/category */}
                <div className={applyService ? "hidden" : ""}>
                  <CustomerDashboard
                    activeTab={customerTab}
                    onSelectTab={handleSelectCustomerTab}
                    searchQuery={searchQuery}
                    onApplyService={(svc) => setApplyService(svc)}
                    onPayApplication={(app) => {
                      void handleDirectCashfreePay(app);
                    }}
                    onViewReceipt={(txn) => setReceiptTxn(txn)}
                  />
                </div>

                {applyService && (
                  <ServiceApplicationView
                    service={applyService}
                    onBack={() => setApplyService(null)}
                    onPayNow={async (submittedApp) => {
                      await handleDirectCashfreePay(submittedApp);
                    }}
                    onViewHistory={() => {
                      setApplyService(null);
                      setCustomerTab("history");
                    }}
                  />
                )}
              </>
            )}

            {effectiveWorkspace === "owner" &&
              !user.isGuest &&
              (user.role === "owner" || user.role === "admin") && (
              <OwnerDashboard
                navSection={ownerSection}
                searchQuery={searchQuery}
                onChangeNavSection={(sec) => setOwnerSection(sec)}
              />
            )}

            {effectiveWorkspace === "admin" && isAuthorizedSuperAdmin && (
              <AdminDashboard
                onViewReceipt={(txn) => setReceiptTxn(txn)}
                onOpenProfile={() => setProfileOpen(true)}
                onOpenSupport={() => setSupportOpen(true)}
                onOpenSecurity={() => setSecurityOpen(true)}
                resetSignal={adminResetSignal}
              />
            )}
          </main>

          <footer className="pb-safe border-t border-[var(--border-subtle)] pt-5 text-center text-xs sm:text-sm text-[var(--text-muted)] no-print">
            <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-center gap-x-4 gap-y-1.5 px-5 sm:px-8">
              <span>{CENTER_SUPPORT.brandName}</span>
              <span>•</span>
              <span>
                Operator:{" "}
                {user.role === "owner" ? getOperatorDisplayLabel(user) : CENTER_SUPPORT.operatorName}
              </span>
              <span>•</span>
              <span>Helpline: {CENTER_SUPPORT.phone}</span>
              <span>•</span>
              <button
                type="button"
                onClick={() => setSecurityOpen(true)}
                className="text-sky-400 hover:underline"
              >
                Production Security Architecture
              </button>
            </div>
          </footer>

          {/* Shared Modals (direct Cashfree Checkout — no intermediate MSN Payment Gateway modal) */}
          <InboxModal open={inboxOpen} onClose={() => setInboxOpen(false)} />
          <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
          <SupportModal open={supportOpen} onClose={() => setSupportOpen(false)} />
          <GrievanceModal open={grievanceOpen} onClose={() => setGrievanceOpen(false)} />
          <SecurityModal open={securityOpen} onClose={() => setSecurityOpen(false)} />
          <ReceiptModal transaction={receiptTxn} onClose={() => setReceiptTxn(null)} />
          {user.role === "customer" && !isGuest && <CustomerLiveAlert />}

          {/* Sign In Required Modal for Guests attempting account-only actions */}
          {isGuest && guestPromptAction && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="guest-signin-prompt-title"
              className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs no-print"
            >
              <div
                className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] p-5 shadow-2xl animate-fade-up"
                style={{ background: "var(--bg-surface-strong)" }}
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
                    <ShieldAlert className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h3
                      id="guest-signin-prompt-title"
                      className="text-sm font-extrabold text-[var(--text-primary)]"
                    >
                      Sign In Required
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      You are currently browsing in{" "}
                      <strong className="text-[var(--text-primary)]">Guest Mode</strong>. Please
                      sign in with your mobile number to {guestPromptAction}.
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
                  <button
                    type="button"
                    onClick={signOut}
                    className="app-submit-pill !h-10 flex-1 !rounded-xl !text-xs"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Sign In</span>
                  </button>
                  <button
                    type="button"
                    onClick={dismissGuestPrompt}
                    className="portal-btn-secondary !h-10 flex-1 !rounded-xl !text-xs font-bold"
                  >
                    Continue Browsing
                  </button>
                </div>
              </div>
            </div>
          )}
          <CustomerExitGuard
            enabled={effectiveWorkspace === "customer"}
            customerTab={customerTab}
            applyServiceId={applyService?.id ?? null}
            onNavigateFromHistory={(tab, serviceId) => {
              setCustomerTab(tab);
              if (serviceId) {
                const matched = state.services.find((s) => s.id === serviceId) ?? null;
                setApplyService(matched);
              } else {
                setApplyService(null);
              }
            }}
          />
          <CustomerLanguageTranslator
            language={state.language}
            enabled={effectiveWorkspace === "customer"}
          />
        </>
      )}
      </div>

      <ToastContainer />
    </div>
  );
}
