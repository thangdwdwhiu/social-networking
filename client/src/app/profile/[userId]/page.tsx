"use client";

import React, { useEffect, useState, use } from "react";
import styles from "./profile.module.css";
import userService, { UserProfileResponse } from "@/services/user.service";
import friendshipsService from "@/services/friendships.service";
import { PostResponse, User, FriendUser } from "@/types/database";
import PostItem from "@/app/components/PostItem";
import { toast } from "react-toastify";
import { useRouter } from "next/navigation";

// Import các component con vừa tạo
import ProfileHeader from "./ProfileHeader";
import ProfileFriends from "./ProfileFriends";

const getErrorMessage = (error: unknown, fallback: string) => {
  return error instanceof Error ? error.message : fallback;
};

export default function ProfilePage({ params }: { params: Promise<{ userId: string }> }) {
  const resolvedParams = use(params);
  const userId = Number(resolvedParams.userId);
  const navigate = useRouter();

  const [profile, setProfile] = useState<UserProfileResponse | null>(null);
  const [posts, setPosts] = useState<PostResponse[]>([]);
  const [friends, setFriends] = useState<FriendUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  useEffect(() => {
    const userJson = localStorage.getItem("user");
    if (userJson) {
      setCurrentUser(JSON.parse(userJson));
    } else {
      navigate.push("/auth");
    }
  }, [navigate]);

  useEffect(() => {
    const fetchProfileData = async () => {
      setLoading(true);
      try {
        const [profileData, postsData, friendsData] = await Promise.all([
          userService.getUserProfile(userId),
          userService.getUserPosts(userId),
          userService.getUserFriends(userId).catch(() => [] as FriendUser[]),
        ]);
        setProfile(profileData);
        setPosts(postsData);
        setFriends(friendsData || []);
      } catch (error) {
        toast.error(getErrorMessage(error, "Lỗi khi tải thông tin người dùng"));
      } finally {
        setLoading(false);
      }
    };

    if (userId) {
      fetchProfileData();
    }
  }, [userId]);

  const handlePostDeleted = (postId: number) => {
    setPosts((prev) => prev.filter((post) => post.id !== postId));
  };

  const handlePostUpdated = (postId: number, content: string) => {
    setPosts((prev) =>
      prev.map((post) => (post.id === postId ? { ...post, content } : post))
    );
  };

  const handleFriendAction = async () => {
    if (!profile) return;

    try {
      if (profile.friendshipStatus === "none") {
        await friendshipsService.sendRequest(userId);
        setProfile({ ...profile, friendshipStatus: "pending" });
        toast.success("Đã gửi yêu cầu kết bạn");
      } else if (profile.friendshipStatus === "pending") {
        await friendshipsService.removeFriendOrDecline(userId);
        setProfile({ ...profile, friendshipStatus: "none" });
        toast.info("Đã hủy yêu cầu kết bạn");
      } else if (profile.friendshipStatus === "received") {
        await friendshipsService.removeFriendOrDecline(userId);
        setProfile({ ...profile, friendshipStatus: "none" });
        toast.info("Đã từ chối lời mời kết bạn");
      } else if (profile.friendshipStatus === "accepted" || profile.friendshipStatus === "friends") {
        await friendshipsService.removeFriendOrDecline(userId);
        setProfile({ ...profile, friendshipStatus: "none" });
        toast.info("Đã hủy kết bạn");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Có lỗi xảy ra"));
    }
  };

  const handleAcceptRequest = async () => {
    if (!profile) return;
    try {
      await friendshipsService.acceptRequest(userId);
      setProfile({ ...profile, friendshipStatus: "accepted" });
      toast.success("Đã chấp nhận lời mời kết bạn");
    } catch (error) {
      toast.error(getErrorMessage(error, "Có lỗi xảy ra"));
    }
  };

  if (loading) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Đang tải...</span>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className={styles.profileContainer}>
        <div className={styles.emptyState}>
          <i className="bi bi-person-x"></i>
          <h4>Không tìm thấy người dùng</h4>
          <p>Người dùng này có thể không tồn tại hoặc đã bị xóa.</p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.profileContainer}>
      {/* 1. Profile Header Component */}
      <ProfileHeader 
        profile={profile} 
        currentUser={currentUser} 
        onFriendAction={handleFriendAction}
        onAcceptRequest={handleAcceptRequest}
      />

      <div className="row">
        {/* 2. Left Column - Friends Component */}
        <div className="col-12 col-md-5 col-lg-4">
          <ProfileFriends friends={friends} />
        </div>

        {/* 3. Right Column - Timeline */}
        <div className="col-12 col-md-7 col-lg-8">
          <h4 className="mb-3">Bài viết</h4>
          <div className={styles.timeline}>
            {posts.length > 0 ? (
              posts.map((post) => (
                <PostItem
                  key={post.id}
                  postData={post}
                  onPostDeleted={handlePostDeleted}
                  onPostUpdated={handlePostUpdated}
                />
              ))
            ) : (
              <div className={styles.emptyState}>
                <i className="bi bi-journal-x"></i>
                <h5>Chưa có bài viết nào</h5>
                <p>Người dùng này chưa đăng bài viết nào trên dòng thời gian.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}