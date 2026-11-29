import FontAwesome from '@expo/vector-icons/FontAwesome';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text, TextInput } from '@/components/Themed';
import { showToast } from '@/components/Toast';
import { WF_PAPER } from '@/constants/Colors';
import { SERIF_FONT } from '@/constants/Typography';
import { CreatePlacePayload, placeApi, PlaceItem, uploadApi } from '@/src/services/api';

interface AddPlaceModalProps {
  visible: boolean;
  onClose: () => void;
  onPlaceCreated: (place: PlaceItem) => void;
}

const CATEGORY_ITEMS = [
  { id: 'Danh Lam & Thắng Cảnh', label: 'Thắng Cảnh' },
  { id: 'Biển Đảo & Nghỉ Dưỡng', label: 'Biển Đảo' },
  { id: 'Cà Phê', label: 'Cà Phê' },
  { id: 'Ẩm Thực & Đặc Sản', label: 'Ẩm Thực' },
  { id: 'Di Sản & Văn Hóa', label: 'Di Sản Văn Hóa' },
  { id: 'Homestay & Khách Sạn', label: 'Homestay' },
  { id: 'Cắm Trại & Hoạt Động', label: 'Cắm Trại & Phượt' },
  { id: 'Núi Rừng & Mây Ngàn', label: 'Núi Rừng' },
];

const POPULAR_CITIES = [
  'Đà Lạt',
  'Đà Nẵng',
  'Hà Nội',
  'TP. Hồ Chí Minh',
  'Hội An',
  'Phú Quốc',
  'Sa Pa',
  'Ninh Bình',
  'Nha Trang',
  'Hà Giang',
  'Huế',
  'Vũng Tàu',
];

