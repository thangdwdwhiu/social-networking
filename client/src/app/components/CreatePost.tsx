"use client";

import EmojiPicker from "@/components/EmojiPicker";
import HashtagInput from "@/components/HashtagInput";
import React, { useState, useEffect, useRef, useCallback } from "react";
import styles from "@/app/page.module.css";
import getImageUrl from "@/util/getImageUrl";
import { toast } from "react-toastify";
import postService from "@/services/post.service";
import friendshipsService from "@/services/friendships.service";
import searchService from "@/services/search.service";
import { PostResponse, PostVisibility } from "@/types/database";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { playPostSound } from "@/util/sounds";

interface CreatePostProps {
  onPostCreated?: (newPost: PostResponse) => void;
}

interface MediaDraft {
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

const MAX_MEDIA_COUNT = 10;
const MAX_VIDEO_SIZE_MB = 50;
const MAX_IMAGE_SIZE_MB = 10;

const IMAGE_TYPES = ["image/jpeg", "image/png"];
const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png"];
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
const VIDEO_EXTENSIONS = ["mp4", "webm", "mov"];

const getFileExtension = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
};

const getMediaKind = (file: File): "IMAGE" | "VIDEO" | null => {
  const ext = getFileExtension(file.name);
  if (VIDEO_TYPES.includes(file.type) || VIDEO_EXTENSIONS.includes(ext)) return "VIDEO";
  if (IMAGE_TYPES.includes(file.type) || IMAGE_EXTENSIONS.includes(ext)) return "IMAGE";
  return null;
};

const VISIBILITY_OPTIONS: { value: PostVisibility; label: string; icon: string }[] = [
  { value: "PUBLIC", label: "Công khai", icon: "🌎" },
  { value: "FRIENDS", label: "Bạn bè", icon: "👥" },
  { value: "PRIVATE", label: "Chỉ mình tôi", icon: "🔒" },
  { value: "CUSTOM", label: "Một số người", icon: "✏️" },
];

