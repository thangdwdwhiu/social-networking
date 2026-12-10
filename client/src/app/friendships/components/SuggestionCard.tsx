"use client";

import {useSocket} from "@/context/SocketContext";
import React from "react";
import styles from "../friendships.module.css";
import getImageUrl from "@/util/getImageUrl";
import type { SuggestionItem } from "@/services/friendships.service";
import { useRouter } from "next/navigation";

interface Props {
  suggestion: SuggestionItem;
  onSendRequest: (userId: number) => void;
  sending: boolean;
}

export default function SuggestionCard({ suggestion, onSendRequest, sending }: Props) {
  const navigate = useRouter();
  const {userStatuses}=useSocket();
  const handleViewProfile = () => {
    navigate.push(`/profile/${suggestion.id}`);

  };
  
  return (
    <div onClick={handleViewProfile} className={`card mb-2 ${styles.notifCard}`}>
      <div className="card-body d-flex align-items-center gap-3 py-3">
        <div className={styles.avatarWrap} style={{ position: "relative" }}>
          {suggestion.avatarUrl ? (
            <img src={getImageUrl(suggestion.avatarUrl)} alt={suggestion.fullName} className="img-fluid" />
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
            backgroundColor: (userStatuses[suggestion.id] ?? suggestion.isOnline) ? "#31a24c" : "#adb5bd",
            border: "2px solid #fff",
          }} />
        </div>
        <div className="flex-grow-1" style={{ minWidth: 0 }}>
          <h6 className="mb-0 text-truncate" style={{ fontSize: "0.95rem" }}>{suggestion.fullName}</h6>
          <small className="text-secondary">
            <i className="bi bi-people me-1"></i>
            {suggestion.mutualCount} bạn chung
          </small>
        </div>
        <button
          className="btn btn-sm btn-outline-primary flex-shrink-0"
          onClick={() => onSendRequest(suggestion.id)}
          disabled={sending}
        >
          {sending ? (
            <span className="spinner-border spinner-border-sm" role="status" />
          ) : (
            <><i className="bi bi-person-plus me-1"></i>Kết bạn</>
          )}
        </button>
      </div>
    </div>
  );
}
