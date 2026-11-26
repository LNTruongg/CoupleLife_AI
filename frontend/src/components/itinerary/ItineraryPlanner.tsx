import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  MapPin,
  DollarSign,
  Sliders,
  Check,
  AlertCircle,
  Loader2,
  RefreshCw,
  ChevronDown,
  Clock,
  Navigation,
  ExternalLink,
  Compass,
  ArrowRight,
  ArrowLeft,
  ArrowUpDown,
  Send,
  Users,
  Store,
  Map as MapIcon,
  CreditCard,
  Bookmark,
  X,
  Bike,
  Car,
  Footprints,
  Heart,
  Coffee,
  Trees,
  Sparkles,
  ShoppingBag,
  Pen,
  Coins,
  Wallet,
  Calendar,
  Utensils,
  Camera
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getFavorites, addFavorite, removeFavorite } from '../../services/favoriteApi';
import { createSavedItinerary } from '../../services/itineraryApi';
import { Restaurant, Itinerary } from '../../types';
import { RestaurantCard } from '../recommendation/RestaurantCard';
import { MOCK_RESTAURANTS } from '../../data/mockRestaurants';
import {
  getRecommendations,
  generateItinerary,
  RecommendationRequest,
  ItineraryRequest,
  ItineraryData,
  ApiError
} from '../../services/recommendationApi';
import { calculateRoute, isValidRouteCoordinate } from '../../services/routingApi';
import { RoutingRequest, RoutingResult } from '../../services/routingTypes';
import { formatRouteDistance, formatRouteDuration } from '../../services/routingPresentation.ts';
import {
  createRoutePoiDiscoveryRequestKey,
  createRoutePoiDiscoveryRequest,
  RoutePoiDiscoveryController
} from '../../services/routePoiLifecycle';
import type { RoutePoiDiscoveryState } from '../../services/routePoiLifecycle';
import { LocationCombobox } from './LocationCombobox';
import {
  createSelectedTripLocation,
  createTripLocationFromInput,
  createTripLocationFromPlace,
  getLocationAccuracyInfo,
  getResolvedTripLocations,
  isResolvedTripLocation,
  swapTripLocationSelections,
  TripLocationSelection
} from './locationResolution';
import { ItineraryMap } from './ItineraryMap';
import { RoutePoiResults } from './RoutePoiResults';
import { RouteItineraryWorkflowContainer } from './RouteItineraryWorkflowContainer';
import {
  MultiWaypointRoutingController,
  type MultiWaypointRoutingState
} from '../../services/multiWaypointRoutingLifecycle.ts';
import type { RouteItineraryDraft } from '../../services/routeItinerary.ts';
import { HCM_LOCATIONS, LocationItem } from '../../data/hcmLocations';
import { ManualRouteMapView } from './ManualRouteMapView';

interface ItineraryPlannerProps {
  onOpenRouteMap?: (itinerary: Itinerary) => void;
  onSelectRestaurant?: (restaurant: Restaurant) => void;
  onNavigateAuth?: () => void;
  restoredSnapshot?: any;
}

const TRANSPORTATION_OPTIONS = [
  { id: 'motorbike', label: 'Xe máy' },
  { id: 'car', label: 'Ô tô' },
  { id: 'walking', label: 'Đi bộ' }
] as const;

const DATE_PREFERENCE_OPTIONS = [
  { id: 'Romantic', label: 'Lãng mạn', icon: Heart, bg: 'bg-[#FCE1E7]', text: 'text-[#AD2349]', border: 'border-[#F7B2C2]' },
  { id: 'Chill', label: 'Thư giãn', icon: Coffee, bg: 'bg-[#EAF5DF]', text: 'text-[#387C32]', border: 'border-[#C6E2B4]' },
  { id: 'Adventure', label: 'Khám phá', icon: Compass, bg: 'bg-[#E7F1FC]', text: 'text-[#246DB2]', border: 'border-[#B8D9F8]' },
  { id: 'Food', label: 'Ẩm thực', icon: Utensils, bg: 'bg-[#FFF0D9]', text: 'text-[#A76208]', border: 'border-[#FCE0B3]' },
  { id: 'Photography', label: 'Chụp ảnh', icon: Camera, bg: 'bg-[#F1E5F8]', text: 'text-[#7942B8]', border: 'border-[#DCBFF0]' },
  { id: 'Nature', label: 'Thiên nhiên', icon: Trees, bg: 'bg-[#E5F2DF]', text: 'text-[#246B32]', border: 'border-[#BEE0B5]' },
  { id: 'Quiet places', label: 'Yên tĩnh', icon: Sparkles, bg: 'bg-[#DFF3F5]', text: 'text-[#168A9A]', border: 'border-[#B0E3E8]' },
  { id: 'Shopping', label: 'Mua sắm', icon: ShoppingBag, bg: 'bg-[#E3F2FD]', text: 'text-[#1976D2]', border: 'border-[#BBDEFB]' },
] as const;

type RouteState =
  | { status: 'idle' }
  | { status: 'loading'; requestKey: string }
  | { status: 'success'; requestKey: string; result: RoutingResult }
  | { status: 'error'; requestKey?: string; message: string };

const LocationResolutionHint: React.FC<{
  selection: TripLocationSelection;
  isDestination?: boolean;
}> = ({ selection, isDestination = false }) => {
  if (selection.status === 'empty') {
    return null;
  }
  if (selection.status === 'unresolved') {
    return (
      <p role="status" className="mt-1 text-[11px] text-amber-700 font-medium">
        Vui lòng chọn một địa điểm từ danh sách gợi ý để có tọa độ lộ trình.
      </p>
    );
  }
  if (!isResolvedTripLocation(selection)) {
    return (
      <p role="status" className="mt-1 text-[11px] text-[#B83E4D] font-medium">
        Địa điểm này không có tọa độ hợp lệ. Vui lòng chọn địa điểm khác.
      </p>
    );
  }
  return null;
};

/* ========================================================================= */
/* ROMANTIC BLUSH WATERCOLOR & TRANSPORTATION DECORATIVE SVGS                */
/* ========================================================================= */

// Icon xe máy / xe tay ga nhìn ngang màu hồng đỏ (24-28px, rõ nét, đồng nhất)
const MotorbikeIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6 sm:w-7 sm:h-7' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M20 11.5a3.5 3.5 0 1 0 3.5 3.5 3.5 3.5 0 0 0-3.5-3.5zm0 5a1.5 1.5 0 1 1 1.5-1.5 1.5 1.5 0 0 1-1.5 1.5zM4 11.5a3.5 3.5 0 1 0 3.5 3.5 3.5 3.5 0 0 0-3.5-3.5zm0 5a1.5 1.5 0 1 1 1.5-1.5 1.5 1.5 0 0 1-1.5 1.5zM17.8 7.2l-2.4-2.4a1 1 0 0 0-.7-.3H12a1 1 0 0 0 0 2h2.3l1.8 1.8-3.4 3.4H8.4l-.8-2.4A2 2 0 0 0 5.7 8H4a1 1 0 0 0 0 2h1.7l1.7 5.1A3.5 3.5 0 0 0 4.5 17h.1a3.5 3.5 0 0 0 3.4-2.5h4.4l3.1-3.1 1.4 1.4A3.5 3.5 0 0 0 16 17a3.5 3.5 0 0 0 3.5 3.5 3.5 3.5 0 0 0 3.5-3.5 3.5 3.5 0 0 0-3.2-3.5l-2-6.3z" />
  </svg>
);

// Icon ô tô nhìn chính diện màu xanh dương (24-28px, rõ nét, đồng nhất)
const CarFrontIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6 sm:w-7 sm:h-7' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z" />
  </svg>
);

// Icon người đi bộ màu xanh lá (24-28px, rõ nét, đồng nhất)
const WalkingPersonIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6 sm:w-7 sm:h-7' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M13.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM9.8 8.9L7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7" />
  </svg>
);

// Bông hoa anh đào / hoa đào hồng 5 cánh tinh tế
const BlossomFlower: React.FC<{ cx: number; cy: number; scale?: number; rotation?: number }> = ({
  cx,
  cy,
  scale = 1,
  rotation = 0
}) => (
  <g transform={`translate(${cx}, ${cy}) rotate(${rotation}) scale(${scale})`}>
    {[0, 72, 144, 216, 288].map((angle, i) => (
      <path
        key={i}
        d="M0,0 C-9,-12 -11,-24 0,-30 C11,-24 9,-12 0,0"
        fill="url(#blossomBlushGrad)"
        transform={`rotate(${angle})`}
        stroke="#F48FB1"
        strokeWidth="0.5"
      />
    ))}
    <circle cx="0" cy="0" r="4" fill="#C2185B" />
    <circle cx="0" cy="0" r="1.8" fill="#880E4F" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((angle, j) => (
      <g key={j} transform={`rotate(${angle})`}>
        <line x1="0" y1="0" x2="0" y2="-8.5" stroke="#E91E63" strokeWidth="0.75" />
        <circle cx="0" cy="-8.5" r="1.2" fill="#FDD835" />
      </g>
    ))}
  </g>
);

// Cành hoa trang trí góc trên bên trái
const TopLeftBlossomBranch: React.FC = () => (
  <svg
    viewBox="0 0 240 180"
    className="absolute -top-1 -left-1 w-36 sm:w-48 md:w-56 h-auto pointer-events-none select-none z-0"
    fill="none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="branchGradTL" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#5D4037" />
        <stop offset="60%" stopColor="#795548" />
        <stop offset="100%" stopColor="#8D6E63" />
      </linearGradient>
      <linearGradient id="blossomBlushGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FFF5F7" />
        <stop offset="35%" stopColor="#FCE4EC" />
        <stop offset="80%" stopColor="#F48FB1" />
        <stop offset="100%" stopColor="#E91E63" />
      </linearGradient>
    </defs>
    <path
      d="M-5,10 Q50,45 105,48 T195,35 M55,46 Q80,82 110,95 M105,48 Q140,55 175,75 M35,35 Q40,65 52,78"
      stroke="url(#branchGradTL)"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path
      d="M105,48 Q130,25 155,20 M140,55 Q160,50 180,48"
      stroke="url(#branchGradTL)"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <BlossomFlower cx={50} cy={42} scale={0.7} rotation={-15} />
    <BlossomFlower cx={105} cy={46} scale={0.85} rotation={25} />
    <BlossomFlower cx={165} cy={35} scale={0.65} rotation={-35} />
    <BlossomFlower cx={110} cy={95} scale={0.6} rotation={45} />
    <BlossomFlower cx={175} cy={75} scale={0.55} rotation={10} />
    <circle cx="195" cy="35" r="3.5" fill="#EC407A" />
    <circle cx="155" cy="20" r="3" fill="#F06292" />
    <circle cx="52" cy="78" r="3" fill="#F06292" />
  </svg>
);

// Cành hoa trang trí góc dưới bên phải
const BottomRightBlossomBranch: React.FC = () => (
  <svg
    viewBox="0 0 240 180"
    className="absolute -bottom-1 -right-1 w-36 sm:w-52 md:w-64 h-auto pointer-events-none select-none z-0"
    fill="none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="branchGradBR" x1="100%" y1="100%" x2="0%" y2="0%">
        <stop offset="0%" stopColor="#5D4037" />
        <stop offset="60%" stopColor="#795548" />
        <stop offset="100%" stopColor="#8D6E63" />
      </linearGradient>
    </defs>
    <path
      d="M245,170 Q180,135 130,128 T45,145 M175,134 Q150,98 120,85 M130,128 Q95,120 60,102"
      stroke="url(#branchGradBR)"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path
      d="M130,128 Q105,150 80,158 M95,120 Q75,125 55,128"
      stroke="url(#branchGradBR)"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <BlossomFlower cx={190} cy={138} scale={0.7} rotation={15} />
    <BlossomFlower cx={130} cy={128} scale={0.9} rotation={-20} />
    <BlossomFlower cx={70} cy={145} scale={0.65} rotation={35} />
    <BlossomFlower cx={120} cy={85} scale={0.6} rotation={-45} />
    <BlossomFlower cx={60} cy={102} scale={0.55} rotation={-15} />
    <circle cx="45" cy="145" r="3.5" fill="#EC407A" />
    <circle cx="80" cy="158" r="3" fill="#F06292" />
    <circle cx="55" cy="128" r="3" fill="#F06292" />
  </svg>
);

// Họa tiết màu nước loang mềm mại ở đáy khung
const WatercolorBottomWaves: React.FC = () => (
  <svg
    viewBox="0 0 400 120"
    className="absolute bottom-0 left-0 w-64 sm:w-80 md:w-[420px] h-20 sm:h-28 pointer-events-none select-none z-0"
    fill="none"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="wcWash1" x1="0%" y1="100%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#F8BBD0" stopOpacity="0.4" />
        <stop offset="60%" stopColor="#FCE4EC" stopOpacity="0.25" />
        <stop offset="100%" stopColor="#FFF1F3" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="wcWash2" x1="0%" y1="100%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#F48FB1" stopOpacity="0.3" />
        <stop offset="50%" stopColor="#F8BBD0" stopOpacity="0.15" />
        <stop offset="100%" stopColor="#FFF1F3" stopOpacity="0" />
      </linearGradient>
    </defs>
    <path
      d="M0,120 L0,40 Q90,15 190,65 T400,30 L400,120 Z"
      fill="url(#wcWash1)"
    />
    <path
      d="M0,120 L0,70 Q110,40 220,85 T400,60 L400,120 Z"
      fill="url(#wcWash2)"
    />
  </svg>
);

