"use client";

import React, { useState, useEffect } from "react";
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

export default function CreatePost({ onPostCreated }: CreatePostProps) {
  const { currentUser } = useAuth();
  
  // State để xử lý lỗi Hydration Mismatch
  const [isMounted, setIsMounted] = useState(false);
  const [content, setContent] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const navigate  = useRouter();

  // Đánh dấu component đã render trên client
  useEffect(() => {
    setIsMounted(true);
  }, [currentUser]);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
    }
  };

  const handlePost = async () => {
    if (!content.trim()) {
      toast.error("Vui lòng nhập nội dung bài viết");
      return;
    }

    setIsLoading(true);

    try {
      const formData = new FormData();
      formData.append("content", content);
      
      if (imageFile) {
        formData.append("image", imageFile);
      }

      const newPost = await postService.createPost(formData);
      
      toast.success("Đăng bài viết thành công!");
      playPostSound();
      setContent("");
      setImageFile(null);
      
      // Gọi callback để cập nhật UI danh sách bài viết
      onPostCreated?.(newPost);
      
      // Reset input file an toàn
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      if (fileInput) {
        fileInput.value = "";
      }
    } catch (err: any) {
      toast.error(err?.message || "Có lỗi xảy ra khi đăng bài");
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  // Tạo các biến an toàn để render UI, chỉ lấy dữ liệu User sau khi đã mount xong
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
      </div>

      {imageFile && (
        <div className="mb-3">
          <div className="d-flex align-items-center justify-content-between p-2 bg-light rounded">
            <small className="text-muted">📎 {imageFile.name}</small>
            <button
              className="btn btn-sm btn-link p-0"
              onClick={() => setImageFile(null)}
              disabled={isLoading}
            >
              ✕
            </button>
          </div>
        </div>
      )}

      <hr className="text-muted opacity-25 my-2" />

      <div className="d-flex justify-content-between">
        <label className={`btn w-50 ${styles.actionButton}`}>
          <i className="bi bi-images text-success fs-5 me-2"></i>
          Ảnh/Video
          <input
            type="file"
            accept="image/*"
            onChange={handleImageSelect}
            style={{ display: "none" }}
            disabled={isLoading}
          />
        </label>

        <button
          onClick={handlePost}
          className={`btn w-50 ${styles.actionButton}`}
          disabled={isLoading}
        >
          <i className="bi bi-send-fill text-primary fs-5 me-2"></i>
          {isLoading ? "Đang đăng..." : "Đăng"}
        </button>
      </div>
    </div>
  );
}