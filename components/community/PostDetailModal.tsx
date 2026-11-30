import FontAwesome from '@expo/vector-icons/FontAwesome';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';

import { Text, TextInput } from '@/components/Themed';
import { ActionSheet, ActionSheetOption } from '@/components/community/ActionSheet';
import { ImageLightbox } from '@/components/community/ImageLightbox';
import { ItineraryAttachCard } from '@/components/community/ItineraryAttachCard';
import { PlaceAttachCard } from '@/components/community/PlaceAttachCard';
import { PostMedia } from '@/components/community/PostMedia';
import { UniversalReportModal } from '@/components/UniversalReportModal';
import {
  getPostCommentCount,
  getPostImages,
  getTierLabel,
} from '@/components/community/communityUtils';
import { WF_PAPER } from '@/constants/Colors';
import { SERIF_FONT } from '@/constants/Typography';
import { ConfirmHost, confirmDialog } from '@/components/ConfirmDialog';
import { ToastHost, showToast } from '@/components/Toast';
import { postApi, CommentItem, PostItem } from '@/src/services/api';
import { authStorage, UserSession } from '@/src/services/authStorage';
import { chatSocket } from '@/src/services/chatSocket';
import { RichPostText } from '@/components/community/RichTextToolbar';

const FALLBACK_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80';

interface PostDetailModalProps {
  visible: boolean;
  post: PostItem | null;
  liked?: boolean;
  likeCount?: number;
  bookmarked?: boolean;
  isFollowingAuthor?: boolean;
  followLoading?: boolean;
  cloningItinerary?: boolean;
  currentUserId?: number | null;
  menuOptions?: ActionSheetOption[];
  onClose: () => void;
  onToggleLike?: () => void;
  onPressLikers?: () => void;
  onToggleBookmark?: () => void;
  onToggleFollow?: () => void;
  onShare?: () => void;
  onViewItinerary?: () => void;
  onCloneItinerary?: () => void;
  onPressPlace?: (placeId: number) => void;
  onPressAuthor?: (userId: number) => void;
  onSubmitReport?: (post: PostItem, reason: string, details: string) => Promise<void>;
  onLikeCountChange?: (postId: number, count: number) => void;
  onCommentCountChange?: (postId: number, count: number) => void;
}

