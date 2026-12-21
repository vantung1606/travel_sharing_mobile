import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { Text } from '@/components/Themed';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FilterDropdown } from '@/components/ui/FilterDropdown';
import { BUDGET_OPTIONS, EXPLORE_REGIONS, PLACE_CATEGORIES, RATING_OPTIONS } from '@/components/explore/exploreFilters';
import { DS_COLOR, DS_RADIUS } from '@/constants/DesignSystem';

const ALL = 'Tất cả';

interface ExploreFilterSheetProps {
  visible: boolean;
  onClose: () => void;
  category: string;
  onCategoryChange: (value: string) => void;
  city: string;
  onCityChange: (value: string) => void;
  /** Các tỉnh/thành đã gặp trong dữ liệu (không gồm "Tất cả"). */
  cities: string[];
  region: string;
  onRegionChange: (value: string) => void;
  budget: string;
  onBudgetChange: (value: string) => void;
  minRating: string;
  onMinRatingChange: (value: string) => void;
  sortBy: 'popular' | 'rating' | 'nearest';
  onSortChange: (value: 'popular' | 'rating' | 'nearest') => void;
  onReset: () => void;
}

/**
 * Bộ lọc Khám phá dạng Dropdown gọn đẹp, đồng bộ với Web.
 */
export function ExploreFilterSheet({
  visible,
  onClose,
  category,
  onCategoryChange,
  city,
  onCityChange,
  cities,
  region,
  onRegionChange,
  budget,
  onBudgetChange,
  minRating,
  onMinRatingChange,
  sortBy,
  onSortChange,
  onReset,
}: ExploreFilterSheetProps) {
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Bộ lọc khám phá"
      subtitle="Tùy biến tiêu chí tìm kiếm theo nhu cầu của bạn"
      maxHeightPercent={86}
      footer={
        <View style={styles.footer}>
          <TouchableOpacity onPress={onReset} style={styles.resetBtn} activeOpacity={0.8}>
            <Text style={styles.resetText}>Đặt lại</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onClose} style={styles.doneBtn} activeOpacity={0.85}>
            <Text style={styles.doneText}>Áp dụng bộ lọc</Text>
          </TouchableOpacity>
        </View>
      }>
      <FilterDropdown
        label="Danh mục"
        icon="compass"
        value={category}
        defaultValue={ALL}
        onChange={onCategoryChange}
        options={PLACE_CATEGORIES.map((item) => ({
          value: item.label,
          label: item.label,
        }))}
      />

      <FilterDropdown
        label="Vùng miền du lịch"
        icon="map-o"
        value={region}
        defaultValue={ALL}
        onChange={onRegionChange}
        options={EXPLORE_REGIONS.map((reg) => ({
          value: reg,
          label: reg,
        }))}
      />

      <FilterDropdown
        label="Tỉnh thành"
        badge={region !== ALL ? region : undefined}
        icon="map-marker"
        value={city}
        defaultValue={ALL}
        onChange={onCityChange}
        options={[
          { value: ALL, label: ALL },
          ...cities.map((name) => ({ value: name, label: name })),
        ]}
      />

      <FilterDropdown
        label="Thứ tự sắp xếp"
        icon="sort-amount-desc"
        value={sortBy}
        defaultValue="popular"
        onChange={(v) => onSortChange(v as 'popular' | 'rating' | 'nearest')}
        options={[
          { value: 'popular', label: 'Phổ biến nhất (nhiều lượt đánh giá)' },
          { value: 'rating', label: 'Điểm đánh giá cao nhất' },
          { value: 'nearest', label: 'Gần vị trí GPS của bạn nhất' },
        ]}
      />

      <FilterDropdown
        label="Khoảng giá dự kiến"
        icon="money"
        value={budget}
        defaultValue="all"
        onChange={onBudgetChange}
        options={BUDGET_OPTIONS.map((option) => ({
          value: option.value,
          label: option.label,
        }))}
      />

      <FilterDropdown
        label="Đánh giá tối thiểu"
        icon="star"
        value={minRating}
        defaultValue="all"
        onChange={onMinRatingChange}
        options={RATING_OPTIONS.map((option) => ({
          value: option.value,
          label: option.label,
        }))}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  footer: {
    flexDirection: 'row',
    gap: 10,
  },
  resetBtn: {
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: DS_RADIUS.pill,
    borderWidth: 1,
    borderColor: DS_COLOR.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: DS_COLOR.inkSecondary,
  },
  doneBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: DS_RADIUS.pill,
    backgroundColor: DS_COLOR.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
