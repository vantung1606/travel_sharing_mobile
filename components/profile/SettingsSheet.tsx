import FontAwesome from '@expo/vector-icons/FontAwesome';
import Constants from 'expo-constants';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, TouchableOpacity, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Text } from '@/components/Themed';
import { showToast } from '@/components/Toast';
import { DS_COLOR, DS_RADIUS, DS_TYPE } from '@/constants/DesignSystem';
import { appPreferences, AppPreferences } from '@/src/services/appPreferences';
import { TierItem } from '@/src/utils/tierSystem';

export interface SettingsSheetProps {
  visible: boolean;
  onClose: () => void;
  userEmail?: string;
  userName?: string;
  currentTier?: TierItem;
  userXP?: number;
  onEditProfile: () => void;
  onChangePassword: () => void;
  onViewBadges: () => void;
  onViewDna: () => void;
  onViewFootprint: () => void;
  onViewSubmittedPlaces?: () => void;
  onViewSaved?: () => void;
  onRefreshAccount?: () => void;
  onLogout: () => void;
}

export function SettingsSheet({
  visible,
  onClose,
  userEmail,
  userName,
  currentTier,
  userXP = 0,
  onEditProfile,
  onChangePassword,
  onViewBadges,
  onViewDna,
  onViewFootprint,
  onViewSubmittedPlaces,
  onViewSaved,
  onRefreshAccount,
  onLogout,
}: SettingsSheetProps) {
  const [prefs, setPrefs] = useState<AppPreferences>(() => appPreferences.get());

  const appVersion = Constants.expoConfig?.version || '1.0.3';

  useEffect(() => {
    if (!visible) return;
    return appPreferences.subscribe(setPrefs);
  }, [visible]);

  const toggleAutoplay = async (next: boolean) => {
    await appPreferences.set('autoplayVideo', next);
    showToast({
      kind: 'info',
      title: next ? 'Đã bật tự phát video' : 'Đã tắt tự phát video',
      message: next
        ? 'Video trên bảng tin sẽ tự phát khi cuộn tới.'
        : 'Tiết kiệm dữ liệu di động khi lướt bảng tin.',
    });
  };

  const toggleNotifAlerts = async (next: boolean) => {
    await appPreferences.set('notifAlerts', next);
    showToast({
      kind: 'info',
      title: next ? 'Đã bật thông báo tương tác' : 'Đã tắt thông báo nổi tương tác',
      message: next
        ? 'Bạn sẽ nhận thông báo khi có bình luận, thích hoặc duyệt địa điểm.'
        : 'Biểu tượng chuông vẫn cập nhật số lượng thông báo chưa đọc.',
    });
  };

  const toggleChatAlerts = async (next: boolean) => {
    await appPreferences.set('chatAlerts', next);
    showToast({
      kind: 'info',
      title: next ? 'Đã bật thông báo tin nhắn' : 'Đã tắt thông báo nổi tin nhắn',
      message: next
        ? 'Bạn sẽ nhận thông báo khi có tin nhắn mới ngoài màn hình chat.'
        : 'Tin nhắn mới vẫn hiển thị chấm báo ở biểu tượng trò chuyện.',
    });
  };

  const handleClearCache = () => {
    onClose();
    onRefreshAccount?.();
    showToast({
      kind: 'success',
      title: 'Đã làm mới bộ nhớ đệm',
      message: 'Dữ liệu hồ sơ và danh sách đã được đồng bộ lại từ máy chủ.',
    });
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Cài Đặt & Tài Khoản"
      maxHeightPercent={88}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.container}
      >
        {/* User Summary Pill */}
        <View style={styles.userSummaryBox}>
          <View style={styles.userSummaryLeft}>
            <Text style={styles.userNameText} numberOfLines={1}>
              {userName || 'Nhà Lữ Hành'}
            </Text>
            <Text style={styles.userEmailText} numberOfLines={1}>
              {userEmail || ''}
            </Text>
          </View>
          {currentTier ? (
            <View style={[styles.tierPill, { backgroundColor: currentTier.badgeBg }]}>
              <Text style={styles.tierText}>
                {currentTier.icon} {currentTier.name}
              </Text>
              <Text style={styles.xpText}>{userXP} XP</Text>
            </View>
          ) : null}
        </View>

        {/* NHÓM 1: TÀI KHOẢN & BẢO MẬT */}
        <Text style={styles.groupHeading}>Tài khoản &amp; Bảo mật</Text>

        <TouchableOpacity
          style={styles.settingItem}
          onPress={() => {
            onClose();
            onEditProfile();
          }}
          activeOpacity={0.7}
        >
          <View style={[styles.iconCircle, { backgroundColor: '#F0F9FF' }]}>
            <FontAwesome name="pencil" size={15} color="#0284C7" />
          </View>
          <View style={styles.itemTextCol}>
            <Text style={styles.itemTitle}>Chỉnh sửa hồ sơ</Text>
            <Text style={styles.itemDesc}>Họ tên, ảnh đại diện, tiểu sử, số điện thoại</Text>
          </View>
          <FontAwesome name="chevron-right" size={12} color={DS_COLOR.inkMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.settingItem}
          onPress={() => {
            onClose();
            onChangePassword();
          }}
          activeOpacity={0.7}
        >
          <View style={[styles.iconCircle, { backgroundColor: '#F8F4EC' }]}>
            <FontAwesome name="key" size={15} color={DS_COLOR.accent} />
          </View>
          <View style={styles.itemTextCol}>
            <Text style={styles.itemTitle}>Đổi mật khẩu</Text>
            <Text style={styles.itemDesc}>Cập nhật mật khẩu mới bảo vệ tài khoản</Text>
          </View>
          <FontAwesome name="chevron-right" size={12} color={DS_COLOR.inkMuted} />
        </TouchableOpacity>

        {/* NHÓM 2: HOẠT ĐỘNG & BỘ SƯU TẬP */}
        <Text style={styles.groupHeading}>Hoạt động &amp; Bộ sưu tập</Text>

        <TouchableOpacity
          style={styles.settingItem}
          onPress={() => {
            onClose();
            onViewBadges();
          }}
          activeOpacity={0.7}
        >
          <View style={[styles.iconCircle, { backgroundColor: '#FEF3C7' }]}>
            <FontAwesome name="trophy" size={15} color="#D97706" />
          </View>
          <View style={styles.itemTextCol}>
            <Text style={styles.itemTitle}>Hệ thống danh hiệu &amp; Cấp bậc</Text>
            <Text style={styles.itemDesc}>Xem điểm kinh nghiệm (XP) và huy hiệu đạt được</Text>
          </View>
          <FontAwesome name="chevron-right" size={12} color={DS_COLOR.inkMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.settingItem}
          onPress={() => {
            onClose();
            onViewDna();
          }}
          activeOpacity={0.7}
        >
          <View style={[styles.iconCircle, { backgroundColor: '#EDE9FE' }]}>
            <FontAwesome name="compass" size={16} color="#7C3AED" />
          </View>
          <View style={styles.itemTextCol}>
            <Text style={styles.itemTitle}>Hồ sơ Travel DNA</Text>
            <Text style={styles.itemDesc}>Khám phá gu du lịch cá nhân hóa của bạn</Text>
          </View>
          <FontAwesome name="chevron-right" size={12} color={DS_COLOR.inkMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.settingItem}
          onPress={() => {
            onClose();
            onViewFootprint();
          }}
          accessibilityRole="button"
          accessibilityLabel="Dấu chân du lịch"
          activeOpacity={0.7}
        >
          <View style={[styles.iconCircle, { backgroundColor: '#ECFDF5' }]}>
            <FontAwesome name="map-marker" size={15} color="#059669" />
          </View>
          <View style={styles.itemTextCol}>
            <Text style={styles.itemTitle}>Dấu chân du lịch</Text>
            <Text style={styles.itemDesc}>Đánh dấu các tỉnh thành bạn đã ghé qua</Text>
          </View>
          <FontAwesome name="chevron-right" size={12} color={DS_COLOR.inkMuted} />
        </TouchableOpacity>

        {onViewSubmittedPlaces ? (
          <TouchableOpacity
            style={styles.settingItem}
            onPress={() => {
              onClose();
              onViewSubmittedPlaces();
            }}
            activeOpacity={0.7}
          >
            <View style={[styles.iconCircle, { backgroundColor: '#FFF7ED' }]}>
              <FontAwesome name="paper-plane" size={14} color="#EA580C" />
            </View>
            <View style={styles.itemTextCol}>
              <Text style={styles.itemTitle}>Địa điểm đã đề xuất</Text>
              <Text style={styles.itemDesc}>Theo dõi trạng thái Admin duyệt tọa độ của bạn</Text>
            </View>
            <FontAwesome name="chevron-right" size={12} color={DS_COLOR.inkMuted} />
          </TouchableOpacity>
        ) : null}

        {onViewSaved ? (
          <TouchableOpacity
            style={styles.settingItem}
            onPress={() => {
              onClose();
              onViewSaved();
            }}
            activeOpacity={0.7}
          >
            <View style={[styles.iconCircle, { backgroundColor: '#EFF6FF' }]}>
              <FontAwesome name="bookmark" size={14} color="#2563EB" />
            </View>
            <View style={styles.itemTextCol}>
              <Text style={styles.itemTitle}>Địa điểm &amp; Bài viết đã lưu</Text>
              <Text style={styles.itemDesc}>Mở nhanh danh sách yêu thích đã đồng bộ</Text>
            </View>
            <FontAwesome name="chevron-right" size={12} color={DS_COLOR.inkMuted} />
          </TouchableOpacity>
        ) : null}

        {/* NHÓM 3: TÙY CHỌN ỨNG DỤNG */}
        <Text style={styles.groupHeading}>Tùy chọn ứng dụng</Text>

        <View style={styles.settingItem}>
          <View style={[styles.iconCircle, { backgroundColor: '#F1F5F9' }]}>
            <FontAwesome name="play-circle" size={16} color="#334155" />
          </View>
          <View style={styles.itemTextCol}>
            <Text style={styles.itemTitle}>Tự động phát video</Text>
            <Text style={styles.itemDesc}>Phát video mượt trên bảng tin cộng đồng</Text>
          </View>
          <Switch
            value={prefs.autoplayVideo}
            onValueChange={toggleAutoplay}
            trackColor={{ false: '#CBD5E1', true: '#FDBA74' }}
            thumbColor={prefs.autoplayVideo ? DS_COLOR.accent : '#F8FAFC'}
          />
        </View>

        <View style={styles.settingItem}>
          <View style={[styles.iconCircle, { backgroundColor: '#F1F5F9' }]}>
            <FontAwesome name="bell" size={14} color="#334155" />
          </View>
          <View style={styles.itemTextCol}>
            <Text style={styles.itemTitle}>Thông báo tương tác &amp; duyệt bài</Text>
            <Text style={styles.itemDesc}>Hiển thị thông báo nổi khi có tương tác mới</Text>
          </View>
          <Switch
            value={prefs.notifAlerts}
            onValueChange={toggleNotifAlerts}
            trackColor={{ false: '#CBD5E1', true: '#FDBA74' }}
            thumbColor={prefs.notifAlerts ? DS_COLOR.accent : '#F8FAFC'}
          />
        </View>

        <View style={styles.settingItem}>
          <View style={[styles.iconCircle, { backgroundColor: '#F1F5F9' }]}>
            <FontAwesome name="comment" size={14} color="#334155" />
          </View>
          <View style={styles.itemTextCol}>
            <Text style={styles.itemTitle}>Thông báo tin nhắn mới</Text>
            <Text style={styles.itemDesc}>Báo tin nhắn đến khi đang ở trang khác</Text>
          </View>
          <Switch
            value={prefs.chatAlerts}
            onValueChange={toggleChatAlerts}
            trackColor={{ false: '#CBD5E1', true: '#FDBA74' }}
            thumbColor={prefs.chatAlerts ? DS_COLOR.accent : '#F8FAFC'}
          />
        </View>

        <View style={styles.settingItem}>
          <View style={[styles.iconCircle, { backgroundColor: '#F1F5F9' }]}>
            <FontAwesome name="money" size={14} color="#334155" />
          </View>
          <View style={styles.itemTextCol}>
            <Text style={styles.itemTitle}>Đơn vị tiền tệ</Text>
            <Text style={styles.itemDesc}>Việt Nam Đồng (VND / ₫)</Text>
          </View>
          <Text style={styles.valueTag}>VND</Text>
        </View>

        {/* NHÓM 4: HỆ THỐNG & ĐĂNG XUẤT */}
        <Text style={styles.groupHeading}>Hệ thống</Text>

        <TouchableOpacity
          style={styles.settingItem}
          onPress={handleClearCache}
          activeOpacity={0.7}
        >
          <View style={[styles.iconCircle, { backgroundColor: '#F1F5F9' }]}>
            <FontAwesome name="refresh" size={14} color="#334155" />
          </View>
          <View style={styles.itemTextCol}>
            <Text style={styles.itemTitle}>Làm mới bộ nhớ đệm</Text>
            <Text style={styles.itemDesc}>Đồng bộ lại dữ liệu mới nhất từ máy chủ</Text>
          </View>
          <FontAwesome name="chevron-right" size={12} color={DS_COLOR.inkMuted} />
        </TouchableOpacity>

        <View style={styles.settingItem}>
          <View style={[styles.iconCircle, { backgroundColor: '#F1F5F9' }]}>
            <FontAwesome name="info-circle" size={15} color="#334155" />
          </View>
          <View style={styles.itemTextCol}>
            <Text style={styles.itemTitle}>Phiên bản ứng dụng</Text>
            <Text style={styles.itemDesc}>Wayfare Travel Mobile</Text>
          </View>
          <Text style={styles.valueTag}>v{appVersion}</Text>
        </View>

        {/* Đăng xuất */}
        <TouchableOpacity
          style={[styles.settingItem, styles.logoutItem]}
          onPress={() => {
            onClose();
            onLogout();
          }}
          activeOpacity={0.7}
        >
          <View style={[styles.iconCircle, { backgroundColor: '#FEF2F2' }]}>
            <FontAwesome name="sign-out" size={15} color={DS_COLOR.danger} />
          </View>
          <View style={styles.itemTextCol}>
            <Text style={[styles.itemTitle, { color: DS_COLOR.danger }]}>Đăng xuất</Text>
            <Text style={styles.itemDesc}>Thoát khỏi phiên đăng nhập trên thiết bị này</Text>
          </View>
          <FontAwesome name="chevron-right" size={12} color={DS_COLOR.danger} />
        </TouchableOpacity>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: 4,
    paddingBottom: 28,
  },
  userSummaryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F7F7F5',
    padding: 12,
    borderRadius: DS_RADIUS.md,
    marginBottom: 8,
  },
  userSummaryLeft: {
    flex: 1,
    marginRight: 8,
  },
  userNameText: {
    fontSize: DS_TYPE.body,
    fontWeight: '700',
    color: DS_COLOR.ink,
  },
  userEmailText: {
    fontSize: DS_TYPE.caption,
    color: DS_COLOR.inkMuted,
    marginTop: 1,
  },
  tierPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: DS_RADIUS.pill,
    alignItems: 'center',
  },
  tierText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#1E1A15',
  },
  xpText: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#5A5146',
  },
  groupHeading: {
    fontSize: 11.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: DS_COLOR.inkMuted,
    marginTop: 14,
    marginBottom: 4,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: DS_COLOR.line,
  },
  logoutItem: {
    borderBottomWidth: 0,
    marginTop: 6,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  itemTextCol: {
    flex: 1,
    paddingRight: 8,
  },
  itemTitle: {
    fontSize: DS_TYPE.body,
    fontWeight: '600',
    color: DS_COLOR.ink,
  },
  itemDesc: {
    fontSize: 11.5,
    color: DS_COLOR.inkMuted,
    marginTop: 1,
  },
  valueTag: {
    fontSize: 12,
    fontWeight: '700',
    color: DS_COLOR.inkSecondary,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
});
