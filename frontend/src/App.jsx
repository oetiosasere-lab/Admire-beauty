import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { AuthModal } from './components/auth/AuthModal';
import { BookingModal } from './components/booking/BookingModal';
import { HomePage } from './pages/HomePage';
import { CustomerDashboard } from './pages/CustomerDashboard';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminLogin } from './pages/admin/AdminLogin';

// Protected route wrapper: unauthorized visitors see secure admin login portal
const ProtectedAdminRoute = ({ children }) => {
  const { user, isAdmin, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100">
        <div className="w-8 h-8 border-2 border-gold-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return <AdminLogin />;
  }

  return children;
};

// Inner App to use useLocation for conditionally rendering public navbar/footer
const AppContent = () => {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [preselectedService, setPreselectedService] = useState(null);

  const handleOpenBooking = () => {
    setPreselectedService(null);
    setBookingModalOpen(true);
  };

  const handleSelectService = (service) => {
    setPreselectedService(service);
    setBookingModalOpen(true);
  };

  return (
    <div className="flex flex-col min-h-screen bg-cream-100 selection:bg-champagne-300 selection:text-espresso-950 font-sans">
      {/* Show Public Navbar on non-admin pages */}
      {!isAdminRoute && <Navbar onOpenBooking={handleOpenBooking} />}

      <div className="flex-1">
        <Routes>
          <Route
            path="/"
            element={
              <HomePage
                onOpenBooking={handleOpenBooking}
                onSelectService={handleSelectService}
              />
            }
          />
          <Route
            path="/account"
            element={<CustomerDashboard onOpenBooking={handleOpenBooking} />}
          />
          <Route
            path="/admin/*"
            element={
              <ProtectedAdminRoute>
                <AdminDashboardPage />
              </ProtectedAdminRoute>
            }
          />
        </Routes>
      </div>

      {/* Show Public Footer on non-admin pages */}
      {!isAdminRoute && <Footer onOpenBooking={handleOpenBooking} />}

      {/* Global Modals */}
      <AuthModal />
      <BookingModal
        isOpen={bookingModalOpen}
        onClose={() => setBookingModalOpen(false)}
        preselectedService={preselectedService}
      />
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <AppContent />
      </Router>
    </AuthProvider>
  );
}
