"use client";

import { useEffect, useRef, useState } from "react";
import { useSocket } from "@/context/SocketContext";
import notificationService from "@/services/notification.service";
import styles from "./notifications.module.css";
import getImageUrl from "@/util/getImageUrl";
import { formatDateToVietnam } from "@/util/formatDate";
import { Notification } from "@/types/socket";
import getTypeInfo from "@/util/getTypeInfo";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";

function getNotifPath(type: string, targetId: number): string {
  switch (type) {
    case "mention": return `/chat?group=${targetId}`;
    case "like":
    case "comment":
    case "newPost":
      return `/post/${targetId}`;
    case "friendRequest":
    case "friendAccepted":
      return `/profile/${targetId}`;
    default:
      return "/notifications";
  }
}

export default function NotificationsPage() {
  const {
    notifications,
    unreadNotifCount,
    setNotifications,
    hasMoreNotifs,
    loadMoreNotifs,
    notifLoadingMore,
    resetNotifCount,
  } = useSocket();
  const navigate = useRouter();
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);

  useEffect(() => {
    if (!hasMoreNotifs) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMoreNotifs();
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreNotifs, loadMoreNotifs]);

  const markNotificationRead = async (notif: Notification) => {
    if (notif.isRead) return;
    setNotifications((prev) =>
      prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
    );
    try {
      await notificationService.markAsRead(notif.id);
    } catch (error) {
      console.error("Error marking notification as read:", error);
    }
  };

  const handleMarkAsRead = async (notif: Notification, e: React.MouseEvent) => {
    e.stopPropagation();
    await markNotificationRead(notif);
  };

  const handleDelete = async (notifId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await notificationService.deleteNotification(notifId);
      setNotifications((pre) => pre.filter((n) => n.id !== notifId));
    } catch (error) {
      console.error("Error deleting notification:", error);
    }
  };

  const handleNotifClick = (notif: Notification) => {
    void markNotificationRead(notif);
    navigate.push(getNotifPath(notif.type, notif.targetId));
  };

  const handleMarkAllAsRead = async () => {
    if (unreadNotifCount === 0 || isMarkingAll) return;
    setIsMarkingAll(true);
    try {
      await resetNotifCount();
      toast.success("Đã đánh dấu tất cả thông báo là đã đọc");
    } catch (error) {
      toast.error("Không thể đánh dấu tất cả thông báo");
    } finally {
      setIsMarkingAll(false);
    }
  };

  const handleDeleteAll = async () => {
    if (notifications.length === 0 || isDeletingAll) return;
    if (!window.confirm("Bạn có chắc muốn xóa tất cả thông báo không?")) return;
    setIsDeletingAll(true);
    try {
      await notificationService.deleteAllNotifications();
      setNotifications([]);
      toast.success("Đã xóa tất cả thông báo");
    } catch (error) {
      toast.error("Không thể xóa tất cả thông báo");
    } finally {
      setIsDeletingAll(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className="container py-5">
        <div className={`${styles.header} p-4 mb-4`}>
          <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
            <div>
              <p className="text-uppercase text-white opacity-75 mb-1">Thông báo: <i className="bi bi-bell"></i></p>
              <h4 className={`${styles.title} mb-0`}>Tất cả thông báo</h4>
            </div>
            <div className="d-flex flex-wrap gap-2 align-items-center justify-content-md-end">
              <span className="badge rounded-pill bg-light text-dark py-2 px-3 fs-6">
                {unreadNotifCount} chưa đọc
              </span>
              <button
                type="button"
                className="btn btn-sm btn-light"
                onClick={() => void handleMarkAllAsRead()}
                disabled={unreadNotifCount === 0 || isMarkingAll}
              >
                <i className="bi bi-check2-all me-1"></i>
                {isMarkingAll ? "Đang xử lý..." : "Đánh dấu tất cả đã đọc"}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-light"
                onClick={() => void handleDeleteAll()}
                disabled={notifications.length === 0 || isDeletingAll}
              >
                <i className="bi bi-trash me-1"></i>
                {isDeletingAll ? "Đang xóa..." : "Xóa tất cả"}
              </button>
            </div>
          </div>
        </div>

        {notifications.length === 0 ? (
          <div className={`card ${styles.emptyCard}`}>
            <div className="card-body text-center py-5">
              <i className="bi bi-bell-slash fs-1 text-secondary mb-3"></i>
              <h4 className="mb-2">Bạn chưa có thông báo mới</h4>
            </div>
          </div>
        ) : (
          <div className={styles.list}>
            {notifications.map((notif) => {
              const typeInfo = getTypeInfo(notif.type);
              return (
                <div
                  key={notif.id}
                  className={`card mb-3 ${styles.notifCard} ${!notif.isRead ? styles.unread : ""}`}
                  style={{ cursor: "pointer" }}
                  onClick={() => handleNotifClick(notif)}
                >
                  <div className="card-body p-4">
                    <div className="d-flex align-items-start gap-3">
                      <div className={styles.avatarWrap}>
                        {notif.actor.avatarUrl ? (
                          <img
                            src={getImageUrl(notif.actor.avatarUrl)}
                            alt={notif.actor.fullName}
                            className="img-fluid"
                          />
                        ) : (
                          <div className={styles.avatarPlaceholder}>
                            <i className={`bi ${typeInfo.icon}`}></i>
                          </div>
                        )}
                      </div>
                      <div className="flex-grow-1">
                        <div className="d-flex align-items-start justify-content-between gap-3 mb-2">
                          <div>
                            <h5 className="mb-1">{notif.actor.fullName}</h5>
                            <p className="mb-0 text-secondary">
                              {getTypeInfo(notif.type).label}
                            </p>
                          </div>
                          <small className="text-muted text-nowrap">
                            {formatDateToVietnam(notif.createdAt)}
                          </small>
                        </div>
                        <div className="d-flex flex-wrap gap-2 align-items-center">
                          <span className={typeInfo.badge}>
                            {typeInfo.label}
                          </span>
                          {!notif.isRead && (
                            <span className="badge bg-danger-subtle text-danger">
                              Chưa đọc
                            </span>
                          )}
                          <div className="ms-auto d-flex gap-2">
                            <button
                              onClick={(e) => void handleMarkAsRead(notif, e)}
                              className="btn btn-sm btn-outline-primary"
                              disabled={notif.isRead}
                              title="Đánh dấu đã đọc"
                            >
                              <i className="bi bi-check2"></i>
                            </button>
                            <button
                              onClick={(e) => void handleDelete(notif.id, e)}
                              className="btn btn-sm btn-outline-danger"
                              title="Xóa"
                            >
                              <i className="bi bi-trash"></i>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={sentinelRef} className="text-center py-3">
              {notifLoadingMore ? (
                <div className="spinner-border text-primary" role="status">
                  <span className="visually-hidden">Đang tải...</span>
                </div>
              ) : !hasMoreNotifs && notifications.length > 0 ? (
                <span className="text-muted">— Đã xem toàn bộ thông báo —</span>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
