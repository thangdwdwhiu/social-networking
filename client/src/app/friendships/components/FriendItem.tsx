"use client";

import React from "react";
import styles from "../friendships.module.css";
import getImageUrl from "@/util/getImageUrl";
import { useRouter } from "next/navigation";
import { useSocket } from "@/context/SocketContext";
import { getStatusText } from "@/util/formatLastSeen";

interface Props {
  friend: { friendId: number; user: { id: number; fullName: string; avatarUrl?: string; isOnline?: boolean; lastSeen?: string } };
  onRemove: (friendId: number) => void;
}

export default function FriendItem({ friend, onRemove }: Props) {
  const { userStatuses } = useSocket();
  const isOnline = userStatuses[friend.friendId] ?? friend.user.isOnline ?? false;
  const statusText = getStatusText(isOnline, friend.user.lastSeen);
  const navigate = useRouter();

  return (
    <div className={`card mb-3 ${styles.notifCard}`}>
      <div className="card-body d-flex align-items-center gap-3">
        <div className={styles.avatarWrap} style={{ position: "relative" }}>
          {friend.user.avatarUrl ? (
            <img src={getImageUrl(friend.user.avatarUrl)} alt={friend.user.fullName} className="img-fluid" onClick={() =>  navigate.push(`profile/${friend.friendId}`)} />
          ) : (
            <div className={styles.avatarPlaceholder}>
              <i className="bi bi-person-fill"></i>
            </div>
          )}
          <span style={{
            position: "absolute",
            bottom: 2, right: 2,
            width: 12, height: 12,
            borderRadius: "50%",
            backgroundColor: isOnline ? "#31a24c" : "#adb5bd",
            border: "2px solid #fff",
          }} />
        </div>
        <div className="flex-grow-1">
          <h6 className="mb-1">{friend.user.fullName}</h6>
          <p className="mb-0 text-secondary" style={{ fontSize: "0.85rem" }}>{statusText}</p>
        </div>
        <div>
          <button className="btn btn-sm btn-outline-danger" onClick={() => onRemove(friend.friendId)}>
            Hủy
          </button>
        </div>
      </div>
    </div>
  );
}