export function PostDetailModal({
  visible,
  post,
  liked = false,
  likeCount = 0,
  bookmarked = false,
  isFollowingAuthor = false,
  followLoading = false,
  cloningItinerary = false,
  currentUserId,
  onClose,
  onToggleLike = () => {},
  onPressLikers,
  onToggleBookmark = () => {},
  onToggleFollow,
  onShare = () => {},
  menuOptions = [],
  onViewItinerary = () => {},
  onCloneItinerary = () => {},
  onPressPlace,
  onPressAuthor,
  onSubmitReport,
  onLikeCountChange,
  onCommentCountChange,
}: PostDetailModalProps) {
  const insets = useSafeAreaInsets();
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [session, setSession] = useState<UserSession | null>(null);
  const [input, setInput] = useState('');
  const [replyTarget, setReplyTarget] = useState<{ id: number; name: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [androidKeyboardOverlap, setAndroidKeyboardOverlap] = useState(0);
  const bodyContainerRef = useRef<any>(null);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      const keyboardTop = e?.endCoordinates?.screenY;
      if (typeof keyboardTop === 'number' && bodyContainerRef.current?.measureInWindow) {
        bodyContainerRef.current.measureInWindow((_x: number, y: number, _w: number, h: number) => {
          setAndroidKeyboardOverlap(Math.max(0, y + h - keyboardTop));
        });
      }
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setAndroidKeyboardOverlap(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);
  const [reportVisible, setReportVisible] = useState(false);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const activePostId = useRef<number | null>(null);
  const commentsRequestVersion = useRef(0);
  const commentCountRef = useRef(0);
  const seenCommentEvents = useRef(new Set<number>());
  const seenDeleteEvents = useRef(new Set<number>());
  const onLikeCountChangeRef = useRef(onLikeCountChange);
  const onCountChangeRef = useRef(onCommentCountChange);
  useEffect(() => {
    onLikeCountChangeRef.current = onLikeCountChange;
  }, [onLikeCountChange]);
  useEffect(() => {
    onCountChangeRef.current = onCommentCountChange;
  }, [onCommentCountChange]);

  const images = useMemo(() => (post ? getPostImages(post) : []), [post]);
  const [commentCount, setCommentCount] = useState(0);
  const isOwner = !!post && (post.isOwner ?? (currentUserId != null && post.authorId === currentUserId));
  const isPrivate = (post?.visibility || 'PUBLIC').toUpperCase() === 'PRIVATE';
  const isFriends = (post?.visibility || 'PUBLIC').toUpperCase() === 'FRIENDS';

  const updateCommentCount = useCallback((postId: number, count: number) => {
    if (activePostId.current !== postId) return;
    const safeCount = Math.max(0, count);
    commentCountRef.current = safeCount;
    setCommentCount(safeCount);
    onCountChangeRef.current?.(postId, safeCount);
  }, []);

  const loadComments = useCallback(async (postId: number, showSpinner: boolean = true) => {
    const requestVersion = ++commentsRequestVersion.current;
    if (showSpinner) setLoadingComments(true);
    try {
      const list = await postApi.getComments(postId);
      if (activePostId.current !== postId || commentsRequestVersion.current !== requestVersion) return;
      const seenIds = new Set<number>();
      const normalized = (list || []).filter((comment) => {
        const id = Number(comment.id);
        if (!id || seenIds.has(id)) return false;
        seenIds.add(id);
        return true;
      }).map((comment) => ({
        ...comment,
        replies: (comment.replies || []).filter((reply) => {
          const id = Number(reply.id);
          if (!id || seenIds.has(id)) return false;
          seenIds.add(id);
          return true;
        }),
      }));
      setComments(normalized);
      const total = normalized.reduce((acc, c) => acc + 1 + (c.replies?.length || 0), 0);
      updateCommentCount(postId, total);
    } catch (err: any) {
      console.warn('Lỗi tải bình luận:', err?.message || err);
      if (showSpinner && activePostId.current === postId && commentsRequestVersion.current === requestVersion) setComments([]);
    } finally {
      if (showSpinner && activePostId.current === postId && commentsRequestVersion.current === requestVersion) setLoadingComments(false);
    }
  }, [updateCommentCount]);

  useEffect(() => {
    if (!visible || !post) {
      activePostId.current = null;
      commentsRequestVersion.current += 1;
      return;
    }
    const targetPostId = Number(post.id);
    activePostId.current = targetPostId;
    seenCommentEvents.current.clear();
    seenDeleteEvents.current.clear();
    setInput('');
    setReplyTarget(null);
    setLightboxIndex(null);
    setMenuVisible(false);
    setReportVisible(false);
    const initialCount = getPostCommentCount(post);
    commentCountRef.current = initialCount;
    setCommentCount(initialCount);
    loadComments(targetPostId);
    authStorage.getSession().then((currentSession) => {
      if (activePostId.current === targetPostId) setSession(currentSession);
    });
    return () => {
      if (activePostId.current === targetPostId) activePostId.current = null;
      commentsRequestVersion.current += 1;
    };
  }, [visible, post?.id, loadComments]);

  // Đăng ký nhận sự kiện bình luận & like thời gian thực khi modal bài viết đang mở
  useEffect(() => {
    if (!visible || !post?.id) return;
    const targetPostId = Number(post.id);

    const unsub = chatSocket.subscribeToCommunity((event) => {
      if (!event || Number(event.postId) !== targetPostId) return;

      if (event.type === 'LIKE_CHANGED' && Number.isFinite(Number(event.likeCount))) {
        onLikeCountChangeRef.current?.(targetPostId, Number(event.likeCount));
      }
      if (event.type === 'COMMENT_ADDED' || event.type === 'COMMENT_DELETED') {
        const eventCommentId = Number(event.commentId);
        if (event.type === 'COMMENT_ADDED' && eventCommentId) seenCommentEvents.current.add(eventCommentId);
        if (event.type === 'COMMENT_DELETED' && eventCommentId) seenDeleteEvents.current.add(eventCommentId);
        if (Number.isFinite(Number(event.commentCount))) {
          updateCommentCount(targetPostId, Number(event.commentCount));
        }
        loadComments(targetPostId, false);
      }
    });

    return () => unsub();
  }, [visible, post?.id, loadComments, updateCommentCount]);

  if (!visible || !post) return null;

  const canDelete = (comment: CommentItem) => {
    if (!session) return false;
    const mine = comment.authorId != null && session.id != null && comment.authorId === session.id;
    const admin = (session.role || '').toUpperCase().includes('ADMIN');
    return mine || admin || isOwner;
  };

  const handleOpenVideo = async () => {
    if (!post?.videoUrl) return;
    try {
      const can = await Linking.canOpenURL(post.videoUrl);
      if (can) {
        await Linking.openURL(post.videoUrl);
      } else {
        showToast({
          kind: 'info',
          title: 'Không thể mở video',
          message: 'Đường dẫn video không hợp lệ.',
        });
      }
    } catch {
      showToast({
        kind: 'error',
        title: 'Lỗi phát video',
        message: 'Không thể phát video này.',
      });
    }
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text) return;
    if (!session) {
      showToast({
        kind: 'info',
        title: 'Yêu cầu đăng nhập',
        message: 'Vui lòng đăng nhập ở tab "Tài khoản" để bình luận.',
      });
      return;
    }
    try {
      setSubmitting(true);
      const created = await postApi.addComment(post.id, text, replyTarget?.id);
      const enriched: CommentItem = {
        ...created,
        authorName: created?.authorName || session.fullName || 'Tôi',
        authorAvatar: created?.authorAvatar || session.avatarUrl,
        authorHandle: created?.authorHandle || session.handle,
        timeAgo: created?.timeAgo || 'Vừa xong',
        replies: created?.replies || [],
      };

      if (replyTarget) {
        setComments((prev) =>
          prev.map((c) =>
            c.id === replyTarget.id
              ? { ...c, replies: (c.replies || []).some((reply) => reply.id === enriched.id)
                ? c.replies
                : [...(c.replies || []), enriched] }
              : c
          )
        );
      } else {
        setComments((prev) => prev.some((comment) => comment.id === enriched.id) ? prev : [...prev, enriched]);
      }
      if (!seenCommentEvents.current.has(Number(enriched.id))) {
        updateCommentCount(post.id, commentCountRef.current + 1);
      }
      setInput('');
      setReplyTarget(null);
    } catch (err: any) {
      showToast({
        kind: 'error',
        title: 'Gửi bình luận thất bại',
        message: err?.response?.data?.message || err?.message || 'Không thể gửi bình luận.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (comment: CommentItem, parentId?: number) => {
    const confirmed = await confirmDialog({
      title: 'Xóa bình luận?',
      message: 'Bình luận này sẽ bị gỡ khỏi bài viết.',
      confirmText: 'Xóa',
      destructive: true,
    });
    if (!confirmed) return;

    try {
      await postApi.deleteComment(post.id, comment.id);
      if (parentId != null) {
        setComments((prev) =>
          prev.map((c) =>
            c.id === parentId ? { ...c, replies: (c.replies || []).filter((r) => r.id !== comment.id) } : c
          )
        );
      } else {
        setComments((prev) => prev.filter((c) => c.id !== comment.id));
      }
      if (!seenDeleteEvents.current.has(Number(comment.id))) {
        updateCommentCount(post.id, commentCountRef.current - 1);
      }
    } catch (err: any) {
      showToast({
        kind: 'error',
        title: 'Xóa bình luận thất bại',
        message: err?.response?.data?.message || 'Không thể xóa bình luận này.',
      });
    }
  };

  const renderAvatar = (uri?: string) => (
    <Image source={{ uri: uri || FALLBACK_AVATAR }} style={styles.commentAvatar} />
  );

  const renderCommentBody = (comment: CommentItem, isReply: boolean, parentId?: number) => {
    const commentAuthorId = comment.authorId || (comment as any).userId;
    return (
      <View style={[styles.commentItem, isReply && styles.replyItem]}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => commentAuthorId && onPressAuthor?.(commentAuthorId)}
          disabled={!commentAuthorId || !onPressAuthor}>
          {renderAvatar(comment.authorAvatar || comment.userAvatar)}
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <View style={styles.commentHead}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => commentAuthorId && onPressAuthor?.(commentAuthorId)}
              disabled={!commentAuthorId || !onPressAuthor}
              style={{ flexShrink: 1 }}>
              <Text style={styles.commentAuthor} numberOfLines={1}>
                {comment.authorName || comment.userName || 'Thành viên Wayfare'}
                {comment.replyToUserName ? (
                  <Text style={styles.replyTo}> → {comment.replyToUserName}</Text>
                ) : null}
              </Text>
            </TouchableOpacity>
            <Text style={styles.commentTime}>{comment.timeAgo || 'Vừa xong'}</Text>
          </View>
        <Text style={styles.commentText}>{comment.content}</Text>
        <View style={styles.commentActions}>
          {!post.commentLocked ? (
            <TouchableOpacity
              onPress={() =>
                setReplyTarget({
                  id: parentId ?? comment.id,
                  name: comment.authorName || comment.userName || 'thành viên',
                })
              }>
              <Text style={styles.commentActionText}>Trả lời</Text>
            </TouchableOpacity>
          ) : null}
          {canDelete(comment) ? (
            <TouchableOpacity onPress={() => handleDelete(comment, parentId)}>
              <Text style={[styles.commentActionText, { color: '#E11D48' }]}>Xóa</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </View>
  );
};

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.sheet} edges={['top']}>
        {/* Header */}
        <View style={styles.header}>
            <TouchableOpacity style={styles.headerBtn} onPress={onClose} accessibilityLabel="Đóng">
              <FontAwesome name="angle-left" size={20} color={WF_PAPER.inkPrimary} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Bài viết cộng đồng</Text>
            <TouchableOpacity
              style={styles.headerBtn}
              onPress={() => setMenuVisible(true)}
              accessibilityLabel="Tùy chọn">
              <FontAwesome name="ellipsis-h" size={18} color={WF_PAPER.inkSecondary} />
            </TouchableOpacity>
          </View>

          <KeyboardAvoidingView
            ref={bodyContainerRef as any}
            style={[
              { flex: 1 },
              Platform.OS === 'android' && androidKeyboardOverlap > 0 && {
                paddingBottom: androidKeyboardOverlap,
              },
            ]}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
              {/* Author */}
              <View style={styles.authorRow}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => post.authorId && onPressAuthor?.(post.authorId)}
                  disabled={!post.authorId || !onPressAuthor}
                  style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
                  <Image source={{ uri: post.authorAvatar || FALLBACK_AVATAR }} style={styles.authorAvatar} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.nameRow}>
                      <Text style={styles.authorName} numberOfLines={1}>
                        {post.authorName || 'Thành viên Wayfare'}
                      </Text>
                      <View style={styles.tierPill}>
                        <Text style={styles.tierPillText}>{getTierLabel(post.authorTier)}</Text>
                      </View>
                    </View>
                    <View style={styles.metaRow}>
                      <Text style={styles.metaText}>{post.timeAgo || 'Vừa xong'}</Text>
                      {post.locationTag || post.locationName ? (
                        <>
                          <Text style={styles.metaDot}>·</Text>
                          <TouchableOpacity
                            activeOpacity={0.7}
                            onPress={() => {
                              const placeId = post.placeId || post.sharedPost?.placeId;
                              if (placeId && onPressPlace) {
                                onClose();
                                onPressPlace(placeId);
                              }
                            }}
                            disabled={!(post.placeId || post.sharedPost?.placeId) || !onPressPlace}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 1 }}>
                            <FontAwesome name="map-marker" size={10} color={WF_PAPER.clay} />
                            <Text
                              style={[
                                styles.metaText,
                                (post.placeId || post.sharedPost?.placeId) ? { color: WF_PAPER.clay, fontWeight: '600' } : undefined
                              ]}
                              numberOfLines={1}>
                              {post.locationTag || post.locationName}
                            </Text>
                          </TouchableOpacity>
                        </>
                      ) : null}
                      <View
                        style={[
                          styles.visibilityPill,
                          isPrivate && styles.visibilityPillPrivate,
                          isFriends && styles.visibilityPillFriends,
                        ]}>
                        <FontAwesome
                          name={isPrivate ? 'lock' : isFriends ? 'users' : 'globe'}
                          size={9}
                          color={isPrivate ? '#B45309' : isFriends ? '#0284C7' : WF_PAPER.clay}
                        />
                        <Text
                          style={[
                            styles.visibilityText,
                            isPrivate && { color: '#B45309' },
                            isFriends && { color: '#0284C7' },
                          ]}>
                          {isPrivate ? 'Chỉ mình tôi' : isFriends ? 'Bạn bè' : 'Công khai'}
                        </Text>
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
                {!isOwner && onToggleFollow ? (
                  <TouchableOpacity
                    style={[styles.followBtn, isFollowingAuthor && styles.followBtnActive]}
                    onPress={onToggleFollow}
                    disabled={followLoading}>
                    <Text style={[styles.followText, isFollowingAuthor && styles.followTextActive]}>
                      {isFollowingAuthor ? 'Đang theo dõi' : 'Theo dõi'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {post.category ? (
                <View style={styles.categoryPill}>
                  <Text style={styles.categoryPillText}>{post.category}</Text>
                </View>
              ) : null}

              {post.title ? <Text style={styles.title}>{post.title}</Text> : null}
              <RichPostText content={post.content} style={styles.content} />

              {post.sharedPost ? (
                <View style={styles.sharedBox}>
                  <View style={styles.sharedHeader}>
                    <Image
                      source={{ uri: post.sharedPost.authorAvatar || FALLBACK_AVATAR }}
                      style={styles.sharedAvatar}
                    />
                    <Text style={styles.sharedAuthor}>
                      {post.sharedPost.authorName || 'Thành viên Wayfare'}
                    </Text>
                  </View>
                  {post.sharedPost.title ? (
                    <Text style={styles.sharedTitle}>{post.sharedPost.title}</Text>
                  ) : null}
                  <RichPostText
                    content={post.sharedPost.content}
                    style={styles.sharedContent}
                    numberOfLines={4}
                  />
                </View>
              ) : null}

              {images.length > 0 || post.videoUrl ? (
                <View style={styles.mediaWrap}>
                  <PostMedia
                    images={images}
                    videoUrl={post.videoUrl}
                    onPressImage={(index) => setLightboxIndex(index)}
                    onPressVideo={handleOpenVideo}
                  />
                </View>
              ) : null}

              {post.itineraryId || post.sharedPost?.itineraryId ? (
                <ItineraryAttachCard
                  post={post}
                  canClone={!isOwner}
                  cloning={cloningItinerary}
                  onView={onViewItinerary}
                  onClone={onCloneItinerary}
                />
              ) : null}

              {/* Đã ẩn phần địa điểm dưới theo yêu cầu UI tối giản (bấm vào location trên header để xem) */}

              {/* Action bar */}
              <View style={styles.actionBar}>
                <View style={styles.action}>
                  <TouchableOpacity
                    onPress={onToggleLike}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 3 }}
                  >
                    <FontAwesome
                      name={liked ? 'heart' : 'heart-o'}
                      size={18}
                      color={liked ? '#EF4444' : WF_PAPER.inkMuted}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={onPressLikers || onToggleLike}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 3, right: 8 }}
                  >
                    <Text style={[styles.actionText, liked && { color: '#EF4444' }]}>
                      {likeCount} Thích
                    </Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity style={styles.action} onPress={onShare} activeOpacity={0.7}>
                  <FontAwesome name="share-alt" size={17} color={WF_PAPER.inkMuted} />
                  <Text style={styles.actionText}>Chia sẻ</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.action} onPress={onToggleBookmark} activeOpacity={0.7}>
                  <FontAwesome
                    name={bookmarked ? 'bookmark' : 'bookmark-o'}
                    size={18}
                    color={bookmarked ? WF_PAPER.clay : WF_PAPER.inkMuted}
                  />
                  <Text style={styles.actionText}>{bookmarked ? 'Đã lưu' : 'Lưu'}</Text>
                </TouchableOpacity>
              </View>

              {/* Comments */}
              <View style={styles.commentsHeader}>
                <FontAwesome name="comments-o" size={15} color={WF_PAPER.inkSecondary} />
                <Text style={styles.commentsTitle}>Bình luận ({commentCount})</Text>
              </View>

              {loadingComments ? (
                <View style={styles.commentsLoading}>
                  <ActivityIndicator color={WF_PAPER.clay} />
                  <Text style={styles.commentsLoadingText}>Đang tải bình luận...</Text>
                </View>
              ) : comments.length === 0 ? (
                <View style={styles.commentsEmpty}>
                  <FontAwesome name="comments-o" size={32} color={WF_PAPER.inkMuted} />
                  <Text style={styles.commentsEmptyTitle}>Chưa có bình luận nào</Text>
                  <Text style={styles.commentsEmptySub}>Hãy là người đầu tiên chia sẻ cảm nghĩ! 🌟</Text>
                </View>
              ) : (
                comments.map((comment) => (
                  <View key={comment.id}>
                    {renderCommentBody(comment, false)}
                    {(comment.replies || []).map((reply) => (
                      <View key={reply.id}>{renderCommentBody(reply, true, comment.id)}</View>
                    ))}
                  </View>
                ))
              )}
            </ScrollView>

            {/* Comment input or Locked Notice */}
            {post.commentLocked ? (
              <View style={[styles.lockedBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
                <FontAwesome name="lock" size={14} color="#B45309" />
                <Text style={styles.lockedText}>
                  Tác giả đã tắt tính năng bình luận cho bài viết này.
                </Text>
              </View>
            ) : (
              <View style={[styles.inputBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
                {replyTarget ? (
                  <View style={styles.replyHint}>
                    <Text style={styles.replyHintText} numberOfLines={1}>
                      Đang trả lời {replyTarget.name}
                    </Text>
                    <TouchableOpacity onPress={() => setReplyTarget(null)}>
                      <FontAwesome name="times" size={13} color={WF_PAPER.inkMuted} />
                    </TouchableOpacity>
                  </View>
                ) : null}
                <View style={styles.inputRow}>
                  <TextInput
                    style={styles.input}
                    placeholder={session ? 'Viết bình luận...' : 'Đăng nhập để bình luận'}
                    placeholderTextColor={WF_PAPER.inkMuted}
                    value={input}
                    onChangeText={setInput}
                    multiline
                    editable={!!session}
                  />
                  <TouchableOpacity
                    style={[styles.sendBtn, (!input.trim() || submitting) && { opacity: 0.5 }]}
                    onPress={handleSend}
                    disabled={!input.trim() || submitting}>
                    {submitting ? (
                      <ActivityIndicator size="small" color={WF_PAPER.card} />
                    ) : (
                      <FontAwesome name="paper-plane" size={14} color={WF_PAPER.card} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </KeyboardAvoidingView>

        <ImageLightbox
          visible={lightboxIndex != null}
          images={images}
          initialIndex={lightboxIndex ?? 0}
          authorName={post.authorName}
          onClose={() => setLightboxIndex(null)}
        />

        <ActionSheet
          visible={menuVisible}
          title="Tùy chọn bài viết"
          options={menuOptions.map((option) =>
            option.key === 'report' ? { ...option, onPress: () => setReportVisible(true) } : option
          )}
          onClose={() => setMenuVisible(false)}
        />

        <UniversalReportModal
          visible={reportVisible}
          targetType="POST"
          targetId={post.id}
          targetTitle={post.title || post.content?.slice(0, 60)}
          onClose={() => setReportVisible(false)}
        />

        {/* Thông báo & hộp xác nhận trong chính modal bài viết */}
        <ConfirmHost enabled={visible} />
        <ToastHost enabled={visible} />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(30, 26, 21, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    flex: 1,
    backgroundColor: WF_PAPER.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: WF_PAPER.card,
    borderBottomWidth: 1,
    borderBottomColor: WF_PAPER.cardBorder,
  },
  headerBtn: {
    width: 40,
    height: 36,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '800',
    color: WF_PAPER.inkPrimary,
    fontFamily: SERIF_FONT,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 20,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  authorAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    borderColor: WF_PAPER.card,
    backgroundColor: WF_PAPER.cardBorder,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  authorName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: WF_PAPER.inkPrimary,
    fontFamily: SERIF_FONT,
    flexShrink: 1,
  },
  tierPill: {
    backgroundColor: WF_PAPER.pillBg,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  tierPillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#B45309',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 3,
  },
  metaText: {
    fontSize: 11,
    color: WF_PAPER.inkMuted,
    maxWidth: 160,
  },
  metaDot: {
    fontSize: 11,
    color: WF_PAPER.inkMuted,
  },
  visibilityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: WF_PAPER.clayLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 2,
  },
  visibilityPillPrivate: {
    backgroundColor: WF_PAPER.pillBg,
  },
  visibilityPillFriends: {
    backgroundColor: '#E0F2FE',
  },
  visibilityText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: WF_PAPER.clay,
  },
  followBtn: {
    borderWidth: 1,
    borderColor: WF_PAPER.clay,
    borderRadius: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  followBtnActive: {
    backgroundColor: WF_PAPER.clayLight,
    borderColor: WF_PAPER.clayLight,
  },
  followText: {
    fontSize: 11,
    fontWeight: '800',
    color: WF_PAPER.clay,
  },
  followTextActive: {
    color: WF_PAPER.clayDark,
  },
  categoryPill: {
    alignSelf: 'flex-start',
    backgroundColor: WF_PAPER.clayLight,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 4,
    marginBottom: 8,
  },
  categoryPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: WF_PAPER.clay,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: WF_PAPER.inkPrimary,
    lineHeight: 25,
    fontFamily: SERIF_FONT,
    marginBottom: 6,
  },
  content: {
    fontSize: 14,
    lineHeight: 22,
    color: WF_PAPER.inkSecondary,
    marginBottom: 12,
  },
  sharedBox: {
    padding: 12,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: WF_PAPER.cardBorder,
    backgroundColor: WF_PAPER.card,
    marginBottom: 12,
  },
  sharedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  sharedAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: WF_PAPER.cardBorder,
  },
  sharedAuthor: {
    fontSize: 12.5,
    fontWeight: '700',
    color: WF_PAPER.inkSecondary,
  },
  sharedTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: WF_PAPER.inkPrimary,
    marginBottom: 3,
  },
  sharedContent: {
    fontSize: 12.5,
    lineHeight: 18,
    color: WF_PAPER.inkSecondary,
  },
  mediaWrap: {
    marginBottom: 12,
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: WF_PAPER.cardBorder,
    backgroundColor: WF_PAPER.card,
    borderRadius: 4,
    marginBottom: 14,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: WF_PAPER.inkSecondary,
  },
  commentsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 12,
  },
  commentsTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: WF_PAPER.inkPrimary,
    fontFamily: SERIF_FONT,
  },
  commentsLoading: {
    alignItems: 'center',
    paddingVertical: 26,
  },
  commentsLoadingText: {
    marginTop: 8,
    fontSize: 12,
    color: WF_PAPER.inkMuted,
  },
  commentsEmpty: {
    alignItems: 'center',
    paddingVertical: 26,
  },
  commentsEmptyTitle: {
    marginTop: 8,
    fontSize: 13.5,
    fontWeight: '700',
    color: WF_PAPER.inkSecondary,
  },
  commentsEmptySub: {
    marginTop: 3,
    fontSize: 11.5,
    color: WF_PAPER.inkMuted,
  },
  commentItem: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  replyItem: {
    marginLeft: 34,
    backgroundColor: WF_PAPER.card,
    borderRadius: 5,
    padding: 9,
    borderWidth: 1,
    borderColor: WF_PAPER.pillBg,
  },
  commentAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: WF_PAPER.cardBorder,
  },
  commentHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  commentAuthor: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '800',
    color: WF_PAPER.inkPrimary,
  },
  replyTo: {
    fontSize: 11.5,
    fontWeight: '600',
    color: WF_PAPER.clay,
  },
  commentTime: {
    fontSize: 10,
    color: WF_PAPER.inkMuted,
  },
  commentText: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 19,
    color: WF_PAPER.inkSecondary,
  },
  commentActions: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 5,
  },
  commentActionText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: WF_PAPER.inkMuted,
  },
  inputBar: {
    backgroundColor: WF_PAPER.card,
    borderTopWidth: 1,
    borderTopColor: WF_PAPER.cardBorder,
    paddingHorizontal: 12,
    paddingTop: 9,
  },
  replyHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: WF_PAPER.bg,
    borderRadius: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginBottom: 7,
  },
  replyHintText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: WF_PAPER.clayDark,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  input: {
    flex: 1,
    maxHeight: 96,
    minHeight: 42,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    fontSize: 14,
    color: WF_PAPER.inkPrimary,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FF5722',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FF5722',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 3,
  },
  lockedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(15, 23, 42, 0.08)',
    backgroundColor: '#FEF3C7',
  },
  lockedText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#92400E',
    flex: 1,
  },
});
