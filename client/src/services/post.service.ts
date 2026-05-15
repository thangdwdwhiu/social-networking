import api from "@/lib/api";
import { PostResponse } from "@/types/database";

class PostService {
  async getAllPosts(cookie?: string): Promise<PostResponse[]> {
    return api<PostResponse[]>("/posts", {
      credentials: "include",
      cookie,
    });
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
}

const postService = new PostService();
export default postService;