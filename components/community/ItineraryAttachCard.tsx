import FontAwesome from '@expo/vector-icons/FontAwesome';
import React from 'react';
import { ActivityIndicator, Image, StyleSheet, TouchableOpacity, View } from 'react-native';

import { Text } from '@/components/Themed';
import { WF_PAPER } from '@/constants/Colors';
import { SERIF_FONT } from '@/constants/Typography';
import { stripItineraryDurationSuffix } from '@/components/community/communityUtils';
import { PostItem } from '@/src/services/api';

interface ItineraryAttachCardProps {
  post: PostItem;
  canClone?: boolean;
  cloning?: boolean;
  onView?: () => void;
  onClone?: () => void;
}

function formatMoney(value?: number | null): string {
  if (value == null) return '—';
  return new Intl.NumberFormat('vi-VN').format(Math.round(value));
}

export function ItineraryAttachCard({ post, canClone = true, cloning, onView, onClone }: ItineraryAttachCardProps) {
  const itineraryId = post.itineraryId ?? post.sharedPost?.itineraryId;
  if (!itineraryId) return null;

  const title =
    stripItineraryDurationSuffix(post.itineraryTitle || post.sharedPost?.itineraryTitle) ||
    'Lịch trình chi tiết';
  const destination = post.itineraryDestination || post.sharedPost?.itineraryDestination;
  const duration = post.itineraryDuration || post.sharedPost?.itineraryDuration;
  const budget = post.itineraryBudget ?? post.sharedPost?.itineraryBudget;
  const places = post.itineraryPlacesCount ?? post.sharedPost?.itineraryPlacesCount;
  const isAi = post.itineraryIsAi ?? post.sharedPost?.itineraryIsAi;
  const cover = post.itineraryCoverImageUrl || post.sharedPost?.itineraryCoverImageUrl;

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onView}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={`Lịch trình: ${title}. Nhấn để xem chi tiết.`}>
      {cover ? (
        <Image source={{ uri: cover }} style={styles.cover} />
      ) : (
        <View style={styles.coverFallback}>
          <FontAwesome name="map-o" size={16} color={WF_PAPER.clay} />
        </View>
      )}
      <View style={styles.body}>
        <View style={styles.topRow}>
          <View style={styles.pill}>
            <FontAwesome name="map-o" size={10} color={WF_PAPER.clay} />
            <Text style={styles.pillText}>Lịch trình</Text>
          </View>
          {duration ? <Text style={styles.durationBadge}>{duration}</Text> : null}
          {isAi ? (
            <View style={styles.aiPill}>
              <Text style={styles.aiPillText}>AI tạo</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {destination ? (
          <Text style={styles.destination} numberOfLines={1}>
            {destination}
          </Text>
        ) : null}

        <View style={styles.metaLine}>
          {budget != null ? <Text style={styles.budgetText}>{formatMoney(budget)} đ</Text> : null}
          {places != null && places > 0 ? (
            <>
              {budget != null ? <Text style={styles.dot}>•</Text> : null}
              <Text style={styles.subMetaText}>{places} điểm dừng</Text>
            </>
          ) : null}
          {canClone ? (
            <TouchableOpacity
              style={[styles.miniCloneBtn, cloning && { opacity: 0.7 }]}
              activeOpacity={0.8}
              onPress={(e) => {
                e.stopPropagation?.();
                onClone?.();
              }}
              disabled={cloning}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
              {cloning ? (
                <ActivityIndicator size="small" color={WF_PAPER.clay} />
              ) : (
                <>
                  <FontAwesome name="copy" size={11} color={WF_PAPER.clay} />
                  <Text style={styles.miniCloneText}>Chép</Text>
                </>
              )}
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: WF_PAPER.bg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E8D5C9',
    overflow: 'hidden',
    minHeight: 88,
  },
  cover: {
    width: 92,
    height: '100%',
    minHeight: 88,
    backgroundColor: '#EDE4D8',
  },
  coverFallback: {
    width: 92,
    minHeight: 88,
    backgroundColor: '#F3E8DC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    minWidth: 0,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFDF8',
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#E8D5C9',
  },
  pillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: WF_PAPER.clayDark,
    letterSpacing: 0.2,
    fontFamily: SERIF_FONT,
  },
  durationBadge: {
    fontSize: 9.5,
    fontWeight: '700',
    color: WF_PAPER.clayDark,
    backgroundColor: '#FFFDF8',
    borderWidth: 1,
    borderColor: '#E8D5C9',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  aiPill: {
    backgroundColor: WF_PAPER.clayLight,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  aiPillText: {
    fontSize: 9,
    fontWeight: '800',
    color: WF_PAPER.clay,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: WF_PAPER.inkPrimary,
  },
  destination: {
    fontSize: 11,
    color: WF_PAPER.inkMuted,
    marginTop: 1,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 4,
  },
  budgetText: {
    fontSize: 11,
    fontWeight: '700',
    color: WF_PAPER.clay,
  },
  dot: {
    fontSize: 10,
    color: WF_PAPER.inkMuted,
  },
  subMetaText: {
    fontSize: 11,
    color: WF_PAPER.inkMuted,
  },
  miniCloneBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3.5,
    borderRadius: 4,
    backgroundColor: '#FFFDF8',
    borderWidth: 1,
    borderColor: '#E8D5C9',
  },
  miniCloneText: {
    fontSize: 10,
    fontWeight: '700',
    color: WF_PAPER.clay,
  },
});
