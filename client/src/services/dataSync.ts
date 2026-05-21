import { ChatMessage, ChatGroup } from "@/services/chat.service";

type MessagesListener = (messages: ChatMessage[]) => void;
type ChatGroupsListener = (groups: ChatGroup[]) => void;
type UnreadListener = (count: number) => void;

class DataSync {
  private messagesByGroup = new Map<number, ChatMessage[]>();
  private msgListeners = new Map<number, Set<MessagesListener>>();

  private chatGroups: ChatGroup[] = [];
  private groupListeners = new Set<ChatGroupsListener>();

  private unreadCount = 0;
  private unreadListeners = new Set<UnreadListener>();

  private tempIdCounter = 0;

  // ==================== Messages ====================

  subscribeMessages(groupId: number, listener: MessagesListener): () => void {
    if (!this.msgListeners.has(groupId)) {
      this.msgListeners.set(groupId, new Set());
    }
    this.msgListeners.get(groupId)!.add(listener);
    const existing = this.messagesByGroup.get(groupId);
    if (existing) listener(existing);
    return () => this.msgListeners.get(groupId)?.delete(listener);
  }

  setMessages(groupId: number, messages: ChatMessage[]) {
    this.messagesByGroup.set(groupId, messages);
    this.notifyMessages(groupId);
  }

  appendMessage(groupId: number, message: ChatMessage) {
    const prev = this.messagesByGroup.get(groupId) || [];
    if (prev.some(m => m.id === message.id)) return;
    this.messagesByGroup.set(groupId, [...prev, message]);
    this.notifyMessages(groupId);
  }

  replaceTempMessage(groupId: number, tempId: number, realMessage: ChatMessage) {
    const prev = this.messagesByGroup.get(groupId) || [];
    const idx = prev.findIndex(m => m.id === tempId);
    if (idx === -1) {
      if (!prev.some(m => m.id === realMessage.id)) {
        this.appendMessage(groupId, realMessage);
      }
      return;
    }
    if (prev.some(m => m.id === realMessage.id && m.id !== tempId)) {
      this.messagesByGroup.set(groupId, prev.filter(m => m.id !== tempId));
    } else {
      const next = [...prev];
      next[idx] = realMessage;
      this.messagesByGroup.set(groupId, next);
    }
    this.notifyMessages(groupId);
  }

  removeMessage(groupId: number, messageId: number) {
    const prev = this.messagesByGroup.get(groupId);
    if (!prev) return;
    this.messagesByGroup.set(groupId, prev.filter(m => m.id !== messageId));
    this.notifyMessages(groupId);
  }

  // ==================== Chat Groups ====================

  subscribeChatGroups(listener: ChatGroupsListener): () => void {
    this.groupListeners.add(listener);
    if (this.chatGroups.length > 0) listener(this.chatGroups);
    return () => this.groupListeners.delete(listener);
  }

  setChatGroups(groups: ChatGroup[]) {
    this.chatGroups = groups;
    this.groupListeners.forEach(cb => cb(groups));
  }

  updateGroupLatestMessage(groupId: number, message: ChatMessage) {
    this.chatGroups = this.chatGroups.map(g => {
      if (g.id !== groupId) return g;
      return {
        ...g,
        latestMessage: message.content || "📷 Hình ảnh",
        latestMessageAt: message.createdAt,
        latestMessageSenderId: message.sender.id,
        latestMessageSender: message.sender.fullName,
      };
    });
    this.groupListeners.forEach(cb => cb(this.chatGroups));
  }

  resetUnread(groupId: number) {
    this.chatGroups = this.chatGroups.map(g => {
      if (g.id !== groupId) return g;
      return { ...g, unreadCount: 0 };
    });
    this.groupListeners.forEach(cb => cb(this.chatGroups));
  }

  // ==================== Unread Chat Count ====================

  subscribeUnreadCount(listener: UnreadListener): () => void {
    this.unreadListeners.add(listener);
    listener(this.unreadCount);
    return () => this.unreadListeners.delete(listener);
  }

  incrementUnreadCount() {
    this.unreadCount++;
    this.unreadListeners.forEach(cb => cb(this.unreadCount));
  }

  resetUnreadCount() {
    this.unreadCount = 0;
    this.unreadListeners.forEach(cb => cb(this.unreadCount));
  }

  // ==================== Getters ====================

  getMessages(groupId: number): ChatMessage[] {
    return this.messagesByGroup.get(groupId) || [];
  }

  getChatGroups(): ChatGroup[] {
    return this.chatGroups;
  }

  // ==================== Helpers ====================

  generateTempId(): number {
    this.tempIdCounter++;
    return -(Date.now() + this.tempIdCounter);
  }

  private notifyMessages(groupId: number) {
    const listeners = this.msgListeners.get(groupId);
    const messages = this.messagesByGroup.get(groupId) || [];
    listeners?.forEach(cb => cb(messages));
  }
}

export const dataSync = new DataSync();
