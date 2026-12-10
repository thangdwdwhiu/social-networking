"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import postService, { LikerUser } from "@/services/post.service";
import getImageUrl from "@/util/getImageUrl";
import { POST_REACTIONS } from "@/util/postReactions";

interface LikersModalProps {
  postId: number;
  totalLikes: number;
  onClose: () => void;
}

const PAGE_SIZE = 20;

export default function LikersModal({ postId, totalLikes, onClose }: LikersModalProps) {
  const router = useRouter();
  const [likers, setLikers] = useState<LikerUser[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const loadPage = useCallback(async (p: number) => {
    setLoading(true);
    try {
      const data = await postService.getPostLikers(postId, p, PAGE_SIZE);
      setLikers((prev) => (p === 1 ? data.likers : [...prev, ...data.likers]));
      setHasMore(data.hasMore);
    } catch {
      // ignore
    } finally {
      setLoading(false);
      setInitialLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    loadPage(1);
  }, [loadPage]);

  useEffect(() => {
    if (!hasMore || loading) return;
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setPage((prev) => prev + 1);
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading]);

  useEffect(() => {
    if (page > 1) {
      loadPage(page);
    }
  }, [page, loadPage]);

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        backgroundColor: "rgba(0, 0, 0, 0.5)",
        zIndex: 1060,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: "#fff",
          borderRadius: 12,
          width: 420,
          maxWidth: "calc(100vw - 32px)",
          maxHeight: "calc(100vh - 100px)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxShadow: "0 4px 24px rgba(0,0,0,0.2)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "16px 20px",
            borderBottom: "1px solid #e5e5e5",
            flexShrink: 0,
          }}
        >
          <h5 style={{ margin: 0, fontWeight: 600, fontSize: 18 }}>
            Cảm xúc ({totalLikes})
          </h5>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              fontSize: 22,
              cursor: "pointer",
              color: "#666",
              padding: "0 4px",
              lineHeight: 1,
            }}
          >
            <i className="bi bi-x"></i>
          </button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
          {initialLoading ? (
            <div style={{ textAlign: "center", padding: "40px 0", color: "#999" }}>
              <div className="spinner-border spinner-border-sm" role="status">
                <span className="visually-hidden">Đang tải...</span>
              </div>
            </div>
          ) : likers.length === 0 ? (
            <div style={{ textAlign: "center", padding: "40px 0", color: "#999" }}>
              Chưa có cảm xúc nào
            </div>
          ) : (
            likers.map((liker) => (
              <div
                key={liker.userId}
                onClick={() => {
                  onClose();
                  router.push(`/profile/${liker.userId}`);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 20px",
                  cursor: "pointer",
                  transition: "background 0.15s",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#f5f5f5")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <img
                  src={liker.avatarUrl ? getImageUrl(liker.avatarUrl) : "/avatar.jpg"}
                  alt=""
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: "50%",
                    objectFit: "cover",
                    flexShrink: 0,
                  }}
                />
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: 14,
                      color: "#222",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {liker.fullName}
                  </div>
                </div>
                <span className="ms-auto" title={POST_REACTIONS[liker.reaction ?? "LIKE"].label}>
                  {POST_REACTIONS[liker.reaction ?? "LIKE"].emoji}
                </span>
              </div>
            ))
          )}

          {loading && !initialLoading && (
            <div style={{ textAlign: "center", padding: "16px 0", color: "#999" }}>
              <div className="spinner-border spinner-border-sm" role="status">
                <span className="visually-hidden">Đang tải...</span>
              </div>
            </div>
          )}

          <div ref={sentinelRef} style={{ height: 1 }} />
        </div>
      </div>
    </div>
  );
}
