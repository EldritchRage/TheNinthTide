import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import RoleRoute from '@/components/RoleRoute';
import ScrollToTop from './components/ScrollToTop';
// Add page imports here
import Dashboard from './pages/Dashboard';
import Appointments from './pages/Appointments';
import Galleries from './pages/Galleries';
import Membership from './pages/Membership';
import Merch from './pages/Merch';
import Messages from './pages/Messages';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import ConsentForm from './pages/ConsentForm';
import Aftercare from './pages/Aftercare';
import Onboarding from './pages/Onboarding';
import AdminDashboard from './pages/AdminDashboard';
import Layout from './components/Layout';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import TattooParty from '@/pages/TattooParty';
import StudioAlerts from '@/pages/StudioAlerts';
import NativeInquiryIntake from '@/components/NativeInquiryIntake';

const AuthenticatedApp = () => {
    const { isLoadingAuth, role } = useAuth();

    // Show loading spinner while checking app public settings or auth
    if (isLoadingAuth) {
        return (
            <div className="fixed inset-0 flex items-center justify-center">
                <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
            </div>
        );
    }

    return (
        <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route element={<ProtectedRoute />}>
                <Route path="/onboarding" element={<Onboarding />} />
                <Route element={<Layout />}>
                    <Route path="/" element={role === "admin" || role === "artist" ? <Navigate to="/admin" replace /> : <Dashboard />} />
                    <Route element={<RoleRoute allowedRoles={["client"]} />}>
                        <Route path="/appointments" element={<Appointments />} />
                        <Route path="/galleries" element={<Galleries />} />
                        <Route path="/membership" element={<Membership />} />
                        <Route path="/tattoo-party" element={<TattooParty />} />
                        <Route path="/merch" element={<Merch />} />
                        <Route path="/profile" element={<Profile />} />
                    </Route>
                    <Route path="/messages" element={<Messages />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route element={<RoleRoute allowedRoles={["admin"]} />}>
                        <Route path="/studio-alerts" element={<StudioAlerts />} />
                        <Route path="/studio-workflow" element={<Navigate to="/admin?tab=intelligence" replace />} />
                    </Route>
                    <Route element={<RoleRoute allowedRoles={["client"]} />}>
                        <Route path="/consent" element={<ConsentForm />} />
                        <Route path="/aftercare" element={<Aftercare />} />
                    </Route>
                    <Route element={<RoleRoute allowedRoles={["admin", "artist"]} />}>
                        <Route path="/admin" element={<AdminDashboard />} />
                    </Route>
                </Route>
            </Route>
            <Route path="*" element={<PageNotFound />} />
        </Routes>
    );
};


function App() {

    return (
        <AuthProvider>
            <QueryClientProvider client={queryClientInstance}>
                <Router>
                    <NativeInquiryIntake />
                    <ScrollToTop />
                    <AuthenticatedApp />
                </Router>
                <Toaster />
            </QueryClientProvider>
        </AuthProvider>
    )
}

export default App
