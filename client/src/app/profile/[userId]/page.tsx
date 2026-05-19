"use client";

import React, { useEffect, useState, use } from "react";
import styles from "./profile.module.css";
import userService, { UserProfileResponse } from "@/services/user.service";
import friendshipsService from "@/services/friendships.service";
import { PostResponse, User } from "@/types/database";
import PostItem from "@/app/components/PostItem";
import getImageUrl from "@/util/getImageUrl";
import { toast } from "react-toastify";
import { useRouter } from "next/navigation";
import {FriendUser} from "@/types/database"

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
  const [showAllFriends, setShowAllFriends] = useState(false);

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
          userService.getUserFriends(userId).catch(() => [] as FriendUser[]), // Fallback in case endpoint is missing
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

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    toast.success("Đã sao chép liên kết trang cá nhân!");
  };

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
      } else if (profile.friendshipStatus === "accepted" || profile.friendshipStatus === "friends") {
        await friendshipsService.removeFriendOrDecline(userId);
        setProfile({ ...profile, friendshipStatus: "none" });
        toast.info("Đã hủy kết bạn");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Có lỗi xảy ra"));
    }
  };

  const renderFriendButton = () => {
    if (!profile || !currentUser || profile.id === currentUser.id) return null;

    if (profile.friendshipStatus === "none") {
      return (
        <button className="btn btn-primary" onClick={handleFriendAction}>
          <i className="bi bi-person-plus-fill me-2"></i> Thêm bạn bè
        </button>
      );
    } else if (profile.friendshipStatus === "pending") {
      return (
        <button className="btn btn-secondary" onClick={handleFriendAction}>
          <i className="bi bi-person-dash-fill me-2"></i> Hủy yêu cầu
        </button>
      );
    } else if (profile.friendshipStatus === "accepted" || profile.friendshipStatus === "friends") {
      return (
        <button className="btn btn-danger" onClick={handleFriendAction}>
          <i className="bi bi-person-x-fill me-2"></i> Hủy kết bạn
        </button>
      );
    }
    return null;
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
      {/* Profile Header */}
      <div className={styles.profileHeader}>
        <div className={styles.avatarWrapper}>
          <img
            src={
              profile.avatarUrl
                ? getImageUrl(profile.avatarUrl)
                : `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.fullName)}&background=random`
            }
            alt={profile.fullName}
            className={styles.avatar}
          />
        </div>
        <h2 className={styles.fullName}>{profile.fullName}</h2>
        {profile.bio ? <p className={styles.bio}>{profile.bio}</p> : <small>Chưa có tiểu sử</small>}

        <div className={styles.actionButtons}>
          <button className="btn btn-outline-secondary" onClick={handleCopyLink}>
            <i className="bi bi-link-45deg me-2"></i> Sao chép liên kết
          </button>
          {renderFriendButton()}
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="row">
        {/* Left Column - Friends */}
        <div className="col-12 col-md-5 col-lg-4">
          <div className={styles.friendsCard}>
            <div className={styles.friendsHeader}>
              <h4>Bạn bè</h4>
              <span className={styles.friendsCount}>{friends.length} người bạn</span>
            </div>
            
            {friends.length > 0 ? (
              <>
                <div className={styles.friendGrid}>
                  {(showAllFriends ? friends : friends.slice(0, 6)).map((friend) => (
                    <div 
                      key={friend.id} 
                      className={styles.friendUFriendUser} 
                      onClick={() => navigate.push(`/profile/${friend.id}`)}
                    >
                      <div className={styles.friendAvatarWrapper}>
                        <img 
                          src={
                            friend.avatarUrl 
                              ? getImageUrl(friend.avatarUrl) 
                              : `https://ui-avatars.com/api/?name=${encodeURIComponent(friend.fullName)}&background=random`
                          } 
                          alt={friend.fullName} 
                          className={styles.friendAvatar} 
                        />
                      </div>
                      <span className={styles.friendName}>{friend.fullName}</span>
                    </div>
                  ))}
                </div>
                {!showAllFriends && friends.length > 6 && (
                  <button 
                    className={`btn btn-light ${styles.seeAllBtn}`}
                    onClick={() => setShowAllFriends(true)}
                  >
                    Xem tất cả bạn bè
                  </button>
                )}
                {showAllFriends && friends.length > 6 && (
                  <button 
                    className={`btn btn-light ${styles.seeAllBtn}`}
                    onClick={() => setShowAllFriends(false)}
                  >
                    Ẩn bớt
                  </button>
                )}
              </>
            ) : (
              <div className="text-center text-muted py-3">
                <p className="mb-0">Chưa có bạn bè</p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column - Timeline */}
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
