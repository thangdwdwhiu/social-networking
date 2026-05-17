import api from "@/lib/api";
import { PostResponse } from "@/types/database";

export interface UserProfileResponse {
  id: number;
  fullName: string;
  avatarUrl: string | null;
  bio: string | null;
  createdAt: string;
  friendshipStatus: "none" | "pending" | "accepted" | "friends" | "blocked";
}

class UserService {
  async getUserProfile(userId: number): Promise<UserProfileResponse> {
    return api<UserProfileResponse>(`/users/${userId}`, {
      credentials: "include",
    });
  }

  async getUserPosts(userId: number): Promise<PostResponse[]> {
    return api<PostResponse[]>(`/users/${userId}/posts`, {
      credentials: "include",
    });
  }
}

const userService = new UserService();
export default userService;
