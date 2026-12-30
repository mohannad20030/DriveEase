import { lazy, Suspense, type ReactNode } from 'react'
import { Route, Routes } from 'react-router-dom'
import Loader from '../components/common/Loader'
import AdminLayout from '../components/layout/AdminLayout'
import CustomerLayout from '../components/layout/CustomerLayout'
import PublicLayout from '../components/layout/PublicLayout'
import ProtectedRoute from './ProtectedRoute'
import RoleRoute from './RoleRoute'

// Pages load on demand, so visitors don't download the admin panel.
const HomePage = lazy(() => import('../pages/public/HomePage'))
const CarsPage = lazy(() => import('../pages/public/CarsPage'))
const CarDetailsPage = lazy(() => import('../pages/public/CarDetailsPage'))
const LoginPage = lazy(() => import('../pages/public/LoginPage'))
const RegisterPage = lazy(() => import('../pages/public/RegisterPage'))
const ForgotPasswordPage = lazy(() =>
  import('../pages/public/ForgotPasswordPage').then((m) => ({
    default: m.ForgotPasswordPage,
  }))
)
const ResetPasswordPage = lazy(() =>
  import('../pages/public/ResetPasswordPage').then((m) => ({
    default: m.ResetPasswordPage,
  }))
)
const NotFoundPage = lazy(() => import('../pages/public/NotFoundPage'))

const CustomerDashboardPage = lazy(() => import('../pages/customer/CustomerDashboardPage'))
const ProfilePage = lazy(() => import('../pages/customer/ProfilePage'))
const DocumentsPage = lazy(() => import('../pages/customer/DocumentsPage'))
const NewBookingPage = lazy(() => import('../pages/customer/NewBookingPage'))
const FavoritesPage = lazy(() => import('../pages/customer/FavoritesPage'))
const BookingsPage = lazy(() => import('../pages/customer/BookingsPage'))
const BookingDetailsPage = lazy(() => import('../pages/customer/BookingDetailsPage'))
const PaymentsPage = lazy(() => import('../pages/customer/PaymentsPage'))
const InvoicesPage = lazy(() => import('../pages/customer/InvoicesPage'))
const NotificationsPage = lazy(() => import('../pages/customer/NotificationsPage'))
const CompanyPage = lazy(() => import('../pages/customer/CompanyPage'))
const CompanyMembersPage = lazy(() => import('../pages/customer/CompanyMembersPage'))

const AdminDashboardPage = lazy(() => import('../pages/admin/AdminDashboardPage'))
const AdminCustomersPage = lazy(() => import('../pages/admin/AdminCustomersPage'))
const AdminVerificationsPage = lazy(() => import('../pages/admin/AdminVerificationsPage'))
const AdminCarsPage = lazy(() => import('../pages/admin/AdminCarsPage'))
const AdminCarFormPage = lazy(() => import('../pages/admin/AdminCarFormPage'))
const AdminCategoriesPage = lazy(() => import('../pages/admin/AdminCategoriesPage'))
const AdminFeaturesPage = lazy(() => import('../pages/admin/AdminFeaturesPage'))
const AdminMaintenancePage = lazy(() => import('../pages/admin/AdminMaintenancePage'))
const AdminBookingsPage = lazy(() => import('../pages/admin/AdminBookingsPage'))
const AdminBookingDetailsPage = lazy(() => import('../pages/admin/AdminBookingDetailsPage'))
const AdminPaymentsPage = lazy(() => import('../pages/admin/AdminPaymentsPage'))
const AdminInvoicesPage = lazy(() => import('../pages/admin/AdminInvoicesPage'))
const AdminDeliveriesPage = lazy(() => import('../pages/admin/AdminDeliveriesPage'))
const AdminReportsPage = lazy(() => import('../pages/admin/AdminReportsPage'))
const AdminActivityLogsPage = lazy(() => import('../pages/admin/AdminActivityLogsPage'))

// Shows a loader while the page is loading.
function Page({ children }: { children: ReactNode }) {
  return <Suspense fallback={<Loader page />}>{children}</Suspense>
}

// Connects every address of the website to its page.
export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Page><HomePage /></Page>} />
        <Route path="cars" element={<Page><CarsPage /></Page>} />
        <Route path="cars/:id" element={<Page><CarDetailsPage /></Page>} />
        <Route path="login" element={<Page><LoginPage /></Page>} />
        <Route path="register" element={<Page><RegisterPage /></Page>} />
        <Route path="forgot-password" element={<Page><ForgotPasswordPage /></Page>} />
        <Route path="reset-password" element={<Page><ResetPasswordPage /></Page>} />
      </Route>

      <Route
        path="dashboard"
        element={
          <ProtectedRoute>
            <RoleRoute role="Customer">
              <CustomerLayout />
            </RoleRoute>
          </ProtectedRoute>
        }
      >
        <Route index element={<Page><CustomerDashboardPage /></Page>} />
        <Route path="profile" element={<Page><ProfilePage /></Page>} />
        <Route path="documents" element={<Page><DocumentsPage /></Page>} />
        <Route path="booking/new" element={<Page><NewBookingPage /></Page>} />
        <Route path="bookings" element={<Page><BookingsPage /></Page>} />
        <Route path="bookings/:id" element={<Page><BookingDetailsPage /></Page>} />
        <Route path="payments" element={<Page><PaymentsPage /></Page>} />
        <Route path="invoices" element={<Page><InvoicesPage /></Page>} />
        <Route path="favorites" element={<Page><FavoritesPage /></Page>} />
        <Route path="notifications" element={<Page><NotificationsPage /></Page>} />
        <Route path="company" element={<Page><CompanyPage /></Page>} />
        <Route path="company/members" element={<Page><CompanyMembersPage /></Page>} />
      </Route>

      <Route
        path="admin"
        element={
          <ProtectedRoute>
            <RoleRoute role="Admin">
              <AdminLayout />
            </RoleRoute>
          </ProtectedRoute>
        }
      >
        <Route index element={<Page><AdminDashboardPage /></Page>} />
        <Route path="customers" element={<Page><AdminCustomersPage /></Page>} />
        <Route path="verifications" element={<Page><AdminVerificationsPage /></Page>} />
        <Route path="cars" element={<Page><AdminCarsPage /></Page>} />
        <Route path="cars/new" element={<Page><AdminCarFormPage /></Page>} />
        <Route path="cars/:id/edit" element={<Page><AdminCarFormPage /></Page>} />
        <Route path="categories" element={<Page><AdminCategoriesPage /></Page>} />
        <Route path="features" element={<Page><AdminFeaturesPage /></Page>} />
        <Route path="maintenance" element={<Page><AdminMaintenancePage /></Page>} />
        <Route path="bookings" element={<Page><AdminBookingsPage /></Page>} />
        <Route path="bookings/:id" element={<Page><AdminBookingDetailsPage /></Page>} />
        <Route path="payments" element={<Page><AdminPaymentsPage /></Page>} />
        <Route path="invoices" element={<Page><AdminInvoicesPage /></Page>} />
        <Route path="deliveries" element={<Page><AdminDeliveriesPage /></Page>} />
        <Route path="reports" element={<Page><AdminReportsPage /></Page>} />
        <Route path="activity-logs" element={<Page><AdminActivityLogsPage /></Page>} />
      </Route>

      <Route element={<PublicLayout />}>
        <Route path="*" element={<Page><NotFoundPage /></Page>} />
      </Route>
    </Routes>
  )
}