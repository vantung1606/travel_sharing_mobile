import FontAwesome from '@expo/vector-icons/FontAwesome';
import * as Location from 'expo-location';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';

import { BrandedLoading } from '@/components/BrandedLoading';
import { confirmDialog } from '@/components/ConfirmDialog';
import { Text, TextInput } from '@/components/Themed';
import { AddPlaceModal } from '@/components/explore/AddPlaceModal';
import { ExploreFilterSheet } from '@/components/explore/ExploreFilterSheet';
import { ExploreMapModal } from '@/components/explore/ExploreMapModal';
import { FeaturedPlaceCard, PlaceCard } from '@/components/explore/PlaceCard';
import { PlaceDetailModal } from '@/components/explore/PlaceDetailModal';
import { budgetToPriceRange, getRegionByCity, matchBudget, parsePriceVND } from '@/components/explore/exploreFilters';
import { FAB } from '@/components/ui/FAB';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { UserProfileModal } from '@/components/UserProfileModal';
import { DS_COLOR, DS_RADIUS, DS_TYPE } from '@/constants/DesignSystem';
import { authPrompt } from '@/src/services/authPrompt';
import { authStorage } from '@/src/services/authStorage';
import { chatSocket } from '@/src/services/chatSocket';
import { itineraryApi, ItineraryItem, placeApi, PlaceItem } from '@/src/services/api';
import { findTimeConflict, suggestNextFreeTime, normalizeHHMM } from '@/src/utils/itineraryTimeUtils';
import { savedPlaces } from '@/src/services/savedPlaces';
import { getItineraryDayCount } from '@/src/utils/itinerary';
import { showToast } from '@/components/Toast';
import { tabBarVisibility } from '@/src/services/tabBarVisibility';

const PAGE_SIZE = 50;
const ALL = 'Tất cả';
const SEARCH_DEBOUNCE_MS = 320;

/** Một dòng trong danh sách: hero 16:9 hoặc card địa điểm thường. */
type ExploreRow =
  | { kind: 'hero'; place: PlaceItem; key: string }
  | { kind: 'place'; place: PlaceItem; key: string };

