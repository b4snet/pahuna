import { createBrowserRouter, redirect } from "react-router";
import type { PermissionKey } from "@pahuna/shared";
import { AppLayout } from "../components/AppLayout";
import { AuthLayout } from "../components/AuthLayout";
import { useAuthStore } from "../lib/auth-store";
import { canAny, onboardingComplete } from "../lib/permissions";
import { AccessDeniedPage } from "../features/access-denied/AccessDeniedPage";
import { AuditPage } from "../features/audit/AuditPage";
import { BookingsPage } from "../features/bookings/BookingsPage";
import { CalendarPage } from "../features/calendar/CalendarPage";
import { CatalogPage } from "../features/catalog/CatalogPage";
import { ChannelsPage } from "../features/channels/ChannelsPage";
import { CustomersPage } from "../features/customers/CustomersPage";
import { DashboardPage } from "../features/dashboard/DashboardPage";
import { FinancePage } from "../features/finance/FinancePage";
import { ForgotPasswordPage } from "../features/auth/ForgotPasswordPage";
import { LoginPage } from "../features/auth/LoginPage";
import { HotelPage } from "../features/hotel/HotelPage";
import { MenuPage } from "../features/menu/MenuPage";
import { NotFoundPage } from "../features/not-found/NotFoundPage";
import { NotificationsPage } from "../features/notifications/NotificationsPage";
import { OnboardingPage } from "../features/onboarding/OnboardingPage";
import { OrdersPage } from "../features/orders/OrdersPage";
import { PaymentLinkPage } from "../features/public-portal/PaymentLinkPage";
import { PublicBookingPage } from "../features/public-portal/PublicBookingPage";
import { PublicLayout } from "../features/public-portal/PublicLayout";
import { RegisterPage } from "../features/auth/RegisterPage";
import { ReportsPage } from "../features/reports/ReportsPage";
import { ResetPasswordPage } from "../features/auth/ResetPasswordPage";
import { ResourcesPage } from "../features/resources/ResourcesPage";
import { RolesPage } from "../features/roles/RolesPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { StaffPage } from "../features/staff/StaffPage";
import { TableOrderPage } from "../features/public-portal/TableOrderPage";
import { VenuePage } from "../features/venue/VenuePage";

function requireAuth() {
  const { session, accessToken } = useAuthStore.getState();
  if (!session || !accessToken) return redirect("/login");
  return null;
}

function requireGuest() {
  const { session, accessToken } = useAuthStore.getState();
  if (session && accessToken) return redirect("/");
  return null;
}

function requireOnboardingIncomplete() {
  const { session } = useAuthStore.getState();
  if (!session) return redirect("/login");
  if (onboardingComplete(session)) return redirect("/");
  return null;
}

function requirePermission(...permissions: PermissionKey[]) {
  return () => {
    const auth = requireAuth();
    if (auth) return auth;
    if (!canAny(...permissions)) return redirect("/access-denied");
    return null;
  };
}

export const router = createBrowserRouter([
  {
    path: "/login",
    element: <AuthLayout />,
    loader: requireGuest,
    children: [{ index: true, element: <LoginPage /> }],
  },
  {
    path: "/register",
    element: <AuthLayout />,
    loader: requireGuest,
    children: [{ index: true, element: <RegisterPage /> }],
  },
  {
    path: "/forgot-password",
    element: <AuthLayout />,
    loader: requireGuest,
    children: [{ index: true, element: <ForgotPasswordPage /> }],
  },
  {
    path: "/reset-password",
    element: <AuthLayout />,
    loader: requireGuest,
    children: [{ index: true, element: <ResetPasswordPage /> }],
  },
  {
    element: <PublicLayout />,
    children: [
      { path: "/b/:slug", element: <PublicBookingPage /> },
      { path: "/pay/:token", element: <PaymentLinkPage /> },
      { path: "/table/:token", element: <TableOrderPage /> },
    ],
  },
  {
    element: <AppLayout />,
    loader: requireAuth,
    children: [
      { index: true, element: <DashboardPage /> },
      {
        path: "onboarding",
        element: <OnboardingPage />,
        loader: requireOnboardingIncomplete,
      },
      { path: "staff", element: <StaffPage />, loader: requirePermission("staff:view") },
      { path: "roles", element: <RolesPage />, loader: requirePermission("roles:view") },
      {
        path: "customers",
        element: <CustomersPage />,
        loader: requirePermission("customers:view"),
      },
      {
        path: "resources",
        element: <ResourcesPage />,
        loader: requirePermission("resources:view"),
      },
      { path: "catalog", element: <CatalogPage />, loader: requirePermission("catalog:view") },
      {
        path: "bookings",
        element: <BookingsPage />,
        loader: requirePermission("bookings:view"),
      },
      {
        path: "calendar",
        element: <CalendarPage />,
        loader: requirePermission("calendar:view"),
      },
      { path: "channels", element: <ChannelsPage />, loader: requirePermission("portal:manage") },
      { path: "menu", element: <MenuPage />, loader: requirePermission("menu:view") },
      { path: "orders", element: <OrdersPage />, loader: requirePermission("orders:view") },
      { path: "hotel", element: <HotelPage />, loader: requirePermission("hotel:view") },
      { path: "venue", element: <VenuePage />, loader: requirePermission("venue:view") },
      {
        path: "finance",
        element: <FinancePage />,
        loader: requirePermission("payments:view"),
      },
      {
        path: "reports",
        element: <ReportsPage />,
        loader: requirePermission("reports:view"),
      },
      {
        path: "notifications",
        element: <NotificationsPage />,
        loader: requirePermission("notifications:view"),
      },
      { path: "settings", element: <SettingsPage />, loader: requirePermission("settings:view") },
      { path: "audit", element: <AuditPage />, loader: requirePermission("audit:view") },
    ],
  },
  { path: "/access-denied", element: <AccessDeniedPage /> },
  { path: "*", element: <NotFoundPage /> },
]);
