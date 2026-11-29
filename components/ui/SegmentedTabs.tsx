import React from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';

import { Text } from '@/components/Themed';
import { DS_COLOR, DS_TYPE } from '@/constants/DesignSystem';

export interface SegmentedItem<T extends string> {
  key: T;
  label: string;
}

interface SegmentedTabsProps<T extends string> {
  items: SegmentedItem<T>[];
  value: T;
  onChange: (key: T) => void;
}

/**
 * Segmented control kiểu iOS: nền xám, "thumb" trắng trượt theo tab active.
 * Tự động cho phép cuộn ngang mượt khi có từ 4 tab trở lên trên màn hình nhỏ để không bị bóp nghẹt chữ.
 */
export function SegmentedTabs<T extends string>({ items, value, onChange }: SegmentedTabsProps<T>) {
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 380;
  const scrollable = items.length >= 4 && width < 480;

  const renderTabs = () =>
    items.map((item) => {
      const active = item.key === value;
      return (
        <TouchableOpacity
          key={item.key}
          activeOpacity={0.85}
          accessibilityRole="tab"
          accessibilityState={{ selected: active }}
          style={[
            scrollable ? styles.tabScrollable : styles.tab,
            isSmallScreen && { borderRadius: 16 },
            active && styles.tabActive,
          ]}
          onPress={() => onChange(item.key)}>
          <Text
            style={[styles.label, isSmallScreen && { fontSize: 12 }, active && styles.labelActive]}
            numberOfLines={1}>
            {item.label}
          </Text>
        </TouchableOpacity>
      );
    });

  if (scrollable) {
    return (
      <View style={[styles.track, isSmallScreen && { height: 40, borderRadius: 20 }]} accessibilityRole="tablist">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollTrackContent}>
          {renderTabs()}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.track, isSmallScreen && { height: 40, borderRadius: 20 }]} accessibilityRole="tablist">
      {renderTabs()}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    height: 42,
    padding: 3,
    borderRadius: 21,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  scrollTrackContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    paddingHorizontal: 6,
  },
  tabScrollable: {
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    paddingHorizontal: 14,
  },
  tabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  label: {
    fontSize: DS_TYPE.meta,
    fontWeight: '600',
    color: '#64748B',
  },
  labelActive: {
    color: DS_COLOR.accent,
    fontWeight: '800',
  },
});
