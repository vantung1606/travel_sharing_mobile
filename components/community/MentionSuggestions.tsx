import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Themed';
import { WF_PAPER } from '@/constants/Colors';
import { chatApi, ChatMember } from '@/src/services/api';

export interface ActiveMention {
  startIndex: number;
  query: string;
}

export function extractActiveMention(text: string): ActiveMention | null {
  if (!text) return null;
  const match = text.match(/(?:^|\s)@([^\s@]{0,30})$/);
  if (!match) return null;
  const query = match[1] ?? '';
  const startIndex = text.lastIndexOf('@' + query);
  if (startIndex < 0) return null;
  return { startIndex, query };
}

interface Props {
  text: string;
  onSelect: (insertedText: string) => void;
  enabled?: boolean;
}

export function MentionSuggestions({ text, onSelect, enabled = true }: Props) {
  const [users, setUsers] = useState<ChatMember[]>([]);
  const [loading, setLoading] = useState(false);

  const mention = enabled ? extractActiveMention(text) : null;
  const query = mention?.query ?? '';

  useEffect(() => {
    if (!enabled || !mention) {
      setUsers([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const list = await chatApi.getAvailableUsers(query.trim() || undefined);
        if (!cancelled) {
          setUsers((Array.isArray(list) ? list : []).slice(0, 5));
        }
      } catch {
        if (!cancelled) setUsers([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [enabled, mention !== null, query]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!mention || (!loading && users.length === 0)) {
    return null;
  }

  return (
    <View style={styles.container}>
      {loading && users.length === 0 ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={WF_PAPER.clay} />
          <Text style={styles.loadingText}>Đang tìm người dùng...</Text>
        </View>
      ) : (
        users.map((u, idx) => {
          const email = u.email || '';
          const displayName = u.fullName || email || 'Người dùng';
          const cleanHandle = email ? `@${email.split('@')[0]}` : '';
          return (
            <TouchableOpacity
              key={String(u.userId || email || idx)}
              style={[styles.row, idx > 0 && styles.rowBorder]}
              onPress={() => {
                const before = text.slice(0, mention.startIndex);
                const after = text.slice(mention.startIndex + 1 + mention.query.length);
                const label = (u.fullName || (email ? email.split('@')[0] : '') || '').trim();
                onSelect(`${before}@${label} ${after}`);
              }}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {String(displayName).charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {displayName}
                </Text>
                {cleanHandle ? (
                  <Text style={styles.handle} numberOfLines={1}>
                    {cleanHandle}
                  </Text>
                ) : null}
              </View>
            </TouchableOpacity>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 6,
    marginBottom: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
    backgroundColor: WF_PAPER.card,
    overflow: 'hidden',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  loadingText: {
    fontSize: 12,
    color: WF_PAPER.inkMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: WF_PAPER.cardBorder,
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: WF_PAPER.clayLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 12,
    fontWeight: '700',
    color: WF_PAPER.clay,
  },
  name: {
    fontSize: 13,
    fontWeight: '700',
    color: WF_PAPER.inkPrimary,
  },
  handle: {
    fontSize: 11,
    color: WF_PAPER.inkMuted,
  },
});
