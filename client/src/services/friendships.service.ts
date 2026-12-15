import api from "@/lib/api";

export interface RequestItem {
  requesterId: number;
  status: string;
  user: { id: number; fullName: string; avatarUrl?: string; isOnline?: boolean; lastSeen?: string };
}

export interface FriendItem {
  friendId: number;
  user: { id: number; fullName: string; avatarUrl?: string; isOnline?: boolean; lastSeen?: string };
  acceptedAt?: string | null;
}

export interface SuggestionItem {
  id: number;
  fullName: string;
  avatarUrl?: string;
  mutualCount: number;
  isOnline: boolean;
}

class FriendshipsService {
  async getRequests(): Promise<RequestItem[]> {
    return api<RequestItem[]>("/friendships/requests", {
      credentials: "include",
    });
  }

  async getFriends(): Promise<FriendItem[]> {
    return api<FriendItem[]>("/friendships", {
      credentials: "include",
    });
  }

  async getSuggestions(): Promise<SuggestionItem[]> {
    return api<SuggestionItem[]>("/friendships/suggestions", {
      credentials: "include",
    });
  }

  async sendRequest(targetUserId: number) {
    return api(`/friendships/${targetUserId}`, {
      method: "POST",
      credentials: "include",
    });
  }

  async acceptRequest(requesterId: number) {
    return api(`/friendships/${requesterId}/accept`, {
      method: "PUT",
      credentials: "include",
    });
  }

  async removeFriendOrDecline(targetUserId: number) {
    return api(`/friendships/${targetUserId}`, {
      method: "DELETE",
      credentials: "include",
    });
  }
}

export default new FriendshipsService();
