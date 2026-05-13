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
  createdAt: string;
  author: {
    id: number;
    fullName: string;
    avatarUrl: string | null;
  };
  likes: { userId: number }[];
  comments: {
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