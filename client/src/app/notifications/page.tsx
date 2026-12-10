"use client";

import { useEffect, useRef } from "react";
import { useSocket } from "@/context/SocketContext";
import notificationService from "@/services/notification.service";
import styles from "./notifications.module.css";
import getImageUrl from "@/util/getImageUrl";
import { formatDateToVietnam } from "@/util/formatDate";
import {Notification}  from "@/types/socket"
import getTypeInfo from "@/util/getTypeInfo";
import { useRouter } from "next/navigation";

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
  const { notifications, unreadNotifCount, setNotifications, hasMoreNotifs, loadMoreNotifs, notifLoadingMore } = useSocket();
  const navigate = useRouter();
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const markAsViewed = async () => {
    try {
      await notificationService.markAllAsRead();
    } catch (error) {
      console.error("Error marking notifications as read:", error);
    }
  };

  useEffect(() => {
    markAsViewed();
  }, []);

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

  const handleMarkAsRead = async (notifId: number, isRead: boolean, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isRead) return;
    try {
      await notificationService.markAsRead(notifId);
setNotifications((prev) =>
  prev.map((n: Notification) => {
    if (n.id === notifId) {
      return {
        ...n,
        isRead: true,
      };
    }

    return n;
  })
);
    } catch (error) {
      console.error("Error marking notification as read:", error);
    }
  };

  const handleDelete = async (notifId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await notificationService.deleteNotification(notifId);
        setNotifications(pre => pre.filter((n: Notification) => n.id != notifId));
    } catch (error) {
      console.error("Error deleting notification:", error);
    }
  };

  const handleNotifClick = (notif: Notification) => {
    navigate.push(getNotifPath(notif.type, notif.targetId));
  };

  return (
    <div className={styles.page}>
      <div className="container py-5">
        <div className={`${styles.header} p-4 mb-4`}>
          <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
            <div>
              <p className="text-uppercase text-white opacity-75 mb-1">Thông báo: <i className="bi bi-bell"></i></p>


            </div>
            <div>
              <span className="badge rounded-pill bg-light text-dark py-2 px-3 fs-6">
                {unreadNotifCount} chưa đọc
              </span>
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
                              onClick={(e) => handleMarkAsRead(notif.id, notif.isRead, e)}
                              className="btn btn-sm btn-outline-primary"
                              disabled={notif.isRead}
                              title="Đánh dấu đã đọc"
                            >
                              <i className="bi bi-check2"></i>
                            </button>
                            <button
                              onClick={(e) => handleDelete(notif.id, e)}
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
