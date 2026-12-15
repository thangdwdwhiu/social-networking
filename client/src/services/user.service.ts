import api from "@/lib/api";
import { FriendUser, PostResponse } from "@/types/database";
import { FriendItem } from "./friendships.service";

export interface UserProfileResponse {
  id: number;
  fullName: string;
  avatarUrl: string | null;
  bio: string | null;
  createdAt: string;
  friendshipStatus: "none" | "pending" | "received" | "accepted" | "friends" | "blocked";
  isOnline?: boolean;
  lastSeen?: string;
  blockedByMe?: boolean;
  hasBlockedMe?: boolean;
  canSendFriendRequest?: boolean;
  canMessage?: boolean;
}

export type MessagePrivacy = "EVERYONE" | "FRIENDS" | "NOBODY";
export type FriendRequestPrivacy = "EVERYONE" | "FRIENDS_OF_FRIENDS" | "NOBODY";

export interface PrivacySettings {
  whoCanMessage: MessagePrivacy;
  whoCanFriendRequest: FriendRequestPrivacy;
  showOnlineStatus: boolean;
}

export interface BlockedUser {
  id: number;
  fullName: string;
  avatarUrl: string | null;
  blockedAt?: string | null;
}

class UserService {
  async getUserProfile(userId: number): Promise<UserProfileResponse> {
    return api<UserProfileResponse>(`/users/${userId}`, {
      credentials: "include",
    });
  }

  async getUserFriends(userId: number): Promise<FriendUser[]> {
    return api<FriendUser[]>(`/users/${userId}/friends`, {
      credentials: "include",
    });
  }

  async getUserPosts(userId: number): Promise<PostResponse[]> {
    return api<PostResponse[]>(`/users/${userId}/posts`, {
      credentials: "include",
    });
  }

  async updateAvatar(formData: FormData): Promise<{ success: boolean; avatarUrl: string }> {
    return api<{ success: boolean; avatarUrl: string }>(`/users/me/avatar`, {
      method: "PUT",
      body: formData,
    });
  }

  async updateName(fullName: string): Promise<{ success: boolean; fullName: string }> {
    return api<{ success: boolean; fullName: string }>(`/users/me/name`, {
      method: "PUT",
      body: JSON.stringify({ fullName }),
    });
  }

  async updateBio(bio: string | null): Promise<{ success: boolean; bio: string | null }> {
    return api<{ success: boolean; bio: string | null }>(`/users/me/bio`, {
      method: "PUT",
      body: JSON.stringify({ bio }),
    });
  }

  async updatePassword(oldPassword: string, newPassword: string): Promise<{ success: boolean }> {
    return api<{ success: boolean }>(`/users/me/password`, {
      method: "PUT",
      body: JSON.stringify({ oldPassword, newPassword }),
    });
  }

  async getPrivacySettings(): Promise<PrivacySettings> {
    return api<PrivacySettings>(`/users/me/privacy`, {
      credentials: "include",
    });
  }

  async updatePrivacySettings(settings: PrivacySettings): Promise<PrivacySettings> {
    return api<PrivacySettings>(`/users/me/privacy`, {
      method: "PUT",
      credentials: "include",
      body: JSON.stringify(settings),
    });
  }

  async getBlockedUsers(): Promise<BlockedUser[]> {
    return api<BlockedUser[]>(`/blocks`, {
      credentials: "include",
    });
  }

  async blockUser(userId: number): Promise<{ success: boolean }> {
    return api<{ success: boolean }>(`/blocks/${userId}`, {
      method: "POST",
      credentials: "include",
    });
  }

  async unblockUser(userId: number): Promise<{ success: boolean }> {
    return api<{ success: boolean }>(`/blocks/${userId}`, {
      method: "DELETE",
      credentials: "include",
    });
  }
}

const userService = new UserService();
export default userService;
