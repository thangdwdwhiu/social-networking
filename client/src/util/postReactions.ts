import type { PostReaction } from "@/types/database";

export const POST_REACTIONS = {
  LIKE: { emoji: "👍", label: "Thích", activeLabel: "Đã thích", color: "#1877f2", bg: "#e7f1ff" },
  LOVE: { emoji: "❤️", label: "Yêu thích", activeLabel: "Đã yêu thích", color: "#f33e58", bg: "#ffe9ed" },
  HAHA: { emoji: "😂", label: "Haha", activeLabel: "Haha", color: "#f7a800", bg: "#fff5d9" },
  WOW: { emoji: "😮", label: "Bất ngờ", activeLabel: "Bất ngờ", color: "#f7a800", bg: "#fff5d9" },
  SAD: { emoji: "😢", label: "Buồn", activeLabel: "Buồn", color: "#f7a800", bg: "#fff5d9" },
  ANGRY: { emoji: "😡", label: "Tức giận", activeLabel: "Tức giận", color: "#e9710f", bg: "#ffeedd" },
} satisfies Record<PostReaction, { emoji: string; label: string; activeLabel: string; color: string; bg: string }>;
