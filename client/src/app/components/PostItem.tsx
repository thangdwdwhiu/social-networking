"use client";

import React, { useEffect, useState } from "react";
import styles from "@/app/page.module.css";
import { PostResponse, User } from "@/types/database";
import getImageUrl from "@/util/getImageUrl";
import { formatDateToVietnam } from "@/util/formatDate";
import { toast } from "react-toastify";
import postService from "@/services/post.service";
import { useRouter } from "next/navigation";

interface PostItemProps {
  postData: PostResponse;
}

export default function PostItem({ postData }: PostItemProps) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  const [likes, setLikes] = useState<{ userId: number }[]>(postData.likes);
  const [comments, setComments] = useState(postData.comments);
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState("");
  const navigate = useRouter();

  // lấy user từ localStorage
  useEffect(() => {
    const userJson = localStorage.getItem("user");

    if (userJson) {
      setCurrentUser(JSON.parse(userJson));
    }
  }, []);

  // kiểm tra đã like hay chưa
  const hasLiked = currentUser
    ? likes.some((like) => like.userId === currentUser.id)
    : false;

  // LIKE / UNLIKE
  const handleLike = async (postId: number) => {
    if (!currentUser) return;

    const isLiked = likes.some((like) => like.userId === currentUser.id);

    try {
      if (isLiked) {
        // UNLIKE
        await postService.unlike(postId);

        setLikes((prev) =>
          prev.filter((like) => like.userId !== currentUser.id)
        );
      } else {
        // LIKE
        await postService.like(postId);

        setLikes((prev) => [...prev, { userId: currentUser.id }]);
      }
    } catch (err: any) {
      toast.error(err?.message || "Có lỗi xảy ra khi like");
      console.log(err);
    }
  };

  // COMMENT
  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!commentText.trim() || !currentUser) return;

    const newComment = {
      id: Date.now(),
      content: commentText,
      createdAt: new Date().toISOString(),
      author: {
        id: currentUser.id,
        fullName: currentUser.fullName,
        avatarUrl: currentUser.avatarUrl,
      },
    };

    try {
      await postService.comment(commentText, postData.id);
      setComments((prev) => [...prev, newComment]);
      setCommentText("");
    } catch (err: any) { 
      toast.error(err?.message || "Có lỗi xảy ra khi bình luận");
      console.log(err);
    }
  };

  const timeString = formatDateToVietnam(postData.createdAt);

  return (
    <div className={styles.postCard}>
      {/* Header */}
      <div className="d-flex align-items-center mb-3">
        <img
          onClick={() => navigate.push(`profile/${postData.author.id}`)}
          // ✅ Đã fix: Kiểm tra null trước khi gọi hàm getImageUrl
          src={postData.author.avatarUrl ? getImageUrl(postData.author.avatarUrl) : "/avatar.jpg"}
          alt="Avatar"
          className={`${styles.avatar} me-2`}
          style={{ cursor: "pointer" }}
        />
        <div>
          <h6 
            className="mb-0 fw-bold" 
            style={{ cursor: "pointer" }}
            onClick={() => navigate.push(`profile/${postData.author.id}`)}
          >
            {postData.author.fullName}
          </h6>
          <small className="text-muted">{timeString}</small>
        </div>
      </div>

      {/* Content */}
      <div className="mb-3">
        <p className="mb-2">{postData.content}</p>
        {postData.imageUrl && (
          <img
            src={getImageUrl(postData.imageUrl)}
            alt="Post"
            className={styles.postImage}
          />
        )}
      </div>

      {/* Stats */}
      <div className="d-flex justify-content-between text-muted small mb-2 px-1">
        <span>
          <i className="bi bi-hand-thumbs-up-fill text-black"></i>{" "}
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
          onClick={() => handleLike(postData.id)}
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
          onClick={() => setShowComments((prev) => !prev)}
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
                // ✅ Đã fix: Kiểm tra null trước khi gọi hàm
                src={comment.author.avatarUrl ? getImageUrl(comment.author.avatarUrl) : "/avatar.jpg"}
                className={`${styles.avatar} me-2`}
                style={{ width: "32px", height: "32px", cursor: "pointer" }}
                onClick={() => navigate.push(`profile/${comment.author.id}`)}
                alt=""
              />
              <div className={styles.commentBox}>
                <strong
                  className="d-block text-dark"
                  style={{ fontSize: "0.85rem", cursor: "pointer" }}
                  onClick={() => navigate.push(`profile/${comment.author.id}`)}
                >
                  {comment.author.fullName}
                </strong>
                <span style={{ fontSize: "0.9rem" }}>{comment.content}</span>
              </div>
            </div>
          ))}

          <form onSubmit={handleComment} className="d-flex mt-2">
            <img
              // ✅ Đã fix: Kiểm tra null trước khi gọi hàm
              src={currentUser?.avatarUrl ? getImageUrl(currentUser.avatarUrl) : "/avatar.jpg"}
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
                onChange={(e) => setCommentText(e.target.value)}
              />
              <button className="btn input-group-text" type="submit">
                <i className="bi bi-send text-primary"></i>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}