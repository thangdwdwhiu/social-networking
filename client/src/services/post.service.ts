import api from "@/lib/api";
import { PostResponse } from "@/types/database";

export interface EditPostResponse {
  success: boolean;
  id: number;
  content: string;
}

export interface DeleteResponse {
  success: boolean;
  message: string;
}

export interface FeedPageResponse {
  posts: PostResponse[];
  hasMore: boolean;
}

class PostService {
  async getFeedPosts(page: number = 1, size: number = 10): Promise<FeedPageResponse> {
    return api<FeedPageResponse>(`/posts?page=${page}&size=${size}`, {
      credentials: "include",
    });
  }

  async getPostById(postId: number): Promise<PostResponse> {
    return api<PostResponse>(`/posts/${postId}`, { credentials: "include" });
  }
  async like(postId: number) {
    return api(`/posts/${postId}/like`, {
      method: "POST",
      credentials: "include",
    })
  }
    async unlike(postId: number) {
    return api(`/posts/${postId}/unlike`, {
      method: "POST",
      credentials: "include",
    })
  }
  async comment(content: string, postId: number) {
    return api(`/posts/${postId}/comments`, {
      method: "POST",
      credentials: "include",
      body: JSON.stringify({content})
    })
  }
  async createPost(formData: FormData): Promise<PostResponse> {
    return api<PostResponse>("/posts", {
      method: "POST",
      credentials: "include",
      body: formData,
    })
  }

  async editPostContent(postId: number, content: string): Promise<EditPostResponse> {
    return api<EditPostResponse>(`/posts/${postId}`, {
      method: "PATCH",
      credentials: "include",
      body: JSON.stringify({ content }),
    });
  }

  async deletePost(postId: number): Promise<DeleteResponse> {
    return api<DeleteResponse>(`/posts/${postId}`, {
      method: "DELETE",
      credentials: "include",
    });
  }

  async deleteComment(postId: number, commentId: number): Promise<DeleteResponse> {
    return api<DeleteResponse>(`/posts/${postId}/comments/${commentId}`, {
      method: "DELETE",
      credentials: "include",
    });
  }
}

const postService = new PostService();
export default postService;
