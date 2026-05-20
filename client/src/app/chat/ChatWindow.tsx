"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import styles from "./chat.module.css";
import { ChatGroup, ChatMessage } from "@/services/chat.service";
import getImageUrl from "@/util/getImageUrl";
import { formatDateToVietnam } from "@/util/formatDate";
import { useRouter } from "next/navigation";
import { useSocket } from "@/context/SocketContext";
import { getStatusText } from "@/util/formatLastSeen";

interface ChatWindowProps {
  activeGroup: ChatGroup;
  messages: ChatMessage[];
  loadingMessages: boolean;
  loadingMoreMessages: boolean;
  messageHasMore: boolean;
  currentUser: { id: number } | null;
  onSendMessage: (text: string) => Promise<void>;
  onRenameGroup: (newName: string) => Promise<void>;
  onOpenMobileSidebar: () => void;
  onLoadMoreMessages: () => Promise<void>;
  onShowGroupInfo: () => void;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  friends?: { id: number }[];
  greeting?: string;
  onClearGreeting?: () => void;
}

export default function ChatWindow({
  activeGroup,
  messages,
  loadingMessages,
  loadingMoreMessages,
  messageHasMore,
  currentUser,
  onSendMessage,
  onRenameGroup,
  onOpenMobileSidebar,
  onLoadMoreMessages,
  onShowGroupInfo,
  scrollContainerRef,
  friends = [],
  greeting,
  onClearGreeting
}: ChatWindowProps) {
  const { userStatuses } = useSocket();
  const otherUserId = activeGroup.isPrivate ? activeGroup.otherUserId : null;
  const isOnline = otherUserId ? (userStatuses[otherUserId] ?? false) : false;
  const isFriend = otherUserId ? friends.some(f => f.id === otherUserId) : false;
  const [messageText, setMessageText] = useState("");
  const [editingGroupName, setEditingGroupName] = useState("");
  const [isEditingGroupName, setIsEditingGroupName] = useState(false);
  const [isSavingGroupName, setIsSavingGroupName] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const navigate = useRouter();
  const atTopRef = useRef(false);

  const renderAvatar = (url: string | null, name: string) => {
    return url ? getImageUrl(url) : `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`;
  };

  useEffect(() => {
    setIsEditingGroupName(false);
    setEditingGroupName(activeGroup.name);
  }, [activeGroup.id, activeGroup.name]);

  useEffect(() => {
    if (greeting) {
      setMessageText(greeting);
      onClearGreeting?.();
    }
  }, [greeting]);

  useEffect(() => {
    if (loadingMoreMessages || loadingMessages) return;
    requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
    });
  }, [messages, loadingMoreMessages, loadingMessages, scrollContainerRef]);

  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container || loadingMoreMessages || !messageHasMore) return;

    if (container.scrollTop < 80) {
      if (!atTopRef.current) {
        atTopRef.current = true;
        onLoadMoreMessages();
      }
    } else {
      atTopRef.current = false;
    }
  }, [loadingMoreMessages, messageHasMore, onLoadMoreMessages, scrollContainerRef]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, [handleScroll, scrollContainerRef]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim()) return;
    const text = messageText;
    setMessageText("");
    try {
      await onSendMessage(text);
    } catch {
      setMessageText(text);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextName = editingGroupName.trim();
    if (!nextName || nextName === activeGroup.name) {
      setIsEditingGroupName(false);
      return;
    }
    setIsSavingGroupName(true);
    try {
      await onRenameGroup(nextName);
      setIsEditingGroupName(false);
    } finally {
      setIsSavingGroupName(false);
    }
  };

  return (
    <div className={styles.chatMain}>
      <div className={styles.chatHeader}>
        <button className={`btn btn-light me-2 d-md-none`} onClick={onOpenMobileSidebar}>
          <i className="bi bi-list fs-4"></i>
        </button>
        <div className={styles.avatar} style={{ width: "40px", height: "40px", position: "relative" }}>
          <img
            src={renderAvatar(activeGroup.avatarUrl, activeGroup.name)}
            alt={activeGroup.name}
            style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }}
          />
          {otherUserId && (
            <span style={{
              position: "absolute", bottom: 0, right: 0,
              width: 12, height: 12, borderRadius: "50%",
              backgroundColor: isOnline ? "#31a24c" : "#adb5bd",
              border: "2px solid #fff",
            }} />
          )}
        </div>
        <div className={styles.chatHeaderInfo} style={{ cursor: "pointer" }} onClick={() => { if (!isEditingGroupName) onShowGroupInfo(); }}>
          {isEditingGroupName ? (
            <form className={styles.renameGroupForm} onSubmit={handleSaveName}>
              <input type="text" className={styles.renameGroupInput} value={editingGroupName} onChange={(e) => setEditingGroupName(e.target.value)} disabled={isSavingGroupName} autoFocus />
              <button type="submit" className={`btn btn-primary btn-sm ${styles.renameGroupAction}`} disabled={isSavingGroupName || !editingGroupName.trim()}>
                <i className={`bi ${isSavingGroupName ? "bi-hourglass-split" : "bi-check-lg"}`}></i>
              </button>
              <button type="button" className={`btn btn-light btn-sm ${styles.renameGroupAction}`} onClick={() => { setEditingGroupName(activeGroup.name); setIsEditingGroupName(false); }} disabled={isSavingGroupName}>
                <i className="bi bi-x-lg"></i>
              </button>
            </form>
          ) : (
            <div className={styles.chatTitleRow}>
              <h5 className={`mb-0 fw-bold ${styles.chatTitle}`}>{activeGroup.name}</h5>
              {otherUserId && (
                <span className="ms-2" style={{ fontSize: "0.75rem", color: isOnline ? "#31a24c" : "#888" }}>
                  ● {getStatusText(isOnline, activeGroup.lastSeen)}
                </span>
              )}
              <small className="text-muted">{activeGroup.isPrivate ? (isFriend ? "(bạn bè)" : "(người lạ)") : "(nhóm)"}</small>
              {!activeGroup.isPrivate && (
                <button type="button" className={`btn btn-light btn-sm ${styles.renameGroupButton}`} onClick={() => setIsEditingGroupName(true)}>
                  <i className="bi bi-pencil-square"></i>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className={styles.messagesArea} ref={scrollContainerRef}>
        {loadingMoreMessages && (
          <div className="text-center py-3">
            <div className="spinner-border text-primary spinner-border-sm" role="status" />
          </div>
        )}

        {!messageHasMore && messages.length > 0 && (
          <div className="text-center py-3 text-muted" style={{ fontSize: "0.85rem" }}>
            <i className="bi bi-check-lg me-1"></i>Đã xem toàn bộ tin nhắn
          </div>
        )}

        {loadingMessages ? (
          <div className="text-center p-3"><div className="spinner-border text-primary" role="status"></div></div>
        ) : messages.length === 0 ? (
          <div className="text-center p-4 text-muted mt-auto mb-auto">Hãy là người đầu tiên nhắn tin!</div>
        ) : (
          messages.map((msg) => {
            const isOwn = msg.sender.id === currentUser?.id;
            return (
              <div key={msg.id} className={`${styles.messageWrapper} ${isOwn ? styles.ownMessage : ""}`}>
                {!isOwn && (
                  <img
                    onClick={() => navigate.push(`profile/${msg.sender.id}`)}
                    src={renderAvatar(msg.sender.avatarUrl, msg.sender.fullName)}
                    className={styles.messageAvatar}
                    style={{ cursor: "pointer" }}
                  />
                )}
                <div>
                  {!isOwn && <span className={styles.messageSender}>{msg.sender.fullName}</span>}
                  <div className={styles.messageContent}>{msg.content}</div>
                  <span className={styles.messageTime}>{formatDateToVietnam(msg.createdAt)}</span>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className={styles.chatFooter}>
        <form onSubmit={handleSend} className={styles.inputGroup}>
          <input
            type="text" className={styles.inputField} placeholder="Nhập tin nhắn..."
            value={messageText} onChange={(e) => setMessageText(e.target.value)}
          />
          <button type="submit" className={`btn btn-primary ${styles.sendBtn}`} disabled={!messageText.trim()}>
            <i className="bi bi-send"></i>
          </button>
        </form>
      </div>
    </div>
  );
}