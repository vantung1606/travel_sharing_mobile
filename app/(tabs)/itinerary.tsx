import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandedLoading } from '@/components/BrandedLoading';
import { confirmDialog } from '@/components/ConfirmDialog';
import { CreateTripActionSheet } from '@/components/itinerary/CreateTripActionSheet';
import { ItineraryShareSheet } from '@/components/itinerary/ItineraryShareSheet';
import { TripActionSheet } from '@/components/itinerary/TripActionSheet';
import { TripCard } from '@/components/itinerary/TripCard';
import { ItineraryDetailModal } from '@/components/ItineraryDetailModal';
import { Text, TextInput } from '@/components/Themed';
import { showToast } from '@/components/Toast';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FilterDropdown } from '@/components/ui/FilterDropdown';
import { FAB } from '@/components/ui/FAB';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { DS_COLOR, DS_RADIUS, DS_TYPE } from '@/constants/DesignSystem';
import {
  itineraryApi,
  ItineraryDetailItem,
  ItineraryItem,
  placeApi,
  PlaceItem,
  uploadApi,
} from '@/src/services/api';
import { aiService } from '@/src/services/aiService';
import { authStorage } from '@/src/services/authStorage';
import { chatSocket } from '@/src/services/chatSocket';
import { computeItineraryStatus } from '@/src/utils/itinerary';
import { tabBarVisibility } from '@/src/services/tabBarVisibility';

