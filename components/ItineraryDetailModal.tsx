import React, { useCallback, useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Modal,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { Text, TextInput } from '@/components/Themed';
import { SERIF_FONT } from '@/constants/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import * as ImagePicker from 'expo-image-picker';
import { ConfirmHost, confirmDialog } from '@/components/ConfirmDialog';
import { ToastHost, showToast } from '@/components/Toast';
import { itineraryApi, chatApi, uploadApi, ItineraryItem, ItineraryDetailItem } from '@/src/services/api';
import { ChatModal } from '@/components/ChatModal';
import { authStorage } from '@/src/services/authStorage';
import { getItineraryDayCount } from '@/src/utils/itinerary';
import { findTimeConflict, suggestNextFreeTime, normalizeHHMM } from '@/src/utils/itineraryTimeUtils';
import { ItineraryExpensesMembersSection } from '@/components/itinerary/ItineraryExpensesMembersSection';
import { ItineraryShareSheet } from '@/components/itinerary/ItineraryShareSheet';
import { FilterDropdown } from '@/components/ui/FilterDropdown';

const STOP_CATEGORY_VALUES = ['Tham quan', 'Ẩm thực', 'Nghỉ ngơi', 'Di chuyển', 'Mua sắm'];
const GROUP_TYPE_VALUES = ['Cá nhân', 'Cặp đôi', 'Bạn bè', 'Gia đình'];
const TRAVEL_STYLE_VALUES = [
  'Nghỉ dưỡng',
  'Phượt / Khám phá',
  'Ẩm thực',
  'Văn hóa & Lịch sử',
  'Sinh thái',
  'Check-in sống ảo',
];

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.toISOString().slice(0, 10) === value;
}

export interface ItineraryDetailModalProps {
  visible: boolean;
  onClose: () => void;
  itinerary: ItineraryItem | null;
  onItineraryUpdated?: () => void;
  canEdit?: boolean;
}

