"use client";

import EmojiPicker from "@/components/EmojiPicker";
import React, { useState, useRef } from "react";
import styles from "@/app/page.module.css";
import { PostResponse } from "@/types/database";
import getImageUrl from "@/util/getImageUrl";
import { formatDateToVietnam } from "@/util/formatDate";
import { POST_REACTIONS } from "@/util/postReactions";
import type { PostReaction } from "@/types/database";
import PostReactionButton from "./PostReactionButton";
import { toast } from "react-toastify";
import postService from "@/services/post.service";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { playLikeSound, playUnlikeSound, playCommentSound } from "@/util/sounds";
import LikersModal from "./LikersModal";

interface PostItemProps {
  postData: PostResponse;
  onPostDeleted?: (postId: number) => void;
  onPostUpdated?: (postId: number, content: string) => void;
}

type CommentItem = PostResponse["comments"][number];

const getErrorMessage = (error: unknown, fallback: string) => {
  return error instanceof Error ? error.message : fallback;
};

const getCreatedComment = (data: unknown): CommentItem | null => {
  if (!data || typeof data !== "object") return null;

  const response = data as Partial<CommentItem> & { comment?: CommentItem };

  if (response.comment) return response.comment;
  if (typeof response.id === "number" && typeof response.content === "string" && response.author) {
    return response as CommentItem;
  }

  return null;
};

const formatDuration = (seconds: number): string => {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
};

