export interface BusinessConfig {
  onboardingCompleted: boolean;
  modules: { restaurant: boolean; hotel: boolean; venue: boolean };
  [key: string]: unknown;
}

export interface AuthSessionUser {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
  };
  staff: {
    id: string;
    roleId: string;
    branchId: string | null;
    status: string;
  };
  role: {
    id: string;
    name: string;
    isSystem: boolean;
  };
  business: {
    id: string;
    name: string;
    slug: string;
    businessType: string;
    currency: string;
    timezone: string;
    status: string;
    config: BusinessConfig | null;
  };
  branch: {
    id: string;
    name: string;
    address: string | null;
  } | null;
  permissions: string[];
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse extends AuthTokens {
  user: AuthSessionUser;
}

export interface StaffMember {
  id: string;
  status: string;
  createdAt: string;
  user: { id: string; name: string; email: string; phone: string | null };
  role: { id: string; name: string; isSystem: boolean };
  branch: { id: string; name: string } | null;
}

export interface RoleWithPermissions {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissionKeys: string[];
  memberCount: number;
}

export interface Branch {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  active: boolean;
}

export interface BusinessDetails {
  id: string;
  name: string;
  slug: string;
  businessType: string;
  status: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  website: string | null;
  currency: string;
  timezone: string;
  config: BusinessConfig | null;
  branches: Branch[];
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  data: Record<string, unknown> | null;
  createdAt: string;
  read: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  tags: string[];
  isGuest: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  bookingCount?: number;
  paymentCount?: number;
}

export interface CustomerNote {
  id: string;
  note: string;
  createdAt: string;
  user: { id: string; name: string };
}

export interface CustomerDetail extends Customer {
  notes: CustomerNote[];
  bookings: number;
  payments: number;
}

export interface Resource {
  id: string;
  type: string;
  name: string;
  description: string | null;
  capacity: number | null;
  floor: string | null;
  section: string | null;
  status: string;
  amenities: string[];
  baseRate: number | null;
  sortOrder: number;
  active: boolean;
  branch: { id: string; name: string } | null;
}

export interface ServiceCategory {
  id: string;
  name: string;
  description: string | null;
  sortOrder: number;
  serviceCount: number;
}

export interface Service {
  id: string;
  name: string;
  description: string | null;
  price: number;
  durationMinutes: number | null;
  active: boolean;
  category: { id: string; name: string } | null;
}

export interface PackageItem {
  serviceId: string;
  serviceName: string;
  included: boolean;
  quantity: number | null;
  price: number | null;
}

export interface Package {
  id: string;
  name: string;
  description: string | null;
  basePrice: number | null;
  terms: string | null;
  capacity: number | null;
  active: boolean;
  items: PackageItem[];
}

export interface DashboardStats {
  staff: number;
  roles: number;
  resources: number;
  branches: number;
  customers: number;
  bookings: number;
  todayBookings: number;
  orders: number;
  openOrders: number;
  stays: number;
  openStays: number;
  pendingHousekeeping: number;
  events: number;
  activeEvents: number;
  unreadNotifications: number;
}

export interface BookingResource {
  id: string;
  resourceId: string;
  resourceName: string;
  resourceType: string;
  startAt: string;
  endAt: string;
  price: number | null;
  status: string;
}

export interface BookingService {
  id: string;
  serviceId: string;
  serviceName: string;
  quantity: number;
  unitPrice: number;
  status: string;
}

export interface BookingPackage {
  id: string;
  packageId: string;
  packageName: string;
  quantity: number;
  price: number;
  status: string;
}

export interface Booking {
  id: string;
  bookingNumber: string;
  type: string;
  status: string;
  source: string;
  startAt: string;
  endAt: string;
  guests: number | null;
  note: string | null;
  totalAmount: number;
  depositAmount: number;
  remainingAmount: number;
  paymentStatus: string;
  cancellationReason: string | null;
  cancelledAt: string | null;
  createdAt: string;
  customer: { id: string; name: string; phone: string | null } | null;
  branch: { id: string; name: string } | null;
  createdBy: { id: string; name: string };
  assignedTo: { id: string; name: string } | null;
  resources: BookingResource[];
  services: BookingService[];
  packages: BookingPackage[];
}

