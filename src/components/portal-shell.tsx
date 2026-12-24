"use client";

import { useEffect, useState } from "react";
import { CENTER_SUPPORT, getOperatorDisplayLabel } from "@/lib/constants";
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
import { PaymentModal } from "./customer/payment-modal";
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
  const { state, hydrated, switchRole } = usePortal();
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
  const [payApp, setPayApp] = useState<ApplicationRecord | null>(null);
  const [receiptTxn, setReceiptTxn] = useState<TransactionRecord | null>(null);

  const user = state.currentUser;

  useEffect(() => {
    // Always load Customer Page layout first for Customer, Owner, and Super Admin
    setWorkspaceView("customer");
    setApplyService(null);
  }, [user?.id]);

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
    user?.role === "customer" ? "customer" : workspaceView;

  const handleSelectCustomerTab = (tab: CustomerTab) => {
    setApplyService(null);
    setWorkspaceView("customer");
    setCustomerTab(tab);
  };

  const handleSwitchOwnerWorkspace = (view: "owner" | "customer") => {
    if (user?.role === "customer") return;
    setApplyService(null);
    setWorkspaceView(view);
  };

  const handleSearchChange = (value: string) => {
    if (value.trim() && applyService) {
      setApplyService(null);
    }
    setSearchQuery(value);
  };

  const handleOpenAdminConsole = () => {
    setApplyService(null);
    if (state.currentUser?.role !== "admin") {
      switchRole("admin");
    }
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
            onOpenInbox={() => setInboxOpen(true)}
            onOpenProfile={() => setProfileOpen(true)}
            onOpenSupport={() => setSupportOpen(true)}
            onOpenGrievance={() => setGrievanceOpen(true)}
            onOpenSecurity={() => setSecurityOpen(true)}
            onOpenAdminConsole={handleOpenAdminConsole}
            onViewReceipt={(txn) => setReceiptTxn(txn)}
          />

          <main
            className={`mx-auto w-full max-w-[1280px] flex-1 px-5 sm:px-8 ${
              isServiceGridTab ? "pt-6 pb-10 sm:pt-8" : "py-6 sm:py-8"
            }`}
          >
            {effectiveWorkspace === "customer" && (
              <>
                {/* Keep CustomerDashboard mounted when viewing full-page application so Back preserves exact previous list/category */}
                <div className={applyService ? "hidden" : ""}>
                  <CustomerDashboard
                    activeTab={customerTab}
                    onSelectTab={handleSelectCustomerTab}
                    searchQuery={searchQuery}
                    onApplyService={(svc) => setApplyService(svc)}
                    onPayApplication={(app) => setPayApp(app)}
                    onViewReceipt={(txn) => setReceiptTxn(txn)}
                  />
                </div>

                {applyService && (
                  <ServiceApplicationView
                    service={applyService}
                    onBack={() => setApplyService(null)}
                    onPayNow={(submittedApp) => {
                      setApplyService(null);
                      setPayApp(submittedApp);
                    }}
                    onViewHistory={() => {
                      setApplyService(null);
                      setCustomerTab("history");
                    }}
                  />
                )}
              </>
            )}

            {effectiveWorkspace === "owner" && (
              <OwnerDashboard
                navSection={ownerSection}
                searchQuery={searchQuery}
                onChangeNavSection={(sec) => setOwnerSection(sec)}
              />
            )}

            {effectiveWorkspace === "admin" && user.role === "admin" && (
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

          <PaymentModal
            application={payApp}
            onClose={() => setPayApp(null)}
            onSuccessReceipt={(txn) => setReceiptTxn(txn)}
          />

          {/* Shared Modals */}
          <InboxModal open={inboxOpen} onClose={() => setInboxOpen(false)} />
          <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
          <SupportModal open={supportOpen} onClose={() => setSupportOpen(false)} />
          <GrievanceModal open={grievanceOpen} onClose={() => setGrievanceOpen(false)} />
          <SecurityModal open={securityOpen} onClose={() => setSecurityOpen(false)} />
          <ReceiptModal transaction={receiptTxn} onClose={() => setReceiptTxn(null)} />
          {user.role === "customer" && <CustomerLiveAlert />}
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
