"use client";

import React from "react";
import styles from "../friendships.module.css";
import getImageUrl from "@/util/getImageUrl";
import { useRouter } from "next/navigation";

interface Props {
  friend: { friendId: number; user: { id: number; fullName: string; avatarUrl?: string } };
  onRemove: (friendId: number) => void;
}

export default function FriendItem({ friend, onRemove }: Props) {

  const navigate = useRouter();

  return (
    <div className={`card mb-3 ${styles.notifCard}`}>
      <div className="card-body d-flex align-items-center gap-3">
        <div className={styles.avatarWrap}>
          {friend.user.avatarUrl ? (
            <img src={getImageUrl(friend.user.avatarUrl)} alt={friend.user.fullName} className="img-fluid" onClick={() =>  navigate.push(`profile/${friend.friendId}`)} />
          ) : (
            <div className={styles.avatarPlaceholder}>
              <i className="bi bi-person-fill"></i>
            </div>
          )}
        </div>
        <div className="flex-grow-1">
          <h6 className="mb-1">{friend.user.fullName}</h6>
          <p className="mb-0 text-secondary">Bạn bè</p>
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
