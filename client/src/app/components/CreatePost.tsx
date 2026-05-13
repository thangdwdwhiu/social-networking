"use client";

import React, { useEffect, useState } from "react";
import styles from "@/app/page.module.css";
import { User } from "@/types/database";
import getImageUrl from "@/util/getImageUrl";

export default function CreatePost() {
  const [content, setContent] = useState("");

  const [currentUser, setCurrentUser] = useState<User | null>(null);

  useEffect(() => {
    const userJson = localStorage.getItem("user");

    if (userJson) {
      setCurrentUser(JSON.parse(userJson));
      console.log(JSON.parse(userJson))
    }
  }, []);

  const handlePost = () => {
    if (!content.trim()) return;
    alert(`Đang gửi API đăng bài: ${content}`);
    setContent("");
  };

  return (
    <div className={styles.postCard}>
      <div className="d-flex align-items-center mb-3">

        <img
          src={getImageUrl(currentUser?.avatarUrl) || "/avatar.jpg"}
          alt="Avatar"
          className={`${styles.avatar} me-2`}
        />

        <input
          type="text"
          className={`form-control ${styles.createInput}`}
          placeholder={`${currentUser?.fullName} ơi ,bạn đang nghĩ gì thế?`}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handlePost()}
        />
      </div>

      <hr className="text-muted opacity-25 my-2" />

      <div className="d-flex justify-content-between">
        <button className={`btn w-50 ${styles.actionButton}`}>
          <i className="bi bi-images text-success fs-5 me-2"></i>
          Ảnh/Video
        </button>

        <button
          onClick={handlePost}
          className={`btn w-50 ${styles.actionButton}`}
        >
          <i className="bi bi-send-fill text-primary fs-5 me-2"></i>
          Đăng
        </button>
      </div>
    </div>
  );
}