import { useEffect, useRef } from 'react';
import { api } from './utils/api';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation
} from 'react-router-dom';

import {
  AuthProvider
} from './context/AuthContext';

import {
  CampaignProvider
} from './context/CampaignContext';

import ProtectedRoute from './components/ProtectedRoute';
import AppShell from './components/AppShell';
import RouteScrollReset from './components/RouteScrollReset';

import PublicWishPage from './pages/PublicWishPage';
import SharedWishlistPage from './pages/SharedWishlistPage';
import { SharedWishlistsPage, SharedWishlistAdminPage } from './pages/SharedWishlistsPage';
import LandingPage from './pages/LandingPage';
import WishGalleryPage from './pages/WishGalleryPage';
import GrantWishPage from './pages/GrantWishPage';
import ReservationPage from './pages/ReservationPage';
import LoginPage from './pages/LoginPage';

import DashboardPage from './pages/DashboardPage';
import WishesPage from './pages/WishesPage';
import NewWishPage from './pages/NewWishPage';
import WishDetailPage from './pages/WishDetailPage';

import CampaignsPage from './pages/CampaignsPage';
import NewCampaignPage from './pages/NewCampaignPage';
import CampaignDetailPage from './pages/CampaignDetailPage';

import AccountSettingsPage from './pages/AccountSettingsPage';

import './styles/main.css';
import './styles/branding.css';
import './styles/public-campaign.css';
import './styles/tag-assets.css';
import './styles/tag-variants.css';
import './styles/gallery.css';
import './styles/content-spacing.css';
import './styles/landing-palette.css';
import './styles/public-chrome.css';

export default function App() {
  return (
    <BrowserRouter>
      <RouteScrollReset />
      <PublicPageTracker />
      <AuthProvider>
        <Routes>
          <Route path="/gallery" element={<WishGalleryPage />} />
          <Route path="/shared-wishlist/:code" element={<SharedWishlistPage />} />
          <Route path="/reservation" element={<ReservationPage />} />

          <Route
            path="/"
            element={
              <LandingOrReservation />
            }
          />

          <Route
            path="/wish/:code"
            element={
              <PublicWishPage />
            }
          />

          <Route
            path="/wish/:code/grant"
            element={
              <GrantWishPage />
            }
          />

          <Route
            path="/officer/login"
            element={
              <LoginPage />
            }
          />

          <Route
            path="/officer"
            element={
              <ProtectedRoute>
                <CampaignProvider>
                  <AppShell />
                </CampaignProvider>
              </ProtectedRoute>
            }
          >

            <Route
              index
              element={
                <DashboardPage />
              }
            />
            <Route path="shared-wishlists" element={<SharedWishlistsPage />} />
            <Route path="shared-wishlists/:id" element={<SharedWishlistAdminPage />} />

            <Route
              path="campaigns"
              element={
                <CampaignsPage />
              }
            />

            <Route
              path="campaigns/new"
              element={
                <NewCampaignPage />
              }
            />

            <Route
              path="campaigns/:id"
              element={
                <CampaignDetailPage />
              }
            />

            <Route
              path="wishes"
              element={
                <WishesPage />
              }
            />

            <Route
              path="wishes/:id"
              element={
                <WishDetailPage />
              }
            />

            <Route
              path="new"
              element={
                <NewWishPage />
              }
            />

            <Route
              path="settings"
              element={
                <AccountSettingsPage />
              }
            />

          </Route>

          <Route
            path="*"
            element={
              <Navigate
                to="/"
                replace
              />
            }
          />

        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

function LandingOrReservation() {
  const { hash } = useLocation();
  return hash.startsWith('#reservation=') ? <ReservationPage /> : <LandingPage />;
}

function PublicPageTracker() {
  const location = useLocation();
  const lastVisit = useRef('');
  useEffect(() => {
    const shared = location.pathname.match(/^\/shared-wishlist\/([^/]+)\/?$/);
    const match = location.pathname.match(/^\/wish\/([^/]+)\/?$/);
    const page = location.pathname === '/' && !location.hash.startsWith('#reservation=') ? 'home'
      : location.pathname === '/gallery' ? 'gallery' : match ? 'wish' : null;
    const visit = `${location.key}:${location.pathname}`;
    if ((!page && !shared) || lastVisit.current === visit) return;
    lastVisit.current = visit;
    if (shared) { api.post(`/public/shared-wishlists/${shared[1]}/page-view`).catch(() => {}); return; }
    api.post('/public/page-views', { page, ...(match ? { code: decodeURIComponent(match[1]) } : {}) }).catch(() => {});
  }, [location.key, location.pathname, location.hash]);
  return null;
}
