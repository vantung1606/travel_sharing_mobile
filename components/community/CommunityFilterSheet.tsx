import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { Text } from '@/components/Themed';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FilterDropdown } from '@/components/ui/FilterDropdown';
import {
  SORT_OPTIONS,
  TOPIC_FILTERS,
  TRAVEL_HASHTAGS,
  PostSortKey,
  TopicKey,
} from '@/components/community/communityUtils';
import { DS_COLOR, DS_RADIUS } from '@/constants/DesignSystem';

interface CommunityFilterSheetProps {
  visible: boolean;
  onClose: () => void;
  topic: TopicKey;
  onTopicChange: (key: TopicKey) => void;
  hashtag: string;
  onHashtagChange: (key: string) => void;
  sort: PostSortKey;
  onSortChange: (key: PostSortKey) => void;
  onReset: () => void;
}

/**
 * Bộ lọc bảng tin Cộng đồng dạng Dropdown gọn đẹp, đồng bộ với Web.
 */
export function CommunityFilterSheet({
  visible,
  onClose,
  topic,
  onTopicChange,
  hashtag,
  onHashtagChange,
  sort,
  onSortChange,
  onReset,
}: CommunityFilterSheetProps) {
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Bộ lọc bảng tin"
      subtitle="Chọn nhanh chủ đề, hashtag và cách sắp xếp."
      maxHeightPercent={86}
      footer={
        <View style={styles.footer}>
          <TouchableOpacity onPress={onReset} style={styles.resetBtn} activeOpacity={0.8}>
            <Text style={styles.resetText}>Xoá bộ lọc</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onClose} style={styles.doneBtn} activeOpacity={0.85}>
            <Text style={styles.doneText}>Xong</Text>
          </TouchableOpacity>
        </View>
      }>
      <FilterDropdown
        label="Chủ đề"
        icon="filter"
        value={topic}
        defaultValue="all"
        onChange={(v) => onTopicChange(v as TopicKey)}
        options={TOPIC_FILTERS.map((item) => ({
          value: item.key,
          label: item.label,
        }))}
      />

      <FilterDropdown
        label="Hashtag du lịch"
        icon="hashtag"
        value={hashtag}
        defaultValue="all"
        onChange={onHashtagChange}
        options={TRAVEL_HASHTAGS.map((tag) => ({
          value: tag.key,
          label: tag.label,
        }))}
      />

      <FilterDropdown
        label="Sắp xếp"
        icon="sort-amount-desc"
        value={sort}
        defaultValue="newest"
        onChange={(v) => onSortChange(v as PostSortKey)}
        options={SORT_OPTIONS.map((option) => ({
          value: option.key,
          label: option.label,
          hint: option.hint,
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
