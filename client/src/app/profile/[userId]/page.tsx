"use client";

import React, { useEffect, useState, use } from "react";
import styles from "./profile.module.css";
import userService, { UserProfileResponse } from "@/services/user.service";
import friendshipsService from "@/services/friendships.service";
import { PostResponse, User, FriendUser } from "@/types/database";
import PostItem from "@/app/components/PostItem";
import { toast } from "react-toastify";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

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
  const [profileUnavailable, setProfileUnavailable] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [blockBusy, setBlockBusy] = useState(false);
  const { currentUser, setCurrentUser } = useAuth();

  useEffect(() => {
    if (!currentUser) {
      navigate.push("/auth");
    }
  }, [currentUser, navigate]);

  useEffect(() => {
    const fetchProfileData = async () => {
      setLoading(true);
      setProfileUnavailable(false);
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
        const message = getErrorMessage(error, "");
        if (message.includes("Trang cá nhân không có sẵn") || message.includes("không có sẵn")) {
          setProfileUnavailable(true);
          setProfile(null);
          setPosts([]);
          setFriends([]);
        } else {
          toast.error(message || "Lỗi khi tải thông tin người dùng");
        }
      } finally {
        setLoading(false);
      }
    };

    if (userId) {
      fetchProfileData();
    }
  }, [userId, refreshKey]);

  const handleToggleBlock = async () => {
    if (!profile) return;
    const blocking = !profile.blockedByMe;
    if (blocking && !window.confirm(`Chặn ${profile.fullName}? Người này sẽ không thể nhắn tin, kết bạn hoặc xem bài viết của bạn.`)) {
      return;
    }
    setBlockBusy(true);
    try {
      if (blocking) {
        await userService.blockUser(profile.id);
        toast.success(`Đã chặn ${profile.fullName}`);
      } else {
        await userService.unblockUser(profile.id);
        toast.success(`Đã bỏ chặn ${profile.fullName}`);
      }
      setRefreshKey((prev) => prev + 1);
    } catch (error) {
      toast.error(getErrorMessage(error, blocking ? "Không thể chặn người dùng" : "Không thể bỏ chặn"));
    } finally {
      setBlockBusy(false);
    }
  };

  const handlePostDeleted = (postId: number) => {
    setPosts((prev) => prev.filter((post) => post.id !== postId));
  };

  const handlePostUpdated = (updatedPost: PostResponse) => {
    setPosts((prev) =>
      prev.map((post) => (post.id === updatedPost.id ? { ...post, ...updatedPost } : post))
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

  const persistCurrentUser = (updated: User) => {
    setCurrentUser(updated);
    localStorage.setItem("user", JSON.stringify(updated));
    window.dispatchEvent(new StorageEvent("storage", {
      key: "user",
      newValue: JSON.stringify(updated),
    }));
  };

  const handleUploadAvatar = async (file: File): Promise<boolean> => {
    if (!profile) return false;
    try {
      const formData = new FormData();
      formData.append("image", file);
      const res = await userService.updateAvatar(formData);
      if (!res.success) return false;
      setProfile(prev => prev ? { ...prev, avatarUrl: res.avatarUrl } : prev);
      if (currentUser) {
        persistCurrentUser({ ...currentUser, avatarUrl: res.avatarUrl });
      }
      toast.success("Cập nhật ảnh đại diện thành công!");
      return true;
    } catch (error) {
      toast.error(getErrorMessage(error, "Lỗi cập nhật ảnh đại diện"));
      return false;
    }
  };

  const handleSaveProfile = async (fullName: string, bio: string | null): Promise<boolean> => {
    if (!profile) return false;
    try {
      const nameRes = await userService.updateName(fullName);
      const bioRes = await userService.updateBio(bio);
      if (!nameRes.success || !bioRes.success) return false;
      setProfile(prev => prev ? { ...prev, fullName: nameRes.fullName, bio: bioRes.bio } : prev);
      if (currentUser) {
        persistCurrentUser({
          ...currentUser,
          fullName: nameRes.fullName,
          bio: bioRes.bio,
        });
      }
      toast.success("Cập nhật thông tin thành công!");
      return true;
    } catch (error) {
      toast.error(getErrorMessage(error, "Lỗi cập nhật thông tin"));
      return false;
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

  if (profileUnavailable) {
    return (
      <div className={styles.profileContainer}>
        <div className={styles.emptyState}>
          <i className="bi bi-person-x"></i>
          <h4>Trang cá nhân không có sẵn</h4>
          <p>
            Trang cá nhân này hiện không thể xem. Nếu bạn đã chặn người này, hãy gỡ chặn trong
            Cài đặt → Quyền riêng tư để xem lại.
          </p>
          <a href="/settings" className="btn btn-outline-primary mt-2">
            <i className="bi bi-shield-lock me-2"></i>
            Mở cài đặt quyền riêng tư
          </a>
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
        isOwnProfile={Boolean(currentUser && currentUser.id === profile.id)}
        onUploadAvatar={handleUploadAvatar}
        onSaveProfile={handleSaveProfile}
        onToggleBlock={handleToggleBlock}
        blockBusy={blockBusy}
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