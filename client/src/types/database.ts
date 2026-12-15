export interface User {
  id: number;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  bio: string | null;
  createdAt: string;
  hasPassword: boolean;
  role?: "USER" | "ADMIN";
}

export interface Post {
  id: number;
  userId: number;
  content: string;
  image_url: string | null;
  createdAt: string;
}

export interface Comment {
  id: number;
  post_id: number;
  userId: number;
  content: string;
  createdAt: string;
}
export interface FriendUser {
  id: number;
  fullName: string;
  avatarUrl: string;
  bio: string | null;
  friendSince: string;
}
export type PostReaction = "LIKE" | "LOVE" | "HAHA" | "WOW" | "SAD" | "ANGRY";
export type PostVisibility = "PUBLIC" | "FRIENDS" | "PRIVATE" | "CUSTOM";
export type PostMediaType = "IMAGE" | "VIDEO";

export interface PostMedia {
  id?: number | null;
  type: PostMediaType;
  url: string;
  thumbnailUrl?: string | null;
  duration?: number | null;
  position?: number | null;
}

export interface Like {
  id: number;
  postId: number;
  userId: number;
  createdAt: string;
}


// Thêm vào cuối file database.ts
export interface PostResponse {
  id: number;
  content: string;
  imageUrl: string | null;
  videoUrl: string | null;
  videoThumbnail: string | null;
  videoDuration: number | null;
  visibility?: PostVisibility;
  media?: PostMedia[];
  hashtags?: string[];
  audienceUserIds?: number[];
  createdAt: string;
  author: {
    id: number;
    fullName: string;
    avatarUrl: string | null;
  };
  likes: { userId: number; reaction?: PostReaction }[];
  comments: {
    imageUrl?: string | null;
    id: number;
    content: string;
    createdAt: string;
    author: {
      id: number;
      fullName: string;
      avatarUrl: string | null;
    }
  }[];
}