// ─── PRESET COVERS ──────────────────────────────────────────
const COVER_PRESETS = [
  { label: 'Đà Lạt Săn Mây', url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80' },
  { label: 'Đà Nẵng Biển Xanh', url: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=1200&q=80' },
  { label: 'Phú Quốc Hoàng Hôn', url: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1200&q=80' },
  { label: 'Hà Giang Hùng Vĩ', url: 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=1200&q=80' },
  { label: 'Ninh Bình Non Nước', url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80' },
  { label: 'Sa Pa Ruộng Bậc Thang', url: 'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=1200&q=80' },
];

// Khớp 100% với Web AITripGeneratorModal.jsx INTEREST_OPTIONS
const AI_INTEREST_OPTIONS = [
  { id: 'checkin', label: '📸 Check-in sống ảo' },
  { id: 'food', label: '🍜 Ẩm thực bản địa' },
  { id: 'beach', label: '🏖️ Nghỉ dưỡng & Biển' },
  { id: 'culture', label: '🏛️ Văn hóa & Di sản' },
  { id: 'trekking', label: '🧭 Trekking & Phượt' },
  { id: 'nightlife', label: '🎵 Phố đêm & Vui chơi' },
  { id: 'healing', label: '🌿 Chữa lành & Thư giãn' },
  { id: 'shopping', label: '🛍️ Mua sắm & Chợ' },
];

// Khớp 100% với Web COMPANION OPTIONS
const COMPANION_OPTIONS = [
  { id: 'solo', label: 'Cá nhân (Solo)' },
  { id: 'couple', label: 'Cặp đôi' },
  { id: 'friends', label: 'Bạn bè' },
  { id: 'family', label: 'Gia đình' },
];

// Khớp 100% với Web 4 BUDGET TIERS
const BUDGET_TIERS = [
  { id: 1, label: 'Tiết kiệm / Phượt', range: '2.5 - 4.0 Triệu VNĐ', budgetVal: 3500000 },
  { id: 2, label: 'Tiêu chuẩn / Cân bằng', range: '4.0 - 7.0 Triệu VNĐ', budgetVal: 5500000 },
  { id: 3, label: 'Cao cấp / Thoải mái', range: '7.0 - 12.0 Triệu VNĐ', budgetVal: 9000000 },
  { id: 4, label: 'Nghỉ dưỡng VIP', range: '15.0+ Triệu VNĐ', budgetVal: 16000000 },
];

// Format số tiền có dấu phẩy hàng nghìn
function formatCurrency(num: number | string): string {
  if (!num) return '0';
  const clean = String(num).replace(/\D/g, '');
  if (!clean) return '0';
  return Number(clean).toLocaleString('en-US');
}

function localDateAfter(days: number): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function tripDayCount(start: string, end: string): number | null {
  const parse = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.toISOString().slice(0, 10) === value ? date.getTime() : null;
  };
  const first = parse(start);
  const last = parse(end);
  if (first === null || last === null || last < first) return null;
  return Math.round((last - first) / 86400000) + 1;
}

function normalizeLocalTime(rawTime: unknown, fallback = '08:00:00'): string {
  const str = String(rawTime || '').trim();
  const match = str.match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
  if (match) {
    const h = Number(match[1]);
    const m = Number(match[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
    }
  }
  return fallback;
}

type ManualStop = { id: number; time: string; name: string; address: string; cost: string; note: string };
type ManualDay = { title: string; stops: ManualStop[] };

export default function ItineraryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; itineraryId?: string }>();
  const { width: screenWidth } = useWindowDimensions();
  const isSmallScreen = screenWidth < 380;

  // ─── MAIN DATA STATE ─────────────────────────────────────
  const [itineraries, setItineraries] = useState<ItineraryItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'upcoming' | 'completed' | 'all'>('upcoming');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeFilterTag, setActiveFilterTag] = useState<string>('all');
  const [sortOption, setSortOption] = useState<'nearest' | 'newest' | 'budget_low' | 'duration'>('newest');
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);

  // ─── ACTION SHEETS STATE ─────────────────────────────────
  const [actionSheetVisible, setActionSheetVisible] = useState<boolean>(false);
  const [actionSheetItem, setActionSheetItem] = useState<ItineraryItem | null>(null);
  const [createSheetVisible, setCreateSheetVisible] = useState<boolean>(false);

  // ─── MODAL DETAIL STATE ──────────────────────────────────
  const [detailModalVisible, setDetailModalVisible] = useState<boolean>(false);
  const [selectedItinerary, setSelectedItinerary] = useState<ItineraryItem | null>(null);
  const [shareSheetItem, setShareSheetItem] = useState<ItineraryItem | null>(null);
  const [suggestedPlaces, setSuggestedPlaces] = useState<PlaceItem[]>([]);
  const [pickPlaceForTrip, setPickPlaceForTrip] = useState<PlaceItem | null>(null);
  const [addingSuggestedToTrip, setAddingSuggestedToTrip] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    placeApi.getPlacesPaged({ page: 0, size: 8 })
      .then((res) => {
        if (active && res?.items?.length) {
          setSuggestedPlaces(res.items.slice(0, 8));
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const handleConfirmAddSuggestedPlace = async (trip: ItineraryItem) => {
    if (!pickPlaceForTrip || !trip?.id || addingSuggestedToTrip) return;
    setAddingSuggestedToTrip(true);
    try {
      const existingCount = Array.isArray(trip.details) ? trip.details.filter(d => Number(d.dayNumber) === 1).length : 0;
      await itineraryApi.addDetail(trip.id, {
        placeId: pickPlaceForTrip.id,
        locationName: pickPlaceForTrip.name,
        locationAddress: pickPlaceForTrip.address || `${pickPlaceForTrip.city || 'Việt Nam'}, Việt Nam`,
        category: pickPlaceForTrip.category || 'Khám phá',
        dayNumber: 1,
        visitOrder: existingCount + 1,
        startTime: '09:00:00',
        estimatedCost: Number(pickPlaceForTrip.ticketPrice) || 0,
      });
      await fetchItineraries();
      showToast({
        kind: 'success',
        title: 'Đã thêm vào lịch',
        message: `Đã thêm "${pickPlaceForTrip.name}" vào "${trip.title}".`,
      });
      setPickPlaceForTrip(null);
    } catch (e: any) {
      showToast({
        kind: 'error',
        title: 'Không thể thêm điểm dừng',
        message: e?.message || 'Vui lòng thử lại sau.',
      });
    } finally {
      setAddingSuggestedToTrip(false);
    }
  };

  useEffect(() => {
    const id = Number(params.id || params.itineraryId);
    if (!Number.isSafeInteger(id) || id <= 0) return;
    let current = true;
    itineraryApi.getItineraryById(id).then(itinerary => {
      if (current) { setSelectedItinerary(itinerary); setDetailModalVisible(true); }
    }).catch(() => { if (current) showToast({ kind: 'error', title: 'Không mở được lịch trình' }); })
      .finally(() => { if (current) router.setParams({ id: undefined, itineraryId: undefined }); });
    return () => { current = false; };
  }, [params.id, params.itineraryId, router]);

  // ─── MODAL MANUAL TRIP STATE ─────────────────────────────
  const [manualModalVisible, setManualModalVisible] = useState<boolean>(false);
  const [manualTitle, setManualTitle] = useState<string>('');
  const [manualDest, setManualDest] = useState<string>('');
  const [manualStartDate, setManualStartDate] = useState<string>(() => localDateAfter(2));
  const [manualEndDate, setManualEndDate] = useState<string>(() => localDateAfter(4));
  const manualDays = tripDayCount(manualStartDate, manualEndDate) || 0;
  const [manualBudgetFormatted, setManualBudgetFormatted] = useState<string>('5,000,000');
  const [manualCover, setManualCover] = useState<string>(COVER_PRESETS[0].url);
  const [aiCover, setAiCover] = useState<string>('');
  const [uploadingCover, setUploadingCover] = useState<boolean>(false);
  const [manualGroup, setManualGroup] = useState<string>('solo');
  const [manualTravelStyle, setManualTravelStyle] = useState<string>('Nghỉ dưỡng & Khám phá');
  const [manualIsPublic, setManualIsPublic] = useState<boolean>(true);
  const [manualDayEdits, setManualSchedule] = useState<ManualDay[]>([]);
  const manualSchedule = Array.from({ length: Math.min(manualDays, 30) }, (_, index) => manualDayEdits[index] || { title: '', stops: [] });
  const [submittingManual, setSubmittingManual] = useState<boolean>(false);

  // ─── MODAL WANDERAI TRIP GENERATOR STATE ─────────────────
  const [aiModalVisible, setAiModalVisible] = useState<boolean>(false);
  const [aiDest, setAiDest] = useState<string>('Đà Lạt');
  const [aiStartDate, setAiStartDate] = useState<string>(() => localDateAfter(2));
  const [aiEndDate, setAiEndDate] = useState<string>(() => localDateAfter(4));
  const aiDays = tripDayCount(aiStartDate, aiEndDate) || 0;
  const [aiCompanion, setAiCompanion] = useState<string>('couple');
  const [aiBudgetTier, setAiBudgetTier] = useState<number>(2);
  const [aiSelectedInterests, setAiSelectedInterests] = useState<string[]>(['checkin', 'food', 'culture']);
  const [aiCustomNote, setAiCustomNote] = useState<string>('');
  const [isAiGenerating, setIsAiGenerating] = useState<boolean>(false);
  const [aiProgress, setAiProgress] = useState<number>(0);
  const [aiCurrentStep, setAiCurrentStep] = useState<string>('');

  const updateManualDay = (index: number, update: (day: ManualDay) => ManualDay) => {
    setManualSchedule(previous => Array.from({ length: Math.max(previous.length, index + 1) }, (_, dayIndex) => {
      const day = previous[dayIndex] || { title: '', stops: [] };
      return dayIndex === index ? update(day) : day;
    }));
  };

  const updateManualStop = (dayIndex: number, stopId: number, field: keyof Omit<ManualStop, 'id'>, value: string) => {
    updateManualDay(dayIndex, day => ({
      ...day,
      stops: day.stops.map(stop => stop.id === stopId ? { ...stop, [field]: value } : stop),
    }));
  };

  const openManualForm = () => {
    if (manualStartDate < localDateAfter(0)) {
      setManualStartDate(localDateAfter(2));
      setManualEndDate(localDateAfter(4));
    }
    setManualModalVisible(true);
  };

  const openAiForm = (destination?: string, days?: number) => {
    setAiStartDate(localDateAfter(2));
    setAiEndDate(localDateAfter(days ? days + 1 : 4));
    if (destination) setAiDest(destination);
    setAiModalVisible(true);
  };

  // ─── DATA FETCHING (LẤY TỪ CSDL MYSQL QUA API) ─────────────
  const fetchItineraries = useCallback(async () => {
    try {
      const session = await authStorage.getSession();
      let list: ItineraryItem[] = [];
      if (session?.email) {
        list = await itineraryApi.getMyItineraries();
      } else {
        list = [];
      }
      setItineraries(list || []);
    } catch (e) {
      console.warn('Fetch my itineraries error:', e);
      setItineraries([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Realtime WebSocket + AppState + đồng bộ nền cho Lịch trình
  useFocusEffect(useCallback(() => {
    let alive = true;
    let unsubNotif: (() => void) | undefined;

    void authStorage.getSession().then((session) => {
      if (!alive || !session?.id || !session?.email) return;
      chatSocket.connect();
      unsubNotif = chatSocket.subscribeToNotifications(session.id, session.email, () => {
        void fetchItineraries();
      });
    });

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void fetchItineraries();
      }
    });

    const liveTimer = setInterval(() => {
      void fetchItineraries();
    }, 25000);

    return () => {
      alive = false;
      unsubNotif?.();
      appSub.remove();
      clearInterval(liveTimer);
    };
  }, [fetchItineraries]));

  useEffect(() => {
    // Fetching on mount synchronizes this screen with the server source of truth.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchItineraries();
  }, [fetchItineraries]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchItineraries();
  };

  // ─── TAB COUNTS ──────────────────────────────────────────
  const tabCounts = useMemo(() => {
    const list = itineraries || [];
    let upcomingCount = 0;
    let completedCount = 0;

    list.forEach((i) => {
      const { statusKey } = computeItineraryStatus(i);
      if (statusKey === 'completed') {
        completedCount++;
      } else if (statusKey === 'upcoming' || statusKey === 'ongoing') {
        upcomingCount++;
      }
    });

    return {
      upcoming: upcomingCount,
      completed: completedCount,
      all: list.length,
    };
  }, [itineraries]);

  // ─── FILTERED ITINERARIES ────────────────────────────────
  const filteredItineraries = useMemo(() => {
    return (itineraries || []).filter((itin) => {
      const { statusKey } = computeItineraryStatus(itin);

      // Tab match: Sắp tới bao gồm cả chuyến đi trong tương lai lẫn đang diễn ra
      if (activeTab === 'upcoming' && statusKey !== 'upcoming' && statusKey !== 'ongoing') {
        return false;
      }
      if (activeTab === 'completed' && statusKey !== 'completed') {
        return false;
      }

      // Filter tag
      if (activeFilterTag === 'ai' && !itin.isAiGenerated) return false;
      const groupLower = (itin.groupType || '').toLowerCase();
      if (activeFilterTag === 'group' && !groupLower.includes('nhóm') && !groupLower.includes('bạn bè')) return false;
      if (activeFilterTag === 'family' && !groupLower.includes('gia đình')) return false;

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = itin.title?.toLowerCase().includes(q);
        const matchDest = itin.destination?.toLowerCase().includes(q);
        const matchPlaces = itin.placesList?.some(p => p.toLowerCase().includes(q));
        if (!matchTitle && !matchDest && !matchPlaces) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortOption === 'budget_low') {
        return (a.budgetTotal || 0) - (b.budgetTotal || 0);
      }
      if (sortOption === 'duration') {
        const dA = a.startDate && a.endDate ? Math.max(1, Math.round((new Date(a.endDate).getTime() - new Date(a.startDate).getTime()) / 86400000) + 1) : 1;
        const dB = b.startDate && b.endDate ? Math.max(1, Math.round((new Date(b.endDate).getTime() - new Date(b.startDate).getTime()) / 86400000) + 1) : 1;
        return dB - dA;
      }
      if (sortOption === 'nearest') {
        const tA = a.startDate ? new Date(a.startDate).getTime() : Number.MAX_SAFE_INTEGER;
        const tB = b.startDate ? new Date(b.startDate).getTime() : Number.MAX_SAFE_INTEGER;
        return tA - tB;
      }
      return (Number(b.id) || 0) - (Number(a.id) || 0);
    });
  }, [itineraries, activeTab, activeFilterTag, searchQuery, sortOption]);

  // ─── ACTION HANDLERS ─────────────────────────────────────
  const handleOpenDetail = async (itin: ItineraryItem) => {
    setSelectedItinerary(itin);
    setDetailModalVisible(true);
    try {
      const full = await itineraryApi.getItineraryById(itin.id);
      if (full) {
        setSelectedItinerary(full);
      }
    } catch (e) {
      console.warn('Fetch detail error:', e);
    }
  };

  const handleShareTrip = (itin: ItineraryItem) => {
    setShareSheetItem(itin);
  };

  const handleDeleteTrip = async (itin: ItineraryItem) => {
    const confirmed = await confirmDialog({
      title: 'Xóa lịch trình?',
      message: `Chuyến đi "${itin.title}" sẽ bị xóa vĩnh viễn.\n\nLưu ý: Nhóm chat gắn với lịch trình này (nếu có) cũng sẽ bị xóa cùng.`,
      confirmText: 'Xóa',
      destructive: true,
    });
    if (!confirmed) return;

    try {
      await itineraryApi.deleteItinerary(itin.id);
      showToast({
        kind: 'success',
        title: 'Đã xóa lịch trình',
        message: `Chuyến đi "${itin.title}" đã được xóa khỏi tài khoản.`,
      });
      if (selectedItinerary?.id === itin.id) {
        setDetailModalVisible(false);
      }
      fetchItineraries();
    } catch {
      showToast({
        kind: 'error',
        title: 'Xóa thất bại',
        message: 'Không thể xóa lịch trình này.',
      });
    }
  };

  const handleToggleVisibility = async (itin: ItineraryItem) => {
    try {
      const nextPublic = !(itin.isPublic !== false);
      const updated = await itineraryApi.toggleVisibility(itin.id, nextPublic);
      setItineraries(prev =>
        prev.map(it => (it.id === itin.id ? { ...it, isPublic: updated.isPublic } : it))
      );
      showToast({
        kind: 'success',
        title: nextPublic ? 'Đã công khai lịch trình!' : 'Đã chuyển sang riêng tư!',
        message: nextPublic
          ? 'Mọi người có thể khám phá chuyến đi của bạn.'
          : 'Lịch trình chỉ hiển thị với bạn.',
      });
    } catch (e: any) {
      showToast({
        kind: 'error',
        title: 'Lỗi cập nhật hiển thị',
        message: e?.message || 'Không thể đổi chế độ hiển thị.',
      });
    }
  };

  // ─── CHỌN & UPLOAD ẢNH BÌA LÊN CLOUDINARY ─────────────────
  const pickAndUploadCover = async (onUploaded: (cloudUrl: string) => void) => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') {
        showToast({
          kind: 'info',
          title: 'Cần quyền thư viện ảnh',
          message: 'Vui lòng cấp quyền truy cập ảnh để tải ảnh bìa lên Cloud.',
        });
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.85,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) return;
      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > 15 * 1024 * 1024) {
        showToast({
          kind: 'error',
          title: 'Ảnh quá lớn',
          message: 'Dung lượng ảnh bìa tối đa 15MB.',
        });
        return;
      }

      setUploadingCover(true);
      const cloudUrl = await uploadApi.uploadSingle(
        asset.uri,
        asset.fileName || undefined,
        asset.mimeType || undefined
      );
      if (cloudUrl) {
        onUploaded(cloudUrl);
        showToast({
          kind: 'success',
          title: 'Đã tải ảnh bìa lên Cloud',
          message: 'Ảnh bìa đã được lưu trữ an toàn trên Cloudinary.',
        });
      }
    } catch (err: any) {
      showToast({
        kind: 'error',
        title: 'Tải ảnh bìa thất bại',
        message: err?.message || 'Không thể tải ảnh bìa lên Cloudinary. Vui lòng thử lại.',
      });
    } finally {
      setUploadingCover(false);
    }
  };

  const ensureCloudCoverUrl = async (rawUrl: string, fallbackUrl: string): Promise<string> => {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) return fallbackUrl;
    if (/^(file|content|ph):\/\//i.test(trimmed)) {
      const uploaded = await uploadApi.uploadSingle(trimmed);
      return uploaded || fallbackUrl;
    }
    return trimmed;
  };

  const handlePickCoverImage = () => pickAndUploadCover(setManualCover);
  const handlePickAiCoverImage = () => pickAndUploadCover(setAiCover);

  // ─── MANUAL TRIP CREATION ────────────────────────────────
  const handleCreateManualTrip = async () => {
    if (!manualTitle.trim() || !manualDest.trim()) {
      showToast({
        kind: 'error',
        title: 'Thiếu thông tin',
        message: 'Vui lòng nhập tên chuyến đi và điểm đến chính.',
      });
      return;
    }

    const days = tripDayCount(manualStartDate.trim(), manualEndDate.trim());
    if (!days || days > 30 || manualStartDate.trim() < localDateAfter(0)) {
      showToast({ kind: 'error', title: 'Ngày không hợp lệ', message: 'Nhập ngày theo YYYY-MM-DD, bắt đầu từ hôm nay; chuyến đi tối đa 30 ngày.' });
      return;
    }
    const budget = Number(manualBudgetFormatted.replace(/\D/g, ''));
    if (!Number.isSafeInteger(budget) || budget < 0) {
      showToast({ kind: 'error', title: 'Ngân sách không hợp lệ', message: 'Vui lòng nhập số tiền dự kiến hợp lệ.' });
      return;
    }
    if (manualSchedule.some(day => day.stops.some(stop => !stop.name.trim() || (stop.time && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(stop.time.trim()))))) {
      showToast({ kind: 'error', title: 'Điểm dừng chưa hợp lệ', message: 'Mỗi điểm dừng cần có tên và giờ theo định dạng HH:mm.' });
      return;
    }
    const details: ItineraryDetailItem[] = manualSchedule.slice(0, days).flatMap((day, dayIndex) => {
      const dayTitle = day.title.trim() || `Ngày ${dayIndex + 1}: Khám phá ${manualDest.trim()}`;
      const stops = day.stops.filter(stop => stop.name.trim());
      return stops.length ? stops.map((stop, stopIndex) => ({
        dayNumber: dayIndex + 1,
        dayTitle,
        visitOrder: stopIndex + 1,
        startTime: normalizeLocalTime(stop.time, '08:30:00'),
        locationName: stop.name.trim(),
        locationAddress: stop.address.trim() || manualDest.trim(),
        estimatedCost: Number(stop.cost.replace(/\D/g, '')) || 0,
        category: 'Tự lên kế hoạch',
        note: stop.note.trim(),
      })) : [{
        dayNumber: dayIndex + 1,
        dayTitle,
        visitOrder: 1,
        startTime: '08:00:00',
        locationName: dayTitle,
        locationAddress: manualDest.trim(),
        estimatedCost: 0,
        category: 'Kế hoạch ngày',
      }];
    });

    const session = await authStorage.getSession();
    if (!session) {
      showToast({
        kind: 'info',
        title: 'Yêu cầu đăng nhập',
        message: 'Vui lòng đăng nhập ở tab "Tài khoản" để lưu chuyến đi vào CSDL.',
        icon: 'lock',
      });
      return;
    }

    try {
      setSubmittingManual(true);
      const finalCoverUrl = await ensureCloudCoverUrl(manualCover, COVER_PRESETS[0].url);
      const created = await itineraryApi.createItinerary({
        title: manualTitle.trim(),
        destination: manualDest.trim(),
        startDate: manualStartDate.trim() || undefined,
        endDate: manualEndDate.trim() || undefined,
        budgetTotal: budget,
        coverImageUrl: finalCoverUrl,
        status: 'UPCOMING',
        isAiGenerated: false,
        groupType: ({ solo: 'Cá nhân', couple: 'Cặp đôi', friends: 'Nhóm bạn', family: 'Gia đình' } as Record<string, string>)[manualGroup],
        travelStyle: manualTravelStyle,
        isPublic: manualIsPublic,
        details,
      });

      showToast({
        kind: 'success',
        title: 'Đã tạo chuyến đi',
        message: `"${created.title}" đã được lưu vào kho lịch trình của bạn.`,
      });
      setManualModalVisible(false);
      setManualTitle('');
      setManualDest('');
      setManualSchedule([]);

      fetchItineraries();
      handleOpenDetail(created);
    } catch (err: any) {
      showToast({
        kind: 'error',
        title: 'Tạo chuyến đi thất bại',
        message: err.response?.data?.message || err.message || 'Không thể tạo chuyến đi.',
      });
    } finally {
      setSubmittingManual(false);
    }
  };

  // ─── WANDERAI TRIP GENERATOR HANDLER ─────────────────────
  const toggleAiInterest = (id: string) => {
    setAiSelectedInterests(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleStartAIGeneration = async () => {
    if (!aiDest.trim()) {
      showToast({
        kind: 'error',
        title: 'Thiếu điểm đến',
        message: 'Vui lòng chọn hoặc nhập điểm đến cho chuyến đi.',
      });
      return;
    }

    const aiDuration = tripDayCount(aiStartDate.trim(), aiEndDate.trim());
    if (!aiDuration || aiDuration > 30 || aiStartDate.trim() < localDateAfter(0)) {
      showToast({ kind: 'error', title: 'Ngày không hợp lệ', message: 'Nhập ngày theo YYYY-MM-DD, bắt đầu từ hôm nay; chuyến đi tối đa 30 ngày.' });
      return;
    }

    const session = await authStorage.getSession();
    if (!session) {
      showToast({
        kind: 'info',
        title: 'Yêu cầu đăng nhập',
        message: 'Vui lòng đăng nhập ở tab "Tài khoản" để AI có thể lưu tour vào tài khoản.',
        icon: 'lock',
      });
      return;
    }

    setIsAiGenerating(true);
    setAiProgress(10);
    setAiCurrentStep('Khởi động động cơ Gemini AI...');

    const companionObj = COMPANION_OPTIONS.find(c => c.id === aiCompanion) || COMPANION_OPTIONS[1];
    const budgetOption = BUDGET_TIERS.find(b => b.id === aiBudgetTier) || BUDGET_TIERS[1];
    const interestLabels = aiSelectedInterests
      .map(id => AI_INTEREST_OPTIONS.find(o => o.id === id)?.label)
      .filter(Boolean)
      .join(', ');

    const promptText = `
Bạn là Trợ lý Lập trình Du lịch Tinh nhuệ "WanderAI" của Wayfare Travel.
Hãy kiến tạo một lịch trình du lịch chuyên sâu, đầy cảm xúc và tối ưu tuyệt đối cho chuyến đi sau:
- Điểm đến: "${aiDest}"
- Thời lượng: ${aiDays} ngày (${aiStartDate || 'ngày 1'} đến ${aiEndDate || 'ngày ' + aiDays})
- Đối tượng đồng hành: ${companionObj.label}
- Phong cách / Sở thích chính: ${interestLabels || 'Khám phá toàn diện & Ẩm thực'}
- Hạn mức ngân sách: ${budgetOption.label} (${budgetOption.range})
${aiCustomNote ? `- Yêu cầu đặc biệt từ người dùng: "${aiCustomNote}"` : ''}

QUY TẮC BẮT BUỘC VỀ ĐỊA ĐIỂM & ĐỊA CHỈ:
${aiCustomNote && aiCustomNote.trim() ? `0. ƯU TIÊN TUYỆT ĐỐI — YÊU CẦU RIÊNG CỦA NGƯỜI DÙNG: "${aiCustomNote.trim()}". Đây là điều kiện BẮT BUỘC CAO NHẤT: nếu người dùng nhắc tên địa điểm/quán ăn cụ thể nào thì BẮT BUỘC phải đưa đúng địa điểm đó vào mảng "activities" của lịch trình; nếu có ràng buộc giờ giấc/ngân sách/sở thích thì phải tuân thủ tuyệt đối.` : ''}
1. Mỗi ngày phải có chính xác 4 trạm dừng tiêu biểu theo dòng thời gian hợp lý (trừ khi người dùng có yêu cầu giờ riêng ở mục 0; mặc định Sáng: 08:00, Trưa: 11:30, Chiều: 14:30, Tối: 18:30).
2. Tên trạm dừng (location) và Địa chỉ cụ thể (address) PHẢI là địa danh có thật, nổi tiếng và đang hoạt động tại ${aiDest}.
3. Trường "address" bắt buộc ghi rõ Số nhà/Tên đường, Phường/Xã, Quận/Huyện, Tỉnh/Thành phố (ví dụ: "Số 1 Trần Hưng Đạo, Phường 10, TP. Đà Lạt, Lâm Đồng"). Không được ghi chung chung như "Trung tâm thành phố" hay "Tại khách sạn".
4. Chi phí (cost) cho mỗi trạm phải là số nguyên VNĐ thực tế (ví dụ: 50000, 120000).

BẮT BUỘC TRẢ VỀ DUY NHẤT 1 ĐỐI TƯỢNG JSON HỢP LỆ (KHÔNG DÙNG BACKTICKS MARKDOWN, KHÔNG CHÈN TEXT GIẢI THÍCH):
{
  "title": "${aiDest}: Lịch Trình Chữa Lành & Trải Nghiệm ${aiDays}N${Math.max(1, aiDays - 1)}Đ",
  "summaryTip": "Lời khuyên cô đọng giúp chuyến đi ${aiDest} của ${companionObj.label} trọn vẹn nhất",
  "days": [
    {
      "dayNumber": 1,
      "theme": "Chủ đề ngày 1",
      "activities": [
        {
          "time": "08:00",
          "location": "Tên địa điểm cụ thể",
          "address": "Số nhà, Tên đường, Phường, Quận, Tỉnh/Thành",
          "category": "Ẩm thực",
          "cost": 60000,
          "note": "Kinh nghiệm thực địa hữu ích"
        }
      ]
    }
  ]
}
`;

    let progressTimer: any = null;
    try {
      progressTimer = setInterval(() => {
        setAiProgress(prev => {
          if (prev >= 88) return prev;
          if (prev === 20) setAiCurrentStep(`Đang phân tích các tọa độ nổi tiếng tại ${aiDest}...`);
          if (prev === 45) setAiCurrentStep(`Tối ưu lộ trình và cung đường di chuyển ${aiDays} ngày...`);
          if (prev === 70) setAiCurrentStep('Tính toán chi phí thực tế & tổng hợp mẹo du lịch...');
          return prev + 6;
        });
      }, 900);

      const rawAiResponse = await aiService.generateText({
        prompt: promptText,
        maxTokens: 16384,
        responseMimeType: 'application/json',
      });

      if (progressTimer) clearInterval(progressTimer);
      setAiProgress(95);
      setAiCurrentStep('Hoàn tất phân tích! Đang tổng hợp dữ liệu lịch trình...');

      const parseAiJsonSafely = (rawText: string): any => {
        if (typeof rawText !== 'string' || !rawText.trim()) return {};
        const stripped = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
        const startIdx = stripped.indexOf('{');
        if (startIdx === -1) return {};
        let candidate = stripped.slice(startIdx);
        const endIdx = candidate.lastIndexOf('}');
        if (endIdx !== -1) candidate = candidate.slice(0, endIdx + 1);
        try {
          return JSON.parse(candidate);
        } catch {
          const sanitized = candidate.replace(/,\s*([}\]])/g, '$1').replace(/[\u0000-\u0019]+/g, ' ');
          try {
            return JSON.parse(sanitized);
          } catch {
            const dayMatches = [...sanitized.matchAll(/"dayNumber"\s*:/g)];
            for (let i = dayMatches.length - 1; i >= 1; i--) {
              const cutPoint = sanitized.lastIndexOf('}', dayMatches[i].index);
              if (cutPoint > 0) {
                const recovered = sanitized.slice(0, cutPoint + 1).replace(/,\s*$/, '') + ']}';
                try {
                  const obj = JSON.parse(recovered);
                  if (Array.isArray(obj.days) && obj.days.length > 0) return obj;
                } catch {}
              }
            }
            return {};
          }
        }
      };

      const parsedData: any = parseAiJsonSafely(rawAiResponse);

      const aiActivities: ItineraryDetailItem[] = [];
      if (parsedData.days && Array.isArray(parsedData.days) && parsedData.days.length > 0) {
        parsedData.days.forEach((dayObj: any) => {
          const dNum = Number(dayObj.dayNumber) || 1;
          const acts = dayObj.activities || [];
          acts.forEach((act: any, idx: number) => {
            const numCost = typeof act.cost === 'number'
              ? act.cost
              : parseFloat(String(act.cost || '').replace(/\D/g, '')) || (idx === 1 ? 120000 : 50000);

            const locName = act.location || act.title || `${aiDest} - Trạm dừng ${idx + 1}`;
            const locAddr = (act.address && typeof act.address === 'string' && act.address.trim())
              ? act.address.trim()
              : `${locName}, ${aiDest}, Việt Nam`;

            const fallbackClock = idx === 0 ? '08:00:00' : idx === 1 ? '11:30:00' : idx === 2 ? '14:30:00' : '18:30:00';
            aiActivities.push({
              dayNumber: dNum,
              dayTitle: dayObj.theme || dayObj.title || `Ngày ${dNum}`,
              visitOrder: idx + 1,
              startTime: normalizeLocalTime(act.time, fallbackClock),
              locationName: locName,
              locationAddress: locAddr,
              category: act.category || (idx === 1 ? 'Ẩm thực' : idx === 3 ? 'Chill' : 'Tham quan'),
              estimatedCost: numCost,
              aiTip: act.note || parsedData.summaryTip || undefined,
              transitInfo: act.transit || undefined,
              note: act.note || undefined,
            });
          });
        });
      }

      // Fallback nếu JSON parse rỗng
      if (aiActivities.length === 0) {
        const times = ['08:00', '11:00', '14:30', '18:30'];
        const catList = ['Tham quan', 'Ẩm thực', 'Check-in', 'Chill'];
        const actThemes = [
          `Đón bình minh & Thưởng thức điểm tâm đặc sản ${aiDest}`,
          `Check-in danh thắng nổi tiếng tại ${aiDest}`,
          `Trải nghiệm văn hóa & góc view săn ảnh đẹp`,
          `Thưởng thức tiệc tối & Chill ngắm cảnh về đêm`,
        ];

        for (let d = 1; d <= aiDays; d++) {
          for (let a = 0; a < 4; a++) {
            aiActivities.push({
              dayNumber: d,
              visitOrder: a + 1,
              startTime: times[a],
              locationName: `${actThemes[a]}`,
              category: catList[a],
              estimatedCost: a === 1 ? 120000 : 60000,
              note: aiCustomNote ? `Gợi ý AI: ${aiCustomNote}` : `Lịch trình tối ưu cho ${companionObj.label}`,
            });
          }
        }
      }

      const presetCover = COVER_PRESETS.find(c => c.label.includes(aiDest))?.url || COVER_PRESETS[0].url;
      const finalAiCover = await ensureCloudCoverUrl(aiCover, presetCover);
      const tripTitle = (parsedData.title && String(parsedData.title).trim())
        ? String(parsedData.title).trim()
        : `Khám phá ${aiDest.replace(/,\s*Việt Nam$/i, '').trim()} (${aiDays}N${Math.max(1, aiDays - 1)}Đ)`;

      const created = await itineraryApi.createItinerary({
        title: tripTitle,
        destination: aiDest.trim(),
        startDate: aiStartDate.trim() || undefined,
        endDate: aiEndDate.trim() || undefined,
        budgetTotal: budgetOption.budgetVal * (aiCompanion === 'friends' ? 3 : aiCompanion === 'couple' ? 2 : 1),
        coverImageUrl: finalAiCover,
        status: 'UPCOMING',
        isAiGenerated: true,
        groupType: companionObj.label,
        details: aiActivities,
      });

      setAiProgress(100);
      setAiCurrentStep('Hoàn tất kiến tạo lịch trình!');

      setTimeout(() => {
        setIsAiGenerating(false);
        setAiModalVisible(false);
        fetchItineraries();
        showToast({
          kind: 'success',
          title: 'WanderAI đã thiết kế xong',
          message: `Lịch trình ${aiDest} đã sẵn sàng trong kho của bạn.`,
          duration: 4200,
        });
        handleOpenDetail(created);
      }, 500);

    } catch (err: any) {
      if (progressTimer) clearInterval(progressTimer);
      setIsAiGenerating(false);
      showToast({
        kind: 'error',
        title: 'Tạo tour AI thất bại',
        message: err.response?.data?.message || err.message || 'Không thể tạo tour bằng AI lúc này.',
        duration: 4200,
      });
    }
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={filteredItineraries}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <TripCard
            item={item}
            onPress={() => handleOpenDetail(item)}
            onMenuPress={() => {
              setActionSheetItem(item);
              setActionSheetVisible(true);
            }}
          />
        )}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        onScroll={tabBarVisibility.onScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[DS_COLOR.accent]} />
        }
        ListHeaderComponent={
          <View style={[styles.feedHeader, isSmallScreen && { paddingHorizontal: 12, gap: 6 }]}>
            {/* WanderAI Creative Banner */}
            <LinearGradient
              colors={['#FFF8F1', '#FAF5FF', '#FFFFFF']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.aiHeroBanner, isSmallScreen && { padding: 11, borderRadius: 16 }]}>
              <View style={styles.aiHeroHeader}>
                <LinearGradient
                  colors={['#FF5722', '#8B5CF6']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.aiSparkleBadge}>
                  <FontAwesome name="magic" size={isSmallScreen ? 11 : 13} color="#FFFFFF" />
                </LinearGradient>
                <View style={{ flex: 1, paddingRight: 6 }}>
                  <Text style={[styles.aiHeroTitle, isSmallScreen && { fontSize: 13.5 }]}>WanderAI Lịch Trình</Text>
                  <Text style={[styles.aiHeroSubtitle, isSmallScreen && { fontSize: 11 }]}>
                    Lên tour theo sở thích & ngân sách trong 10 giây
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => openAiForm()}
                  activeOpacity={0.85}>
                  <LinearGradient
                    colors={['#FF5722', '#F97316']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.aiCreateBtnGrad, isSmallScreen && { paddingHorizontal: 10, paddingVertical: 6 }]}>
                    <Text style={[styles.aiCreateBtnText, isSmallScreen && { fontSize: 11 }]}>Tạo ngay</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>

              {/* Quick Prompt Suggestions */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.aiPromptRow}>
                {[
                  { dest: 'Đà Lạt', days: 3, label: '🌸 Đà Lạt 3N2Đ' },
                  { dest: 'Phú Quốc', days: 4, label: '🏖️ Phú Quốc 4N3Đ' },
                  { dest: 'Hà Giang', days: 3, label: '🏔️ Hà Giang 3N2Đ' },
                  { dest: 'Đà Nẵng', days: 3, label: '🌊 Đà Nẵng 3N2Đ' },
                  { dest: 'Ninh Bình', days: 2, label: '🛶 Ninh Bình 2N1Đ' },
                ].map((p) => (
                  <TouchableOpacity
                    key={p.label}
                    style={styles.aiPromptChip}
                    activeOpacity={0.8}
                    onPress={() => {
                      openAiForm(p.dest, p.days);
                    }}>
                    <Text style={styles.aiPromptChipText}>{p.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </LinearGradient>

            {/* 1. Segmented Tabs 3 trạng thái */}
            <SegmentedTabs
              items={[
                { key: 'upcoming', label: `Sắp tới (${tabCounts.upcoming})` },
                { key: 'completed', label: `Đã xong (${tabCounts.completed})` },
                { key: 'all', label: `Tất cả (${tabCounts.all})` },
              ]}
              value={activeTab}
              onChange={(key) => setActiveTab(key as any)}
            />

            {/* 2. Search Box & Filter Dropdown Button */}
            <View style={styles.toolbarRow}>
              <View style={styles.searchBox}>
                <FontAwesome name="search" size={14} color={DS_COLOR.inkMuted} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Tìm chuyến đi, điểm đến..."
                  placeholderTextColor={DS_COLOR.inkMuted}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  accessibilityLabel="Tìm kiếm lịch trình"
                />
                {searchQuery ? (
                  <TouchableOpacity
                    onPress={() => setSearchQuery('')}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    accessibilityLabel="Xóa từ khóa tìm kiếm"
                  >
                    <FontAwesome name="times-circle" size={15} color={DS_COLOR.inkMuted} />
                  </TouchableOpacity>
                ) : null}
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setIsFilterOpen(true)}
                style={[styles.filterBtn, (activeFilterTag !== 'all' || sortOption !== 'newest') && styles.filterBtnActive]}
                accessibilityRole="button"
                accessibilityLabel="Mở bộ lọc lịch trình"
              >
                <FontAwesome
                  name="sliders"
                  size={14}
                  color={activeFilterTag !== 'all' || sortOption !== 'newest' ? DS_COLOR.accent : DS_COLOR.inkSecondary}
                />
                <Text style={[styles.filterBtnText, (activeFilterTag !== 'all' || sortOption !== 'newest') && { color: DS_COLOR.accent }]}>
                  Lọc
                </Text>
                {(activeFilterTag !== 'all' ? 1 : 0) + (sortOption !== 'newest' ? 1 : 0) > 0 ? (
                  <View style={styles.filterBadge}>
                    <Text style={styles.filterBadgeText}>
                      {(activeFilterTag !== 'all' ? 1 : 0) + (sortOption !== 'newest' ? 1 : 0)}
                    </Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            </View>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <BrandedLoading
              title="Đang tải lịch trình"
              subtitle="Wayfare đang sắp xếp lại các chuyến đi của bạn."
            />
          ) : (
            <View style={styles.emptyContainer}>
              <FontAwesome name="calendar-o" size={42} color={DS_COLOR.inkMuted} style={{ marginBottom: 12 }} />
              <Text style={styles.emptyTitle}>Chưa có lịch trình nào</Text>
              <Text style={styles.emptySubtitle}>
                Bắt đầu chuyến đi mới bằng cách kiến tạo cùng AI hoặc tự lên lịch trình theo ý thích.
              </Text>
              <TouchableOpacity
                style={styles.emptyActionBtn}
                onPress={() => setCreateSheetVisible(true)}
                activeOpacity={0.85}
              >
                <FontAwesome name="plus" size={13} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.emptyActionBtnText}>Tạo lịch trình mới</Text>
              </TouchableOpacity>
            </View>
          )
        }
        ListFooterComponent={
          suggestedPlaces.length > 0 ? (
            <View style={{ marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#E5DEC9' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16, fontWeight: '700', color: DS_COLOR.ink }}>
                    Gợi ý địa điểm khám phá
                  </Text>
                  <Text style={{ fontSize: 12, color: DS_COLOR.inkMuted, marginTop: 2 }}>
                    Chọn nhanh để thêm vào lịch trình
                  </Text>
                </View>
                <TouchableOpacity onPress={() => router.push('/(tabs)/explore')} activeOpacity={0.75}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: DS_COLOR.accent }}>Xem tất cả →</Text>
                </TouchableOpacity>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 8 }}>
                {suggestedPlaces.map((place) => (
                  <View
                    key={place.id}
                    style={{
                      width: 196,
                      backgroundColor: '#FFFFFF',
                      borderRadius: DS_RADIUS.md,
                      borderWidth: 1,
                      borderColor: '#E5DEC9',
                      overflow: 'hidden',
                    }}
                  >
                    <Image
                      source={{ uri: place.coverImage || 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80' }}
                      style={{ width: '100%', height: 102 }}
                      resizeMode="cover"
                    />
                    <View style={{ padding: 10, gap: 6 }}>
                      <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '700', color: DS_COLOR.ink }}>
                        {place.name}
                      </Text>
                      <Text numberOfLines={1} style={{ fontSize: 11, color: DS_COLOR.inkMuted }}>
                        {place.city || place.address || 'Việt Nam'}
                      </Text>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => {
                          if (itineraries.length === 0) {
                            setCreateSheetVisible(true);
                            return;
                          }
                          setPickPlaceForTrip(place);
                        }}
                        style={{
                          marginTop: 2,
                          height: 32,
                          borderRadius: 8,
                          backgroundColor: '#FDF6F0',
                          borderWidth: 1,
                          borderColor: '#E8C5B0',
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 5,
                        }}
                      >
                        <FontAwesome name="plus" size={11} color={DS_COLOR.accent} />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: DS_COLOR.accent }}>
                          Thêm vào lịch
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : undefined
        }
      />

      {/* Modal chọn lịch trình để thêm địa điểm gợi ý */}
      <Modal
        visible={Boolean(pickPlaceForTrip)}
        transparent
        animationType="fade"
        onRequestClose={() => setPickPlaceForTrip(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: '#FFFDF8', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, maxHeight: '65%' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: DS_COLOR.ink, flex: 1 }} numberOfLines={1}>
                Thêm "{pickPlaceForTrip?.name}" vào:
              </Text>
              <TouchableOpacity onPress={() => setPickPlaceForTrip(null)} style={{ padding: 6 }}>
                <FontAwesome name="times" size={16} color={DS_COLOR.inkMuted} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 300 }}>
              {itineraries.map((trip) => (
                <TouchableOpacity
                  key={trip.id}
                  disabled={addingSuggestedToTrip}
                  onPress={() => handleConfirmAddSuggestedPlace(trip)}
                  style={{
                    paddingVertical: 12,
                    paddingHorizontal: 14,
                    borderRadius: 12,
                    backgroundColor: '#FFFFFF',
                    borderWidth: 1,
                    borderColor: '#E5DEC9',
                    marginBottom: 8,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '700', color: DS_COLOR.ink }}>
                      {trip.title}
                    </Text>
                    <Text numberOfLines={1} style={{ fontSize: 12, color: DS_COLOR.inkMuted, marginTop: 2 }}>
                      {trip.destination} · {trip.daysCount || 1} ngày
                    </Text>
                  </View>
                  <FontAwesome name="plus-circle" size={18} color={DS_COLOR.accent} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* FAB Nút nổi thêm chuyến đi */}
      <FAB
        icon="plus"
        onPress={() => setCreateSheetVisible(true)}
        accessibilityLabel="Tạo lịch trình mới"
      />

      {/* Sheet lựa chọn hình thức tạo lịch trình */}
      <CreateTripActionSheet
        visible={createSheetVisible}
        onClose={() => setCreateSheetVisible(false)}
        onSelectAI={() => openAiForm()}
        onSelectManual={openManualForm}
      />

      {/* Sheet hành động cho từng chuyến đi khi bấm ⋯ */}
      <TripActionSheet
        visible={actionSheetVisible}
        onClose={() => setActionSheetVisible(false)}
        itinerary={actionSheetItem}
        onView={() => {
          if (actionSheetItem) handleOpenDetail(actionSheetItem);
        }}
        onShare={() => {
          if (actionSheetItem) handleShareTrip(actionSheetItem);
        }}
        onToggleVisibility={() => {
          if (actionSheetItem) handleToggleVisibility(actionSheetItem);
        }}
        onDelete={() => {
          if (actionSheetItem) handleDeleteTrip(actionSheetItem);
        }}
      />

      {/* Modal chi tiết lộ trình */}
      <ItineraryDetailModal
        visible={detailModalVisible}
        onClose={() => setDetailModalVisible(false)}
        itinerary={selectedItinerary}
        onItineraryUpdated={fetchItineraries}
        canEdit={true}
      />

      <ItineraryShareSheet
        visible={Boolean(shareSheetItem)}
        itinerary={shareSheetItem}
        onClose={() => setShareSheetItem(null)}
      />

      {/* ─── MODAL WANDERAI TRIP GENERATOR ───────────────────── */}
      <Modal
        visible={aiModalVisible}
        animationType="slide"
        onRequestClose={() => {
          if (!isAiGenerating) setAiModalVisible(false);
        }}>
        <SafeAreaView style={styles.modalSafeContainer} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalHeaderTitle}>Lập Tour AI</Text>
            {!isAiGenerating && (
              <TouchableOpacity
                onPress={() => setAiModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <FontAwesome name="times" size={18} color={DS_COLOR.inkMuted} />
              </TouchableOpacity>
            )}
          </View>

          {isAiGenerating ? (
            <View style={styles.aiLoadingContainer}>
              <ActivityIndicator size="large" color={DS_COLOR.accent} />
              <Text style={styles.aiLoadingProgress}>{aiProgress}%</Text>
              <Text style={styles.aiLoadingTitle}>WanderAI đang kiến tạo hành trình</Text>
              <Text style={styles.aiLoadingStep}>{aiCurrentStep}</Text>

              <View style={styles.progressBarTrack}>
                <View style={[styles.progressBarFill, { width: `${aiProgress}%` }]} />
              </View>

              <Text style={styles.aiLoadingNote}>
                Đang đối soát danh lam thắng cảnh, tối ưu thời gian di chuyển và cân đối ngân sách thực địa...
              </Text>
            </View>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.aiFormScroll}>
              {/* 1. Điểm Đến */}
              <Text style={styles.aiInputLabel}>1. Bạn muốn đi du lịch ở đâu? *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Nhập tên điểm đến (VD: Đà Lạt, Sa Pa, Phú Quốc...)"
                placeholderTextColor={DS_COLOR.inkMuted}
                value={aiDest}
                onChangeText={setAiDest}
              />

              {/* 2. Ngày bắt đầu & Ngày kết thúc */}
              <Text style={[styles.aiInputLabel, { marginTop: 16 }]}>2. Thời gian chuyến đi *</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputSubLabel}>Ngày bắt đầu</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={DS_COLOR.inkMuted}
                    value={aiStartDate}
                    onChangeText={setAiStartDate}
                  keyboardType="numbers-and-punctuation"
                  maxLength={10}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputSubLabel}>Ngày kết thúc</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={DS_COLOR.inkMuted}
                    value={aiEndDate}
                    onChangeText={setAiEndDate}
                  keyboardType="numbers-and-punctuation"
                  maxLength={10}
                  />
                </View>
              </View>

              {/* Ô tính ngày tự động */}
              <View style={[styles.daysCalcBox, { marginTop: 8 }]}>
                <FontAwesome name="calendar-check-o" size={14} color={DS_COLOR.accent} style={{ marginRight: 6 }} />
                <Text style={styles.daysCalcText}>
                  Thời lượng: <Text style={{ fontWeight: 'bold', color: DS_COLOR.accent }}>{aiDays} Ngày {aiDays > 1 ? `(${aiDays}N${aiDays - 1}Đ)` : '(Trong ngày)'}</Text>
                </Text>
              </View>

              {/* 3. Bạn Đồng Hành */}
              <Text style={[styles.aiInputLabel, { marginTop: 16 }]}>3. Bạn đi cùng ai?</Text>
              <View style={styles.grid2x2}>
                {COMPANION_OPTIONS.map(c => (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.choiceCard, aiCompanion === c.id && styles.choiceCardActive]}
                    onPress={() => setAiCompanion(c.id)}>
                    <Text style={[styles.choiceCardText, aiCompanion === c.id && styles.choiceCardTextActive]}>
                      {c.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* 4. Mức Ngân Sách */}
              <Text style={[styles.aiInputLabel, { marginTop: 16 }]}>4. Hạn mức chi phí dự kiến</Text>
              <View style={{ gap: 8 }}>
                {BUDGET_TIERS.map(b => (
                  <TouchableOpacity
                    key={b.id}
                    style={[styles.budgetRow, aiBudgetTier === b.id && styles.budgetRowActive]}
                    onPress={() => setAiBudgetTier(b.id)}>
                    <View>
                      <Text style={[styles.budgetRowTitle, aiBudgetTier === b.id && styles.budgetRowTitleActive]}>
                        {b.label}
                      </Text>
                      <Text style={styles.budgetRowSub}>{b.range}</Text>
                    </View>
                    <FontAwesome
                      name={aiBudgetTier === b.id ? 'dot-circle-o' : 'circle-o'}
                      size={18}
                      color={aiBudgetTier === b.id ? DS_COLOR.accent : DS_COLOR.inkMuted}
                    />
                  </TouchableOpacity>
                ))}
              </View>

              {/* 5. Sở thích & Gu du lịch */}
              <Text style={[styles.aiInputLabel, { marginTop: 16 }]}>5. Sở thích & Gu du lịch (chọn nhiều)</Text>
              <View style={styles.grid2x2}>
                {AI_INTEREST_OPTIONS.map(s => {
                  const isSelected = aiSelectedInterests.includes(s.id);
                  return (
                    <TouchableOpacity
                      key={s.id}
                      style={[styles.choiceCard, isSelected && styles.choiceCardActive]}
                      onPress={() => toggleAiInterest(s.id)}>
                      <Text style={[styles.choiceCardText, isSelected && styles.choiceCardTextActive]}>
                        {s.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* 6. Ghi chú cá nhân hóa riêng cho AI */}
              <Text style={[styles.aiInputLabel, { marginTop: 16 }]}>6. Ghi chú riêng cho AI</Text>
              <TextInput
                style={[styles.modalInput, { height: 75, textAlignVertical: 'top' }]}
                placeholder="VD: Đi cùng người lớn tuổi ít leo trèo, thích ăn chay, muốn săn hoàng hôn..."
                placeholderTextColor={DS_COLOR.inkMuted}
                value={aiCustomNote}
                onChangeText={setAiCustomNote}
                multiline
              />

              {/* 7. Ảnh bìa đại diện (Cloud) */}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
                <Text style={styles.aiInputLabel}>7. Ảnh bìa đại diện (tùy chọn)</Text>
                <TouchableOpacity
                  onPress={handlePickAiCoverImage}
                  disabled={uploadingCover}
                  style={[styles.uploadPhotoBtn, uploadingCover && { opacity: 0.6 }]}>
                  {uploadingCover ? (
                    <ActivityIndicator size="small" color={DS_COLOR.accent} style={{ marginRight: 5 }} />
                  ) : (
                    <FontAwesome name="camera" size={12} color={DS_COLOR.accent} style={{ marginRight: 5 }} />
                  )}
                  <Text style={styles.uploadPhotoBtnText}>
                    {uploadingCover ? 'Đang tải...' : 'Chọn ảnh từ máy'}
                  </Text>
                </TouchableOpacity>
              </View>
              {aiCover ? (
                <View style={styles.coverPreviewBox}>
                  <Image source={{ uri: aiCover }} style={styles.coverPreviewImage} resizeMode="cover" />
                </View>
              ) : null}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetScroll}>
                {COVER_PRESETS.map((p, idx) => {
                  const isSelected = aiCover === p.url;
                  return (
                    <TouchableOpacity
                      key={idx}
                      style={[styles.presetCard, isSelected && styles.presetCardActive]}
                      onPress={() => setAiCover(p.url)}>
                      <Image source={{ uri: p.url }} style={styles.presetImage} />
                      <Text style={styles.presetLabel} numberOfLines={1}>{p.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Submit CTA */}
              <TouchableOpacity
                activeOpacity={0.88}
                disabled={uploadingCover}
                style={[styles.submitAiBtn, uploadingCover && { opacity: 0.6 }]}
                onPress={handleStartAIGeneration}>
                <Text style={styles.submitAiBtnText}>Lập Tour Cùng AI</Text>
              </TouchableOpacity>
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>

      {/* ─── MODAL TẠO LỊCH TRÌNH THỦ CÔNG ───────────────────── */}
      <Modal
        visible={manualModalVisible}
        animationType="slide"
        onRequestClose={() => setManualModalVisible(false)}>
        <SafeAreaView style={styles.modalSafeContainer} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalHeaderTitle}>Tạo Lịch Trình Thủ Công</Text>
            <TouchableOpacity
              onPress={() => setManualModalVisible(false)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <FontAwesome name="times" size={18} color={DS_COLOR.inkMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.aiFormScroll}>
            {/* Tên chuyến đi */}
            <Text style={styles.aiInputLabel}>Tên chuyến đi *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="VD: Nghỉ dưỡng biển Mỹ Khê 3N2Đ, Phượt săn mây Đà Lạt..."
              placeholderTextColor={DS_COLOR.inkMuted}
              value={manualTitle}
              onChangeText={setManualTitle}
            />

            {/* Điểm đến chính */}
            <Text style={[styles.aiInputLabel, { marginTop: 14 }]}>Điểm đến chính *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="VD: Đà Nẵng, Hà Giang, Phú Quốc..."
              placeholderTextColor={DS_COLOR.inkMuted}
              value={manualDest}
              onChangeText={setManualDest}
            />

            {/* Ngày đi & ngày về */}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputSubLabel}>Ngày khởi hành</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={DS_COLOR.inkMuted}
                  value={manualStartDate}
                  onChangeText={setManualStartDate}
                  keyboardType="numbers-and-punctuation"
                  maxLength={10}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputSubLabel}>Ngày kết thúc</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={DS_COLOR.inkMuted}
                  value={manualEndDate}
                  onChangeText={setManualEndDate}
                  keyboardType="numbers-and-punctuation"
                  maxLength={10}
                />
              </View>
            </View>

            {/* Ô tính ngày tự động */}
            <View style={styles.daysCalcBox}>
              <FontAwesome name="calendar-check-o" size={14} color={DS_COLOR.accent} style={{ marginRight: 6 }} />
              <Text style={styles.daysCalcText}>
                Thời lượng: <Text style={{ fontWeight: 'bold', color: DS_COLOR.accent }}>{manualDays ? `${manualDays} ngày${manualDays > 1 ? ` (${manualDays}N${manualDays - 1}Đ)` : ''}` : 'Chọn ngày hợp lệ'}</Text>
              </Text>
            </View>

            {/* Hình thức nhóm */}
            <Text style={[styles.aiInputLabel, { marginTop: 14 }]}>Hình thức nhóm</Text>
            <View style={styles.grid2x2}>
              {COMPANION_OPTIONS.map(c => (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.choiceCard, manualGroup === c.id && styles.choiceCardActive]}
                  onPress={() => setManualGroup(c.id)}>
                  <Text style={[styles.choiceCardText, manualGroup === c.id && styles.choiceCardTextActive]}>
                    {c.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Dự toán ngân sách */}
            <Text style={[styles.aiInputLabel, { marginTop: 14 }]}>Dự toán ngân sách (VNĐ)</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="4,500,000"
              placeholderTextColor={DS_COLOR.inkMuted}
              value={manualBudgetFormatted}
              onChangeText={(text) => {
                const formatted = formatCurrency(text);
                setManualBudgetFormatted(formatted);
              }}
              keyboardType="numeric"
            />

            <Text style={[styles.aiInputLabel, { marginTop: 16 }]}>Phong cách du lịch</Text>
            <View style={styles.grid2x2}>
              {[
                'Check-in sống ảo',
                'Ẩm thực bản địa',
                'Nghỉ dưỡng & Biển',
                'Văn hóa & Di sản',
                'Trekking & Phượt',
                'Phố đêm & Vui chơi',
                'Chữa lành & Thư giãn',
                'Mua sắm & Chợ',
              ].map(style => (
                <TouchableOpacity
                  key={style}
                  style={[styles.choiceCard, manualTravelStyle === style && styles.choiceCardActive]}
                  onPress={() => setManualTravelStyle(style)}>
                  <Text style={[styles.choiceCardText, manualTravelStyle === style && styles.choiceCardTextActive]}>{style}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.aiInputLabel, { marginTop: 18 }]}>Kế hoạch từng ngày</Text>
            {manualSchedule.map((day, dayIndex) => (
              <View key={dayIndex} style={styles.manualDaySection}>
                <Text style={styles.manualDayHeading}>Ngày {dayIndex + 1}</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="Tên ngày (tùy chọn)"
                  placeholderTextColor={DS_COLOR.inkMuted}
                  value={day.title}
                  onChangeText={value => updateManualDay(dayIndex, current => ({ ...current, title: value }))}
                />
                {day.stops.map((stop, stopIndex) => (
                  <View key={stop.id} style={styles.manualStopSection}>
                    <View style={styles.manualStopHeader}>
                      <Text style={styles.inputSubLabel}>Điểm dừng {stopIndex + 1}</Text>
                      <TouchableOpacity
                        accessibilityLabel={`Xóa điểm dừng ${stopIndex + 1} ngày ${dayIndex + 1}`}
                        hitSlop={10}
                        onPress={() => updateManualDay(dayIndex, current => ({ ...current, stops: current.stops.filter(item => item.id !== stop.id) }))}>
                        <FontAwesome name="trash-o" size={17} color={DS_COLOR.inkMuted} />
                      </TouchableOpacity>
                    </View>
                    <TextInput style={styles.modalInput} placeholder="Tên địa điểm *" placeholderTextColor={DS_COLOR.inkMuted}
                      value={stop.name} onChangeText={value => updateManualStop(dayIndex, stop.id, 'name', value)} />
                    <View style={styles.manualStopRow}>
                      <TextInput style={[styles.modalInput, styles.manualTimeInput]} placeholder="HH:mm" placeholderTextColor={DS_COLOR.inkMuted}
                        value={stop.time} onChangeText={value => updateManualStop(dayIndex, stop.id, 'time', value)} keyboardType="numbers-and-punctuation" maxLength={5} />
                      <TextInput style={[styles.modalInput, styles.manualCostInput]} placeholder="Chi phí (đ)" placeholderTextColor={DS_COLOR.inkMuted}
                        value={stop.cost} onChangeText={value => updateManualStop(dayIndex, stop.id, 'cost', value.replace(/\D/g, ''))} keyboardType="numeric" />
                    </View>
                    {(() => {
                      const usedTimes = new Set(
                        day.stops
                          .filter(item => item.id !== stop.id)
                          .map(item => item.time.trim())
                          .filter(t => /^([01]?\d|2[0-3]):[0-5]\d$/.test(t))
                      );
                      const curTrim = stop.time.trim();
                      const isDup = /^([01]?\d|2[0-3]):[0-5]\d$/.test(curTrim) && usedTimes.has(curTrim);
                      return (
                        <View style={{ gap: 4 }}>
                          <View style={styles.manualQuickTimeRow}>
                            <Text style={styles.manualQuickTimeLabel}>Gợi ý:</Text>
                            {['08:30', '10:00', '14:00', '16:00', '18:30', '20:00'].map((t) => {
                              const isSelected = curTrim === t;
                              const isUsed = usedTimes.has(t);
                              return (
                                <TouchableOpacity
                                  key={t}
                                  style={[
                                    styles.manualQuickTimeChip,
                                    isUsed && !isSelected && styles.manualQuickTimeChipUsed,
                                    isSelected && (isUsed ? styles.manualQuickTimeChipUsedActive : styles.manualQuickTimeChipActive),
                                  ]}
                                  onPress={() => updateManualStop(dayIndex, stop.id, 'time', t)}>
                                  <Text
                                    style={[
                                      styles.manualQuickTimeChipText,
                                      isUsed && !isSelected && styles.manualQuickTimeChipTextUsed,
                                      isSelected && (isUsed ? styles.manualQuickTimeChipTextUsed : styles.manualQuickTimeChipTextActive),
                                    ]}>
                                    {t}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                          {isDup && (
                            <Text style={styles.manualTimeDupText}>
                              ⚠ Giờ {curTrim} đã trùng với điểm dừng khác trong Ngày {dayIndex + 1}.
                            </Text>
                          )}
                        </View>
                      );
                    })()}
                    <TextInput style={styles.modalInput} placeholder="Địa chỉ (tùy chọn)" placeholderTextColor={DS_COLOR.inkMuted}
                      value={stop.address} onChangeText={value => updateManualStop(dayIndex, stop.id, 'address', value)} />
                    <TextInput style={styles.modalInput} placeholder="Ghi chú (tùy chọn)" placeholderTextColor={DS_COLOR.inkMuted}
                      value={stop.note} onChangeText={value => updateManualStop(dayIndex, stop.id, 'note', value)} />
                  </View>
                ))}
                <TouchableOpacity style={styles.addStopButton} onPress={() => updateManualDay(dayIndex, current => ({
                  ...current, stops: [...current.stops, { id: Date.now() + Math.random(), time: '08:30', name: '', address: '', cost: '', note: '' }],
                }))}>
                  <FontAwesome name="plus" size={13} color={DS_COLOR.accent} />
                  <Text style={styles.addStopText}>Thêm điểm dừng</Text>
                </TouchableOpacity>
              </View>
            ))}

            <TouchableOpacity style={styles.visibilityRow} onPress={() => setManualIsPublic(value => !value)} accessibilityRole="checkbox" accessibilityState={{ checked: manualIsPublic }}>
              <FontAwesome name={manualIsPublic ? 'check-square-o' : 'square-o'} size={21} color={DS_COLOR.accent} />
              <View style={{ flex: 1 }}>
                <Text style={styles.visibilityTitle}>Công khai lịch trình</Text>
                <Text style={styles.inputSubLabel}>Cho phép người khác xem và chia sẻ chuyến đi</Text>
              </View>
            </TouchableOpacity>

            {/* Chọn ảnh bìa */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
              <Text style={styles.aiInputLabel}>Ảnh bìa đại diện</Text>
              <TouchableOpacity
                onPress={handlePickCoverImage}
                disabled={uploadingCover}
                style={[styles.uploadPhotoBtn, uploadingCover && { opacity: 0.6 }]}>
                {uploadingCover ? (
                  <ActivityIndicator size="small" color={DS_COLOR.accent} style={{ marginRight: 5 }} />
                ) : (
                  <FontAwesome name="camera" size={12} color={DS_COLOR.accent} style={{ marginRight: 5 }} />
                )}
                <Text style={styles.uploadPhotoBtnText}>
                  {uploadingCover ? 'Đang tải...' : 'Chọn ảnh từ máy'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Preview ảnh hiện tại */}
            <View style={styles.coverPreviewBox}>
              <Image source={{ uri: manualCover }} style={styles.coverPreviewImage} resizeMode="cover" />
            </View>

            {/* Chọn nhanh ảnh preset */}
            <Text style={[styles.aiInputLabel, { fontSize: 11, color: DS_COLOR.inkMuted, marginTop: 8 }]}>Hoặc chọn nhanh mẫu cảnh đẹp:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetScroll}>
              {COVER_PRESETS.map((p, idx) => {
                const isSelected = manualCover === p.url;
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[styles.presetCard, isSelected && styles.presetCardActive]}
                    onPress={() => setManualCover(p.url)}>
                    <Image source={{ uri: p.url }} style={styles.presetImage} />
                    <Text style={styles.presetLabel} numberOfLines={1}>{p.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Submit CTA */}
            <TouchableOpacity
              activeOpacity={0.88}
              style={[styles.submitAiBtn, submittingManual && { opacity: 0.7 }]}
              onPress={handleCreateManualTrip}
              disabled={submittingManual}>
              {submittingManual ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitAiBtnText}>Tạo Lịch Trình</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <BottomSheet
        visible={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        title="Bộ lọc lịch trình"
        subtitle="Chọn phân loại và thứ tự sắp xếp chuyến đi"
        maxHeightPercent={75}
        footer={
          <View style={styles.sheetFooter}>
            <TouchableOpacity
              onPress={() => {
                setActiveFilterTag('all');
                setSortOption('newest');
                setIsFilterOpen(false);
              }}
              style={styles.sheetResetBtn}
              activeOpacity={0.8}
            >
              <Text style={styles.sheetResetText}>Đặt lại</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setIsFilterOpen(false)}
              style={styles.sheetDoneBtn}
              activeOpacity={0.85}
            >
              <Text style={styles.sheetDoneText}>Áp dụng</Text>
            </TouchableOpacity>
          </View>
        }
      >
        <FilterDropdown
          label="Phân loại lịch trình"
          icon="calendar"
          value={activeFilterTag}
          defaultValue="all"
          onChange={setActiveFilterTag}
          options={[
            { value: 'all', label: 'Tất cả lịch trình' },
            { value: 'ai', label: 'Tour AI gợi ý' },
            { value: 'group', label: 'Nhóm bạn bè' },
            { value: 'family', label: 'Gia đình' },
          ]}
        />

        <FilterDropdown
          label="Sắp xếp theo"
          icon="sort-amount-desc"
          value={sortOption}
          defaultValue="newest"
          onChange={(v) => setSortOption(v as 'nearest' | 'newest' | 'budget_low' | 'duration')}
          options={[
            { value: 'newest', label: 'Mới tạo gần đây' },
            { value: 'nearest', label: 'Khởi hành gần nhất' },
            { value: 'budget_low', label: 'Ngân sách thấp nhất' },
            { value: 'duration', label: 'Nhiều ngày nhất' },
          ]}
        />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DS_COLOR.bg,
  },
  listContent: {
    paddingHorizontal: 0,
    paddingBottom: 116,
  },
  aiHeroBanner: {
    borderRadius: 22,
    padding: 14,
    borderWidth: 1.2,
    borderColor: '#FED7AA',
    shadowColor: '#FF5722',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 3,
    marginBottom: 6,
  },
  aiHeroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  aiSparkleBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FF5722',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 3,
  },
  aiHeroTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  aiHeroSubtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
    lineHeight: 15,
  },
  aiCreateBtnGrad: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 14,
    shadowColor: '#FF5722',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 2,
  },
  aiCreateBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  aiPromptRow: {
    gap: 8,
    paddingTop: 10,
  },
  aiPromptChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FED7AA',
    paddingHorizontal: 11,
    paddingVertical: 5.5,
    borderRadius: 12,
    shadowColor: '#FF5722',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  aiPromptChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#EA580C',
  },
  feedHeader: {
    backgroundColor: DS_COLOR.bg,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 8,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBox: {
    flex: 1,
    height: 42,
    backgroundColor: DS_COLOR.surface,
    borderRadius: DS_RADIUS.pill,
    borderWidth: 1,
    borderColor: DS_COLOR.line,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 13.5,
    lineHeight: 18,
    paddingVertical: 0,
    textAlignVertical: 'center',
    color: DS_COLOR.ink,
  },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 42,
    paddingHorizontal: 13,
    borderRadius: DS_RADIUS.pill,
    backgroundColor: DS_COLOR.surface,
    borderWidth: 1,
    borderColor: DS_COLOR.line,
  },
  filterBtnActive: {
    backgroundColor: '#FFF7F2',
    borderColor: 'rgba(176, 82, 47, 0.4)',
  },
  filterBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: DS_COLOR.inkSecondary,
  },
  filterBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: DS_COLOR.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  sheetFooter: {
    flexDirection: 'row',
    gap: 10,
  },
  sheetResetBtn: {
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: DS_RADIUS.pill,
    borderWidth: 1,
    borderColor: DS_COLOR.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetResetText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: DS_COLOR.inkSecondary,
  },
  sheetDoneBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: DS_RADIUS.pill,
    backgroundColor: DS_COLOR.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetDoneText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 2,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 56,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: DS_TYPE.page,
    fontWeight: '700',
    color: DS_COLOR.ink,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: DS_TYPE.body,
    color: DS_COLOR.inkMuted,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: DS_COLOR.accent,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: DS_RADIUS.pill,
  },
  emptyActionBtnText: {
    color: '#FFFFFF',
    fontSize: DS_TYPE.body,
    fontWeight: '700',
  },

  // Modal Styles
  modalSafeContainer: {
    flex: 1,
    backgroundColor: DS_COLOR.surface,
  },
  modalHeader: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: DS_COLOR.line,
  },
  modalHeaderTitle: {
    fontSize: DS_TYPE.page,
    fontWeight: '700',
    color: DS_COLOR.ink,
  },
  aiLoadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  aiLoadingProgress: {
    fontSize: 32,
    fontWeight: '800',
    color: DS_COLOR.accent,
    marginTop: 16,
    marginBottom: 8,
  },
  aiLoadingTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: DS_COLOR.ink,
    marginBottom: 6,
    textAlign: 'center',
  },
  aiLoadingStep: {
    fontSize: 13,
    color: DS_COLOR.inkMuted,
    textAlign: 'center',
    marginBottom: 24,
  },
  progressBarTrack: {
    width: '100%',
    height: 8,
    backgroundColor: '#E7E5E4',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 16,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: DS_COLOR.accent,
    borderRadius: 4,
  },
  aiLoadingNote: {
    fontSize: 12,
    color: DS_COLOR.inkMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  aiFormScroll: {
    padding: 16,
    paddingBottom: 40,
  },
  manualDaySection: {
    marginTop: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: DS_COLOR.line,
    gap: 8,
  },
  manualDayHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: DS_COLOR.ink,
  },
  manualStopSection: {
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderColor: DS_COLOR.line,
    gap: 8,
  },
  manualStopHeader: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  manualStopRow: {
    flexDirection: 'row',
    gap: 8,
  },
  manualTimeInput: { width: 90 },
  manualQuickTimeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
  },
  manualQuickTimeLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: DS_COLOR.inkMuted,
  },
  manualQuickTimeChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: DS_COLOR.line,
    backgroundColor: DS_COLOR.surface,
  },
  manualQuickTimeChipActive: {
    backgroundColor: DS_COLOR.accent,
    borderColor: DS_COLOR.accent,
  },
  manualQuickTimeChipUsed: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  manualQuickTimeChipUsedActive: {
    backgroundColor: '#FEF3C7',
    borderColor: '#D97706',
  },
  manualQuickTimeChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: DS_COLOR.inkSecondary,
  },
  manualQuickTimeChipTextActive: {
    color: '#FFFFFF',
  },
  manualQuickTimeChipTextUsed: {
    color: '#92400E',
  },
  manualTimeDupText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#B45309',
  },
  manualCostInput: { flex: 1, minWidth: 0 },
  addStopButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addStopText: { color: DS_COLOR.accent, fontSize: 13, fontWeight: '700' },
  visibilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    marginTop: 14,
  },
  visibilityTitle: { color: DS_COLOR.ink, fontSize: 13, fontWeight: '700' },
  aiInputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: DS_COLOR.ink,
    marginBottom: 6,
  },
  inputSubLabel: {
    fontSize: 11.5,
    color: DS_COLOR.inkMuted,
    marginBottom: 4,
  },
  modalInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: DS_COLOR.line,
    borderRadius: DS_RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: DS_TYPE.body,
    color: DS_COLOR.ink,
  },
  hotChipsScroll: {
    gap: 8,
    paddingVertical: 8,
  },
  hotChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: DS_RADIUS.pill,
    backgroundColor: '#F5F5F4',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  hotChipActive: {
    backgroundColor: '#FDF2F0',
    borderColor: DS_COLOR.accent,
  },
  hotChipText: {
    fontSize: 12,
    color: DS_COLOR.ink,
    fontWeight: '500',
  },
  hotChipTextActive: {
    color: DS_COLOR.accent,
    fontWeight: '700',
  },
  daysCalcBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FDF2F0',
    padding: 10,
    borderRadius: DS_RADIUS.sm,
    marginTop: 10,
  },
  daysCalcText: {
    fontSize: 12.5,
    color: DS_COLOR.ink,
  },
  grid2x2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choiceCard: {
    width: '48.5%',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: DS_RADIUS.sm,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: DS_COLOR.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceCardActive: {
    backgroundColor: '#FDF2F0',
    borderColor: DS_COLOR.accent,
  },
  choiceCardText: {
    fontSize: 12.5,
    color: DS_COLOR.ink,
    fontWeight: '600',
    textAlign: 'center',
  },
  choiceCardTextActive: {
    color: DS_COLOR.accent,
    fontWeight: '700',
  },
  budgetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: DS_COLOR.line,
    borderRadius: DS_RADIUS.sm,
  },
  budgetRowActive: {
    backgroundColor: '#FDF2F0',
    borderColor: DS_COLOR.accent,
  },
  budgetRowTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: DS_COLOR.ink,
    marginBottom: 2,
  },
  budgetRowTitleActive: {
    color: DS_COLOR.accent,
    fontWeight: '700',
  },
  budgetRowSub: {
    fontSize: 11.5,
    color: DS_COLOR.inkMuted,
  },
  submitAiBtn: {
    marginTop: 24,
    backgroundColor: DS_COLOR.accent,
    paddingVertical: 14,
    borderRadius: DS_RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitAiBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  uploadPhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: DS_RADIUS.sm,
    backgroundColor: '#FDF2F0',
  },
  uploadPhotoBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: DS_COLOR.accent,
  },
  coverPreviewBox: {
    height: 120,
    borderRadius: DS_RADIUS.sm,
    overflow: 'hidden',
    marginTop: 8,
    borderWidth: 1,
    borderColor: DS_COLOR.line,
  },
  coverPreviewImage: {
    width: '100%',
    height: '100%',
  },
  presetScroll: {
    gap: 8,
    paddingVertical: 8,
  },
  presetCard: {
    width: 90,
    borderRadius: DS_RADIUS.sm,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: '#FFFFFF',
  },
  presetCardActive: {
    borderColor: DS_COLOR.accent,
  },
  presetImage: {
    width: 90,
    height: 55,
  },
  presetLabel: {
    fontSize: 10,
    textAlign: 'center',
    paddingVertical: 3,
    color: DS_COLOR.ink,
    fontWeight: '500',
  },
});