export function ItineraryDetailModal({
  visible,
  onClose,
  itinerary,
  onItineraryUpdated,
  canEdit = true,
}: ItineraryDetailModalProps) {
  const [fullItin, setFullItin] = useState<ItineraryItem | null>(itinerary);
  const [currentUser, setCurrentUser] = useState<{ id?: number; email?: string } | null>(null);
  const [pickTargetStop, setPickTargetStop] = useState<ItineraryDetailItem | null>(null);
  const [myTripsList, setMyTripsList] = useState<ItineraryItem[]>([]);
  const [loadingMyTrips, setLoadingMyTrips] = useState(false);
  const [selectedTargetTripId, setSelectedTargetTripId] = useState<number | null>(null);
  const [pickTargetDay, setPickTargetDay] = useState<number>(1);
  const [pickTargetTime, setPickTargetTime] = useState<string>('08:30');
  const [addingToMyTrip, setAddingToMyTrip] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const handleOpenPickTargetTrip = async (detail: ItineraryDetailItem) => {
    setPickTargetStop(detail);
    setPickTargetDay(detail.dayNumber || 1);
    setPickTargetTime((detail.startTime || '08:30').slice(0, 5));
    setLoadingMyTrips(true);
    try {
      const list = await itineraryApi.getMyItineraries();
      const valid = Array.isArray(list) ? list : [];
      setMyTripsList(valid);
      setSelectedTargetTripId(valid[0]?.id ?? null);
    } catch {
      setMyTripsList([]);
      setSelectedTargetTripId(null);
    } finally {
      setLoadingMyTrips(false);
    }
  };

  const handleConfirmAddStopToMyTrip = async () => {
    if (!pickTargetStop || !selectedTargetTripId || addingToMyTrip) return;
    setAddingToMyTrip(true);
    try {
      const tm = pickTargetTime.trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
      const cleanTime = tm ? `${tm[1].padStart(2, '0')}:${tm[2]}:00` : '08:30:00';
      await itineraryApi.addDetail(selectedTargetTripId, {
        placeId: pickTargetStop.placeId ?? undefined,
        locationName: pickTargetStop.locationName || 'Điểm dừng chân',
        locationAddress: pickTargetStop.locationAddress || '',
        category: pickTargetStop.category || 'Tham quan',
        dayNumber: pickTargetDay,
        startTime: cleanTime,
        estimatedCost: pickTargetStop.estimatedCost || 0,
        note: pickTargetStop.note || '',
      });
      const targetTrip = myTripsList.find(t => t.id === selectedTargetTripId);
      setPickTargetStop(null);
      showToast({
        kind: 'success',
        title: 'Đã thêm địa điểm',
        message: `Đã thêm "${pickTargetStop.locationName}" vào Ngày ${pickTargetDay} của "${targetTrip?.title || 'lịch trình'}".`,
      });
      onItineraryUpdated?.();
    } catch (err: any) {
      showToast({
        kind: 'error',
        title: 'Không thể thêm',
        message: err?.message || 'Vui lòng đăng nhập và thử lại.',
      });
    } finally {
      setAddingToMyTrip(false);
    }
  };
  const [loading, setLoading] = useState<boolean>(false);
  const [sectionTab, setSectionTab] = useState<'schedule' | 'expenses' | 'members'>('schedule');
  const [selectedDay, setSelectedDay] = useState<number | 'all'>('all');
  const [togglingVisibility, setTogglingVisibility] = useState<boolean>(false);
  const [cloningTrip, setCloningTrip] = useState<boolean>(false);
  const [reorderingStops, setReorderingStops] = useState<boolean>(false);

  const handleCloneTrip = async () => {
    if (!fullItin?.id || cloningTrip) return;
    setCloningTrip(true);
    try {
      const cloned = await itineraryApi.cloneItinerary(fullItin.id);
      showToast({
        kind: 'success',
        title: 'Đã sao chép lịch trình',
        message: `Đã lưu bản sao "${cloned?.title || fullItin.title}" vào lịch trình của bạn!`,
      });
      onItineraryUpdated?.();
    } catch (e: any) {
      showToast({
        kind: 'error',
        title: 'Không thể sao chép',
        message: e?.message || 'Vui lòng đăng nhập và thử lại.',
      });
    } finally {
      setCloningTrip(false);
    }
  };

  const handleToggleVisibility = async () => {
    if (!fullItin?.id || togglingVisibility) return;
    setTogglingVisibility(true);
    try {
      const nextPublic = !(fullItin.isPublic !== false);
      const updated = await itineraryApi.toggleVisibility(fullItin.id, nextPublic);
      setFullItin(prev => prev ? { ...prev, isPublic: updated.isPublic } : null);
      if (onItineraryUpdated) onItineraryUpdated();
      showToast({
        kind: 'success',
        title: nextPublic ? 'Đã công khai lịch trình!' : 'Đã chuyển sang riêng tư!',
        message: nextPublic ? 'Mọi người có thể khám phá chuyến đi của bạn.' : 'Lịch trình chỉ hiển thị với bạn.',
      });
    } catch (e: any) {
      showToast({
        kind: 'error',
        title: 'Lỗi cập nhật hiển thị',
        message: e?.message || 'Không thể đổi chế độ hiển thị.',
      });
    } finally {
      setTogglingVisibility(false);
    }
  };

  const fetchFullDetail = useCallback(async (id: number) => {
    try {
      setLoading(true);
      const data = await itineraryApi.getItineraryById(id);
      if (data) {
        setFullItin(data);
      }
    } catch (e) {
      console.warn('Fetch itinerary detail error:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible && itinerary?.id) {
      // Reset detail state when the selected itinerary changes.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFullItin(itinerary);
      setSelectedDay('all');
      fetchFullDetail(itinerary.id);
      authStorage.getSession().then(s => setCurrentUser(s ? (s.user ?? s) : null)).catch(() => setCurrentUser(null));
    }
  }, [visible, itinerary, fetchFullDetail]);

  const isOwner = useMemo(() => {
    if (!currentUser || !fullItin) return false;
    if (fullItin.creatorId != null && currentUser.id != null) {
      return String(fullItin.creatorId) === String(currentUser.id);
    }
    if (fullItin.creatorEmail && currentUser.email) {
      return fullItin.creatorEmail.toLowerCase() === currentUser.email.toLowerCase();
    }
    return false;
  }, [currentUser, fullItin]);

  const effectiveCanEdit = Boolean(canEdit && isOwner);

  const isEditor = useMemo(() => {
    const membersList = (fullItin as any)?.members;
    if (!currentUser || !Array.isArray(membersList)) return false;
    return membersList.some((m: any) => {
      const sameId = m.userId != null && currentUser.id != null && String(m.userId) === String(currentUser.id);
      const sameEmail = m.email && currentUser.email && m.email.toLowerCase() === currentUser.email.toLowerCase();
      return (sameId || sameEmail) && String(m.role || '').toUpperCase() === 'EDITOR';
    });
  }, [currentUser, fullItin]);

  // Đồng bộ Web (bfcf70a): OWNER hoặc EDITOR từ CSDL luôn thấy nút thêm/sửa/xóa điểm dừng kể cả khi mở từ Cộng đồng (canEdit=false)
  const effectiveCanEditDetails = Boolean(isOwner || isEditor);

  const handleShareTrip = () => {
    if (fullItin) setShareOpen(true);
  };

  const [chatOpen, setChatOpen] = useState(false);
  const [chatRoomId, setChatRoomId] = useState<string | number | undefined>(undefined);
  const [openingChat, setOpeningChat] = useState(false);

  const handleOpenItineraryChat = async () => {
    if (!fullItin?.id || openingChat) return;
    setOpeningChat(true);
    try {
      const room = await chatApi.openItineraryRoom(fullItin.id);
      if (room?.id) {
        setChatRoomId(room.id);
        setChatOpen(true);
      } else {
        showToast({ kind: 'error', title: 'Lỗi', message: 'Không thể mở nhóm chat chuyến đi.' });
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Bạn cần là thành viên của lịch trình để vào nhóm chat.';
      showToast({
        kind: 'error',
        title: 'Chưa thể mở nhóm chat',
        message: msg,
      });
      if (typeof msg === 'string' && msg.includes('2 thành viên')) {
        setSectionTab('members');
      }
    } finally {
      setOpeningChat(false);
    }
  };

  const detailsList: ItineraryDetailItem[] = fullItin?.details || [];

  // Số ngày thực tế: ưu tiên khoảng ngày, sau đó mới đến daysCount/trạm dừng.
  const maxDay = getItineraryDayCount(fullItin);

  const filteredDetails = selectedDay === 'all'
    ? detailsList
    : detailsList.filter(d => d.dayNumber === selectedDay);

  const handleDeleteStop = async (detailId?: number) => {
    if (!detailId || !fullItin?.id) return;

    const confirmed = await confirmDialog({
      title: 'Xóa điểm dừng chân?',
      message: 'Điểm dừng chân này sẽ được xóa khỏi lịch trình.',
      confirmText: 'Xóa',
      destructive: true,
    });
    if (!confirmed) return;

    try {
      await itineraryApi.deleteDetail(detailId);
      await fetchFullDetail(fullItin.id);
      onItineraryUpdated?.();
      showToast({
        kind: 'success',
        title: 'Đã xóa điểm dừng',
        message: 'Lịch trình đã được cập nhật.',
      });
    } catch {
      showToast({
        kind: 'error',
        title: 'Xóa thất bại',
        message: 'Không thể xóa điểm dừng chân này.',
      });
    }
  };

  const handleMoveStop = async (currentIndex: number, direction: number) => {
    if (!fullItin?.id || !filteredDetails || reorderingStops) return;
    const targetIndex = currentIndex + direction;
    if (targetIndex < 0 || targetIndex >= filteredDetails.length) return;

    const sourceItem = filteredDetails[currentIndex];
    const targetItem = filteredDetails[targetIndex];
    if (!sourceItem || !targetItem) return;
    if (sourceItem.dayNumber !== targetItem.dayNumber) return;

    // Hoán đổi vị trí trong danh sách
    const updatedFiltered = [...filteredDetails];
    updatedFiltered[currentIndex] = targetItem;
    updatedFiltered[targetIndex] = sourceItem;

    // Chuẩn bị payload reorder
    const reorderPayload = updatedFiltered.map((d) => ({
      detailId: d.id as number,
      visitOrder: updatedFiltered.filter(item => item.dayNumber === d.dayNumber).findIndex(item => item.id === d.id) + 1,
      dayNumber: d.dayNumber,
    })).filter(x => Boolean(x.detailId));

    // Cập nhật state cục bộ
    const allDetailsCopy = [...(fullItin.details || [])];
    const sIdx = allDetailsCopy.findIndex(d => d.id === sourceItem.id);
    const tIdx = allDetailsCopy.findIndex(d => d.id === targetItem.id);
    if (sIdx !== -1 && tIdx !== -1) {
      allDetailsCopy[sIdx] = targetItem;
      allDetailsCopy[tIdx] = sourceItem;
    }
    setFullItin(prev => prev ? { ...prev, details: allDetailsCopy } : null);

    showToast({
      kind: 'success',
      title: direction < 0 ? 'Đã di chuyển lên 🔼' : 'Đã di chuyển xuống 🔽',
      message: `Đã đổi thứ tự trạm dừng "${sourceItem.locationName}".`,
    });

    setReorderingStops(true);
    try {
      if (reorderPayload.length > 0) {
        await itineraryApi.reorderDetails(fullItin.id, reorderPayload);
        onItineraryUpdated?.();
      }
    } catch (e: any) {
      console.warn('Backend reorder stop error:', e);
      await fetchFullDetail(fullItin.id);
      showToast({ kind: 'error', title: 'Chưa thể sắp xếp', message: e?.message || 'Thứ tự chưa được lưu. Vui lòng thử lại.' });
    } finally {
      setReorderingStops(false);
    }
  };

  // State thêm / sửa trạm dừng mới
  const [addStopVisible, setAddStopVisible] = useState<boolean>(false);
  const [editingDetailId, setEditingDetailId] = useState<number | null>(null);
  const [newStopDay, setNewStopDay] = useState<number>(1);
  const [newStopTime, setNewStopTime] = useState<string>('08:30');
  const [newStopLocation, setNewStopLocation] = useState<string>('');
  const [newStopAddress, setNewStopAddress] = useState<string>('');
  const [newStopCategory, setNewStopCategory] = useState<string>('Tham quan');
  const [newStopCost, setNewStopCost] = useState<string>('50,000');
  const [newStopNote, setNewStopNote] = useState<string>('');
  const [submittingStop, setSubmittingStop] = useState<boolean>(false);

  const handleOpenAddStop = (day?: number) => {
    setEditingDetailId(null);
    setNewStopDay(day || (selectedDay === 'all' ? 1 : selectedDay));
    setNewStopTime('08:30');
    setNewStopLocation('');
    setNewStopAddress('');
    setNewStopCategory('Tham quan');
    setNewStopCost('50,000');
    setNewStopNote('');
    setAddStopVisible(true);
  };

  const handleEditStop = (detail: ItineraryDetailItem) => {
    setEditingDetailId(detail.id || null);
    setNewStopDay(detail.dayNumber || (selectedDay === 'all' ? 1 : selectedDay));
    setNewStopTime((detail.startTime || '08:30').slice(0, 5));
    setNewStopLocation(detail.locationName || '');
    setNewStopAddress(detail.locationAddress || '');
    setNewStopCategory(detail.category || 'Tham quan');
    setNewStopCost(detail.estimatedCost != null ? String(detail.estimatedCost) : '');
    setNewStopNote(detail.note || detail.aiTip || '');
    setAddStopVisible(true);
  };

  const handleSaveStop = async () => {
    if (!newStopLocation.trim()) {
      showToast({
        kind: 'info',
        title: 'Thiếu tên địa điểm',
        message: 'Vui lòng nhập tên trạm dừng hoặc hoạt động!',
      });
      return;
    }

    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(newStopTime.trim())) {
      showToast({ kind: 'error', title: 'Giờ chưa hợp lệ', message: 'Nhập giờ theo định dạng 24 giờ, ví dụ 08:30.' });
      return;
    }

    if (!fullItin?.id) return;

    const stopConflict = findTimeConflict(fullItin.details, newStopDay, newStopTime.trim(), editingDetailId);
    if (stopConflict) {
      const nextFree = suggestNextFreeTime(fullItin.details, newStopDay, newStopTime.trim(), editingDetailId);
      showToast({
        kind: 'error',
        title: 'Trùng khung giờ',
        message: `Khung giờ ${stopConflict.hhmm} của Ngày ${newStopDay} đã có "${stopConflict.existingTitle}". Gợi ý: ${nextFree}.`,
      });
      return;
    }

    try {
      setSubmittingStop(true);
      const costNum = parseFloat(newStopCost.replace(/,/g, '')) || 0;
      const startTimeFormatted = `${newStopTime.trim()}:00`;

      if (editingDetailId) {
        await itineraryApi.updateDetail(editingDetailId, {
          dayNumber: newStopDay,
          startTime: startTimeFormatted,
          locationName: newStopLocation.trim(),
          locationAddress: newStopAddress.trim() || (fullItin.destination ? `${fullItin.destination}, Việt Nam` : 'Việt Nam'),
          category: newStopCategory,
          estimatedCost: costNum,
          note: newStopNote.trim(),
        });

        showToast({
          kind: 'success',
          title: 'Đã cập nhật trạm dừng',
          message: `Đã lưu thay đổi cho "${newStopLocation.trim()}".`,
        });
      } else {
        await itineraryApi.addDetail(fullItin.id, {
          dayNumber: newStopDay,
          startTime: startTimeFormatted,
          locationName: newStopLocation.trim(),
          locationAddress: newStopAddress.trim() || (fullItin.destination ? `${fullItin.destination}, Việt Nam` : 'Việt Nam'),
          category: newStopCategory,
          estimatedCost: costNum,
          note: newStopNote.trim(),
        });

        showToast({
          kind: 'success',
          title: 'Đã thêm trạm dừng',
          message: `"${newStopLocation.trim()}" đã được thêm vào Ngày ${newStopDay}.`,
        });
      }

      setAddStopVisible(false);
      setEditingDetailId(null);
      setNewStopLocation('');
      setNewStopNote('');
      await fetchFullDetail(fullItin.id);
      onItineraryUpdated?.();
    } catch (e: any) {
      showToast({
        kind: 'error',
        title: editingDetailId ? 'Cập nhật thất bại' : 'Thêm trạm dừng thất bại',
        message: e?.message || 'Không thể lưu trạm dừng.',
      });
    } finally {
      setSubmittingStop(false);
    }
  };

  // State chỉnh sửa toàn bộ chuyến đi & lưu phong cách du lịch
  const [editTripVisible, setEditTripVisible] = useState<boolean>(false);
  const [editTitle, setEditTitle] = useState<string>('');
  const [editDestination, setEditDestination] = useState<string>('');
  const [editStartDate, setEditStartDate] = useState<string>('');
  const [editEndDate, setEditEndDate] = useState<string>('');
  const [editBudget, setEditBudget] = useState<string>('');
  const [editGroupType, setEditGroupType] = useState<string>('Cá nhân');
  const [editTravelStyle, setEditTravelStyle] = useState<string>('Nghỉ dưỡng');
  const [editIsPublic, setEditIsPublic] = useState<boolean>(true);
  const [editCoverImageUrl, setEditCoverImageUrl] = useState<string>('');
  const [uploadingEditCover, setUploadingEditCover] = useState<boolean>(false);
  const [submittingEdit, setSubmittingEdit] = useState<boolean>(false);

  const handlePickEditCoverImage = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') {
        showToast({
          kind: 'info',
          title: 'Cần quyền thư viện ảnh',
          message: 'Vui lòng cấp quyền truy cập ảnh để tải ảnh bìa từ máy.',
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
      setUploadingEditCover(true);
      const cloudUrl = await uploadApi.uploadSingle(
        asset.uri,
        asset.fileName || undefined,
        asset.mimeType || undefined
      );
      if (cloudUrl) {
        setEditCoverImageUrl(cloudUrl);
        showToast({ kind: 'success', title: 'Thành công', message: 'Đã tải ảnh bìa lên!' });
      }
    } catch (e: any) {
      showToast({
        kind: 'error',
        title: 'Tải ảnh thất bại',
        message: e?.message || 'Không thể tải ảnh từ máy lên.',
      });
    } finally {
      setUploadingEditCover(false);
    }
  };

  const openEditTripModal = () => {
    if (!fullItin) return;
    setEditTitle(fullItin.title || '');
    setEditDestination(fullItin.destination || '');
    setEditStartDate(fullItin.startDate || '');
    setEditEndDate(fullItin.endDate || '');
    setEditBudget(fullItin.budgetTotal ? String(fullItin.budgetTotal) : '');
    setEditGroupType(fullItin.groupType || 'Cá nhân');
    setEditTravelStyle(fullItin.travelStyle || 'Nghỉ dưỡng');
    setEditIsPublic(fullItin.isPublic !== false);
    setEditCoverImageUrl(fullItin.coverImageUrl || fullItin.coverImage || '');
    setEditTripVisible(true);
  };

  const handleSaveTripEdit = async () => {
    if (!editTitle.trim() || !editDestination.trim()) {
      showToast({
        kind: 'info',
        title: 'Thiếu thông tin',
        message: 'Vui lòng nhập tên chuyến đi và điểm đến!',
      });
      return;
    }
    if (!fullItin?.id) return;

    try {
      setSubmittingEdit(true);
      const normalizedBudget = editBudget.replace(/,/g, '').trim();
      const budgetNum = normalizedBudget ? Number(normalizedBudget) : 0;
      if (!Number.isSafeInteger(budgetNum) || budgetNum < 0 || budgetNum > 9999999999) {
        showToast({ kind: 'error', title: 'Ngân sách không hợp lệ', message: 'Nhập số tiền không âm và nằm trong giới hạn cho phép.' });
        return;
      }
      if ((editStartDate && !isValidDate(editStartDate)) || (editEndDate && !isValidDate(editEndDate)) || (editStartDate && editEndDate && editEndDate < editStartDate)) {
        showToast({ kind: 'error', title: 'Ngày chưa hợp lệ', message: 'Kiểm tra định dạng YYYY-MM-DD và chọn ngày kết thúc bằng hoặc sau ngày bắt đầu.' });
        return;
      }
      const updated = await itineraryApi.updateItinerary(fullItin.id, {
        title: editTitle.trim(),
        destination: editDestination.trim(),
        startDate: editStartDate.trim() || undefined,
        endDate: editEndDate.trim() || undefined,
        budgetTotal: budgetNum,
        groupType: editGroupType,
        travelStyle: editTravelStyle,
        isPublic: editIsPublic,
        coverImageUrl: editCoverImageUrl.trim() || undefined,
      });
      setFullItin(updated);
      setEditTripVisible(false);
      onItineraryUpdated?.();
      showToast({
        kind: 'success',
        title: 'Đã cập nhật chuyến đi! 🎉',
        message: `Thông tin chuyến đi "${editTitle.trim()}" đã được lưu thành công.`,
      });
    } catch (e: any) {
      showToast({
        kind: 'error',
        title: 'Cập nhật thất bại',
        message: e?.message || 'Không thể lưu thông tin chuyến đi.',
      });
    } finally {
      setSubmittingEdit(false);
    }
  };

  const coverUrl =
    fullItin?.coverImageUrl ||
    fullItin?.coverImage ||
    'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80';

  const budgetDisplay = fullItin?.budgetTotal
    ? `${(fullItin.budgetTotal / 1000000).toFixed(1)}M`
    : 'Linh hoạt';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        {/* Top Navbar */}
        <View style={styles.topNavbar}>
          <TouchableOpacity style={styles.circleBtn} onPress={onClose}>
            <FontAwesome name="chevron-left" size={14} color="#1E1A15" />
          </TouchableOpacity>
          <Text style={styles.navTitle} numberOfLines={1}>
            {fullItin?.title || 'Chi tiết chuyến đi'}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {effectiveCanEdit && (
              <TouchableOpacity
                style={[
                  styles.circleBtn,
                  { backgroundColor: fullItin?.isPublic !== false ? '#DCFCE7' : '#FEF3C7' },
                ]}
                onPress={handleToggleVisibility}
                disabled={togglingVisibility}
                activeOpacity={0.8}
              >
                <FontAwesome
                  name={fullItin?.isPublic !== false ? 'globe' : 'lock'}
                  size={14}
                  color={fullItin?.isPublic !== false ? '#15803D' : '#B45309'}
                />
              </TouchableOpacity>
            )}
            {effectiveCanEdit && (
              <TouchableOpacity
                style={[styles.circleBtn, { backgroundColor: '#E0F2FE' }]}
                onPress={openEditTripModal}
                activeOpacity={0.8}
              >
                <FontAwesome name="pencil" size={13} color="#0369A1" />
              </TouchableOpacity>
            )}
            {!effectiveCanEdit && fullItin?.id ? (
              <TouchableOpacity
                style={[styles.circleBtn, { backgroundColor: '#FEF3C7' }]}
                onPress={handleCloneTrip}
                disabled={cloningTrip}
                activeOpacity={0.8}
                accessibilityLabel="Sao chép toàn bộ lịch trình này"
              >
                {cloningTrip ? (
                  <ActivityIndicator size="small" color="#B45309" />
                ) : (
                  <FontAwesome name="clone" size={13} color="#B45309" />
                )}
              </TouchableOpacity>
            ) : null}
            {Math.max(Number((fullItin as any)?.participantCount || 0), 1 + (Array.isArray((fullItin as any)?.members) ? (fullItin as any).members.length : 0)) >= 2 && (isOwner || isEditor || Boolean(Array.isArray((fullItin as any)?.members) && (fullItin as any).members.some((m: any) => (m.userId != null && currentUser?.id != null && String(m.userId) === String(currentUser.id)) || (m.email && currentUser?.email && m.email.toLowerCase() === currentUser.email.toLowerCase())))) ? (
              <TouchableOpacity
                style={[styles.circleBtn, { backgroundColor: '#B0522F', borderColor: '#B0522F' }]}
                onPress={handleOpenItineraryChat}
                disabled={openingChat}
                activeOpacity={0.8}
                accessibilityLabel="Tạo hoặc mở nhóm chat chuyến đi"
              >
                {openingChat ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <FontAwesome name="comments-o" size={14} color="#FFFFFF" />
                )}
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.circleBtn} onPress={handleShareTrip}>
              <FontAwesome name="share-alt" size={14} color="#1E1A15" />
            </TouchableOpacity>
          </View>
        </View>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#B0522F" />
            <Text style={styles.loadingText}>Đang tải chi tiết hành trình & trạm dừng...</Text>
          </View>
        ) : (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* Hero Cover Card */}
            <View style={styles.heroCard}>
              <Image source={{ uri: coverUrl }} style={styles.heroImage} resizeMode="cover" />
              <View style={styles.heroScrim} />

              <ScrollView
                horizontal
                nestedScrollEnabled={true}
                overScrollMode="never"
                showsHorizontalScrollIndicator={false}
                style={styles.heroBadgesScroll}
                contentContainerStyle={styles.heroBadgesRow}>
                {fullItin?.destination ? (
                  <View style={styles.destBadge}>
                    <FontAwesome name="map-marker" size={11} color="#FFFDF8" style={{ marginRight: 4 }} />
                    <Text style={styles.destBadgeText}>{fullItin.destination}</Text>
                  </View>
                ) : null}

                {fullItin?.isAiGenerated ? (
                  <View style={styles.aiBadge}>
                    <FontAwesome name="magic" size={10} color="#FFFDF8" style={{ marginRight: 4 }} />
                    <Text style={styles.aiBadgeText}>Tour AI</Text>
                  </View>
                ) : (
                  <View style={[styles.aiBadge, { backgroundColor: 'rgba(30, 26, 21, 0.65)' }]}>
                    <FontAwesome name="pencil" size={10} color="#FFFDF8" style={{ marginRight: 4 }} />
                    <Text style={styles.aiBadgeText}>Thủ công</Text>
                  </View>
                )}

                <TouchableOpacity
                  activeOpacity={effectiveCanEdit ? 0.8 : 1}
                  onPress={effectiveCanEdit ? handleToggleVisibility : undefined}
                  style={[
                    styles.aiBadge,
                    {
                      backgroundColor: fullItin?.isPublic !== false ? 'rgba(21, 128, 61, 0.9)' : 'rgba(180, 83, 9, 0.9)',
                      flexDirection: 'row',
                      alignItems: 'center',
                    },
                  ]}
                >
                  <FontAwesome
                    name={fullItin?.isPublic !== false ? 'globe' : 'lock'}
                    size={10}
                    color="#FFFDF8"
                    style={{ marginRight: 4 }}
                  />
                  <Text style={styles.aiBadgeText}>
                    {fullItin?.isPublic !== false ? 'Công khai' : 'Riêng tư'}
                  </Text>
                </TouchableOpacity>

                <View
                  style={[
                    styles.aiBadge,
                    { backgroundColor: 'rgba(180, 83, 9, 0.85)', flexDirection: 'row', alignItems: 'center' },
                  ]}
                >
                  <FontAwesome name="compass" size={10} color="#FFFDF8" style={{ marginRight: 4 }} />
                  <Text style={styles.aiBadgeText}>
                    {fullItin?.travelStyle || 'Nghỉ dưỡng & Khám phá'}
                  </Text>
                </View>

                {fullItin?.groupType ? (
                  <View
                    style={[
                      styles.aiBadge,
                      { backgroundColor: 'rgba(2, 132, 199, 0.85)', flexDirection: 'row', alignItems: 'center' },
                    ]}
                  >
                    <FontAwesome name="users" size={10} color="#FFFDF8" style={{ marginRight: 4 }} />
                    <Text style={styles.aiBadgeText}>
                      {fullItin.groupType}
                    </Text>
                  </View>
                ) : null}
              </ScrollView>

              <Text style={styles.heroTitle} numberOfLines={3}>
                {fullItin?.title}
              </Text>
            </View>

            {/* Compact 1-line summary bar (matching Web) */}
            <View style={{ marginHorizontal: 16, marginTop: 12, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: 'rgba(15, 23, 42, 0.08)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 8 }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: '#0F172A' }}>{budgetDisplay}</Text>
              <Text style={{ fontSize: 13, color: '#94A3B8' }}>·</Text>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#475569' }}>{detailsList.length} điểm dừng</Text>
              <Text style={{ fontSize: 13, color: '#94A3B8' }}>·</Text>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#475569' }}>{maxDay}N{Math.max(1, maxDay - 1)}Đ</Text>
            </View>

            {/* 3 Tab chính: Lịch trình | Chi tiêu | Bạn đồng hành */}
            <View style={{ flexDirection: 'row', marginHorizontal: 16, marginTop: 12, backgroundColor: '#F1F5F9', borderRadius: 10, padding: 3 }}>
              {[
                { id: 'schedule' as const, label: 'Lịch trình' },
                { id: 'expenses' as const, label: 'Chi tiêu' },
                { id: 'members' as const, label: 'Bạn đồng hành' },
              ].map((t) => {
                const active = sectionTab === t.id;
                return (
                  <TouchableOpacity
                    key={t.id}
                    activeOpacity={0.8}
                    onPress={() => setSectionTab(t.id)}
                    style={{
                      flex: 1,
                      paddingVertical: 8,
                      borderRadius: 8,
                      alignItems: 'center',
                      backgroundColor: active ? '#FFFFFF' : 'transparent',
                    }}>
                    <Text style={{ fontSize: 12.5, fontWeight: active ? '800' : '600', color: active ? '#0F172A' : '#64748B' }}>
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {sectionTab !== 'schedule' ? (
              <ItineraryExpensesMembersSection
                itineraryId={fullItin?.id}
                budgetTotal={fullItin?.budgetTotal}
                isOwner={effectiveCanEdit}
                creatorName={fullItin?.creatorName}
                creatorEmail={fullItin?.creatorEmail}
                mode={sectionTab}
              />
            ) : (
            <>
            {/* Day Selector Pills */}
            <View style={styles.daySection}>
              <Text style={styles.sectionTitle}>Lộ Trình Từng Ngày</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.dayScroll}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={[styles.dayPill, selectedDay === 'all' && styles.dayPillActive]}
                  onPress={() => setSelectedDay('all')}>
                  <Text style={[styles.dayPillText, selectedDay === 'all' && styles.dayPillTextActive]}>
                    Toàn bộ chuyến
                  </Text>
                </TouchableOpacity>

                {Array.from({ length: maxDay }).map((_, idx) => {
                  const dayNum = idx + 1;
                  const isActive = selectedDay === dayNum;
                  return (
                    <TouchableOpacity
                      key={dayNum}
                      activeOpacity={0.8}
                      style={[styles.dayPill, isActive && styles.dayPillActive]}
                      onPress={() => setSelectedDay(dayNum)}>
                      <Text style={[styles.dayPillText, isActive && styles.dayPillTextActive]}>
                        Ngày {dayNum}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* Timeline Stops */}
            <View style={styles.timelineSection}>
              {filteredDetails.length === 0 ? (
                <View style={styles.emptyBox}>
                  <FontAwesome name="calendar-o" size={26} color="#8A7F70" />
                  <Text style={styles.emptyBoxTitle}>Chưa có trạm dừng nào cho ngày này</Text>
                  <Text style={styles.emptyBoxSub}>
                    Lịch trình ngày này hiện chưa có hoạt động nào.
                  </Text>
                  {effectiveCanEditDetails && (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.addFirstStopBtn}
                      onPress={() => handleOpenAddStop(selectedDay === 'all' ? 1 : selectedDay)}>
                      <FontAwesome name="plus" size={13} color="#FFFDF8" style={{ marginRight: 6 }} />
                      <Text style={styles.addFirstStopBtnText}>Thêm trạm dừng đầu tiên</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ) : (
                <>
                  {(() => {
                    const byDay = new Map<number, number[]>();
                    filteredDetails.forEach((d) => {
                      const dayNum = Number(d.dayNumber) || 1;
                      const m = String(d.startTime || '').trim().match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
                      if (!m) return;
                      const mins = Math.min(23, Math.max(0, parseInt(m[1], 10))) * 60 + Math.min(59, Math.max(0, parseInt(m[2], 10)));
                      if (!byDay.has(dayNum)) byDay.set(dayNum, []);
                      byDay.get(dayNum)!.push(mins);
                    });
                    const mismatchedDays: number[] = [];
                    byDay.forEach((times, dayNum) => {
                      for (let i = 1; i < times.length; i++) {
                        if (times[i] < times[i - 1]) {
                          mismatchedDays.push(dayNum);
                          break;
                        }
                      }
                    });
                    if (mismatchedDays.length === 0) return null;
                    return (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 8,
                          paddingHorizontal: 10,
                          paddingVertical: 8,
                          borderRadius: 10,
                          backgroundColor: '#FFFBEB',
                          borderWidth: 1,
                          borderColor: '#FDE68A',
                          marginBottom: 10,
                        }}>
                        <FontAwesome name="exclamation-triangle" size={13} color="#D97706" />
                        <Text style={{ flex: 1, fontSize: 12, color: '#92400E', lineHeight: 17 }}>
                          {selectedDay === 'all'
                            ? `Khung giờ ở Ngày ${mismatchedDays.join(', ')} đang bị đảo lộn. Bạn nên chỉnh lại giờ hoặc sắp xếp lại điểm dừng.`
                            : 'Khung giờ trong ngày đang bị đảo lộn. Bạn nên chỉnh lại giờ hoặc sắp xếp lại điểm dừng cho hợp lý.'}
                        </Text>
                      </View>
                    );
                  })()}
                  {filteredDetails.map((detail, index) => {
                    // Cắt bỏ phần giây :00 nếu có
                    const formattedTime = (detail.startTime || '08:30').slice(0, 5);

                    return (
                      <View key={detail.id || index} style={styles.timelineItem}>
                        {/* Left Time Column */}
                        <View style={styles.timeCol}>
                          <Text style={styles.timeText}>{formattedTime}</Text>
                          <View style={styles.timeDot} />
                          {index < filteredDetails.length - 1 && <View style={styles.timeLine} />}
                        </View>

                        {/* Right Detail Card */}
                        <View style={styles.stopCard}>
                          {/* Header: Category Badge & Move Up/Down/Delete Actions */}
                          <View style={styles.stopHeader}>
                            <View style={styles.categoryBadge}>
                              <Text style={styles.categoryBadgeText}>{detail.category || 'Tham quan'}</Text>
                            </View>
                            <TouchableOpacity
                              onPress={() => handleOpenPickTargetTrip(detail)}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4,
                                paddingHorizontal: 8,
                                paddingVertical: 4,
                                borderRadius: 8,
                                backgroundColor: '#E0F2FE',
                                borderWidth: 1,
                                borderColor: '#BAE6FD',
                              }}>
                              <FontAwesome name="plus" size={10} color="#0369A1" />
                              <Text style={{ fontSize: 11, fontWeight: '700', color: '#0369A1' }}>
                                Thêm vào lịch
                              </Text>
                            </TouchableOpacity>
                            {effectiveCanEditDetails && (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <TouchableOpacity
                                  disabled={index === 0}
                                  onPress={() => handleMoveStop(index, -1)}
                                  style={[styles.deleteTouch, { opacity: index === 0 ? 0.25 : 1 }]}
                                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                                  <FontAwesome name="arrow-up" size={12} color="#0284C7" />
                                </TouchableOpacity>

                                <TouchableOpacity
                                  disabled={index === filteredDetails.length - 1}
                                  onPress={() => handleMoveStop(index, 1)}
                                  style={[styles.deleteTouch, { opacity: index === filteredDetails.length - 1 ? 0.25 : 1 }]}
                                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                                  <FontAwesome name="arrow-down" size={12} color="#0284C7" />
                                </TouchableOpacity>

                                <TouchableOpacity
                                  onPress={() => handleEditStop(detail)}
                                  style={styles.deleteTouch}
                                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                  accessibilityLabel="Chỉnh sửa trạm dừng này">
                                  <FontAwesome name="pencil" size={12} color="#0284C7" />
                                </TouchableOpacity>

                                {detail.id ? (
                                  <TouchableOpacity
                                    onPress={() => handleDeleteStop(detail.id)}
                                    style={styles.deleteTouch}>
                                    <FontAwesome name="trash-o" size={13} color="#EF4444" />
                                  </TouchableOpacity>
                                ) : null}
                              </View>
                            )}
                          </View>

                          {/* Title */}
                          <Text style={styles.stopTitle}>{detail.locationName}</Text>

                          {/* Address & Google Maps Link (clean flat row matching Web) */}
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 }}>
                              <FontAwesome
                                name="map-marker"
                                size={12}
                                color="#0284C7"
                                style={{ marginRight: 5 }}
                              />
                              <Text style={[styles.addressText, { flex: 1 }]} numberOfLines={2}>
                                {detail.locationAddress ||
                                  (fullItin?.destination
                                    ? `${fullItin.destination}, Việt Nam`
                                    : 'Việt Nam')}
                              </Text>
                            </View>
                            <TouchableOpacity
                              activeOpacity={0.8}
                              style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 2, paddingHorizontal: 4 }}
                              onPress={() => {
                                const q = encodeURIComponent(
                                  `${detail.locationName}, ${detail.locationAddress || fullItin?.destination || ''}`
                                );
                                Linking.openURL(
                                  `https://www.google.com/maps/search/?api=1&query=${q}`
                                ).catch(() => {
                                  showToast({
                                    kind: 'error',
                                    title: 'Không mở được bản đồ',
                                    message: 'Vui lòng thử lại sau.',
                                  });
                                });
                              }}>
                              <Text style={[styles.mapBtnText, { color: '#0284C7' }]}>Chỉ đường</Text>
                              <FontAwesome name="external-link" size={9} color="#0284C7" style={{ marginLeft: 3 }} />
                            </TouchableOpacity>
                          </View>

                          {/* Note / Tip (clean muted text matching Web) */}
                          {detail.note ? (
                            <Text style={{ fontSize: 12, color: '#64748B', lineHeight: 17, marginTop: 4 }}>
                              {detail.note}
                            </Text>
                          ) : null}

                          {/* Bottom Row: Cost & Transit */}
                          <View style={styles.stopBottomRow}>
                            <View style={styles.costRow}>
                              <FontAwesome
                                name="money"
                                size={11}
                                color={detail.estimatedCost ? '#D97706' : '#5A5146'}
                                style={{ marginRight: 4 }}
                              />
                              <Text
                                style={[
                                  styles.costText,
                                  !detail.estimatedCost && { color: '#5A5146', fontWeight: '500' },
                                ]}>
                                {detail.estimatedCost
                                  ? `~${detail.estimatedCost.toLocaleString('vi-VN')} đ`
                                  : 'Theo thực tế'}
                              </Text>
                            </View>

                            {detail.transitInfo ? (
                              <View style={styles.transitRow}>
                                <FontAwesome name="car" size={11} color="#5A5146" style={{ marginRight: 4 }} />
                                <Text style={styles.transitText}>{detail.transitInfo}</Text>
                              </View>
                            ) : null}
                          </View>
                        </View>
                      </View>
                    );
                  })}

                  {effectiveCanEditDetails && (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.addMoreStopBtn}
                      onPress={() => handleOpenAddStop(selectedDay === 'all' ? 1 : selectedDay)}>
                      <FontAwesome name="plus" size={12} color="#B0522F" style={{ marginRight: 6 }} />
                      <Text style={styles.addMoreStopBtnText}>
                        Thêm trạm dừng vào Ngày {selectedDay === 'all' ? 1 : selectedDay}
                      </Text>
                    </TouchableOpacity>
                  )}
                </>
              )}
            </View>
            </>
            )}
          </ScrollView>
        )}

        {/* Modal Thêm trạm dừng mới */}
        <Modal
          visible={addStopVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setAddStopVisible(false)}>
          <View style={styles.addModalOverlay}>
            <View style={styles.addModalCard}>
              <View style={styles.addModalHeader}>
                <Text style={styles.addModalTitle}>{editingDetailId ? 'Chỉnh sửa trạm dừng' : 'Thêm trạm dừng mới'}</Text>
                <TouchableOpacity onPress={() => setAddStopVisible(false)}>
                  <FontAwesome name="times" size={18} color="#5A5146" />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 380 }}>
                {/* Ngày */}
                <Text style={styles.fieldLabel}>Chọn ngày (Ngày 1 - {maxDay})</Text>
                <View style={styles.dayPickRow}>
                  {Array.from({ length: maxDay }).map((_, i) => {
                    const d = i + 1;
                    const isSel = newStopDay === d;
                    return (
                      <TouchableOpacity
                        key={d}
                        style={[styles.dayPickBtn, isSel && styles.dayPickBtnActive]}
                        onPress={() => setNewStopDay(d)}>
                        <Text style={[styles.dayPickText, isSel && styles.dayPickTextActive]}>
                          N{d}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Giờ */}
                <Text style={styles.fieldLabel}>Thời gian (VD: 08:30)</Text>
                {(() => {
                  const activeHHMM = normalizeHHMM(newStopTime);
                  const stopConflict = activeHHMM
                    ? findTimeConflict(fullItin?.details, newStopDay, activeHHMM, editingDetailId)
                    : null;
                  const freeSlot = stopConflict
                    ? suggestNextFreeTime(fullItin?.details, newStopDay, activeHHMM || '08:30', editingDetailId)
                    : null;
                  return (
                    <View>
                      <TextInput
                        style={[
                          styles.fieldInput,
                          stopConflict && styles.fieldInputConflict,
                        ]}
                        value={newStopTime}
                        onChangeText={setNewStopTime}
                        placeholder="08:30"
                        placeholderTextColor="#8A7F70"
                        keyboardType="numbers-and-punctuation"
                        maxLength={5}
                      />
                      <View style={styles.quickTimeRow}>
                        <Text style={styles.quickTimeLabel}>Gợi ý nhanh:</Text>
                        {['08:30', '10:00', '14:00', '16:00', '18:30', '20:00'].map((t) => {
                          const isSelected = activeHHMM === t;
                          const chipConflict = findTimeConflict(fullItin?.details, newStopDay, t, editingDetailId);
                          return (
                            <TouchableOpacity
                              key={t}
                              style={[
                                styles.quickTimeChip,
                                chipConflict && !isSelected && styles.quickTimeChipConflict,
                                isSelected && (chipConflict ? styles.quickTimeChipConflictActive : styles.quickTimeChipActive),
                              ]}
                              onPress={() => setNewStopTime(t)}>
                              {chipConflict && (
                                <View style={[styles.quickTimeDot, isSelected && styles.quickTimeDotActive]} />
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
                      {stopConflict ? (
                        <View style={{ backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 10, padding: 10, marginTop: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <Text style={{ flex: 1, fontSize: 12, color: '#92400E', fontWeight: '600' }}>
                            Giờ {stopConflict.hhmm} đã có "{stopConflict.existingTitle}".
                          </Text>
                          <TouchableOpacity
                            onPress={() => setNewStopTime(freeSlot || '09:00')}
                            style={{ backgroundColor: '#D97706', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}>
                            <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>Đổi {freeSlot}</Text>
                          </TouchableOpacity>
                        </View>
                      ) : activeHHMM ? (
                        <Text style={styles.timeOkText}>✓ Giờ {activeHHMM} còn trống</Text>
                      ) : null}
                    </View>
                  );
                })()}

                {/* Tên hoạt động / Địa điểm */}
                <Text style={styles.fieldLabel}>Tên hoạt động / Điểm đến *</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={newStopLocation}
                  onChangeText={setNewStopLocation}
                  placeholder="VD: Cà phê sáng, Tham quan Bảo tàng..."
                  placeholderTextColor="#8A7F70"
                />

                <Text style={styles.fieldLabel}>Địa chỉ điểm dừng</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={newStopAddress}
                  onChangeText={setNewStopAddress}
                  placeholder={fullItin?.destination || 'Địa chỉ cụ thể (tùy chọn)'}
                  placeholderTextColor="#8A7F70"
                />

                {/* Danh mục */}
                <View style={{ marginTop: 4, marginBottom: 4 }}>
                  <FilterDropdown
                    label="Danh mục"
                    icon="tag"
                    value={newStopCategory}
                    onChange={setNewStopCategory}
                    options={Array.from(new Set([...STOP_CATEGORY_VALUES, ...(newStopCategory ? [newStopCategory] : [])])).map(
                      (cat) => ({ value: cat, label: cat })
                    )}
                  />
                </View>

                {/* Chi phí ước tính */}
                <Text style={styles.fieldLabel}>Dự toán chi phí (VNĐ)</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={newStopCost}
                  onChangeText={setNewStopCost}
                  keyboardType="numeric"
                  placeholder="VD: 150000 (để trống nếu miễn phí)"
                  placeholderTextColor="#8A7F70"
                />

                {/* Ghi chú */}
                <Text style={styles.fieldLabel}>Ghi chú / Mẹo nhỏ</Text>
                <TextInput
                  style={[styles.fieldInput, { height: 60, textAlignVertical: 'top' }]}
                  value={newStopNote}
                  onChangeText={setNewStopNote}
                  multiline
                  placeholder="Mang theo nón, đặt bàn trước..."
                  placeholderTextColor="#8A7F70"
                />
              </ScrollView>

              <View style={styles.addModalActions}>
                <TouchableOpacity
                  style={styles.cancelModalBtn}
                  onPress={() => setAddStopVisible(false)}>
                  <Text style={styles.cancelModalBtnText}>Hủy</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.submitModalBtn, submittingStop && { opacity: 0.6 }]}
                  disabled={submittingStop}
                  onPress={handleSaveStop}>
                  {submittingStop ? (
                    <ActivityIndicator size="small" color="#FFFDF8" />
                  ) : (
                    <Text style={styles.submitModalBtnText}>{editingDetailId ? 'Lưu thay đổi' : 'Thêm vào lịch trình'}</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Modal Chỉnh Sửa Toàn Bộ Chuyến Đi */}
        <Modal
          visible={Boolean(pickTargetStop)}
          transparent
          animationType="fade"
          onRequestClose={() => setPickTargetStop(null)}>
          <View style={styles.addModalOverlay}>
            <View style={[styles.addModalCard, { maxHeight: '85%' }]}>
              <View style={styles.addModalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <FontAwesome name="plus-circle" size={18} color="#0284C7" />
                  <Text style={styles.addModalTitle} numberOfLines={1}>
                    Thêm vào lịch của tôi
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setPickTargetStop(null)}>
                  <FontAwesome name="times" size={18} color="#5A5146" />
                </TouchableOpacity>
              </View>

              <Text style={{ fontSize: 13, fontWeight: '700', color: '#1E1A15', marginBottom: 10 }}>
                📍 {pickTargetStop?.locationName}
              </Text>

              {loadingMyTrips ? (
                <ActivityIndicator size="small" color="#B0522F" style={{ marginVertical: 20 }} />
              ) : myTripsList.length === 0 ? (
                <Text style={{ fontSize: 12.5, color: '#6B6154', marginVertical: 14 }}>
                  Bạn chưa có lịch trình nào trong kho. Hãy tạo một lịch trình ở tab Lịch trình trước nhé!
                </Text>
              ) : (
                <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
                  <Text style={styles.fieldLabel}>Chọn lịch trình đích *</Text>
                  {myTripsList.map((trip) => {
                    const active = selectedTargetTripId === trip.id;
                    return (
                      <TouchableOpacity
                        key={trip.id}
                        onPress={() => setSelectedTargetTripId(trip.id)}
                        style={{
                          padding: 10,
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: active ? '#B0522F' : '#E5DEC9',
                          backgroundColor: active ? '#FDF3EE' : '#FAF7F0',
                          marginBottom: 8,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}>
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <Text style={{ fontSize: 13, fontWeight: '700', color: '#1E1A15' }} numberOfLines={1}>
                            {trip.title}
                          </Text>
                          <Text style={{ fontSize: 11, color: '#6B6154' }}>{trip.destination}</Text>
                        </View>
                        {active && <FontAwesome name="check-circle" size={16} color="#B0522F" />}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              {myTripsList.length > 0 && (
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Ngày thứ</Text>
                    <TextInput
                      style={styles.fieldInput}
                      value={String(pickTargetDay)}
                      onChangeText={(v) => setPickTargetDay(Math.max(1, parseInt(v.replace(/\D/g, ''), 10) || 1))}
                      keyboardType="number-pad"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Giờ (HH:MM)</Text>
                    <TextInput
                      style={styles.fieldInput}
                      value={pickTargetTime}
                      onChangeText={setPickTargetTime}
                      placeholder="08:30"
                      maxLength={5}
                    />
                  </View>
                </View>
              )}

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <TouchableOpacity
                  onPress={() => setPickTargetStop(null)}
                  style={{
                    flex: 1,
                    paddingVertical: 11,
                    borderRadius: 10,
                    backgroundColor: '#F3EFE6',
                    alignItems: 'center',
                  }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#5A5146' }}>Hủy</Text>
                </TouchableOpacity>
                {myTripsList.length > 0 && (
                  <TouchableOpacity
                    disabled={!selectedTargetTripId || addingToMyTrip}
                    onPress={handleConfirmAddStopToMyTrip}
                    style={{
                      flex: 2,
                      paddingVertical: 11,
                      borderRadius: 10,
                      backgroundColor: '#B0522F',
                      alignItems: 'center',
                      opacity: addingToMyTrip ? 0.6 : 1,
                    }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>
                      {addingToMyTrip ? 'Đang thêm...' : 'Thêm vào lịch'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        </Modal>

        {/* Modal Chỉnh Sửa Toàn Bộ Chuyến Đi */}
        <Modal
          visible={editTripVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setEditTripVisible(false)}>
          <View style={styles.addModalOverlay}>
            <View style={[styles.addModalCard, { maxHeight: '90%' }]}>
              <View style={styles.addModalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <FontAwesome name="pencil-square-o" size={18} color="#B0522F" />
                  <Text style={styles.addModalTitle}>Chỉnh sửa chuyến đi</Text>
                </View>
                <TouchableOpacity onPress={() => setEditTripVisible(false)}>
                  <FontAwesome name="times" size={18} color="#5A5146" />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 460 }}>
                {/* Tên chuyến đi */}
                <Text style={styles.fieldLabel}>Tên lịch trình / Chuyến đi *</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={editTitle}
                  onChangeText={setEditTitle}
                  placeholder="VD: Khám phá Đà Nẵng 3N2Đ"
                  placeholderTextColor="#8A7F70"
                />

                {/* Điểm đến */}
                <Text style={styles.fieldLabel}>Điểm đến chính *</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={editDestination}
                  onChangeText={setEditDestination}
                  placeholder="VD: Đà Nẵng, Phú Quốc..."
                  placeholderTextColor="#8A7F70"
                />

                {/* Ngày đi & Ngày về */}
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Ngày bắt đầu (YYYY-MM-DD)</Text>
                    <TextInput
                      style={styles.fieldInput}
                      value={editStartDate}
                      onChangeText={setEditStartDate}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor="#8A7F70"
                      keyboardType="numbers-and-punctuation"
                      maxLength={10}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Ngày kết thúc (YYYY-MM-DD)</Text>
                    <TextInput
                      style={styles.fieldInput}
                      value={editEndDate}
                      onChangeText={setEditEndDate}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor="#8A7F70"
                      keyboardType="numbers-and-punctuation"
                      maxLength={10}
                    />
                  </View>
                </View>

                {/* Ngân sách */}
                <Text style={styles.fieldLabel}>Dự toán tổng ngân sách (VNĐ)</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={editBudget}
                  onChangeText={setEditBudget}
                  keyboardType="numeric"
                  placeholder="VD: 5000000"
                  placeholderTextColor="#8A7F70"
                  maxLength={12}
                />

                {/* Nhóm đồng hành & Phong cách du lịch (Dropdown gọn khớp CSDL) */}
                <View style={{ marginTop: 4, marginBottom: 4 }}>
                  <FilterDropdown
                    label="Nhóm đồng hành"
                    icon="users"
                    value={editGroupType}
                    onChange={setEditGroupType}
                    options={Array.from(new Set([...GROUP_TYPE_VALUES, ...(editGroupType ? [editGroupType] : [])])).map(
                      (g) => ({ value: g, label: g })
                    )}
                  />
                </View>

                <View style={{ marginTop: 4, marginBottom: 4 }}>
                  <FilterDropdown
                    label="Phong cách du lịch"
                    icon="compass"
                    value={editTravelStyle}
                    onChange={setEditTravelStyle}
                    options={Array.from(new Set([...TRAVEL_STYLE_VALUES, ...(editTravelStyle ? [editTravelStyle] : [])])).map(
                      (s) => ({ value: s, label: s })
                    )}
                  />
                </View>

                {/* Chế độ hiển thị */}
                <Text style={styles.fieldLabel}>Chế độ hiển thị</Text>
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 8 }}>
                  <TouchableOpacity
                    style={[
                      styles.categoryChoice,
                      { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingVertical: 10 },
                      editIsPublic && { backgroundColor: '#DCFCE7', borderColor: '#15803D' },
                    ]}
                    onPress={() => setEditIsPublic(true)}>
                    <FontAwesome name="globe" size={14} color={editIsPublic ? '#15803D' : '#5A5146'} />
                    <Text style={[styles.categoryChoiceText, editIsPublic && { color: '#15803D', fontWeight: '700' }]}>
                      Công khai
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.categoryChoice,
                      { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingVertical: 10 },
                      !editIsPublic && { backgroundColor: '#FEF3C7', borderColor: '#B45309' },
                    ]}
                    onPress={() => setEditIsPublic(false)}>
                    <FontAwesome name="lock" size={14} color={!editIsPublic ? '#B45309' : '#5A5146'} />
                    <Text style={[styles.categoryChoiceText, !editIsPublic && { color: '#B45309', fontWeight: '700' }]}>
                      Riêng tư
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Ảnh bìa chuyến đi */}
                <Text style={styles.fieldLabel}>Ảnh bìa chuyến đi</Text>
                <View
                  style={{
                    height: 136,
                    borderRadius: 12,
                    overflow: 'hidden',
                    borderWidth: 1,
                    borderColor: '#E5DEC9',
                    backgroundColor: '#F3EEE4',
                    marginBottom: 8,
                    position: 'relative',
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}>
                  {editCoverImageUrl ? (
                    <Image
                      source={{ uri: editCoverImageUrl }}
                      style={{ width: '100%', height: '100%' }}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={{ alignItems: 'center', gap: 6 }}>
                      <FontAwesome name="image" size={24} color="#8A7F70" />
                      <Text style={{ fontSize: 12, color: '#8A7F70' }}>Chưa có ảnh bìa chuyến đi</Text>
                    </View>
                  )}
                  <TouchableOpacity
                    disabled={uploadingEditCover}
                    onPress={handlePickEditCoverImage}
                    style={{
                      position: 'absolute',
                      right: 10,
                      bottom: 10,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingVertical: 7,
                      paddingHorizontal: 12,
                      borderRadius: 10,
                      backgroundColor: 'rgba(255,255,255,0.95)',
                    }}>
                    {uploadingEditCover ? (
                      <ActivityIndicator size="small" color="#B0522F" />
                    ) : (
                      <FontAwesome name="upload" size={13} color="#B0522F" />
                    )}
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#2B241D' }}>
                      {uploadingEditCover ? 'Đang tải...' : 'Tải ảnh từ máy'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>

              <View style={styles.addModalActions}>
                <TouchableOpacity
                  style={styles.cancelModalBtn}
                  onPress={() => setEditTripVisible(false)}>
                  <Text style={styles.cancelModalBtnText}>Hủy bỏ</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.submitModalBtn, submittingEdit && { opacity: 0.6 }]}
                  disabled={submittingEdit}
                  onPress={handleSaveTripEdit}>
                  {submittingEdit ? (
                    <ActivityIndicator size="small" color="#FFFDF8" />
                  ) : (
                    <Text style={styles.submitModalBtnText}>Lưu thay đổi 🎉</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Thông báo & hộp xác nhận trong chính modal */}
        <ConfirmHost enabled={visible} />
        <ToastHost enabled={visible} />
        <ItineraryShareSheet
          visible={shareOpen}
          itinerary={fullItin}
          onClose={() => setShareOpen(false)}
        />
        <ChatModal
          visible={chatOpen}
          initialRoomId={chatRoomId}
          onClose={() => setChatOpen(false)}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F4EC',
  },
  topNavbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFDF8',
    borderBottomWidth: 1,
    borderBottomColor: '#E4DACB',
  },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 5,
    backgroundColor: '#F3EDE2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1E1A15',
    fontFamily: SERIF_FONT,
    flex: 1,
    textAlign: 'center',
    marginHorizontal: 10,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    fontSize: 13,
    color: '#5A5146',
    marginTop: 10,
    fontFamily: SERIF_FONT,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  heroCard: {
    height: 180,
    position: 'relative',
    backgroundColor: '#1E1A15',
    justifyContent: 'flex-end',
    padding: 16,
  },
  heroImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  heroScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(30, 26, 21, 0.65)',
  },
  heroBadgesScroll: {
    marginBottom: 6,
    flexGrow: 0,
  },
  heroBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 28,
  },
  destBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 5,
  },
  destBadgeText: {
    color: '#FFFDF8',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: SERIF_FONT,
  },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#B0522F',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 5,
  },
  aiBadgeText: {
    color: '#FFFDF8',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: SERIF_FONT,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFDF8',
    fontFamily: SERIF_FONT,
    lineHeight: 26,
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#FFFDF8',
    marginHorizontal: 16,
    marginTop: -16,
    borderRadius: 6,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#E4DACB',
    shadowColor: '#5A5146',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 0,
    zIndex: 10,
  },
  statCol: {
    alignItems: 'center',
    flex: 1,
  },
  statIconBox: {
    width: 28,
    height: 28,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  statLabel: {
    fontSize: 10,
    color: '#5A5146',
    fontWeight: '600',
    fontFamily: SERIF_FONT,
  },
  statValue: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1E1A15',
    fontFamily: SERIF_FONT,
    marginTop: 1,
  },
  statDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#F3EDE2',
  },
  daySection: {
    marginTop: 18,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1E1A15',
    fontFamily: SERIF_FONT,
    marginBottom: 10,
  },
  dayScroll: {
    gap: 8,
  },
  dayPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 5,
    backgroundColor: '#E4DACB',
  },
  dayPillActive: {
    backgroundColor: '#B0522F',
  },
  dayPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#5A5146',
    fontFamily: SERIF_FONT,
  },
  dayPillTextActive: {
    color: '#FFFDF8',
  },
  timelineSection: {
    marginTop: 14,
    paddingHorizontal: 16,
  },
  emptyBox: {
    backgroundColor: '#FFFDF8',
    borderRadius: 6,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E4DACB',
  },
  emptyBoxTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#3B332A',
    marginTop: 8,
    fontFamily: SERIF_FONT,
  },
  emptyBoxSub: {
    fontSize: 12,
    color: '#5A5146',
    textAlign: 'center',
    marginTop: 4,
    fontFamily: SERIF_FONT,
  },
  timelineItem: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  timeCol: {
    width: 52,
    alignItems: 'center',
    paddingTop: 4,
  },
  timeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B0522F',
    fontFamily: SERIF_FONT,
  },
  timeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#B0522F',
    marginTop: 5,
  },
  timeLine: {
    width: 2,
    flex: 1,
    backgroundColor: '#E8D5C9',
    marginTop: 4,
  },
  stopCard: {
    flex: 1,
    backgroundColor: '#FFFDF8',
    borderRadius: 6,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E4DACB',
    shadowColor: '#5A5146',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 3,
    elevation: 0,
  },
  stopHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  categoryBadge: {
    backgroundColor: '#F6E6DD',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  categoryBadgeText: {
    color: '#B0522F',
    fontSize: 10,
    fontWeight: '700',
    fontFamily: SERIF_FONT,
  },
  deleteTouch: {
    padding: 3,
  },
  stopTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1E1A15',
    fontFamily: SERIF_FONT,
    lineHeight: 19,
  },
  addressBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8F4EC',
    borderRadius: 5,
    paddingHorizontal: 9,
    paddingVertical: 7,
    marginTop: 7,
    borderWidth: 1,
    borderColor: '#E4DACB',
    gap: 8,
  },
  addressLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    flex: 1,
  },
  addressText: {
    fontSize: 11,
    color: '#5A5146',
    lineHeight: 15,
    fontFamily: SERIF_FONT,
  },
  mapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFDF8',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#E8D5C9',
  },
  mapBtnText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#B0522F',
    fontFamily: SERIF_FONT,
  },
  noteBox: {
    backgroundColor: '#FFFBEB',
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#FEF3C7',
  },
  noteText: {
    fontSize: 11,
    color: '#92400E',
    lineHeight: 15,
    fontFamily: SERIF_FONT,
  },
  stopBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F3EDE2',
  },
  costRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  costText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#D97706',
    fontFamily: SERIF_FONT,
  },
  transitRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  transitText: {
    fontSize: 10,
    color: '#5A5146',
    fontFamily: SERIF_FONT,
  },
  addFirstStopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#B0522F',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 5,
    marginTop: 12,
  },
  addFirstStopBtnText: {
    color: '#FFFDF8',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: SERIF_FONT,
  },
  addMoreStopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F6E6DD',
    borderWidth: 1,
    borderColor: '#E8D5C9',
    borderStyle: 'dashed',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 5,
    marginTop: 10,
  },
  addMoreStopBtnText: {
    color: '#B0522F',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: SERIF_FONT,
  },
  addModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(30, 26, 21, 0.6)',
    justifyContent: 'center',
    padding: 16,
  },
  addModalCard: {
    backgroundColor: '#FFFDF8',
    borderRadius: 6,
    padding: 20,
    maxHeight: '85%',
  },
  addModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E4DACB',
    marginBottom: 12,
  },
  addModalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#1E1A15',
    fontFamily: SERIF_FONT,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#5A5146',
    marginTop: 10,
    marginBottom: 4,
    fontFamily: SERIF_FONT,
  },
  fieldInput: {
    backgroundColor: '#F8F4EC',
    borderWidth: 1,
    borderColor: '#D9CDBE',
    borderRadius: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#1E1A15',
  },
  fieldInputConflict: {
    borderColor: '#D97706',
    backgroundColor: '#FFFBEB',
  },
  quickTimeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  quickTimeLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#8A7F70',
    marginRight: 2,
  },
  quickTimeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D9CDBE',
    backgroundColor: '#FFFDF8',
  },
  quickTimeChipActive: {
    backgroundColor: '#B0522F',
    borderColor: '#B0522F',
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
    fontSize: 11,
    fontWeight: '700',
    color: '#5A5146',
  },
  quickTimeChipTextActive: {
    color: '#FFFDF8',
  },
  quickTimeChipTextConflict: {
    color: '#92400E',
  },
  timeOkText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#047857',
    marginTop: 5,
  },
  dayPickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  dayPickBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 5,
    backgroundColor: '#F3EDE2',
    borderWidth: 1,
    borderColor: '#E4DACB',
  },
  dayPickBtnActive: {
    backgroundColor: '#B0522F',
    borderColor: '#B0522F',
  },
  dayPickText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#5A5146',
  },
  dayPickTextActive: {
    color: '#FFFDF8',
  },
  categoryPickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  categoryChoice: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 5,
    backgroundColor: '#F3EDE2',
    borderWidth: 1,
    borderColor: '#E4DACB',
  },
  categoryChoiceActive: {
    backgroundColor: '#F6E6DD',
    borderColor: '#B0522F',
  },
  categoryChoiceText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#5A5146',
  },
  categoryChoiceTextActive: {
    color: '#B0522F',
    fontWeight: '700',
  },
  addModalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E4DACB',
  },
  cancelModalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 5,
    backgroundColor: '#F3EDE2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelModalBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#5A5146',
  },
  submitModalBtn: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: 5,
    backgroundColor: '#B0522F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitModalBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFDF8',
  },
});
