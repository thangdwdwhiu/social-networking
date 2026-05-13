"use client";

import React, { useEffect, useState } from "react";
import styles from "@/app/page.module.css";
import { PostResponse, User } from "@/types/database";
import getImageUrl from "@/util/getImageUrl";

interface PostItemProps {
  postData: PostResponse;
}

export default function PostItem({ postData }: PostItemProps) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  const [likes, setLikes] = useState<{ user_id: number }[]>(postData.likes);
  const [comments, setComments] = useState(postData.comments);
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState("");

  // lấy user từ localStorage
  useEffect(() => {
    const userJson = localStorage.getItem("user");

    if (userJson) {
      setCurrentUser(JSON.parse(userJson));
    }
  }, []);

  const hasLiked = currentUser
    ? likes.some((like) => like.user_id === currentUser.id)
    : false;

  const handleLike = () => {
    if (!currentUser) return;

    if (hasLiked) {
      setLikes(likes.filter((like) => like.user_id !== currentUser.id));
    } else {
      setLikes([...likes, { user_id: currentUser.id }]);
    }
  };

  const handleComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || !currentUser) return;

    const newComment = {
      id: Date.now(),
      content: commentText,
      created_at: new Date().toISOString(),
      author: {
        id: currentUser.id,
        fullName: currentUser.fullName,
        avatarUrl: currentUser.avatarUrl,
      },
    };

    setComments([...comments, newComment]);
    setCommentText("");
  };

  const timeString = new Date(postData.createdAt).toLocaleTimeString(
    "vi-VN",
    { hour: "2-digit", minute: "2-digit" }
  );

  return (
    <div className={styles.postCard}>
      {/* Header */}
      <div className="d-flex align-items-center mb-3">
        <img
          src={getImageUrl(postData.author.avatarUrl) ?? "/avatar.jpg"}
          alt="Avatar"
          className={`${styles.avatar} me-2`}
        />
        <div>
          <h6 className="mb-0 fw-bold">{postData.author.fullName}</h6>
          <small className="text-muted">{timeString}</small>
        </div>
      </div>

      {/* Content */}
      <div className="mb-3">
        <p className="mb-2">{postData.content}</p>
        {postData.imageUrl && (
          <img src={postData.imageUrl} alt="Post" className={styles.postImage} />
        )}
      </div>

      {/* Stats */}
      <div className="d-flex justify-content-between text-muted small mb-2 px-1">
        <span>
          <i className="bi bi-hand-thumbs-up-fill text-primary"></i>{" "}
          {likes.length}
        </span>

        <span
          style={{ cursor: "pointer" }}
          onClick={() => setShowComments(!showComments)}
        >
          {comments.length} bình luận
        </span>
      </div>

      <hr className="text-muted opacity-25 my-2" />

      {/* Actions */}
      <div className="d-flex justify-content-between">
        <button
          onClick={handleLike}
          className={`btn flex-fill d-flex align-items-center justify-content-center ${
            styles.actionButton
          } ${hasLiked ? styles.actionButtonActive : ""}`}
        >
          <i
            className={`bi ${
              hasLiked ? "bi-hand-thumbs-up-fill" : "bi-hand-thumbs-up"
            } me-2`}
          ></i>
          Thích
        </button>

        <button
          onClick={() => setShowComments(!showComments)}
          className={`btn flex-fill d-flex align-items-center justify-content-center ${styles.actionButton}`}
        >
          <i className="bi bi-chat me-2"></i>
          Bình luận
        </button>
      </div>

      {/* Comments */}
      {showComments && (
        <div className="mt-3 pt-3 border-top">
          {comments.map((comment) => (
            <div key={comment.id} className="d-flex mb-3">
              <img
                src={getImageUrl(comment.author.avatarUrl) || "/avatar.jpg"}
                className={`${styles.avatar} me-2`}
                style={{ width: "32px", height: "32px" }}
                alt=""
              />
              <div className={styles.commentBox}>
                <strong
                  className="d-block text-dark"
                  style={{ fontSize: "0.85rem" }}
                >
                  {comment.author.fullName}
                </strong>
                <span style={{ fontSize: "0.9rem" }}>
                  {comment.content}
                </span>
              </div>
            </div>
          ))}

          <form onSubmit={handleComment} className="d-flex mt-2">
            <img
              src={currentUser?.avatarUrl || "/avatar.jpg"}
              className={`${styles.avatar} me-2`}
              style={{ width: "32px", height: "32px" }}
              alt=""
            />

            <input
              type="text"
              className={`form-control ${styles.createInput} flex-fill`}
              placeholder="Viết bình luận..."
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
            />
          </form>
        </div>
      )}
    </div>
  );
}