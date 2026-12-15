"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import searchService, { SearchUserResponse } from "@/services/search.service";
import { PostResponse } from "@/types/database";
import PostItem from "@/app/components/PostItem";
import UserSearchItem from "./components/UserSearchItem";
import styles from "./search.module.css";
import { toast } from "react-toastify";

const getErrorMessage = (error: unknown, fallback: string) => {
  return error instanceof Error ? error.message : fallback;
};

function SearchContent() {
  const searchParams = useSearchParams();
  const q = searchParams.get("q") || "";

  const [activeTab, setActiveTab] = useState<"users" | "posts">("users");
  const [users, setUsers] = useState<SearchUserResponse[]>([]);
  const [posts, setPosts] = useState<PostResponse[]>([]);
  const [loading, setLoading] = useState(false);

  const handlePostDeleted = (postId: number) => {
    setPosts((prev) => prev.filter((post) => post.id !== postId));
  };

  const handlePostUpdated = (updatedPost: PostResponse) => {
    setPosts((prev) =>
      prev.map((post) => (post.id === updatedPost.id ? { ...post, ...updatedPost } : post))
    );
  };

  useEffect(() => {
    if (!q) return;

    const fetchData = async () => {
      setLoading(true);
      try {
        if (activeTab === "users") {
          const data = await searchService.searchUsers(q);
          setUsers(data);
        } else {
          const data = await searchService.searchPosts(q);
          setPosts(data);
        }
      } catch (error) {
        toast.error(getErrorMessage(error, "Có lỗi xảy ra khi tìm kiếm"));
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [q, activeTab]);

  return (
    <div className={styles.container}>
      <h3 className={styles.header}>
        <i className="bi bi-search me-2"></i>
        Kết quả tìm kiếm cho: <span className="text-dark">&quot;{q}&quot;</span>
      </h3>

      {/* Tabs */}
      <ul className={`nav nav-pills mb-4 ${styles.navPills}`}>
        <li className="nav-item">
          <button
            className={`nav-link ${styles.navLink} ${activeTab === "users" ? styles.active : ""}`}
            onClick={() => setActiveTab("users")}
          >
            <i className="bi bi-people-fill me-2"></i>
            Mọi người
          </button>
        </li>
        <li className="nav-item">
          <button
            className={`nav-link ${styles.navLink} ${activeTab === "posts" ? styles.active : ""}`}
            onClick={() => setActiveTab("posts")}
          >
            <i className="bi bi-file-post me-2"></i>
            Bài viết
          </button>
        </li>
      </ul>

      {/* Content */}
      <div className={styles.tabContent}>
        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
          </div>
        ) : activeTab === "users" ? (
          users.length > 0 ? (
            <div className="row">
              {users.map((user) => (
                <div className="col-12 col-md-6" key={user.id}>
                  <UserSearchItem user={user} />
                </div>
              ))}
            </div>
          ) : (
            <div className={styles.emptyState}>
              <i className="bi bi-person-x fs-1 text-muted d-block mb-3"></i>
              <h5>Không tìm thấy người dùng nào</h5>
              <p>Thử tìm kiếm với một từ khóa khác.</p>
            </div>
          )
        ) : (
          posts.length > 0 ? (
            <div className="row justify-content-center">
              <div className="col-12 col-md-8">
                {posts.map((post) => (
                  <PostItem
                    key={post.id}
                    postData={post}
                    onPostDeleted={handlePostDeleted}
                    onPostUpdated={handlePostUpdated}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className={styles.emptyState}>
              <i className="bi bi-journal-x fs-1 text-muted d-block mb-3"></i>
              <h5>Không tìm thấy bài viết nào</h5>
              <p>Thử tìm kiếm với một từ khóa khác.</p>
            </div>
          )
        )}
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={
      <div className="text-center py-5">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Loading...</span>
        </div>
      </div>
    }>
      <SearchContent />
    </Suspense>
  );
}
