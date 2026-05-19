"use client";

import React from "react";
import styles from "../friendships.module.css";
import getImageUrl from "@/util/getImageUrl";

interface Props {
  request: {
    requesterId: number;
    status: string;
    user: { id: number; fullName: string; avatarUrl?: string; isOnline?: boolean; lastSeen?: string };
  };
  onAccept: (requesterId: number) => void;
  onDecline: (requesterId: number) => void;
}

export default function PendingRequestItem({ request, onAccept, onDecline }: Props) {
  return (
    <div className={`card mb-3 ${styles.notifCard}`}>
      <div className="card-body d-flex align-items-center gap-3">
        <div className={styles.avatarWrap}>
          {request.user.avatarUrl ? (
            <img src={getImageUrl(request.user.avatarUrl)} alt={request.user.fullName} className="img-fluid" />
          ) : (
            <div className={styles.avatarPlaceholder}>
              <i className="bi bi-person-circle"></i>
            </div>
          )}
        </div>
        <div className="flex-grow-1">
          <h6 className="mb-1">{request.user.fullName}</h6>
          <p className="mb-0 text-secondary">Đã gửi lời mời kết bạn</p>
        </div>
        <div className="d-flex gap-2">
          <button className="btn btn-sm btn-primary" onClick={() => onAccept(request.requesterId)}>
            Chấp nhận
          </button>
          <button className="btn btn-sm btn-outline-danger" onClick={() => onDecline(request.requesterId)}>
            Từ chối
          </button>
        </div>
      </div>
    </div>
  );
}
