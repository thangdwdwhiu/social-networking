import api from "@/lib/api";
import { PostResponse } from "@/types/database";

export interface SearchUserResponse {
  id: number;
  fullName: string;
  avatarUrl: string | null;
  friendshipStatus: "none" | "pending" | "friends";
}

class SearchService {
  async searchUsers(keyword: string): Promise<SearchUserResponse[]> {
    return api<SearchUserResponse[]>(`/search/users?q=${encodeURIComponent(keyword)}`, {
      credentials: "include",
    });
  }

  async searchPosts(keyword: string): Promise<PostResponse[]> {
    return api<PostResponse[]>(`/search/posts?q=${encodeURIComponent(keyword)}`, {
      credentials: "include",
    });
  }
}

const searchService = new SearchService();
export default searchService;