export interface CalendarEvent {
  id: string;
  bookingNumber: string;
  type: string;
  status: string;
  startAt: string;
  endAt: string;
  guests: number | null;
  customerName: string | null;
  resources: { id: string; name: string }[];
}

export interface MenuCategory {
  id: string;
  name: string;
  description: string | null;
  sortOrder: number;
  active: boolean;
  itemCount: number;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  available: boolean;
  preparationMinutes: number | null;
  sortOrder: number;
  branch: { id: string; name: string } | null;
  category: { id: string; name: string };
}

export interface OrderItem {
  id: string;
  menuItemId: string | null;
  name: string;
  quantity: number;
  unitPrice: number;
  notes: string | null;
  status: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  type: string;
  status: string;
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paymentStatus: string;
  note: string | null;
  createdAt: string;
  customer: { id: string; name: string; phone: string | null } | null;
  branch: { id: string; name: string } | null;
  resource: { id: string; name: string; type: string } | null;
  server: { id: string; name: string };
  items: OrderItem[];
  payments: Payment[];
}

export interface Payment {
  id: string;
  amount: number;
  method: string;
  status: string;
  reference: string | null;
  note: string | null;
  receivedAt: string | null;
  createdAt: string;
}

export interface PaymentRecord extends Payment {
  kind: "BOOKING" | "ORDER";
  booking: { id: string; bookingNumber: string; totalAmount: number; type: string } | null;
  order: { id: string; orderNumber: string; total: number } | null;
  customer: { id: string; name: string; phone: string | null } | null;
  receiver: { id: string; name: string };
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  amount: number;
  paidAmount: number;
  status: string;
  issuedAt: string | null;
  dueAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  booking: { id: string; bookingNumber: string; type: string; totalAmount: number } | null;
  customer: { id: string; name: string; phone: string | null } | null;
}

export interface FinanceSummary {
  collected: number;
  todayCollected: number;
  refunded: number;
  outstanding: number;
  deposits: number;
}

export interface ReportPoint {
  period: string;
  label: string;
  collected: number;
  bookings: number;
  orders: number;
}

export interface ReportOverview {
  range: string;
  groupBy: string;
  points: ReportPoint[];
  kpis: {
    collected: number;
    refunded: number;
    outstanding: number;
    deposits: number;
    bookings: number;
    orders: number;
    customers: number;
  };
}

export interface RevenueBreakdown {
  method: string;
  amount: number;
  count: number;
}

export interface RevenueSource {
  source: "BOOKING" | "ORDER";
  amount: number;
  count: number;
}

export interface ReportRevenue {
  collected: number;
  refunded: number;
  outstanding: number;
  deposits: number;
  byMethod: RevenueBreakdown[];
  bySource: RevenueSource[];
}

export interface BookingTypeStat {
  type: string;
  count: number;
  amount: number;
}

export interface BookingStatusStat {
  status: string;
  count: number;
}

export interface ReportBookings {
  total: number;
  cancelled: number;
  completed: number;
  cancelledRate: number;
  byType: BookingTypeStat[];
  byStatus: BookingStatusStat[];
}

export interface TopCustomer {
  id: string;
  name: string;
  phone: string | null;
  bookings: number;
  orders: number;
  spent: number;
}

export interface ReportCustomers {
  total: number;
  newInRange: number;
  topCustomers: TopCustomer[];
}

export interface ResourceUtilization {
  id: string;
  name: string;
  type: string;
  branch: string;
  bookedHours: number;
  availableHours: number;
  utilization: number;
  revenue: number;
}

export interface ReportResources {
  rangeHours: number;
  resources: ResourceUtilization[];
}

export interface PopularItem {
  name: string;
  quantity: number;
  revenue: number;
}

export interface ReportMenu {
  topItems: PopularItem[];
  topServices: PopularItem[];
  topPackages: PopularItem[];
}

export interface RoomType {
  id: string;
  name: string;
  description: string | null;
  capacityAdults: number | null;
  capacityChildren: number | null;
  baseRate: number | null;
  amenities: string[];
  active: boolean;
}