export function AddPlaceModal({ visible, onClose, onPlaceCreated }: AddPlaceModalProps) {
  const insets = useSafeAreaInsets();

  const [name, setName] = useState('');
  const [categoryName, setCategoryName] = useState('Danh Lam & Thắng Cảnh');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [description, setDescription] = useState('');
  const [openHours, setOpenHours] = useState('07:30 - 21:00');
  const [ticketPrice, setTicketPrice] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [showUrlFallback, setShowUrlFallback] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const resetForm = () => {
    setName('');
    setCategoryName('Danh Lam & Thắng Cảnh');
    setCity('');
    setAddress('');
    setLatitude('');
    setLongitude('');
    setDescription('');
    setOpenHours('07:30 - 21:00');
    setTicketPrice('');
    setPhoneNumber('');
    setImages([]);
    setShowUrlFallback(false);
    setUrlInput('');
    setGpsFeedback(null);
  };

  const fetchNominatim = async (searchQuery: string): Promise<{ lat: number; lon: number } | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(searchQuery)}&format=json&limit=1&countrycodes=vn`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'vi,en;q=0.9',
          'User-Agent': 'WayfareTravelMobile/1.0',
        },
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0 && data[0].lat && data[0].lon) {
        const lat = Number(data[0].lat);
        const lon = Number(data[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon };
      }
      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  const handleAutoGeocode = async () => {
    const cleanAddr = address.trim();
    const cleanCity = city.trim();
    if (!cleanAddr && !cleanCity) {
      setGpsFeedback({
        kind: 'info',
        text: 'Vui lòng nhập địa chỉ cụ thể hoặc chọn tỉnh/thành trước khi lấy GPS.',
      });
      showToast({
        kind: 'info',
        title: 'Nhập địa chỉ trước',
        message: 'Vui lòng nhập địa chỉ cụ thể hoặc tỉnh/thành để tìm tọa độ GPS.',
      });
      return;
    }

    setIsGeocoding(true);
    setGpsFeedback(null);
    try {
      const sanitized = cleanAddr.replace(/-/g, ', ').replace(/\//g, ', ').trim();
      const fullQuery = [sanitized, cleanCity, 'Việt Nam'].filter(Boolean).join(', ');
      let coords = await fetchNominatim(fullQuery);

      if (!coords && cleanCity) {
        coords = await fetchNominatim(`${cleanCity}, Việt Nam`);
      }

      // Fallback sang bộ định vị gốc của thiết bị (Expo Location) nếu Nominatim bị chặn/timeout
      if (!coords) {
        try {
          const nativeResults = await Location.geocodeAsync(fullQuery);
          if (nativeResults?.length && Number.isFinite(nativeResults[0].latitude) && Number.isFinite(nativeResults[0].longitude)) {
            coords = { lat: nativeResults[0].latitude, lon: nativeResults[0].longitude };
          } else if (cleanCity) {
            const cityNative = await Location.geocodeAsync(`${cleanCity}, Vietnam`);
            if (cityNative?.length && Number.isFinite(cityNative[0].latitude) && Number.isFinite(cityNative[0].longitude)) {
              coords = { lat: cityNative[0].latitude, lon: cityNative[0].longitude };
            }
          }
        } catch {
          // Bỏ qua nếu thiết bị không hỗ trợ geocoding ngoại tuyến
        }
      }

      if (coords) {
        setLatitude(coords.lat.toFixed(6));
        setLongitude(coords.lon.toFixed(6));
        setGpsFeedback(null);
        showToast({
          kind: 'success',
          title: 'Đã ghim GPS',
          message: `Tọa độ: ${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`,
        });
      } else {
        setGpsFeedback({
          kind: 'info',
          text: 'Chưa tìm thấy tọa độ chính xác từ địa chỉ này. Bạn có thể bấm "Vị trí hiện tại" hoặc gửi luôn để hệ thống tự định vị.',
        });
        showToast({
          kind: 'info',
          title: 'Không tìm thấy tọa độ tự động',
          message: 'Bạn có thể dùng "Vị trí hiện tại" hoặc gửi đề xuất để hệ thống tự định vị.',
        });
      }
    } catch {
      setGpsFeedback({
        kind: 'error',
        text: 'Không thể kết nối dịch vụ bản đồ. Hãy thử bấm "Vị trí hiện tại".',
      });
      showToast({
        kind: 'error',
        title: 'Lỗi định vị GPS',
        message: 'Không thể kết nối đến dịch vụ bản đồ.',
      });
    } finally {
      setIsGeocoding(false);
    }
  };

  const handleGetCurrentLocation = async () => {
    setIsLocating(true);
    setGpsFeedback(null);
    try {
      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        const msg = 'Dịch vụ định vị (GPS) trên điện thoại đang tắt. Vui lòng bật GPS trong Cài đặt.';
        setGpsFeedback({ kind: 'error', text: msg });
        showToast({ kind: 'info', title: 'GPS đang tắt', message: msg });
        return;
      }

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        const msg = 'Ứng dụng chưa được cấp quyền truy cập vị trí. Vui lòng cho phép quyền vị trí.';
        setGpsFeedback({ kind: 'error', text: msg });
        showToast({ kind: 'info', title: 'Quyền vị trí bị từ chối', message: msg });
        return;
      }

      let loc: Location.LocationObject | null = null;
      try {
        loc = await Promise.race([
          Location.getCurrentPositionAsync({
            accuracy: Platform.OS === 'android' ? Location.Accuracy.Low : Location.Accuracy.Balanced,
          }),
          new Promise<null>((_, reject) => setTimeout(() => reject(new Error('GPS_TIMEOUT')), 10000)),
        ]);
      } catch {
        loc = await Location.getLastKnownPositionAsync({ maxAge: 300000 });
      }

      if (loc?.coords) {
        const lat = loc.coords.latitude;
        const lng = loc.coords.longitude;
        setLatitude(lat.toFixed(6));
        setLongitude(lng.toFixed(6));

        // Tự động điền tỉnh/thành & địa chỉ nếu người dùng chưa nhập
        if (!address.trim() || !city.trim()) {
          try {
            const [rev] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
            if (rev) {
              const detectedCity = rev.city || rev.subregion || rev.region || '';
              if (!city.trim() && detectedCity) setCity(detectedCity);
              if (!address.trim()) {
                const parts = [rev.streetNumber, rev.street, rev.district, rev.subregion, detectedCity]
                  .filter(Boolean)
                  .filter((v, i, arr) => arr.indexOf(v) === i);
                if (parts.length > 0) setAddress(parts.join(' - '));
              }
            }
          } catch {
            // Không chặn luồng nếu reverse geocode thất bại
          }
        }

        setGpsFeedback(null);
        showToast({
          kind: 'success',
          title: 'Đã ghim vị trí hiện tại',
          message: `GPS: ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        });
      } else {
        const msg = 'Không bắt được tín hiệu GPS lúc này. Hãy kiểm tra GPS thiết bị hoặc dùng "Lấy GPS từ địa chỉ".';
        setGpsFeedback({ kind: 'error', text: msg });
        showToast({ kind: 'error', title: 'Chưa lấy được GPS', message: msg });
      }
    } catch (e: any) {
      const msg = e?.message || 'Không thể lấy vị trí hiện tại của thiết bị.';
      setGpsFeedback({ kind: 'error', text: msg });
      showToast({
        kind: 'error',
        title: 'Lỗi lấy vị trí',
        message: msg,
      });
    } finally {
      setIsLocating(false);
    }
  };

  const handleAddImageUrl = () => {
    const raw = urlInput.trim();
    if (!raw) return;
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(raw);
    } catch {
      showToast({ kind: 'error', title: 'URL không hợp lệ', message: 'Nhập đầy đủ liên kết ảnh bắt đầu bằng https://.' });
      return;
    }
    if (!['http:', 'https:'].includes(parsedUrl.protocol) || raw.length > 500) {
      showToast({
        kind: 'error',
        title: 'URL không hợp lệ',
        message: 'Liên kết ảnh cần dùng http/https và không quá 500 ký tự.',
      });
      return;
    }
    setImages((prev) => [...prev, raw].slice(0, 6));
    setUrlInput('');
    setShowUrlFallback(false);
    showToast({
      kind: 'success',
      title: 'Đã thêm ảnh',
      message: 'Đã thêm liên kết ảnh vào danh sách ảnh địa điểm.',
    });
  };

  const handlePickImages = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showToast({
          kind: 'info',
          title: 'Cần quyền truy cập ảnh',
          message: 'Vui lòng cấp quyền thư viện ảnh để tải hình ảnh địa điểm lên Cloud CDN.',
        });
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: Math.max(1, 6 - images.length),
        quality: 0.8,
      });
      if (result.canceled || !result.assets?.length) return;

      setUploadingImage(true);
      const uploaded: string[] = [];
      let failedUploads = 0;
      for (const asset of result.assets) {
        if (asset.fileSize && asset.fileSize > 15 * 1024 * 1024) {
          failedUploads += 1;
          continue;
        }
        try {
          const url = await uploadApi.uploadSingle(asset.uri, asset.fileName || undefined, asset.mimeType || undefined);
          if (url) uploaded.push(url);
        } catch (err: any) {
          failedUploads += 1;
          console.warn('Upload ảnh địa điểm thất bại:', err?.message || err);
        }
      }
      setImages((prev) => [...prev, ...uploaded].slice(0, 6));
      if (uploaded.length > 0) {
        showToast({
          kind: failedUploads ? 'info' : 'success',
          title: failedUploads ? 'Đã tải một phần ảnh' : 'Tải ảnh thành công',
          message: failedUploads
            ? `${uploaded.length} ảnh đã sẵn sàng; ${failedUploads} ảnh chưa tải được.`
            : `Đã lưu trữ ${uploaded.length} ảnh lên Cloudinary Cloud CDN.`,
        });
      } else if (failedUploads) {
        showToast({ kind: 'error', title: 'Tải ảnh thất bại', message: 'Không ảnh nào tải được. Kiểm tra kết nối rồi thử lại.' });
      }
    } catch (err: any) {
      showToast({
        kind: 'error',
        title: 'Không chọn được ảnh',
        message: err?.message || 'Vui lòng thử lại sau ít phút.',
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      showToast({
        kind: 'error',
        title: 'Thiếu tên địa điểm',
        message: 'Vui lòng nhập tên địa điểm du lịch muốn đề xuất.',
      });
      return;
    }
    if (!address.trim()) {
      showToast({
        kind: 'error',
        title: 'Thiếu địa chỉ',
        message: 'Vui lòng nhập địa chỉ cụ thể để du khách có thể tìm đường.',
      });
      return;
    }
    if (!city.trim()) {
      showToast({ kind: 'error', title: 'Thiếu tỉnh/thành phố', message: 'Chọn gợi ý hoặc nhập tỉnh/thành để địa điểm được tìm đúng.' });
      return;
    }
    if (name.trim().length > 150 || address.trim().length > 255 || city.trim().length > 100) {
      showToast({ kind: 'error', title: 'Thông tin quá dài', message: 'Tên tối đa 150 ký tự, địa chỉ 255 ký tự và tỉnh/thành 100 ký tự.' });
      return;
    }
    const hasLatitude = latitude.trim().length > 0;
    const hasLongitude = longitude.trim().length > 0;
    const latNum = hasLatitude ? Number(latitude) : undefined;
    const lngNum = hasLongitude ? Number(longitude) : undefined;
    if (hasLatitude !== hasLongitude || (hasLatitude && (!Number.isFinite(latNum) || !Number.isFinite(lngNum) || latNum! < -90 || latNum! > 90 || lngNum! < -180 || lngNum! > 180))) {
      showToast({ kind: 'error', title: 'Tọa độ GPS chưa hợp lệ', message: 'Cần đủ cả vĩ độ và kinh độ, trong giới hạn tọa độ hợp lệ.' });
      return;
    }
    if (phoneNumber.trim().length > 50 || openHours.trim().length > 100 || categoryName.length > 100) {
      showToast({ kind: 'error', title: 'Thông tin vượt giới hạn', message: 'Kiểm tra số điện thoại, giờ mở cửa và danh mục rồi thử lại.' });
      return;
    }
    const normalizedPrice = ticketPrice.trim().replace(/\D/g, '');
    const checkedPrice = normalizedPrice ? Number(normalizedPrice) : undefined;
    if (checkedPrice !== undefined && (!Number.isSafeInteger(checkedPrice) || checkedPrice > 9999999999)) {
      showToast({ kind: 'error', title: 'Giá vé không hợp lệ', message: 'Nhập mức giá không âm và không vượt giới hạn lưu trữ.' });
      return;
    }
    if (images.some(image => image.length > 500)) {
      showToast({ kind: 'error', title: 'Liên kết ảnh quá dài', message: 'Mỗi liên kết ảnh tối đa 500 ký tự.' });
      return;
    }

    setSubmitting(true);
    try {
      const priceNum = checkedPrice;
      const payload: CreatePlacePayload = {
        name: name.trim(),
        categoryName: categoryName || undefined,
        city: city || undefined,
        address: address.trim(),
        latitude: latNum,
        longitude: lngNum,
        description: description.trim() || undefined,
        openHours: openHours.trim() || undefined,
        ticketPrice: priceNum !== undefined && Number.isFinite(priceNum) ? priceNum : undefined,
        phoneNumber: phoneNumber.trim() || undefined,
        coverImageUrl: images[0] || undefined,
        images: images.length > 0 ? images : undefined,
      };

      const created = await placeApi.createPlace(payload);
      const isPublic = created.status === 'ACTIVE';
      showToast({
        kind: isPublic ? 'success' : 'info',
        title: isPublic ? 'AI đã duyệt & công khai' : 'Đã gửi chờ Quản trị viên',
        message: isPublic
          ? `Địa điểm “${created.name}” đã vượt qua thẩm định AI và hiển thị trên bản đồ.`
          : `“${created.name}” cần kiểm tra thêm và đang chờ Quản trị viên phê duyệt.`,
        duration: 4000,
      });
      resetForm();
      onClose();
      onPlaceCreated(created);
    } catch (err: any) {
      showToast({
        kind: 'error',
        title: 'Đề xuất thất bại',
        message: err?.response?.data?.message || err?.message || 'Không thể tạo địa điểm mới. Vui lòng thử lại.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { paddingTop: Math.max(insets.top, 8) + 4 }]}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity style={styles.headerBtn} onPress={onClose} accessibilityLabel="Đóng">
              <FontAwesome name="times" size={18} color={WF_PAPER.inkPrimary} />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>Đề xuất Địa điểm mới</Text>
              <Text style={styles.headerSub}>Chia sẻ tọa độ du lịch độc đáo đến cộng đồng Wayfare</Text>
            </View>
          </View>

          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled">
              
              {/* Tên địa điểm */}
              <Text style={styles.label}>
                Tên địa điểm / Tên quán <Text style={styles.required}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="VD: Cầu Vàng Bà Nà Hills, Tiệm Cà Phê Hoàng Hôn..."
                placeholderTextColor={WF_PAPER.inkMuted}
                value={name}
                onChangeText={setName}
                maxLength={150}
                accessibilityLabel="Tên địa điểm, bắt buộc"
              />

              {/* Danh mục */}
              <Text style={styles.label}>Danh mục trải nghiệm</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {CATEGORY_ITEMS.map((cat) => {
                  const active = categoryName === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setCategoryName(cat.id)}>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Tỉnh / Thành phố */}
              <Text style={styles.label}>Tỉnh / Thành phố</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {POPULAR_CITIES.map((c) => {
                  const active = city === c;
                  return (
                    <TouchableOpacity
                      key={c}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setCity(c)}>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{c}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <TextInput
                style={styles.input}
                placeholder="Nhập tỉnh/thành phố *"
                placeholderTextColor={WF_PAPER.inkMuted}
                value={city}
                onChangeText={setCity}
                maxLength={100}
                accessibilityLabel="Tỉnh hoặc thành phố, bắt buộc"
              />

              {/* Địa chỉ cụ thể */}
              <View style={styles.labelRow}>
                <Text style={styles.label}>
                  Địa chỉ chi tiết <Text style={styles.required}>*</Text>
                </Text>
                <Text style={styles.addressRuleHint}>Kèm Phường/Quận & Tỉnh/Thành</Text>
              </View>
              <TextInput
                style={styles.input}
                placeholder="VD: 202 Chương Dương - Sơn Trà - Đà Nẵng"
                placeholderTextColor={WF_PAPER.inkMuted}
                value={address}
                onChangeText={setAddress}
                maxLength={255}
                accessibilityLabel="Địa chỉ chi tiết, bắt buộc"
              />

              {/* Định vị GPS thông minh */}
              <View style={styles.gpsRow}>
                <TouchableOpacity
                  style={[styles.gpsBtn, isGeocoding && { opacity: 0.6 }]}
                  onPress={handleAutoGeocode}
                  disabled={isGeocoding}
                  activeOpacity={0.8}>
                  {isGeocoding ? (
                    <ActivityIndicator size="small" color="#059669" style={{ marginRight: 6 }} />
                  ) : (
                    <FontAwesome name="compass" size={13} color="#059669" style={{ marginRight: 6 }} />
                  )}
                  <Text style={styles.gpsBtnText}>Lấy GPS từ địa chỉ</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.gpsBtn, isLocating && { opacity: 0.6 }]}
                  onPress={handleGetCurrentLocation}
                  disabled={isLocating}
                  activeOpacity={0.8}>
                  {isLocating ? (
                    <ActivityIndicator size="small" color="#2563EB" style={{ marginRight: 6 }} />
                  ) : (
                    <FontAwesome name="location-arrow" size={13} color="#2563EB" style={{ marginRight: 6 }} />
                  )}
                  <Text style={[styles.gpsBtnText, { color: '#2563EB' }]}>Vị trí hiện tại</Text>
                </TouchableOpacity>
              </View>

              {latitude && longitude ? (
                <View style={styles.gpsBadgeSuccess}>
                  <FontAwesome name="check-circle" size={12} color="#059669" style={{ marginRight: 6 }} />
                  <Text style={styles.gpsBadgeText}>
                    Đã ghim GPS: {latitude}, {longitude}
                  </Text>
                </View>
              ) : gpsFeedback ? (
                <View style={gpsFeedback.kind === 'error' ? styles.gpsBadgeError : styles.gpsBadgePending}>
                  <FontAwesome
                    name={gpsFeedback.kind === 'error' ? 'exclamation-circle' : 'info-circle'}
                    size={12}
                    color={gpsFeedback.kind === 'error' ? '#DC2626' : '#D97706'}
                    style={{ marginRight: 6 }}
                  />
                  <Text style={gpsFeedback.kind === 'error' ? styles.gpsBadgeErrorText : styles.gpsBadgePendingText}>
                    {gpsFeedback.text}
                  </Text>
                </View>
              ) : (
                <View style={styles.gpsBadgePending}>
                  <FontAwesome name="info-circle" size={12} color="#D97706" style={{ marginRight: 6 }} />
                  <Text style={styles.gpsBadgePendingText}>
                    Chưa ghim GPS (Hệ thống sẽ tự động định vị theo địa chỉ khi lưu)
                  </Text>
                </View>
              )}

              {/* Mô tả */}
              <Text style={styles.label}>Mô tả / Kinh nghiệm trải nghiệm</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Điểm nổi bật, góc chụp đẹp, thời điểm lý tưởng trong ngày..."
                placeholderTextColor={WF_PAPER.inkMuted}
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={4}
              />

              {/* Hàng: Giờ mở cửa & Giá vé */}
              <View style={styles.formRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.label}>Giờ mở cửa</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="VD: 07:00 - 22:00"
                    placeholderTextColor={WF_PAPER.inkMuted}
                    value={openHours}
                    onChangeText={setOpenHours}
                    maxLength={100}
                  />
                </View>
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={styles.label}>Giá vé / Chi phí</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="VD: 50.000đ"
                    placeholderTextColor={WF_PAPER.inkMuted}
                    value={ticketPrice}
                    onChangeText={setTicketPrice}
                    keyboardType="numeric"
                    maxLength={12}
                  />
                </View>
              </View>

              {/* Số điện thoại liên hệ */}
              <Text style={styles.label}>Số điện thoại liên hệ (không bắt buộc)</Text>
              <TextInput
                style={styles.input}
                placeholder="VD: 0912 345 678"
                placeholderTextColor={WF_PAPER.inkMuted}
                value={phoneNumber}
                onChangeText={setPhoneNumber}
                keyboardType="phone-pad"
                maxLength={50}
              />

              {/* Hình ảnh Cloud CDN */}
              <View style={styles.labelRow}>
                <Text style={styles.label}>Hình ảnh tải lên Cloud CDN ({images.length}/6)</Text>
                <TouchableOpacity
                  onPress={() => setShowUrlFallback(!showUrlFallback)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={styles.urlToggleText}>
                    {showUrlFallback ? 'Ẩn ô dán link' : 'Hoặc dán URL ảnh'}
                  </Text>
                </TouchableOpacity>
              </View>

              {showUrlFallback ? (
                <View style={styles.urlInputRow}>
                  <TextInput
                    style={[styles.input, { flex: 1, marginBottom: 0 }]}
                    placeholder="Dán link ảnh: https://..."
                    placeholderTextColor={WF_PAPER.inkMuted}
                    value={urlInput}
                    onChangeText={setUrlInput}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity style={styles.urlAddBtn} onPress={handleAddImageUrl} activeOpacity={0.8}>
                    <Text style={styles.urlAddBtnText}>Thêm</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
              <View style={styles.imageGrid}>
                {images.map((uri, idx) => (
                  <View key={`${uri}-${idx}`} style={styles.imageThumb}>
                    <Image source={{ uri }} style={styles.thumbImage} resizeMode="cover" />
                    <TouchableOpacity
                      style={styles.removeThumb}
                      onPress={() => setImages((prev) => prev.filter((_, i) => i !== idx))}>
                      <FontAwesome name="times" size={10} color="#FFF" />
                    </TouchableOpacity>
                  </View>
                ))}
                {images.length < 6 ? (
                  <TouchableOpacity
                    style={styles.addThumb}
                    onPress={handlePickImages}
                    disabled={uploadingImage}>
                    {uploadingImage ? (
                      <ActivityIndicator color={WF_PAPER.clay} />
                    ) : (
                      <>
                        <FontAwesome name="camera" size={16} color={WF_PAPER.clay} />
                        <Text style={styles.addThumbText}>Thêm ảnh</Text>
                      </>
                    )}
                  </TouchableOpacity>
                ) : null}
              </View>

            </ScrollView>

            <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
              <TouchableOpacity
                style={[styles.submitBtn, (submitting || uploadingImage) && { opacity: 0.7 }]}
                onPress={handleSubmit}
                disabled={submitting || uploadingImage}>
                {submitting ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <>
                    <FontAwesome name="plus-circle" size={16} color="#FFF" />
                    <Text style={styles.submitText}>Gửi đề xuất địa điểm</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(30, 26, 21, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    flex: 1,
    marginTop: 38,
    backgroundColor: WF_PAPER.card,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: WF_PAPER.cardBorder,
  },
  headerBtn: {
    width: 34,
    height: 34,
    borderRadius: 6,
    backgroundColor: WF_PAPER.pillBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: WF_PAPER.inkPrimary,
    fontFamily: SERIF_FONT,
  },
  headerSub: {
    fontSize: 11.5,
    color: WF_PAPER.inkMuted,
    marginTop: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '700',
    color: WF_PAPER.inkPrimary,
    marginBottom: 6,
    marginTop: 12,
  },
  required: {
    color: '#E11D48',
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
    borderRadius: 6,
    paddingHorizontal: 12,
    fontSize: 13.5,
    color: WF_PAPER.inkPrimary,
    backgroundColor: WF_PAPER.pillBg,
  },
  textArea: {
    height: 90,
    paddingTop: 10,
    paddingBottom: 10,
    textAlignVertical: 'top',
  },
  formRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chipRow: {
    gap: 8,
    paddingVertical: 4,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
    backgroundColor: WF_PAPER.pillBg,
  },
  chipActive: {
    backgroundColor: WF_PAPER.clay,
    borderColor: WF_PAPER.clay,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: WF_PAPER.inkSecondary,
  },
  chipTextActive: {
    color: '#FFF',
    fontWeight: '700',
  },
  imageGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 6,
    marginBottom: 16,
  },
  imageThumb: {
    width: 90,
    height: 90,
    borderRadius: 6,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  removeThumb: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(30, 26, 21, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addThumb: {
    width: 90,
    height: 90,
    borderRadius: 6,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: WF_PAPER.clayLight,
    backgroundColor: WF_PAPER.pillBg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  addThumbText: {
    fontSize: 11,
    fontWeight: '700',
    color: WF_PAPER.clay,
  },
  addressRuleHint: {
    fontSize: 10,
    fontWeight: '700',
    color: '#D97706',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  gpsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: -4,
    marginBottom: 8,
  },
  gpsBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 5,
    backgroundColor: WF_PAPER.pillBg,
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
  },
  gpsBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  gpsBadgeSuccess: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 5,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    marginBottom: 10,
  },
  gpsBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  gpsBadgePending: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 5,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginBottom: 10,
  },
  gpsBadgePendingText: {
    flex: 1,
    fontSize: 10.5,
    fontWeight: '600',
    color: '#D97706',
  },
  gpsBadgeError: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 5,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    marginBottom: 10,
  },
  gpsBadgeErrorText: {
    flex: 1,
    fontSize: 10.5,
    fontWeight: '600',
    color: '#DC2626',
  },
  urlToggleText: {
    fontSize: 11,
    fontWeight: '700',
    color: WF_PAPER.clay,
  },
  urlInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  urlAddBtn: {
    paddingHorizontal: 14,
    height: 42,
    borderRadius: 5,
    backgroundColor: WF_PAPER.clay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  urlAddBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: WF_PAPER.cardBorder,
    backgroundColor: WF_PAPER.card,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 6,
    backgroundColor: WF_PAPER.clay,
  },
  submitText: {
    color: '#FFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
});
