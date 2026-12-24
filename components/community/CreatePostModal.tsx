import FontAwesome from '@expo/vector-icons/FontAwesome';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text, TextInput } from '@/components/Themed';
import { POST_CATEGORIES } from '@/components/community/communityUtils';
import { useModalKeyboardLift } from '@/src/hooks/useModalKeyboardLift';
import { WF_PAPER } from '@/constants/Colors';
import { SERIF_FONT } from '@/constants/Typography';
import { AppOverlay } from '@/components/ui/AppOverlay';
import { ToastHost, showToast } from '@/components/Toast';
import { RichTextToolbar } from '@/components/community/RichTextToolbar';
import { MentionSuggestions } from '@/components/community/MentionSuggestions';
import { AddPlaceModal } from '@/components/explore/AddPlaceModal';
import {
  postApi,
  itineraryApi,
  placeApi,
  uploadApi,
  PostItem,
  ItineraryItem,
  PlaceItem,
} from '@/src/services/api';

interface CreatePostModalProps {
  visible: boolean;
  editingPost?: PostItem | null;
  initialPlaceId?: number | null;
  onClose: () => void;
  onSubmitted: (post?: PostItem) => void;
}

const MAX_IMAGES = 9;

export function CreatePostModal({ visible, editingPost, initialPlaceId, onClose, onSubmitted }: CreatePostModalProps) {
  const insets = useSafeAreaInsets();
  const keyboardLift = useModalKeyboardLift(visible);
  const isEdit = !!editingPost;

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [customPlaceName, setCustomPlaceName] = useState('');
  const [isProposingPlace, setIsProposingPlace] = useState(false);
  const [category, setCategory] = useState<string>('Ẩm thực & Check-in');
  const [videoUrl, setVideoUrl] = useState('');
  const [visibility, setVisibility] = useState<'PUBLIC' | 'FRIENDS' | 'PRIVATE'>('PUBLIC');
  const [commentLocked, setCommentLocked] = useState(false);
  const [images, setImages] = useState<string[]>([]);
  const [itineraryId, setItineraryId] = useState<number | null>(null);
  const [myItineraries, setMyItineraries] = useState<ItineraryItem[]>([]);
  const [placeId, setPlaceId] = useState<number | null>(null);
  const [availablePlaces, setAvailablePlaces] = useState<PlaceItem[]>([]);
  const [isAddPlaceModalOpen, setIsAddPlaceModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [aiCheckStep, setAiCheckStep] = useState(0);

  useEffect(() => {
    if (!submitting) {
      setAiCheckStep(0);
      return;
    }
    const t1 = setTimeout(() => setAiCheckStep(1), 700);
    const t2 = setTimeout(() => setAiCheckStep(2), 1600);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [submitting]);
  const [selection, setSelection] = useState<{ start: number; end: number }>({ start: 0, end: 0 });

  useEffect(() => {
    if (!visible) return;
    if (editingPost) {
      // Populate the editor with the selected post each time the modal opens.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTitle(editingPost.title || '');
      setContent(editingPost.content || '');
      setCategory(editingPost.category || 'Ẩm thực & Check-in');
      setVideoUrl(editingPost.videoUrl || '');
      {
        const vis = (editingPost.visibility || 'PUBLIC').toUpperCase();
        setVisibility(vis === 'PRIVATE' || vis === 'FRIENDS' ? vis : 'PUBLIC');
      }
      setCommentLocked(Boolean(editingPost.commentLocked));
      setImages(editingPost.images?.length ? editingPost.images : editingPost.imageUrl ? [editingPost.imageUrl] : []);
      setItineraryId(editingPost.itineraryId ?? null);
      if (editingPost.placeId) {
        setPlaceId(editingPost.placeId);
        setCustomPlaceName('');
        setIsProposingPlace(false);
      } else if (editingPost.locationTag && editingPost.locationTag !== 'Việt Nam') {
        setPlaceId(null);
        setCustomPlaceName(editingPost.locationTag);
        setIsProposingPlace(true);
      } else {
        setPlaceId(null);
        setCustomPlaceName('');
        setIsProposingPlace(false);
      }
    } else {
      setTitle('');
      setContent('');
      setCustomPlaceName('');
      setIsProposingPlace(false);
      setCategory('Ẩm thực & Check-in');
      setVideoUrl('');
      setVisibility('PUBLIC');
      setCommentLocked(false);
      setImages([]);
      setItineraryId(null);
      setPlaceId(initialPlaceId ?? null);
    }

    itineraryApi
      .getMyItineraries()
      .then((list) => setMyItineraries(list || []))
      .catch(() => setMyItineraries([]));

    placeApi
      .getAllPlaces({ status: 'ACTIVE' })
      .then((list) => setAvailablePlaces(list || []))
      .catch(() => setAvailablePlaces([]));
  }, [visible, editingPost, initialPlaceId]);

  const handlePickImages = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showToast({
          kind: 'info',
          title: 'Cần quyền truy cập ảnh',
          message: 'Vui lòng cấp quyền thư viện ảnh để đính kèm hình vào bài viết.',
        });
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: Math.max(1, MAX_IMAGES - images.length),
        quality: 0.8,
      });
      if (result.canceled || !result.assets?.length) return;

      setUploading(true);
      const uploaded: string[] = [];
      let failedUploads = 0;
      for (const asset of result.assets) {
        try {
          const url = await uploadApi.uploadSingle(asset.uri, asset.fileName || undefined, asset.mimeType || undefined);
          if (url) uploaded.push(url);
        } catch (err: any) {
          failedUploads += 1;
          console.warn('Upload ảnh thất bại:', err?.message || err);
        }
      }
      setImages((prev) => [...prev, ...uploaded].slice(0, MAX_IMAGES));
      if (uploaded.length && failedUploads) {
        showToast({ kind: 'info', title: 'Đã tải một phần ảnh', message: `${uploaded.length} ảnh đã sẵn sàng; ${failedUploads} ảnh chưa tải được.` });
      }
      if (!uploaded.length) {
        showToast({
          kind: 'error',
          title: 'Tải ảnh thất bại',
          message: 'Không thể tải ảnh lên. Vui lòng thử lại.',
        });
      }
    } catch (err: any) {
      showToast({
        kind: 'error',
        title: 'Không chọn được ảnh',
        message: err?.message || 'Vui lòng thử lại sau ít phút.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handlePickVideo = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showToast({
          kind: 'info',
          title: 'Cần quyền truy cập',
          message: 'Vui lòng cấp quyền truy cập thư viện để chọn video tải lên.',
        });
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        allowsEditing: false,
        quality: 0.8,
      });
      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];
      setUploadingVideo(true);
      const url = await uploadApi.uploadSingle(
        asset.uri,
        asset.fileName || `video_${Date.now()}.mp4`,
        asset.mimeType || 'video/mp4'
      );
      if (url) {
        setVideoUrl(url);
        showToast({
          kind: 'success',
          title: 'Tải video thành công',
          message: 'Video đã được tải lên Cloud CDN an toàn!',
          icon: 'check-circle',
        });
      } else {
        throw new Error('Không nhận được đường dẫn video từ máy chủ.');
      }
    } catch (err: any) {
      showToast({
        kind: 'error',
        title: 'Tải video thất bại',
        message: err?.response?.data?.message || err?.message || 'Không thể tải video lên Cloud CDN.',
      });
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      showToast({
        kind: 'error',
        title: 'Thiếu tiêu đề',
        message: 'Vui lòng nhập tiêu đề bài viết trước khi đăng.',
      });
      return;
    }
    if (title.trim().length > 200) {
      showToast({ kind: 'error', title: 'Tiêu đề quá dài', message: 'Tiêu đề bài viết tối đa 200 ký tự.' });
      return;
    }
    if (!content.trim()) {
      showToast({
        kind: 'error',
        title: 'Thiếu nội dung',
        message: 'Vui lòng nhập nội dung bài viết trước khi đăng.',
      });
      return;
    }
    if (uploading || uploadingVideo) {
      showToast({
        kind: 'info',
        title: 'Đang tải tệp tin',
        message: 'Vui lòng đợi ảnh hoặc video tải xong rồi mới đăng bài.',
      });
      return;
    }
    if (videoUrl.trim().length > 500) {
      showToast({ kind: 'error', title: 'Liên kết video quá dài', message: 'Liên kết video tối đa 500 ký tự.' });
      return;
    }
    try {
      setSubmitting(true);
      let computedLocation = 'Việt Nam';
      if (placeId) {
        const found = availablePlaces.find((p) => p.id === placeId);
        computedLocation = found ? (found.city ? `${found.name}, ${found.city}` : found.name) : 'Việt Nam';
      } else if (customPlaceName.trim()) {
        computedLocation = customPlaceName.trim();
      }
      if (computedLocation.length > 150) {
        showToast({ kind: 'error', title: 'Vị trí quá dài', message: 'Tên vị trí check-in tối đa 150 ký tự.' });
        return;
      }

      const taggedUserIds = (editingPost?.taggedUserIds || [])
        .map((id: number) => Number(id))
        .filter((id: number) => Number.isFinite(id) && id > 0);
      const payload = {
        title: title.trim(),
        content: content.trim(),
        category: category || 'Ẩm thực & Check-in',
        locationTag: computedLocation,
        images,
        videoUrl: videoUrl.trim() || undefined,
        visibility,
        commentLocked,
        itineraryId: itineraryId ?? undefined,
        placeId: placeId ?? undefined,
        ...(taggedUserIds.length ? { taggedUserIds } : {}),
      };
      const result = isEdit && editingPost
        ? await postApi.updatePost(editingPost.id, payload)
        : await postApi.createPost(payload);
      if (!isEdit && String(result?.status || '').toUpperCase() === 'PENDING_REVIEW') {
        showToast({
          kind: 'info',
          title: 'Đang chờ duyệt',
          message: 'Bài viết đang chờ quản trị viên duyệt. Xem trong mục Của tôi.',
        });
      }
      onSubmitted(result);
    } catch (err: any) {
      showToast({
        kind: 'error',
        title: isEdit ? 'Cập nhật thất bại' : 'Đăng bài thất bại',
        message: err?.response?.data?.message || err?.message || 'Không thể lưu bài viết.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppOverlay visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { paddingTop: Math.max(insets.top, 8) + 4 }]}>
          <View style={styles.header}>
            <TouchableOpacity style={styles.headerBtn} onPress={onClose}>
              <FontAwesome name="times" size={18} color={WF_PAPER.inkSecondary} />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>{isEdit ? 'Chỉnh sửa bài viết' : 'Chia sẻ với cộng đồng'}</Text>
              <Text style={styles.headerSub}>
                {isEdit ? 'Cập nhật nội dung bài viết của bạn' : 'Đăng review, ảnh đẹp hoặc đính kèm tour'}
              </Text>
            </View>
          </View>

          <View style={{ flex: 1, paddingBottom: keyboardLift }}>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
              {/* Visibility Selector */}
              <View style={styles.visibilityContainer}>
                <View style={styles.visibilityLabelGroup}>
                  <Text style={styles.visibilityTitle}>Chế độ hiển thị</Text>
                  <Text style={styles.visibilitySubtitle}>
                    {visibility === 'PUBLIC'
                      ? 'Ai cũng có thể xem'
                      : visibility === 'FRIENDS'
                        ? 'Chỉ bạn bè (theo dõi lẫn nhau)'
                        : 'Chỉ lưu trong tài khoản'}
                  </Text>
                </View>
                <View style={styles.visibilitySegmentedBar}>
                  <TouchableOpacity
                    style={[styles.visibilityOption, visibility === 'PUBLIC' && styles.visibilityActive]}
                    onPress={() => setVisibility('PUBLIC')}
                    activeOpacity={0.8}>
                    <FontAwesome
                      name="globe"
                      size={11}
                      color={visibility === 'PUBLIC' ? WF_PAPER.card : WF_PAPER.inkMuted}
                    />
                    <Text
                      numberOfLines={1}
                      style={[styles.visibilityLabel, visibility === 'PUBLIC' && styles.visibilityLabelActive]}>
                      Công khai
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.visibilityOption, visibility === 'FRIENDS' && styles.visibilityActive]}
                    onPress={() => setVisibility('FRIENDS')}
                    activeOpacity={0.8}>
                    <FontAwesome
                      name="users"
                      size={11}
                      color={visibility === 'FRIENDS' ? WF_PAPER.card : WF_PAPER.inkMuted}
                    />
                    <Text
                      numberOfLines={1}
                      style={[styles.visibilityLabel, visibility === 'FRIENDS' && styles.visibilityLabelActive]}>
                      Bạn bè
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.visibilityOption, visibility === 'PRIVATE' && styles.visibilityActive]}
                    onPress={() => setVisibility('PRIVATE')}
                    activeOpacity={0.8}>
                    <FontAwesome
                      name="lock"
                      size={11}
                      color={visibility === 'PRIVATE' ? WF_PAPER.card : WF_PAPER.inkMuted}
                    />
                    <Text
                      numberOfLines={1}
                      style={[styles.visibilityLabel, visibility === 'PRIVATE' && styles.visibilityLabelActive]}>
                      Riêng tư
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Comment Lock Toggle */}
              <View style={styles.commentLockContainer}>
                <View style={styles.visibilityLabelGroup}>
                  <Text style={styles.visibilityTitle}>Tắt tính năng bình luận</Text>
                  <Text style={styles.visibilitySubtitle}>
                    {commentLocked ? 'Không cho phép bình luận 🔒' : 'Mọi người có thể bình luận 💬'}
                  </Text>
                </View>
                <Switch
                  value={commentLocked}
                  onValueChange={setCommentLocked}
                  trackColor={{ false: WF_PAPER.cardBorder, true: '#F59E0B' }}
                  thumbColor={commentLocked ? '#B45309' : '#FFFFFF'}
                />
              </View>

              <Text style={styles.label}>Tiêu đề *</Text>
              <TextInput
                style={styles.input}
                placeholder="VD: Bí kíp du lịch Đà Nẵng 4N3Đ tự túc"
                placeholderTextColor={WF_PAPER.inkMuted}
                value={title}
                onChangeText={setTitle}
                maxLength={200}
                accessibilityLabel="Tiêu đề bài viết, bắt buộc"
              />

              <Text style={styles.label}>Nội dung *</Text>
              <RichTextToolbar value={content} onChangeText={setContent} selection={selection} />
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Chia sẻ cảm nghĩ, mẹo du lịch, lưu ý quan trọng... (Gõ @ để gắn thẻ)"
                placeholderTextColor={WF_PAPER.inkMuted}
                value={content}
                onChangeText={setContent}
                onSelectionChange={({ nativeEvent }) => setSelection(nativeEvent.selection)}
                accessibilityLabel="Nội dung bài viết, bắt buộc"
                multiline
              />
              <MentionSuggestions text={content} onSelect={setContent} enabled={visible} />

              <Text style={styles.label}>Chủ đề</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {POST_CATEGORIES.map((item) => {
                  const active = category === item;
                  return (
                    <TouchableOpacity
                      key={item}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setCategory(active ? '' : item)}>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{item}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>



              <View style={styles.labelRow}>
                <Text style={styles.label}>Video bài viết (Cloud CDN / YouTube)</Text>
                {videoUrl ? (
                  <TouchableOpacity onPress={() => setVideoUrl('')}>
                    <Text style={{ fontSize: 12, color: '#E11D48', fontWeight: '600' }}>Xóa video</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {videoUrl ? (
                <View style={styles.videoPreviewCard}>
                  <View style={styles.videoPreviewHeader}>
                    <View style={styles.videoIconCircle}>
                      <FontAwesome name="play" size={13} color="#FFF" style={{ marginLeft: 2 }} />
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.videoUrlText} numberOfLines={1}>
                        {videoUrl}
                      </Text>
                      <Text style={styles.videoCloudBadge}>
                        {videoUrl.includes('cloudinary') ? 'Cloudinary Cloud CDN ✓' : 'Đính kèm ngoại vi'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.videoPreviewActions}>
                    <TouchableOpacity
                      style={styles.previewBtn}
                      onPress={() => Linking.openURL(videoUrl)}>
                      <FontAwesome name="external-link" size={12} color={WF_PAPER.clay} />
                      <Text style={styles.previewBtnText}>Xem trước video</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.previewBtn, { borderColor: '#FCA5A5' }]}
                      onPress={() => setVideoUrl('')}>
                      <FontAwesome name="trash" size={12} color="#E11D48" />
                      <Text style={[styles.previewBtnText, { color: '#E11D48' }]}>Gỡ bỏ</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : uploadingVideo ? (
                <View style={styles.videoLoadingBox}>
                  <ActivityIndicator size="small" color={WF_PAPER.clay} />
                  <Text style={styles.videoLoadingText}>
                    Đang tải video lên Cloudinary Cloud CDN... Vui lòng giữ ứng dụng mở.
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 8, marginBottom: 12 }}>
                  <TouchableOpacity
                    style={styles.uploadVideoBtn}
                    onPress={handlePickVideo}
                    disabled={uploadingVideo}>
                    <FontAwesome name="video-camera" size={16} color={WF_PAPER.clay} />
                    <Text style={styles.uploadVideoBtnText}>Tải video từ thiết bị lên Cloud CDN</Text>
                  </TouchableOpacity>
                  <TextInput
                    style={[styles.input, { marginTop: 0 }]}
                    placeholder="Hoặc dán trực tiếp link video (YouTube, MP4)..."
                    placeholderTextColor={WF_PAPER.inkMuted}
                    value={videoUrl}
                    onChangeText={setVideoUrl}
                    autoCapitalize="none"
                  />
                </View>
              )}

              {/* Images */}
              <View style={styles.labelRow}>
                <Text style={styles.label}>Hình ảnh ({images.length}/{MAX_IMAGES})</Text>
              </View>
              <View style={styles.imageGrid}>
                {images.map((uri, index) => (
                  <View key={`${uri}-${index}`} style={styles.imageThumb}>
                    <Image source={{ uri }} style={styles.thumbImage} resizeMode="cover" />
                    <TouchableOpacity
                      style={styles.removeThumb}
                      onPress={() => setImages((prev) => prev.filter((_, i) => i !== index))}>
                      <FontAwesome name="times" size={10} color={WF_PAPER.card} />
                    </TouchableOpacity>
                  </View>
                ))}
                {images.length < MAX_IMAGES ? (
                  <TouchableOpacity style={styles.addThumb} onPress={handlePickImages} disabled={uploading}>
                    {uploading ? (
                      <ActivityIndicator color={WF_PAPER.clay} />
                    ) : (
                      <>
                        <FontAwesome name="plus" size={16} color={WF_PAPER.clay} />
                        <Text style={styles.addThumbText}>Thêm ảnh</Text>
                      </>
                    )}
                  </TouchableOpacity>
                ) : null}
              </View>

              {/* Itinerary attach */}
              {myItineraries.length > 0 ? (
                <>
                  <Text style={styles.label}>Đính kèm lịch trình (không bắt buộc)</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                    {myItineraries.map((it) => {
                      const active = itineraryId === it.id;
                      return (
                        <TouchableOpacity
                          key={it.id}
                          style={[styles.itineraryChip, active && styles.itineraryChipActive]}
                          onPress={() => setItineraryId(active ? null : it.id)}>
                          <FontAwesome
                            name={active ? 'check-circle' : 'map-o'}
                            size={12}
                            color={active ? WF_PAPER.card : WF_PAPER.clay}
                          />
                          <Text
                            style={[styles.itineraryChipText, active && styles.itineraryChipTextActive]}
                            numberOfLines={1}>
                            {it.title}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </>
              ) : null}

              {/* Place check-in attach */}
              <View style={{ marginBottom: 14 }}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>Vị trí check-in địa điểm</Text>
                  {(placeId !== null || customPlaceName.trim() !== '') ? (
                    <TouchableOpacity
                      onPress={() => {
                        setPlaceId(null);
                        setCustomPlaceName('');
                        setIsProposingPlace(false);
                      }}>
                      <Text style={{ fontSize: 11.5, color: '#E11D48', fontWeight: '700' }}>Bỏ check-in</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {availablePlaces.length > 0 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                    {/* Nút check-in vị trí tự do */}
                    <TouchableOpacity
                      style={[styles.placeChip, isProposingPlace && styles.placeChipActive, { borderStyle: 'dashed' }]}
                      onPress={() => {
                        const next = !isProposingPlace;
                        setIsProposingPlace(next);
                        if (next) {
                          setPlaceId(null);
                        }
                      }}>
                      <FontAwesome
                        name="map-pin"
                        size={12}
                        color={isProposingPlace ? WF_PAPER.card : WF_PAPER.clay}
                      />
                      <Text style={[styles.placeChipText, isProposingPlace && styles.placeChipTextActive]}>
                        Vị trí tự do
                      </Text>
                    </TouchableOpacity>

                    {availablePlaces.slice(0, 30).map((pl) => {
                      const active = placeId === pl.id;
                      return (
                        <TouchableOpacity
                          key={pl.id}
                          style={[styles.placeChip, active && styles.placeChipActive]}
                          onPress={() => {
                            setPlaceId(active ? null : pl.id);
                            if (!active) {
                              setIsProposingPlace(false);
                              setCustomPlaceName('');
                            }
                          }}>
                          <FontAwesome
                            name={active ? 'check-circle' : 'map-marker'}
                            size={12}
                            color={active ? WF_PAPER.card : WF_PAPER.clay}
                          />
                          <Text
                            style={[styles.placeChipText, active && styles.placeChipTextActive]}
                            numberOfLines={1}>
                            {pl.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                ) : null}

                {/* Dòng liên kết đóng góp địa điểm chính thức vào CSDL */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                  <Text style={{ fontSize: 11, color: WF_PAPER.inkMuted }}>Chưa có trên Bản đồ?</Text>
                  <TouchableOpacity
                    onPress={() => setIsAddPlaceModalOpen(true)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <FontAwesome name="plus-circle" size={11} color={WF_PAPER.clay} />
                    <Text style={{ fontSize: 11, color: WF_PAPER.clay, fontWeight: '700' }}>
                      Đóng góp địa điểm vào CSDL
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Ô nhập vị trí check-in tự do */}
                {isProposingPlace ? (
                  <View style={{ marginTop: 8 }}>
                    <TextInput
                      style={[styles.input, { marginBottom: 4, borderColor: WF_PAPER.clay }]}
                      placeholder="Nhập tên vị trí check-in (VD: Dốc Nhà Bò, Đà Lạt)..."
                      placeholderTextColor={WF_PAPER.inkMuted}
                      value={customPlaceName}
                      onChangeText={(text) => {
                        setCustomPlaceName(text);
                        if (placeId) setPlaceId(null);
                      }}
                      autoFocus
                    />
                    <Text style={{ fontSize: 10.5, color: WF_PAPER.inkMuted, fontStyle: 'italic' }}>
                      💡 Vị trí này sẽ được lưu riêng làm nhãn check-in cho bài viết của bạn.
                    </Text>
                  </View>
                ) : null}
              </View>
            </ScrollView>

            <View style={[styles.footer, { paddingBottom: keyboardLift > 0 ? 8 : Math.max(insets.bottom, 12) }]}>
              <TouchableOpacity
                style={[styles.submitBtn, (submitting || uploading) && { opacity: 0.7 }]}
                onPress={handleSubmit}
                disabled={submitting || uploading}>
                {submitting ? (
                  <ActivityIndicator color={WF_PAPER.card} />
                ) : (
                  <>
                    <FontAwesome name="paper-plane" size={14} color={WF_PAPER.card} />
                    <Text style={styles.submitText}>{isEdit ? 'Lưu thay đổi' : 'Đăng bài viết'}</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Modal đóng góp địa điểm mới chuẩn mực vào CSDL */}
        <AddPlaceModal
          visible={isAddPlaceModalOpen}
          onClose={() => setIsAddPlaceModalOpen(false)}
          onPlaceCreated={(pl) => {
            setAvailablePlaces((prev) => [pl, ...prev]);
            setPlaceId(pl.id);
            setIsProposingPlace(false);
            setCustomPlaceName('');
            showToast({
              kind: 'success',
              title: 'Đã gắn địa điểm',
              message: `Đã chọn "${pl.name}" làm vị trí check-in bài viết.`,
            });
          }}
        />

        {/* Popup hiển thị AI đang xem xét & kiểm duyệt bài viết */}
        {submitting && (
          <View style={styles.aiReviewOverlay}>
            <View style={styles.aiReviewCard}>
              <View style={styles.aiReviewIconWrap}>
                <ActivityIndicator size="large" color={WF_PAPER.clay} />
              </View>
              <Text style={styles.aiReviewTitle}>AI đang xem xét bài viết</Text>
              <Text style={styles.aiReviewSub}>
                Hệ thống kiểm duyệt tự động đang đánh giá nội dung trước khi hiển thị lên cộng đồng.
              </Text>
              <View style={styles.aiStepList}>
                {[
                  'Kiểm tra an toàn & tiêu chuẩn cộng đồng',
                  'Đánh giá ngữ cảnh du lịch & chuyên mục',
                  'Hoàn tất phê duyệt tự động',
                ].map((label, idx) => {
                  const done = aiCheckStep > idx;
                  const active = aiCheckStep === idx;
                  return (
                    <View key={label} style={styles.aiStepRow}>
                      <FontAwesome
                        name={done ? 'check-circle' : active ? 'dot-circle-o' : 'circle-o'}
                        size={14}
                        color={done ? '#059669' : active ? WF_PAPER.clay : '#94A3B8'}
                      />
                      <Text
                        style={[
                          styles.aiStepText,
                          done && { color: '#059669', fontWeight: '700' },
                          active && { color: WF_PAPER.inkPrimary, fontWeight: '700' },
                        ]}>
                        {label}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          </View>
        )}

        {/* Thông báo trong chính modal soạn bài */}
        <ToastHost enabled={visible} />
      </View>
    </AppOverlay>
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
    marginTop: 42,
    backgroundColor: WF_PAPER.card,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: WF_PAPER.cardBorder,
  },
  headerBtn: {
    width: 34,
    height: 34,
    borderRadius: 5,
    backgroundColor: WF_PAPER.pillBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: WF_PAPER.inkPrimary,
    fontFamily: SERIF_FONT,
  },
  headerSub: {
    fontSize: 11.5,
    color: WF_PAPER.inkMuted,
    marginTop: 1,
  },
  form: {
    padding: 14,
    paddingBottom: 24,
  },
  visibilityContainer: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: WF_PAPER.bg,
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
    marginBottom: 10,
  },
  commentLockContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: WF_PAPER.bg,
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
    marginBottom: 14,
  },
  visibilityLabelGroup: {
    flexShrink: 1,
    marginRight: 8,
  },
  visibilityTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: WF_PAPER.inkPrimary,
    fontFamily: SERIF_FONT,
  },
  visibilitySubtitle: {
    fontSize: 10.5,
    color: WF_PAPER.inkMuted,
    marginTop: 1,
  },
  visibilitySegmentedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: WF_PAPER.pillBg,
    padding: 2.5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
    gap: 2,
  },
  visibilityOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 4,
    backgroundColor: 'transparent',
  },
  visibilityActive: {
    backgroundColor: WF_PAPER.clay,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 1,
    elevation: 1,
  },
  visibilityLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: WF_PAPER.inkMuted,
  },
  visibilityLabelActive: {
    color: WF_PAPER.card,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '800',
    color: WF_PAPER.inkSecondary,
    marginBottom: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  input: {
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
    backgroundColor: WF_PAPER.bg,
    borderRadius: 5,
    paddingHorizontal: 13,
    height: 46,
    fontSize: 13.5,
    color: WF_PAPER.inkPrimary,
    marginBottom: 14,
  },
  textArea: {
    height: 108,
    paddingTop: 11,
    textAlignVertical: 'top',
  },
  chipRow: {
    gap: 8,
    paddingBottom: 14,
  },
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
    backgroundColor: WF_PAPER.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: WF_PAPER.clay,
    borderColor: WF_PAPER.clay,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: WF_PAPER.inkSecondary,
  },
  chipTextActive: {
    color: WF_PAPER.card,
  },
  imageGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  imageThumb: {
    width: 84,
    height: 84,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: WF_PAPER.pillBg,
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
    borderRadius: 5,
    backgroundColor: 'rgba(30, 26, 21, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addThumb: {
    width: 84,
    height: 84,
    borderRadius: 5,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: WF_PAPER.clay,
    backgroundColor: WF_PAPER.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  addThumbText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: WF_PAPER.clay,
  },
  itineraryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    maxWidth: 220,
    paddingHorizontal: 12,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: WF_PAPER.clayLight,
    backgroundColor: WF_PAPER.bg,
  },
  itineraryChipActive: {
    backgroundColor: WF_PAPER.clay,
    borderColor: WF_PAPER.clay,
  },
  itineraryChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: WF_PAPER.clayDark,
    flexShrink: 1,
  },
  itineraryChipTextActive: {
    color: WF_PAPER.card,
  },
  placeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    maxWidth: 220,
    paddingHorizontal: 12,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
    backgroundColor: WF_PAPER.card,
  },
  placeChipActive: {
    backgroundColor: WF_PAPER.clay,
    borderColor: WF_PAPER.clay,
  },
  placeChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: WF_PAPER.inkMuted,
    flexShrink: 1,
  },
  placeChipTextActive: {
    color: WF_PAPER.card,
  },
  footer: {
    paddingHorizontal: 14,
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
    borderRadius: 4,
    backgroundColor: WF_PAPER.clay,
  },
  submitText: {
    color: WF_PAPER.card,
    fontSize: 14.5,
    fontWeight: '800',
  },
  videoPreviewCard: {
    backgroundColor: WF_PAPER.pillBg,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
    padding: 12,
    marginBottom: 14,
  },
  videoPreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  videoIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: WF_PAPER.clay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoUrlText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: WF_PAPER.inkPrimary,
  },
  videoCloudBadge: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '600',
    marginTop: 2,
  },
  videoPreviewActions: {
    flexDirection: 'row',
    gap: 10,
  },
  previewBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 34,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
    backgroundColor: WF_PAPER.card,
  },
  previewBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: WF_PAPER.inkPrimary,
  },
  videoLoadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: WF_PAPER.pillBg,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
    padding: 14,
    marginBottom: 14,
  },
  videoLoadingText: {
    flex: 1,
    fontSize: 12,
    color: WF_PAPER.inkMuted,
    lineHeight: 18,
  },
  uploadVideoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: WF_PAPER.clayLight,
    borderStyle: 'dashed',
    backgroundColor: WF_PAPER.pillBg,
  },
  uploadVideoBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: WF_PAPER.clay,
  },
  aiReviewOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    zIndex: 50,
  },
  aiReviewCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: WF_PAPER.card,
    borderRadius: 12,
    padding: 20,
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
    alignItems: 'center',
  },
  aiReviewIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFF5F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  aiReviewTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: WF_PAPER.inkPrimary,
    marginBottom: 6,
    textAlign: 'center',
  },
  aiReviewSub: {
    fontSize: 12.5,
    color: WF_PAPER.inkSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 14,
  },
  aiStepList: {
    width: '100%',
    gap: 8,
    backgroundColor: WF_PAPER.pillBg,
    borderRadius: 8,
    padding: 12,
  },
  aiStepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  aiStepText: {
    flex: 1,
    fontSize: 12,
    color: WF_PAPER.inkMuted,
  },
});
