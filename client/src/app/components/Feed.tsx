"use client";

import React, { useEffect, useState } from "react";
import styles from "@/app/page.module.css";
import CreatePost from "@/app/components/CreatePost";
import PostItem from "@/app/components/PostItem";
import { PostResponse } from "@/types/database";
import postService from "@/services/post.service";

interface FeedProps {
  initialPosts: PostResponse[];
}

export default function Feed({ initialPosts }: FeedProps) {
  const [posts, setPosts] = useState<PostResponse[]>(initialPosts);
  const [isLoading, setIsLoading] = useState(initialPosts.length === 0);

  useEffect(() => {
    let cancelled = false;

    const loadPosts = async () => {
      try {
        const data = await postService.getAllPosts();
        if (!cancelled) {
          setPosts(data);
        }
      } catch (error) {
        console.error("Error loading posts:", error);
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    loadPosts();

    return () => {
      cancelled = true;
    };
  }, []);

  const handlePostCreated = (newPost: PostResponse) => {
    setPosts((prev) => [newPost, ...prev]);
  };

  const handlePostDeleted = (postId: number) => {
    setPosts((prev) => prev.filter((post) => post.id !== postId));
  };

  const handlePostUpdated = (postId: number, content: string) => {
    setPosts((prev) =>
      prev.map((post) => (post.id === postId ? { ...post, content } : post))
    );
  };

  return (
    <div className={styles.feedContainer}>
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-12 col-md-8 col-lg-6">
            <CreatePost onPostCreated={handlePostCreated} />

            {isLoading && (
              <div>
                <p>Dang tai bai viet...</p>
              </div>
            )}

            {!isLoading && posts.length === 0 && (
              <div>
                <p>Chưa có bài viết nào để hiển thị ....</p>
              </div>
            )}

            {posts.map((postData: PostResponse) => (
              <PostItem
                key={postData.id}
                postData={postData}
                onPostDeleted={handlePostDeleted}
                onPostUpdated={handlePostUpdated}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
