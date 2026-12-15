import api, { resolveApiBaseUrl } from "@/lib/api";
import { PostReaction, PostResponse } from "@/types/database";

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

export interface LikerUser {
  userId: number;
  fullName: string;
  avatarUrl: string | null;
  reaction?: PostReaction;
}

export interface LikersPageResponse {
  likers: LikerUser[];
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

  async getPostLikers(postId: number, page: number = 1, size: number = 20): Promise<LikersPageResponse> {
    return api<LikersPageResponse>(`/posts/${postId}/likes?page=${page}&size=${size}`, {
      credentials: "include",
    });
  }

  async like(postId: number) {
    return api(`/posts/${postId}/like`, {
      method: "POST",
      credentials: "include",
    })
  }
  async react(postId: number, reaction: PostReaction) {
    return api<{ success: boolean; reaction: PostReaction }>(`/posts/${postId}/reaction/${reaction}`, {
      method: "PUT",
      credentials: "include",
    });
  }

  async unlike(postId: number) {
    return api(`/posts/${postId}/unlike`, {
      method: "POST",
      credentials: "include",
    })
  }
  async comment(content: string, postId: number, image?: File | null) {
    if (image) {
      const form = new FormData(); form.append("content", content); form.append("image", image);
      return api(`/posts/${postId}/comments`, {method: "POST", body: form, credentials: "include"});
    }
    return api(`/posts/${postId}/comments`, {
      method: "POST",
      credentials: "include",
      body: JSON.stringify({content})
    })
  }
  async createPost(formData: FormData, onProgress?: (pct: number) => void): Promise<PostResponse> {
    if (!onProgress) {
      return api<PostResponse>("/posts", {
        method: "POST",
        credentials: "include",
        body: formData,
      });
    }
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${resolveApiBaseUrl()}/posts`);
      xhr.withCredentials = true;
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      };
      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data);
          } else {
            reject(new Error(data?.message || "Upload failed"));
          }
        } catch {
          const statusText = xhr.statusText || `HTTP ${xhr.status}`;
          reject(new Error(statusText));
        }
      };
      xhr.onerror = () => reject(new Error("Không thể kết nối tới máy chủ"));
      xhr.send(formData);
    });
  }

  async editPostContent(postId: number, content: string): Promise<EditPostResponse> {
    return api<EditPostResponse>(`/posts/${postId}`, {
      method: "PATCH",
      credentials: "include",
      body: JSON.stringify({ content }),
    });
  }

  async updatePost(postId: number, formData: FormData): Promise<PostResponse> {
    return api<PostResponse>(`/posts/${postId}`, {
      method: "PATCH",
      credentials: "include",
      body: formData,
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
