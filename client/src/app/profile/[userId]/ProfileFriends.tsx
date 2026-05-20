"use client";

import React, { useState } from "react";
import styles from "./profile.module.css";
import getImageUrl from "@/util/getImageUrl";
import { useRouter } from "next/navigation";
import { FriendUser } from "@/types/database";

interface ProfileFriendsProps {
  friends: FriendUser[];
}

export default function ProfileFriends({ friends }: ProfileFriendsProps) {
  const [searchText, setSearchText] = useState("");
  const navigate = useRouter();

  const hasMany = friends.length > 6;
  const filtered = searchText
    ? friends.filter(f => f.fullName.toLowerCase().includes(searchText.toLowerCase()))
    : [];
  const displayFriends = searchText ? filtered : friends.slice(0, 6);

  return (
    <div className={styles.friendsCard}>
      <div className={styles.friendsHeader}>
        <h4>Bạn bè</h4>
        <span className={styles.friendsCount}>{friends.length} người bạn</span>
      </div>

      {hasMany && (
        <div className="input-group input-group-sm mb-3">
          <span className="input-group-text bg-white border-end-0">
            <i className="bi bi-search text-muted"></i>
          </span>
          <input
            type="text"
            className="form-control border-start-0"
            placeholder="Tìm bạn bè..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
          {searchText && (
            <button className="btn btn-outline-secondary border-start-0" onClick={() => setSearchText("")}>
              <i className="bi bi-x"></i>
            </button>
          )}
        </div>
      )}

      {friends.length > 0 ? (
        <div className={styles.friendGrid}>
          {displayFriends.length > 0 ? (
            displayFriends.map((friend) => (
              <div
                key={friend.id}
                className={styles.friendItem}
                onClick={() => navigate.push(`/profile/${friend.id}`)}
                style={{ cursor: "pointer" }}
              >
                <div className={styles.friendAvatarWrapper}>
                  <img
                    src={
                      friend.avatarUrl
                        ? getImageUrl(friend.avatarUrl)
                        : `https://ui-avatars.com/api/?name=${encodeURIComponent(friend.fullName)}&background=random`
                    }
                    alt={friend.fullName}
                    className={styles.friendAvatar}
                  />
                </div>
                <span title={friend.fullName} className={styles.friendName}>
                  {friend.fullName}
                </span>
              </div>
            ))
          ) : (
            <div className="text-center text-muted py-3 w-100">
              <p className="mb-0">Không tìm thấy bạn bè phù hợp</p>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center text-muted py-3">
          <p className="mb-0">Chưa có bạn bè</p>
        </div>
      )}
    </div>
  );
}
