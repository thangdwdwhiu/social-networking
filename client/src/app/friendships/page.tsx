"use client";

import React, { useEffect, useState } from "react";
import friendshipsService, {
  RequestItem,
  FriendItem as FriendItemType,
  SuggestionItem,
} from "@/services/friendships.service";
import PendingRequestItem from "./components/PendingRequestItem";
import FriendItem from "./components/FriendItem";
import SuggestionCard from "./components/SuggestionCard";
import styles from "./friendships.module.css";
import { toast } from "react-toastify";

export default function FriendsPage() {
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [friends, setFriends] = useState<FriendItemType[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sendingIds, setSendingIds] = useState<Set<number>>(new Set());
  const [activeTab, setActiveTab] = useState<"friends" | "requests" | "suggestions">("friends");

  const loadData = async () => {
    try {
      setLoading(true);
      const [reqs, frs, sugs] = await Promise.all([
        friendshipsService.getRequests(),
        friendshipsService.getFriends(),
        friendshipsService.getSuggestions(),
      ]);
      setRequests(reqs || []);
      setFriends(frs || []);
      setSuggestions(sugs || []);
    } catch (error) {
      console.error(error);
      toast.error("Lỗi khi tải dữ liệu");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAccept = async (requesterId: number) => {
    try {
      await friendshipsService.acceptRequest(requesterId);
      toast.success("Đã chấp nhận bạn bè");
      setRequests((prev) => prev.filter((r) => r.requesterId !== requesterId));
      const frs = await friendshipsService.getFriends();
      setFriends(frs || []);
    } catch (error) {
      console.error(error);
      toast.error("Không thể chấp nhận yêu cầu");
    }
  };

  const handleDecline = async (requesterId: number) => {
    try {
      await friendshipsService.removeFriendOrDecline(requesterId);
      toast.info("Đã từ chối");
      setRequests((prev) => prev.filter((r) => r.requesterId !== requesterId));
    } catch (error) {
      console.error(error);
      toast.error("Không thể từ chối yêu cầu");
    }
  };

  const handleSendRequest = async (targetUserId: number) => {
    setSendingIds((prev) => new Set(prev).add(targetUserId));
    try {
      await friendshipsService.sendRequest(targetUserId);
      toast.success("Đã gửi lời mời");
      setSuggestions((prev) => prev.filter((s) => s.id !== targetUserId));
    } catch (error) {
      console.error(error);
      toast.error("Không thể gửi lời mời");
    } finally {
      setSendingIds((prev) => {
        const next = new Set(prev);
        next.delete(targetUserId);
        return next;
      });
    }
  };

  const handleRemoveFriend = async (friendId: number) => {
    try {
      await friendshipsService.removeFriendOrDecline(friendId);
      toast.info("Đã hủy kết bạn");
      setFriends((prev) => prev.filter((f) => f.friendId !== friendId));
    } catch (error) {
      console.error(error);
      toast.error("Không thể hủy bạn");
    }
  };

  return (
    <div className={styles.page}>
      <div className="container py-4">
        <h2 className="fw-bold mb-4">Bạn bè</h2>

        <ul className="nav nav-tabs mb-4">
          <li className="nav-item">
            <button
              className={`nav-link ${activeTab === "friends" ? "active fw-semibold" : ""}`}
              onClick={() => setActiveTab("friends")}
            >
              <i className="bi bi-people me-1"></i>
              Bạn bè
              {!loading && friends.length > 0 && (
                <span className="badge bg-secondary ms-1">{friends.length}</span>
              )}
            </button>
          </li>
          <li className="nav-item">
            <button
              className={`nav-link ${activeTab === "requests" ? "active fw-semibold" : ""}`}
              onClick={() => setActiveTab("requests")}
            >
              <i className="bi bi-person-plus me-1"></i>
              Lời mời
              {requests.length > 0 && (
                <span className="badge bg-danger ms-1">{requests.length}</span>
              )}
            </button>
          </li>
          <li className="nav-item">
            <button
              className={`nav-link ${activeTab === "suggestions" ? "active fw-semibold" : ""}`}
              onClick={() => setActiveTab("suggestions")}
            >
              <i className="bi bi-star me-1"></i>
              Gợi ý
            </button>
          </li>
        </ul>

        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status" />
          </div>
        ) : (
          <>
            {activeTab === "friends" && (
              <>
                {friends.length === 0 ? (
                  <p className="text-secondary">Bạn chưa có bạn bè</p>
                ) : (
                  <div className="row g-3">
                    {friends.map((f) => (
                      <div className="col-12 col-md-6" key={f.friendId}>
                        <FriendItem friend={f} onRemove={handleRemoveFriend} />
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {activeTab === "requests" && (
              <>
                {requests.length === 0 ? (
                  <p className="text-secondary">Không có lời mời nào</p>
                ) : (
                  requests.map((r) => (
                    <PendingRequestItem
                      key={r.requesterId}
                      request={r}
                      onAccept={handleAccept}
                      onDecline={handleDecline}
                    />
                  ))
                )}
              </>
            )}

            {activeTab === "suggestions" && (
              <>
                {suggestions.length === 0 ? (
                  <div className="text-center py-5">
                    <i className="bi bi-emoji-neutral fs-1 text-secondary"></i>
                    <p className="text-secondary mt-2">Không có gợi ý nào</p>
                  </div>
                ) : (
                  suggestions.map((s) => (
                    <SuggestionCard
                      key={s.id}
                      suggestion={s}
                      onSendRequest={handleSendRequest}
                      sending={sendingIds.has(s.id)}
                    />
                  ))
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
