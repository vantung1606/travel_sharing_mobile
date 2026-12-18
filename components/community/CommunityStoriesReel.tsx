import React, { useMemo } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Text } from '@/components/Themed';
import { PostItem } from '@/src/services/api';
import { DS_COLOR } from '@/constants/DesignSystem';

export interface StoryTopic {
  id: string;
  label: string;
  query: string;
  imageUrl?: string | null;
  count?: number | null;
}

interface CommunityStoriesReelProps {
  posts?: PostItem[];
  topLocations?: StoryTopic[];
  selectedQuery?: string;
  currentUserAvatar?: string | null;
  onCreatePress?: () => void;
  onSelectTopic: (story: StoryTopic) => void;
}

export function CommunityStoriesReel({
  posts = [],
  topLocations = [],
  selectedQuery = '',
  onSelectTopic,
}: CommunityStoriesReelProps) {
  const { width } = useWindowDimensions();
  const isSmall = width < 380;
  const ringSize = isSmall ? 44 : 48;
  const itemWidth = isSmall ? 54 : 58;
  const [failedImages, setFailedImages] = React.useState<Record<string, boolean>>({});

  // Ưu tiên dữ liệu thống kê tác giả nổi bật toàn hệ thống từ Backend (/posts/top-creators)
  const realCreatorStories = useMemo<StoryTopic[]>(() => {
    if (Array.isArray(topLocations) && topLocations.length > 0) {
      return topLocations;
    }
    if (!Array.isArray(posts) || posts.length === 0) return [];
    const map = new Map<string, StoryTopic>();
    posts.forEach((p) => {
      if (p.sharedPost) return;
      const authorId = p.authorId;
      const fullName = (p.authorName || '').trim();
      if (!authorId || !fullName) return;
      const key = String(authorId);
      const avatar = p.authorAvatar || null;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          id: key,
          label: fullName,
          query: key,
          count: 1,
          imageUrl: avatar,
        });
      } else {
        existing.count = (existing.count || 0) + 1;
        if (!existing.imageUrl && avatar) {
          existing.imageUrl = avatar;
        }
      }
    });
    return Array.from(map.values())
      .sort((a, b) => (b.count || 0) - (a.count || 0))
      .slice(0, 10);
  }, [topLocations, posts]);

  const storiesToDisplay = realCreatorStories.slice(0, 10);
  const isAllSelected = !selectedQuery.trim();

  return (
    <View style={styles.container}>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, isSmall && { paddingHorizontal: 12, gap: 10 }]}>
        {/* Nút Tất cả (Reset bộ lọc địa điểm, giống Web) */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => onSelectTopic({ id: 'all', label: 'Tất cả', query: '' })}
          style={[styles.storyItem, { width: itemWidth }]}
          accessibilityRole="button"
          accessibilityLabel="Xem tất cả bài viết">
          <View
            style={[
              styles.ringOuter,
              { width: ringSize, height: ringSize, borderRadius: ringSize / 2 },
              isAllSelected ? styles.ringActive : styles.ringIdle,
            ]}>
            <View style={styles.allInnerCircle}>
              <FontAwesome name="compass" size={isSmall ? 20 : 22} color="#B45309" />
            </View>
          </View>
          <Text
            style={[
              styles.storyLabel,
              isSmall && { fontSize: 10.5 },
              isAllSelected && styles.storyLabelActive,
            ]}
            numberOfLines={1}>
            Tất cả
          </Text>
        </TouchableOpacity>

        {/* Danh sách tác giả nổi bật dựa theo số bài đăng thực tế */}
        {storiesToDisplay.map((story) => {
          const isSelected =
            Boolean(selectedQuery.trim()) &&
            selectedQuery.trim() === String(story.query).trim();
          const initialChar = (story.label || 'W').trim().charAt(0).toUpperCase();

          return (
            <TouchableOpacity
              key={story.id}
              activeOpacity={0.85}
              onPress={() =>
                onSelectTopic(
                  isSelected ? { id: 'all', label: 'Tất cả', query: '' } : story
                )
              }
              style={[styles.storyItem, { width: itemWidth }]}
              accessibilityRole="button"
              accessibilityLabel={`Xem bài viết của ${story.label}`}>
              <View style={{ position: 'relative' }}>
                <View
                  style={[
                    styles.ringOuter,
                    { width: ringSize, height: ringSize, borderRadius: ringSize / 2 },
                    isSelected ? styles.ringActive : styles.ringIdle,
                  ]}>
                  <View style={styles.storyInnerBorder}>
                    {story.imageUrl &&
                    !failedImages[story.id] &&
                    !/\/video\/upload\//i.test(story.imageUrl) &&
                    !/\.(mp4|webm|mov|mkv)(\?.*)?$/i.test(story.imageUrl) ? (
                      <Image
                        source={{ uri: story.imageUrl }}
                        style={styles.storyAvatar}
                        onError={() =>
                          setFailedImages((prev) => (prev[story.id] ? prev : { ...prev, [story.id]: true }))
                        }
                      />
                    ) : (
                      <View style={styles.fallbackAvatar}>
                        <Text style={{ fontSize: 16, fontWeight: '800', color: '#B45309' }}>
                          {initialChar}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
                {story.count ? (
                  <View style={styles.countBadge}>
                    <Text style={styles.countBadgeText}>{story.count}</Text>
                  </View>
                ) : null}
              </View>
              <Text
                style={[
                  styles.storyLabel,
                  isSmall && { fontSize: 11 },
                  isSelected && styles.storyLabelActive,
                ]}
                numberOfLines={2}>
                {story.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFDF8',
    paddingTop: 5,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(30, 26, 21, 0.08)',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: DS_COLOR.accent,
  },
  headerTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1E1A15',
    letterSpacing: -0.2,
  },
  scrollContent: {
    paddingHorizontal: 14,
    gap: 12,
    alignItems: 'center',
  },
  storyItem: {
    alignItems: 'center',
    minWidth: 68,
    maxWidth: 92,
  },
  ringOuter: {
    padding: 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringActive: {
    borderColor: DS_COLOR.accent,
  },
  ringIdle: {
    borderColor: 'rgba(30, 26, 21, 0.12)',
  },
  allInnerCircle: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#F3EDE2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyInnerBorder: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    padding: 1.5,
    backgroundColor: '#FFFDF8',
    overflow: 'hidden',
  },
  storyAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
  },
  fallbackAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#F8F4EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#1E1A15',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#FFFDF8',
  },
  countBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#F8F4EC',
  },
  storyLabel: {
    marginTop: 5,
    fontSize: 11,
    fontWeight: '600',
    color: '#3B332A',
    textAlign: 'center',
  },
  storyLabelActive: {
    color: DS_COLOR.accent,
    fontWeight: '800',
  },
});
