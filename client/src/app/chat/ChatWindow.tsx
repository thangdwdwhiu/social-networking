"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import styles from "./chat.module.css";
import chatService, { GroupMember } from "@/services/chat.service";
import { ChatGroup, ChatMessage } from "@/services/chat.service";
import getImageUrl from "@/util/getImageUrl";
import { formatDateToVietnam } from "@/util/formatDate";
import { useRouter } from "next/navigation";
import { useSocket } from "@/context/SocketContext";
import { getStatusText } from "@/util/formatLastSeen";
import { useVideoCall } from "@/app/components/VideoCallProvider";
import { toast } from "react-toastify";
import userService from "@/services/user.service";

const BLOCKED_CONTACT_MESSAGE = "Thuê bao quý khách vừa gọi, người dùng hiện tại không liên lạc được";

interface ChatWindowProps {
  activeGroup: ChatGroup;
  messages: ChatMessage[];
  loadingMessages: boolean;
  loadingMoreMessages: boolean;
  messageHasMore: boolean;
  currentUser: { id: number } | null;
  onSendMessage: (text: string | null, imageFile?: File | null) => Promise<void>;
  onOpenMobileSidebar: () => void;
  onLoadMoreMessages: () => Promise<void>;
  onShowGroupInfo: () => void;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  friends?: { id: number }[];
  greeting?: string;
  onClearGreeting?: () => void;
  themeValue?: { type: string; value: string } | null;
  aiTyping?: boolean;
}

