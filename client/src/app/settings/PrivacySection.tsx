"use client";

import React, { useCallback, useEffect, useState } from "react";
import styles from "./settings.module.css";
import userService, {
  BlockedUser,
  FriendRequestPrivacy,
  MessagePrivacy,
  PrivacySettings,
} from "@/services/user.service";
import searchService, { SearchUserResponse } from "@/services/search.service";
import getImageUrl from "@/util/getImageUrl";

const MESSAGE_OPTIONS: { value: MessagePrivacy; label: string; hint: string }[] = [
  { value: "EVERYONE", label: "Mọi người", hint: "Tất cả người dùng đều có thể bắt đầu trò chuyện với bạn." },
  { value: "FRIENDS", label: "Bạn bè", hint: "Chỉ những người đã kết bạn mới nhắn tin được cho bạn." },
  { value: "NOBODY", label: "Không ai", hint: "Không ai có thể bắt đầu cuộc trò chuyện mới với bạn." },
];

const FRIEND_REQUEST_OPTIONS: { value: FriendRequestPrivacy; label: string; hint: string }[] = [
  { value: "EVERYONE", label: "Mọi người", hint: "Bất kỳ ai cũng có thể gửi lời mời kết bạn." },
  { value: "FRIENDS_OF_FRIENDS", label: "Bạn bè của bạn bè", hint: "Người có bạn chung mới gửi được lời mời kết bạn." },
  { value: "NOBODY", label: "Không ai", hint: "Không ai có thể gửi lời mời kết bạn cho bạn." },
];

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

