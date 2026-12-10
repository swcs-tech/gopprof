import { Analytics } from '@vercel/analytics/react';
import { ThemeProvider } from 'next-themes';
import React, { lazy, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router';
import { ComparePage } from './compare';
import { Landing, PolicyPage } from './landing';
import { McpPage } from './mcp-page';
import { applyMeta, pageMeta } from './route-meta';
import './style.css';

const landingSections: Record<string, string> = {
  '/inside': 'inside',
  '/local': 'local',
  '/footer': 'footer',
};
const Workspace = lazy(() => import('./workspace'));
const publicSite =
  import.meta.env.PROD &&
  window.self === window.top &&
  ['gofunc.xyz', 'www.gofunc.xyz', 'gofunc.vercel.app'].includes(window.location.hostname);

if (publicSite && import.meta.env.VITE_DATABUDDY_CLIENT_ID) {
  const script = document.createElement('script');
  script.src = 'https://cdn.databuddy.cc/databuddy.js';
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.dataset.clientId = import.meta.env.VITE_DATABUDDY_CLIENT_ID;
  script.dataset.trackInteractions = 'false';
  document.head.appendChild(script);
}

function NavigationScroll() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    // Lab and challenge pages set their own metadata once their data loads.
    if (!pathname.startsWith('/labs/') && !pathname.startsWith('/challenges/'))
      applyMeta(pageMeta(pathname));
  }, [pathname]);
  useEffect(() => {
    const pointer = () => {
      document.documentElement.dataset.motionInput = 'pointer';
    };
    const keyboard = () => {
      document.documentElement.dataset.motionInput = 'keyboard';
    };
    document.addEventListener('pointerdown', pointer, true);
    document.addEventListener('keydown', keyboard, true);
    return () => {
      document.removeEventListener('pointerdown', pointer, true);
      document.removeEventListener('keydown', keyboard, true);
    };
  }, []);
  useEffect(() => {
    const section = landingSections[pathname] ?? hash.slice(1);
    if (section) document.getElementById(section)?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}
function Home() {
  const { hash } = useLocation();
  const legacyPath =
    hash === '#lab'
      ? '/lab'
      : Object.keys(landingSections).find((path) => landingSections[path] === hash.slice(1));
  return legacyPath ? <Navigate to={legacyPath} replace /> : <Landing />;
}
function AppRoutes() {
  return (
    <>
      <NavigationScroll />
      {publicSite && <Analytics />}
      <Suspense
        fallback={
          <p role="status" style={{ padding: 32 }}>
            Opening the laboratory…
          </p>
        }
      >
        <Routes>
          <Route path="/" element={<Home />} />
          {Object.keys(landingSections).map((path) => (
            <Route key={path} path={path} element={<Home />} />
          ))}
          <Route path="/wt" element={<Navigate to="/" replace />} />
          <Route path="/terms" element={<PolicyPage kind="terms" />} />
          <Route path="/data-policy" element={<PolicyPage kind="data-policy" />} />
          <Route path="/vs/:rival" element={<ComparePage />} />
          <Route path="/mcp" element={<McpPage />} />
          <Route path="/lab/:view?" element={<Workspace />} />
          <Route path="/labs/:labId" element={<Workspace />} />
          <Route path="/challenges/:challengeId" element={<Workspace />} />
          <Route
            path="*"
            element={
              <main style={{ padding: 32 }}>
                <h1>Page not found</h1>
                <Link to="/">Return home</Link>
              </main>
            }
          />
        </Routes>
      </Suspense>
    </>
  );
}
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ThemeProvider>
  </React.StrictMode>,
);
