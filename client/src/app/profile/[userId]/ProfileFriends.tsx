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
  const [showAllFriends, setShowAllFriends] = useState(false);
  const navigate = useRouter();

  return (
    <div className={styles.friendsCard}>
      <div className={styles.friendsHeader}>
        <h4>Bạn bè</h4>
        <span className={styles.friendsCount}>{friends.length} người bạn</span>
      </div>

      {friends.length > 0 ? (
        <>
          <div className={styles.friendGrid}>
            {(showAllFriends ? friends : friends.slice(0, 6)).map((friend) => (
              <div
                key={friend.id}
                className={styles.friendItem} // Lưu ý class này theo CSS cũ của bạn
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
                <span title={friend.fullName} className={styles.friendName}>{friend.fullName}</span>
              </div>
            ))}
          </div>
          {!showAllFriends && friends.length > 6 && (
            <button
              className={`btn btn-light ${styles.seeAllBtn}`}
              onClick={() => setShowAllFriends(true)}
            >
              Xem tất cả bạn bè
            </button>
          )}
          {showAllFriends && friends.length > 6 && (
            <button
              className={`btn btn-light ${styles.seeAllBtn}`}
              onClick={() => setShowAllFriends(false)}
            >
              Ẩn bớt
            </button>
          )}
        </>
      ) : (
        <div className="text-center text-muted py-3">
          <p className="mb-0">Chưa có bạn bè</p>
        </div>
      )}
    </div>
  );
}