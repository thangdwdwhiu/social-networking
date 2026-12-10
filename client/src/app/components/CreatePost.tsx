"use client";

import EmojiPicker from "@/components/EmojiPicker";
import React, { useState, useEffect, useRef } from "react";
import styles from "@/app/page.module.css";
import getImageUrl from "@/util/getImageUrl";
import { toast } from "react-toastify";
import postService from "@/services/post.service";
import { PostResponse } from "@/types/database";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { playPostSound } from "@/util/sounds";

interface CreatePostProps {
  onPostCreated?: (newPost: PostResponse) => void;
}

const MAX_FILE_SIZE_MB = 50;

export default function CreatePost({ onPostCreated }: CreatePostProps) {
  const { currentUser } = useAuth();
  const [isMounted, setIsMounted] = useState(false);
  const [content, setContent] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const navigate = useRouter();

  useEffect(() => {
    setIsMounted(true);
  }, [currentUser]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const isVideo = (file: File) => file.type.startsWith("video/");

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      toast.error(`File không được vượt quá ${MAX_FILE_SIZE_MB}MB`);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (isVideo(file) && !["video/mp4", "video/webm", "video/quicktime"].includes(file.type)) {
      toast.error("Video chỉ hỗ trợ định dạng .mp4, .webm, .mov");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setSelectedFile(file);
    setUploadProgress(0);
  };

  const removeFile = () => {
    setSelectedFile(null);
    setUploadProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handlePost = async () => {
    if (!content.trim()) {
      toast.error("Vui lòng nhập nội dung bài viết");
      return;
    }
    setIsLoading(true);
    setUploadProgress(0);

    try {
      const formData = new FormData();
      formData.append("content", content);
      if (selectedFile) {
        formData.append(isVideo(selectedFile) ? "video" : "image", selectedFile);
      }

      const newPost = await postService.createPost(formData, (pct) => {
        setUploadProgress(pct);
      });

      toast.success("Đăng bài viết thành công!");
      playPostSound();
      setContent("");
      setSelectedFile(null);
      setUploadProgress(0);
      onPostCreated?.(newPost);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err: any) {
      toast.error(err?.message || "Có lỗi xảy ra khi đăng bài");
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

  return (
    <div className={styles.postCard}>
      <div className="d-flex align-items-center mb-3">
        <img
          onClick={() => navigate.push(`profile/${currentUser?.id}`)}
          src={avatarSrc}
          alt="Avatar"
          className={`${styles.avatar} me-2`}
        />
        <input
          type="text"
          className={`form-control ${styles.createInput}`}
          placeholder={placeholderText}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handlePost()}
          disabled={isLoading}
        />
        <EmojiPicker disabled={isLoading} onSelect={emoji => setContent(value => value + emoji)} />
      </div>

      {selectedFile && (
        <div className="mb-3">
          <div className="d-flex align-items-center justify-content-between p-2 bg-light rounded">
            <div className="d-flex align-items-center gap-2 overflow-hidden">
              {isVideo(selectedFile) ? (
                <i className="bi bi-film text-primary fs-5"></i>
              ) : (
                <i className="bi bi-image text-success fs-5"></i>
              )}
              <small className="text-muted text-truncate">{selectedFile.name}</small>
            </div>
            <button
              className="btn btn-sm btn-link p-0 text-danger"
              onClick={removeFile}
              disabled={isLoading}
            >
              ✕
            </button>
          </div>

          {isVideo(selectedFile) && previewUrl && (
            <div className="mt-2 position-relative" style={{ maxHeight: 200, borderRadius: 8, overflow: "hidden" }}>
              <video
                src={previewUrl}
                className="w-100"
                style={{ maxHeight: 200, objectFit: "cover" }}
                controls
              />
            </div>
          )}

          {(uploadProgress > 0) && (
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
      )}

      <hr className="text-muted opacity-25 my-2" />

      <div className="d-flex justify-content-between">
        <label className={`btn w-50 ${styles.actionButton}`}>
          <i className="bi bi-images text-success fs-5 me-2"></i>
          Ảnh/Video
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/mp4,video/webm,video/quicktime"
            onChange={handleFileSelect}
            style={{ display: "none" }}
            disabled={isLoading}
          />
        </label>

        <button
          aria-label="Đăng bài viết"
          onClick={handlePost}
          className={`btn w-50 ${styles.actionButton}`}
          disabled={isLoading || !content.trim()}
        >
          <i className="bi bi-send-fill text-primary fs-5 me-2"></i>
          {isLoading ? "Đang đăng..." : "Đăng"}
        </button>
      </div>
    </div>
  );
}
