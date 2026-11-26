import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Restaurant } from '../../types';
import { MOCK_RESTAURANTS } from '../../data/mockRestaurants';
import { ArrowDown } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

interface HeroSectionProps {
  onSearch?: (query: string) => void;
  onExplore: () => void;
  onOpenStudio?: () => void;
  onSelectRestaurant?: (restaurant: Restaurant) => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onExplore,
  onSelectRestaurant
}) => {
  const heroRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const videoWrapperRef = useRef<HTMLDivElement>(null);
  const headlineLine1Ref = useRef<HTMLParagraphElement>(null);
  const headlineLine2Ref = useRef<HTMLHeadingElement>(null);
  const sublineRef = useRef<HTMLParagraphElement>(null);
  const cardsRef = useRef<HTMLDivElement>(null);
  const card1Ref = useRef<HTMLDivElement>(null);
  const card2Ref = useRef<HTMLDivElement>(null);
  const card3Ref = useRef<HTMLDivElement>(null);

  // Viewport & device detection:
  // Mobile (< 768px or mobile devices): Pure static image, 0% video mounting.
  // Desktop (>= 768px non-mobile): Hero Video MP4 Autoplay.
  const [isDesktop, setIsDesktop] = React.useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
      return window.innerWidth >= 768 && !isMobileUA;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const checkIsDesktop = () => {
      const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
      const isWide = window.innerWidth >= 768;
      return isWide && !isMobileUA;
    };

    setIsDesktop(checkIsDesktop());

    const mediaQuery = window.matchMedia('(min-width: 768px)');
    const handleMediaChange = () => {
      setIsDesktop(checkIsDesktop());
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleMediaChange);
    } else {
      mediaQuery.addListener(handleMediaChange);
    }

    window.addEventListener('resize', handleMediaChange);
    window.addEventListener('orientationchange', handleMediaChange);

    return () => {
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener('change', handleMediaChange);
      } else {
        mediaQuery.removeListener(handleMediaChange);
      }
      window.removeEventListener('resize', handleMediaChange);
      window.removeEventListener('orientationchange', handleMediaChange);
    };
  }, []);

  // Map 3 approved venues from MOCK_RESTAURANTS for interactive modal click
  const theDeck = MOCK_RESTAURANTS.find((r) => r.id === 'res-the-deck');
  const blankLounge = MOCK_RESTAURANTS.find((r) => r.id === 'res-blank-lounge');
  const chidori = MOCK_RESTAURANTS.find((r) => r.id === 'res-chidori-bed');

  const handleCardClick = (res?: Restaurant) => {
    if (res && onSelectRestaurant) {
      onSelectRestaurant(res);
    } else {
      onExplore();
    }
  };

  // Desktop Video Autoplay & Stabilization (Only active on Desktop >= 768px)
  useEffect(() => {
    if (!isDesktop) return;

    const video = videoRef.current;
    if (!video) return;

    // 1. Force the physical HTML attributes and DOM properties directly for WebKit
    video.muted = true;
    video.defaultMuted = true;
    // @ts-ignore
    video.playsInline = true;
    video.setAttribute('muted', '');
    video.setAttribute('autoplay', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.setAttribute('x5-playsinline', '');

    const handlePlaying = () => {
      console.info('[HeroVideo] playing event detected. Desktop MP4 autoplay active.');
    };

    video.addEventListener('playing', handlePlaying);

    // 2. Programmatic playback attempt with graceful error handling
    const attemptPlay = () => {
      if (!video.paused) return;

      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise.catch((err: Error) => {
          console.warn(`[HeroVideo] Autoplay prevented (${err.name}: ${err.message}).`);
        });
      }
    };

    attemptPlay();
    video.addEventListener('loadedmetadata', attemptPlay, { once: true });
    video.addEventListener('canplay', attemptPlay, { once: true });

    // 3. Resume video when returning to the tab on Desktop
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && video.paused) {
        video.play().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('loadedmetadata', attemptPlay);
      video.removeEventListener('canplay', attemptPlay);
      try {
        video.pause();
      } catch (_) {}
    };
  }, [isDesktop]);

  useEffect(() => {
    const ctx = gsap.context(() => {
      // 1. Text Entrance Animation (Editorial Stagger Reveal for Option A)
      if (headlineLine1Ref.current && headlineLine2Ref.current) {
        gsap.fromTo(
          headlineLine1Ref.current,
          { y: 35, opacity: 0, letterSpacing: '0.06em' },
          { y: 0, opacity: 1, letterSpacing: '0.14em', duration: 1.0, ease: 'power3.out' }
        );
        gsap.fromTo(
          headlineLine2Ref.current,
          { y: 50, opacity: 0, filter: 'blur(4px)' },
          { y: 0, opacity: 1, filter: 'blur(0px)', duration: 1.2, delay: 0.15, ease: 'power3.out' }
        );
      }

      if (sublineRef.current) {
        gsap.fromTo(
          sublineRef.current,
          { y: 30, opacity: 0 },
          { y: 0, opacity: 1, duration: 1.0, delay: 0.4, ease: 'power2.out' }
        );
      }

      // 2. Video Zoom on Scroll (Gentle scrub scale on video wrapper from 1.0 to 1.12)
      if (videoWrapperRef.current && heroRef.current) {
        gsap.to(videoWrapperRef.current, {
          scale: 1.12,
          ease: 'none',
          scrollTrigger: {
            trigger: heroRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: 1.2
          }
        });
      }

      // 3. Overlapping Cards Parallax Scrub (Staggered parallax speeds only on desktop/tablet >= 640px)
      ScrollTrigger.matchMedia({
        '(min-width: 640px)': () => {
          if (card1Ref.current && card2Ref.current && card3Ref.current && heroRef.current) {
            const cardTimeline = gsap.timeline({
              scrollTrigger: {
                trigger: heroRef.current,
                start: 'center top',
                end: 'bottom top',
                scrub: 1
              }
            });

            cardTimeline
              .to(card1Ref.current, { y: -40, ease: 'none' }, 0)
              .to(card2Ref.current, { y: -75, ease: 'none' }, 0)
              .to(card3Ref.current, { y: -50, ease: 'none' }, 0);
          }
        }
      });
    }, heroRef);

    return () => {
      ctx.revert(); // Perfectly cleans up GSAP tweens and ScrollTriggers
    };
  }, []);

  return (
    <section
      ref={heroRef}
      className="relative min-h-[100svh] lg:min-h-[105vh] flex flex-col justify-between overflow-x-clip bg-obsidian pt-20 sm:pt-28 pb-12 sm:pb-16"
    >
      {/* Full-bleed Media Background with Live Zoom on Scroll */}
      <div
        ref={videoWrapperRef}
        className="absolute inset-0 z-0 overflow-hidden will-change-transform pointer-events-none"
      >
        {isDesktop ? (
          /* Desktop (>= 768px): Hero Video MP4 Autoplay */
          <video
            ref={videoRef}
            autoPlay
            loop
            muted
            playsInline
            // @ts-ignore
            webkit-playsinline=""
            // @ts-ignore
            x5-playsinline=""
            controls={false}
            controlsList="nodownload nofullscreen noremoteplayback"
            disablePictureInPicture
            disableRemotePlayback
            tabIndex={-1}
            aria-hidden="true"
            preload="auto"
            src="/media/video-2-toast.mp4"
            className="w-full h-full object-cover object-center pointer-events-none select-none transition-opacity duration-700 opacity-100"
            poster="https://assets.mixkit.co/videos/45727/45727-thumb-720-2.jpg"
          >
            {/* Mẫu 2 – Cụng ly bên bàn tiệc nhà hàng (Đã được phê duyệt) */}
            <source src="/media/video-2-toast.mp4" type="video/mp4" />
            <source src="https://assets.mixkit.co/videos/45727/45727-720.mp4" type="video/mp4" />
          </video>
        ) : (
          /* Mobile (< 768px): Pure Static Image (Zero Video Mounting, 100% immune to Fullscreen / PiP / Controls) */
          <img
            src="/media/video-2-toast-fallback.webp"
            alt="Không gian ẩm thực và ly rượu vang lãng mạn tại Sài Gòn"
            aria-hidden="true"
            loading="eager"
            decoding="async"
            className="w-full h-full object-cover object-[42%_center] pointer-events-none select-none"
          />
        )}

        {/* Chế độ Overlay Gradient Chân đã được phê duyệt */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/40 to-transparent pointer-events-none select-none"
        />
      </div>

      {/* Hero Content (Squarespace Minimalist • Editorial Typography) */}
      <div className="relative z-10 max-w-[1100px] mx-auto px-4 sm:px-6 text-center flex flex-col items-center my-auto pt-6 sm:pt-0">
        {/* Monumental Editorial Headline with Luxury Dual Typography (Phương án A) */}
        <div className="overflow-hidden mb-4 sm:mb-6 text-center max-w-4xl space-y-1 sm:space-y-2">
          {/* Dòng 1: Modern Sans-serif, thanh mảnh, hiện đại */}
          <p
            ref={headlineLine1Ref}
            className="font-jakarta font-light text-xl sm:text-3xl md:text-5xl lg:text-[46px] text-paper uppercase tracking-[0.08em] sm:tracking-[0.14em] leading-tight"
          >
            MỘT ĐIỂM HẸN.
          </p>

          {/* Dòng 2: Elegant Serif Italic nghệ thuật, lãng mạn */}
          <h1
            ref={headlineLine2Ref}
            className="font-playfair italic font-normal text-3xl sm:text-5xl md:text-7xl lg:text-[76px] text-paper tracking-tight leading-[1.1] sm:leading-[1.08]"
          >
            VẠN KHOẢNH KHẮC.
          </h1>
        </div>

        {/* Editorial Subline */}
        <p
          ref={sublineRef}
          className="text-xs sm:text-base md:text-lg text-paper/90 max-w-2xl font-light leading-relaxed mb-6 sm:mb-8 drop-shadow-sm px-2"
        >
          Khám phá những điểm hẹn hợp gu cả hai, từ nhà hàng, quán cà phê đến những hành trình đáng nhớ giữa lòng Sài Gòn.
        </p>

        {/* Ghost Button (0px sharp radius) */}
        <button
          onClick={() => {
            window.scrollTo({ top: window.innerHeight * 0.9, behavior: 'smooth' });
          }}
          className="btn-ghost-white cursor-pointer px-6 sm:px-8 py-3 sm:py-3.5 text-xs font-medium tracking-widest flex items-center gap-2 group transition-all"
        >
          <span>Cuộn Xuống Khám Phá</span>
          <ArrowDown className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
        </button>
      </div>

      {/* ======================================================== */}
      {/* 3 THẺ HÌNH ẢNH CHỒNG LỚP (OVERLAPPING CARDS PARALLAX) */}
      {/* Phân bổ đầy đủ chiều cao trên Desktop, không bị cắt nội dung chữ */}
      {/* ======================================================== */}
      <div
        ref={cardsRef}
        className="relative z-20 max-w-[1100px] mx-auto px-4 sm:px-6 w-full -mb-16 sm:mb-0"
      >
        <div className="flex sm:grid sm:grid-cols-3 gap-4 sm:gap-6 overflow-x-auto sm:overflow-visible snap-x snap-mandatory pb-4 sm:pb-0 scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
          {/* Card 1: The Deck Saigon (Thảo Điền • View Sông) */}
          <div
            ref={card1Ref}
            onClick={() => handleCardClick(theDeck)}
            className="w-[80vw] max-w-[320px] shrink-0 snap-center sm:w-auto bg-obsidian rounded-[8px] overflow-hidden border border-white/20 shadow-2xl group transition-all duration-300 hover:border-white cursor-pointer will-change-transform"
          >
            <div className="relative h-40 sm:h-44 overflow-hidden">
              <img
                src="/media/hero-card-1.jpg"
                alt="Không gian cà phê sân vườn ngoài trời tại TP.HCM"
                loading="eager"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                style={{ objectPosition: 'center 45%' }}
              />
              <div className="absolute top-3 left-3 bg-[#ff7a7a] text-obsidian text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[100px]">
                Thảo Điền • View Sông
              </div>
            </div>
            <div className="p-3.5 sm:p-4 bg-obsidian">
              <h4 className="font-display-clarkson text-sm sm:text-base text-paper tracking-tight mb-1 group-hover:text-white transition-colors">
                The Deck Saigon
              </h4>
              <p className="text-xs text-ash line-clamp-1">
                Bàn ăn ngoài trời ngắm hoàng hôn lãng mạn ven sông
              </p>
            </div>
          </div>

          {/* Card 2: Blank Lounge Landmark 81 (Bình Thạnh • Tầng 75) */}
          <div
            ref={card2Ref}
            onClick={() => handleCardClick(blankLounge)}
            className="w-[80vw] max-w-[320px] shrink-0 snap-center sm:w-auto bg-obsidian rounded-[8px] overflow-hidden border border-white/20 shadow-2xl group transition-all duration-300 hover:border-white sm:-translate-y-4 cursor-pointer will-change-transform"
          >
            <div className="relative h-40 sm:h-44 overflow-hidden">
              <img
                src="/media/hero-card-2.jpg"
                alt="Không gian nội thất cà phê hiện đại tại TP.HCM"
                loading="eager"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                style={{ objectPosition: 'center 45%' }}
              />
              <div className="absolute top-3 left-3 bg-paper text-obsidian text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[100px]">
                Bình Thạnh • Tầng 75
              </div>
            </div>
            <div className="p-3.5 sm:p-4 bg-obsidian">
              <h4 className="font-display-clarkson text-sm sm:text-base text-paper tracking-tight mb-1 group-hover:text-white transition-colors">
                Blank Lounge Landmark 81
              </h4>
              <p className="text-xs text-ash line-clamp-1">
                Toàn cảnh Sài Gòn rực rỡ ánh đèn đêm từ trên cao
              </p>
            </div>
          </div>

          {/* Card 3: Chidori Coffee in Bed (Quận 3 • Yên Tĩnh) */}
          <div
            ref={card3Ref}
            onClick={() => handleCardClick(chidori)}
            className="w-[80vw] max-w-[320px] shrink-0 snap-center sm:w-auto bg-obsidian rounded-[8px] overflow-hidden border border-white/20 shadow-2xl group transition-all duration-300 hover:border-white cursor-pointer will-change-transform"
          >
            <div className="relative h-40 sm:h-44 overflow-hidden">
              <img
                src="https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=800&q=80"
                alt="Chidori coffee in bed"
                loading="eager"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute top-3 left-3 bg-[#b5e7a0] text-obsidian text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[100px]">
                Quận 3 • Yên Tĩnh
              </div>
            </div>
            <div className="p-3.5 sm:p-4 bg-obsidian">
              <h4 className="font-display-clarkson text-sm sm:text-base text-paper tracking-tight mb-1 group-hover:text-white transition-colors">
                Chidori Coffee in Bed
              </h4>
              <p className="text-xs text-ash line-clamp-1">
                Kén gỗ riêng tư, nệm êm đọc sách và uống trà đào
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