export default function PrivacySection() {
  const [settings, setSettings] = useState<PrivacySettings>({
    whoCanMessage: "EVERYONE",
    whoCanFriendRequest: "EVERYONE",
    showOnlineStatus: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [blockedLoading, setBlockedLoading] = useState(false);
  const [blockBusyId, setBlockBusyId] = useState<number | null>(null);

  const [searchKeyword, setSearchKeyword] = useState("");
  const [searchResults, setSearchResults] = useState<SearchUserResponse[]>([]);
  const [searching, setSearching] = useState(false);

  const showMessage = (type: "success" | "error", text: string) => {
    setMessage({ type, text });
    window.setTimeout(() => {
      setMessage((current) => (current && current.text === text ? null : current));
    }, 3500);
  };

  const loadBlocked = useCallback(async () => {
    setBlockedLoading(true);
    try {
      const users = await userService.getBlockedUsers();
      setBlockedUsers(Array.isArray(users) ? users : []);
    } catch (error) {
      showMessage("error", getErrorMessage(error, "Không thể tải danh sách người dùng đã chặn"));
    } finally {
      setBlockedLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const data = await userService.getPrivacySettings();
        if (active && data) setSettings(data);
      } catch (error) {
        if (active) showMessage("error", getErrorMessage(error, "Không thể tải cài đặt quyền riêng tư"));
      } finally {
        if (active) setLoading(false);
      }
    })();
    void loadBlocked();
    return () => {
      active = false;
    };
  }, [loadBlocked]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await userService.updatePrivacySettings(settings);
      setSettings(updated);
      showMessage("success", "Đã lưu cài đặt quyền riêng tư");
    } catch (error) {
      showMessage("error", getErrorMessage(error, "Không thể lưu cài đặt quyền riêng tư"));
    } finally {
      setSaving(false);
    }
  };

  const handleSearch = async () => {
    const keyword = searchKeyword.trim();
    if (!keyword) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const results = await searchService.searchUsers(keyword);
      setSearchResults(Array.isArray(results) ? results : []);
    } catch (error) {
      showMessage("error", getErrorMessage(error, "Không thể tìm kiếm người dùng"));
    } finally {
      setSearching(false);
    }
  };

  const handleBlock = async (user: { id: number; fullName: string }) => {
    if (!window.confirm(`Chặn ${user.fullName}? Người này sẽ không thể nhắn tin, kết bạn hoặc xem bài viết của bạn.`)) {
      return;
    }
    setBlockBusyId(user.id);
    try {
      await userService.blockUser(user.id);
      setSearchResults((prev) => prev.filter((item) => item.id !== user.id));
      await loadBlocked();
      showMessage("success", `Đã chặn ${user.fullName}`);
    } catch (error) {
      showMessage("error", getErrorMessage(error, "Không thể chặn người dùng"));
    } finally {
      setBlockBusyId(null);
    }
  };

  const handleUnblock = async (user: BlockedUser) => {
    setBlockBusyId(user.id);
    try {
      await userService.unblockUser(user.id);
      setBlockedUsers((prev) => prev.filter((item) => item.id !== user.id));
      showMessage("success", `Đã bỏ chặn ${user.fullName}`);
    } catch (error) {
      showMessage("error", getErrorMessage(error, "Không thể bỏ chặn người dùng"));
    } finally {
      setBlockBusyId(null);
    }
  };

  const avatarFor = (user: { fullName: string; avatarUrl?: string | null }) =>
    user.avatarUrl
      ? getImageUrl(user.avatarUrl)
      : `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullName || "U")}&background=64748b&color=fff`;

  if (loading) {
    return (
      <div className={styles.section}>
        <div className={styles.emptyState}>Đang tải cài đặt quyền riêng tư...</div>
      </div>
    );
  }

  return (
    <>
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Ai có thể nhắn tin với tôi</h2>
        <p className={styles.sectionHint}>Áp dụng khi người khác bắt đầu một cuộc trò chuyện mới với bạn.</p>
        <div className={styles.radioGroup} role="radiogroup" aria-label="Ai có thể nhắn tin với tôi">
          {MESSAGE_OPTIONS.map((option) => {
            const active = settings.whoCanMessage === option.value;
            return (
              <label
                key={option.value}
                className={`${styles.radioOption} ${active ? styles.radioOptionActive : ""}`}
              >
                <input
                  type="radio"
                  name="whoCanMessage"
                  value={option.value}
                  checked={active}
                  onChange={() => setSettings((prev) => ({ ...prev, whoCanMessage: option.value }))}
                />
                <span className={styles.radioText}>
                  <span className={styles.radioLabel}>{option.label}</span>
                  <span className={styles.radioHint}>{option.hint}</span>
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Ai có thể gửi lời mời kết bạn</h2>
        <p className={styles.sectionHint}>Kiểm soát những người được phép gửi yêu cầu kết bạn đến bạn.</p>
        <div className={styles.radioGroup} role="radiogroup" aria-label="Ai có thể gửi lời mời kết bạn">
          {FRIEND_REQUEST_OPTIONS.map((option) => {
            const active = settings.whoCanFriendRequest === option.value;
            return (
              <label
                key={option.value}
                className={`${styles.radioOption} ${active ? styles.radioOptionActive : ""}`}
              >
                <input
                  type="radio"
                  name="whoCanFriendRequest"
                  value={option.value}
                  checked={active}
                  onChange={() => setSettings((prev) => ({ ...prev, whoCanFriendRequest: option.value }))}
                />
                <span className={styles.radioText}>
                  <span className={styles.radioLabel}>{option.label}</span>
                  <span className={styles.radioHint}>{option.hint}</span>
                </span>
              </label>
            );
          })}
        </div>

        <label className={styles.switchRow}>
          <span className={styles.switchText}>
            <span className={styles.radioLabel}>Hiển thị trạng thái hoạt động</span>
            <span className={styles.radioHint}>Cho phép người khác thấy bạn đang online và thời gian truy cập gần nhất.</span>
          </span>
          <input
            type="checkbox"
            className={styles.switch}
            checked={settings.showOnlineStatus}
            onChange={(event) => setSettings((prev) => ({ ...prev, showOnlineStatus: event.target.checked }))}
          />
        </label>

        <div className={styles.sectionActions}>
          <button type="button" className={styles.button} onClick={handleSave} disabled={saving}>
            {saving ? "Đang lưu..." : "Lưu cài đặt"}
          </button>
          {message && <div className={`${styles.message} ${styles[message.type]}`}>{message.text}</div>}
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Người dùng đã chặn</h2>
        <p className={styles.sectionHint}>
          Người bị chặn sẽ không thể nhắn tin, kết bạn, bình luận hay xem bài viết của bạn.
        </p>

        <div className={styles.searchRow}>
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Tìm người dùng theo tên..."
            value={searchKeyword}
            onChange={(event) => setSearchKeyword(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void handleSearch();
              }
            }}
            aria-label="Tìm người dùng để chặn"
          />
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => void handleSearch()}
            disabled={searching || !searchKeyword.trim()}
          >
            {searching ? "Đang tìm..." : "Tìm"}
          </button>
        </div>

        {searchResults.length > 0 && (
          <div className={styles.searchResults}>
            <div className={styles.listTitle}>Kết quả tìm kiếm</div>
            {searchResults.map((user) => (
              <div className={styles.searchResultItem} key={user.id}>
                <img src={avatarFor(user)} alt={user.fullName} className={styles.blockedAvatar} />
                <div className={styles.blockedInfo}>
                  <span className={styles.blockedName}>{user.fullName}</span>
                </div>
                <button
                  type="button"
                  className={styles.dangerButton}
                  onClick={() => void handleBlock({ id: user.id, fullName: user.fullName })}
                  disabled={blockBusyId === user.id}
                >
                  {blockBusyId === user.id ? "Đang chặn..." : "Chặn"}
                </button>
              </div>
            ))}
          </div>
        )}

        <div className={styles.listTitle}>Danh sách đã chặn ({blockedUsers.length})</div>
        {blockedLoading ? (
          <div className={styles.emptyState}>Đang tải danh sách...</div>
        ) : blockedUsers.length === 0 ? (
          <div className={styles.emptyState}>Bạn chưa chặn người dùng nào.</div>
        ) : (
          <div className={styles.blockedList}>
            {blockedUsers.map((user) => (
              <div className={styles.blockedItem} key={user.id}>
                <img src={avatarFor(user)} alt={user.fullName} className={styles.blockedAvatar} />
                <div className={styles.blockedInfo}>
                  <span className={styles.blockedName}>{user.fullName}</span>
                  {user.blockedAt && (
                    <span className={styles.blockedMeta}>
                      Đã chặn lúc {new Date(user.blockedAt).toLocaleString("vi-VN")}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() => void handleUnblock(user)}
                  disabled={blockBusyId === user.id}
                >
                  {blockBusyId === user.id ? "Đang xử lý..." : "Bỏ chặn"}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