export default function ExploreScreen() {
  const router = useRouter();
  const { q, placeId, view } = useLocalSearchParams<{
    q?: string | string[];
    placeId?: string | string[];
    view?: string | string[];
  }>();
  const scrollRef = useRef<FlatList<ExploreRow>>(null);
  const { width: screenWidth } = useWindowDimensions();
  const isSmallScreen = screenWidth < 380;

  const [places, setPlaces] = useState<PlaceItem[]>([]);
  const [hasMorePlaces, setHasMorePlaces] = useState<boolean>(false);
  const [placesPage, setPlacesPage] = useState<number>(0);
  const [loadingMorePlaces, setLoadingMorePlaces] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [fetching, setFetching] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>(ALL);
  // Lọc tỉnh thành chạy TRỰC TIẾP trên server (/places?city=) — cùng chuẩn web
  const [selectedCity, setSelectedCity] = useState<string>(ALL);
  const [selectedRegion, setSelectedRegion] = useState<string>(ALL);
  // Khoảng giá (client-side, giống web) + chế độ xem "Muốn đi"
  const [selectedBudget, setSelectedBudget] = useState<string>('all');
  const [selectedMinRating, setSelectedMinRating] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'popular' | 'rating' | 'nearest'>('popular');
  const [userCoords, setUserCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [viewMode, setViewMode] = useState<'explore' | 'saved' | 'submitted'>('explore');
  const [savedDetails, setSavedDetails] = useState<Record<string, PlaceItem>>({});
  const [myPlaces, setMyPlaces] = useState<PlaceItem[]>([]);
  const [loadingMyPlaces, setLoadingMyPlaces] = useState<boolean>(false);
  const [deletingPlaceId, setDeletingPlaceId] = useState<number | null>(null);
  const [hasConnectionError, setHasConnectionError] = useState<boolean>(false);

  // Tỉnh/thành đã gặp, tích luỹ qua các lần tải để chip trong sheet không
  // bị co lại còn 1 lựa chọn khi đang lọc theo tỉnh.
  const [knownCities, setKnownCities] = useState<string[]>([]);
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);

  const [selectedPlace, setSelectedPlace] = useState<PlaceItem | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState<boolean>(false);

  useEffect(() => {
    const id = Number(Array.isArray(placeId) ? placeId[0] : placeId);
    if (!Number.isSafeInteger(id) || id <= 0) return;
    let current = true;
    placeApi.getPlaceById(id).then(place => {
      if (!current) return;
      setSelectedPlace(place);
      setDetailModalVisible(true);
    }).catch(() => {
      if (current) showToast({ kind: 'error', title: 'Không mở được địa điểm', message: 'Địa điểm có thể đã thay đổi hoặc kết nối đang gián đoạn.' });
    }).finally(() => {
      if (current) router.setParams({ placeId: undefined });
    });
    return () => { current = false; };
  }, [placeId, router]);

  const [addToPlanModalVisible, setAddToPlanModalVisible] = useState<boolean>(false);
  const [myItineraries, setMyItineraries] = useState<ItineraryItem[]>([]);
  const [loadingItineraries, setLoadingItineraries] = useState<boolean>(false);
  const [selectedPlanTrip, setSelectedPlanTrip] = useState<ItineraryItem | null>(null);
  const [selectedDayNumber, setSelectedDayNumber] = useState<number>(1);
  const [customDaysCount, setCustomDaysCount] = useState<number | null>(null);
  const [planCustomTime, setPlanCustomTime] = useState<string>('08:30');
  const [planCategory, setPlanCategory] = useState<string>('Tham quan');
  const [planCost, setPlanCost] = useState<string>('0');
  const [planNote, setPlanNote] = useState<string>('');
  const [submittingPlan, setSubmittingPlan] = useState<boolean>(false);

  const [savedIds, setSavedIds] = useState<number[]>([]);
  const [isAddPlaceOpen, setIsAddPlaceOpen] = useState<boolean>(false);
  const [isMapOpen, setIsMapOpen] = useState<boolean>(false);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);

  useEffect(() => {
    const query = Array.isArray(q) ? q[0] : q;
    // Apply the incoming destination search when opened from Home.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (query?.trim()) setSearchQuery(query.trim());
  }, [q]);

  useEffect(() => {
    const requestedView = Array.isArray(view) ? view[0] : view;
    if (requestedView === 'submitted' || requestedView === 'saved' || requestedView === 'explore') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setViewMode(requestedView);
      router.setParams({ view: undefined });
    }
  }, [view, router]);

  // Gõ tới đâu gọi API tới đó là lỗi cũ: mỗi ký tự = 1 request. Giờ chỉ gọi
  // sau khi người dùng dừng gõ ~320ms.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const rememberCities = useCallback((items: PlaceItem[]) => {
    setKnownCities((prev) => {
      const set = new Set(prev);
      items.forEach((p) => {
        if (p.city) set.add(p.city);
      });
      if (set.size === prev.length) return prev;
      return [...set].sort((a, b) => a.localeCompare(b, 'vi'));
    });
  }, []);

  const fetchPlaces = useCallback(async () => {
    setFetching(true);
    try {
      setHasConnectionError(false);
      const categoryParam = selectedCategory === ALL ? undefined : selectedCategory;
      const cityParam = selectedCity === ALL ? undefined : selectedCity;
      const keyword = debouncedSearch.trim() || undefined;
      const minRatingParam = selectedMinRating !== 'all' ? Number(selectedMinRating) : undefined;
      const priceRange = budgetToPriceRange(selectedBudget);
      const result = await placeApi.getPlacesPaged({
        page: 0,
        size: PAGE_SIZE,
        keyword,
        category: categoryParam,
        city: cityParam,
        minRating: minRatingParam,
        ...priceRange,
      });

      if (result && Array.isArray(result.items)) {
        setPlaces(result.items);
        setHasMorePlaces(Boolean(result.hasNext));
        setPlacesPage(0);
        rememberCities(result.items);
      } else {
        // API phân trang không khả dụng -> tải toàn bộ như trước
        const data = await placeApi.getAllPlaces({
          keyword,
          category: categoryParam,
          city: cityParam,
        });
        setPlaces(data || []);
        setHasMorePlaces(false);
        setPlacesPage(0);
        rememberCities(data || []);
      }
    } catch (err: any) {
      console.warn('Backend connection notice:', err.message || err);
      setHasConnectionError(true);
    } finally {
      setLoading(false);
      setFetching(false);
      setRefreshing(false);
    }
  }, [debouncedSearch, selectedCategory, selectedCity, selectedBudget, selectedMinRating, rememberCities]);

  const loadMorePlaces = useCallback(async () => {
    if (loadingMorePlaces || !hasMorePlaces) return;
    setLoadingMorePlaces(true);
    try {
      const nextPage = placesPage + 1;
      const categoryParam = selectedCategory === ALL ? undefined : selectedCategory;
      const minRatingParam = selectedMinRating !== 'all' ? Number(selectedMinRating) : undefined;
      const priceRange = budgetToPriceRange(selectedBudget);
      const result = await placeApi.getPlacesPaged({
        page: nextPage,
        size: PAGE_SIZE,
        keyword: debouncedSearch.trim() || undefined,
        category: categoryParam,
        city: selectedCity === ALL ? undefined : selectedCity,
        minRating: minRatingParam,
        ...priceRange,
      });
      if (result && Array.isArray(result.items)) {
        setPlaces((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...result.items.filter((p) => !seen.has(p.id))];
        });
        setPlacesPage(nextPage);
        setHasMorePlaces(Boolean(result.hasNext));
        rememberCities(result.items);
      }
    } catch (err: any) {
      console.warn('Load more places error:', err?.message || err);
    } finally {
      setLoadingMorePlaces(false);
    }
  }, [
    loadingMorePlaces,
    hasMorePlaces,
    placesPage,
    debouncedSearch,
    selectedCategory,
    selectedCity,
    rememberCities,
  ]);

  useFocusEffect(useCallback(() => {
    void fetchPlaces();
  }, [fetchPlaces]));

  useEffect(() => savedPlaces.subscribe(setSavedIds), []);

  const refreshSavedPlaces = useCallback(() => {
    void savedPlaces.getAll().catch(error => console.warn('Could not refresh saved places', error));
  }, []);

  const fetchMyPlaces = useCallback(async () => {
    const session = await authStorage.getSession();
    if (!session) {
      setMyPlaces([]);
      return;
    }
    setLoadingMyPlaces(true);
    try {
      const list = await placeApi.getMyPlaces();
      setMyPlaces(list || []);
    } catch (err: any) {
      console.warn('Load my places notice:', err?.message || err);
    } finally {
      setLoadingMyPlaces(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    refreshSavedPlaces();
    void fetchMyPlaces();
  }, [refreshSavedPlaces, fetchMyPlaces]));

  // Realtime WebSocket + AppState + đồng bộ nền cho Khám phá & Đề xuất của tôi
  useFocusEffect(useCallback(() => {
    let alive = true;
    let unsubNotif: (() => void) | undefined;

    void authStorage.getSession().then((session) => {
      if (!alive || !session?.id || !session?.email) return;
      chatSocket.connect();
      unsubNotif = chatSocket.subscribeToNotifications(session.id, session.email, () => {
        void fetchPlaces();
        void fetchMyPlaces();
      });
    });

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void fetchPlaces();
        void fetchMyPlaces();
        refreshSavedPlaces();
      }
    });

    const liveTimer = setInterval(() => {
      void fetchPlaces();
      void fetchMyPlaces();
    }, 25000);

    return () => {
      alive = false;
      unsubNotif?.();
      appSub.remove();
      clearInterval(liveTimer);
    };
  }, [fetchPlaces, fetchMyPlaces, refreshSavedPlaces]));

  useEffect(() => authStorage.subscribe(() => {
    refreshSavedPlaces();
    void fetchMyPlaces();
  }), [refreshSavedPlaces, fetchMyPlaces]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchPlaces();
    void fetchMyPlaces();
  };

  const handleToggleSave = async (place: PlaceItem) => {
    const session = await authStorage.getSession();
    if (!session) {
      authPrompt.open();
      return;
    }
    try {
      await savedPlaces.toggle(place.id);
    } catch (error: any) {
      showToast({ kind: 'error', title: 'Không thể lưu địa điểm', message: error?.response?.data?.message || error?.message || 'Vui lòng thử lại.' });
    }
  };

  const handleOpenPlaceDetail = (place: PlaceItem) => {
    setSelectedPlace(place);
    setDetailModalVisible(true);
  };

  const getTripDaysCount = (trip: ItineraryItem | null) => {
    if (!trip) return 1;
    if (customDaysCount && customDaysCount > 0) return customDaysCount;
    return getItineraryDayCount(trip);
  };

  const formatTripDayDate = (trip: ItineraryItem | null, dayIndex: number) => {
    if (!trip?.startDate) return null;
    const baseDate = new Date(trip.startDate);
    baseDate.setDate(baseDate.getDate() + (dayIndex - 1));
    const dayName = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][baseDate.getDay()];
    const dateStr = `${baseDate.getDate().toString().padStart(2, '0')}/${(baseDate.getMonth() + 1).toString().padStart(2, '0')}`;
    return `${dayName}, ${dateStr}`;
  };

  const handleOpenAddToPlan = async () => {
    const session = await authStorage.getSession();
    if (!session) {
      // Mở thẳng form đăng nhập toàn màn hình thay vì chỉ báo lỗi.
      authPrompt.open();
      return;
    }

    setSelectedPlanTrip(null);
    setSelectedDayNumber(1);
    setCustomDaysCount(null);
    setPlanCustomTime('08:30');
    setPlanCategory(selectedPlace?.category || 'Tham quan');
    setPlanCost(selectedPlace?.ticketPrice ? String(selectedPlace.ticketPrice) : '0');
    setPlanNote(`Tham quan, chụp ảnh và trải nghiệm tại ${selectedPlace?.name || 'địa điểm'}`);

    setAddToPlanModalVisible(true);
    setLoadingItineraries(true);
    try {
      const list = await itineraryApi.getMyItineraries();
      setMyItineraries(list || []);
    } catch (e) {
      console.warn('Error loading itineraries for add place', e);
    } finally {
      setLoadingItineraries(false);
    }
  };

  const handleSelectItineraryForPlan = (trip: ItineraryItem) => {
    setSelectedPlanTrip(trip);
    setSelectedDayNumber(1);
    const count = getTripDaysCount(trip);
    setCustomDaysCount(count);
  };

  const handleAddExtraDay = () => {
    const current = selectedPlanTrip ? getTripDaysCount(selectedPlanTrip) : 1;
    const next = current + 1;
    setCustomDaysCount(next);
    setSelectedDayNumber(next);
  };

  const handleConfirmAddPlaceToItinerary = async () => {
    if (!selectedPlace || !selectedPlanTrip) return;

    const tm = planCustomTime.trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
    if (!tm) {
      showToast({ kind: 'error', title: 'Giờ chưa hợp lệ', message: 'Vui lòng nhập giờ theo định dạng HH:mm (ví dụ 08:30).' });
      return;
    }
    const normalized = `${tm[1].padStart(2, '0')}:${tm[2]}`;
    const finalStartTime = `${normalized}:00`;
    const timeSlotLabel = normalized;

    const candidateHHMM = finalStartTime.slice(0, 5);
    const conflict = findTimeConflict(selectedPlanTrip.details, selectedDayNumber, candidateHHMM);
    if (conflict) {
      const nextFree = suggestNextFreeTime(selectedPlanTrip.details, selectedDayNumber, candidateHHMM);
      showToast({
        kind: 'error',
        title: 'Trùng khung giờ trong ngày',
        message: `Khung giờ ${conflict.hhmm} của Ngày ${selectedDayNumber} đã có "${conflict.existingTitle}". Gợi ý chọn ${nextFree}.`,
      });
      return;
    }

    setSubmittingPlan(true);
    try {
      await itineraryApi.addDetail(selectedPlanTrip.id, {
        itineraryId: selectedPlanTrip.id,
        placeId: selectedPlace.id,
        locationName: selectedPlace.name,
        locationAddress: selectedPlace.address || selectedPlace.city,
        category: planCategory || selectedPlace.category || 'Tham quan',
        dayNumber: selectedDayNumber,
        startTime: finalStartTime,
        estimatedCost: Number(planCost) || undefined,
        note: (planNote || '').trim() || undefined,
      });

      showToast({
        kind: 'success',
        title: 'Đã thêm vào lịch trình! 🚀',
        message: `"${selectedPlace.name}" đã được xếp vào Ngày ${selectedDayNumber} (${timeSlotLabel}) của chuyến đi "${selectedPlanTrip.title}".`,
        icon: 'calendar',
      });
      setAddToPlanModalVisible(false);
      setDetailModalVisible(false);
    } catch (err: any) {
      showToast({
        kind: 'error',
        title: 'Thêm vào lịch trình thất bại',
        message: err.response?.data?.message || 'Không thể thêm địa điểm này vào lịch trình.',
      });
    } finally {
      setSubmittingPlan(false);
    }
  };

  const hasActiveFilters =
    selectedCategory !== ALL ||
    selectedCity !== ALL ||
    selectedRegion !== ALL ||
    selectedBudget !== 'all' ||
    selectedMinRating !== 'all' ||
    sortBy !== 'popular';
  const activeFilterCount =
    (selectedCategory !== ALL ? 1 : 0) +
    (selectedCity !== ALL ? 1 : 0) +
    (selectedRegion !== ALL ? 1 : 0) +
    (selectedBudget !== 'all' ? 1 : 0) +
    (selectedMinRating !== 'all' ? 1 : 0) +
    (sortBy !== 'popular' ? 1 : 0);
  const isFiltering = searchQuery.trim().length > 0 || hasActiveFilters;

  const handleResetSheetFilters = () => {
    setSelectedCategory(ALL);
    setSelectedCity(ALL);
    setSelectedRegion(ALL);
    setSelectedBudget('all');
    setSelectedMinRating('all');
    setSortBy('popular');
  };

  const handleSortChange = async (nextSort: 'popular' | 'rating' | 'nearest') => {
    if (nextSort === 'nearest' && !userCoords) {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted) {
          showToast({ kind: 'info', title: 'Cần quyền vị trí', message: 'Cho phép Wayfare truy cập vị trí để sắp xếp địa điểm gần bạn.' });
          return;
        }
        const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setUserCoords({ latitude: current.coords.latitude, longitude: current.coords.longitude });
      } catch (err: any) {
        showToast({ kind: 'error', title: 'Không lấy được vị trí', message: err?.message || 'Vui lòng thử lại sau.' });
        return;
      }
    }
    setSortBy(nextSort);
    scrollToTop();
  };

  const handleResetAllFilters = () => {
    handleResetSheetFilters();
    setSearchQuery('');
  };

  // Hero 16:9 = địa điểm được đánh giá cao nhất, chỉ xuất hiện khi chưa lọc.
  // Nằm trong danh sách nên cuộn đi cùng nội dung, không chiếm chrome.
  const heroPlace = useMemo<PlaceItem | null>(() => {
    if (isFiltering) return null;
    const rated = places.filter((p) => (p.reviewsCount ?? 0) > 0 && (p.rating ?? 0) > 0);
    if (!rated.length) return null;
    return [...rated].sort(
      (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.reviewsCount ?? 0) - (a.reviewsCount ?? 0)
    )[0];
  }, [places, isFiltering]);

  // Địa điểm hiển thị khi đang ở chế độ Khám phá (lọc vùng miền & giá client-side như web)
  const displayedPlaces = useMemo(() => {
    const filtered = places.filter((p) => {
      const matchPrice = selectedBudget === 'all' || matchBudget(parsePriceVND(p), selectedBudget);
      const matchRating = selectedMinRating === 'all' || (p.rating ?? 0) >= Number(selectedMinRating);
      const matchRegion =
        selectedRegion === ALL ||
        getRegionByCity(p.city) === selectedRegion ||
        p.city?.toLowerCase().includes(selectedRegion.toLowerCase());
      return matchPrice && matchRating && matchRegion;
    });
    const distanceKm = (place: PlaceItem) => {
      if (!userCoords || place.latitude == null || place.longitude == null) return Number.POSITIVE_INFINITY;
      const toRad = (degrees: number) => (degrees * Math.PI) / 180;
      const dLat = toRad(place.latitude - userCoords.latitude);
      const dLng = toRad(place.longitude - userCoords.longitude);
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(userCoords.latitude)) * Math.cos(toRad(place.latitude)) * Math.sin(dLng / 2) ** 2;
      return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };
    return filtered.sort((a, b) => {
      if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
      if (a.isFeatured && b.isFeatured && a.featuredOrder !== b.featuredOrder) return (a.featuredOrder ?? 999) - (b.featuredOrder ?? 999);
      if (sortBy === 'rating') return (b.rating ?? 0) - (a.rating ?? 0);
      if (sortBy === 'nearest' && userCoords) return distanceKm(a) - distanceKm(b);
      if (sortBy === 'popular') return (b.reviewsCount ?? 0) - (a.reviewsCount ?? 0);
      return 0;
    });
  }, [places, selectedBudget, selectedMinRating, selectedRegion, sortBy, userCoords]);

  const exploreRows = useMemo<ExploreRow[]>(() => {
    const rows: ExploreRow[] = displayedPlaces
      .filter((p) => p.id !== heroPlace?.id)
      .map((p) => ({ kind: 'place', place: p, key: `place-${p.id}` }));
    if (heroPlace) {
      rows.unshift({ kind: 'hero', place: heroPlace, key: `hero-${heroPlace.id}` });
    }
    return rows;
  }, [displayedPlaces, heroPlace]);

  // Sắp lại danh sách chi tiết "Muốn đi" đúng theo savedIds — hủy tim là mất mục.
  const savedList = useMemo(
    () => savedIds.map((id) => savedDetails[String(id)]).filter((p): p is PlaceItem => Boolean(p)),
    [savedIds, savedDetails]
  );

  const savedRows = useMemo<ExploreRow[]>(
    () => savedList.map((p) => ({ kind: 'place', place: p, key: `saved-${p.id}` })),
    [savedList]
  );

  // Khi sang chế độ "Muốn đi": nạp chi tiết địa điểm THẬT theo id đã lưu
  // (không có dữ liệu cứng; những id đã có sẵn chi tiết thì bỏ qua).
  useEffect(() => {
    if (viewMode !== 'saved' || savedIds.length === 0) return undefined;
    let alive = true;
    const missing = savedIds.filter((id) => !savedDetails[String(id)]);
    if (missing.length > 0) {
      Promise.all(missing.map((id) => placeApi.getPlaceById(id).catch(() => null))).then((results) => {
        if (!alive) return;
        setSavedDetails((prev) => {
          const next = { ...prev };
          missing.forEach((id, idx) => {
            const found = results[idx];
            if (found) next[String(id)] = found;
          });
          return next;
        });
      });
    }
    return () => {
      alive = false;
    };
  }, [viewMode, savedIds]); // eslint-disable-line react-hooks/exhaustive-deps

  const scrollToTop = () => {
    scrollRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const handleDeleteSubmittedPlace = async (place: PlaceItem) => {
    const confirmed = await confirmDialog({
      title: 'Xóa địa điểm này?',
      message: `Địa điểm "${place.name}" sẽ bị xóa khỏi hệ thống và không thể khôi phục.`,
      confirmText: 'Xóa địa điểm',
      cancelText: 'Giữ lại',
      destructive: true,
    });
    if (!confirmed) return;

    setDeletingPlaceId(place.id);
    try {
      await placeApi.deletePlace(place.id);
      setMyPlaces((prev) => prev.filter((p) => p.id !== place.id));
      setPlaces((prev) => prev.filter((p) => p.id !== place.id));
      if (selectedPlace?.id === place.id) {
        setDetailModalVisible(false);
        setSelectedPlace(null);
      }
      showToast({
        kind: 'success',
        title: 'Đã xóa địa điểm',
        message: `Đã xóa "${place.name}" khỏi hệ thống.`,
      });
    } catch (err: any) {
      showToast({
        kind: 'error',
        title: 'Không thể xóa địa điểm',
        message: err?.response?.data?.message || err?.message || 'Vui lòng thử lại sau.',
      });
    } finally {
      setDeletingPlaceId(null);
    }
  };

  const renderSubmittedCard = (place: PlaceItem) => {
    const st = (place.status || 'PENDING_APPROVAL').toUpperCase();
    const isApproved = st === 'ACTIVE';
    const isRejected = st === 'REJECTED' || st === 'HIDDEN';
    const statusLabel = isApproved
      ? 'Đã duyệt công khai'
      : isRejected
      ? 'Từ chối / Đã ẩn'
      : 'Đang chờ Admin duyệt';
    const statusColor = isApproved ? '#059669' : isRejected ? '#DC2626' : '#D97706';
    const statusBg = isApproved ? '#ECFDF5' : isRejected ? '#FEF2F2' : '#FFFBEB';
    const statusBorder = isApproved ? '#A7F3D0' : isRejected ? '#FECACA' : '#FDE68A';

    return (
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={() => handleOpenPlaceDetail(place)}
        style={styles.submittedCard}>
        <View style={styles.submittedTopRow}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.submittedTitle} numberOfLines={2}>{place.name}</Text>
            <Text style={styles.submittedMeta} numberOfLines={1}>
              {[place.category || 'Tọa độ bản địa', place.city].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <View style={[styles.submittedBadge, { backgroundColor: statusBg, borderColor: statusBorder }]}>
            <Text style={[styles.submittedBadgeText, { color: statusColor }]}>{statusLabel}</Text>
          </View>
        </View>

        {place.address ? (
          <View style={styles.submittedAddrRow}>
            <FontAwesome name="map-marker" size={13} color={DS_COLOR.inkMuted} style={{ marginTop: 2 }} />
            <Text style={styles.submittedAddr} numberOfLines={2}>{place.address}</Text>
          </View>
        ) : null}

        {place.aiModerationNote ? (
          <View style={styles.submittedNoteBox}>
            <Text style={styles.submittedNoteLabel}>Ghi chú thẩm định:</Text>
            <Text style={styles.submittedNoteText}>{place.aiModerationNote}</Text>
          </View>
        ) : null}

        <View style={styles.submittedFooter}>
          <Text style={styles.submittedActionHint}>Chạm để xem chi tiết</Text>
          <View style={styles.submittedFooterActions}>
            <TouchableOpacity
              style={styles.submittedDeleteBtn}
              disabled={deletingPlaceId === place.id}
              onPress={(e) => {
                e.stopPropagation();
                void handleDeleteSubmittedPlace(place);
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel={`Xóa địa điểm ${place.name}`}>
              {deletingPlaceId === place.id ? (
                <ActivityIndicator size="small" color="#DC2626" />
              ) : (
                <>
                  <FontAwesome name="trash-o" size={13} color="#DC2626" />
                  <Text style={styles.submittedDeleteText}>Xóa</Text>
                </>
              )}
            </TouchableOpacity>
            <FontAwesome name="angle-right" size={16} color={DS_COLOR.inkMuted} />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderRow = ({ item }: { item: ExploreRow }) => {
    if (viewMode === 'submitted') {
      return renderSubmittedCard(item.place);
    }
    if (item.kind === 'hero') {
      return <FeaturedPlaceCard place={item.place} onPress={() => handleOpenPlaceDetail(item.place)} />;
    }
    return (
      <PlaceCard
        place={item.place}
        saved={savedIds.includes(item.place.id)}
        onPress={() => handleOpenPlaceDetail(item.place)}
        onToggleSave={() => handleToggleSave(item.place)}
      />
    );
  };

  const emptyState = () => {
    if (viewMode === 'submitted') {
      if (loadingMyPlaces) {
        return (
          <BrandedLoading
            title="Đang tải đề xuất của bạn"
            subtitle="Đang đồng bộ trạng thái duyệt từ hệ thống Wayfare."
          />
        );
      }
      return (
        <View style={styles.centerBox}>
          <FontAwesome name="map-pin" size={38} color={DS_COLOR.accent} />
          <Text style={styles.emptyTitle}>Bạn chưa đề xuất địa điểm nào</Text>
          <Text style={styles.emptySub}>
            Nhấn nút + bên dưới để đóng góp quán đẹp, danh thắng hoặc điểm check-in mới — bạn sẽ theo dõi được trạng thái Admin duyệt ngay tại đây.
          </Text>
        </View>
      );
    }
    if (viewMode === 'saved') {
      return (
        <View style={styles.centerBox}>
          <FontAwesome name="heart-o" size={40} color={DS_COLOR.accent} />
          <Text style={styles.emptyTitle}>Chưa có địa điểm nào được lưu</Text>
          <Text style={styles.emptySub}>
            Về tab Khám phá, nhấn nút tim trên địa điểm bạn thích — danh sách sẽ đồng bộ cả sang web.
          </Text>
        </View>
      );
    }
    if (loading) {
      return (
        <BrandedLoading
          title="Đang tải điểm đến"
          subtitle="Wayfare đang chuẩn bị những tọa độ du lịch đẹp nhất cho bạn."
        />
      );
    }
    if (hasConnectionError) {
      return (
        <View style={styles.centerBox}>
          <View style={styles.alertCard}>
            <FontAwesome name="cloud" size={32} color={DS_COLOR.accent} style={{ marginBottom: 10 }} />
            <Text style={styles.alertTitle}>Không thể tải điểm đến</Text>
            <Text style={styles.alertDesc}>
              Kiểm tra kết nối mạng rồi thử lại nhé. Danh sách điểm đến sẽ hiện ngay khi có dữ liệu.
            </Text>
            <TouchableOpacity style={styles.retryBtn} onPress={fetchPlaces}>
              <Text style={styles.retryBtnText}>Thử kết nối lại</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }
    return (
      <View style={styles.centerBox}>
        <FontAwesome name="compass" size={40} color={DS_COLOR.inkMuted} />
        <Text style={styles.emptyTitle}>Không tìm thấy địa điểm phù hợp</Text>
        <Text style={styles.emptySub}>Thử từ khoá khác, hoặc xoá bớt bộ lọc nhé.</Text>
        {isFiltering ? (
          <TouchableOpacity style={styles.retryBtn} onPress={handleResetAllFilters}>
            <Text style={styles.retryBtnText}>Xoá bộ lọc</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  };

  const submittedRows: ExploreRow[] = useMemo(
    () => myPlaces.map((place) => ({ kind: 'place' as const, place, key: `sub-${place.id}` })),
    [myPlaces]
  );

  return (
    <View style={styles.container}>
      <FlatList
        ref={scrollRef}
        data={viewMode === 'saved' ? savedRows : viewMode === 'submitted' ? submittedRows : exploreRows}
        keyExtractor={(item) => item.key}
        renderItem={renderRow}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        onScroll={tabBarVisibility.onScroll}
        scrollEventThrottle={16}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[DS_COLOR.accent]} />}
        onEndReached={viewMode === 'explore' ? loadMorePlaces : undefined}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <View style={[styles.feedHeader, isSmallScreen && { paddingHorizontal: 12 }]}>
            <SegmentedTabs
              items={[
                { key: 'explore', label: 'Khám phá' },
                { key: 'saved', label: savedIds.length > 0 ? `Muốn đi (${savedIds.length})` : 'Muốn đi' },
                { key: 'submitted', label: myPlaces.length > 0 ? `Đề xuất (${myPlaces.length})` : 'Đề xuất' },
              ]}
              value={viewMode}
              onChange={(key) => {
                if (key === 'submitted') {
                  void authStorage.getSession().then((session) => {
                    if (!session) {
                      authPrompt.open();
                      return;
                    }
                    setViewMode('submitted');
                    void fetchMyPlaces();
                    scrollRef.current?.scrollToOffset({ offset: 0, animated: false });
                  });
                  return;
                }
                setViewMode(key);
                scrollRef.current?.scrollToOffset({ offset: 0, animated: false });
              }}
            />

            {viewMode === 'explore' ? (
              <>
                <View style={styles.toolbarRow}>
                  <View style={styles.searchBox}>
                    <FontAwesome name="search" size={14} color={DS_COLOR.inkMuted} />
                    <TextInput
                      style={styles.searchInput}
                      placeholder="Tìm địa điểm, thành phố..."
                      placeholderTextColor={DS_COLOR.inkMuted}
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      onSubmitEditing={() => setDebouncedSearch(searchQuery)}
                      returnKeyType="search"
                      accessibilityLabel="Tìm kiếm địa điểm"
                    />
                    {fetching && places.length > 0 ? (
                      <ActivityIndicator size="small" color={DS_COLOR.accent} />
                    ) : searchQuery ? (
                      <TouchableOpacity
                        onPress={() => setSearchQuery('')}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        accessibilityLabel="Xoá từ khoá tìm kiếm">
                        <FontAwesome name="times-circle" size={15} color={DS_COLOR.inkMuted} />
                      </TouchableOpacity>
                    ) : null}
                  </View>

                  <TouchableOpacity
                    style={[styles.iconBtn, activeFilterCount > 0 && styles.iconBtnActive]}
                    activeOpacity={0.85}
                    onPress={() => setIsFilterOpen(true)}
                    accessibilityLabel={`Bộ lọc${activeFilterCount > 0 ? `, ${activeFilterCount} mục đang chọn` : ''}`}>
                    <FontAwesome
                      name="sliders"
                      size={16}
                      color={activeFilterCount > 0 ? DS_COLOR.accent : DS_COLOR.inkSecondary}
                    />
                    {activeFilterCount > 0 ? (
                      <View style={styles.filterBadge}>
                        <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.iconBtn}
                    activeOpacity={0.85}
                    onPress={() => setIsMapOpen(true)}
                    accessibilityLabel="Xem bản đồ địa điểm">
                    <FontAwesome name="map" size={16} color={DS_COLOR.inkSecondary} />
                  </TouchableOpacity>
                </View>

              </>
            ) : null}
          </View>
        }
        ListFooterComponent={
          <View style={styles.listFooter}>
            {loadingMorePlaces ? <ActivityIndicator size="small" color={DS_COLOR.accent} /> : null}
          </View>
        }
        ListEmptyComponent={emptyState()}
      />

      {/* Nút đề xuất địa điểm: hành động tạo mới duy nhất của trang */}
      {viewMode === 'explore' || viewMode === 'submitted' ? (
        <FAB onPress={() => setIsAddPlaceOpen(true)} accessibilityLabel="Đề xuất địa điểm mới" />
      ) : null}

      <ExploreFilterSheet
        visible={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        category={selectedCategory}
        onCategoryChange={(value) => {
          setSelectedCategory(value);
          scrollToTop();
        }}
        city={selectedCity}
        onCityChange={(value) => {
          setSelectedCity(value);
          if (value && value !== ALL) {
            const inferredRegion = getRegionByCity(value);
            if (inferredRegion && inferredRegion !== 'Khác') {
              setSelectedRegion(inferredRegion);
            }
          }
          scrollToTop();
        }}
        cities={
          selectedRegion === ALL
            ? knownCities
            : knownCities.filter((name) => getRegionByCity(name) === selectedRegion)
        }
        region={selectedRegion}
        onRegionChange={(value) => {
          setSelectedRegion(value);
          if (value !== ALL && selectedCity !== ALL && getRegionByCity(selectedCity) !== value) {
            setSelectedCity(ALL);
          }
          scrollToTop();
        }}
        budget={selectedBudget}
        onBudgetChange={setSelectedBudget}
        minRating={selectedMinRating}
        onMinRatingChange={setSelectedMinRating}
        sortBy={sortBy}
        onSortChange={handleSortChange}
        onReset={handleResetSheetFilters}
      />

      <PlaceDetailModal
        visible={detailModalVisible}
        place={selectedPlace}
        saved={Boolean(selectedPlace && savedIds.includes(selectedPlace.id))}
        onClose={() => setDetailModalVisible(false)}
        onToggleSave={() => selectedPlace && handleToggleSave(selectedPlace)}
        onAddToPlan={handleOpenAddToPlan}
        onRequireLogin={() => authPrompt.open()}
        onPressAuthor={(uid) => setSelectedUserId(uid)}
        onWriteCheckinPost={(place) => {
          setDetailModalVisible(false);
          router.push({
            pathname: '/(tabs)/community',
            params: { checkinPlaceId: String(place.id) },
          });
        }}
      />

      {/* ─── SUB-MODAL CHỌN LỊCH TRÌNH ───────────────────────── */}
      <Modal
        visible={addToPlanModalVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setAddToPlanModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCardBox}>
            {/* Header */}
            <View style={styles.modalCardHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {selectedPlanTrip && (
                  <TouchableOpacity onPress={() => setSelectedPlanTrip(null)} style={styles.backTripBtn}>
                    <FontAwesome name="arrow-left" size={14} color={DS_COLOR.inkSecondary} />
                  </TouchableOpacity>
                )}
                <View>
                  <Text style={styles.modalCardTitle}>
                    {selectedPlanTrip ? 'Lên lịch trình chi tiết' : 'Thêm vào Lịch trình'}
                  </Text>
                  <Text style={styles.modalCardSub}>
                    {selectedPlanTrip
                      ? `Chọn ngày & giờ cho "${selectedPlace?.name}"`
                      : `Chọn chuyến đi để thêm "${selectedPlace?.name}"`}
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setAddToPlanModalVisible(false)}>
                <FontAwesome name="times" size={18} color={DS_COLOR.inkMuted} />
              </TouchableOpacity>
            </View>

            {/* BƯỚC 1: CHỌN CHUYẾN ĐI */}
            {!selectedPlanTrip ? (
              loadingItineraries ? (
                <ActivityIndicator size="small" color={DS_COLOR.accent} style={{ marginVertical: 30 }} />
              ) : myItineraries.length === 0 ? (
                <View style={styles.noItineraryBox}>
                  <FontAwesome name="calendar-o" size={36} color={DS_COLOR.inkMuted} style={{ marginBottom: 10 }} />
                  <Text style={styles.noItineraryText}>
                    Bạn chưa có chuyến đi nào được lưu trên tài khoản này.
                  </Text>
                  <TouchableOpacity
                    style={styles.createTripBtn}
                    onPress={() => {
                      setAddToPlanModalVisible(false);
                      setDetailModalVisible(false);
                      router.push('/(tabs)/itinerary');
                    }}>
                    <Text style={styles.createTripBtnText}>+ Tạo lịch trình mới</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <ScrollView style={styles.itineraryList} showsVerticalScrollIndicator={false}>
                  {myItineraries.map((itinerary) => {
                    const daysTotal = getTripDaysCount(itinerary);
                    const stops = Array.isArray(itinerary.details)
                      ? itinerary.details.length
                      : itinerary.placesCount || 0;

                    return (
                      <TouchableOpacity
                        key={itinerary.id}
                        style={styles.itineraryChoiceItem}
                        onPress={() => handleSelectItineraryForPlan(itinerary)}>
                        <View style={styles.itineraryChoiceInfo}>
                          <Text style={styles.itineraryChoiceTitle} numberOfLines={1}>
                            {itinerary.title}
                          </Text>
                          <Text style={styles.itineraryChoiceDest}>
                            📍 {itinerary.destination} • {daysTotal} ngày • {stops} điểm
                          </Text>
                        </View>
                        <FontAwesome name="chevron-right" size={13} color={DS_COLOR.accent} />
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )
            ) : (
              /* BƯỚC 2: CHỌN NGÀY, GIỜ, GHI CHÚ */
              <ScrollView style={styles.planDetailScroll} showsVerticalScrollIndicator={false}>
                {/* Trip Banner */}
                <View style={styles.planTripBanner}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.planTripBannerLabel}>Chuyến đi đã chọn</Text>
                    <Text style={styles.planTripBannerTitle} numberOfLines={1}>
                      {selectedPlanTrip.title}
                    </Text>
                    <Text style={styles.planTripBannerSub}>
                      📍 {selectedPlanTrip.destination} • Thời lượng: {getTripDaysCount(selectedPlanTrip)} ngày
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setSelectedPlanTrip(null)} style={styles.changeTripBtn}>
                    <Text style={styles.changeTripBtnText}>Đổi</Text>
                  </TouchableOpacity>
                </View>

                {/* 1. Chọn Ngày */}
                <Text style={styles.planSectionLabel}>1. Ghé thăm vào ngày thứ mấy?</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.planDayRow}>
                  {Array.from({ length: getTripDaysCount(selectedPlanTrip) }).map((_, i) => {
                    const dayNum = i + 1;
                    const isSelected = selectedDayNumber === dayNum;
                    const dateStr = formatTripDayDate(selectedPlanTrip, dayNum);

                    return (
                      <TouchableOpacity
                        key={dayNum}
                        style={[styles.planDayChip, isSelected && styles.planDayChipActive]}
                        onPress={() => setSelectedDayNumber(dayNum)}>
                        <Text style={[styles.planDayChipTitle, isSelected && styles.planDayChipTitleActive]}>
                          Ngày {dayNum}
                        </Text>
                        {dateStr && (
                          <Text style={[styles.planDayChipDate, isSelected && styles.planDayChipDateActive]}>
                            {dateStr}
                          </Text>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                  <TouchableOpacity style={styles.planDayAddBtn} onPress={handleAddExtraDay}>
                    <Text style={styles.planDayAddBtnText}>+ Ngày {getTripDaysCount(selectedPlanTrip) + 1}</Text>
                  </TouchableOpacity>
                </ScrollView>

                {/* 2. Nhập giờ bắt đầu & kiểm tra trùng giờ trực tiếp */}
                <Text style={styles.planSectionLabel}>2. Giờ bắt đầu trong ngày</Text>
                {(() => {
                  const activeHHMM = normalizeHHMM(planCustomTime);
                  const activeConflict = selectedPlanTrip && activeHHMM
                    ? findTimeConflict(selectedPlanTrip.details, selectedDayNumber, activeHHMM)
                    : null;
                  const freeSlot = activeConflict
                    ? suggestNextFreeTime(selectedPlanTrip?.details, selectedDayNumber, activeHHMM || '08:30')
                    : null;
                  const hasInput = planCustomTime.trim().length > 0;
                  const isInvalid = hasInput && !activeHHMM;
                  return (
                    <View style={{ marginBottom: 10 }}>
                      <View
                        style={[
                          styles.customTimeRow,
                          activeConflict && styles.customTimeRowConflict,
                          isInvalid && styles.customTimeRowInvalid,
                        ]}>
                        <TextInput
                          style={[
                            styles.customTimeInput,
                            activeConflict && styles.customTimeInputConflict,
                          ]}
                          value={planCustomTime}
                          onChangeText={setPlanCustomTime}
                          placeholder="08:30"
                          maxLength={5}
                          keyboardType="numbers-and-punctuation"
                        />
                        <Text style={styles.customTimeHint}>
                          Định dạng 24h (HH:mm) • Tự kiểm tra trùng giờ
                        </Text>
                      </View>

                      <View style={styles.quickTimeRow}>
                        <Text style={styles.quickTimeLabel}>Gợi ý nhanh:</Text>
                        {['08:30', '10:00', '14:00', '16:00', '18:30', '20:00'].map((t) => {
                          const isSelected = activeHHMM === t;
                          const chipConflict = selectedPlanTrip
                            ? findTimeConflict(selectedPlanTrip.details, selectedDayNumber, t)
                            : null;
                          return (
                            <TouchableOpacity
                              key={t}
                              style={[
                                styles.quickTimeChip,
                                chipConflict && !isSelected && styles.quickTimeChipConflict,
                                isSelected && (chipConflict ? styles.quickTimeChipConflictActive : styles.quickTimeChipActive),
                              ]}
                              onPress={() => setPlanCustomTime(t)}>
                              {chipConflict && (
                                <View
                                  style={[
                                    styles.quickTimeDot,
                                    isSelected && styles.quickTimeDotActive,
                                  ]}
                                />
                              )}
                              <Text
                                style={[
                                  styles.quickTimeChipText,
                                  chipConflict && !isSelected && styles.quickTimeChipTextConflict,
                                  isSelected && (chipConflict ? styles.quickTimeChipTextConflict : styles.quickTimeChipTextActive),
                                ]}>
                                {t}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      {activeConflict ? (
                        <View style={styles.timeConflictBanner}>
                          <Text style={styles.timeConflictText}>
                            Giờ {activeConflict.hhmm} Ngày {selectedDayNumber} đã có "{activeConflict.existingTitle}".
                          </Text>
                          {freeSlot && (
                            <TouchableOpacity
                              onPress={() => setPlanCustomTime(freeSlot)}
                              style={styles.timeConflictBtn}>
                              <Text style={styles.timeConflictBtnText}>Dùng {freeSlot}</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      ) : activeHHMM ? (
                        <Text style={styles.timeOkText}>
                          ✓ Giờ {activeHHMM} còn trống — sẵn sàng thêm vào Ngày {selectedDayNumber}.
                        </Text>
                      ) : isInvalid ? (
                        <Text style={styles.timeErrorText}>
                          Vui lòng nhập giờ hợp lệ (HH:mm, ví dụ 08:30).
                        </Text>
                      ) : null}
                    </View>
                  );
                })()}

                {/* 3. Phân loại hoạt động */}
                <Text style={styles.planSectionLabel}>3. Loại hoạt động</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryRow}>
                  {['Tham quan', 'Ăn uống', 'Check-in', 'Vui chơi', 'Thư giãn'].map((cat) => {
                    const isSelected = planCategory === cat;
                    return (
                      <TouchableOpacity
                        key={cat}
                        style={[styles.categoryChip, isSelected && styles.categoryChipActive]}
                        onPress={() => setPlanCategory(cat)}>
                        <Text style={[styles.categoryChipText, isSelected && styles.categoryChipTextActive]}>
                          {cat}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {/* 4. Chi phí dự kiến */}
                <Text style={styles.planSectionLabel}>4. Chi phí dự kiến (VNĐ)</Text>
                <TextInput
                  style={styles.costInput}
                  keyboardType="numeric"
                  value={planCost}
                  onChangeText={setPlanCost}
                  placeholder="0 (Miễn phí)"
                />

                {/* 5. Ghi chú hoạt động */}
                <Text style={styles.planSectionLabel}>5. Ghi chú kế hoạch</Text>
                <TextInput
                  style={styles.noteInput}
                  multiline
                  numberOfLines={2}
                  value={planNote}
                  onChangeText={setPlanNote}
                  placeholder="VD: Chụp ảnh góc đẹp, thưởng thức cà phê..."
                />

                {/* Action Buttons */}
                <View style={styles.planActionRow}>
                  <TouchableOpacity style={styles.planBackBtn} onPress={() => setSelectedPlanTrip(null)}>
                    <Text style={styles.planBackBtnText}>Quay lại</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.planConfirmBtn, submittingPlan && { opacity: 0.6 }]}
                    disabled={submittingPlan}
                    onPress={handleConfirmAddPlaceToItinerary}>
                    {submittingPlan ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.planConfirmBtnText}>
                        Xác nhận thêm (Ngày {selectedDayNumber})
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* ─── MODAL BẢN ĐỒ TƯƠNG TÁC & GPS ─────────────────────── */}
      <ExploreMapModal
        visible={isMapOpen}
        places={places}
        onClose={() => setIsMapOpen(false)}
        onOpenPlaceDetail={(place) => {
          setIsMapOpen(false);
          handleOpenPlaceDetail(place);
        }}
      />

      {/* ─── MODAL ĐỀ XUẤT ĐỊA ĐIỂM MỚI ─────────────────────── */}
      <AddPlaceModal
        visible={isAddPlaceOpen}
        onClose={() => setIsAddPlaceOpen(false)}
        onPlaceCreated={(newPlace) => {
          setMyPlaces((prev) => [newPlace, ...prev.filter((p) => p.id !== newPlace.id)]);
          if (newPlace.status === 'ACTIVE') {
            setPlaces((prev) => [newPlace, ...prev]);
            setSelectedPlace(newPlace);
            setDetailModalVisible(true);
          } else {
            setViewMode('submitted');
          }
        }}
      />

      {/* ─── MODAL HỒ SƠ CÔNG KHAI THÀNH VIÊN ───────────────── */}
      <UserProfileModal
        visible={selectedUserId != null}
        userId={selectedUserId}
        onClose={() => setSelectedUserId(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DS_COLOR.bg,
  },
  list: {
    paddingBottom: 116,
  },
  listFooter: {
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedHeader: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 14,
    backgroundColor: DS_COLOR.surface,
    borderBottomWidth: 1,
    borderBottomColor: DS_COLOR.line,
    marginBottom: 14,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    borderRadius: DS_RADIUS.pill,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 18,
    color: DS_COLOR.ink,
    paddingVertical: 0,
    textAlignVertical: 'center',
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' as any } : null),
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnActive: {
    backgroundColor: DS_COLOR.accentSoft,
  },
  filterBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: DS_COLOR.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  centerBox: {
    padding: 30,
    alignItems: 'center',
  },
  alertCard: {
    backgroundColor: DS_COLOR.surface,
    padding: 20,
    borderRadius: DS_RADIUS.lg,
    borderWidth: 1,
    borderColor: DS_COLOR.line,
    alignItems: 'center',
    width: '100%',
  },
  alertTitle: {
    fontSize: DS_TYPE.body,
    fontWeight: '600',
    color: DS_COLOR.ink,
  },
  alertDesc: {
    fontSize: DS_TYPE.meta,
    color: DS_COLOR.inkSecondary,
    marginVertical: 6,
    textAlign: 'center',
    lineHeight: 19,
  },
  retryBtn: {
    backgroundColor: DS_COLOR.accent,
    minHeight: 44,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: DS_RADIUS.md,
    marginTop: 8,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: DS_TYPE.meta,
  },
  emptyTitle: {
    fontSize: DS_TYPE.title,
    fontWeight: '600',
    color: DS_COLOR.ink,
    marginTop: 12,
    textAlign: 'center',
  },
  emptySub: {
    fontSize: DS_TYPE.meta,
    color: DS_COLOR.inkMuted,
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 19,
  },
  // Sub-modal chọn lịch trình
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCardBox: {
    width: '100%',
    backgroundColor: DS_COLOR.surface,
    borderRadius: DS_RADIUS.lg,
    padding: 20,
    maxHeight: '80%',
  },
  modalCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  modalCardTitle: {
    fontSize: DS_TYPE.title,
    fontWeight: '700',
    color: DS_COLOR.ink,
  },
  modalCardSub: {
    fontSize: DS_TYPE.caption,
    color: DS_COLOR.inkMuted,
    marginBottom: 12,
    marginTop: 2,
  },
  backTripBtn: {
    width: 32,
    height: 32,
    borderRadius: DS_RADIUS.sm,
    backgroundColor: DS_COLOR.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createTripBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: DS_RADIUS.md,
    backgroundColor: DS_COLOR.accent,
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createTripBtnText: {
    color: '#FFFFFF',
    fontSize: DS_TYPE.meta,
    fontWeight: '600',
  },
  noItineraryBox: {
    padding: 24,
    alignItems: 'center',
  },
  noItineraryText: {
    color: DS_COLOR.inkMuted,
    textAlign: 'center',
    fontSize: DS_TYPE.meta,
    marginBottom: 8,
  },
  itineraryList: {
    maxHeight: 280,
  },
  itineraryChoiceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: DS_RADIUS.md,
    backgroundColor: DS_COLOR.surfaceMuted,
    marginBottom: 8,
  },
  itineraryChoiceInfo: {
    flex: 1,
  },
  itineraryChoiceTitle: {
    fontSize: DS_TYPE.meta,
    fontWeight: '600',
    color: DS_COLOR.ink,
  },
  itineraryChoiceDest: {
    fontSize: DS_TYPE.caption,
    color: DS_COLOR.inkMuted,
    marginTop: 2,
  },
  // Step 2 styles
  planDetailScroll: {
    maxHeight: 460,
  },
  planTripBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: DS_RADIUS.md,
    backgroundColor: DS_COLOR.accentSoft,
    marginBottom: 14,
  },
  planTripBannerLabel: {
    fontSize: DS_TYPE.caption,
    fontWeight: '700',
    color: DS_COLOR.accent,
    textTransform: 'uppercase',
  },
  planTripBannerTitle: {
    fontSize: DS_TYPE.meta,
    fontWeight: '600',
    color: DS_COLOR.ink,
    marginTop: 2,
  },
  planTripBannerSub: {
    fontSize: DS_TYPE.caption,
    color: DS_COLOR.inkSecondary,
    marginTop: 2,
  },
  changeTripBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: DS_RADIUS.sm,
    backgroundColor: DS_COLOR.surface,
  },
  changeTripBtnText: {
    fontSize: DS_TYPE.caption,
    fontWeight: '600',
    color: DS_COLOR.accent,
  },
  planSectionLabel: {
    fontSize: DS_TYPE.meta,
    fontWeight: '600',
    color: DS_COLOR.inkSecondary,
    marginBottom: 6,
    marginTop: 8,
  },
  planDayRow: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  planDayChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: DS_RADIUS.sm,
    backgroundColor: DS_COLOR.surfaceMuted,
    alignItems: 'center',
    marginRight: 8,
    minWidth: 70,
  },
  planDayChipActive: {
    backgroundColor: DS_COLOR.accent,
  },
  planDayChipTitle: {
    fontSize: DS_TYPE.meta,
    fontWeight: '600',
    color: DS_COLOR.ink,
  },
  planDayChipTitleActive: {
    color: '#FFFFFF',
  },
  planDayChipDate: {
    fontSize: DS_TYPE.caption,
    color: DS_COLOR.inkMuted,
    marginTop: 2,
  },
  planDayChipDateActive: {
    color: 'rgba(255, 255, 255, 0.85)',
  },
  planDayAddBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: DS_RADIUS.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: DS_COLOR.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planDayAddBtnText: {
    fontSize: DS_TYPE.caption,
    fontWeight: '600',
    color: DS_COLOR.accent,
  },
  customTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
    padding: 10,
    borderRadius: DS_RADIUS.md,
    backgroundColor: DS_COLOR.surfaceMuted,
    borderWidth: 1,
    borderColor: DS_COLOR.line,
  },
  customTimeRowConflict: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  customTimeRowInvalid: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FDA4AF',
  },
  customTimeInput: {
    width: 88,
    height: 38,
    borderRadius: DS_RADIUS.sm,
    backgroundColor: DS_COLOR.surface,
    borderWidth: 1,
    borderColor: DS_COLOR.line,
    paddingHorizontal: 10,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '700',
    color: DS_COLOR.ink,
  },
  customTimeInputConflict: {
    borderColor: '#D97706',
  },
  customTimeHint: {
    flex: 1,
    fontSize: 11,
    color: DS_COLOR.inkMuted,
  },
  quickTimeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  quickTimeLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: DS_COLOR.inkMuted,
    marginRight: 2,
  },
  quickTimeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: DS_COLOR.line,
    backgroundColor: DS_COLOR.surface,
  },
  quickTimeChipActive: {
    backgroundColor: DS_COLOR.accent,
    borderColor: DS_COLOR.accent,
  },
  quickTimeChipConflict: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  quickTimeChipConflictActive: {
    backgroundColor: '#FEF3C7',
    borderColor: '#D97706',
    borderWidth: 1.5,
  },
  quickTimeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F59E0B',
  },
  quickTimeDotActive: {
    backgroundColor: '#D97706',
  },
  quickTimeChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: DS_COLOR.inkSecondary,
  },
  quickTimeChipTextActive: {
    color: '#FFFFFF',
  },
  quickTimeChipTextConflict: {
    color: '#92400E',
  },
  timeConflictBanner: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  timeConflictText: {
    flex: 1,
    fontSize: 12,
    color: '#92400E',
    fontWeight: '600',
  },
  timeConflictBtn: {
    backgroundColor: '#D97706',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  timeConflictBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  timeOkText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#047857',
    paddingHorizontal: 2,
  },
  timeErrorText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#BE123C',
    paddingHorizontal: 2,
  },
  categoryRow: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  categoryChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: DS_RADIUS.pill,
    backgroundColor: DS_COLOR.surfaceMuted,
    marginRight: 6,
  },
  categoryChipActive: {
    backgroundColor: DS_COLOR.accent,
  },
  categoryChipText: {
    fontSize: DS_TYPE.caption,
    fontWeight: '500',
    color: DS_COLOR.inkSecondary,
  },
  categoryChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  costInput: {
    height: 40,
    borderRadius: DS_RADIUS.sm,
    backgroundColor: DS_COLOR.surfaceMuted,
    paddingHorizontal: 12,
    fontSize: DS_TYPE.meta,
    fontWeight: '600',
    color: DS_COLOR.ink,
    marginBottom: 8,
  },
  noteInput: {
    height: 58,
    borderRadius: DS_RADIUS.sm,
    backgroundColor: DS_COLOR.surfaceMuted,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: DS_TYPE.meta,
    color: DS_COLOR.ink,
    marginBottom: 14,
    textAlignVertical: 'top',
  },
  planActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
    marginBottom: 10,
  },
  planBackBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: DS_RADIUS.md,
    backgroundColor: DS_COLOR.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planBackBtnText: {
    fontSize: DS_TYPE.meta,
    fontWeight: '600',
    color: DS_COLOR.inkSecondary,
  },
  planConfirmBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: DS_RADIUS.md,
    backgroundColor: DS_COLOR.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planConfirmBtnText: {
    fontSize: DS_TYPE.meta,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  submittedCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 14,
    borderRadius: DS_RADIUS.lg,
    backgroundColor: DS_COLOR.surface,
    borderWidth: 1,
    borderColor: DS_COLOR.line,
  },
  submittedTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  submittedTitle: {
    fontSize: DS_TYPE.body,
    fontWeight: '700',
    color: DS_COLOR.ink,
    marginBottom: 2,
  },
  submittedMeta: {
    fontSize: DS_TYPE.meta,
    color: DS_COLOR.inkSecondary,
  },
  submittedBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  submittedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  submittedAddrRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginBottom: 8,
  },
  submittedAddr: {
    flex: 1,
    fontSize: DS_TYPE.meta,
    color: DS_COLOR.inkSecondary,
    lineHeight: 18,
  },
  submittedNoteBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: DS_RADIUS.md,
    borderWidth: 1,
    borderColor: DS_COLOR.line,
    padding: 10,
    marginBottom: 8,
  },
  submittedNoteLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: DS_COLOR.inkSecondary,
    marginBottom: 2,
  },
  submittedNoteText: {
    fontSize: 12,
    color: DS_COLOR.ink,
    lineHeight: 17,
  },
  submittedFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: DS_COLOR.line,
  },
  submittedActionHint: {
    fontSize: 12,
    fontWeight: '600',
    color: DS_COLOR.accent,
  },
  submittedFooterActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  submittedDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  submittedDeleteText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
  },
});
