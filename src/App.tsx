import { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Home } from '@/components/Home';
import { Dashboard } from '@/components/Dashboard';
import { Privacy } from '@/components/Privacy';
import { Discount } from '@/components/Discount';
import { DiscountPurchased } from '@/components/DiscountPurchased';
import { Catalog } from '@/components/Catalog';
import { TokenReadingPage } from '@/components/TokenReadingPage';
import { DailyHoroscopePage } from '@/components/DailyHoroscopePage';
import { FullPackageTrial } from '@/components/FullPackageTrial';
import { Loader2 } from 'lucide-react';
import { StarryBackground } from '@/components/StarryBackground';
import { Analytics } from '@vercel/analytics/react';
import { CompatibilityExplorerPage } from '@/components/CompatibilityExplorerPage';

type View =
  | 'home'
  | 'dashboard'
  | 'daily'
  | 'compatibility'
  | 'privacy'
  | 'discount'
  | 'discountPurchased'
  | 'catalog'
  | 'fullPackageTrial'
  | 'tokenReading';

function getGtag(): ((...args: unknown[]) => void) | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
}

function getReadingTokenFromPath(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/reading\/([^/?#]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : null;
}

function getRouteFromPath(): View {
  if (typeof window === 'undefined') return 'home';
  const path = window.location.pathname;
  if (getReadingTokenFromPath()) return 'tokenReading';
  if (path === '/daily') return 'daily';
  if (path === '/privacy') return 'privacy';
  if (path === '/discount') return 'discount';
  if (path === '/compatibility') return 'compatibility';
  if (path === '/discountpurchased') return 'discountPurchased';
  if (path === '/catalog' || path === '/products') return 'catalog';
  if (path === '/full-package-trial' || path === '/fullpackagetrial') return 'fullPackageTrial';
  return path === '/dashboard' ? 'dashboard' : 'home';
}

const trackSPAPageView = (path: string) => {
  const gtag = getGtag();
  if (typeof gtag === 'function') {
    gtag('config', 'AW-718364257', {
      page_path: path,
    });
  }
};

function App() {
  const { user, loading } = useAuth();
  const [view, setView] = useState<View>(getRouteFromPath);

  useEffect(() => {
    if (loading) return;

    const currentPath = window.location.pathname;

    if (user && currentPath === '/') {
      window.history.pushState(null, '', '/dashboard');
      setView('dashboard');
      trackSPAPageView('/dashboard');
    } else {
      setView(getRouteFromPath());
    }
  }, [user, loading]);

  useEffect(() => {
    const onPopState = () => {
      setView(getRouteFromPath());
      if (!loading) {
        trackSPAPageView(window.location.pathname);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [loading]);

  const navigate = (v: View) => {
    const path =
      v === 'home'
        ? '/'
        : v === 'discountPurchased'
          ? '/discountpurchased'
          : v === 'fullPackageTrial'
            ? '/full-package-trial'
            : `/${v}`;
    if (typeof window !== 'undefined' && window.history) {
      window.history.pushState(null, '', path);
    }
    setView(v);
    trackSPAPageView(path);
  };

  return (
    <>
      {loading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-midnight-950">
          <StarryBackground />
          <Loader2 className="w-8 h-8 animate-spin text-amber-300" />
        </div>
      )}

      {view === 'dashboard' && (
        <Dashboard
          onNavigateHome={() => navigate('home')}
          onNavigateToReading={(token) => {
            if (typeof window !== 'undefined' && window.history) {
              window.history.pushState(
                null,
                '',
                `/reading/${encodeURIComponent(token)}`,
              );
            }
            setView('tokenReading');
          }}
          onNavigateDaily={() => navigate('daily')}
          onNavigateCompatibility={() => navigate('compatibility')}
        />
      )}
      {view === 'daily' && (
        <DailyHoroscopePage
          onNavigateHome={() => navigate('home')}
          onNavigateDashboard={() => navigate('dashboard')}
        />
      )}
      {view === 'privacy' && <Privacy onNavigateHome={() => navigate('home')} />}
      {view === 'discount' && <Discount onNavigateHome={() => navigate('home')} />}
      {view === 'discountPurchased' && (
        <DiscountPurchased onNavigateDashboard={() => navigate('dashboard')} />
      )}
      {view === 'home' && (
        <Home onNavigateDashboard={() => navigate('dashboard')} />
      )}
      {view === 'catalog' && (
        <Catalog
          onNavigateHome={() => navigate('home')}
          onNavigateDashboard={() => navigate('dashboard')}
        />
      )}
      {view === 'compatibility' && (
        <CompatibilityExplorerPage
          onNavigateHome={() => navigate('home')}
          onNavigateDashboard={() => navigate('dashboard')}
        />
      )}
      {view === 'fullPackageTrial' && (
        <FullPackageTrial
          onNavigate={(path) => {
            if (typeof window !== 'undefined' && window.history) {
              window.history.pushState(null, '', path);
            }
            setView(getRouteFromPath());
            trackSPAPageView(path);
          }}
        />
      )}
      {view === 'tokenReading' && (
        <TokenReadingPage
          accessToken={getReadingTokenFromPath() ?? ''}
          onNavigateHome={() => navigate('home')}
          onNavigateDashboard={() => navigate('dashboard')}
        />
      )}
      <Analytics />
    </>
  );
}

export default App;