export default function CreatePost({ onPostCreated }: CreatePostProps) {
  const { currentUser } = useAuth();
  const [isMounted, setIsMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [content, setContent] = useState("");
  const [mediaItems, setMediaItems] = useState<MediaDraft[]>([]);
  const [visibility, setVisibility] = useState<PostVisibility>("PUBLIC");
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [selectedAudiences, setSelectedAudiences] = useState<AudienceOption[]>([]);
  const [friends, setFriends] = useState<AudienceOption[]>([]);
  const [friendsLoaded, setFriendsLoaded] = useState(false);
  const [audienceSearch, setAudienceSearch] = useState("");
  const [searchResults, setSearchResults] = useState<AudienceOption[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaItemsRef = useRef<MediaDraft[]>([]);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const draftIdRef = useRef(0);
  const navigate = useRouter();

  useEffect(() => {
    setIsMounted(true);
  }, [currentUser]);

  useEffect(() => {
    mediaItemsRef.current = mediaItems;
  }, [mediaItems]);

  useEffect(() => {
    return () => {
      mediaItemsRef.current.forEach(item => URL.revokeObjectURL(item.previewUrl));
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  const revokeAllPreviews = useCallback((items: MediaDraft[]) => {
    items.forEach(item => URL.revokeObjectURL(item.previewUrl));
  }, []);

  const resetComposer = useCallback(() => {
    setContent("");
    setMediaItems(prev => {
      revokeAllPreviews(prev);
      return [];
    });
    setVisibility("PUBLIC");
    setHashtags([]);
    setSelectedAudiences([]);
    setAudienceSearch("");
    setSearchResults([]);
    setUploadProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [revokeAllPreviews]);

  const openComposer = () => {
    setIsOpen(true);
  };

  const closeComposer = () => {
    if (isLoading) return;
    setIsOpen(false);
    resetComposer();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setMediaItems(prev => {
      const next = [...prev];
      for (const file of files) {
        if (next.length >= MAX_MEDIA_COUNT) {
          toast.error(`Mỗi bài viết chỉ được đăng tối đa ${MAX_MEDIA_COUNT} ảnh/video`);
          break;
        }
        const kind = getMediaKind(file);
        if (!kind) {
          toast.error("Chỉ hỗ trợ ảnh JPG/PNG và video MP4/WEBM/MOV");
          continue;
        }
        if (kind === "VIDEO" && file.size > MAX_VIDEO_SIZE_MB * 1024 * 1024) {
          toast.error(`Video "${file.name}" vượt quá ${MAX_VIDEO_SIZE_MB}MB`);
          continue;
        }
        if (kind === "IMAGE" && file.size > MAX_IMAGE_SIZE_MB * 1024 * 1024) {
          toast.error(`Ảnh "${file.name}" vượt quá ${MAX_IMAGE_SIZE_MB}MB`);
          continue;
        }
        draftIdRef.current += 1;
        next.push({
          id: `draft-${Date.now()}-${draftIdRef.current}`,
          file,
          previewUrl: URL.createObjectURL(file),
          kind,
        });
      }
      return next;
    });

    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeMediaItem = (id: string) => {
    setMediaItems(prev => {
      const target = prev.find(item => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter(item => item.id !== id);
    });
  };

  useEffect(() => {
    if (visibility !== "CUSTOM" || friendsLoaded) return;
    setFriendsLoaded(true);
    friendshipsService.getFriends()
      .then(list => setFriends((list || []).map(friend => ({
        id: friend.friendId,
        fullName: friend.user.fullName,
        avatarUrl: friend.user.avatarUrl || null,
      }))))
      .catch(() => setFriends([]));
  }, [visibility, friendsLoaded]);

  useEffect(() => {
    if (visibility !== "CUSTOM") return;
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    const keyword = audienceSearch.trim();
    if (!keyword) {
      setSearchResults([]);
      setSearchingUsers(false);
      return;
    }
    setSearchingUsers(true);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const results = await searchService.searchUsers(keyword);
        setSearchResults(results.map(user => ({
          id: user.id,
          fullName: user.fullName,
          avatarUrl: user.avatarUrl,
        })));
      } catch {
        setSearchResults([]);
      } finally {
        setSearchingUsers(false);
      }
    }, 300);
  }, [audienceSearch, visibility]);

  const toggleAudience = (option: AudienceOption) => {
    setSelectedAudiences(prev => {
      if (prev.some(item => item.id === option.id)) {
        return prev.filter(item => item.id !== option.id);
      }
      return [...prev, option];
    });
  };

  const isAudienceSelected = (id: number) => selectedAudiences.some(item => item.id === id);

  const hasContent = content.trim().length > 0;
  const canSubmit = (hasContent || mediaItems.length > 0)
    && !isLoading
    && (visibility !== "CUSTOM" || selectedAudiences.length > 0);

  const handlePost = async () => {
    if (!hasContent && mediaItems.length === 0) {
      toast.error("Vui lòng nhập nội dung hoặc chọn ảnh/video");
      return;
    }
    if (visibility === "CUSTOM" && selectedAudiences.length === 0) {
      toast.error("Vui lòng chọn ít nhất một người được xem bài viết");
      return;
    }
    setIsLoading(true);
    setUploadProgress(0);

    try {
      const formData = new FormData();
      if (hasContent) formData.append("content", content.trim());
      mediaItems.forEach(item => formData.append("media", item.file));
      formData.append("visibility", visibility);
      formData.append("hashtags", hashtags.join(","));
      if (visibility === "CUSTOM") {
        formData.append("audienceIds", selectedAudiences.map(item => item.id).join(","));
      }

      const newPost = await postService.createPost(formData, (pct) => {
        setUploadProgress(pct);
      });

      toast.success("Đăng bài viết thành công!");
      playPostSound();
      onPostCreated?.(newPost);
      mediaItems.forEach(item => URL.revokeObjectURL(item.previewUrl));
      setContent("");
      setMediaItems([]);
      setVisibility("PUBLIC");
      setHashtags([]);
      setSelectedAudiences([]);
      setAudienceSearch("");
      setSearchResults([]);
      setUploadProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setIsOpen(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Có lỗi xảy ra khi đăng bài");
    } finally {
      setIsLoading(false);
      setUploadProgress(0);
    }
  };

  const avatarSrc = isMounted && currentUser?.avatarUrl
    ? getImageUrl(currentUser.avatarUrl)
    : "/avatar.jpg";

  const placeholderText = isMounted && currentUser?.fullName
    ? `${currentUser.fullName} ơi, bạn đang nghĩ gì thế?`
    : "Bạn ơi, bạn đang nghĩ gì thế?";

  const audienceList = audienceSearch.trim() ? searchResults : friends;
  const visibilityMeta = VISIBILITY_OPTIONS.find(option => option.value === visibility);

  return (
    <>
      <div className={styles.postCard}>
        <div className="d-flex align-items-center gap-2">
          <img
            onClick={() => currentUser?.id && navigate.push(`profile/${currentUser.id}`)}
            src={avatarSrc}
            alt="Avatar"
            className={styles.avatar}
            style={{ cursor: "pointer" }}
          />
          <button
            type="button"
            className={styles.createTrigger}
            onClick={openComposer}
          >
            {placeholderText}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className={styles.composerModalOverlay} onClick={closeComposer}>
          <div
            className={styles.composerModal}
            role="dialog"
            aria-modal="true"
            aria-label="Tạo bài viết"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.composerHeader}>
              <h5 className="mb-0 fw-bold">Tạo bài viết</h5>
              <button
                type="button"
                className="btn btn-light rounded-circle"
                style={{ width: 36, height: 36, padding: 0 }}
                onClick={closeComposer}
                disabled={isLoading}
                aria-label="Đóng"
              >
                <i className="bi bi-x-lg"></i>
              </button>
            </div>

            <div className={styles.composerBody}>
              <div className="d-flex align-items-center gap-2 mb-3">
                <img src={avatarSrc} alt="Avatar" className={styles.avatar} />
                <div className="flex-grow-1 min-w-0">
                  <div className="fw-semibold text-truncate">{currentUser?.fullName || "Bạn"}</div>
                  <div className="d-flex align-items-center gap-2 mt-1">
                    <select
                      className={styles.visibilitySelect}
                      value={visibility}
                      onChange={(event) => setVisibility(event.target.value as PostVisibility)}
                      disabled={isLoading}
                      aria-label="Người được xem bài viết"
                    >
                      {VISIBILITY_OPTIONS.map(option => (
                        <option key={option.value} value={option.value}>
                          {option.icon} {option.label}
                        </option>
                      ))}
                    </select>
                    <span className="text-muted small d-none d-sm-inline">
                      {visibility === "PUBLIC" && "Mọi người đều có thể xem"}
                      {visibility === "FRIENDS" && "Chỉ bạn bè có thể xem"}
                      {visibility === "PRIVATE" && "Chỉ bạn nhìn thấy bài này"}
                      {visibility === "CUSTOM" && "Chọn người được xem bên dưới"}
                    </span>
                  </div>
                </div>
              </div>

              <textarea
                className={styles.composerTextarea}
                placeholder={placeholderText}
                value={content}
                onChange={(event) => setContent(event.target.value)}
                disabled={isLoading}
                rows={4}
                autoFocus
              />

              <HashtagInput value={hashtags} onChange={setHashtags} disabled={isLoading} />

              {visibility === "CUSTOM" && (
                <div className={styles.audienceBox}>
                  <div className="fw-semibold small mb-2">
                    <i className="bi bi-people me-1"></i>
                    Chọn người được xem ({selectedAudiences.length})
                  </div>
                  {selectedAudiences.length > 0 && (
                    <div className={styles.audienceChips}>
                      {selectedAudiences.map(person => (
                        <span key={person.id} className={styles.audienceChip}>
                          {person.fullName}
                          <button
                            type="button"
                            onClick={() => toggleAudience(person)}
                            aria-label={`Bỏ chọn ${person.fullName}`}
                            disabled={isLoading}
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
                    value={audienceSearch}
                    onChange={(event) => setAudienceSearch(event.target.value)}
                    disabled={isLoading}
                  />
                  <div className={styles.audienceList}>
                    {searchingUsers && audienceSearch.trim() ? (
                      <div className="text-center py-2">
                        <span className="spinner-border spinner-border-sm text-primary" role="status" />
                      </div>
                    ) : audienceList.length === 0 ? (
                      <div className="text-muted small text-center py-2">
                        {audienceSearch.trim() ? "Không tìm thấy người dùng" : "Chưa có bạn bè"}
                      </div>
                    ) : (
                      audienceList.map(person => (
                        <label key={person.id} className={styles.audienceItem}>
                          <input
                            type="checkbox"
                            checked={isAudienceSelected(person.id)}
                            onChange={() => toggleAudience(person)}
                            disabled={isLoading}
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

              {mediaItems.length > 0 && (
                <div className={styles.mediaPreviewGrid}>
                  {mediaItems.map(item => (
                    <div key={item.id} className={styles.mediaPreviewItem}>
                      {item.kind === "IMAGE" ? (
                        <img src={item.previewUrl} alt={item.file.name} />
                      ) : (
                        <video src={item.previewUrl} controls muted playsInline preload="metadata" />
                      )}
                      <button
                        type="button"
                        className={styles.mediaRemoveBtn}
                        onClick={() => removeMediaItem(item.id)}
                        disabled={isLoading}
                        aria-label={`Xóa ${item.file.name}`}
                      >
                        ×
                      </button>
                      <span className={styles.mediaKindBadge}>
                        {item.kind === "IMAGE" ? "Ảnh" : "Video"}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {mediaItems.length > 0 && (
                <div className="small text-muted mt-1">
                  Đã chọn {mediaItems.length}/{MAX_MEDIA_COUNT} ảnh/video
                </div>
              )}

              {uploadProgress > 0 && (
                <div className="mt-2">
                  <div className="progress" style={{ height: 6, borderRadius: 3 }}>
                    <div
                      className={`progress-bar${uploadProgress < 100 ? " progress-bar-striped progress-bar-animated" : ""}`}
                      role="progressbar"
                      style={{ width: `${uploadProgress}%` }}
                      aria-valuenow={uploadProgress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    />
                  </div>
                  <small className="text-muted mt-1 d-block text-center">
                    {uploadProgress < 100
                      ? `Đang tải lên... ${Math.round(uploadProgress)}%`
                      : "Đang xử lý..."}
                  </small>
                </div>
              )}
            </div>

            <div className={styles.composerFooter}>
              <div className="d-flex align-items-center gap-1">
                <label
                  className={`btn btn-sm btn-light ${mediaItems.length >= MAX_MEDIA_COUNT || isLoading ? "disabled" : ""}`}
                  title="Thêm ảnh/video"
                >
                  <i className="bi bi-images text-success fs-5"></i>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,video/mp4,video/webm,video/quicktime,.jpg,.jpeg,.png,.mp4,.webm,.mov"
                    onChange={handleFileSelect}
                    style={{ display: "none" }}
                    disabled={isLoading || mediaItems.length >= MAX_MEDIA_COUNT}
                  />
                </label>
                <EmojiPicker disabled={isLoading} onSelect={emoji => setContent(value => value + emoji)} />
                <span className="text-muted small d-none d-md-inline ms-1">
                  {visibilityMeta?.icon} {visibilityMeta?.label}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-primary px-4"
                onClick={handlePost}
                disabled={!canSubmit}
              >
                {isLoading ? "Đang đăng..." : "Đăng"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
