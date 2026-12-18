import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { itineraryApi, placeApi, postApi } from '@/src/services/api';

interface LinkPreviewData {
  badge: string;
  title: string;
  subtitle?: string;
  description?: string;
  image?: string | null;
  kind: 'place' | 'post' | 'itinerary';
}

const linkPreviewCache = new Map<string, LinkPreviewData>();

function extractFirstUrl(text: string): string | null {
  if (typeof text !== 'string') return null;
  const match = text.match(/https?:\/\/[^\s<>"']+/i);
  return match ? match[0].replace(/[),.;!?]+$/, '') : null;
}

function parseWayfareTarget(rawUrl: string):
  | { kind: 'place' | 'post' | 'itinerary'; id: number; route: string }
  | { kind: 'external'; hostname: string; pathname: string }
  | null {
  try {
    const u = new URL(rawUrl);
    const path = u.pathname || '';
    const placeMatch = path.match(/^\/places\/(\d+)\/?$/i);
    if (placeMatch) {
      return { kind: 'place', id: Number(placeMatch[1]), route: `/(tabs)/explore?placeId=${placeMatch[1]}` };
    }
    const explorePlaceId = u.searchParams.get('placeId');
    if (path.startsWith('/explore') && explorePlaceId && /^\d+$/.test(explorePlaceId)) {
      return { kind: 'place', id: Number(explorePlaceId), route: `/(tabs)/explore?placeId=${explorePlaceId}` };
    }
    const postId = u.searchParams.get('postId') || path.match(/^\/community\/(\d+)\/?$/i)?.[1];
    if ((path.startsWith('/community') || path.startsWith('/posts')) && postId && /^\d+$/.test(postId)) {
      return { kind: 'post', id: Number(postId), route: `/(tabs)/community?postId=${postId}` };
    }
    const itinMatch = path.match(/^\/itineraries\/(\d+)\/?$/i);
    const itinQueryId = u.searchParams.get('id');
    const itinId = itinMatch?.[1] || (path.startsWith('/itineraries') && itinQueryId && /^\d+$/.test(itinQueryId) ? itinQueryId : null);
    if (itinId) {
      return { kind: 'itinerary', id: Number(itinId), route: `/(tabs)/itinerary?id=${itinId}` };
    }
    return { kind: 'external', hostname: u.hostname.replace(/^www\./, ''), pathname: u.pathname === '/' ? '' : u.pathname };
  } catch {
    return null;
  }
}

export const ChatLinkMessage: React.FC<{
  content: string;
  isMe: boolean;
  onNavigateInApp?: (route: string) => void;
}> = ({ content, isMe, onNavigateInApp }) => {
  const firstUrl = extractFirstUrl(content);
  const target = firstUrl ? parseWayfareTarget(firstUrl) : null;
  const cacheKey = target && target.kind !== 'external' ? `${target.kind}:${target.id}` : null;

  const [preview, setPreview] = useState<LinkPreviewData | null>(() => (cacheKey ? linkPreviewCache.get(cacheKey) || null : null));
  const [loading, setLoading] = useState<boolean>(() => Boolean(cacheKey && !linkPreviewCache.has(cacheKey)));

  useEffect(() => {
    if (!cacheKey || !target || target.kind === 'external') {
      setLoading(false);
      return;
    }
    if (linkPreviewCache.has(cacheKey)) {
      setPreview(linkPreviewCache.get(cacheKey) || null);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    const load = async () => {
      try {
        let result: LinkPreviewData | null = null;
        if (target.kind === 'place') {
          const p = await placeApi.getPlaceById(target.id);
          if (p) {
            const ratingText = Number(p.rating) > 0 ? ` • ★ ${Number(p.rating).toFixed(1)}` : '';
            result = {
              badge: 'Địa điểm Wayfare',
              title: p.name,
              subtitle: `${p.city || 'Việt Nam'} • ${p.category || 'Điểm đến'}${ratingText}`,
              description: p.description || p.address || '',
              image: p.coverImage || (Array.isArray(p.images) && p.images[0]) || null,
              kind: 'place',
            };
          }
        } else if (target.kind === 'post') {
          const post = await postApi.getPostById(target.id);
          if (post) {
            result = {
              badge: 'Bài viết cộng đồng',
              title: post.title || 'Chia sẻ trải nghiệm du lịch',
              subtitle: post.authorName ? `Tác giả: ${post.authorName}` : 'Cộng đồng Wayfare',
              description: String(post.content || '').replace(/<[^>]+>/g, '').slice(0, 110),
              image: post.imageUrl || (Array.isArray(post.images) && post.images[0]) || null,
              kind: 'post',
            };
          }
        } else if (target.kind === 'itinerary') {
          const itin = await itineraryApi.getItineraryById(target.id);
          if (itin) {
            const budgetVal = itin.budgetTotal || itin.budget;
            const budget = budgetVal ? `${Number(budgetVal).toLocaleString('vi-VN')}đ` : '';
            const daysText = itin.daysCount ? `${itin.daysCount} ngày` : '';
            result = {
              badge: 'Lịch trình du lịch',
              title: itin.title || 'Lịch trình khám phá',
              subtitle: [itin.destination, daysText, budget].filter(Boolean).join(' • '),
              description: itin.region || '',
              image: itin.coverImageUrl || null,
              kind: 'itinerary',
            };
          }
        }
        if (result) {
          linkPreviewCache.set(cacheKey, result);
          if (active) setPreview(result);
        }
      } catch {
        // Fallback quietly
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [cacheKey]);

  const handleOpen = () => {
    if (target && target.kind !== 'external' && onNavigateInApp) {
      onNavigateInApp(target.route);
    } else if (firstUrl) {
      Linking.openURL(firstUrl).catch(() => {});
    }
  };

  return (
    <View style={styles.wrap}>
      <TouchableOpacity activeOpacity={0.75} onPress={handleOpen}>
        <Text style={[styles.urlText, isMe ? styles.urlTextMe : styles.urlTextOther]}>
          {content}
        </Text>
      </TouchableOpacity>

      {firstUrl && loading && (
        <View style={styles.loadingCard}>
          <ActivityIndicator size="small" color="#C25934" />
          <Text style={styles.loadingText}>Đang tải xem trước...</Text>
        </View>
      )}

      {firstUrl && !loading && preview && (
        <TouchableOpacity activeOpacity={0.85} onPress={handleOpen} style={styles.card}>
          {preview.image ? (
            <Image source={{ uri: preview.image }} style={styles.cover} resizeMode="cover" />
          ) : null}
          <View style={styles.body}>
            <Text style={styles.badge} numberOfLines={1}>{preview.badge}</Text>
            <Text style={styles.title} numberOfLines={1}>{preview.title}</Text>
            {preview.subtitle ? <Text style={styles.subtitle} numberOfLines={1}>{preview.subtitle}</Text> : null}
            {preview.description ? <Text style={styles.desc} numberOfLines={2}>{preview.description}</Text> : null}
          </View>
        </TouchableOpacity>
      )}

      {firstUrl && !loading && !preview && target?.kind === 'external' && (
        <TouchableOpacity activeOpacity={0.85} onPress={handleOpen} style={styles.externalCard}>
          <FontAwesome name="globe" size={16} color="#C25934" />
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={1}>{target.hostname}</Text>
            <Text style={styles.subtitle} numberOfLines={1}>{target.pathname || firstUrl}</Text>
          </View>
          <FontAwesome name="external-link" size={13} color="#8A7F70" />
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  urlText: { fontSize: 13.5, lineHeight: 19, textDecorationLine: 'underline' },
  urlTextMe: { color: '#FEF3C7' },
  urlTextOther: { color: '#9A3412' },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFDF8',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E7E0D6',
  },
  loadingText: { fontSize: 12, color: '#6B6154' },
  card: {
    backgroundColor: '#FFFDF8',
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E7E0D6',
    width: 240,
  },
  cover: { width: '100%', height: 112, backgroundColor: '#F3EFE8' },
  body: { padding: 10, gap: 2 },
  badge: { fontSize: 10, fontWeight: '700', color: '#C25934', textTransform: 'uppercase' },
  title: { fontSize: 13, fontWeight: '700', color: '#1E1A15' },
  subtitle: { fontSize: 11.5, color: '#6B6154' },
  desc: { fontSize: 11.5, color: '#57534E', lineHeight: 16, marginTop: 2 },
  externalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFDF8',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E7E0D6',
    width: 240,
  },
});
