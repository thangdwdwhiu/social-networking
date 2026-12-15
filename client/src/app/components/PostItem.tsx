"use client";

import EmojiPicker from "@/components/EmojiPicker";
import HashtagInput from "@/components/HashtagInput";
import React, { useEffect, useState, useRef } from "react";
import styles from "@/app/page.module.css";
import { PostMedia, PostResponse, PostVisibility } from "@/types/database";
import getImageUrl from "@/util/getImageUrl";
import { formatDateToVietnam } from "@/util/formatDate";
import { POST_REACTIONS } from "@/util/postReactions";
import type { PostReaction } from "@/types/database";
import PostReactionButton from "./PostReactionButton";
import { toast } from "react-toastify";
import postService from "@/services/post.service";
import friendshipsService from "@/services/friendships.service";
import searchService from "@/services/search.service";
import userService from "@/services/user.service";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { playLikeSound, playUnlikeSound, playCommentSound } from "@/util/sounds";
import LikersModal from "./LikersModal";

interface PostItemProps {
  postData: PostResponse;
  onPostDeleted?: (postId: number) => void;
  onPostUpdated?: (post: PostResponse) => void;
}

type CommentItem = PostResponse["comments"][number];

interface EditMediaDraft {
  id: string;
  file: File;
  previewUrl: string;
  kind: "IMAGE" | "VIDEO";
}

interface AudienceOption {
  id: number;
  fullName: string;
  avatarUrl?: string | null;
}

const EDIT_MAX_MEDIA = 10;
const EDIT_MAX_VIDEO_MB = 50;
const EDIT_MAX_IMAGE_MB = 10;
const EDIT_IMAGE_EXTENSIONS = ["jpg", "jpeg", "png"];
const EDIT_VIDEO_EXTENSIONS = ["mp4", "webm", "mov"];
const EDIT_VISIBILITY_OPTIONS: { value: PostVisibility; label: string; icon: string }[] = [
  { value: "PUBLIC", label: "Công khai", icon: "🌎" },
  { value: "FRIENDS", label: "Bạn bè", icon: "👥" },
  { value: "PRIVATE", label: "Chỉ mình tôi", icon: "🔒" },
  { value: "CUSTOM", label: "Một số người", icon: "✏️" },
];

const editFileExtension = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
};

