"use client";

import React, { useEffect, useState } from "react";

import friendshipsService, {
  RequestItem,
  FriendItem as FriendItemType,
} from "@/services/friendships.service";

import PendingRequestItem from "./components/PendingRequestItem";
import FriendItem from "./components/FriendItem";

import styles from "./friendships.module.css";

import { toast } from "react-toastify";

export default function FriendsPage() {

  const [requests, setRequests] =
    useState<RequestItem[]>([]);

  const [friends, setFriends] =
    useState<FriendItemType[]>([]);

  const [loading, setLoading] =
    useState(true);

  const loadData = async () => {

    try {

      setLoading(true);

      const [reqs, frs] = await Promise.all([
        friendshipsService.getRequests(),
        friendshipsService.getFriends(),
      ]);

      setRequests(reqs || []);
      setFriends(frs || []);

    } catch (error) {

      console.error(error);

      toast.error("Lỗi khi tải dữ liệu bạn bè");

    } finally {

      setLoading(false);

    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAccept = async (
    requesterId: number
  ) => {

    try {

      await friendshipsService.acceptRequest(
        requesterId
      );

      toast.success("Đã chấp nhận bạn bè");

      setRequests((prev) =>
        prev.filter(
          (r) => r.requesterId !== requesterId
        )
      );

      const frs =
        await friendshipsService.getFriends();

      setFriends(frs || []);

    } catch (error) {

      console.error(error);

      toast.error(
        "Không thể chấp nhận yêu cầu"
      );
    }
  };

  const handleDecline = async (
    requesterId: number
  ) => {

    try {

      await friendshipsService
        .removeFriendOrDecline(requesterId);

      toast.info("Đã từ chối");

      setRequests((prev) =>
        prev.filter(
          (r) => r.requesterId !== requesterId
        )
      );

    } catch (error) {

      console.error(error);

      toast.error(
        "Không thể từ chối yêu cầu"
      );
    }
  };

  const handleSendRequest = async (
    targetUserId: number
  ) => {

    try {

      await friendshipsService.sendRequest(
        targetUserId
      );

      toast.success("Đã gửi lời mời");

      await loadData();

    } catch (error) {

      console.error(error);

      toast.error(
        "Không thể gửi lời mời"
      );
    }
  };

  const handleRemoveFriend = async (
    friendId: number
  ) => {

    try {

      await friendshipsService
        .removeFriendOrDecline(friendId);

      toast.info("Đã hủy kết bạn");

      setFriends((prev) =>
        prev.filter(
          (f) => f.friendId !== friendId
        )
      );

    } catch (error) {

      console.error(error);

      toast.error("Không thể hủy bạn");
    }
  };

  return (
    <div className={styles.page}>

      <div className="container py-5">

        <div className="row">

          <div className="col-12 mb-4">

            <h2 className="fw-bold">
              Bạn bè
            </h2>

            <p className="text-secondary">
                    
            </p>

          </div>

        </div>

        <div className="row">

          <div className="col-md-6">

            <div className="card mb-4">

              <div className="card-header">
                Lời mời chờ
              </div>

              <div className="card-body">

                {loading ? (

                  <p>Đang tải...</p>

                ) : requests.length === 0 ? (

                  <p className="text-secondary">
                    Không có lời mời nào
                  </p>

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

              </div>

            </div>

          </div>

          <div className="col-md-6">

            <div className="card mb-4">

              <div className="card-header">
                Danh sách bạn bè
              </div>

              <div className="card-body">

                {loading ? (

                  <p>Đang tải...</p>

                ) : friends.length === 0 ? (

                  <p className="text-secondary">
                    Bạn chưa có bạn bè
                  </p>

                ) : (

                  friends.map((f) => (

                    <FriendItem
                      key={f.friendId}
                      friend={f}
                      onRemove={handleRemoveFriend}
                    />

                  ))
                )}

              </div>

            </div>

          </div>

        </div>

      </div>

    </div>
  );
}