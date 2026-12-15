"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import styles from "@/app/page.module.css";
import CreatePost from "@/app/components/CreatePost";
import PostItem from "@/app/components/PostItem";
import { PostResponse } from "@/types/database";
import postService from "@/services/post.service";
import friendshipsService, { FriendItem, SuggestionItem } from "@/services/friendships.service";
import { useSocket } from "@/context/SocketContext";
import { useRouter } from "next/navigation";
import getImageUrl from "@/util/getImageUrl";
import { formatLastSeen } from "@/util/formatLastSeen";
import { toast } from "react-toastify";

const PAGE_SIZE = 10;

export default function Feed() {
  const [posts, setPosts] = useState<PostResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [showAllOnline, setShowAllOnline] = useState(false);
  const [showAllSuggestions, setShowAllSuggestions] = useState(false);
  const [sendingIds, setSendingIds] = useState<Set<number>>(new Set());
  const { userStatuses } = useSocket();
  const navigate = useRouter();
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const loadPage = useCallback(async (pageNum: number) => {
    const result = await Promise.all([
      postService.getFeedPosts(pageNum, PAGE_SIZE),
      ...(pageNum === 1
        ? [friendshipsService.getFriends(), friendshipsService.getSuggestions()]
        : []),
    ] as const);

    const feedData = result[0];

    if (pageNum === 1) {
      const [, frs, sugs] = result as [typeof feedData, FriendItem[], SuggestionItem[]];
      setFriends(frs || []);
      setSuggestions(sugs || []);
      setPosts(feedData.posts);
    } else {
      setPosts((prev) => [...prev, ...feedData.posts]);
    }

    setHasMore(feedData.hasMore);
    setPage(pageNum);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        await loadPage(1);
      } catch (error) {
        console.error("Error loading data:", error);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [loadPage]);

  const loadMorePosts = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      await loadPage(page + 1);
    } catch (error) {
      console.error("Error loading more posts:", error);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page, loadPage]);

  useEffect(() => {
    if (!hasMore || isLoading) return;

    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMorePosts();
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, isLoading, loadMorePosts]);

  const handlePostCreated = (newPost: PostResponse) => {
    setPosts((prev) => [newPost, ...prev]);
  };

  const handlePostDeleted = (postId: number) => {
    setPosts((prev) => prev.filter((post) => post.id !== postId));
  };

  const handlePostUpdated = (updatedPost: PostResponse) => {
    setPosts((prev) =>
      prev.map((post) => (post.id === updatedPost.id ? { ...post, ...updatedPost } : post))
    );
  };

  const onlineFriends = friends.filter((f) => {
    if (userStatuses[f.friendId]) return true;
    if (f.user.lastSeen) {
      const diffMs = Date.now() - new Date(f.user.lastSeen).getTime();
      return diffMs < 3600000;
    }
    return false;
  });

  const handleSendRequest = async (userId: number) => {
    setSendingIds((prev) => new Set(prev).add(userId));
    try {
      await friendshipsService.sendRequest(userId);
      toast.success("Đã gửi lời mời");
      setSuggestions((prev) => prev.filter((s) => s.id !== userId));
    } catch (error: any) {
      toast.error(error?.message || "Không thể gửi lời mời");
    } finally {
      setSendingIds((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
    }
  };

  const displayedOnline = showAllOnline ? onlineFriends : onlineFriends.slice(0, 5);
  const displayedSuggestions = showAllSuggestions ? suggestions : suggestions.slice(0, 5);

  return (
    <div className={styles.feedContainer}>
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-lg-3 d-none d-lg-block">
            <div className={styles.sidebar}>
              <div className={styles.sidebarCard}>
                <div className={styles.sidebarTitle}>Gợi ý kết bạn</div>
                {suggestions.length === 0 ? (
                  <div className={styles.emptyState}>Không có gợi ý</div>
                ) : (
                  <>
                    {displayedSuggestions.map((s) => (
                      <div key={s.id} className={styles.sidebarFriend} onClick={() => navigate.push(`/profile/${s.id}`)}>
                        <img
                          className={styles.sidebarFriendAvatar}
                          src={getImageUrl(s.avatarUrl || "")}
                          alt={s.fullName}
                        />
                        <div className="flex-grow-1" style={{ minWidth: 0 }}>
                          <div className={styles.sidebarFriendName}>{s.fullName}</div>
                          <div className={styles.sidebarFriendStatus}>
                            <i className="bi bi-people me-1"></i>{s.mutualCount} bạn chung
                          </div>
                        </div>
                        <button
                          className={`btn btn-outline-primary ${styles.suggestionBtn}`}
                          onClick={(e) => { e.stopPropagation(); handleSendRequest(s.id); }}
                          disabled={sendingIds.has(s.id)}
                        >
                          {sendingIds.has(s.id) ? (
                            <span className="spinner-border spinner-border-sm" />
                          ) : (
                            <i className="bi bi-person-plus"></i>
                          )}
                        </button>
                      </div>
                    ))}
                    {suggestions.length > 5 && (
                      <button className={styles.sidebarSeeMore} onClick={() => setShowAllSuggestions(!showAllSuggestions)}>
                        {showAllSuggestions ? "Thu gọn" : `Xem thêm (${suggestions.length - 5})`}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="col-12 col-lg-6">
            <CreatePost onPostCreated={handlePostCreated} />

            {isLoading && (
              <div className="text-center py-4">
                <div className="spinner-border text-primary" role="status" />
              </div>
            )}

            {!isLoading && posts.length === 0 && (
              <div className="text-center py-5 text-secondary">
                <i className="bi bi-newspaper fs-1"></i>
                <p className="mt-2">Chưa có bài viết nào</p>
              </div>
            )}

            {posts.map((postData: PostResponse) => (
              <PostItem
                key={postData.id}
                postData={postData}
                onPostDeleted={handlePostDeleted}
                onPostUpdated={handlePostUpdated}
              />
            ))}

            {loadingMore && (
              <div className="text-center py-4">
                <div className="spinner-border text-primary" role="status" />
              </div>
            )}

            {hasMore && !loadingMore && <div ref={sentinelRef} style={{ height: 1 }} />}

            {!hasMore && posts.length > 0 && (
              <div className="text-center py-4 text-muted">
                <i className="bi bi-check-lg me-1"></i>Đã xem toàn bộ bài viết
              </div>
            )}
          </div>

          <div className="col-lg-3 d-none d-lg-block">
            <div className={styles.sidebar}>
              <div className={styles.sidebarCard}>
                <div className={styles.sidebarTitle}>Đang hoạt động</div>
                {onlineFriends.length === 0 ? (
                  <div className={styles.emptyState}>Chưa có ai online</div>
                ) : (
                  <>
                    {displayedOnline.map((f) => {
                      const isOnlineNow = userStatuses[f.friendId] ?? f.user.isOnline ?? false;
                      const statusText = isOnlineNow ? "Đang hoạt động" : `Hoạt động ${formatLastSeen(f.user.lastSeen)}`;
                      return (
                        <div
                          key={f.friendId}
                          className={styles.sidebarFriend}
                          onClick={() => navigate.push(`/profile/${f.friendId}`)}
                        >
                          <div style={{ position: "relative" }}>
                            <img
                              className={styles.sidebarFriendAvatar}
                              src={getImageUrl(f.user.avatarUrl || "")}
                              alt={f.user.fullName}
                            />
                            <span style={{
                              position: "absolute", bottom: 0, right: 0,
                              width: 10, height: 10, borderRadius: "50%",
                              backgroundColor: isOnlineNow ? "#31a24c" : "#adb5bd",
                              border: "2px solid #fff",
                            }} />
                          </div>
                          <div className="flex-grow-1" style={{ minWidth: 0 }}>
                            <div className={styles.sidebarFriendName}>{f.user.fullName}</div>
                            <div className={styles.sidebarFriendStatus}>{statusText}</div>
                          </div>
                        </div>
                      );
                    })}
                    {onlineFriends.length > 5 && (
                      <button className={styles.sidebarSeeMore} onClick={() => setShowAllOnline(!showAllOnline)}>
                        {showAllOnline ? "Thu gọn" : `Xem thêm (${onlineFriends.length - 5})`}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
