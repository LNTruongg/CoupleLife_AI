import React, { useState, useMemo, useEffect } from 'react';
import { useSmoothScroll } from './hooks/useSmoothScroll';
import { Navbar } from './components/common/Navbar';
import { Footer } from './components/common/Footer';
import { HeroSection } from './components/home/HeroSection';
import { CuratedDiningSection } from './components/home/CuratedDiningSection';
import { FeaturedGrid } from './components/home/FeaturedGrid';
import { ItineraryPlanner } from './components/itinerary/ItineraryPlanner';
import { RouteMapModal } from './components/itinerary/RouteMapModal';
import { HeroMotionDemo } from './components/demo/HeroMotionDemo';
import { AuthPage } from './components/auth/AuthPage';
import { ProfilePage } from './components/profile/ProfilePage';
import { LoveCornerPage } from './components/love-corner/LoveCornerPage';
import { MOCK_RESTAURANTS } from './data/mockRestaurants';
import { Restaurant, Itinerary } from './types';
import { ArrowRight } from 'lucide-react';

export function App() {
  // Kích hoạt smooth scroll điện ảnh Lenis
  useSmoothScroll();

  // Kiểm tra môi trường: Chỉ kích hoạt phòng thử nghiệm /demo trên localhost
  const isLocalEnvironment = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return (
      import.meta.env.DEV ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname.endsWith('.local')
    );
  }, []);

  // Route check độc lập cho phòng thử nghiệm /demo
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const isRequestingDemo =
      window.location.pathname.includes('/demo') ||
      window.location.search.includes('demo') ||
      window.location.hash.includes('demo');

    const isLocal =
      import.meta.env.DEV ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname.endsWith('.local');

    if (isRequestingDemo && !isLocal) {
      window.history.replaceState({}, '', '/');
      return false;
    }

    return isRequestingDemo && isLocal;
  });

  // Mode ban đầu cho trang Auth ('login' | 'register')
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');

  // Navigation State: 'home' | 'itinerary' | 'love-corner' | 'profile' | 'auth'
  // Hỗ trợ deep-link hash (#auth, #login, #register, #itinerary, #love-corner, #profile) & query param (?view=love-corner)
  const [currentView, setCurrentView] = useState<'home' | 'itinerary' | 'love-corner' | 'profile' | 'auth'>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const v = params.get('view')?.toLowerCase();

      // Nếu truy cập route cũ trắc nghiệm tính cách -> tự động điều hướng an toàn về home
      if (hash.includes('personality') || hash.includes('quiz') || v === 'personality' || v === 'quiz') {
        window.history.replaceState(null, '', window.location.pathname);
        return 'home';
      }

      if (hash.includes('love-corner') || hash.includes('tarot') || hash.includes('numerology') || v === 'love-corner' || v === 'tarot') {
        return 'love-corner';
      }
      if (hash.includes('profile') || v === 'profile') {
        return 'profile';
      }
      if (hash.includes('register') || params.get('mode') === 'register') {
        setAuthInitialMode('register');
        return 'auth';
      }
      if (hash.includes('auth') || hash.includes('login') || v === 'auth' || v === 'login') {
        return 'auth';
      }
      if (hash.includes('itinerary') || hash.includes('recommend') || v === 'itinerary' || v === 'recommendation') {
        return 'itinerary';
      }
    }
    return 'home';
  });

  // Đồng bộ hash URL khi chuyển view qua lại giữa Home, Itinerary, Love Corner, Profile, Auth
  const handleNavigate = (view: 'home' | 'itinerary' | 'love-corner' | 'profile' | 'auth') => {
    setCurrentView(view);
    if (view === 'profile') {
      window.location.hash = 'profile';
    } else if (view === 'auth') {
      window.location.hash = 'auth';
    } else if (view === 'itinerary') {
      window.location.hash = 'itinerary';
    } else if (view === 'love-corner') {
      window.location.hash = 'love-corner';
    } else {
      if (window.location.hash) {
        window.history.pushState(null, '', window.location.pathname + window.location.search);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Lắng nghe thay đổi hash / popstate để hỗ trợ back/forward của trình duyệt
  useEffect(() => {
    const handleHashOrPopState = () => {
      const hash = window.location.hash.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const v = params.get('view')?.toLowerCase();

      if (hash.includes('personality') || hash.includes('quiz') || v === 'personality' || v === 'quiz') {
        setCurrentView('home');
        window.history.replaceState(null, '', window.location.pathname);
      } else if (hash.includes('love-corner') || hash.includes('tarot') || hash.includes('numerology') || v === 'love-corner' || v === 'tarot') {
        setCurrentView('love-corner');
      } else if (hash.includes('profile') || v === 'profile') {
        setCurrentView('profile');
      } else if (hash.includes('register') || params.get('mode') === 'register') {
        setAuthInitialMode('register');
        setCurrentView('auth');
      } else if (hash.includes('auth') || hash.includes('login') || v === 'auth' || v === 'login') {
        setCurrentView('auth');
      } else if (hash.includes('itinerary') || hash.includes('recommend') || v === 'itinerary') {
        setCurrentView('itinerary');
      } else if (!hash || hash === '#' || hash === '#home') {
        setCurrentView('home');
      }
    };

    window.addEventListener('hashchange', handleHashOrPopState);
    window.addEventListener('popstate', handleHashOrPopState);
    return () => {
      window.removeEventListener('hashchange', handleHashOrPopState);
      window.removeEventListener('popstate', handleHashOrPopState);
    };
  }, []);

  // Modal States
  const [selectedItinerary, setSelectedItinerary] = useState<Itinerary | null>(null);
  const [restoredItinerarySnapshot, setRestoredItinerarySnapshot] = useState<any>(null);

  // Search Submit Handler from Hero -> chuyển thẳng sang Itinerary Planner
  const handleHeroSearch = () => {
    handleNavigate('itinerary');
  };

  // Nếu đang ở chế độ phòng thử nghiệm độc lập /demo
  if (isDemoMode) {
    return (
      <HeroMotionDemo
        onBackToMain={() => {
          setIsDemoMode(false);
          window.history.pushState({}, '', '/');
        }}
      />
    );
  }

  // Nếu đang ở trang Đăng Nhập / Đăng Ký (Frontend Only Luxury Editorial)
  if (currentView === 'auth') {
    return (
      <AuthPage
        initialMode={authInitialMode}
        onNavigateHome={() => handleNavigate('home')}
        onNavigateItinerary={() => handleNavigate('itinerary')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#FFF9F7] dark:bg-[#150F10] text-[#30282A] dark:text-[#FAF2F0] flex flex-col font-sans transition-colors duration-200">
      {/* Persistent Navigation Bar */}
      <Navbar
        currentView={currentView}
        onNavigate={handleNavigate}
        onOpenDemo={
          isLocalEnvironment
            ? () => {
              setIsDemoMode(true);
              window.history.pushState({}, '', '/demo');
            }
            : undefined
        }
      />

      {/* Main Content Area */}
      <main className="flex-1">
        {currentView === 'home' && (
          <>
            <HeroSection
              onSearch={handleHeroSearch}
              onExplore={() => handleNavigate('itinerary')}
              onOpenStudio={() => handleNavigate('itinerary')}
              onSelectRestaurant={() => handleNavigate('itinerary')}
            />

            {/* Section 2: White Canvas & Curated Dining */}
            <CuratedDiningSection
              onExplore={() => handleNavigate('itinerary')}
              onSelectRestaurant={() => handleNavigate('itinerary')}
            />

            {/* Featured Grid */}
            <FeaturedGrid
              restaurants={MOCK_RESTAURANTS}
              onSelectRestaurant={() => handleNavigate('itinerary')}
              onViewAll={() => handleNavigate('itinerary')}
            />

            {/* Quick Teaser to Itinerary Planner */}
            <section className="bg-gradient-to-b from-[#B84A4A] to-[#923636] py-16 sm:py-24 border-b border-white/10 text-center transition-colors">
              <div className="max-w-[800px] mx-auto px-4 sm:px-6">
                <span className="text-[11px] sm:text-xs uppercase tracking-[0.2em] text-[#F6EFE8]/80 font-medium block mb-2 sm:mb-3">
                  Buổi Tối Hẹn Hò Trọn Vẹn
                </span>
                <h2 className="font-jakarta font-normal text-xl sm:text-3xl lg:text-[42px] text-[#FFFDFC] tracking-[0.04em] uppercase leading-[1.32] max-w-3xl mx-auto mb-4 sm:mb-6">
                  TỰ ĐỘNG NỐI DÀI CẢM XÚC VỚI
                  <br />
                  LỊCH TRÌNH 3 CHẶNG
                </h2>
                <p className="text-xs sm:text-sm text-[#F6EFE8]/90 leading-relaxed mb-6 sm:mb-8 px-2 max-w-xl mx-auto">
                  Không còn loay hoay sau bữa ăn tối "giờ đi đâu tiếp". AI tự động lên kế hoạch từ quán ăn ngon đến cafe ngắm cảnh và quán cocktail bar lắng đọng.
                </p>
                <button
                  onClick={() => handleNavigate('itinerary')}
                  className="group bg-[#FFFDFC] hover:bg-[#F6EFE8] text-[#9E3C3C] hover:text-[#853030] text-xs font-semibold uppercase tracking-[0.15em] px-7 sm:px-9 py-3.5 sm:py-4 cursor-pointer inline-flex items-center gap-2.5 rounded-[6px] shadow-[0_4px_20px_rgba(0,0,0,0.15)] hover:shadow-[0_8px_30px_rgba(0,0,0,0.22)] hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-300"
                >
                  <span>Khám Phá Lộ Trình Hẹn Hò</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-300" />
                </button>
              </div>
            </section>
          </>
        )}

        {currentView === 'itinerary' && (
          <ItineraryPlanner
            restoredSnapshot={restoredItinerarySnapshot}
            onOpenRouteMap={(itin) => setSelectedItinerary(itin)}
            onNavigateAuth={() => handleNavigate('auth')}
          />
        )}

        {currentView === 'love-corner' && (
          <LoveCornerPage
            onNavigateHome={() => handleNavigate('home')}
            onNavigateItinerary={() => handleNavigate('itinerary')}
          />
        )}

        {currentView === 'profile' && (
          <ProfilePage
            onNavigateHome={() => handleNavigate('home')}
            onNavigateItinerary={() => handleNavigate('itinerary')}
            onNavigateAuth={() => handleNavigate('auth')}
            onReuseItinerary={(snapshot) => {
              setRestoredItinerarySnapshot(snapshot);
              handleNavigate('itinerary');
            }}
          />
        )}
      </main>

      {/* Modals */}
      <RouteMapModal
        itinerary={selectedItinerary}
        onClose={() => setSelectedItinerary(null)}
      />

      {/* Footer */}
      <Footer />
    </div>
  );
}

export default App;
