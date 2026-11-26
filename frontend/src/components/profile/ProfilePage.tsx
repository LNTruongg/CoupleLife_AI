import React, { useState, useEffect, useCallback } from 'react';
import {
  User,
  Heart,
  Calendar,
  Edit3,
  X,
  Check,
  AlertCircle,
  MapPin,
  Compass,
  LogIn,
  LogOut,
  KeyRound,
  Trash2,
  Loader2,
  Shield,
  ExternalLink,
  ArrowRight,
  Utensils,
  Coffee,
  Gamepad2,
  Star,
  RotateCcw
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  updateProfile,
  changePassword
} from '../../services/profileApi';
import {
  getFavorites,
  removeFavorite,
  FavoriteRestaurantItem
} from '../../services/favoriteApi';
import {
  getSavedItineraries,
  getSavedItineraryDetail,
  updateSavedItinerary,
  deleteSavedItinerary,
  SavedItinerarySummary,
  SavedItineraryDetail
} from '../../services/itineraryApi';

interface ProfilePageProps {
  onNavigateHome: () => void;
  onNavigateItinerary: () => void;
  onNavigateAuth: () => void;
  onReuseItinerary?: (itineraryData: any) => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  onNavigateHome,
  onNavigateItinerary,
  onNavigateAuth,
  onReuseItinerary
}) => {
  const { user, isAuthenticated, logout, logoutAll, refreshProfile } = useAuth();

  // Active Tab
  const [activeTab, setActiveTab] = useState<'favorites' | 'itineraries' | 'security'>('favorites');

  // Favorites & Itineraries Data
  const [favorites, setFavorites] = useState<FavoriteRestaurantItem[]>([]);
  const [loadingFavorites, setLoadingFavorites] = useState<boolean>(false);
  const [itineraries, setItineraries] = useState<SavedItinerarySummary[]>([]);
  const [loadingItineraries, setLoadingItineraries] = useState<boolean>(false);
  const [selectedItineraryDetail, setSelectedItineraryDetail] = useState<SavedItineraryDetail | null>(null);
  const [loadingDetailId, setLoadingDetailId] = useState<string | number | null>(null);

  // Edit Profile Modal State
  const [isEditing, setIsEditing] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Change Password Modal State
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Feedback notifications
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4500);
  };

  // Tải danh sách quán yêu thích
  const fetchUserFavorites = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoadingFavorites(true);
    try {
      const items = await getFavorites();
      setFavorites(items);
    } catch {
      // Ignore or log error
    } finally {
      setLoadingFavorites(false);
    }
  }, [isAuthenticated]);

  // Tải danh sách lịch trình đã lưu
  const fetchUserItineraries = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoadingItineraries(true);
    try {
      const items = await getSavedItineraries();
      setItineraries(items);
    } catch {
      // Ignore or log error
    } finally {
      setLoadingItineraries(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchUserFavorites();
      fetchUserItineraries();
    }
  }, [isAuthenticated, fetchUserFavorites, fetchUserItineraries]);

  // Open Edit Profile Modal
  const handleOpenEdit = () => {
    if (!user) return;
    setEditDisplayName(user.displayName || user.fullName || '');
    setEditBio(user.bio || '');
    setEditPhone(user.phoneNumber || '');
    setErrorMessage(null);
    setIsEditing(true);
  };

  // Save Profile Changes
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDisplayName.trim()) {
      setErrorMessage('Tên hiển thị không được để trống.');
      return;
    }
    if (editDisplayName.trim().length > 50) {
      setErrorMessage('Tên hiển thị không được vượt quá 50 ký tự.');
      return;
    }
    if (editBio.trim().length > 200) {
      setErrorMessage('Giới thiệu ngắn không được vượt quá 200 ký tự.');
      return;
    }

    setIsSavingProfile(true);
    setErrorMessage(null);
    try {
      await updateProfile({
        displayName: editDisplayName.trim(),
        bio: editBio.trim(),
        phoneNumber: editPhone.trim() || undefined
      });
      await refreshProfile();
      setIsEditing(false);
      showToast('Đã cập nhật hồ sơ cá nhân thành công.');
    } catch (err: any) {
      setErrorMessage(err.message || 'Không thể cập nhật hồ sơ.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Change Password Form
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!oldPassword) {
      setPasswordError('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (!newPassword || newPassword.length < 8) {
      setPasswordError('Mật khẩu mới phải có ít nhất 8 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Xác nhận mật khẩu mới không trùng khớp.');
      return;
    }

    setIsChangingPassword(true);
    try {
      const msg = await changePassword({
        oldPassword,
        newPassword,
        confirmPassword
      });
      setPasswordSuccess(msg || 'Đổi mật khẩu thành công.');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setIsChangePasswordOpen(false);
        setPasswordSuccess(null);
      }, 1500);
    } catch (err: any) {
      setPasswordError(err.message || 'Tính năng đổi mật khẩu chưa được API backend hỗ trợ.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  // Remove Favorite
  const handleRemoveFavorite = async (id: number) => {
    try {
      await removeFavorite(id);
      setFavorites((prev) => prev.filter((f) => f.id !== id));
      showToast('Đã xóa địa điểm khỏi danh sách yêu thích.');
    } catch (err: any) {
      setErrorMessage(err.message || 'Không thể xóa địa điểm yêu thích.');
    }
  };

  // Delete Saved Itinerary
  const handleDeleteItinerary = async (id: string | number) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa lịch trình đã lưu này không? Thao tác này không thể hoàn tác.')) {
      return;
    }
    try {
      await deleteSavedItinerary(id);
      setItineraries((prev) => prev.filter((it) => it.id !== id));
      if (selectedItineraryDetail?.id === id) {
        setSelectedItineraryDetail(null);
      }
      showToast('Đã xóa lịch trình đã lưu.');
    } catch (err: any) {
      setErrorMessage(err.message || 'Không thể xóa lịch trình.');
    }
  };

  // View Saved Itinerary Detail
  const handleViewItineraryDetail = async (id: string | number) => {
    setLoadingDetailId(id);
    try {
      const detail = await getSavedItineraryDetail(id);
      setSelectedItineraryDetail(detail);
    } catch (err: any) {
      setErrorMessage(err.message || 'Không thể xem chi tiết lịch trình.');
    } finally {
      setLoadingDetailId(null);
    }
  };

  // Reuse Itinerary (Chuyển sang trang Lên lịch trình và khôi phục toàn bộ snapshot)
  const handleReuseItinerary = async (itineraryOrId: SavedItineraryDetail | number | string) => {
    try {
      let detail: SavedItineraryDetail;
      if (typeof itineraryOrId === 'object' && itineraryOrId.itinerary_data) {
        detail = itineraryOrId;
      } else {
        detail = await getSavedItineraryDetail(itineraryOrId as number | string);
      }
      if (detail?.itinerary_data && onReuseItinerary) {
        onReuseItinerary(detail.itinerary_data);
      } else {
        onNavigateItinerary();
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Không thể khôi phục lịch trình để sử dụng lại.');
    }
  };

  // Edit Itinerary Title
  const handleEditItineraryTitle = async (id: number | string, currentTitle: string) => {
    const newTitle = window.prompt('Nhập tên mới cho lịch trình:', currentTitle);
    if (!newTitle || !newTitle.trim() || newTitle.trim() === currentTitle) {
      return;
    }
    try {
      const updated = await updateSavedItinerary(id, { title: newTitle.trim() });
      setItineraries((prev) =>
        prev.map((item) => (item.id === id ? { ...item, title: updated.title } : item))
      );
      if (selectedItineraryDetail?.id === id) {
        setSelectedItineraryDetail((prev) => (prev ? { ...prev, title: updated.title } : null));
      }
      showToast('Đã cập nhật tên lịch trình thành công.');
    } catch (err: any) {
      setErrorMessage(err.message || 'Không thể cập nhật tên lịch trình.');
    }
  };

  // Logout Handlers
  const handleLogoutCurrent = async () => {
    await logout();
    onNavigateHome();
  };

  const handleLogoutAllDevices = async () => {
    if (window.confirm('Bạn có chắc chắn muốn đăng xuất khỏi tất cả các thiết bị không?')) {
      await logoutAll();
      onNavigateHome();
    }
  };

  const displayName = user?.displayName || user?.fullName || 'Khách Quý';
  const customBio = user?.bio?.trim();

  return (
    <div className="w-full min-h-[calc(100vh-80px)] bg-[#FAF7F2] dark:bg-[#150F10] text-[#2D2321] dark:text-[#FAF2F0] pt-20 sm:pt-24 pb-16 selection:bg-[#B83E4D]/20 selection:text-[#4D1F22] transition-colors duration-200">
      {/* Main Container */}
      <main className="max-w-[1240px] w-full mx-auto px-4 sm:px-6 space-y-6 sm:space-y-8">
        {/* Toast Notification */}
        {toastMessage && (
          <div className="p-4 bg-[#F2F8F5] dark:bg-[#1B2B22] border border-[#CDE5D8] dark:border-[#2C4A38] text-[#1E5638] dark:text-[#97DBB5] rounded-2xl text-xs flex items-center justify-between shadow-xs animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <span>{toastMessage}</span>
            </div>
            <button
              onClick={() => setToastMessage(null)}
              className="text-[#1E5638] dark:text-[#97DBB5] hover:opacity-75 cursor-pointer p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Global Error Alert */}
        {errorMessage && (
          <div className="p-4 bg-[#FDEEED] dark:bg-[#341C1E] border border-[#F4CBC6] dark:border-[#52292C] text-[#B83E4D] dark:text-[#F39EA7] rounded-2xl text-xs flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-[#B83E4D] dark:text-[#F39EA7] hover:opacity-75 cursor-pointer p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* -------------------- SECTION 1: HERO PROFILE BANNER -------------------- */}
        <div className="w-full rounded-[28px] sm:rounded-[32px] overflow-hidden relative border border-[#F0E5DF] dark:border-[#38282B] shadow-[0_4px_30px_rgba(77,31,34,0.06)] bg-[#FAF7F2] dark:bg-[#1E1718] min-h-[250px] sm:min-h-[270px] lg:min-h-[280px] flex items-center transition-colors">
          {/* Right Skyline Panorama (Bitexco & Sài Gòn River at sunset) */}
          <img
            src="/picture/profile-hero-skyline.png"
            alt="Sài Gòn Sunset Skyline"
            className="absolute right-0 top-0 bottom-0 h-full w-[60%] sm:w-[50%] md:w-[48%] object-cover object-right z-0 pointer-events-none opacity-40 sm:opacity-100"
          />

          {/* Left Warm Gradient Overlay (fading seamlessly into canvas) */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#FAF7F2] via-[#FAF7F2]/95 via-44% sm:via-48% to-transparent dark:from-[#1E1718] dark:via-[#1E1718]/95 dark:via-44% dark:sm:via-48% dark:to-transparent z-10 pointer-events-none" />

          {/* Top-Left Pink Bougainvillea Branches (Hoa giấy Sài Gòn) */}
          <img
            src="/picture/profile-bougainvillea-clean.png"
            alt="Hoa giấy"
            className="absolute left-0 top-0 w-[140px] sm:w-[240px] md:w-[270px] object-contain pointer-events-none z-20 select-none opacity-50 sm:opacity-100"
          />

          {/* Hero Foreground Content */}
          <div className="relative z-30 w-full px-5 sm:px-10 lg:px-12 py-6 sm:py-8 flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-8">
            {/* Avatar Circle */}
            <div className="relative group shrink-0">
              <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-full border-4 border-white/90 dark:border-[#2C2123] p-1 bg-[#F5EDE8] dark:bg-[#251C1E] shadow-sm overflow-hidden flex items-center justify-center transition-transform duration-300 group-hover:scale-102">
                {user?.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={displayName}
                    className="w-full h-full object-cover rounded-full"
                  />
                ) : (
                  <div className="w-full h-full rounded-full bg-gradient-to-tr from-[#EADFD4] to-[#F6EFE8] dark:from-[#2A1E20] dark:to-[#38282B] flex items-center justify-center text-[#8C766C] dark:text-[#A89294]">
                    <User className="w-12 h-12 sm:w-14 sm:h-14" strokeWidth={1.5} />
                  </div>
                )}
              </div>
            </div>

            {/* Profile Text & Stats */}
            <div className="flex-1 text-center sm:text-left">
              {/* Name & Quick Actions */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="font-playfair text-2xl sm:text-3xl lg:text-4xl font-bold text-[#2D2321] dark:text-[#FAF2F0] tracking-tight">
                    {displayName}
                  </h1>

                  {/* Badge: Guest or Member */}
                  <div className="mt-1.5 flex items-center justify-center sm:justify-start">
                    <span className="px-3 py-1 bg-[#F5EDE8] dark:bg-[#2D2123] text-[#8C766C] dark:text-[#C5A8A9] text-[10px] sm:text-[11px] font-semibold rounded-full uppercase tracking-wider inline-block">
                      {isAuthenticated
                        ? `THÀNH VIÊN · ${user?.email || 'TP.HCM'}`
                        : 'THÀNH VIÊN KHÁCH · TP.HCM'}
                    </span>
                  </div>
                </div>

                {/* Authenticated Quick Actions */}
                {isAuthenticated && (
                  <div className="flex items-center justify-center sm:justify-end gap-2 pt-1 sm:pt-0">
                    <button
                      onClick={handleOpenEdit}
                      className="px-3.5 py-1.5 border border-[#E5DFD5] dark:border-[#3E2D30] hover:border-[#9E2A3B] bg-white/80 dark:bg-[#251D1E] hover:bg-white text-[#2D2321] dark:text-[#FAF2F0] hover:text-[#9E2A3B] rounded-full text-xs font-semibold tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#9E2A3B]" />
                      <span>Sửa Hồ Sơ</span>
                    </button>
                    <button
                      onClick={() => setIsChangePasswordOpen(true)}
                      className="px-3.5 py-1.5 border border-[#E5DFD5] dark:border-[#3E2D30] hover:border-[#9E2A3B] bg-white/80 dark:bg-[#251D1E] hover:bg-white text-[#2D2321] dark:text-[#FAF2F0] hover:text-[#9E2A3B] rounded-full text-xs font-semibold tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#9E2A3B]" />
                      <span>Đổi Mật Khẩu</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Custom Bio */}
              {customBio && (
                <p className="font-sans text-xs sm:text-[13px] text-[#5C4A42] dark:text-[#CBB5B2] leading-relaxed max-w-xl mt-1.5">
                  {customBio}
                </p>
              )}

              {/* Stats Row (3 items side-by-side matching screenshot) */}
              <div className={`flex flex-wrap items-center justify-center sm:justify-start gap-5 sm:gap-7 ${customBio ? 'mt-3.5 pt-2' : 'mt-3 sm:mt-3.5'} text-xs text-[#7A5E61] dark:text-[#B59A9C]`}>
                {/* Favorites stat */}
                <div className="flex items-center gap-2">
                  <Heart className="w-4 h-4 text-[#9E2A3B] dark:text-[#E06D7F]" />
                  <div className="text-left">
                    <div className="font-bold text-sm sm:text-base text-[#2D2321] dark:text-[#FAF2F0] leading-none">
                      {favorites.length}
                    </div>
                    <div className="text-[11px] text-[#7A5E61] dark:text-[#A89294] mt-0.5">
                      Quán yêu thích
                    </div>
                  </div>
                </div>

                <div className="h-6 w-px bg-[#EBDAD7] dark:bg-[#3E2E31]" />

                {/* Itineraries stat */}
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#9E2A3B] dark:text-[#E06D7F]" />
                  <div className="text-left">
                    <div className="font-bold text-sm sm:text-base text-[#2D2321] dark:text-[#FAF2F0] leading-none">
                      {itineraries.length}
                    </div>
                    <div className="text-[11px] text-[#7A5E61] dark:text-[#A89294] mt-0.5">
                      Lịch trình đã lưu
                    </div>
                  </div>
                </div>

                <div className="h-6 w-px bg-[#EBDAD7] dark:bg-[#3E2E31]" />

                {/* Total venues in TP.HCM (Factual from Data: 3.072+) */}
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#9E2A3B] dark:text-[#E06D7F]" />
                  <div className="text-left">
                    <div className="font-bold text-sm sm:text-base text-[#2D2321] dark:text-[#FAF2F0] leading-none">
                      3.072+
                    </div>
                    <div className="text-[11px] text-[#7A5E61] dark:text-[#A89294] mt-0.5">
                      Địa điểm tại TP.HCM
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* -------------------- SECTION 2: PROFILE TABS -------------------- */}
        <div className="flex border-b border-[#EBDAD7]/80 dark:border-[#38282B] overflow-x-auto scrollbar-none gap-2 sm:gap-6 pt-2">
          <button
            onClick={() => setActiveTab('favorites')}
            className={`flex items-center gap-2 pb-3 px-3 text-xs sm:text-sm font-semibold transition-all cursor-pointer shrink-0 border-b-2 -mb-px ${
              activeTab === 'favorites'
                ? 'border-[#9E2A3B] dark:border-[#E06D7F] text-[#9E2A3B] dark:text-[#E06D7F]'
                : 'border-transparent text-[#7A5E61] dark:text-[#A89294] hover:text-[#2D2321] dark:hover:text-[#FAF2F0]'
            }`}
          >
            <Heart className={`w-4 h-4 ${activeTab === 'favorites' ? 'fill-current text-[#9E2A3B] dark:text-[#E06D7F]' : ''}`} />
            <span>Quán ăn yêu thích ({favorites.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('itineraries')}
            className={`flex items-center gap-2 pb-3 px-3 text-xs sm:text-sm font-semibold transition-all cursor-pointer shrink-0 border-b-2 -mb-px ${
              activeTab === 'itineraries'
                ? 'border-[#9E2A3B] dark:border-[#E06D7F] text-[#9E2A3B] dark:text-[#E06D7F]'
                : 'border-transparent text-[#7A5E61] dark:text-[#A89294] hover:text-[#2D2321] dark:hover:text-[#FAF2F0]'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Lịch trình đã lưu ({itineraries.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('security')}
            className={`flex items-center gap-2 pb-3 px-3 text-xs sm:text-sm font-semibold transition-all cursor-pointer shrink-0 border-b-2 -mb-px ${
              activeTab === 'security'
                ? 'border-[#9E2A3B] dark:border-[#E06D7F] text-[#9E2A3B] dark:text-[#E06D7F]'
                : 'border-transparent text-[#7A5E61] dark:text-[#A89294] hover:text-[#2D2321] dark:hover:text-[#FAF2F0]'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Tài khoản & Phiên đăng nhập</span>
          </button>
        </div>

        {/* -------------------- SECTION 3: TAB CONTENT -------------------- */}

        {/* Tab 1: Favorites */}
        {activeTab === 'favorites' && (
          <div>
            {loadingFavorites ? (
              <div className="text-center py-16">
                <Loader2 className="w-7 h-7 animate-spin text-[#9E2A3B] mx-auto mb-3" />
                <p className="text-xs text-[#7A5E61] dark:text-[#A89294]">
                  Đang tải danh sách địa điểm yêu thích...
                </p>
              </div>
            ) : favorites.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {favorites.map((fav) => (
                  <div
                    key={fav.id}
                    className="bg-white dark:bg-[#1E1718] border border-[#EBDAD7] dark:border-[#38282B] hover:border-[#D9C4C0] rounded-2xl p-4 sm:p-5 flex gap-4 items-start shadow-xs transition-all relative group"
                  >
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#FAF7F2] dark:bg-[#251C1E] shrink-0 border border-[#EBDAD7] dark:border-[#38282B]">
                      <img
                        src={fav.image_url || '/picture/placeholder.png'}
                        alt={fav.restaurant_name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[10px] font-mono tracking-wider uppercase text-[#9E2A3B] dark:text-[#E06D7F] font-bold truncate">
                          {fav.category || 'Ẩm thực'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveFavorite(fav.id)}
                          title="Xóa khỏi yêu thích"
                          className="text-[#9C8B8E] hover:text-[#9E2A3B] p-1 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <h4 className="font-playfair font-bold text-base text-[#2D2321] dark:text-[#FAF2F0] truncate mb-1">
                        {fav.restaurant_name}
                      </h4>
                      <p className="text-xs text-[#7A5E61] dark:text-[#A89294] flex items-center gap-1 mb-1 truncate">
                        <MapPin className="w-3 h-3 text-[#9E2A3B] shrink-0" />
                        <span>{fav.district}</span>
                      </p>
                      {fav.address && (
                        <p className="text-[11px] text-[#7A5E61] dark:text-[#A89294] truncate">
                          {fav.address}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* High-Fidelity Empty State Card Matching Reference Image */
              <div className="w-full rounded-[28px] sm:rounded-[32px] border border-[#F0E5DF] dark:border-[#38282B] bg-[#FFFDFB] dark:bg-[#1E1718] p-6 sm:p-10 lg:p-12 shadow-[0_4px_28px_rgba(77,31,34,0.04)] relative overflow-hidden transition-colors">
                {/* Botanical Sunlight Leaves Shadow (Top-Right) */}
                <img
                  src="/picture/profile-leaf-shadow-clean.png"
                  alt="Leaves Shadow"
                  className="absolute right-0 top-0 w-36 sm:w-48 lg:w-56 pointer-events-none select-none opacity-90 dark:opacity-30"
                />

                {/* Floating Rose Petals (Bottom-Right) */}
                <img
                  src="/picture/profile-rose-petals-clean.png"
                  alt="Rose Petals"
                  className="absolute right-4 sm:right-8 -bottom-1 sm:-bottom-2 w-16 sm:w-20 pointer-events-none select-none drop-shadow-xs"
                />

                {/* Two-Column Layout on Desktop */}
                <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                  {/* Left Column: Scrapbook Polaroids */}
                  <div className="lg:col-span-5 flex justify-center py-2 sm:py-4">
                    <img
                      src="/picture/profile-polaroids-clean.png"
                      alt="Ảnh kỷ niệm hẹn hò Sài Gòn"
                      className="w-[290px] sm:w-[330px] lg:w-[360px] h-auto object-contain select-none pointer-events-none drop-shadow-md"
                    />
                  </div>

                  {/* Right Column: Empty State Message & Actions */}
                  <div className="lg:col-span-7 text-center flex flex-col items-center">
                    {/* Heart in Blush Circle */}
                    <div className="w-11 h-11 rounded-full bg-[#FCEEEB] dark:bg-[#382326] text-[#9E2A3B] dark:text-[#E06D7F] flex items-center justify-center mb-3 shadow-2xs">
                      <Heart className="w-5 h-5 fill-current" />
                    </div>

                    {/* Serif Title */}
                    <h3 className="font-playfair text-xl sm:text-2xl lg:text-[25px] font-bold text-[#2D2321] dark:text-[#FAF2F0] mb-2 leading-snug">
                      Bạn chưa có quán ăn yêu thích nào
                    </h3>

                    {/* Subtitle Description */}
                    <p className="font-sans text-xs sm:text-sm text-[#7A5E61] dark:text-[#B59A9C] leading-relaxed max-w-lg mb-5 text-center">
                      Khám phá hơn 3.072 địa điểm hẹn hò tại TP.HCM. Lưu lại những quán ăn, quán cà phê hay địa điểm vui chơi yêu thích để dễ dàng quay lại sau.
                    </p>

                    {/* Category Pills Matching Screenshot */}
                    <div className="flex flex-wrap items-center justify-center gap-2.5 mb-6">
                      <button
                        type="button"
                        onClick={onNavigateItinerary}
                        className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#F9ECE7] dark:bg-[#2C2123] text-[#5C423A] dark:text-[#D5B8B9] border border-[#F0DFD8] dark:border-[#3D2C2F] flex items-center gap-1.5 hover:bg-[#F3DDD5] dark:hover:bg-[#38282B] transition-colors cursor-pointer shadow-2xs"
                      >
                        <Utensils className="w-3.5 h-3.5 text-[#9E2A3B] dark:text-[#E06D7F]" />
                        <span>Ăn uống</span>
                      </button>

                      <button
                        type="button"
                        onClick={onNavigateItinerary}
                        className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#F9ECE7] dark:bg-[#2C2123] text-[#5C423A] dark:text-[#D5B8B9] border border-[#F0DFD8] dark:border-[#3D2C2F] flex items-center gap-1.5 hover:bg-[#F3DDD5] dark:hover:bg-[#38282B] transition-colors cursor-pointer shadow-2xs"
                      >
                        <Coffee className="w-3.5 h-3.5 text-[#9E2A3B] dark:text-[#E06D7F]" />
                        <span>Cà phê</span>
                      </button>

                      <button
                        type="button"
                        onClick={onNavigateItinerary}
                        className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#F9ECE7] dark:bg-[#2C2123] text-[#5C423A] dark:text-[#D5B8B9] border border-[#F0DFD8] dark:border-[#3D2C2F] flex items-center gap-1.5 hover:bg-[#F3DDD5] dark:hover:bg-[#38282B] transition-colors cursor-pointer shadow-2xs"
                      >
                        <Gamepad2 className="w-3.5 h-3.5 text-[#9E2A3B] dark:text-[#E06D7F]" />
                        <span>Vui chơi</span>
                      </button>

                      <button
                        type="button"
                        onClick={onNavigateItinerary}
                        className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#F9ECE7] dark:bg-[#2C2123] text-[#5C423A] dark:text-[#D5B8B9] border border-[#F0DFD8] dark:border-[#3D2C2F] flex items-center gap-1.5 hover:bg-[#F3DDD5] dark:hover:bg-[#38282B] transition-colors cursor-pointer shadow-2xs"
                      >
                        <Star className="w-3.5 h-3.5 text-[#9E2A3B] dark:text-[#E06D7F]" />
                        <span>Trải nghiệm</span>
                      </button>
                    </div>

                    {/* Wine-Red CTA Button */}
                    <button
                      onClick={onNavigateItinerary}
                      className="inline-flex items-center gap-2 px-7 py-3 bg-[#9E2A3B] hover:bg-[#852130] text-white rounded-full text-xs sm:text-sm font-semibold tracking-wide transition-all shadow-md hover:shadow-lg hover:-translate-y-0.5 cursor-pointer active:scale-98"
                    >
                      <Compass className="w-4 h-4 text-white/90" />
                      <span>Khám phá địa điểm hẹn hò</span>
                      <ArrowRight className="w-4 h-4 text-white/90" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Saved Itineraries */}
        {activeTab === 'itineraries' && (
          <div>
            {loadingItineraries ? (
              <div className="text-center py-16">
                <Loader2 className="w-7 h-7 animate-spin text-[#9E2A3B] mx-auto mb-3" />
                <p className="text-xs text-[#7A5E61] dark:text-[#A89294]">
                  Đang tải danh sách lịch trình đã lưu...
                </p>
              </div>
            ) : itineraries.length > 0 ? (
              <div className="space-y-4">
                {itineraries.map((it) => (
                  <div
                    key={it.id}
                    className="bg-white dark:bg-[#1E1718] border border-[#EBDAD7] dark:border-[#38282B] hover:border-[#D9C4C0] rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs transition-all"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#FDEEED] dark:bg-[#382326] text-[#9E2A3B] dark:text-[#E06D7F] border border-[#F4CBC6] dark:border-[#4D292D]">
                          {it.total_stops} CHẶNG
                        </span>
                        {it.trip_date && (
                          <span className="text-xs text-[#7A5E61] dark:text-[#A89294] font-medium">
                            • Ngày hẹn: {it.trip_date}
                          </span>
                        )}
                        {it.created_at && (
                          <span className="text-[11px] text-[#9C8B8E]">
                            • Lưu: {new Date(it.created_at).toLocaleDateString('vi-VN')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className="font-playfair text-lg font-bold text-[#2D2321] dark:text-[#FAF2F0] truncate">
                          {it.title}
                        </h4>
                        <button
                          type="button"
                          onClick={() => handleEditItineraryTitle(it.id, it.title)}
                          title="Đổi tên lịch trình"
                          className="text-[#9C8B8E] hover:text-[#9E2A3B] dark:hover:text-[#E06D7F] p-1 transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#7A5E61] dark:text-[#A89294]">
                        {it.total_distance_km !== undefined && (
                          <span>Khoảng cách: ~{it.total_distance_km} km</span>
                        )}
                        {it.total_cost_min !== undefined && (
                          <span>
                            Ngân sách: ~{it.total_cost_min.toLocaleString('vi-VN')} đ
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleReuseItinerary(it.id)}
                        className="px-3.5 py-2 bg-[#8B5CB5] hover:bg-[#75469F] text-white rounded-xl text-xs font-semibold tracking-wider transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
                        title="Tải lại lịch trình vào trang Lên lịch trình để tiếp tục dùng"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-white" />
                        <span>Sử Dụng Lại</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleViewItineraryDetail(it.id)}
                        disabled={loadingDetailId === it.id}
                        className="px-3.5 py-2 bg-[#FAF7F2] dark:bg-[#251C1E] hover:bg-white dark:hover:bg-[#2F2325] border border-[#EBDAD7] dark:border-[#38282B] text-[#2D2321] dark:text-[#FAF2F0] hover:text-[#9E2A3B] dark:hover:text-[#E06D7F] rounded-xl text-xs font-semibold tracking-wider transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        {loadingDetailId === it.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9E2A3B]" />
                        ) : (
                          <Calendar className="w-3.5 h-3.5 text-[#9E2A3B] dark:text-[#E06D7F]" />
                        )}
                        <span>Xem Chi Tiết</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteItinerary(it.id)}
                        title="Xóa lịch trình"
                        className="p-2 border border-[#EBDAD7] dark:border-[#38282B] hover:border-[#9E2A3B] text-[#7A5E61] hover:text-[#9E2A3B] dark:hover:text-[#E06D7F] rounded-xl transition-all cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white/90 dark:bg-[#1E1718] border border-[#EBDAD7] dark:border-[#38282B] rounded-3xl p-8 sm:p-12 text-center max-w-2xl mx-auto shadow-2xs">
                <div className="w-14 h-14 rounded-full bg-[#FDEEED] dark:bg-[#382326] text-[#9E2A3B] dark:text-[#E06D7F] flex items-center justify-center mx-auto mb-4">
                  <Calendar className="w-6 h-6" />
                </div>
                <h3 className="font-playfair text-xl sm:text-2xl font-bold text-[#2D2321] dark:text-[#FAF2F0] mb-2">
                  Chưa có lịch trình được lưu
                </h3>
                <p className="text-xs sm:text-sm text-[#7A5E61] dark:text-[#A89294] leading-relaxed max-w-md mx-auto mb-6">
                  AI của Couple Assistant tự động kết nối 3 chặng hẹn hò tinh tế từ bữa tối ấm cúng đến cafe ngắm cảnh và quán cocktail bar lắng đọng.
                </p>
                <button
                  onClick={onNavigateItinerary}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#9E2A3B] hover:bg-[#852130] text-white rounded-full text-xs font-semibold tracking-wider uppercase cursor-pointer transition-colors shadow-sm"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Tạo Lịch Trình Mới Ngay</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Security & Sessions */}
        {activeTab === 'security' && (
          <div className="space-y-6 max-w-2xl mx-auto">
            <div className="bg-white dark:bg-[#1E1718] border border-[#EBDAD7] dark:border-[#38282B] rounded-2xl p-6 shadow-xs space-y-4">
              <h3 className="font-playfair text-lg font-bold text-[#2D2321] dark:text-[#FAF2F0] flex items-center gap-2">
                <Shield className="w-5 h-5 text-[#9E2A3B] dark:text-[#E06D7F]" />
                <span>Phiên Đăng Nhập & Thiết Bị</span>
              </h3>
              <p className="text-xs text-[#7A5E61] dark:text-[#A89294] leading-relaxed">
                Quản lý các phiên hoạt động và bảo vệ an toàn cho tài khoản của bạn trên mọi thiết bị.
              </p>

              <div className="pt-3 border-t border-[#FAF7F2] dark:border-[#2C2123] flex flex-col sm:flex-row gap-3">
                <button
                  onClick={handleLogoutCurrent}
                  className="px-4 py-2.5 bg-white dark:bg-[#251C1E] border border-[#EBDAD7] dark:border-[#38282B] hover:border-[#9E2A3B] text-[#2D2321] dark:text-[#FAF2F0] hover:text-[#9E2A3B] rounded-xl text-xs font-semibold tracking-wider uppercase transition-all cursor-pointer flex items-center justify-center gap-2 shadow-2xs"
                >
                  <LogOut className="w-3.5 h-3.5 text-[#9E2A3B] dark:text-[#E06D7F]" />
                  <span>Đăng Xuất Thiết Bị Này</span>
                </button>

                <button
                  onClick={handleLogoutAllDevices}
                  className="px-4 py-2.5 bg-[#FDEEED] dark:bg-[#382326] hover:bg-[#F9DDDA] dark:hover:bg-[#45282B] border border-[#F4CBC6] dark:border-[#52292C] text-[#9E2A3B] dark:text-[#F39EA7] rounded-xl text-xs font-semibold tracking-wider uppercase transition-all cursor-pointer flex items-center justify-center gap-2 shadow-2xs"
                >
                  <Shield className="w-3.5 h-3.5 text-[#9E2A3B] dark:text-[#F39EA7]" />
                  <span>Đăng Xuất Khỏi Tất Cả Thiết Bị</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Edit Profile Modal */}
      {isEditing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-[#FFFDFC] dark:bg-[#1E1718] border border-[#EBDAD7] dark:border-[#38282B] rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-2xl animate-in fade-in zoom-in-95 duration-200 overflow-y-auto max-h-[90vh]">
            <div className="flex items-center justify-between pb-4 border-b border-[#EBDAD7] dark:border-[#38282B]">
              <div>
                <h3 className="font-playfair text-xl font-bold text-[#2D2321] dark:text-[#FAF2F0]">
                  Chỉnh Sửa Hồ Sơ Cá Nhân
                </h3>
                <span className="text-[11px] text-[#7A5E61] dark:text-[#A89294] font-sans">
                  Lưu trữ trực tiếp trên cơ sở dữ liệu
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="text-[#9C8B8E] hover:text-[#2D2321] dark:hover:text-white p-1.5 rounded-full hover:bg-[#FAF7F2] dark:hover:bg-[#281D20] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 pt-5">
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-[#2D2321] dark:text-[#FAF2F0] mb-1">
                  Tên hiển thị
                </label>
                <input
                  type="text"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  maxLength={50}
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-[#251C1E] border border-[#E5DFD5] dark:border-[#38282B] rounded-lg text-sm text-[#2D2321] dark:text-[#FAF2F0] focus:outline-none focus:border-[#9E2A3B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-[#2D2321] dark:text-[#FAF2F0] mb-1">
                  Số điện thoại
                </label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="0901234567"
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-[#251C1E] border border-[#E5DFD5] dark:border-[#38282B] rounded-lg text-sm text-[#2D2321] dark:text-[#FAF2F0] focus:outline-none focus:border-[#9E2A3B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-[#2D2321] dark:text-[#FAF2F0] mb-1">
                  Giới thiệu ngắn (Bio)
                </label>
                <textarea
                  rows={3}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  maxLength={200}
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-[#251C1E] border border-[#E5DFD5] dark:border-[#38282B] rounded-lg text-sm text-[#2D2321] dark:text-[#FAF2F0] focus:outline-none focus:border-[#9E2A3B]"
                />
                <span className="text-[10px] text-[#7A5E61] dark:text-[#A89294] block text-right">
                  {editBio.length}/200 ký tự
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#EBDAD7] dark:border-[#38282B]">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 border border-[#E5DFD5] dark:border-[#38282B] rounded-lg text-xs font-semibold text-[#7A5E61] dark:text-[#A89294] hover:bg-[#FAF7F2] dark:hover:bg-[#281D20] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-5 py-2 bg-[#9E2A3B] hover:bg-[#852130] text-white rounded-lg text-xs font-semibold tracking-wider uppercase cursor-pointer flex items-center gap-1.5"
                >
                  {isSavingProfile ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>Lưu Thay Đổi</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {isChangePasswordOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-[#FFFDFC] dark:bg-[#1E1718] border border-[#EBDAD7] dark:border-[#38282B] rounded-2xl max-w-md w-full p-6 sm:p-8 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-[#EBDAD7] dark:border-[#38282B]">
              <div>
                <h3 className="font-playfair text-xl font-bold text-[#2D2321] dark:text-[#FAF2F0]">
                  Đổi Mật Khẩu
                </h3>
                <span className="text-[11px] text-[#7A5E61] dark:text-[#A89294] font-sans">
                  Mật khẩu mới tối thiểu 8 ký tự
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsChangePasswordOpen(false)}
                className="text-[#9C8B8E] hover:text-[#2D2321] dark:hover:text-white p-1.5 rounded-full hover:bg-[#FAF7F2] dark:hover:bg-[#281D20] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {passwordError && (
              <div className="my-3 p-3 bg-[#FDEEED] dark:bg-[#341C1E] border border-[#F4CBC6] dark:border-[#52292C] rounded-lg text-xs text-[#B83E4D] dark:text-[#F39EA7] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{passwordError}</span>
              </div>
            )}

            {passwordSuccess && (
              <div className="my-3 p-3 bg-[#F2F8F5] dark:bg-[#1B2B22] border border-[#CDE5D8] dark:border-[#2C4A38] rounded-lg text-xs text-[#1E5638] dark:text-[#97DBB5] flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{passwordSuccess}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-4 pt-3">
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-[#2D2321] dark:text-[#FAF2F0] mb-1">
                  Mật khẩu hiện tại
                </label>
                <input
                  type="password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-[#251C1E] border border-[#E5DFD5] dark:border-[#38282B] rounded-lg text-sm text-[#2D2321] dark:text-[#FAF2F0] focus:outline-none focus:border-[#9E2A3B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-[#2D2321] dark:text-[#FAF2F0] mb-1">
                  Mật khẩu mới
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Tối thiểu 8 ký tự"
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-[#251C1E] border border-[#E5DFD5] dark:border-[#38282B] rounded-lg text-sm text-[#2D2321] dark:text-[#FAF2F0] focus:outline-none focus:border-[#9E2A3B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-[#2D2321] dark:text-[#FAF2F0] mb-1">
                  Xác nhận mật khẩu mới
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-[#251C1E] border border-[#E5DFD5] dark:border-[#38282B] rounded-lg text-sm text-[#2D2321] dark:text-[#FAF2F0] focus:outline-none focus:border-[#9E2A3B]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#EBDAD7] dark:border-[#38282B]">
                <button
                  type="button"
                  onClick={() => setIsChangePasswordOpen(false)}
                  className="px-4 py-2 border border-[#E5DFD5] dark:border-[#38282B] rounded-lg text-xs font-semibold text-[#7A5E61] dark:text-[#A89294] hover:bg-[#FAF7F2] dark:hover:bg-[#281D20] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isChangingPassword}
                  className="px-5 py-2 bg-[#9E2A3B] hover:bg-[#852130] text-white rounded-lg text-xs font-semibold tracking-wider uppercase cursor-pointer flex items-center gap-1.5"
                >
                  {isChangingPassword ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>Xác Nhận Đổi Mật Khẩu</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Itinerary Detail Snapshot Modal */}
      {selectedItineraryDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-[#FFFDFC] dark:bg-[#1E1718] border border-[#EBDAD7] dark:border-[#38282B] rounded-2xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl animate-in fade-in zoom-in-95 duration-200 overflow-y-auto max-h-[90vh]">
            <div className="flex items-center justify-between pb-4 border-b border-[#EBDAD7] dark:border-[#38282B]">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-[#9E2A3B] dark:text-[#E06D7F] font-bold block">
                  LỊCH TRÌNH ĐÃ LƯU
                </span>
                <h3 className="font-playfair text-xl font-bold text-[#2D2321] dark:text-[#FAF2F0] mt-0.5">
                  {selectedItineraryDetail.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItineraryDetail(null)}
                className="text-[#9C8B8E] hover:text-[#2D2321] dark:hover:text-white p-1.5 rounded-full hover:bg-[#FAF7F2] dark:hover:bg-[#281D20] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* List of stops */}
            <div className="py-4 space-y-3">
              {selectedItineraryDetail.itinerary_data?.stops?.map((stop: any, sIdx: number) => (
                <div
                  key={stop.stop_order || sIdx}
                  className="bg-[#FFF9F7] dark:bg-[#251C1E] border border-[#F4E4E1] dark:border-[#38282B] rounded-xl p-3.5 flex items-start gap-3"
                >
                  <div className="w-6 h-6 rounded-full bg-[#9E2A3B] text-white font-mono font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    {stop.stop_order}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-[#9E2A3B] dark:text-[#E06D7F] uppercase font-bold">
                        {stop.role_title || stop.stop_role}
                      </span>
                      <span className="text-[11px] text-[#7A5E61] dark:text-[#A89294]">
                        {stop.scheduled_start_time} - {stop.scheduled_end_time}
                      </span>
                    </div>
                    <h5 className="font-playfair font-bold text-base text-[#2D2321] dark:text-[#FAF2F0] truncate">
                      {stop.name}
                    </h5>
                    <p className="text-xs text-[#7A5E61] dark:text-[#A89294] flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3 text-[#9E2A3B] shrink-0" />
                      <span>{stop.district} • {stop.address || ''}</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between pt-4 border-t border-[#EBDAD7] dark:border-[#38282B] flex-wrap gap-2">
              <div className="flex items-center gap-3">
                {selectedItineraryDetail.itinerary_data?.google_maps_full_route_url && (
                  <a
                    href={selectedItineraryDetail.itinerary_data.google_maps_full_route_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#9E2A3B] dark:text-[#E06D7F] hover:underline font-semibold flex items-center gap-1"
                  >
                    <span>Mở Google Maps</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleReuseItinerary(selectedItineraryDetail);
                    setSelectedItineraryDetail(null);
                  }}
                  className="px-4 py-2 bg-[#8B5CB5] hover:bg-[#75469F] text-white rounded-lg text-xs font-semibold uppercase tracking-wider cursor-pointer flex items-center gap-1.5 shadow-2xs"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-white" />
                  <span>Sử Dụng Lại</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedItineraryDetail(null)}
                  className="px-4 py-2 bg-[#2D2321] hover:bg-[#1D1414] dark:bg-[#38282B] dark:hover:bg-[#4D363A] text-white rounded-lg text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};