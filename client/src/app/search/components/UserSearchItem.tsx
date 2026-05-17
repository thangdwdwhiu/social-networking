"use client";

import React from "react";
import getImageUrl from "@/util/getImageUrl";
import { SearchUserResponse } from "@/services/search.service";
import Link from "next/link";

interface Props {
  user: SearchUserResponse;
}

export default function UserSearchItem({ user }: Props) {
  const getStatusBadge = () => {
    switch (user.friendshipStatus) {
      case "friends":
        return <span className="badge bg-success">Bạn bè</span>;
      case "pending":
        return <span className="badge bg-warning text-dark">Đã gửi yêu cầu</span>;
      case "none":
      default:
        return null;
    }
  };

  return (
    <div className="card mb-3 border-0 shadow-sm">
      <div className="card-body d-flex align-items-center gap-3">
        <Link href={`/profile/${user.id}`}>
          <img
            src={user.avatarUrl ? getImageUrl(user.avatarUrl) : "/avatar.jpg"}
            alt={user.fullName}
            className="rounded-circle"
            style={{ width: "60px", height: "60px", objectFit: "cover" }}
          />
        </Link>
        <div className="flex-grow-1">
          <h5 className="mb-1">
            <Link href={`/profile/${user.id}`} className="text-decoration-none text-dark">
              {user.fullName}
            </Link>
          </h5>
          <div className="text-muted small">
            {getStatusBadge()}
          </div>
        </div>
      </div>
    </div>
  );
}