export default function PostItem({
  postData,
  onPostDeleted,
  onPostUpdated,
}: PostItemProps) {
  const { currentUser } = useAuth();
  const navigate = useRouter();

  const [content, setContent] = useState(postData.content);
  const [editingContent, setEditingContent] = useState(postData.content);
  const [likes, setLikes] = useState<PostResponse["likes"]>(postData.likes);
  const [comments, setComments] = useState<CommentItem[]>(postData.comments);
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [commentImage, setCommentImage] = useState<File | null>(null);
  const [sendingComment, setSendingComment] = useState(false);
  const commentSendingRef = useRef(false);
  const commentFileRef = useRef<HTMLInputElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isDeletingPost, setIsDeletingPost] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<number | null>(null);
  const [isPostDeleted, setIsPostDeleted] = useState(false);
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const [showLikers, setShowLikers] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [processingLike, setProcessingLike] = useState(false);
  const processingLikeRef = useRef(false);

  const isOwnPost = currentUser?.id === postData.author.id;
  const ownLike = currentUser ? likes.find((like) => like.userId === currentUser.id) : undefined;
  const activeReaction = ownLike ? POST_REACTIONS[ownLike.reaction ?? "LIKE"] : null;
  const reactionTypes = Array.from(new Set(likes.map((like) => like.reaction ?? "LIKE")));
  const timeString = formatDateToVietnam(postData.createdAt);

  const handleReaction = async (reaction: PostReaction | null) => {
    if (!currentUser || processingLikeRef.current) return;
    processingLikeRef.current = true;
    setProcessingLike(true);

    try {
      if (reaction) {
        await postService.react(postData.id, reaction);
        playLikeSound();
      } else {
        await postService.unlike(postData.id);
        playUnlikeSound();
      }
      setLikes((previous) => {
        const others = previous.filter((like) => like.userId !== currentUser.id);
        return reaction ? [...others, { userId: currentUser.id, reaction }] : others;
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Không thể cập nhật cảm xúc"));
    } finally {
      processingLikeRef.current = false;
      setProcessingLike(false);
    }
  };

  const handleComment = async (event: React.FormEvent) => {
    event.preventDefault();

    const nextCommentText = commentText.trim();
    if ((!nextCommentText && !commentImage) || !currentUser || commentSendingRef.current) return;
    commentSendingRef.current = true; setSendingComment(true);

    const optimisticComment: CommentItem = {
      id: Date.now(),
      content: nextCommentText,
      createdAt: new Date().toISOString(),
      author: {
        id: currentUser.id,
        fullName: currentUser.fullName,
        avatarUrl: currentUser.avatarUrl,
      },
    };

    try {
      const response = await postService.comment(nextCommentText, postData.id, commentImage);
      setComments((prev) => [...prev, getCreatedComment(response) ?? optimisticComment]);
      setCommentText(""); setCommentImage(null); if(commentFileRef.current)commentFileRef.current.value="";
      playCommentSound();
    } catch (error) {
      toast.error(getErrorMessage(error, "Có lỗi xảy ra khi bình luận"));
      console.log(error);
    } finally { commentSendingRef.current=false; setSendingComment(false); }
  };

  const handleStartEdit = () => {
    setEditingContent(content);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setEditingContent(content);
    setIsEditing(false);
  };

  const handleSaveEdit = async (event: React.FormEvent) => {
    event.preventDefault();

    const nextContent = editingContent.trim();
    if (!nextContent) {
      toast.error("Nội dung bài viết không được để trống");
      return;
    }

    if (nextContent === content) {
      setIsEditing(false);
      return;
    }

    setIsSavingEdit(true);

    try {
      const response = await postService.editPostContent(postData.id, nextContent);
      setContent(response.content);
      setEditingContent(response.content);
      setIsEditing(false);
      onPostUpdated?.(postData.id, response.content);
      toast.success("Đã cập nhật bài viết");
    } catch (error) {
      toast.error(getErrorMessage(error, "Có lỗi xảy ra khi chỉnh sửa bài viết"));
      console.log(error);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeletePost = async () => {
    if (!window.confirm("Bạn có chắc muốn xóa bài viết này không?")) return;

    setIsDeletingPost(true);

    try {
      await postService.deletePost(postData.id);
      setIsPostDeleted(true);
      onPostDeleted?.(postData.id);
      toast.success("Đã xóa bài viết");
    } catch (error) {
      toast.error(getErrorMessage(error, "Có lỗi xảy ra khi xóa bài viết"));
      console.log(error);
    } finally {
      setIsDeletingPost(false);
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    if (!window.confirm("Bạn có chắc muốn xóa bình luận này không?")) return;

    setDeletingCommentId(commentId);

    try {
      await postService.deleteComment(postData.id, commentId);
      setComments((prev) => prev.filter((comment) => comment.id !== commentId));
      toast.success("Đã xóa bình luận");
    } catch (error) {
      toast.error(getErrorMessage(error, "Có lỗi xảy ra khi xóa bình luận"));
      console.log(error);
    } finally {
      setDeletingCommentId(null);
    }
  };

  if (isPostDeleted) return null;

  return (
    <div className={styles.postCard}>
      <div className="d-flex align-items-start justify-content-between gap-2 flex-wrap mb-3">
        <div className="d-flex align-items-center">
          <img
            onClick={() => navigate.push(`/profile/${postData.author.id}`)}
            src={
              postData.author.avatarUrl
                ? getImageUrl(postData.author.avatarUrl)
                : "/avatar.jpg"
            }
            alt="Avatar"
            className={`${styles.avatar} me-2`}
            style={{ cursor: "pointer" }}
          />
          <div>
            <h6
              className="mb-0 fw-bold"
              style={{ cursor: "pointer" }}
              onClick={() => navigate.push(`/profile/${postData.author.id}`)}
            >
              {postData.author.fullName}
            </h6>
            <small className="text-muted">{timeString}</small>
          </div>
        </div>

        {isOwnPost && (
          <div className={styles.postOwnerActions}>
            {!isEditing && (
              <button
                type="button"
                className={styles.postActionTextButton}
                onClick={handleStartEdit}
                disabled={isDeletingPost}
              >
                <i className="bi bi-pencil-square"></i>
                Chỉnh sửa
              </button>
            )}
            <button
              type="button"
              className={`${styles.postActionTextButton} ${styles.dangerAction}`}
              onClick={handleDeletePost}
              disabled={isDeletingPost || isSavingEdit}
            >
              <i className="bi bi-trash"></i>
              {isDeletingPost ? "Đang xóa..." : "Xóa"}
            </button>
          </div>
        )}
      </div>

      <div className="mb-3">
        {isEditing ? (
          <form onSubmit={handleSaveEdit} className={styles.editPostForm}>
            <textarea
              className={styles.editPostTextarea}
              value={editingContent}
              onChange={(event) => setEditingContent(event.target.value)}
              disabled={isSavingEdit}
              rows={3}
              autoFocus
            />
            <div className={styles.editPostActions}>
              <button
                type="button"
                className="btn btn-sm btn-light"
                onClick={handleCancelEdit}
                disabled={isSavingEdit}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="btn btn-sm btn-primary"
                disabled={isSavingEdit}
              >
                {isSavingEdit ? "Đang lưu..." : "Lưu"}
              </button>
            </div>
          </form>
        ) : (
          <p className="mb-2">{content}</p>
        )}

        {postData.imageUrl && (
          <img
            src={getImageUrl(postData.imageUrl)}
            alt="Post"
            className={styles.postImage}
            onClick={() => setIsImageModalOpen(true)}
            style={{ cursor: "pointer" }}
          />
        )}
        {postData.videoUrl && !videoPlaying && (
          <div
            className={styles.videoWrapper}
            onClick={() => setVideoPlaying(true)}
          >
            <div className={styles.videoThumbnailContainer}>
              {postData.videoThumbnail ? (
                <img
                  src={getImageUrl(postData.videoThumbnail)}
                  alt="Video thumbnail"
                  className={styles.postImage}
                />
              ) : (
                <div
                  className={styles.postImage}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: "#e9ecef",
                    minHeight: 200,
                  }}
                >
                  <i className="bi bi-film" style={{ fontSize: 48, color: "#adb5bd" }}></i>
                </div>
              )}
              <div className={styles.videoPlayButton}>
                <i className="bi bi-play-fill fs-1 text-white"></i>
              </div>
              {postData.videoDuration && (
                <div className={styles.videoDuration}>
                  {formatDuration(postData.videoDuration)}
                </div>
              )}
            </div>
          </div>
        )}
        {postData.videoUrl && videoPlaying && (
          <video
            ref={videoRef}
            src={getImageUrl(postData.videoUrl)}
            className={`${styles.postImage} ${styles.postVideo}`}
            controls
            preload="metadata"
            onClick={() => setIsVideoModalOpen(true)}
            style={{ cursor: "pointer" }}
          />
        )}
      </div>

      <div className="d-flex justify-content-between text-muted small mb-2 px-1">
        <span
          style={{ cursor: "pointer" }}
          onClick={() => setShowLikers(true)}
        >
          {reactionTypes.length ? reactionTypes.map((type) => POST_REACTIONS[type].emoji).join(" ") : "👍"} {likes.length}
        </span>

        <span
          style={{ cursor: "pointer" }}
          onClick={() => setShowComments(!showComments)}
        >
          {comments.length} bình luận
        </span>
      </div>

      <hr className="text-muted opacity-25 my-2" />

      <div className="d-flex justify-content-between">
        <PostReactionButton
          reaction={ownLike ? ownLike.reaction ?? "LIKE" : null}
          disabled={processingLike}
          onChange={handleReaction}
          className={"btn w-100 d-flex align-items-center justify-content-center " +
            styles.actionButton + (activeReaction ? " " + styles.actionButtonActive : "")}
          wrapperClassName="flex-fill"
        />

        <button
          aria-label="Bình luận"
          onClick={() => setShowComments((prev) => !prev)}
          className={`btn flex-fill d-flex align-items-center justify-content-center ${styles.actionButton}`}
        >
          <i className="bi bi-chat me-2"></i>
          Bình luận
        </button>
      </div>

      {showComments && (
        <div className="mt-3 pt-3 border-top">
          {comments.map((comment) => {
            const isOwnComment = currentUser?.id === comment.author.id;

            return (
              <div key={comment.id} className={styles.commentRow}>
                <img
                  src={
                    comment.author.avatarUrl
                      ? getImageUrl(comment.author.avatarUrl)
                      : "/avatar.jpg"
                  }
                  className={`${styles.avatar} me-2`}
                  style={{ width: "32px", height: "32px", cursor: "pointer" }}
                  onClick={() => navigate.push(`/profile/${comment.author.id}`)}
                  alt=""
                />
                <div className={styles.commentContentArea}>
                  <div className={styles.commentBox}>
                    <strong
                      className="d-block text-dark"
                      style={{ fontSize: "0.85rem", cursor: "pointer" }}
                      onClick={() => navigate.push(`/profile/${comment.author.id}`)}
                    >
                      {comment.author.fullName}
                    </strong>
                    <span style={{ fontSize: "0.9rem", whiteSpace:"pre-wrap" }}>{comment.content}</span>
                    {comment.imageUrl && <a href={getImageUrl(comment.imageUrl)} target="_blank" rel="noreferrer"><img src={getImageUrl(comment.imageUrl)} alt="Ảnh bình luận" className="d-block rounded mt-2" style={{maxWidth:240,maxHeight:240}} /></a>}
                  </div>

                  {isOwnComment && (
                    <button
                      type="button"
                      className={styles.deleteCommentButton}
                      onClick={() => handleDeleteComment(comment.id)}
                      disabled={deletingCommentId === comment.id}
                    >
                      {deletingCommentId === comment.id ? "Đang xóa..." : "Xóa"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          <form onSubmit={handleComment} className="d-flex mt-2">
            <img
              src={
                currentUser?.avatarUrl
                  ? getImageUrl(currentUser.avatarUrl)
                  : "/avatar.jpg"
              }
              className={`${styles.avatar} me-2`}
              style={{ width: "32px", height: "32px" }}
              alt=""
            />

            <div className="input-group">
              <input
                type="text"
                className={`form-control ${styles.createInput} flex-fill`}
                placeholder="Viết bình luận..."
                value={commentText}
                onChange={(event) => setCommentText(event.target.value)}
              />
              <EmojiPicker disabled={sendingComment} onSelect={emoji=>setCommentText(value=>value+emoji)} />
              <input type="file" ref={commentFileRef} accept="image/jpeg,image/png" hidden onChange={e=>{
                const file=e.target.files?.[0];if(!file)return;
                if(file.size>5*1024*1024){toast.error("Ảnh tối đa 5 MB");e.target.value="";return;}
                setCommentImage(file);
              }} />
              <button type="button" disabled={sendingComment} aria-label="Thêm ảnh bình luận" className="btn btn-light" onClick={()=>commentFileRef.current?.click()}>📷</button>
              {commentImage&&<button type="button" className="btn btn-light" onClick={()=>{setCommentImage(null);if(commentFileRef.current)commentFileRef.current.value="";}}>{commentImage.name} ×</button>}
              <button disabled={sendingComment} className="btn input-group-text" type="submit">
                <i className="bi bi-send text-primary"></i>
              </button>
            </div>
          </form>
        </div>
      )}

      {isImageModalOpen && postData.imageUrl && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            backgroundColor: "rgba(0, 0, 0, 0.9)",
            zIndex: 1050,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            padding: "20px",
            animation: "fadeIn 0.2s ease-in-out",
          }}
          onClick={() => setIsImageModalOpen(false)}
        >
          <div
            style={{
              position: "relative",
              maxWidth: "100%",
              maxHeight: "90%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              animation: "zoomIn 0.2s ease-in-out",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              style={{
                position: "absolute",
                top: "-40px",
                right: "0",
                background: "transparent",
                border: "none",
                color: "white",
                fontSize: "30px",
                cursor: "pointer",
                padding: "0 10px",
              }}
              onClick={() => setIsImageModalOpen(false)}
            >
              <i className="bi bi-x"></i>
            </button>
            <img
              src={getImageUrl(postData.imageUrl)}
              alt="Fullscreen Post"
              style={{
                maxWidth: "100%",
                maxHeight: "calc(100vh - 120px)",
                objectFit: "contain",
                borderRadius: "8px",
                boxShadow: "0 4px 12px rgba(0,0,0,0.5)",
              }}
            />
            <div
              style={{
                color: "white",
                marginTop: "20px",
                width: "100%",
                maxWidth: "500px",
              }}
            >
              <div style={{
                display: "flex",
                gap: "12px",
                fontSize: "1.1rem",
                background: "rgba(0,0,0,0.5)",
                padding: "8px 24px",
                borderRadius: "20px",
                justifyContent: "center",
                marginBottom: "12px",
              }}>
                <PostReactionButton
                  reaction={ownLike ? ownLike.reaction ?? "LIKE" : null}
                  disabled={processingLike}
                  onChange={handleReaction}
                  className="d-flex align-items-center"
                  style={{
                    background: "transparent",
                    border: "none",
                    color: activeReaction ? "#0d6efd" : "white",
                    fontSize: "1.1rem",
                    cursor: "pointer",
                    padding: 0,
                  }}
                  count={likes.length}
                />
                <span className="d-flex align-items-center">
                  <i className="bi bi-chat-fill text-primary me-2 fs-5"></i>
                  {comments.length} Bình luận
                </span>
              </div>

              <form
                onSubmit={handleComment}
                className="d-flex"
                style={{ gap: "8px" }}
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="text"
                  className="form-control"
                  placeholder="Viết bình luận..."
                  value={commentText}
                  onChange={(event) => setCommentText(event.target.value)}
                  style={{
                    background: "rgba(255,255,255,0.15)",
                    border: "1px solid rgba(255,255,255,0.3)",
                    color: "white",
                    borderRadius: "20px",
                  }}
                />
                <button
                  className="btn"
                  type="submit"
                  style={{
                    background: "rgba(255,255,255,0.15)",
                    border: "1px solid rgba(255,255,255,0.3)",
                    borderRadius: "50%",
                    width: "40px",
                    height: "40px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <i className="bi bi-send" style={{ color: "#0d6efd" }}></i>
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {isVideoModalOpen && postData.videoUrl && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            backgroundColor: "rgba(0, 0, 0, 0.95)",
            zIndex: 1050,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: "20px",
          }}
          onClick={() => setIsVideoModalOpen(false)}
        >
          <div
            style={{
              position: "relative",
              maxWidth: "90%",
              maxHeight: "90%",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              style={{
                position: "absolute",
                top: "-40px",
                right: "0",
                background: "transparent",
                border: "none",
                color: "white",
                fontSize: "30px",
                cursor: "pointer",
                padding: "0 10px",
                zIndex: 1,
              }}
              onClick={() => setIsVideoModalOpen(false)}
            >
              <i className="bi bi-x"></i>
            </button>
            <video
              src={getImageUrl(postData.videoUrl)}
              className="w-100"
              style={{
                maxHeight: "calc(100vh - 100px)",
                borderRadius: "8px",
                boxShadow: "0 4px 12px rgba(0,0,0,0.5)",
              }}
              controls
              autoPlay
            />
          </div>
        </div>
      )}

      {showLikers && (
        <LikersModal
          postId={postData.id}
          totalLikes={likes.length}
          onClose={() => setShowLikers(false)}
        />
      )}
    </div>
  );
}