export default function ChatWindow({
  activeGroup,
  messages,
  loadingMessages,
  loadingMoreMessages,
  messageHasMore,
  currentUser,
  onSendMessage,
  onOpenMobileSidebar,
  onLoadMoreMessages,
  onShowGroupInfo,
  scrollContainerRef,
  friends = [],
  greeting,
  onClearGreeting,
  themeValue,
  aiTyping = false
}: ChatWindowProps) {
  const { userStatuses } = useSocket();
  const { startCall, callState } = useVideoCall();
  const isAiChat = Boolean(activeGroup.isAi);
  const otherUserId = activeGroup.isPrivate ? activeGroup.otherUserId : null;
  const isOnline = isAiChat ? true : (otherUserId ? (userStatuses[otherUserId] ?? activeGroup.online ?? false) : false);
  const isFriend = otherUserId ? friends.some(f => f.id === otherUserId) : false;
  const [messageText, setMessageText] = useState("");
  const [mentionMembers,setMentionMembers]=useState<GroupMember[]>([]);
  useEffect(()=>{let active=true;setMentionMembers([]);if(!activeGroup.isPrivate)chatService.getGroupMembers(activeGroup.id).then(m=>{if(active)setMentionMembers(m)}).catch(()=>{});return()=>{active=false}},[activeGroup.id,activeGroup.isPrivate]);
  const mentionMatch=messageText.match(/@([^@\n]*)$/);
  const mentionChoices=mentionMatch?mentionMembers.filter(m=>m.fullName.toLocaleLowerCase().includes(mentionMatch[1].toLocaleLowerCase())).slice(0,8):[];
  const insertMention=(value:string)=>setMessageText(text=>text.replace(/@[^@\n]*$/,value+" "));

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const navigate = useRouter();
  const atTopRef = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [showImagePicker, setShowImagePicker] = useState(false);
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [hasBlockedMe, setHasBlockedMe] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [blockNotice, setBlockNotice] = useState("");
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const chatMenuRef = useRef<HTMLDivElement>(null);

  const isChatBlocked = Boolean(otherUserId) && (blockedByMe || hasBlockedMe);

  useEffect(() => {
    let active = true;
    setChatMenuOpen(false);
    setBlockedByMe(false);
    setHasBlockedMe(false);
    setBlockNotice("");
    if (isAiChat || !otherUserId || !activeGroup.isPrivate) return;
    userService.getUserProfile(otherUserId)
      .then((profile) => {
        if (!active) return;
        setBlockedByMe(Boolean(profile.blockedByMe));
        setHasBlockedMe(Boolean(profile.hasBlockedMe));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [otherUserId, activeGroup.isPrivate, activeGroup.id, isAiChat]);

  useEffect(() => {
    if (!chatMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (chatMenuRef.current && !chatMenuRef.current.contains(event.target as Node)) {
        setChatMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setChatMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [chatMenuOpen]);

  const handleToggleBlock = async () => {
    if (!otherUserId) return;
    setChatMenuOpen(false);
    if (!blockedByMe) {
      if (!window.confirm(`Chặn ${activeGroup.name}? Người này sẽ không thể nhắn tin, kết bạn hoặc xem bài viết của bạn.`)) {
        return;
      }
    }
    setBlockBusy(true);
    try {
      if (blockedByMe) {
        await userService.unblockUser(otherUserId);
        setBlockedByMe(false);
        setHasBlockedMe(false);
        setBlockNotice("");
        toast.success(`Đã bỏ chặn ${activeGroup.name}`);
      } else {
        await userService.blockUser(otherUserId);
        setBlockedByMe(true);
        toast.success(`Đã chặn ${activeGroup.name}`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể thực hiện thao tác chặn");
    } finally {
      setBlockBusy(false);
    }
  };

  const renderAvatar = (url: string | null, name: string) => {
    return url ? getImageUrl(url) : `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`;
  };

  useEffect(() => {
    if (greeting) {
      setMessageText(greeting);
      onClearGreeting?.();
    }
  }, [greeting]);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
      inputRef.current.style.height = inputRef.current.scrollHeight + "px";
    }
  }, [messageText]);

  useEffect(() => {
    if (loadingMoreMessages || loadingMessages) return;
    requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
    });
  }, [messages, loadingMoreMessages, loadingMessages, scrollContainerRef, aiTyping]);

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

  const handleToggleImagePicker = () => {
    setShowImagePicker(prev => !prev);
  };

  const handleInputFocus = () => {
    if (showImagePicker) {
      setShowImagePicker(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSendImage = async () => {
    if (!selectedImageFile) return;
    if (isChatBlocked) {
      setBlockNotice(BLOCKED_CONTACT_MESSAGE);
      toast.error(BLOCKED_CONTACT_MESSAGE);
      return;
    }
    cleanPreview();
    try {
      await onSendMessage(null, selectedImageFile);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message) {
        setBlockNotice(message);
      } else if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    } finally {
      setSelectedImageFile(null);
    }
  };

  const handleCancelImage = () => {
    cleanPreview();
    setSelectedImageFile(null);
  };

  const cleanPreview = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isChatBlocked) {
      setBlockNotice(BLOCKED_CONTACT_MESSAGE);
      toast.error(BLOCKED_CONTACT_MESSAGE);
      return;
    }
    if (!messageText.trim()) return;
    const text = messageText;
    setMessageText("");
    setBlockNotice("");
    try {
      await onSendMessage(text);
    } catch (error) {
      setMessageText(text);
      const message = error instanceof Error ? error.message : "";
      if (message) {
        setBlockNotice(message);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendText(e);
    }
  };

  return (
    <div className={styles.chatMain}>
      {previewUrl && selectedImageFile && (
        <div className={styles.imagePreviewOverlay} onClick={handleCancelImage}>
          <div className={styles.imagePreviewPopup} onClick={(e) => e.stopPropagation()}>
            <img src={previewUrl} alt="Preview" className={styles.imagePreviewImg} />
            <p className={styles.imagePreviewName}>{selectedImageFile.name}</p>
            <div className={styles.imagePreviewActions}>
              <button className="btn btn-secondary" onClick={handleCancelImage}>Hủy</button>
              <button className="btn btn-primary" onClick={handleSendImage}>
                <i className="bi bi-send me-1"></i>Gửi ảnh
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={styles.chatHeader}>
        <button className={`btn btn-light me-2 d-md-none ${styles.mobileBackBtn}`} onClick={onOpenMobileSidebar} aria-label="Mở danh sách trò chuyện">
          <i className="bi bi-list fs-4"></i>
        </button>
        <div className={styles.avatar} style={{ width: "40px", height: "40px", position: "relative", flexShrink: 0 }}>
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
        <div className={styles.chatHeaderInfo} style={{ cursor: isAiChat ? "default" : "pointer", minWidth: 0 }} onClick={isAiChat ? undefined : onShowGroupInfo}>
          <div className={styles.chatTitleRow}>
            <h5 className={`mb-0 fw-bold ${styles.chatTitle}`}>{activeGroup.name}</h5>
            {isAiChat ? (
              <span className={`${styles.relationBadge} ${styles.relationAi}`}>
                <i className="bi bi-stars"></i>
                AI
              </span>
            ) : activeGroup.isPrivate && otherUserId && (
              <span className={`${styles.relationBadge} ${isFriend ? styles.relationFriend : styles.relationStranger}`}>
                <i className={`bi ${isFriend ? "bi-people-fill" : "bi-person-plus"}`}></i>
                {isFriend ? "Bạn bè" : "Người lạ"}
              </span>
            )}
            {!isAiChat && !activeGroup.isPrivate && (
              <span className={`${styles.relationBadge} ${styles.relationGroup}`}>
                <i className="bi bi-people"></i>
                Nhóm
              </span>
            )}
          </div>
          {(otherUserId || isAiChat) && (
            <div className={styles.chatStatusLine}>
              <span className={`${styles.statusDot} ${isOnline ? styles.statusOnline : ""}`}></span>
              {isAiChat ? "Trợ lý AI · Luôn sẵn sàng" : getStatusText(isOnline, activeGroup.lastSeen)}
            </div>
          )}
        </div>
        {!isAiChat && activeGroup.isPrivate && otherUserId && (
          <button
            className="btn btn-light rounded-circle ms-2"
            style={{ width: 38, height: 38, minWidth: 38, display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}
            onClick={() => startCall(otherUserId, activeGroup.name, activeGroup.avatarUrl || "")}
            title="Gọi video"
            disabled={callState !== "idle" || isChatBlocked}
          >
            <i className="bi bi-camera-video fs-6"></i>
          </button>
        )}
        {!isAiChat && activeGroup.isPrivate && otherUserId && (
          <div className={styles.chatHeaderMenuWrap} ref={chatMenuRef}>
            <button
              type="button"
              className={`btn btn-light rounded-circle ms-1 ${styles.chatHeaderMenuBtn}`}
              onClick={() => setChatMenuOpen((open) => !open)}
              aria-label="Tùy chọn khác"
              aria-haspopup="menu"
              aria-expanded={chatMenuOpen}
              title="Tùy chọn khác"
            >
              <i className="bi bi-three-dots"></i>
            </button>
            {chatMenuOpen && (
              <div className={styles.chatHeaderMenu} role="menu">
                <button
                  type="button"
                  className={`${styles.chatHeaderMenuItem} ${blockedByMe ? "" : styles.chatHeaderMenuItemDanger}`}
                  role="menuitem"
                  onClick={() => void handleToggleBlock()}
                  disabled={blockBusy}
                >
                  <i className={`bi ${blockedByMe ? "bi-person-check" : "bi-slash-circle"}`}></i>
                  {blockBusy ? "Đang xử lý..." : blockedByMe ? "Bỏ chặn" : "Chặn người dùng"}
                </button>
                <button
                  type="button"
                  className={styles.chatHeaderMenuItem}
                  role="menuitem"
                  onClick={() => {
                    setChatMenuOpen(false);
                    toast.info("Tính năng báo cáo sẽ được cập nhật sau.");
                  }}
                >
                  <i className="bi bi-flag"></i>
                  Báo cáo
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {blockNotice && (
        <div className={styles.chatBlockedBanner} role="alert">
          <i className="bi bi-telephone-x me-2"></i>
          <span>{blockNotice}</span>
          {blockedByMe && (
            <button
              type="button"
              className={styles.chatBlockedBannerBtn}
              onClick={() => void handleToggleBlock()}
              disabled={blockBusy}
            >
              {blockBusy ? "Đang xử lý..." : "Bỏ chặn"}
            </button>
          )}
        </div>
      )}

      <div
        className={`${styles.messagesArea}${themeValue?.type === "IMAGE" ? ` ${styles.imageTheme}` : ""}`}
        ref={scrollContainerRef}
        style={themeValue ? {
          background: themeValue.type === "IMAGE"
            ? `url(${themeValue.value}) center/cover no-repeat`
            : themeValue.value,
        } : undefined}
      >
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
          <div className="text-center p-4 text-muted mt-auto mb-auto">
            {isAiChat ? "Hãy hỏi EverLink AI điều bạn muốn biết!" : "Hãy là người đầu tiên nhắn tin!"}
          </div>
        ) : (
          messages.map((msg) => {
            const isOwn = msg.sender.id === currentUser?.id;
            return (
              <div key={msg.id} className={`${styles.messageWrapper} ${isOwn ? styles.ownMessage : ""}`}>
                {!isOwn && (
                  <img
                    onClick={() => { if (!isAiChat) navigate.push(`profile/${msg.sender.id}`); }}
                    src={renderAvatar(msg.sender.avatarUrl, msg.sender.fullName)}
                    className={styles.messageAvatar}
                    style={{ cursor: isAiChat ? "default" : "pointer" }}
                  />
                )}
                <div>
                  {!isOwn && <span className={styles.messageSender}>{msg.sender.fullName}</span>}
                  <div className={styles.messageContent}>
                    {msg.imageUrl && (
                      <img
                        src={getImageUrl(msg.imageUrl)}
                        alt="Message image"
                        className={styles.messageImage}
                        onClick={() => window.open(getImageUrl(msg.imageUrl!), "_blank")}
                      />
                    )}
                    {msg.content && (
                      <span style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                        {msg.content?.replace(/@\[([^\]]+)\]\(\d+\)/g,"@$1")}
                      </span>
                    )}
                  </div>
                  <span className={styles.messageTime}>{formatDateToVietnam(msg.createdAt)}</span>
                </div>
              </div>
            );
          })
        )}
        {isAiChat && aiTyping && (
          <div className={styles.messageWrapper}>
            <img
              src={renderAvatar(activeGroup.avatarUrl, activeGroup.name)}
              className={styles.messageAvatar}
              alt=""
            />
            <div>
              <span className={styles.messageSender}>{activeGroup.name}</span>
              <div className={`${styles.messageContent} ${styles.aiTypingBubble}`}>
                <span className={styles.aiTypingText}>Đang suy nghĩ</span>
                <span className={styles.typingDots} aria-hidden="true">
                  <span></span><span></span><span></span>
                </span>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className={styles.chatFooter}>
        {isAiChat && (
          <div className={styles.aiPromptBar}>
            {["Tóm tắt đoạn văn này", "Giải thích kiến thức", "Viết đoạn văn ngắn", "EverLink có bao nhiêu người dùng?"].map((prompt) => (
              <button
                key={prompt}
                type="button"
                className={styles.aiPromptChip}
                onClick={() => {
                  setMessageText(prompt);
                  inputRef.current?.focus();
                }}
              >
                {prompt}
              </button>
            ))}
          </div>
        )}
        <form onSubmit={handleSendText} className={styles.inputGroup}>
          <button
            type="button"
            className={`${styles.toggleImageBtn} ${showImagePicker ? styles.toggleImageBtnActive : ""}`}
            onClick={handleToggleImagePicker}
            title={showImagePicker ? "Đóng" : "Chèn ảnh"}
          >
            {showImagePicker ? (
              <i className="bi bi-x-lg"></i>
            ) : (
              <i className="bi bi-arrow-right"></i>
            )}
          </button>

          {showImagePicker && (
            <>
              <input
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                ref={fileInputRef}
                style={{ display: "none" }}
                onChange={handleFileSelect}
              />
              <button
                type="button"
                className={styles.imagePickerBtn}
                onClick={() => fileInputRef.current?.click()}
                title="Chọn ảnh"
              >
                <i className="bi bi-image"></i>
              </button>
              {activeGroup.isPrivate && otherUserId && (
                <button
                  type="button"
                  className={styles.imagePickerBtn}
                  onClick={() => startCall(otherUserId, activeGroup.name, activeGroup.avatarUrl || "")}
                  title="Gọi video"
                  disabled={callState !== "idle"}
                >
                  <i className="bi bi-camera-video"></i>
                </button>
              )}
            </>
          )}

          {!activeGroup.isPrivate && mentionMatch && <div className="position-absolute bg-white border shadow rounded p-2" style={{bottom:70,maxHeight:220,overflowY:"auto",zIndex:10}}>
            <button type="button" className="btn btn-light d-block" onClick={()=>insertMention("@everyone")}>@ mọi người</button>
            {mentionChoices.map(m=><button key={m.id} type="button" className="btn btn-light d-block" onClick={()=>insertMention(`@[${m.fullName}](${m.id})`)}>{m.fullName}</button>)}
          </div>}
          <div className={styles.inputWrapper}>
            <textarea
              ref={inputRef}
              className={styles.inputField}
              placeholder={isAiChat ? "Hỏi EverLink AI bất cứ điều gì..." : "Nhập tin nhắn..."}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              onKeyDown={handleKeyDown}
              onFocus={handleInputFocus}
              rows={1}
            />
          </div>
          {messageText.trim() && (
            <button type="submit" className={`btn btn-primary ${styles.sendBtn}`}>
              <i className="bi bi-send"></i>
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