const getEditMediaKind = (file: File): "IMAGE" | "VIDEO" | null => {
  const ext = editFileExtension(file.name);
  if (file.type.startsWith("video/") || EDIT_VIDEO_EXTENSIONS.includes(ext)) return "VIDEO";
  if (file.type === "image/jpeg" || file.type === "image/png" || EDIT_IMAGE_EXTENSIONS.includes(ext)) return "IMAGE";
  return null;
};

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
  const [editingContent, setEditingContent] = useState(postData.content ?? "");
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
  const [previewMedia, setPreviewMedia] = useState<PostMedia | null>(null);
  const [showLikers, setShowLikers] = useState(false);
  const [processingLike, setProcessingLike] = useState(false);
  const processingLikeRef = useRef(false);

  const [localMedia, setLocalMedia] = useState<PostMedia[] | null>(null);
  const [localVisibility, setLocalVisibility] = useState<PostVisibility>(postData.visibility ?? "PUBLIC");
  const [localHashtags, setLocalHashtags] = useState<string[]>(postData.hashtags ?? []);

  const [editVisibility, setEditVisibility] = useState<PostVisibility>(postData.visibility ?? "PUBLIC");
  const [editHashtags, setEditHashtags] = useState<string[]>([]);
  const [editAudienceOptions, setEditAudienceOptions] = useState<AudienceOption[]>([]);
  const [editFriends, setEditFriends] = useState<AudienceOption[]>([]);
  const [editFriendsLoaded, setEditFriendsLoaded] = useState(false);
  const [editAudienceSearch, setEditAudienceSearch] = useState("");
  const [editSearchResults, setEditSearchResults] = useState<AudienceOption[]>([]);
  const [editSearchingUsers, setEditSearchingUsers] = useState(false);
  const [editExistingMedia, setEditExistingMedia] = useState<PostMedia[]>([]);
  const [editNewMedia, setEditNewMedia] = useState<EditMediaDraft[]>([]);
  const editMediaInputRef = useRef<HTMLInputElement>(null);
  const editDraftIdRef = useRef(0);
  const editSearchTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const editNewMediaRef = useRef<EditMediaDraft[]>([]);

  const postMedia: PostMedia[] = React.useMemo(() => {
    if (localMedia !== null) return localMedia;
    if (postData.media && postData.media.length > 0) return postData.media;
    const legacy: PostMedia[] = [];
    if (postData.imageUrl) {
      legacy.push({ type: "IMAGE", url: postData.imageUrl });
    }
    if (postData.videoUrl) {
      legacy.push({
        type: "VIDEO",
        url: postData.videoUrl,
        thumbnailUrl: postData.videoThumbnail,
        duration: postData.videoDuration,
      });
    }
    return legacy;
  }, [localMedia, postData.media, postData.imageUrl, postData.videoUrl, postData.videoThumbnail, postData.videoDuration]);

  useEffect(() => {
    editNewMediaRef.current = editNewMedia;
  }, [editNewMedia]);

  useEffect(() => {
    return () => {
      editNewMediaRef.current.forEach(item => URL.revokeObjectURL(item.previewUrl));
      if (editSearchTimerRef.current) clearTimeout(editSearchTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isEditing || editVisibility !== "CUSTOM" || editFriendsLoaded) return;
    setEditFriendsLoaded(true);
    friendshipsService.getFriends()
      .then(list => setEditFriends((list || []).map(friend => ({
        id: friend.friendId,
        fullName: friend.user.fullName,
        avatarUrl: friend.user.avatarUrl || null,
      }))))
      .catch(() => setEditFriends([]));
  }, [isEditing, editVisibility, editFriendsLoaded]);

  useEffect(() => {
    if (!isEditing || editVisibility !== "CUSTOM") return;
    if (editSearchTimerRef.current) clearTimeout(editSearchTimerRef.current);
    const keyword = editAudienceSearch.trim();
    if (!keyword) {
      setEditSearchResults([]);
      setEditSearchingUsers(false);
      return;
    }
    setEditSearchingUsers(true);
    editSearchTimerRef.current = setTimeout(async () => {
      try {
        const results = await searchService.searchUsers(keyword);
        setEditSearchResults(results.map(user => ({
          id: user.id,
          fullName: user.fullName,
          avatarUrl: user.avatarUrl,
        })));
      } catch {
        setEditSearchResults([]);
      } finally {
        setEditSearchingUsers(false);
      }
    }, 300);
  }, [editAudienceSearch, editVisibility, isEditing]);

  const visibilityLabel = (visibility?: PostVisibility) => {
    switch (visibility) {
      case "FRIENDS": return "Bạn bè";
      case "PRIVATE": return "Chỉ mình tôi";
      case "CUSTOM": return "Một số người";
      default: return "Công khai";
    }
  };

  const isOwnPost = currentUser?.id === postData.author.id;
  const ownLike = currentUser ? likes.find((like) => like.userId === currentUser.id) : undefined;
  const activeReaction = ownLike ? POST_REACTIONS[ownLike.reaction ?? "LIKE"] : null;
  const reactionTypes = Array.from(new Set(likes.map((like) => like.reaction ?? "LIKE")));
  const timeString = formatDateToVietnam(postData.createdAt);

  const handleReaction = async (reaction: PostReaction | null) => {
    if (!currentUser || processingLikeRef.current) return;
    processingLikeRef.current = true;
    setProcessingLike(true);
    const previousLikes = likes;
    const others = likes.filter((like) => like.userId !== currentUser.id);
    setLikes(reaction ? [...others, { userId: currentUser.id, reaction }] : others);

    try {
      if (reaction) {
        await postService.react(postData.id, reaction);
        playLikeSound();
      } else {
        await postService.unlike(postData.id);
        playUnlikeSound();
      }
    } catch (error) {
      setLikes(previousLikes);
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

  const clearEditNewMedia = () => {
    setEditNewMedia(prev => {
      prev.forEach(item => URL.revokeObjectURL(item.previewUrl));
      return [];
    });
  };

  const handleStartEdit = () => {
    setEditingContent(content ?? "");
    setEditVisibility(localVisibility);
    setEditHashtags(localHashtags);
    setEditExistingMedia([...postMedia]);
    clearEditNewMedia();
    setEditAudienceOptions([]);
    setEditAudienceSearch("");
    setEditSearchResults([]);
    setEditFriends([]);
    setEditFriendsLoaded(false);
    setIsEditing(true);

    const audienceIds = postData.audienceUserIds ?? [];
    if (localVisibility === "CUSTOM" && audienceIds.length > 0) {
      Promise.all(audienceIds.map(id =>
        userService.getUserProfile(id)
          .then(profile => ({ id: profile.id, fullName: profile.fullName, avatarUrl: profile.avatarUrl }))
          .catch(() => ({ id, fullName: `Người dùng #${id}`, avatarUrl: null }))
      )).then(options => {
        setEditAudienceOptions(prev => {
          const merged = [...prev];
          options.forEach(option => {
            if (!merged.some(item => item.id === option.id)) merged.push(option);
          });
          return merged;
        });
      });
    }
  };

  const handleCancelEdit = () => {
    if (isSavingEdit) return;
    clearEditNewMedia();
    setIsEditing(false);
    setEditAudienceSearch("");
    setEditSearchResults([]);
  };

  const handleEditFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    if (event.target) event.target.value = "";
    if (files.length === 0) return;
    setEditNewMedia(prev => {
      const next = [...prev];
      for (const file of files) {
        if (editExistingMedia.length + next.length >= EDIT_MAX_MEDIA) {
          toast.error(`Mỗi bài viết chỉ được tối đa ${EDIT_MAX_MEDIA} ảnh/video`);
          break;
        }
        const kind = getEditMediaKind(file);
        if (!kind) {
          toast.error("Chỉ hỗ trợ ảnh JPG/PNG và video MP4/WEBM/MOV");
          continue;
        }
        if (kind === "VIDEO" && file.size > EDIT_MAX_VIDEO_MB * 1024 * 1024) {
          toast.error(`Video "${file.name}" vượt quá ${EDIT_MAX_VIDEO_MB}MB`);
          continue;
        }
        if (kind === "IMAGE" && file.size > EDIT_MAX_IMAGE_MB * 1024 * 1024) {
          toast.error(`Ảnh "${file.name}" vượt quá ${EDIT_MAX_IMAGE_MB}MB`);
          continue;
        }
        editDraftIdRef.current += 1;
        next.push({
          id: `edit-draft-${Date.now()}-${editDraftIdRef.current}`,
          file,
          previewUrl: URL.createObjectURL(file),
          kind,
        });
      }
      return next;
    });
  };

  const removeEditNewMedia = (id: string) => {
    setEditNewMedia(prev => {
      const target = prev.find(item => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter(item => item.id !== id);
    });
  };

  const toggleEditAudience = (option: AudienceOption) => {
    setEditAudienceOptions(prev => prev.some(item => item.id === option.id)
      ? prev.filter(item => item.id !== option.id)
      : [...prev, option]);
  };

  const isEditAudienceSelected = (id: number) => editAudienceOptions.some(item => item.id === id);
  const editAudienceList = editAudienceSearch.trim() ? editSearchResults : editFriends;

  const handleSaveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextContent = editingContent.trim();
    const totalMedia = editExistingMedia.length + editNewMedia.length;
    if (!nextContent && totalMedia === 0) {
      toast.error("Bài viết phải có nội dung, ảnh hoặc video");
      return;
    }
    if (editVisibility === "CUSTOM" && editAudienceOptions.length === 0) {
      toast.error("Vui lòng chọn ít nhất một người được xem bài viết");
      return;
    }

    setIsSavingEdit(true);
    try {
      const formData = new FormData();
      formData.append("content", nextContent);
      editNewMedia.forEach(item => formData.append("media", item.file));
      formData.append("visibility", editVisibility);
      formData.append("hashtags", editHashtags.join(","));
      if (editVisibility === "CUSTOM") {
        formData.append("audienceIds", editAudienceOptions.map(item => item.id).join(","));
      }
      formData.append("keptMediaIds", editExistingMedia
        .map(media => (media.id != null ? String(media.id) : "legacy"))
        .join(","));
      formData.append("mediaUpdated", "true");

      const updated = await postService.updatePost(postData.id, formData);
      setContent(updated.content ?? "");
      setEditingContent(updated.content ?? "");
      setLocalMedia(updated.media ?? []);
      const nextVisibility = updated.visibility ?? editVisibility;
      setLocalVisibility(nextVisibility);
      setLocalHashtags(updated.hashtags ?? editHashtags);
      clearEditNewMedia();
      setIsEditing(false);
      onPostUpdated?.(updated);
      toast.success("Đã cập nhật bài viết");
    } catch (error) {
      toast.error(getErrorMessage(error, "Có lỗi xảy ra khi chỉnh sửa bài viết"));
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
            <small className="text-muted">
              {timeString}
              {isOwnPost && (
                <span className={styles.visibilityTag} title="Người được xem bài viết">
                  <i className="bi bi-shield-lock"></i>
                  {visibilityLabel(localVisibility)}
                </span>
              )}
            </small>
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
        {content ? (
          <p className="mb-2" style={{ whiteSpace: "pre-wrap" }}>{content}</p>
        ) : null}

        {localHashtags.length > 0 && (
          <div className={styles.hashtagRow}>
            {localHashtags.map(tag => (
              <span key={tag} className={styles.hashtagChip}>#{tag}</span>
            ))}
          </div>
        )}

        {postMedia.length > 0 && (
          <div
            className={`${styles.mediaGrid} ${postMedia.length === 1 ? styles.mediaGridSingle : styles.mediaGridMulti}`}
          >
            {postMedia.map((media, index) => (
              <div
                key={`${media.id ?? "media"}-${index}`}
                className={styles.mediaGridCell}
                style={postMedia.length > 2 && postMedia.length % 2 === 1 && index === 0 ? { gridColumn: "span 2" } : undefined}
              >
                {media.type === "IMAGE" ? (
                  <img
                    src={getImageUrl(media.url)}
                    alt={`Media ${index + 1}`}
                    className={styles.mediaGridImage}
                    onClick={() => setPreviewMedia(media)}
                  />
                ) : (
                  <video
                    src={getImageUrl(media.url)}
                    poster={media.thumbnailUrl ? getImageUrl(media.thumbnailUrl) : undefined}
                    className={styles.mediaGridVideo}
                    controls
                    playsInline
                    preload="metadata"
                  />
                )}
                {media.type === "VIDEO" && media.duration ? (
                  <div className={styles.videoDuration}>{formatDuration(media.duration)}</div>
                ) : null}
              </div>
            ))}
          </div>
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

      {isEditing && (
        <div className={styles.composerModalOverlay} onClick={handleCancelEdit}>
          <form
            className={styles.composerModal}
            role="dialog"
            aria-modal="true"
            aria-label="Chỉnh sửa bài viết"
            onClick={(event) => event.stopPropagation()}
            onSubmit={handleSaveEdit}
          >
            <div className={styles.composerHeader}>
              <h5 className="mb-0 fw-bold">Chỉnh sửa bài viết</h5>
              <button
                type="button"
                className="btn btn-light rounded-circle"
                style={{ width: 36, height: 36, padding: 0 }}
                onClick={handleCancelEdit}
                disabled={isSavingEdit}
                aria-label="Đóng"
              >
                <i className="bi bi-x-lg"></i>
              </button>
            </div>

            <div className={styles.composerBody}>
              <div className="mb-2">
                <select
                  className={styles.visibilitySelect}
                  value={editVisibility}
                  onChange={(event) => setEditVisibility(event.target.value as PostVisibility)}
                  disabled={isSavingEdit}
                  aria-label="Người được xem bài viết"
                >
                  {EDIT_VISIBILITY_OPTIONS.map(option => (
                    <option key={option.value} value={option.value}>
                      {option.icon} {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <textarea
                className={styles.composerTextarea}
                placeholder="Bạn đang nghĩ gì thế?"
                value={editingContent}
                onChange={(event) => setEditingContent(event.target.value)}
                disabled={isSavingEdit}
                rows={4}
                autoFocus
              />

              <HashtagInput value={editHashtags} onChange={setEditHashtags} disabled={isSavingEdit} />

              {editVisibility === "CUSTOM" && (
                <div className={styles.audienceBox}>
                  <div className="fw-semibold small mb-2">
                    <i className="bi bi-people me-1"></i>
                    Chọn người được xem ({editAudienceOptions.length})
                  </div>
                  {editAudienceOptions.length > 0 && (
                    <div className={styles.audienceChips}>
                      {editAudienceOptions.map(person => (
                        <span key={person.id} className={styles.audienceChip}>
                          {person.fullName}
                          <button
                            type="button"
                            onClick={() => toggleEditAudience(person)}
                            aria-label={`Bỏ chọn ${person.fullName}`}
                            disabled={isSavingEdit}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <input
                    type="text"
                    className={styles.audienceSearch}
                    placeholder="Tìm bạn bè hoặc người dùng..."
                    value={editAudienceSearch}
                    onChange={(event) => setEditAudienceSearch(event.target.value)}
                    disabled={isSavingEdit}
                  />
                  <div className={styles.audienceList}>
                    {editSearchingUsers && editAudienceSearch.trim() ? (
                      <div className="text-center py-2">
                        <span className="spinner-border spinner-border-sm text-primary" role="status" />
                      </div>
                    ) : editAudienceList.length === 0 ? (
                      <div className="text-muted small text-center py-2">
                        {editAudienceSearch.trim() ? "Không tìm thấy người dùng" : "Chưa có bạn bè"}
                      </div>
                    ) : (
                      editAudienceList.map(person => (
                        <label key={person.id} className={styles.audienceItem}>
                          <input
                            type="checkbox"
                            checked={isEditAudienceSelected(person.id)}
                            onChange={() => toggleEditAudience(person)}
                            disabled={isSavingEdit}
                          />
                          <img
                            src={person.avatarUrl ? getImageUrl(person.avatarUrl) : "/avatar.jpg"}
                            alt=""
                            className={styles.audienceAvatar}
                          />
                          <span className="text-truncate">{person.fullName}</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>
              )}

              {(editExistingMedia.length > 0 || editNewMedia.length > 0) && (
                <div className={styles.mediaPreviewGrid}>
                  {editExistingMedia.map((media, index) => (
                    <div key={`existing-${media.id ?? "legacy"}-${index}`} className={styles.mediaPreviewItem}>
                      {media.type === "IMAGE" ? (
                        <img src={getImageUrl(media.url)} alt={`Media cũ ${index + 1}`} />
                      ) : (
                        <video
                          src={getImageUrl(media.url)}
                          poster={media.thumbnailUrl ? getImageUrl(media.thumbnailUrl) : undefined}
                          controls
                          muted
                          playsInline
                          preload="metadata"
                        />
                      )}
                      <button
                        type="button"
                        className={styles.mediaRemoveBtn}
                        onClick={() => setEditExistingMedia(prev => prev.filter((_, i) => i !== index))}
                        disabled={isSavingEdit}
                        aria-label="Xóa media"
                      >
                        ×
                      </button>
                      <span className={styles.mediaKindBadge}>
                        {media.type === "IMAGE" ? "Ảnh" : "Video"}
                      </span>
                    </div>
                  ))}
                  {editNewMedia.map(item => (
                    <div key={item.id} className={styles.mediaPreviewItem}>
                      {item.kind === "IMAGE" ? (
                        <img src={item.previewUrl} alt={item.file.name} />
                      ) : (
                        <video src={item.previewUrl} controls muted playsInline preload="metadata" />
                      )}
                      <button
                        type="button"
                        className={styles.mediaRemoveBtn}
                        onClick={() => removeEditNewMedia(item.id)}
                        disabled={isSavingEdit}
                        aria-label={`Xóa ${item.file.name}`}
                      >
                        ×
                      </button>
                      <span className={styles.mediaKindBadge}>
                        {item.kind === "IMAGE" ? "Ảnh mới" : "Video mới"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="d-flex align-items-center justify-content-between mt-2">
                <label
                  className={`btn btn-sm btn-light mb-0 ${editExistingMedia.length + editNewMedia.length >= EDIT_MAX_MEDIA || isSavingEdit ? "disabled" : ""}`}
                >
                  <i className="bi bi-images text-success me-1"></i>
                  Thêm ảnh/video
                  <input
                    ref={editMediaInputRef}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,video/mp4,video/webm,video/quicktime,.jpg,.jpeg,.png,.mp4,.webm,.mov"
                    onChange={handleEditFileSelect}
                    style={{ display: "none" }}
                    disabled={isSavingEdit || editExistingMedia.length + editNewMedia.length >= EDIT_MAX_MEDIA}
                  />
                </label>
                <small className="text-muted">
                  {editExistingMedia.length + editNewMedia.length}/{EDIT_MAX_MEDIA} ảnh/video
                </small>
              </div>
            </div>

            <div className={styles.composerFooter}>
              <button
                type="button"
                className="btn btn-light"
                onClick={handleCancelEdit}
                disabled={isSavingEdit}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="btn btn-primary px-4"
                disabled={isSavingEdit || (!editingContent.trim() && editExistingMedia.length + editNewMedia.length === 0) || (editVisibility === "CUSTOM" && editAudienceOptions.length === 0)}
              >
                {isSavingEdit ? "Đang lưu..." : "Lưu thay đổi"}
              </button>
            </div>
          </form>
        </div>
      )}

      {previewMedia && previewMedia.type === "IMAGE" && (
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
          onClick={() => setPreviewMedia(null)}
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
              onClick={() => setPreviewMedia(null)}
            >
              <i className="bi bi-x"></i>
            </button>
            <img
              src={getImageUrl(previewMedia.url)}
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
