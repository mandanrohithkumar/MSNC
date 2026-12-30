export type UserRole = "customer" | "owner" | "admin";

export type Language = "en" | "te" | "hi";

export type ThemeMode = "dark" | "light";

export type CustomerTab = "meeseva" | "online" | "locker" | "history";

export type OwnerNavSection = "all" | "meeseva" | "online" | "documents";

export interface TaskMessage {
  id: string;
  applicationId: string;
  senderRole: "owner" | "customer" | "system";
  senderId: string;
  senderName: string;
  senderEmail?: string;
  recipientEmail?: string;
  body: string;
  templateTag?: string;
  isReadByCustomer: boolean;
  isReadByOwner: boolean;
  createdAt: string;
}

export interface SearchHistoryEntry {
  id: string;
  query: string;
  createdAt: string;
}

export interface CustomerOutboxRecord {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  recipientName: string;
  recipientEmail: string;
  applicationId?: string;
  subject?: string;
  body: string;
  status: "Sent";
  createdAt: string;
}

export type AdminTab =
  | "services"
  | "applications"
  | "payments"
  | "coupons"
  | "grievances"
  | "messages"
  | "logs"
  | "accounts"
  | "portals"
  | "settings";

export type ApplicationStatus =
  | "Pending"
  | "Accepted"
  | "In Progress"
  | "Completed"
  | "Rejected";

export type PaymentStatus = "Unpaid" | "Paid";

export type PaymentMethod = "UPI" | "Net Banking" | "Debit/Credit Card";

export type GrievanceCategory =
  | "Service Delay"
  | "Document Verification Issue"
  | "Payment Query"
  | "Operator Behavior"
  | "General Feedback";

export type GenderOption = "Male" | "Female" | "Other";

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  gender?: GenderOption;
  address: string;
  role: UserRole;
  avatarInitials: string;
  avatarUrl?: string;
  provider: "credentials" | "otp" | "whatsapp_otp" | "google" | "demo" | "biometric" | "guest";
  isGuest?: boolean;
  createdAt: string;
}

export interface CustomerActivityLogEntry {
  event: "login" | "logout";
  timestamp: string;
  provider?: "whatsapp_otp" | "google" | "credentials" | "biometric";
}

export interface ServerCustomerLoginRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  gender: GenderOption;
  avatarUrl?: string;
  authProvider: "whatsapp_otp" | "google" | "credentials" | "biometric";
  metaAppId: string;
  phoneVerified: boolean;
  phoneVerifiedAt: string;
  paymentStatus: "Paid" | "Unpaid";
  paidAmountInr: number;
  paymentMethod: "UPI QR" | "UPI ID" | "Web Payments";
  upiId?: string;
  utrNumber?: string;
  lastOrderId: string;
  lastTransactionId: string;
  paidAt: string;
  isOnline?: boolean;
  totalLogins: number;
  totalLogouts?: number;
  createdAt: string;
  lastLoginAt: string;
  lastLogoutAt?: string | null;
  activityLogs?: CustomerActivityLogEntry[];
}

export interface RegisteredCustomerCredential {
  email: string;
  phone: string;
  gender: GenderOption;
  password: string;
  account: UserAccount;
  username?: string;
  isOnline?: boolean;
  lastLoginAt?: string | null;
  lastLogoutAt?: string | null;
  totalLogins?: number;
  totalLogouts?: number;
  activityLogs?: CustomerActivityLogEntry[];
  faceVerified?: boolean;
  faceSnapshotUrl?: string;
  worksUploadedCount?: number;
  phoneVerified?: boolean;
  phoneVerifiedAt?: string | null;
  authProvider?: "whatsapp_otp" | "google" | "credentials" | "biometric";
  metaAppId?: string;
  paymentStatus?: PaymentStatus;
  paidAmountInr?: number;
  paymentMethod?: string;
  upiId?: string;
  utrNumber?: string;
  lastOrderId?: string;
  lastTransactionId?: string;
  paidAt?: string | null;
}

export interface StaffDirectoryAccount {
  id: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  role: "owner" | "admin";
  password: string;
  isPermanent?: boolean;
  avatarInitials: string;
  isOnline: boolean;
  sessionCount: number;
  lastLoginAt: string | null;
  provider: UserAccount["provider"];
  createdAt?: string;
}

export interface PasswordResetOtpRecord {
  otp: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  generatedAt: string;
  expiresAt: string;
  generatedBy: string;
}

export interface DynamicFieldDef {
  name: string;
  label: string;
  type: "text" | "number" | "select" | "date" | "textarea";
  placeholder?: string;
  required?: boolean;
  options?: string[];
}

export type CustomBoxStyle = "info" | "note" | "checklist";

