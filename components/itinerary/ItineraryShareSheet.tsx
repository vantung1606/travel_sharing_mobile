import FontAwesome from '@expo/vector-icons/FontAwesome';
import * as Clipboard from 'expo-clipboard';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Share, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Text } from '@/components/Themed';
import { showToast } from '@/components/Toast';
import { DS_COLOR, DS_RADIUS, DS_TYPE } from '@/constants/DesignSystem';
import { ItineraryItem, postApi, webItineraryUrl } from '@/src/services/api';
import { authStorage } from '@/src/services/authStorage';
import { shareInApp } from '@/src/services/inAppShare';

export interface ItineraryShareSheetProps {
  visible: boolean;
  itinerary: ItineraryItem | null;
  onClose: () => void;
}

export function ItineraryShareSheet({ visible, itinerary, onClose }: ItineraryShareSheetProps) {
  const submitting = useRef(false);
  const [caption, setCaption] = useState('');
  const [sharingFeed, setSharingFeed] = useState(false);

  if (!itinerary) return null;

  const title = itinerary.title || 'Lịch trình Wayfare';
  const shareUrl = webItineraryUrl(itinerary.id);

  const copyLink = async () => {
    try {
      await Clipboard.setStringAsync(shareUrl || title);
      showToast({ kind: 'success', title: 'Đã sao chép', message: 'Liên kết lịch trình đã nằm trong clipboard.' });
    } catch {
      showToast({ kind: 'error', title: 'Không sao chép được', message: 'Thử lại sau.' });
    }
  };

  const shareNative = async () => {
    try {
      await Share.share({
        title,
        message: shareUrl ? `${title}\n${shareUrl}` : title,
      });
    } catch {
      await copyLink();
    }
  };

  const shareToFeed = async () => {
    if (submitting.current) return;
    const session = await authStorage.getSession();
    if (!session?.token) {
      showToast({ kind: 'error', title: 'Cần đăng nhập', message: 'Đăng nhập để chia sẻ lên cộng đồng.' });
      return;
    }
    submitting.current = true;
    setSharingFeed(true);
    try {
      const content = caption.trim() || `Chia sẻ lịch trình: ${title}`;
      const result = await postApi.createPost({
        title: title.length > 80 ? `${title.slice(0, 77)}...` : title,
        content,
        itineraryId: itinerary.id,
        locationTag: itinerary.destination || '',
        category: 'Lịch trình',
        visibility: 'PUBLIC',
      });
      if (String(result?.status || '').toUpperCase() === 'PENDING_REVIEW') {
        showToast({
          kind: 'info',
          title: 'Đang chờ duyệt',
          message: 'Bài chia sẻ đang chờ quản trị viên duyệt. Xem trong mục Của tôi.',
        });
      } else {
        showToast({ kind: 'success', title: 'Đã đăng cộng đồng', message: 'Lịch trình đã lên bảng tin.' });
      }
      setCaption('');
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Không chia sẻ được lên cộng đồng.';
      showToast({ kind: 'error', title: 'Chia sẻ thất bại', message });
    } finally {
      submitting.current = false;
      setSharingFeed(false);
    }
  };

  const shareChat = () => {
    onClose();
    shareInApp({ kind: 'itinerary', id: itinerary.id, title });
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Chia sẻ lịch trình" subtitle={title}>
      <View style={styles.body}>
        <TextInput
          value={caption}
          onChangeText={setCaption}
          placeholder="Viết lời giới thiệu khi đăng lên cộng đồng..."
          placeholderTextColor="#9CA3AF"
          multiline
          style={styles.caption}
        />

        <TouchableOpacity style={styles.primary} onPress={() => void shareToFeed()} disabled={sharingFeed} activeOpacity={0.85}>
          {sharingFeed ? (
            <ActivityIndicator color="#FFF" />
          ) : (
            <>
              <FontAwesome name="globe" size={14} color="#FFF" />
              <Text style={styles.primaryText}>Đăng lên cộng đồng</Text>
            </>
          )}
        </TouchableOpacity>

        <View style={styles.row}>
          <TouchableOpacity style={styles.secondary} onPress={() => void copyLink()} activeOpacity={0.85}>
            <FontAwesome name="copy" size={13} color={DS_COLOR.accent} />
            <Text style={styles.secondaryText}>Sao chép link</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondary} onPress={() => void shareNative()} activeOpacity={0.85}>
            <FontAwesome name="share-alt" size={13} color={DS_COLOR.accent} />
            <Text style={styles.secondaryText}>Chia sẻ máy</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.chatBtn} onPress={shareChat} activeOpacity={0.85}>
          <FontAwesome name="comments" size={13} color={DS_COLOR.ink} />
          <Text style={styles.chatText}>Gửi trong tin nhắn</Text>
        </TouchableOpacity>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 10, paddingBottom: 8 },
  caption: {
    minHeight: 76,
    borderWidth: 1,
    borderColor: '#E8D5C9',
    borderRadius: DS_RADIUS.md,
    backgroundColor: '#FFF',
    padding: 12,
    fontSize: 14,
    color: DS_COLOR.ink,
    textAlignVertical: 'top',
  },
  primary: {
    height: 44,
    borderRadius: DS_RADIUS.md,
    backgroundColor: DS_COLOR.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryText: { color: '#FFF', fontWeight: '700', fontSize: DS_TYPE.body },
  row: { flexDirection: 'row', gap: 8 },
  secondary: {
    flex: 1,
    height: 42,
    borderRadius: DS_RADIUS.md,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E8D5C9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryText: { color: DS_COLOR.ink, fontWeight: '700', fontSize: 13 },
  chatBtn: {
    height: 42,
    borderRadius: DS_RADIUS.md,
    backgroundColor: '#F8F4EC',
    borderWidth: 1,
    borderColor: '#E8D5C9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  chatText: { color: DS_COLOR.ink, fontWeight: '700', fontSize: 13 },
});
