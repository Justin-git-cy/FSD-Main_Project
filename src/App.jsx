import React, { Suspense, lazy } from 'react';
import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import { RouteTransition } from './engine';

const Home = lazy(() => import('./pages/Home'));
const Login = lazy(() => import('./pages/Login'));
const Profile = lazy(() => import('./pages/Profile'));
const AddLocation = lazy(() => import('./pages/AddLocation'));
const Explore = lazy(() => import('./pages/Explore'));
const Trending = lazy(() => import('./pages/Trending'));
const Settings = lazy(() => import('./pages/Settings'));
const Recommendations = lazy(() => import('./pages/Recommendations'));
const Preferences = lazy(() => import('./pages/Preferences'));
const LocationDetail = lazy(() => import('./pages/LocationDetail'));
const NotFound = lazy(() => import('./pages/NotFound'));

function App() {
  return (
    <div className="vp-app-shell">
      <a className="global-skip-link" href="#main-content">Skip to content</a>
      <RouteTransition />
      <Navbar />

      <main id="main-content" className="vp-main" tabIndex="-1">
        <Suspense
          fallback={
            <div
              className="vp-route-loading"
              style={{ padding: '4rem 1.5rem', textAlign: 'center', color: 'var(--vp-muted)' }}
            >
              Loading field guide…
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/add-location" element={<AddLocation />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/trending" element={<Trending />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/recommendations" element={<Recommendations />} />
            <Route path="/preferences" element={<Preferences />} />
            <Route path="/location/:id" element={<LocationDetail />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>

      <Footer />
    </div>
  );
}

export default App;
