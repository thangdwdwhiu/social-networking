export interface CurrentUser {
  id: number;
  fullName: string;
  email: string;
  avatarUrl: string;
  bio: string | null;
  createdAt: string;
}