import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import AdminLayout from './components/AdminLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import TeamDirectoryPage from './pages/TeamDirectoryPage';
import InternFormPage from './pages/InternFormPage';
import InternDetailPage from './pages/InternDetailPage';
import QrKioskPage from './pages/QrKioskPage';
import AttendancePage from './pages/AttendancePage';
import LeaveApprovalsPage from './pages/LeaveApprovalsPage';
import HolidaysPage from './pages/HolidaysPage';
import PayrollPage from './pages/PayrollPage';
import ReportsPage from './pages/ReportsPage';
import AuditLogsPage from './pages/AuditLogsPage';

function ProtectedAdminRoute({ children }) {
  const { adminUser, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper text-sm font-display font-medium text-ink">
        Verifying Workplace 360 executive session…
      </div>
    );
  }
  if (!adminUser) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedAdminRoute>
                <AdminLayout />
              </ProtectedAdminRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="interns" element={<TeamDirectoryPage />} />
            <Route path="interns/new" element={<InternFormPage />} />
            <Route path="interns/:internId" element={<InternDetailPage />} />
            <Route path="interns/:internId/edit" element={<InternFormPage />} />
            <Route path="qr-kiosk" element={<QrKioskPage />} />
            <Route path="attendance/live" element={<AttendancePage mode="live" />} />
            <Route path="attendance/history" element={<AttendancePage mode="history" />} />
            <Route path="leaves" element={<LeaveApprovalsPage />} />
            <Route path="holidays" element={<HolidaysPage />} />
            <Route path="payroll" element={<PayrollPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="audit-logs" element={<AuditLogsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
