import { User, PostResponse } from '../types/database';

export const mockUsers: User[] = [
  {
    id: 1,
    fullName: "Đào Xuân Thắng",
    email: "thang@gmail.com",
  
    avatarUrl: "https://ui-avatars.com/api/?name=Thắng+Đào&background=0D8ABC&color=fff",
    bio: "Sinh viên IT",
    createdAt: "2026-05-12T08:00:00Z",
    hasPassword: true
  },
  {
    id: 2,
    fullName: "Nguyễn Văn A",
    email: "nva@gmail.com",
  
    avatarUrl: "https://ui-avatars.com/api/?name=Nguyễn+A&background=random",
    bio: null,
    createdAt: "2026-05-10T08:00:00Z",
    hasPassword: true
  }
];

// DỮ LIỆU ĐÃ GOM NHÓM (Mô phỏng API Backend trả về)
export const mockPostResponses: PostResponse[] = [
  {
    id: 101,
    content: "Đang code giao diện cho dự án Local Hub khu vực Nhổn. Anh em rảnh ra cổng trường ĐH Công Nghiệp làm cốc trà đá không nhỉ? ☕💻",
    imageUrl: null,
    videoUrl: null,
    videoThumbnail: null,
    videoDuration: null,
    createdAt: "2026-05-12T10:30:00Z",
    author: {
      id: 1,
      fullName: "Đào Xuân Thắng",
      avatarUrl: "https://ui-avatars.com/api/?name=Thắng+Đào&background=0D8ABC&color=fff"
    },
    likes: [
      { userId: 2 }
    ],
    comments: [
      {
        id: 1,
        content: "Đợi tí tui chạy ra ngay!",
        createdAt: "2026-05-12T10:35:00Z",
        author: {
          id: 2,
          fullName: "Nguyễn Văn A",
          avatarUrl: "https://ui-avatars.com/api/?name=Nguyễn+A&background=random"
        }
      }
    ]
  },
  {
    id: 102,
    content: "Vừa fix xong cái bug RBAC ám ảnh suốt 2 ngày trời...",
    imageUrl: "https://images.unsplash.com/photo-1555066931-4365d14bab8c?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80",
    videoUrl: null,
    videoThumbnail: null,
    videoDuration: null,
    createdAt: "2026-05-12T09:15:00Z",
    author: {
      id: 2,
      fullName: "Nguyễn Văn A",
      avatarUrl: "https://ui-avatars.com/api/?name=Nguyễn+A&background=random"
    },
    likes: [],
    comments: []
  }
];