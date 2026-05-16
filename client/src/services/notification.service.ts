import api from "@/lib/api";
import { Notification } from "@/types/socket";

class NotificationService {
  async getNotifications(): Promise<Notification[]> {
    return api<Notification[]>("/notifications", {
      credentials: "include",
    });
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
}

export default new NotificationService();