// Cánh hoa nhỏ rơi lượn
const FloatingPetal: React.FC<{ rotation?: number; scale?: number }> = ({
  rotation = 0,
  scale = 1
}) => (
  <svg
    viewBox="0 0 24 32"
    className="w-full h-full"
    style={{ transform: `rotate(${rotation}deg) scale(${scale})` }}
    fill="none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="singlePetalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="45%" stopColor="#F8BBD0" />
        <stop offset="100%" stopColor="#EC407A" />
      </linearGradient>
    </defs>
    <path
      d="M12,28 C5,20 2,12 12,2 C22,12 19,20 12,28 Z"
      fill="url(#singlePetalGrad)"
      stroke="#F48FB1"
      strokeWidth="0.5"
    />
  </svg>
);

export const ItineraryPlanner: React.FC<ItineraryPlannerProps> = ({
  onSelectRestaurant,
  onNavigateAuth,
  restoredSnapshot
}) => {
  const [latestWorkflowSnapshot, setLatestWorkflowSnapshot] = useState<any>(null);
  // =========================================================================
  // VIEW MODE: 'explore' (Step 1 & 2) | 'manual_map' (Step 4) | 'ai_itinerary' (Step 3 & 4)
  // =========================================================================
  const [viewMode, setViewMode] = useState<'explore' | 'recommendations' | 'manual_map' | 'ai_itinerary'>('explore');

  // =========================================================================
  // STATE BƯỚC 1: HỒ SƠ HAI NGƯỜI & NGÂN SÁCH CHUNG
  // =========================================================================
  const defaultLocA = HCM_LOCATIONS.find((l) => l.id === 'district-q1') || HCM_LOCATIONS[0];
  const defaultLocB = HCM_LOCATIONS.find((l) => l.id === 'district-binh-thanh') || HCM_LOCATIONS[1];

  const [personA, setPersonA] = useState({
    name: '',
    location: defaultLocA as LocationItem,
    foodPriority: 50 // 50% Đồ ăn, 50% Không gian
  });

  const [personB, setPersonB] = useState({
    name: '',
    location: defaultLocB as LocationItem,
    foodPriority: 50 // 50% Đồ ăn, 50% Không gian
  });

  const [isAdvancedOpen, setIsAdvancedOpen] = useState<boolean>(false);
  const [isPartnerProfileOpen, setIsPartnerProfileOpen] = useState<boolean>(false);
  const [tripStartLocation, setTripStartLocation] = useState<TripLocationSelection>(() =>
    createSelectedTripLocation(defaultLocA)
  );
  const [tripDestination, setTripDestination] = useState<TripLocationSelection>(() =>
    createTripLocationFromInput('')
  );
  const [routeState, setRouteState] = useState<RouteState>({ status: 'idle' });
  const routeRequestRef = useRef<{ requestKey: string; controller: AbortController } | null>(null);
  const [routePoiState, setRoutePoiState] = useState<RoutePoiDiscoveryState>({ status: 'idle' });
  const [routePoiRetryVersion, setRoutePoiRetryVersion] = useState(0);
  const routePoiControllerRef = useRef<RoutePoiDiscoveryController | null>(null);
  if (!routePoiControllerRef.current) {
    routePoiControllerRef.current = new RoutePoiDiscoveryController(setRoutePoiState);
  }
  const [multiWaypointRoutingState, setMultiWaypointRoutingState] =
    useState<MultiWaypointRoutingState>({ status: 'idle' });
  const multiWaypointRoutingControllerRef = useRef<MultiWaypointRoutingController | null>(null);
  if (!multiWaypointRoutingControllerRef.current) {
    multiWaypointRoutingControllerRef.current = new MultiWaypointRoutingController(
      setMultiWaypointRoutingState
    );
  }
  const invalidateMultiWaypointRoute = useCallback(() => {
    multiWaypointRoutingControllerRef.current?.cancel();
  }, []);
  const [restoredSelectedStopIds, setRestoredSelectedStopIds] = useState<string[]>([]);
  const [restoredCustomVisitDurations, setRestoredCustomVisitDurations] = useState<Record<string, number>>({});
  const [planDate, setPlanDate] = useState(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });
  const [startTime, setStartTime] = useState('18:00');
  const [availableDuration, setAvailableDuration] = useState('3');
  const [transportationMode, setTransportationMode] = useState<'motorbike' | 'car' | 'walking'>('motorbike');
  const [datePreferences, setDatePreferences] = useState<string[]>([]);
  const [coupleBudget, setCoupleBudget] = useState<number>(800000);
  const [budgetInputStr, setBudgetInputStr] = useState<string>('800.000');
  const [budgetValidationError, setBudgetValidationError] = useState<string | null>(null);
  const [isRoutePoiSearchRequested, setIsRoutePoiSearchRequested] = useState<boolean>(false);

  const invalidateRoute = () => {
    routeRequestRef.current?.controller.abort();
    routeRequestRef.current = null;
    routePoiControllerRef.current?.cancel();
    invalidateMultiWaypointRoute();
    setIsRoutePoiSearchRequested(false);
    setRoutePoiState({ status: 'idle' });
    setRouteState({ status: 'idle' });
  };

  const updateTripStartLocation = (inputValue: string) => {
    invalidateRoute();
    setTripStartLocation(createTripLocationFromInput(inputValue));
  };

  const updateTripDestination = (inputValue: string) => {
    invalidateRoute();
    setTripDestination(createTripLocationFromInput(inputValue));
  };

  const selectTripStartLocation = (location: LocationItem) => {
    invalidateRoute();
    setTripStartLocation(createSelectedTripLocation(location));
  };

  const selectTripDestination = (location: LocationItem) => {
    invalidateRoute();
    setTripDestination(createSelectedTripLocation(location));
  };

  const toggleDatePreference = (preference: string) => {
    setDatePreferences((current) =>
      current.includes(preference)
        ? current.filter((item) => item !== preference)
        : [...current, preference]
    );
  };

  const handleBudgetInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value;
    const cleanDigits = rawValue.replace(/\D/g, '');

    if (cleanDigits === '') {
      setBudgetInputStr('');
      setCoupleBudget(0);
      setBudgetValidationError('Vui lòng nhập số tiền');
      return;
    }

    const parsed = parseInt(cleanDigits, 10);
    if (isNaN(parsed) || parsed < 0) {
      setBudgetValidationError('Số tiền không hợp lệ');
      return;
    }

    setBudgetInputStr(parsed.toLocaleString('vi-VN'));
    setCoupleBudget(parsed);

    if (parsed <= 0) {
      setBudgetValidationError('Ngân sách phải lớn hơn 0 đ');
    } else if (parsed > 100000000) {
      setBudgetValidationError('Ngân sách tối đa 100.000.000 đ');
    } else {
      setBudgetValidationError(null);
    }
  };

  const handleBudgetInputBlur = () => {
    if (!budgetInputStr.trim() || coupleBudget <= 0) {
      if (coupleBudget <= 0) {
        setBudgetValidationError('Ngân sách phải lớn hơn 0 đ');
      }
    } else {
      setBudgetInputStr(coupleBudget.toLocaleString('vi-VN'));
    }
  };

  const handleBudgetStep = (delta: number) => {
    const current = typeof coupleBudget === 'number' && !isNaN(coupleBudget) ? coupleBudget : 0;
    const nextVal = Math.max(0, current + delta);
    setCoupleBudget(nextVal);
    setBudgetInputStr(nextVal.toLocaleString('vi-VN'));
    if (nextVal <= 0) {
      setBudgetValidationError('Ngân sách phải lớn hơn 0 đ');
    } else if (nextVal > 100000000) {
      setBudgetValidationError('Ngân sách tối đa 100.000.000 đ');
    } else {
      setBudgetValidationError(null);
    }
  };

  // Mặc định ô mô tả sở thích để trống theo yêu cầu người dùng
  const [searchQuery, setSearchQuery] = useState<string>('');

  const routePoiRequest = useMemo(
    () => routeState.status === 'success' && isRoutePoiSearchRequested
      ? createRoutePoiDiscoveryRequest(
        routeState.result,
        tripStartLocation,
        tripDestination,
        datePreferences,
        searchQuery
      )
      : null,
    [routeState, tripStartLocation, tripDestination, datePreferences, searchQuery, isRoutePoiSearchRequested]
  );
  const routePoiRequestKey = useMemo(
    () => routeState.status === 'success' && routePoiRequest
      ? createRoutePoiDiscoveryRequestKey(routeState.requestKey, routePoiRequest)
      : null,
    [routeState, routePoiRequest]
  );
  const multiWaypointContextKey = useMemo(
    () => JSON.stringify([
      routeState.status === 'success' ? routeState.requestKey : routeState.status,
      routePoiRequestKey,
      routePoiRetryVersion,
      routePoiState.status,
      routePoiState.status === 'idle' ? null : routePoiState.requestKey
    ]),
    [routeState, routePoiRequestKey, routePoiRetryVersion, routePoiState]
  );
  const handleMultiWaypointDraftContextChange = useCallback(
    (draftId: string | null, contextKey: string) => {
      multiWaypointRoutingControllerRef.current?.invalidateIfContextChanged(
        draftId,
        contextKey
      );
    },
    []
  );
  const handleCalculateMultiWaypointRoute = useCallback(
    (draft: RouteItineraryDraft, contextKey: string) => {
      if (
        contextKey !== multiWaypointContextKey
        || draft.validation.status !== 'valid'
        || routeState.status !== 'success'
        || (routePoiState.status !== 'success' && routePoiState.status !== 'empty')
        || !routePoiRequestKey
      ) {
        return;
      }
      multiWaypointRoutingControllerRef.current?.start(draft, contextKey);
    },
    [multiWaypointContextKey, routeState, routePoiState, routePoiRequestKey]
  );

  useEffect(() => {
    invalidateMultiWaypointRoute();
    const controller = routePoiControllerRef.current;
    if (!controller) return;

    if (routeState.status !== 'success') {
      controller.cancel();
      setRoutePoiState({ status: 'idle' });
      return;
    }

    if (!routePoiRequest || !routePoiRequestKey) {
      controller.cancel();
      setRoutePoiState({ status: 'idle' });
      return;
    }

    setRoutePoiState({ status: 'idle' });
    const timeoutId = setTimeout(
      () => controller.start(routePoiRequestKey, routePoiRequest),
      250
    );
    return () => {
      clearTimeout(timeoutId);
      controller.cancel();
    };
  }, [
    routeState,
    routePoiRequest,
    routePoiRequestKey,
    routePoiRetryVersion,
    invalidateMultiWaypointRoute
  ]);

  useEffect(() => () => {
    routePoiControllerRef.current?.dispose();
    multiWaypointRoutingControllerRef.current?.dispose();
  }, []);

  // =========================================================================
  // STATE BƯỚC 2: KẾT QUẢ GỢI Ý & GIỎ CHỌN QUÁN (RESTAURANT SELECTION CART)
  // =========================================================================
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<Restaurant[]>([]);
  const [fairnessScore, setFairnessScore] = useState<number | null>(null);
  const hasRecommendationResults = hasSearched && recommendations.length > 0;
  const isRouteItineraryActive = routeState.status === 'success'
    && (routePoiState.status === 'success' || routePoiState.status === 'empty');
  const showRecommendationResults =
    (viewMode === 'recommendations' || viewMode === 'explore')
    && hasRecommendationResults
    && !isRouteItineraryActive;

  // Giỏ chọn quán tự do (Tối đa 3 quán)
  const [selectedCart, setSelectedCart] = useState<Restaurant[]>([]);
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState<boolean>(false);
  const [cartAlert, setCartAlert] = useState<string | null>(null);

  const resultsRef = useRef<HTMLDivElement | null>(null);
  const inputPanelRef = useRef<HTMLDivElement | null>(null);
  const [isTripInputOpen, setIsTripInputOpen] = useState(false);

  // =========================================================================
  // STATE BƯỚC 3: AI ITINERARY (1 CỐ ĐỊNH + 2 VỆ TINH)
  // =========================================================================
  const { isAuthenticated } = useAuth();
  const [userFavorites, setUserFavorites] = useState<Map<string, number>>(new Map());
  const [isSavingItinerary, setIsSavingItinerary] = useState(false);
  const [isItinerarySaved, setIsItinerarySaved] = useState(false);
  const [plannerToast, setPlannerToast] = useState<string | null>(null);

  const showPlannerToast = (msg: string) => {
    setPlannerToast(msg);
    setTimeout(() => setPlannerToast(null), 4000);
  };

  // Đồng bộ danh sách quán yêu thích khi đăng nhập
  useEffect(() => {
    if (isAuthenticated) {
      getFavorites()
        .then((favs) => {
          const map = new Map<string, number>();
          favs.forEach((f) => map.set(f.restaurant_id, f.id));
          setUserFavorites(map);
        })
        .catch(() => {});
    } else {
      setUserFavorites(new Map());
    }
  }, [isAuthenticated]);

  const handleToggleFavorite = async (restaurant: Restaurant, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isAuthenticated) {
      showPlannerToast('Vui lòng đăng nhập để lưu quán ăn yêu thích.');
      if (onNavigateAuth) {
        setTimeout(() => onNavigateAuth(), 1200);
      }
      return;
    }

    const existingId = userFavorites.get(restaurant.id);
    if (existingId) {
      try {
        await removeFavorite(existingId);
        setUserFavorites((prev) => {
          const next = new Map(prev);
          next.delete(restaurant.id);
          return next;
        });
        showPlannerToast(`Đã xóa "${restaurant.name}" khỏi danh sách yêu thích.`);
      } catch (err: any) {
        showPlannerToast(err.message || 'Không thể xóa quán yêu thích.');
      }
    } else {
      try {
        const fav = await addFavorite({
          restaurant_id: restaurant.id,
          restaurant_name: restaurant.name,
          district: restaurant.district,
          address: restaurant.address,
          category: restaurant.category,
          image_url: restaurant.image_url,
          price_min: restaurant.price_min,
          price_max: restaurant.price_max,
          community_stars: restaurant.community_stars || undefined
        });
        setUserFavorites((prev) => {
          const next = new Map(prev);
          next.set(restaurant.id, fav.id);
          return next;
        });
        showPlannerToast(`Đã thêm "${restaurant.name}" vào danh sách yêu thích!`);
      } catch (err: any) {
        showPlannerToast(err.message || 'Không thể lưu quán yêu thích.');
      }
    }
  };

  const [selectedAnchorRestaurant, setSelectedAnchorRestaurant] = useState<Restaurant | null>(null);
  const [itinerary, setItinerary] = useState<ItineraryData | null>(null);
  const [selectedMapStopOrder, setSelectedMapStopOrder] = useState<number | null>(1);
  const [isGeneratingItinerary, setIsGeneratingItinerary] = useState<boolean>(false);
  const [itineraryError, setItineraryError] = useState<string | null>(null);
  const [excludedSatelliteIds, setExcludedSatelliteIds] = useState<string[]>([]);

  const hasValidItinerary = Boolean(
    (routeState.status === 'success' && tripStartLocation && tripDestination) ||
    itinerary !== null
  );

  // Auto-resume save after user logs in
  useEffect(() => {
    if (
      isAuthenticated &&
      sessionStorage.getItem('couple_pending_save_itinerary') === 'true' &&
      hasValidItinerary &&
      !isSavingItinerary &&
      !isItinerarySaved
    ) {
      sessionStorage.removeItem('couple_pending_save_itinerary');
      handleSaveItinerary();
    }
  }, [isAuthenticated, hasValidItinerary, isSavingItinerary, isItinerarySaved]);

  // Reset saved status when trip parameters change
  useEffect(() => {
    setIsItinerarySaved(false);
  }, [tripStartLocation, tripDestination, datePreferences, coupleBudget, availableDuration, startTime]);

  // Restore snapshot when requested from ProfilePage (Reuse flow)
  useEffect(() => {
    if (!restoredSnapshot) return;
    try {
      if (restoredSnapshot.origin) {
        setTripStartLocation(restoredSnapshot.origin);
      }
      if (restoredSnapshot.destination) {
        setTripDestination(restoredSnapshot.destination);
      }
      if (restoredSnapshot.startTime) {
        setStartTime(restoredSnapshot.startTime);
      }
      if (restoredSnapshot.availableDuration) {
        setAvailableDuration(restoredSnapshot.availableDuration);
      }
      if (restoredSnapshot.coupleBudget) {
        setCoupleBudget(restoredSnapshot.coupleBudget);
      }
      if (restoredSnapshot.planDate) {
        setPlanDate(restoredSnapshot.planDate);
      }
      if (restoredSnapshot.transportationMode) {
        setTransportationMode(restoredSnapshot.transportationMode);
      }
      if (restoredSnapshot.datePreferences) {
        setDatePreferences(restoredSnapshot.datePreferences);
      }
      if (restoredSnapshot.searchQuery) {
        setSearchQuery(restoredSnapshot.searchQuery);
      }

      const originCoord = restoredSnapshot.origin?.selectedLocation
        ? { latitude: restoredSnapshot.origin.selectedLocation.latitude, longitude: restoredSnapshot.origin.selectedLocation.longitude }
        : restoredSnapshot.routeResult?.origin;
      const destCoord = restoredSnapshot.destination?.selectedLocation
        ? { latitude: restoredSnapshot.destination.selectedLocation.latitude, longitude: restoredSnapshot.destination.selectedLocation.longitude }
        : restoredSnapshot.routeResult?.destination;

      const computedRouteKey = originCoord && destCoord
        ? JSON.stringify([originCoord.latitude, originCoord.longitude, destCoord.latitude, destCoord.longitude])
        : 'restored-route-key';

      const initialStopIds: string[] = [];
      const initialDurations: Record<string, number> = {};
      if (restoredSnapshot.itineraryDraft?.stops && Array.isArray(restoredSnapshot.itineraryDraft.stops)) {
        restoredSnapshot.itineraryDraft.stops.forEach((s: any) => {
          if (s.stopType === 'poi' && s.selectionId) {
            initialStopIds.push(s.selectionId);
            if (s.visitDurationMinutes) {
              initialDurations[s.selectionId] = s.visitDurationMinutes;
            }
          }
        });
      }
      if (initialStopIds.length > 0) {
        setRestoredSelectedStopIds(initialStopIds);
        setRestoredCustomVisitDurations(initialDurations);
      }

      if (restoredSnapshot.routeResult) {
        setRouteState({
          status: 'success',
          requestKey: computedRouteKey,
          result: restoredSnapshot.routeResult
        });
        setIsRoutePoiSearchRequested(true);
      }
      if (restoredSnapshot.multiWaypointRoute) {
        setMultiWaypointRoutingState(restoredSnapshot.multiWaypointRoute);
      }
      if (restoredSnapshot.itinerary) {
        setItinerary(restoredSnapshot.itinerary);
      }
      setViewMode('explore');
      setTimeout(() => setIsItinerarySaved(true), 100);
      showPlannerToast('Đã khôi phục thành công lịch trình từ Hồ sơ cá nhân!');
    } catch {
      // ignore
    }
  }, [restoredSnapshot]);

  const handleSaveItinerary = async () => {
    if (!hasValidItinerary) {
      showPlannerToast('Chưa có lịch trình hợp lệ để lưu. Vui lòng thiết lập lộ trình trước.');
      return;
    }

    if (!isAuthenticated) {
      sessionStorage.setItem('couple_pending_save_itinerary', 'true');
      showPlannerToast('Vui lòng đăng nhập để lưu lịch trình vào tài khoản.');
      if (onNavigateAuth) {
        setTimeout(() => onNavigateAuth(), 600);
      }
      return;
    }

    if (isSavingItinerary) return;
    setIsSavingItinerary(true);

    try {
      const originName = tripStartLocation?.selectedLocation?.name || tripStartLocation?.inputValue || 'Điểm A';
      const destName = tripDestination?.selectedLocation?.name || tripDestination?.inputValue || 'Điểm B';
      const stopsCount = latestWorkflowSnapshot?.itineraryPlan?.timeline?.length
        || (latestWorkflowSnapshot?.itineraryDraft?.stops?.length ? latestWorkflowSnapshot.itineraryDraft.stops.length - 2 : 0)
        || itinerary?.total_stops
        || 0;

      const title = itinerary
        ? `Lịch trình hẹn hò ${itinerary.total_stops} chặng — ${selectedAnchorRestaurant?.name || 'Sài Gòn'}`
        : `Lịch trình ${originName} ➔ ${destName} (${stopsCount} điểm dừng)`;

      const distanceKm = latestWorkflowSnapshot?.itineraryPlan?.routeDistanceKm
        || (routeState.status === 'success' ? Number((routeState.result.distance_meters / 1000).toFixed(1)) : 0)
        || itinerary?.total_haversine_distance_km
        || 0;

      const costMin = latestWorkflowSnapshot?.itineraryPlan?.budget?.estimatedCostVnd
        || coupleBudget
        || itinerary?.total_cost_couple_min
        || undefined;

      const fullSnapshot = {
        schema_version: 1,
        origin: tripStartLocation,
        destination: tripDestination,
        planDate: planDate,
        startTime: latestWorkflowSnapshot?.startTime || startTime,
        availableDuration: availableDuration,
        coupleBudget: coupleBudget,
        transportationMode: transportationMode,
        datePreferences: datePreferences,
        searchQuery: searchQuery,
        routeResult: routeState.status === 'success' ? routeState.result : null,
        itineraryDraft: latestWorkflowSnapshot?.itineraryDraft || null,
        itineraryPlan: latestWorkflowSnapshot?.itineraryPlan || null,
        multiWaypointRoute: latestWorkflowSnapshot?.currentMultiWaypointState || null,
        mapRoutePresentation: latestWorkflowSnapshot?.mapRoutePresentation || null,
        conflictAnalysis: latestWorkflowSnapshot?.conflictAnalysis || null,
        aiRefinementResult: latestWorkflowSnapshot?.aiRefinementResult || null,
        googleMapsUrl: latestWorkflowSnapshot?.googleMapsUrl || null,
        itinerary: itinerary || null,
        savedAt: new Date().toISOString()
      };

      await createSavedItinerary({
        title,
        trip_date: planDate || itinerary?.date || new Date().toLocaleDateString('vi-VN'),
        start_time: latestWorkflowSnapshot?.startTime || startTime || itinerary?.start_time || '18:00',
        total_stops: stopsCount,
        total_cost_min: costMin,
        total_cost_max: costMin,
        total_distance_km: distanceKm,
        itinerary_data: fullSnapshot
      });

      setIsItinerarySaved(true);
      showPlannerToast('Đã lưu lịch trình thành công vào Hồ sơ cá nhân!');
    } catch (err: any) {
      showPlannerToast(err.message || 'Không thể lưu lịch trình.');
    } finally {
      setIsSavingItinerary(false);
    }
  };
  // =========================================================================
  // XỬ LÝ TÌM KIẾM QUÁN (BƯỚC 1 -> BƯỚC 2)
  // =========================================================================
  const handleStartRecommendation = async (useFallbackMock = false) => {
    if (!coupleBudget || isNaN(coupleBudget) || coupleBudget <= 0) {
      setErrorMessage('Vui lòng nhập ngân sách dự kiến hợp lệ cho cả hai bạn.');
      return;
    }

    if (coupleBudget < 20000) {
      setErrorMessage('Tổng ngân sách dự kiến cho cả hai tối thiểu là 20.000 VNĐ.');
      return;
    }

    if (coupleBudget > 100000000) {
      setErrorMessage('Tổng ngân sách dự kiến cho cả hai tối đa là 100.000.000 VNĐ.');
      return;
    }

    // A new search starts a new trip context. Do not leave the previous route
    // output active while replacement recommendations are loading.
    if (hasSearched) {
      setTripDestination(createTripLocationFromInput(''));
    }
    invalidateRoute();
    setErrorMessage(null);
    setIsLoading(true);

    const displayNameA = personA.name.trim() || 'Bạn A';
    const displayNameB = personB.name.trim() || 'Bạn B';

    const coordsA = {
      lat: personA.location.latitude,
      lng: personA.location.longitude
    };
    const coordsB = {
      lat: personB.location.latitude,
      lng: personB.location.longitude
    };

    const foodWeightA = personA.foodPriority / 100;
    const foodWeightB = personB.foodPriority / 100;
    const perPersonBudget = Math.round(coupleBudget / 2);

    // Development tự động kích hoạt Sandbox V1 (3.072 địa điểm)
    const isDev = Boolean(import.meta.env.DEV);

    // Xử lý query: Nếu người dùng nhập sở thích, gửi nguyên văn.
    // Nếu để trống, dùng query trung tính theo địa bàn xuất phát (không áp đặt gu lãng mạn chủ quan).
    const districtA = personA.location.district?.trim();
    const districtB = personB.location.district?.trim();
    let neutralDistrict = 'TP.HCM';
    if (districtA && districtB && districtA === districtB) {
      neutralDistrict = districtA;
    } else if (districtA && districtB) {
      neutralDistrict = `${districtA} và ${districtB}`;
    } else if (districtA || districtB) {
      neutralDistrict = districtA || districtB;
    }
    const effectiveQuery = searchQuery.trim() || `Quán ăn khu vực ${neutralDistrict}`;

    const requestPayload: RecommendationRequest = {
      query: effectiveQuery,
      person_a: {
        name: displayNameA,
        district: personA.location.district,
        latitude: coordsA.lat,
        longitude: coordsA.lng,
        budget_max: perPersonBudget,
        weights: {
          couple_score: 0.5,
          price_fit: 0.2,
          distance_km: 0.15,
          semantic_match: 0.15,
          personality_fit: foodWeightA
        }
      },
      person_b: {
        name: displayNameB,
        district: personB.location.district,
        latitude: coordsB.lat,
        longitude: coordsB.lng,
        budget_max: perPersonBudget,
        weights: {
          couple_score: 0.5,
          price_fit: 0.2,
          distance_km: 0.15,
          semantic_match: 0.15,
          personality_fit: foodWeightB
        }
      },
      limit: 10,
      use_llm: false,
      sandbox_v1: isDev
    };

    if (useFallbackMock) {
      setTimeout(() => {
        const enrichedMock = MOCK_RESTAURANTS.map((r, idx) => ({
          ...r,
          rank: idx + 1,
          person_a_name: displayNameA,
          person_b_name: displayNameB,
          person_a_score: r.food_score,
          person_b_score: r.date_score
        }));
        setRecommendations(enrichedMock);
        setFairnessScore(92);
        setHasSearched(true);
        setIsTripInputOpen(false);
        setViewMode(enrichedMock.length > 0 ? 'recommendations' : 'explore');
        setIsLoading(false);
        setTimeout(() => {
          resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 150);
      }, 600);
      return;
    }

    try {
      const response = await getRecommendations(requestPayload);
      setRecommendations(response.restaurants);
      setFairnessScore(
        response.querySummary?.fairness_score
          ? Math.round(response.querySummary.fairness_score * 100)
          : 90
      );
      setHasSearched(true);
      setIsTripInputOpen(false);
      setViewMode(response.restaurants.length > 0 ? 'recommendations' : 'explore');
      setIsLoading(false);

      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    } catch (err: unknown) {
      setIsLoading(false);
      const errMsg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể kết nối đến máy chủ AI. Vui lòng thử lại hoặc dùng dữ liệu mẫu.';
      setErrorMessage(errMsg);
    }
  };

  const handleSubmitPlannerRequest = () => {
    if (!searchQuery.trim() || isLoading) return;
    handleStartRecommendation(false);
  };

  const renderRequestBar = () => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handleSubmitPlannerRequest();
      }}
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] z-40 mx-auto flex h-20 max-w-3xl items-center gap-2 rounded-2xl border border-[#EBDAD7] bg-white/95 p-2.5 shadow-[0_12px_40px_rgba(77,31,34,0.2)] backdrop-blur-md sm:inset-x-6"
    >
      <label htmlFor="planner-request-input" className="sr-only">Request a change to your date plan</label>
      <textarea
        id="planner-request-input"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSubmitPlannerRequest();
          }
        }}
        rows={2}
        placeholder="Tell me what you'd like to change..."
        className="h-14 min-h-0 flex-1 resize-none rounded-xl border border-transparent bg-transparent px-3 py-2.5 text-sm text-[#30282A] placeholder-[#7A5E61]/60 focus:border-[#D9C2BD] focus:outline-none focus:ring-2 focus:ring-[#B83E4D]/15"
      />
      <button
        type="submit"
        disabled={!searchQuery.trim() || isLoading}
        aria-label="Send request"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#B83E4D] text-white transition-colors hover:bg-[#982E3D] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Send className="h-4 w-4" />
      </button>
    </form>
  );

  // =========================================================================
  // XỬ LÝ GIỎ LỰA CHỌN QUÁN (RESTAURANT SELECTION CART)
  // =========================================================================
  const handleToggleCart = (restaurant: Restaurant) => {
    setCartAlert(null);
    const exists = selectedCart.some((v) => v.id === restaurant.id);
    if (exists) {
      setSelectedCart(selectedCart.filter((v) => v.id !== restaurant.id));
    } else {
      if (selectedCart.length >= 3) {
        setCartAlert('Bạn chỉ có thể chọn tối đa 3 địa điểm cho một buổi hẹn.');
        setTimeout(() => setCartAlert(null), 4000);
        return;
      }
      setSelectedCart([...selectedCart, restaurant]);
    }
  };

  const handleRemoveFromCart = (restaurantId: string) => {
    setSelectedCart(selectedCart.filter((v) => v.id !== restaurantId));
  };

  // Đồng nhất 2 nút "Xem bản đồ" và "Xác nhận & Mở bản đồ"
  const handleConfirmAndOpenMap = () => {
    if (selectedCart.length === 0) return;
    setIsCartDrawerOpen(false);
    const destination = selectedCart[0];
    if (destination.latitude == null || destination.longitude == null) {
      setErrorMessage('The selected place does not have verified coordinates and cannot become destination B.');
      return;
    }
    invalidateRoute();
    setSelectedAnchorRestaurant(destination);
    setTripDestination(createTripLocationFromPlace(destination));
    setViewMode('recommendations');
    window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  };

  const requestRouteForSelectedLocations = () => {
    const resolvedLocations = getResolvedTripLocations(tripStartLocation, tripDestination);
    if (!resolvedLocations) {
      invalidateRoute();
      const msg = 'Vui lòng chọn cả Điểm xuất phát (Điểm A) và Điểm đến (Điểm B) từ danh sách gợi ý để tính toán lộ trình.';
      setRouteState({
        status: 'error',
        message: msg
      });
      setErrorMessage(msg);
      return;
    }

    const request: RoutingRequest = {
      origin: {
        latitude: resolvedLocations.origin.latitude,
        longitude: resolvedLocations.origin.longitude
      },
      destination: {
        latitude: resolvedLocations.destination.latitude,
        longitude: resolvedLocations.destination.longitude
      }
    };

    if (!isValidRouteCoordinate(request.origin) || !isValidRouteCoordinate(request.destination)) {
      invalidateRoute();
      const msg = 'Điểm xuất phát hoặc Điểm đến không có tọa độ hợp lệ.';
      setRouteState({
        status: 'error',
        message: msg
      });
      setErrorMessage(msg);
      return;
    }

    const requestKey = JSON.stringify([
      request.origin.latitude,
      request.origin.longitude,
      request.destination.latitude,
      request.destination.longitude
    ]);
    if (routeState.status === 'success' && routeState.requestKey === requestKey) return;
    if (routeRequestRef.current?.requestKey === requestKey) return;

    routePoiControllerRef.current?.cancel();
    invalidateMultiWaypointRoute();
    setRoutePoiState({ status: 'idle' });
    routeRequestRef.current?.controller.abort();
    const controller = new AbortController();
    routeRequestRef.current = { requestKey, controller };
    setRouteState({ status: 'loading', requestKey });
    setErrorMessage(null);

    void calculateRoute(request, controller.signal)
      .then((result) => {
        if (routeRequestRef.current?.controller !== controller) return;
        setRouteState({ status: 'success', requestKey, result });
        setErrorMessage(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || routeRequestRef.current?.controller !== controller) return;
        invalidateMultiWaypointRoute();
        const message = error instanceof Error
          ? error.message
          : 'Unable to calculate a road route.';
        setRouteState({ status: 'error', requestKey, message });
        setErrorMessage(message);
      })
      .finally(() => {
        if (routeRequestRef.current?.controller === controller) {
          routeRequestRef.current = null;
        }
      });
  };

  // Khi cả Điểm A và Điểm B đều đã được chọn, tự động tính toán lộ trình OSRM
  // để hiển thị thanh ước tính (Quãng đường & Thời gian di chuyển) ngay trong nhóm Lộ trình.
  useEffect(() => {
    if (!getResolvedTripLocations(tripStartLocation, tripDestination)) return;
    if (routeState.status === 'idle' || routeState.status === 'error') {
      requestRouteForSelectedLocations();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripStartLocation, tripDestination]);

  // =========================================================================
  // XỬ LÝ LẬP LỊCH TRÌNH TỰ ĐỘNG AI TỪ 1 QUÁN CỐ ĐỊNH (MODE B)
  // =========================================================================
  const handleGenerateAiItineraryFromAnchor = async (anchor: Restaurant, isRegenerate = false) => {
    setSelectedAnchorRestaurant(anchor);
    setIsGeneratingItinerary(true);
    setItineraryError(null);
    setViewMode('ai_itinerary');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    let currentExcludes = excludedSatelliteIds;
    if (isRegenerate && itinerary) {
      const currentSatelliteIds = itinerary.stops
        .filter((s) => !s.is_fixed)
        .map((s) => s.restaurant_id);
      currentExcludes = Array.from(new Set([...excludedSatelliteIds, ...currentSatelliteIds]));
      setExcludedSatelliteIds(currentExcludes);
    }

    const perPersonBudget = Math.round(coupleBudget / 2);
    const isDev = Boolean(import.meta.env.DEV);

    const districtA = personA.location.district?.trim();
    const neutralDistrict = districtA || 'TP.HCM';
    const effectiveItineraryQuery = searchQuery.trim() || `Lịch trình quán ăn khu vực ${neutralDistrict}`;

    const payload: ItineraryRequest = {
      fixed_restaurant_id: anchor.id,
      num_stops: 3,
      start_time: '18:00',
      total_budget_couple: coupleBudget,
      exclude_ids: currentExcludes,
      target_vibes: searchQuery.trim() ? [searchQuery.trim()] : [],
      query: effectiveItineraryQuery,
      person_a: {
        name: personA.name.trim() || 'Bạn A',
        district: personA.location.district,
        latitude: personA.location.latitude,
        longitude: personA.location.longitude,
        budget_max: perPersonBudget
      },
      person_b: {
        name: personB.name.trim() || 'Bạn B',
        district: personB.location.district,
        latitude: personB.location.latitude,
        longitude: personB.location.longitude,
        budget_max: perPersonBudget
      },
      sandbox_v1: isDev
    };

    requestRouteForSelectedLocations();

    try {
      const res = await generateItinerary(payload);
      setItinerary(res);
      setViewMode('ai_itinerary');
      setSelectedMapStopOrder(1);
      setIsGeneratingItinerary(false);
    } catch (err: unknown) {
      setIsGeneratingItinerary(false);
      const msg = err instanceof ApiError || err instanceof Error ? err.message : 'Không thể sinh lịch trình hẹn hò.';
      setItineraryError(msg);
      if (!itinerary) {
        setViewMode('explore');
      }
    }
  };

  const routeStatusNotice = (() => {
    if (routeState.status === 'idle') return null;
    if (routeState.status === 'loading') {
      return (
        <div role="status" className="mb-5 flex items-center gap-2 rounded-xl border border-[#EBDAD7] bg-white p-3 text-xs text-[#7A5E61]">
          <Loader2 className="h-4 w-4 animate-spin text-[#B83E4D]" />
          Calculating the road route...
        </div>
      );
    }
    if (routeState.status === 'success') {
      return (
        <div role="status" className="mb-5 rounded-xl border border-[#CDE5D8] bg-[#F2F8F5] p-3 text-xs text-[#1E5638]">
          OSRM driving estimate: {formatRouteDistance(routeState.result.distance_meters)} · {formatRouteDuration(routeState.result.duration_seconds)}
        </div>
      );
    }
    return (
      <div role="status" className="mb-5 flex items-start gap-2 rounded-xl border border-[#F4CBC6] bg-[#FDEEED] p-3 text-xs text-[#B83E4D]">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{routeState.message}</span>
      </div>
    );
  })();
  const hasResolvedRouteEndpoints = Boolean(getResolvedTripLocations(tripStartLocation, tripDestination));
  const isPreparingRoutePoiSearch = isRoutePoiSearchRequested && routeState.status === 'success' && routePoiState.status === 'idle';
  const routePoiActionLabel = routeState.status === 'loading'
    ? 'Calculating route...'
    : routePoiState.status === 'loading' || isPreparingRoutePoiSearch
      ? 'Searching along route...'
      : routeState.status === 'success' && routePoiState.status === 'error'
        ? 'Retry place search'
        : routeState.status === 'success' && (routePoiState.status === 'success' || routePoiState.status === 'empty')
          ? 'Refresh places'
          : routeState.status === 'error'
            ? 'Try route again'
            : 'Find places along this route';

  // =========================================================================
  // RENDER: VIEW MODE 'manual_map' (BƯỚC 4 MAP VIEW 1-3 QUÁN ĐÃ CHỌN)
  // =========================================================================
  if (viewMode === 'manual_map') {
    return (
      <div className="min-h-screen bg-[#FFF9F7] text-[#30282A] pt-24 sm:pt-28 pb-16 px-4 sm:px-6 max-w-[1280px] mx-auto">
        <ManualRouteMapView
          venues={selectedCart}
          onBackToSelection={() => {
            setViewMode(hasRecommendationResults ? 'recommendations' : 'explore');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onNavigateAuth={onNavigateAuth}
        />
      </div>
    );
  }

  // =========================================================================
  // RENDER: VIEW MODE 'ai_itinerary' (LỊCH TRÌNH AI 3 CHẶNG CÓ CỐ ĐỊNH QUÁN)
  // =========================================================================
  if (viewMode === 'ai_itinerary' && (itinerary !== null || isGeneratingItinerary)) {
    return (
      <div className="min-h-screen bg-[#FFF9F7] text-[#30282A] pt-24 sm:pt-28 pb-16 px-4 sm:px-6 max-w-[1240px] mx-auto">
        {/* Nút quay lại Explore */}
        <div className="mb-6 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setViewMode(hasRecommendationResults ? 'recommendations' : 'explore');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#7A5E61] hover:text-[#B83E4D] transition-colors py-2 px-3.5 rounded-xl border border-[#EBDAD7] bg-white cursor-pointer shadow-2xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại chọn quán</span>
          </button>

          <span className="text-[11px] font-mono text-[#7A5E61]">
            Lịch trình 3 chặng
          </span>
        </div>

        {errorMessage && (
          <div role="alert" className="mb-5 rounded-xl border border-[#F4CBC6] bg-[#FDEEED] p-4 text-xs text-[#B83E4D]">
            {errorMessage}
          </div>
        )}
        {routeStatusNotice}

        {/* Toast thông báo Lưu lịch trình / Quán */}
        {plannerToast && (
          <div className="mb-6 p-4 bg-[#F2F8F5] border border-[#CDE5D8] text-[#1E5638] rounded-xl text-xs flex items-center justify-between shadow-xs animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5">
              <Check className="w-4 h-4 text-[#1E5638] shrink-0" />
              <span>{plannerToast}</span>
            </div>
            <button
              onClick={() => setPlannerToast(null)}
              className="text-[#1E5638] hover:text-black cursor-pointer p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Loading state */}
        {isGeneratingItinerary && (
          <div className="bg-white border border-[#EBDAD7] rounded-[20px] p-10 text-center my-8 shadow-xs">
            <Loader2 className="w-8 h-8 animate-spin text-[#B83E4D] mx-auto mb-3" />
            <h3 className="font-playfair text-xl font-bold text-[#4D1F22] mb-1">
              Đang thiết kế lịch trình...
            </h3>
            <p className="text-xs text-[#7A5E61]">
              Quán chính "{selectedAnchorRestaurant?.name}" và gợi ý các điểm hẹn kế tiếp phù hợp.
            </p>
          </div>
        )}

        {/* Error state */}
        {itineraryError && (
          <div className="bg-[#FDEEED] border border-[#F4CBC6] rounded-xl p-4 mb-6 flex items-center justify-between gap-3 text-xs text-[#B83E4D]">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#B83E4D] shrink-0" />
              <span>{itineraryError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (selectedAnchorRestaurant) {
                  handleGenerateAiItineraryFromAnchor(selectedAnchorRestaurant, false);
                }
              }}
              className="bg-[#B83E4D] hover:bg-[#982E3D] text-white font-medium px-3 py-1.5 rounded-lg text-[11px] cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        )}

        {itinerary && (
          <section className="mb-5 rounded-2xl border border-[#EBDAD7] bg-white px-4 py-3 shadow-xs sm:px-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-5">
                <div className="col-span-2 min-w-0 lg:col-span-2">
                  <span className="block text-[9px] font-semibold uppercase tracking-wider text-[#7A5E61]">Route</span>
                  <p className="truncate text-xs font-medium text-[#4D1F22]" title={`${tripStartLocation.inputValue || 'Starting point'}${tripDestination.inputValue ? ` → ${tripDestination.inputValue}` : ''}`}>
                    {tripStartLocation.inputValue || 'Starting point'}{tripDestination.inputValue ? ` → ${tripDestination.inputValue}` : ''}
                  </p>
                </div>
                <div>
                  <span className="block text-[9px] font-semibold uppercase tracking-wider text-[#7A5E61]">Date & time</span>
                  <p className="text-xs font-medium text-[#4D1F22]">{planDate} · {itinerary.start_time}</p>
                </div>
                <div>
                  <span className="block text-[9px] font-semibold uppercase tracking-wider text-[#7A5E61]">Duration</span>
                  <p className="text-xs font-medium text-[#4D1F22]">
                    {availableDuration === 'full-day' ? 'Full day' : `${availableDuration} hours`}
                  </p>
                </div>
                <div>
                  <span className="block text-[9px] font-semibold uppercase tracking-wider text-[#7A5E61]">Budget · transport</span>
                  <p className="text-xs font-medium text-[#4D1F22]">
                    {coupleBudget.toLocaleString('vi-VN')} đ · {TRANSPORTATION_OPTIONS.find((option) => option.id === transportationMode)?.label}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewMode('explore');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="min-h-10 shrink-0 rounded-lg border border-[#EBDAD7] bg-[#FFF9F7] px-3 text-xs font-semibold text-[#B83E4D] transition-colors hover:border-[#B83E4D]"
              >
                Edit trip settings
              </button>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-[#7A5E61]">
              The current generator does not yet use the selected route, date, duration, or transportation settings.
            </p>
          </section>
        )}

        {/* Itinerary result display */}
        {itinerary && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#EBDAD7]">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-[#B83E4D] font-bold block mb-1">
                  LỊCH TRÌNH ĐÃ THIẾT KẾ
                </span>
                <h1 className="font-playfair text-2xl sm:text-3xl font-bold text-[#4D1F22] tracking-tight">
                  LỊCH TRÌNH HẸN HÒ TRỌN GÓI
                </h1>
                <p className="text-xs text-[#7A5E61] mt-1">
                  {itinerary.message}
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-mono font-bold bg-[#FDEEED] text-[#B83E4D] border border-[#F4CBC6]">
                  {itinerary.total_stops} CHẶNG • {itinerary.status === 'OPTIMIZED_2_STOPS' ? 'TỐI ƯU 2 CHẶNG' : 'TRỌN GÓI'}
                </span>
              </div>
            </div>

            {/* Danh sách các chặng */}
            <div className="space-y-4">
              {itinerary.stops.map((stop, sIdx) => {
                const isAnchor = stop.is_fixed;
                const isMapSelected = selectedMapStopOrder === stop.stop_order;
                return (
                  <div key={stop.stop_order} className="relative">
                    {sIdx > 0 && (
                      <div className="flex items-center gap-3 py-2 px-6">
                        <div className="w-0.5 h-6 bg-[#B83E4D]/30 mx-3" />
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono bg-white text-[#7A5E61] px-3 py-1 rounded-full border border-[#EBDAD7] shadow-2xs">
                          <Navigation className="w-3 h-3 text-[#B83E4D]" />
                          <span>
                            Di chuyển: {stop.haversine_distance_from_previous_km ?? 0} km • Đệm {stop.travel_buffer_minutes} phút
                          </span>
                        </div>
                      </div>
                    )}

                    <div
                      onClick={() => setSelectedMapStopOrder(stop.stop_order)}
                      className={`border rounded-[16px] p-5 sm:p-6 transition-all cursor-pointer ${isMapSelected
                          ? 'bg-[#FDEEED] border-[#B83E4D] ring-2 ring-[#B83E4D]/20 shadow-md'
                          : isAnchor
                            ? 'bg-white border-[#B83E4D]/40 hover:border-[#B83E4D] shadow-xs'
                            : 'bg-white border-[#EBDAD7] hover:border-[#D9C4C0] shadow-2xs'
                        }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center font-mono font-bold text-xs shrink-0 ${isAnchor
                                ? 'bg-[#B83E4D] text-white'
                                : 'bg-[#4D1F22] text-white'
                              }`}
                          >
                            {stop.stop_order}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                              <span
                                className={`text-[10px] uppercase font-mono tracking-wider font-bold px-2 py-0.5 rounded-full ${isAnchor
                                    ? 'bg-[#FDEEED] text-[#B83E4D] border border-[#F4CBC6]'
                                    : 'bg-[#F9EEEB] text-[#7A5E61] border border-[#EBDAD7]'
                                  }`}
                              >
                                {isAnchor ? 'QUÁN CHÍNH' : 'ĐIỂM TIẾP THEO'}
                              </span>
                              <span className="text-xs font-semibold text-[#7A5E61]">
                                {stop.role_title}
                              </span>
                              {isMapSelected && (
                                <span className="text-[10px] font-mono font-semibold bg-[#B83E4D] text-white px-2 py-0.5 rounded-full inline-flex items-center gap-1 shadow-2xs">
                                  <MapPin className="w-2.5 h-2.5" />
                                  Đang chọn trên bản đồ
                                </span>
                              )}
                            </div>
                            <h3 className="font-playfair text-lg sm:text-xl font-bold text-[#4D1F22]">
                              {stop.name}
                            </h3>
                            <p className="text-xs text-[#7A5E61] mt-0.5">
                              {stop.address ? `${stop.address}, ` : ''}{stop.district}
                              {stop.place_category && ` • ${stop.place_category}`}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                          <div className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#4D1F22] bg-[#F9EEEB] px-2.5 py-1 rounded-lg border border-[#EBDAD7]">
                            <Clock className="w-3.5 h-3.5 text-[#B83E4D]" />
                            <span>{stop.scheduled_start_time} - {stop.scheduled_end_time}</span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#EBDAD7] text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[#7A5E61] uppercase text-[10px]">Đánh giá:</span>
                          {stop.community_stars !== null && stop.community_stars !== undefined ? (
                            <span className="font-mono font-medium text-[#30282A] flex items-center gap-1">
                              <span className="text-[#D4A359]">★ {Number(stop.community_stars).toFixed(1)}/5</span>
                              {stop.review_count > 0 && (
                                <span className="text-[#7A5E61]">({stop.review_count} đánh giá)</span>
                              )}
                            </span>
                          ) : (
                            <span className="text-[#7A5E61] italic">Chưa có đánh giá</span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[#7A5E61] uppercase text-[10px]">Dự toán:</span>
                          {stop.is_price_available && stop.cost_couple_estimated ? (
                            <span className="font-mono font-bold text-[#B83E4D]">
                              ~{stop.cost_couple_estimated.toLocaleString('vi-VN')} đ (2 người)
                            </span>
                          ) : (
                            <span className="text-[#7A5E61] italic">Chưa rõ giá</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Map View */}
            <div className="mt-8">
              <ItineraryMap
                stops={itinerary.stops}
                selectedStopOrder={selectedMapStopOrder}
                onSelectStop={(order) => setSelectedMapStopOrder(order)}
                googleMapsUrl={itinerary.google_maps_full_route_url}
                disclaimer={itinerary.google_maps_disclaimer}
                height="420px"
              />
            </div>

            {/* Thao tác Lịch trình */}
            <div className="bg-white border border-[#EBDAD7] rounded-[20px] p-5 sm:p-6 space-y-4 shadow-xs">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedAnchorRestaurant) {
                        handleGenerateAiItineraryFromAnchor(selectedAnchorRestaurant, true);
                      }
                    }}
                    disabled={isGeneratingItinerary}
                    className="bg-white border border-[#B83E4D] text-[#B83E4D] hover:bg-[#FDEEED] text-xs font-semibold uppercase tracking-wider px-5 py-3 rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingItinerary ? 'animate-spin' : ''}`} />
                    <span>Đổi lịch trình khác</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveItinerary}
                    disabled={isSavingItinerary || isItinerarySaved}
                    className={`text-xs font-semibold uppercase tracking-wider px-5 py-3 rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                      isItinerarySaved
                        ? 'bg-[#F2F8F5] text-[#1E5638] border border-[#CDE5D8]'
                        : 'bg-[#B83E4D] hover:bg-[#982E3D] text-white shadow-xs'
                    }`}
                  >
                    {isSavingItinerary ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isItinerarySaved ? (
                      <Check className="w-3.5 h-3.5 text-[#1E5638]" />
                    ) : (
                      <Bookmark className="w-3.5 h-3.5" />
                    )}
                    <span>{isItinerarySaved ? '✓ Đã lưu lịch trình' : 'Lưu lịch trình'}</span>
                  </button>
                </div>

                <a
                  href={itinerary.google_maps_full_route_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[#D97732] hover:bg-[#BB5C22] active:scale-[0.98] text-white text-xs font-semibold uppercase tracking-wider px-5 py-3 rounded-xl shadow-[0_2px_12px_rgba(217,119,50,0.3)] hover:shadow-[0_4px_16px_rgba(217,119,50,0.4)] inline-flex items-center justify-center gap-2 cursor-pointer transition-all duration-200"
                >
                  <Navigation className="w-3.5 h-3.5 text-white" />
                  <span>Đường đi Google Maps</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-90" />
                </a>
              </div>
            </div>

          </div>
        )}
        {hasRecommendationResults && (
          <>
            {renderRequestBar()}
            <div aria-hidden="true" className="h-[9rem]" />
          </>
        )}
      </div>
    );
  }

  // =========================================================================
  // RENDER: VIEW MODE 'explore' (STEP 1 & STEP 2 VỚI RESTAURANT CART)
  // =========================================================================
  return (
    <section className="min-h-screen bg-[#FFF9F7] text-[#30282A] relative overflow-x-hidden">
      {/* ========================================================= */}
      {/* BACKGROUND DECORATIONS (Bóng hoa giấy & Hai biểu tượng kiến trúc Sài Gòn) */}
      {/* ========================================================= */}
      {/* Hoa giấy rực rỡ rủ từ góc trên bên trái */}
      <div
        className="absolute top-0 left-0 w-44 sm:w-60 lg:w-72 h-auto pointer-events-none opacity-95 z-0 select-none"
        aria-hidden="true"
      >
        <img
          src="/picture/sunlight-leaves.png"
          alt="Hoa giấy Sài Gòn"
          className="w-full h-auto drop-shadow-sm filter contrast-120 saturate-115"
        />
      </div>

      {/* Trang trí bên trái: Nhà thờ Đức Bà Sài Gòn cổ kính trong nắng ấm (ẩn mobile) */}
      <div
        className="fixed top-1/4 -left-6 lg:left-2 w-48 sm:w-56 lg:w-64 h-auto pointer-events-none opacity-80 hover:opacity-95 z-0 select-none transition-all duration-300 hidden md:block filter contrast-120 saturate-115 drop-shadow-md"
        aria-hidden="true"
      >
        <img
          src="/picture/saigon-deco-left.png"
          alt="Nhà thờ Đức Bà Sài Gòn"
          className="w-full h-auto"
        />
      </div>

      {/* Trang trí bên phải: Kiến trúc Chợ Bến Thành biểu tượng hoa giấy (ẩn mobile) */}
      <div
        className="fixed top-1/4 -right-6 lg:right-2 w-48 sm:w-56 lg:w-64 h-auto pointer-events-none opacity-80 hover:opacity-95 z-0 select-none transition-all duration-300 hidden md:block filter contrast-120 saturate-115 drop-shadow-md"
        aria-hidden="true"
      >
        <img
          src="/picture/saigon-deco-right.png"
          alt="Chợ Bến Thành"
          className="w-full h-auto"
        />
      </div>

      {/* ========================================================= */}
      {/* FLOATING SAVE ITINERARY BUTTON (Thay thế Giỏ quán)        */}
      {/* Mobile: ngay dưới nút menu ba gạch, sát mép phải          */}
      {/* Desktop: góc phải dưới thanh điều hướng                    */}
      {/* ========================================================= */}
      <aside
        aria-label="Lưu lịch trình chuyến đi"
        className="fixed top-[66px] sm:top-[74px] md:top-[80px] right-2.5 sm:right-4 md:right-8 z-40"
      >
        <button
          type="button"
          id="save-itinerary-button"
          onClick={handleSaveItinerary}
          disabled={!hasValidItinerary || isSavingItinerary}
          className={`group relative flex items-center gap-1.5 sm:gap-2 py-2 px-3 sm:py-2.5 sm:px-4 rounded-full shadow-lg backdrop-blur-md transition-all duration-300 select-none ${
            !hasValidItinerary
              ? 'bg-[#8B5CB5]/50 text-white/70 cursor-not-allowed shadow-none'
              : isItinerarySaved
              ? 'bg-[#75469F] text-white shadow-[0_4px_20px_rgba(117,70,159,0.35)] cursor-pointer active:scale-95'
              : 'bg-[#8B5CB5] hover:bg-[#75469F] text-white shadow-[0_4px_20px_rgba(139,92,181,0.35)] cursor-pointer active:scale-95'
          }`}
          title={
            !hasValidItinerary
              ? 'Vui lòng thiết lập lộ trình để lưu lịch trình'
              : isItinerarySaved
              ? 'Lịch trình đã được lưu vào Hồ sơ cá nhân'
              : 'Lưu lịch trình chuyến đi vào tài khoản'
          }
        >
          <div className="relative flex items-center justify-center">
            {isSavingItinerary ? (
              <Loader2 className="w-4 h-4 text-white animate-spin" />
            ) : isItinerarySaved ? (
              <Check className="w-4 h-4 text-white" />
            ) : (
              <Bookmark className="w-4 h-4 text-white transition-transform group-hover:scale-110" />
            )}
          </div>

          <span className="text-xs font-semibold font-sans tracking-wide text-white">
            {isSavingItinerary
              ? 'Đang lưu...'
              : isItinerarySaved
              ? 'Đã lưu lịch trình'
              : 'Lưu lịch trình'}
          </span>
        </button>
      </aside>

      {/* ========================================================= */}
      {/* HEADER SECTION (Warm Light Editorial)                     */}
      {/* ========================================================= */}
      <div className="pt-20 sm:pt-28 pb-8 sm:pb-10 border-b border-[#EBDAD7]/70 relative z-10 overflow-hidden">
        {/* HERO SAIGON SKYLINE BACKGROUND (Rõ nét, đậm chất Sài Gòn nhưng không làm rối chữ) */}
        <div
          className="absolute inset-0 w-full h-full pointer-events-none select-none z-0 overflow-hidden"
          aria-hidden="true"
        >
          <div
            className="w-full h-full bg-bottom bg-no-repeat bg-cover opacity-90 sm:opacity-95 filter contrast-125 saturate-120 brightness-102 transition-all duration-500"
            style={{
              backgroundImage: "url('/picture/saigon-hero-skyline.png')",
              maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.6) 0%, rgba(0,0,0,1) 35%, rgba(0,0,0,0.9) 70%, transparent 100%)',
              WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.6) 0%, rgba(0,0,0,1) 35%, rgba(0,0,0,0.9) 70%, transparent 100%)'
            }}
          />
        </div>

        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 relative z-10">
          {/* Toast thông báo lưu quán / lịch trình */}
          {plannerToast && (
            <div className="mb-6 p-4 bg-[#F2F8F5] border border-[#CDE5D8] text-[#1E5638] rounded-xl text-xs flex items-center justify-between shadow-xs animate-in fade-in duration-200">
              <div className="flex items-center gap-2.5">
                <Check className="w-4 h-4 text-[#1E5638] shrink-0" />
                <span>{plannerToast}</span>
              </div>
              <button
                onClick={() => setPlannerToast(null)}
                className="text-[#1E5638] hover:text-black cursor-pointer p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="text-center max-w-2xl mx-auto mb-6 sm:mb-7 relative">
            <div className="absolute -inset-x-8 -inset-y-4 bg-radial from-[#FFF9F7]/95 via-[#FFF9F7]/80 to-transparent blur-md -z-10 pointer-events-none" />
            <span className="text-[11px] font-mono uppercase tracking-[0.25em] text-[#B83E4D] block mb-2 font-bold relative z-10">
              TP. HỒ CHÍ MINH
            </span>

            <div className="flex items-center justify-center relative z-10">
              <h1 className="font-playfair text-3xl sm:text-5xl lg:text-6xl text-[#4D1F22] tracking-tight font-normal text-center">
                LỊCH TRÌNH HẸN HÒ
              </h1>
            </div>
          </div>

          {/* Dải 4 bước tiến trình trực quan sát ảnh mockup */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 max-w-2xl mx-auto pt-2">
            <div className="bg-[#FDEEED] text-[#B83E4D] border-2 border-[#E8A5A5] shadow-xs rounded-xl p-3 sm:p-4 text-center transition-all flex flex-col items-center justify-center">
              <div className="flex items-center gap-1.5 mb-1 text-[#B83E4D]">
                <Users className="w-4 h-4" />
                <span className="text-[10px] font-mono uppercase tracking-wider font-bold">PLAN YOUR DATE</span>
              </div>
              <span className="text-xs sm:text-sm font-semibold text-[#4D1F22]">Nhập thông tin</span>
            </div>

            <div
              className={`rounded-xl p-3 sm:p-4 text-center border transition-all flex flex-col items-center justify-center ${hasSearched
                  ? 'bg-[#FDEEED] text-[#B83E4D] border-2 border-[#E8A5A5] shadow-xs'
                  : 'bg-white text-[#7A5E61] border-[#EBDAD7] hover:border-[#D9C4C0]'
                }`}
            >
              <div className="flex items-center gap-1.5 mb-1">
                <Store className="w-4 h-4" />
                <span className="text-[10px] font-mono uppercase tracking-wider font-bold">MATCHING PLACES</span>
              </div>
              <span className="text-xs sm:text-sm font-semibold">Chọn Quán</span>
            </div>

            <div
              className={`hidden rounded-xl p-3 sm:p-4 text-center border transition-all flex flex-col items-center justify-center ${selectedCart.length > 0 || itinerary
                  ? 'bg-[#FDEEED] text-[#B83E4D] border-2 border-[#E8A5A5] shadow-xs'
                  : 'bg-white text-[#7A5E61] border-[#EBDAD7] hover:border-[#D9C4C0]'
                }`}
            >
              <div className="flex items-center gap-1.5 mb-1">
                <Navigation className="w-4 h-4" />
                <span className="text-[10px] font-mono uppercase tracking-wider font-bold">BƯỚC 3</span>
              </div>
              <span className="text-xs sm:text-sm font-semibold">Xem Lịch Trình</span>
            </div>

            <div
              className={`hidden rounded-xl p-3 sm:p-4 text-center border transition-all flex flex-col items-center justify-center ${selectedCart.length > 0
                  ? 'bg-[#FDEEED] text-[#B83E4D] border-2 border-[#E8A5A5] shadow-xs'
                  : 'bg-white text-[#7A5E61] border-[#EBDAD7] hover:border-[#D9C4C0]'
                }`}
            >
              <div className="flex items-center gap-1.5 mb-1">
                <MapIcon className="w-4 h-4" />
                <span className="text-[10px] font-mono uppercase tracking-wider font-bold">BƯỚC 4</span>
              </div>
              <span className="text-xs sm:text-sm font-semibold">Bản Đồ & Di Chuyển</span>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* MAIN CONTAINER: BƯỚC 1 FORM & BƯỚC 2 KẾT QUẢ              */}
      {/* ========================================================= */}
      <div className="py-10 sm:py-14 max-w-[1200px] mx-auto px-4 sm:px-6 relative z-10">
        {itinerary && !showRecommendationResults && (
          <div className="mb-5 flex flex-col gap-3 rounded-xl border border-[#EBDAD7] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-[#7A5E61]">
              Your current itinerary and chat are preserved while you edit these settings.
            </p>
            <div className="flex flex-wrap gap-2">
              {hasRecommendationResults && (
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('recommendations');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="min-h-10 shrink-0 rounded-lg border border-[#EBDAD7] bg-[#FFF9F7] px-3 text-xs font-semibold text-[#B83E4D] transition-colors hover:border-[#B83E4D]"
                >
                  Return to matching places
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setViewMode('ai_itinerary');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="min-h-10 shrink-0 rounded-lg border border-[#EBDAD7] bg-[#FFF9F7] px-3 text-xs font-semibold text-[#B83E4D] transition-colors hover:border-[#B83E4D]"
              >
                Return to current itinerary
              </button>
            </div>
          </div>
        )}

        {hasRecommendationResults && !showRecommendationResults && !itinerary && (
          <div className="mb-5 flex flex-col gap-3 rounded-xl border border-[#EBDAD7] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-[#7A5E61]">
              Your matching places and conversation are preserved while you edit these settings.
            </p>
            <button
              type="button"
              onClick={() => {
                setViewMode('recommendations');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="min-h-10 shrink-0 rounded-lg border border-[#EBDAD7] bg-[#FFF9F7] px-3 text-xs font-semibold text-[#B83E4D] transition-colors hover:border-[#B83E4D]"
            >
              Return to matching places
            </button>
          </div>
        )}

        {itineraryError && !itinerary && (
          <div className="mb-5 flex flex-col gap-3 rounded-xl border border-[#F4CBC6] bg-[#FDEEED] p-4 text-xs text-[#B83E4D] sm:flex-row sm:items-center sm:justify-between">
            <span>{itineraryError}</span>
            <button
              type="button"
              onClick={() => {
                if (selectedAnchorRestaurant) {
                  handleGenerateAiItineraryFromAnchor(selectedAnchorRestaurant);
                }
              }}
              className="self-start rounded-lg bg-[#B83E4D] px-3 py-2 font-semibold text-white sm:self-auto"
            >
              Retry itinerary
            </button>
          </div>
        )}

        {showRecommendationResults && (
          <section className="mb-6 rounded-2xl border border-[#EBDAD7] bg-white px-4 py-4 shadow-xs sm:px-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-5">
                <div className="col-span-2 min-w-0 lg:col-span-2">
                  <span className="block text-[9px] font-semibold uppercase tracking-wider text-[#7A5E61]">Route</span>
                  <p className="truncate text-xs font-medium text-[#4D1F22]" title={`${tripStartLocation.inputValue || 'Starting point'}${tripDestination.inputValue ? ` → ${tripDestination.inputValue}` : ''}`}>
                    {tripStartLocation.inputValue || 'Starting point'}{tripDestination.inputValue ? ` → ${tripDestination.inputValue}` : ''}
                  </p>
                </div>
                <div>
                  <span className="block text-[9px] font-semibold uppercase tracking-wider text-[#7A5E61]">Date & time</span>
                  <p className="text-xs font-medium text-[#4D1F22]">{planDate} · {startTime}</p>
                </div>
                <div>
                  <span className="block text-[9px] font-semibold uppercase tracking-wider text-[#7A5E61]">Duration</span>
                  <p className="text-xs font-medium text-[#4D1F22]">
                    {availableDuration === 'full-day' ? 'Full day' : `${availableDuration} hours`}
                  </p>
                </div>
                <div>
                  <span className="block text-[9px] font-semibold uppercase tracking-wider text-[#7A5E61]">Budget · transport</span>
                  <p className="text-xs font-medium text-[#4D1F22]">
                    {coupleBudget.toLocaleString('vi-VN')} đ · {TRANSPORTATION_OPTIONS.find((option) => option.id === transportationMode)?.label}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('explore')}
                className="min-h-10 shrink-0 rounded-lg border border-[#EBDAD7] bg-[#FFF9F7] px-3 text-xs font-semibold text-[#B83E4D] transition-colors hover:border-[#B83E4D]"
              >
                Edit trip settings
              </button>
            </div>
          </section>
        )}
        {showRecommendationResults && errorMessage && (
          <div role="alert" className="mb-5 rounded-xl border border-[#F4CBC6] bg-[#FDEEED] p-4 text-xs text-[#B83E4D]">
            {errorMessage}
          </div>
        )}

        {/* ======================================================= */}
        {/* BƯỚC 1: FORM NHẬP THÔNG TIN (THEO CHUẨN THIẾT KẾ MOCKUP) */}
        {/* ======================================================= */}
        {(isTripInputOpen || (!hasRecommendationResults && !isRouteItineraryActive)) && (
        <div
          ref={inputPanelRef}
          className="bg-gradient-to-br from-[#FFF1F3] via-[#FCE4EC] to-[#F8D7E3] dark:from-[#25171D] dark:via-[#1F1318] dark:to-[#2B1A20] border border-[#F3C6D1] dark:border-[#4A2E38] p-4 sm:p-6 md:p-8 rounded-[28px] shadow-[0_12px_40px_rgba(216,27,96,0.08)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.4)] mb-12 sm:mb-16 relative overflow-hidden transition-colors"
        >
          {/* Cành hoa màu hồng trang trí góc trên bên trái */}
          <TopLeftBlossomBranch />

          {/* Cành hoa màu hồng trang trí góc dưới bên phải */}
          <BottomRightBlossomBranch />

          {/* Họa tiết màu nước hồng mềm mại ở đáy khung */}
          <WatercolorBottomWaves />

          {/* Cánh hoa nhỏ rơi lượn hai bên */}
          <div className="absolute left-2 sm:left-4 top-[24%] pointer-events-none select-none z-0 w-4 h-6 opacity-85">
            <FloatingPetal rotation={15} scale={0.8} />
          </div>
          <div className="absolute left-5 sm:left-8 top-[36%] pointer-events-none select-none z-0 w-3.5 h-5 opacity-75">
            <FloatingPetal rotation={-40} scale={0.65} />
          </div>
          <div className="absolute right-3 sm:right-5 top-[46%] pointer-events-none select-none z-0 w-4 h-6 opacity-80">
            <FloatingPetal rotation={35} scale={0.8} />
          </div>
          <div className="absolute right-6 sm:right-9 top-[64%] pointer-events-none select-none z-0 w-3.5 h-5 opacity-70">
            <FloatingPetal rotation={-20} scale={0.65} />
          </div>
          <div className="absolute left-[24%] sm:left-[27%] bottom-4 sm:bottom-6 pointer-events-none select-none z-0 w-4 h-6 opacity-80">
            <FloatingPetal rotation={45} scale={0.75} />
          </div>

          {/* Header của Form card */}
          <div className="border-b border-[#F3C6D1]/70 dark:border-[#4A2E38] pb-4 mb-6 sm:mb-7 relative z-10">
            <span className="inline-flex items-center gap-1.5 bg-[#BF315B] text-white text-[11px] font-bold uppercase tracking-wider px-3.5 py-1 rounded-full mb-2.5 shadow-xs">
              <Calendar className="w-3.5 h-3.5" />
              LÊN LỊCH HẸN HÒ
            </span>
            <div className="flex items-center gap-2">
              <h2 className="font-playfair text-2xl sm:text-3xl md:text-[34px] text-[#4D1F22] dark:text-[#FADCE6] tracking-tight font-normal leading-tight">
                Lên kế hoạch hẹn hò
              </h2>
              <span className="text-[#E8A5A5] text-2xl select-none" aria-hidden="true">
                ♡
              </span>
            </div>
          </div>

          {/* Nhóm 1: Lộ trình của bạn */}
          <section className="mb-6 sm:mb-7 rounded-2xl border border-[#F3C6D1]/80 dark:border-[#4A2E38] bg-white/80 dark:bg-[#1C1417]/80 backdrop-blur-xs p-4 sm:p-5 relative z-20 shadow-2xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#FCE1E7] text-[#AD2349] flex items-center justify-center shrink-0 shadow-2xs">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-sans text-sm sm:text-base font-bold text-[#4D1F22]">Lộ trình của bạn</h3>
                  <p className="mt-0.5 text-xs text-[#7A5E61]">Chọn điểm bắt đầu và điểm đến để hệ thống gợi ý địa điểm phù hợp trên lộ trình.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  invalidateRoute();
                  const [nextStart, nextDestination] = swapTripLocationSelections(
                    tripStartLocation,
                    tripDestination
                  );
                  setTripStartLocation(nextStart);
                  setTripDestination(nextDestination);
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#E5D0CB] bg-white px-3 py-1.5 text-xs font-semibold text-[#7A5E61] transition-colors hover:border-[#B83E4D] hover:text-[#B83E4D] shadow-2xs cursor-pointer"
                aria-label="Hoán đổi điểm xuất phát và điểm đến"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                <span>Hoán đổi</span>
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <LocationCombobox
                  value={tripStartLocation.selectedLocation}
                  inputValue={tripStartLocation.inputValue}
                  onInputValueChange={updateTripStartLocation}
                  onChange={selectTripStartLocation}
                  partnerLabel="A"
                  label="Điểm xuất phát *"
                  placeholder="Chọn quận, địa danh xuất phát..."
                />
                <LocationResolutionHint selection={tripStartLocation} />
              </div>
              <div>
                <LocationCombobox
                  value={tripDestination.selectedLocation}
                  inputValue={tripDestination.inputValue}
                  onInputValueChange={updateTripDestination}
                  onChange={selectTripDestination}
                  partnerLabel="B"
                  label="Điểm đến *"
                  placeholder="Chọn quận, địa danh điểm đến..."
                />
                <LocationResolutionHint selection={tripDestination} isDestination />
              </div>
            </div>

            {/* Thanh ước tính lộ trình trực tiếp bên trong nhóm Lộ trình */}
            {routeState.status === 'loading' && (
              <div role="status" className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-white border border-[#E5D0CB] py-2.5 px-4 text-xs text-[#7A5E61]">
                <Loader2 className="h-4 w-4 animate-spin text-[#B83E4D]" />
                <span>Đang tính toán lộ trình đường đi...</span>
              </div>
            )}
            {routeState.status === 'success' && (
              <div role="status" className="mt-4 flex flex-wrap items-center justify-center gap-3 sm:gap-6 rounded-xl bg-gradient-to-r from-[#E5F2DF] via-[#F4FAF1] to-[#DFEDF9] py-2.5 px-4 text-xs font-medium border border-[#D5E8CE] shadow-2xs">
                <div className="flex items-center gap-2 text-[#246B32] font-semibold">
                  {transportationMode === 'car' ? (
                    <CarFrontIcon className="w-4 h-4 text-[#1976D2]" />
                  ) : transportationMode === 'walking' ? (
                    <WalkingPersonIcon className="w-4 h-4 text-[#2E7D32]" />
                  ) : (
                    <MotorbikeIcon className="w-4 h-4 text-[#D81B60]" />
                  )}
                  <span>Quãng đường dự kiến: {formatRouteDistance(routeState.result.distance_meters)}</span>
                </div>
                <span className="hidden sm:inline text-[#B5D4BF]">|</span>
                <div className="flex items-center gap-2 text-[#17649A] font-semibold">
                  <Clock className="w-4 h-4 text-[#17649A]" />
                  <span>Thời gian di chuyển: {formatRouteDuration(routeState.result.duration_seconds)}</span>
                </div>
              </div>
            )}
          </section>

          {/* Nhóm 2: Thời gian hẹn */}
          <section className="mb-6 sm:mb-7">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-7 h-7 rounded-lg bg-[#FCE1E7] text-[#AD2349] flex items-center justify-center shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <h3 className="font-sans text-sm font-bold text-[#4D1F22]">Thời gian hẹn</h3>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-[#7A5E61]">Ngày hẹn</span>
                <div className="relative flex items-center">
                  <input
                    type="date"
                    value={planDate}
                    onChange={(e) => setPlanDate(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-[#D9C2BD] bg-white px-3 text-sm text-[#30282A] focus:border-[#B83E4D] focus:outline-none focus:ring-2 focus:ring-[#B83E4D]/15 shadow-2xs"
                  />
                </div>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-[#7A5E61]">Giờ bắt đầu</span>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-[#D9C2BD] bg-white px-3 text-sm text-[#30282A] focus:border-[#B83E4D] focus:outline-none focus:ring-2 focus:ring-[#B83E4D]/15 shadow-2xs"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-[#7A5E61]">Thời lượng</span>
                <select
                  value={availableDuration}
                  onChange={(e) => setAvailableDuration(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-[#D9C2BD] bg-white px-3 text-sm text-[#30282A] focus:border-[#B83E4D] focus:outline-none focus:ring-2 focus:ring-[#B83E4D]/15 shadow-2xs cursor-pointer"
                >
                  <option value="2">2 giờ</option>
                  <option value="3">3 giờ</option>
                  <option value="4">4 giờ</option>
                  <option value="5">5 giờ</option>
                  <option value="6">6 giờ</option>
                  <option value="full-day">Cả ngày</option>
                </select>
              </label>
            </div>
          </section>

          {/* Nhóm 3: Ngân sách cho 2 người */}
          <div className="bg-[#FFF0D9] border border-[#FCE0B3] rounded-2xl p-4 sm:p-5 mb-6 sm:mb-7 relative z-10 shadow-[0_2px_10px_rgba(167,98,8,0.04)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-[#FDE7C4] text-[#A76208] flex items-center justify-center shrink-0 shadow-2xs">
                  <Wallet className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-sans font-bold text-sm sm:text-base text-[#4D1F22]">
                    Ngân sách cho 2 người
                  </h3>
                  <p className="text-xs text-[#7A5E61]">
                    Tổng ngân sách dự kiến cho ăn uống, hoạt động và di chuyển.
                  </p>
                </div>
              </div>

              {/* Ô tiền và nút tăng/giảm kèm decor đồng xu */}
              <div className="flex items-center gap-3 self-end sm:self-auto">
                <div className="hidden md:flex items-center text-[#D99A26]">
                  <Coins className="w-6 h-6 animate-pulse" />
                </div>
                <div className="flex flex-col items-end">
                  <div className="inline-flex items-center bg-white border border-[#D9C2BD] rounded-xl shadow-2xs overflow-hidden focus-within:border-[#B83E4D] focus-within:ring-2 focus-within:ring-[#B83E4D]/15 transition-all">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={budgetInputStr}
                      onChange={handleBudgetInputChange}
                      onFocus={(e) => e.target.select()}
                      onBlur={handleBudgetInputBlur}
                      className="w-28 sm:w-32 py-2 pl-3 pr-1 text-right font-mono font-bold text-base sm:text-lg text-[#B83E4D] bg-transparent focus:outline-none"
                      placeholder="0"
                      aria-label="Tổng ngân sách cho 2 người"
                    />
                    <span className="text-xs sm:text-sm font-semibold text-[#7A5E61] pr-2.5 select-none shrink-0 font-sans">
                      đ
                    </span>
                    <div className="w-[1px] h-6 bg-[#E5D0CB] shrink-0" />
                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        onClick={() => handleBudgetStep(-50000)}
                        disabled={coupleBudget <= 0}
                        className="w-8 sm:w-8.5 h-10 flex items-center justify-center text-xs text-[#7A5E61] hover:text-[#B83E4D] hover:bg-[#FDEEED] active:bg-[#F9D5D1] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer select-none"
                        title="Giảm 50.000đ"
                        aria-label="Giảm ngân sách 50.000đ"
                      >
                        ▼
                      </button>
                      <div className="w-[1px] h-6 bg-[#E5D0CB] shrink-0" />
                      <button
                        type="button"
                        onClick={() => handleBudgetStep(50000)}
                        className="w-8 sm:w-8.5 h-10 flex items-center justify-center text-xs text-[#7A5E61] hover:text-[#B83E4D] hover:bg-[#FDEEED] active:bg-[#F9D5D1] transition-colors cursor-pointer select-none"
                        title="Tăng 50.000đ"
                        aria-label="Tăng ngân sách 50.000đ"
                      >
                        ▲
                      </button>
                    </div>
                  </div>
                  {budgetValidationError && (
                    <p className="text-[11px] text-[#B83E4D] mt-1 font-medium">
                      {budgetValidationError}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Nhóm 4: Phương tiện di chuyển */}
          <section className="mb-6 sm:mb-7 relative z-10">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-7 h-7 rounded-lg bg-[#FCE1E7] dark:bg-[#3D1E28] text-[#BF315B] dark:text-[#F48FB1] flex items-center justify-center shrink-0">
                <CarFrontIcon className="w-4 h-4" />
              </div>
              <h3 className="font-sans text-sm font-bold text-[#4D1F22] dark:text-[#FADCE6]">Phương tiện di chuyển</h3>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {TRANSPORTATION_OPTIONS.map((mode) => {
                const isSelected = transportationMode === mode.id;
                const Icon = mode.id === 'motorbike' ? MotorbikeIcon : mode.id === 'car' ? CarFrontIcon : WalkingPersonIcon;

                const getModeTheme = () => {
                  if (mode.id === 'motorbike') {
                    return {
                      iconColor: 'text-[#D81B60]',
                      selectedClasses: 'border-2 border-[#E91E63] dark:border-[#F48FB1] bg-[#FCE4EC] dark:bg-[#3D1E28] text-[#C2185B] dark:text-[#F8BBD0] shadow-xs',
                      unselectedClasses: 'border border-[#DEC0CD] dark:border-[#4A2E38] bg-white/90 dark:bg-[#25171D] text-[#4D1F22] dark:text-[#FAF2F0] hover:border-[#E91E63]/60 hover:bg-[#FFF5F7] dark:hover:bg-[#2E1B24]'
                    };
                  }
                  if (mode.id === 'car') {
                    return {
                      iconColor: 'text-[#1976D2]',
                      selectedClasses: 'border-2 border-[#1976D2] dark:border-[#64B5F6] bg-[#E3F2FD] dark:bg-[#15283B] text-[#1565C0] dark:text-[#BBDEFB] shadow-xs',
                      unselectedClasses: 'border border-[#DEC0CD] dark:border-[#4A2E38] bg-white/90 dark:bg-[#25171D] text-[#4D1F22] dark:text-[#FAF2F0] hover:border-[#1976D2]/60 hover:bg-[#F0F7FF] dark:hover:bg-[#1C2C3E]'
                    };
                  }
                  return {
                    iconColor: 'text-[#2E7D32]',
                    selectedClasses: 'border-2 border-[#2E7D32] dark:border-[#81C784] bg-[#E8F5E9] dark:bg-[#1B3320] text-[#1B5E20] dark:text-[#C8E6C9] shadow-xs',
                    unselectedClasses: 'border border-[#DEC0CD] dark:border-[#4A2E38] bg-white/90 dark:bg-[#25171D] text-[#4D1F22] dark:text-[#FAF2F0] hover:border-[#2E7D32]/60 hover:bg-[#F2F9F3] dark:hover:bg-[#1A2E20]'
                  };
                };

                const theme = getModeTheme();

                return (
                  <button
                    key={mode.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setTransportationMode(mode.id)}
                    className={`min-h-12 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-2xs ${
                      isSelected ? theme.selectedClasses : theme.unselectedClasses
                    }`}
                  >
                    <Icon className={`w-6 h-6 sm:w-6.5 sm:h-6.5 shrink-0 ${theme.iconColor}`} />
                    <span>{mode.label}</span>
                    {isSelected && (
                      <span className="w-4 h-4 rounded-full bg-current text-white flex items-center justify-center text-[10px] shrink-0 font-bold">
                        ✓
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Nhóm 5: Phong cách hẹn hò */}
          <section className="mb-6 sm:mb-7">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-7 h-7 rounded-lg bg-[#FCE1E7] text-[#AD2349] flex items-center justify-center shrink-0">
                <Heart className="w-4 h-4" />
              </div>
              <h3 className="font-sans text-sm font-bold text-[#4D1F22]">Phong cách hẹn hò</h3>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {DATE_PREFERENCE_OPTIONS.map((opt) => {
                const isSelected = datePreferences.includes(opt.id);
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => toggleDatePreference(opt.id)}
                    className={`rounded-full px-3.5 py-2 text-xs font-medium transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-2xs ${
                      isSelected
                        ? `${opt.bg} ${opt.text} ${opt.border} border-2 font-bold scale-[1.02]`
                        : 'border border-[#E5D0CB] bg-white text-[#7A5E61] hover:border-[#AD2349]/40'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Nhóm 6: Yêu cầu thêm (không bắt buộc) */}
          <div className="mb-6 sm:mb-7">
            <div className="flex items-center gap-2.5 mb-2.5">
              <div className="w-7 h-7 rounded-lg bg-[#FCE1E7] text-[#AD2349] flex items-center justify-center shrink-0">
                <Pen className="w-4 h-4" />
              </div>
              <label htmlFor="date-plan-instructions" className="font-sans text-sm font-bold text-[#4D1F22]">
                Yêu cầu thêm (không bắt buộc)
              </label>
            </div>
            <textarea
              id="date-plan-instructions"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nhập mong muốn của bạn... Ví dụ: quán cà phê yên tĩnh, chụp ảnh đẹp, ăn tối lãng mạn,..."
              rows={4}
              className="w-full h-[130px] resize-y rounded-2xl border border-[#D9C2BD] bg-white px-4 py-3 text-sm leading-relaxed text-[#30282A] placeholder-[#7A5E61]/60 shadow-[0_2px_8px_rgba(77,31,34,0.04)] focus:border-[#B83E4D] focus:outline-none focus:ring-2 focus:ring-[#B83E4D]/15"
            />
          </div>

          {/* Nhóm 7: Hồ sơ cặp đôi (Accordion Lavender) */}
          <div className="mb-6 sm:mb-7 rounded-2xl border border-[#DCBFF0] bg-[#F1E5F8] overflow-hidden transition-all shadow-2xs">
            <button
              type="button"
              onClick={() => setIsPartnerProfileOpen(!isPartnerProfileOpen)}
              className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between text-left cursor-pointer hover:bg-[#ECE0F5] transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-white text-[#7942B8] flex items-center justify-center shrink-0 shadow-2xs">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-sans font-bold text-sm text-[#4D1F22]">Hồ sơ cặp đôi</h4>
                  <p className="text-xs text-[#7A5E61]">Giúp gợi ý địa điểm phù hợp hơn với hai bạn.</p>
                </div>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-[#7942B8] transition-transform duration-200 ${
                  isPartnerProfileOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {isPartnerProfileOpen && (
              <div className="p-4 sm:p-5 bg-white/70 border-t border-[#DCBFF0] grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-[#4D1F22]">
                    Họ tên của bạn (Bạn A)
                    <input
                      type="text"
                      value={personA.name}
                      onChange={(e) => setPersonA({ ...personA, name: e.target.value })}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-[#D9C2BD] bg-white px-3 text-sm font-normal text-[#30282A] focus:border-[#B83E4D] focus:outline-none focus:ring-2 focus:ring-[#B83E4D]/15"
                      placeholder="Nhập tên của bạn"
                    />
                  </label>
                  <LocationCombobox
                    value={personA.location}
                    onChange={(loc) => setPersonA({ ...personA, location: loc })}
                    partnerLabel="A"
                    label="Khu vực sống của Bạn A"
                    placeholder="Chọn quận huyện hoặc địa danh..."
                  />
                </div>
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-[#4D1F22]">
                    Họ tên người thương (Bạn B)
                    <input
                      type="text"
                      value={personB.name}
                      onChange={(e) => setPersonB({ ...personB, name: e.target.value })}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-[#D9C2BD] bg-white px-3 text-sm font-normal text-[#30282A] focus:border-[#B83E4D] focus:outline-none focus:ring-2 focus:ring-[#B83E4D]/15"
                      placeholder="Nhập tên người thương"
                    />
                  </label>
                  <LocationCombobox
                    value={personB.location}
                    onChange={(loc) => setPersonB({ ...personB, location: loc })}
                    partnerLabel="B"
                    label="Khu vực sống của Bạn B"
                    placeholder="Chọn quận huyện hoặc địa danh..."
                  />
                </div>
              </div>
            )}
          </div>

          {/* Nhóm 8: Cân bằng gợi ý (Accordion Teal) */}
          <div className="border border-[#B0E3E8] rounded-2xl mb-8 overflow-hidden bg-[#DFF3F5] relative z-10 shadow-2xs">
            <button
              type="button"
              onClick={() => setIsAdvancedOpen(!isAdvancedOpen)}
              className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between text-left cursor-pointer hover:bg-[#D7EFF2] transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-white text-[#168A9A] flex items-center justify-center shrink-0 shadow-2xs">
                  <Sliders className="w-4 h-4" />
                </div>
                <h4 className="font-sans font-bold text-sm text-[#4D1F22]">
                  Cân bằng gợi ý (Ẩm thực và không gian)
                </h4>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/80 text-[#168A9A] border border-[#B0E3E8]">
                  {isAdvancedOpen ? 'Thu gọn' : '50 / 50 – Cân bằng (mặc định)'}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#168A9A] transition-transform duration-200 ${
                    isAdvancedOpen ? 'rotate-180 text-[#168A9A]' : ''
                  }`}
                />
              </div>
            </button>

            {isAdvancedOpen && (
              <div className="p-4 sm:p-5 bg-white/80 border-t border-[#B0E3E8] grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#FAF4F2] border border-[#E5D0CB] rounded-xl p-3 text-xs shadow-2xs">
                  <div className="flex justify-between mb-1.5">
                    <span className="text-[#B83E4D] font-semibold">{personA.name.trim() || 'Bạn A'}:</span>
                    <span className="font-mono text-[#7A5E61]">{personA.foodPriority}% Đồ ăn</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="90"
                    step="5"
                    value={personA.foodPriority}
                    onChange={(e) => setPersonA({ ...personA, foodPriority: Number(e.target.value) })}
                    className="w-full accent-[#B83E4D] cursor-pointer"
                  />
                </div>

                <div className="bg-[#FAF4F2] border border-[#E5D0CB] rounded-xl p-3 text-xs shadow-2xs">
                  <div className="flex justify-between mb-1.5">
                    <span className="text-[#4D1F22] font-semibold">{personB.name.trim() || 'Bạn B'}:</span>
                    <span className="font-mono text-[#7A5E61]">{personB.foodPriority}% Đồ ăn</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="90"
                    step="5"
                    value={personB.foodPriority}
                    onChange={(e) => setPersonB({ ...personB, foodPriority: Number(e.target.value) })}
                    className="w-full accent-[#4D1F22] cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Lỗi nếu có */}
          {errorMessage && (
            <div role="alert" className="bg-[#FDEEED] border border-[#F4CBC6] rounded-xl p-4 mb-6 flex items-center gap-2 text-xs text-[#B83E4D] relative z-10">
              <AlertCircle className="w-4 h-4 text-[#B83E4D] shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Unified Main Discovery Button */}
          <div className="text-center pt-2 relative z-10">
            <button
              type="button"
              id="find-restaurants-submit-button"
              disabled={
                routeState.status === 'loading'
                || routePoiState.status === 'loading'
                || isPreparingRoutePoiSearch
              }
              onClick={() => {
                const resolvedLocations = getResolvedTripLocations(tripStartLocation, tripDestination);
                if (!resolvedLocations) {
                  invalidateRoute();
                  const msg = 'Vui lòng chọn cả Điểm xuất phát (Điểm A) và Điểm đến (Điểm B) từ danh sách gợi ý để tính toán lộ trình.';
                  setRouteState({
                    status: 'error',
                    message: msg
                  });
                  setErrorMessage(msg);
                  return;
                }
                setErrorMessage(null);
                setIsRoutePoiSearchRequested(true);
                setIsTripInputOpen(false);
                if (routeState.status === 'success') {
                  setRoutePoiRetryVersion((version) => version + 1);
                } else {
                  requestRouteForSelectedLocations();
                }
              }}
              className="w-full sm:w-auto min-w-[280px] bg-[#BF315B] hover:bg-[#982E3D] active:scale-[0.98] text-white text-xs sm:text-sm font-bold uppercase tracking-[0.16em] py-4 px-10 rounded-2xl shadow-[0_4px_24px_rgba(191,49,91,0.3)] hover:shadow-[0_8px_32px_rgba(191,49,91,0.4)] transition-all duration-300 cursor-pointer inline-flex items-center justify-center gap-2.5 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {routeState.status === 'loading' || routePoiState.status === 'loading' || isPreparingRoutePoiSearch ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Đang tìm địa điểm dọc lộ trình...</span>
                </>
              ) : (
                <>
                  <Compass className="w-4 h-4 text-white" />
                  <span>KHÁM PHÁ ĐỊA ĐIỂM</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </>
              )}
            </button>
          </div>
        </div>
        )}

        {/* ======================================================= */}
        {/* BƯỚC 2: DANH SÁCH QUÁN GỢI Ý & GIỎ CHỌN QUÁN            */}
        {/* ======================================================= */}
        <div ref={resultsRef} className="scroll-mt-24">
          {isLoading && (
            <div className="bg-white border border-[#EBDAD7] rounded-[20px] p-10 text-center my-8 shadow-xs">
              <Loader2 className="w-8 h-8 animate-spin text-[#B83E4D] mx-auto mb-3" />
              <h3 className="font-playfair text-xl text-[#4D1F22] font-bold mb-1">
                Đang tìm kiếm quán ăn phù hợp nhất...
              </h3>
              <p className="text-xs text-[#7A5E61]">
                Cân bằng vị trí giữa {personA.name.trim() || 'Bạn A'} ({personA.location.district}) và {personB.name.trim() || 'Bạn B'} ({personB.location.district}).
              </p>
            </div>
          )}

          {showRecommendationResults && hasSearched && !isLoading && (
            <div>
              {/* Alert nếu người dùng chọn quán thứ 4 */}
              {cartAlert && (
                <div className="bg-[#FFF9F7] border border-[#B83E4D] text-[#B83E4D] text-xs p-3.5 rounded-xl mb-6 flex items-center gap-2 animate-in fade-in duration-200 shadow-xs">
                  <AlertCircle className="w-4 h-4 text-[#B83E4D] shrink-0" />
                  <span>{cartAlert}</span>
                </div>
              )}

              {/* Thanh Header Bước 2 */}
              <div className="py-4 mb-6 border-b border-[#EBDAD7] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-playfair text-xl sm:text-2xl text-[#4D1F22] font-bold tracking-tight">
                    Matching places
                  </h2>
                </div>

                {/* Thao tác xem nhanh bản đồ các quán đã chọn */}
                <div className="flex items-center gap-2.5 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={handleConfirmAndOpenMap}
                    disabled={selectedCart.length === 0}
                    className="inline-flex items-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#B83E4D] hover:bg-[#982E3D] disabled:bg-[#EBDAD7] disabled:text-[#7A5E61] disabled:cursor-not-allowed text-white text-xs font-semibold uppercase tracking-wider transition-all duration-200 cursor-pointer shadow-xs"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Xem bản đồ {selectedCart.length > 0 ? `(${selectedCart.length})` : ''}</span>
                  </button>
                </div>
              </div>

              {/* Danh sách thẻ quán ăn */}
              {recommendations.length > 0 ? (
                <div className="flex flex-col gap-6">
                  {recommendations.map((restaurant, idx) => {
                    const inCart = selectedCart.some((v) => v.id === restaurant.id);
                    return (
                      <RestaurantCard
                        key={restaurant.id}
                        restaurant={restaurant}
                        rank={restaurant.rank || idx + 1}
                        personAName={personA.name.trim() || 'Bạn A'}
                        personBName={personB.name.trim() || 'Bạn B'}
                        isInCart={inCart}
                        onToggleCart={handleToggleCart}
                        onChooseAsAnchor={(res) => {
                          setSelectedAnchorRestaurant(res);
                          if (res.latitude == null || res.longitude == null) {
                            setErrorMessage('This place does not have verified coordinates and cannot be used as destination B.');
                            return;
                          }
                          invalidateRoute();
                          setTripDestination(createTripLocationFromPlace(res));
                          setViewMode('explore');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        isFavorite={userFavorites.has(restaurant.id)}
                        onToggleFavorite={handleToggleFavorite}
                      />
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white border border-[#EBDAD7] rounded-2xl p-8 text-center text-xs text-[#7A5E61]">
                  Không tìm thấy quán phù hợp. Vui lòng thử nới lỏng ngân sách hoặc thay đổi vị trí.
                </div>
              )}
            </div>
          )}
        </div>
        {routeState.status === 'success' && routePoiState.status !== 'idle' && (
          <RouteItineraryWorkflowContainer
            key={routeState.requestKey}
            route={routeState.result}
            routeRequestKey={routeState.requestKey}
            expectedDiscoveryRequestKey={routePoiRequestKey}
            origin={tripStartLocation}
            destination={tripDestination}
            state={routePoiState}
            multiWaypointRoutingState={multiWaypointRoutingState}
            multiWaypointContextKey={multiWaypointContextKey}
            initialStartTime={startTime}
            initialAvailableDurationHours={availableDuration === 'full-day' ? null : parseFloat(availableDuration) || 3}
            initialCoupleBudget={coupleBudget}
            initialSelectedStopIds={restoredSelectedStopIds}
            initialCustomVisitDurations={restoredCustomVisitDurations}
            planDate={planDate}
            transportationMode={transportationMode}
            datePreferences={datePreferences}
            planningNotes={searchQuery}
            onWorkflowSnapshotChange={setLatestWorkflowSnapshot}
            onRetry={() => setRoutePoiRetryVersion((version) => version + 1)}
            onInvalidateMultiWaypointRoute={invalidateMultiWaypointRoute}
            onMultiWaypointDraftContextChange={handleMultiWaypointDraftContextChange}
            onCalculateMultiWaypointRoute={handleCalculateMultiWaypointRoute}
            onEditTripSettings={() => {
              setIsTripInputOpen(true);
              setViewMode('recommendations');
              window.setTimeout(() => inputPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
            }}
          />
        )}
        {showRecommendationResults && (
          <>
            {renderRequestBar()}
            <div aria-hidden="true" className="h-[9rem]" />
          </>
        )}
      </div>
    </section>
  );
};
