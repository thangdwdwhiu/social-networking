"use client";

import React, { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import postService from "@/services/post.service";
import { PostResponse } from "@/types/database";
import PostItem from "@/app/components/PostItem";
import { toast } from "react-toastify";

export default function PostDetailPage({ params }: { params: Promise<{ postId: string }> }) {
  const { postId } = use(params);
  const [post, setPost] = useState<PostResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useRouter();

  useEffect(() => {
    if (!postId) return;
    setLoading(true);
    postService.getPostById(Number(postId))
      .then(setPost)
      .catch(() => {
        toast.error("Bài viết không tồn tại hoặc đã bị xóa");
        navigate.push("/");
      })
      .finally(() => setLoading(false));
  }, [postId, navigate]);

  if (loading) {
    return (
      <div className="container mt-4 text-center">
        <div className="spinner-border text-primary" role="status" />
      </div>
    );
  }

  if (!post) return null;

  return (
    <div className="container mt-4" style={{ maxWidth: 680 }}>
      <PostItem postData={post} />
    </div>
  );
}
