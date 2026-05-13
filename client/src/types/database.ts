export interface User {
  id: number;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  bio: string | null;
  createdAt: string;
}

export interface Post {
  id: number;
  user_id: number;
  content: string;
  image_url: string | null;
  createdAt: string;
}

export interface Comment {
  id: number;
  post_id: number;
  user_id: number;
  content: string;
  createdAt: string;
}

export interface Like {
  id: number;
  post_id: number;
  user_id: number;
  createdAt: string;
}


// Thêm vào cuối file database.ts
export interface PostResponse {
  id: number;
  content: string;
  imageUrl: string | null;
  createdAt: string;
  author: {
    id: number;
    fullName: string;
    avatarUrl: string | null;
  };
  likes: { user_id: number }[];
  comments: {
    id: number;
    content: string;
    created_at: string;
    author: {
      id: number;
      fullName: string;
      avatarUrl: string | null;
    }
  }[];
}