export interface ServiceCustomBox {
  id: string;
  title: string;
  content: string;
  style: CustomBoxStyle;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceItem {
  id: string;
  group: "meeseva" | "online";
  categoryId: string;
  categoryName: string;
  title: string;
  description: string;
  price: number; // Effective Total Price (service_price + margin_price)
  servicePrice?: number; // Base service price (service_price)
  marginPrice?: number; // Admin margin / work charge (margin_price)
  totalPrice?: number; // Explicit computed total (total_price)
  waitingTime: string;
  officialUrl: string;
  iconName: string;
  filterTags: string[];
  requiredDocs: string[];
  fields: DynamicFieldDef[];
  isActive: boolean;
  ownerInstructions?: string;
  customBoxes?: ServiceCustomBox[];
}

export interface UploadedFileRef {
  id: string;
  slotKey?: string;
  fileId?: string;
  fileUrl?: string;
  dataUrl?: string;
  docLabel: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  lockerDocId?: string;
  uploadedAt: string;
}

export type CouponDiscountType = "flat" | "percent";

export interface CouponRecord {
  id: string;
  code: string;
  description: string;
  discountType: CouponDiscountType;
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount?: number;
  isActive: boolean;
  expiresAt?: string;
  usageLimit?: number;
  usedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationRecord {
  id: string; // MSN-2026-XXXXXX
  serviceId: string;
  serviceTitle: string;
  serviceGroup: "meeseva" | "online";
  categoryName: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customerAddress: string;
  ownerId: string | null;
  assignedOwnerId?: string | null;
  ownerKey?: string | null;
  lockedBy?: string | null;
  ownerEmail?: string | null;
  ownerName: string | null;
  fee: number;
  waitingTime: string;
  officialUrl: string;
  formData: Record<string, string>;
  uploadedDocs: UploadedFileRef[];
  notes: string;
  status: ApplicationStatus;
  paymentStatus: PaymentStatus;
  transactionId: string | null;
  messages?: TaskMessage[];
  acceptedAt?: string | null;
  completedBy?: string | null;
  completedById?: string | null;
  completedAt?: string | null;
  docsRequested?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionRecord {
  id: string; // TXN-XXXXXXXX or Payer UTR / Cashfree payment ID
  orderId?: string; // Cashfree order_id for deduplication across webhook + callback
  cfPaymentId?: string; // Cashfree cf_payment_id
  bankReference?: string; // Payer's actual UPI/Bank UTR / RRN transaction ID
  couponCode?: string;
  discountAmount?: number;
  baseAmount?: number;
  marginAmount?: number;
  applicationId: string;
  serviceTitle: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  amount: number;
  method: PaymentMethod;
  detail: string;
  status: "Success" | "Pending" | "Failed";
  createdAt: string;
}

export interface DocumentTypeDef {
  id: string;
  categoryId: string;
  categoryName: string;
  label: string;
  description: string;
  acceptedHint: string;
}

export interface DocumentCategoryDef {
  id: string;
  name: string;
  iconName: string;
  description: string;
  documents: DocumentTypeDef[];
}

export interface LockerEntry {
  docTypeId: string;
  docLabel: string;
  categoryName: string;
  fileId: string;
  fileUrl?: string;
  dataUrl?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  verified?: boolean;
  detectedDocumentType?: string;
  validationConfidence?: number;
  passedChecks?: string[];
}

export interface InboxMessage {
  id: string;
  recipientRole: UserRole | "all";
  recipientId?: string;
  type: "system" | "sms_alert" | "operator_note" | "grievance_reply" | "payment";
  title: string;
  body: string;
  applicationId?: string;
  senderName: string;
  isRead: boolean;
  createdAt: string;
}

export interface GrievanceRecord {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  category: GrievanceCategory;
  subject: string;
  message: string;
  status: "Open" | "Resolved";
  adminReply?: string;
  repliedAt?: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorName: string;
  actorRole: UserRole | "system";
  action: string;
  target: string;
  details: string;
  severity: "info" | "success" | "warning";
  timestamp: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: "success" | "error" | "info" | "warning";
}

export interface PortalState {
  currentUser: UserAccount | null;
  theme: ThemeMode;
  language: Language;
  services: ServiceItem[];
  applications: ApplicationRecord[];
  transactions: TransactionRecord[];
  locker: Record<string, LockerEntry>;
  inbox: InboxMessage[];
  grievances: GrievanceRecord[];
  auditLogs: AuditLogEntry[];
  registeredAccounts: RegisteredCustomerCredential[];
  staffAccounts: StaffDirectoryAccount[];
  passwordResetOtps: Record<string, PasswordResetOtpRecord>;
  revokedUserIds: string[];
  registeredCustomersCount: number;
  registeredOwnersCount: number;
  searchHistoryByUser?: Record<string, SearchHistoryEntry[]>;
  customerOutboxMessages?: CustomerOutboxRecord[];
}