export interface Stay extends Booking {
  room: { id: string; name: string; baseRate: number | null } | null;
  nights: number;
}

export interface HousekeepingTask {
  id: string;
  type: string;
  status: string;
  priority: string;
  scheduledAt: string | null;
  completedAt: string | null;
  note: string | null;
  createdAt: string;
  resource: { id: string; name: string; type: string; status: string };
  assignee: { id: string; name: string } | null;
}

export interface EventType {
  id: string;
  name: string;
  description: string | null;
  capacity: number | null;
  basePrice: number | null;
  color: string | null;
  active: boolean;
  sortOrder: number;
}

export interface VenueEvent extends Booking {
  eventType: { id: string; name: string } | null;
  halls: { id: string; name: string; type: string; baseRate: number | null }[];
}

// ---------------------------------------------------------------- customer portal

export interface PortalBusiness {
  id: string;
  slug: string;
  name: string;
  businessType: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  currency: string;
  timezone: string;
  publicBookingEnabled: boolean;
  qrOrderingEnabled: boolean;
  branches: {
    id: string;
    name: string;
    address: string | null;
    resources: {
      id: string;
      name: string;
      type: string;
      capacity: number | null;
      baseRate: number | null;
    }[];
  }[];
}

export interface PortalResource {
  id: string;
  name: string;
  type: string;
  capacity: number | null;
  baseRate: number | null;
  status: string;
}

export interface PortalAvailability {
  from: string | null;
  to: string | null;
  resources: PortalResource[];
  busy: {
    resourceId: string;
    startAt: string;
    endAt: string;
    bookingNumber: string;
  }[];
  blocked: {
    resourceId: string;
    startAt: string;
    endAt: string;
    kind: string;
    reason: string | null;
  }[];
}

export interface PortalBookingResult {
  id: string;
  bookingNumber: string;
  type: string;
  status: string;
  startAt: string;
  endAt: string;
  guests: number | null;
  totalAmount: number;
  depositAmount: number;
  remainingAmount: number;
  paymentStatus: string;
  accessToken: string;
}

export interface PortalBookingView {
  id: string;
  bookingNumber: string;
  type: string;
  status: string;
  startAt: string;
  endAt: string;
  guests: number | null;
  note: string | null;
  totalAmount: number;
  depositAmount: number;
  remainingAmount: number;
  paymentStatus: string;
  cancelledAt: string | null;
}

export interface PortalPaymentLinkView {
  token: string;
  label: string | null;
  amountType: string;
  amount: number;
  currency: string;
  business: { id: string; name: string };
  booking: {
    id: string;
    bookingNumber: string;
    type: string;
    status: string;
    startAt: string;
    endAt: string;
    totalAmount: number;
    depositAmount: number;
    remainingAmount: number;
    paymentStatus: string;
  };
}

export interface PortalPaymentResult {
  paymentId: string;
  amount: number;
  method: string;
  status: string;
  bookingNumber: string;
  paymentStatus: string;
}

export interface PortalTableMenu {
  token: string;
  business: { id: string; name: string; currency: string };
  branch: { id: string; name: string };
  table: { id: string; name: string };
  categories: {
    id: string;
    name: string;
    items: {
      id: string;
      name: string;
      description: string | null;
      price: number;
      available: boolean;
    }[];
  }[];
}

export interface PortalOrderResult {
  id: string;
  orderNumber: string;
  status: string;
  subtotal: number;
  tax: number;
  total: number;
  paymentStatus: string;
}

export interface PortalLink {
  id: string;
  kind: string;
  status: string;
  token: string;
  label: string | null;
  amountType: string | null;
  amount: number | null;
  expiresAt: string | null;
  usedAt: string | null;
  createdAt: string;
  url: string;
  booking: { id: string; bookingNumber: string } | null;
  resource: { id: string; name: string; type: string } | null;
}

export interface PortalSettings {
  publicEnabled: boolean;
  publicBookingEnabled: boolean;
  qrOrderingEnabled: boolean;
}
