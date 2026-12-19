import React, { useState } from 'react';
import {
  Image,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Themed';
import { showToast } from '@/components/Toast';
import { DS_COLOR } from '@/constants/DesignSystem';
import { SERIF_FONT } from '@/constants/Typography';

interface TravelPassportModalProps {
  visible: boolean;
  onClose: () => void;
  userId?: number | string | null;
  fullName: string;
  handle?: string | null;
  avatarUrl?: string | null;
  location?: string | null;
  tierName: string;
  followersCount: number;
  itinerariesCount: number;
  postsCount: number;
}

const FALLBACK_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80';

export function TravelPassportModal({
  visible,
  onClose,
  userId,
  fullName,
  handle,
  avatarUrl,
  location,
  tierName,
  followersCount,
  itinerariesCount,
  postsCount,
}: TravelPassportModalProps) {
  const insets = useSafeAreaInsets();
  const [copied, setCopied] = useState(false);

  const profileParam = encodeURIComponent(String(handle || userId || ''));
  const profileUrl = `https://wayfare.up.railway.app/profile?user=${profileParam}`;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=10&color=0f172a&bgcolor=ffffff&data=${encodeURIComponent(profileUrl)}`;

  const handleCopyLink = async () => {
    await Clipboard.setStringAsync(profileUrl);
    setCopied(true);
    showToast({ kind: 'success', title: 'Đã sao chép liên kết hồ sơ!' });
    setTimeout(() => setCopied(false), 2500);
  };

  const handleShareProfile = async () => {
    try {
      await Share.share({
        message: `Kết nối với ${fullName} trên Wayfare:\n${profileUrl}`,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.headerIcon}>
                <FontAwesome name="compass" size={16} color="#FFFDF8" />
              </View>
              <View>
                <Text style={styles.headerTitle}>Thẻ Du Khách Wayfare</Text>
                <Text style={styles.headerSub}>Digital Travel Passport</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.75}>
              <FontAwesome name="times" size={16} color={DS_COLOR.inkMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}
          >
            {/* Passport Card */}
            <View style={styles.passportCard}>
              <View style={styles.passportTopRow}>
                <Text style={styles.passportBrand}>WAYFARE PASSPORT</Text>
                <View style={styles.tierPill}>
                  <Text style={styles.tierText}>✨ {tierName}</Text>
                </View>
              </View>

              <View style={styles.userRow}>
                <Image
                  source={{ uri: avatarUrl || FALLBACK_AVATAR }}
                  style={styles.avatar}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.userName} numberOfLines={1}>
                    {fullName || 'Du khách Wayfare'}
                  </Text>
                  <Text style={styles.userHandle} numberOfLines={1}>
                    {handle || '@wanderer'}
                  </Text>
                  <View style={styles.locRow}>
                    <FontAwesome name="map-marker" size={11} color="#E07A5F" />
                    <Text style={styles.locText} numberOfLines={1}>
                      {location || 'Việt Nam'}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.statsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>Theo dõi</Text>
                  <Text style={[styles.statValue, { color: '#F2CC8F' }]}>{followersCount} người</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>Lịch trình</Text>
                  <Text style={[styles.statValue, { color: '#FCD34D' }]}>{itinerariesCount} tour</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>Bài chia sẻ</Text>
                  <Text style={[styles.statValue, { color: '#6EE7B7' }]}>{postsCount} bài</Text>
                </View>
              </View>
            </View>

            {/* QR Box */}
            <View style={styles.qrSection}>
              <View style={styles.qrBox}>
                <Image source={{ uri: qrImageUrl }} style={styles.qrImage} />
              </View>
              <Text style={styles.qrTitle}>Quét mã để kết nối & xem lịch trình</Text>
              <Text style={styles.qrHint}>Sử dụng Camera điện thoại hoặc Zalo để quét nhanh</Text>
            </View>

            {/* Actions */}
            <View style={styles.actionsRow}>
              <TouchableOpacity
                onPress={handleCopyLink}
                style={[styles.copyBtn, copied && { backgroundColor: '#059669' }]}
                activeOpacity={0.85}
              >
                <FontAwesome name={copied ? 'check' : 'copy'} size={13} color="#FFFDF8" />
                <Text style={styles.copyBtnText}>
                  {copied ? 'Đã sao chép!' : 'Sao chép liên kết'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleShareProfile}
                style={styles.shareBtn}
                activeOpacity={0.85}
              >
                <FontAwesome name="share-alt" size={13} color={DS_COLOR.accent} />
                <Text style={styles.shareBtnText}>Chia sẻ</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '90%',
    backgroundColor: '#FFFDF8',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(30, 26, 21, 0.12)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#F8F4EC',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(30, 26, 21, 0.1)',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: DS_COLOR.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: DS_COLOR.ink,
    fontFamily: SERIF_FONT,
  },
  headerSub: {
    fontSize: 10.5,
    color: DS_COLOR.inkMuted,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: 16,
    gap: 14,
  },
  passportCard: {
    backgroundColor: '#1E1A15',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  passportTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  passportBrand: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.5,
    color: '#F2CC8F',
  },
  tierPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(251, 191, 36, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
  },
  tierText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FCD34D',
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    borderColor: '#E07A5F',
    backgroundColor: '#FFF',
  },
  userName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFDF8',
  },
  userHandle: {
    fontSize: 11.5,
    color: 'rgba(242, 204, 143, 0.9)',
    marginTop: 1,
  },
  locRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  locText: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.75)',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  statBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  statLabel: {
    fontSize: 9.5,
    color: 'rgba(255,255,255,0.65)',
  },
  statValue: {
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 2,
  },
  qrSection: {
    backgroundColor: '#F8F4EC',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(30, 26, 21, 0.1)',
  },
  qrBox: {
    padding: 10,
    backgroundColor: '#FFFDF8',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(30, 26, 21, 0.1)',
  },
  qrImage: {
    width: 136,
    height: 136,
  },
  qrTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: DS_COLOR.ink,
    marginTop: 10,
    textAlign: 'center',
  },
  qrHint: {
    fontSize: 10.5,
    color: DS_COLOR.inkMuted,
    marginTop: 3,
    textAlign: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  copyBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: DS_COLOR.accent,
    paddingVertical: 11,
    borderRadius: 10,
  },
  copyBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFDF8',
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFDF8',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(30, 26, 21, 0.15)',
  },
  shareBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: DS_COLOR.accent,
  },
});

