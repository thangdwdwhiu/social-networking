import api from "@/lib/api";
import { Notification } from "@/types/socket";

class NotificationService {
  async getNotifications(page?: number, size?: number): Promise<{ notifications: Notification[]; hasMore: boolean }> {
    if (page && size) {
      return api<{ notifications: Notification[]; hasMore: boolean }>(`/notifications?page=${page}&size=${size}`, {
        credentials: "include",
      });
    }
    const data = await api<Notification[]>("/notifications", {
      credentials: "include",
    });
    return { notifications: data, hasMore: false };
  }

  async markAsRead(notificationId: number) {
    return api(`/notifications/${notificationId}/read`, {
      method: "PUT",
      credentials: "include",
    });
  }

  async markAllAsRead() {
    return api("/notifications/read-all", {
      method: "PUT",
      credentials: "include",
    });
  }

  async deleteNotification(notificationId: number) {
    return api(`/notifications/${notificationId}`, {
      method: "DELETE",
      credentials: "include",
    });
  }

  async deleteAllNotifications() {
    return api<{ success: boolean; deleted: number }>("/notifications", {
      method: "DELETE",
      credentials: "include",
    });
  }
}

export default new NotificationService();
