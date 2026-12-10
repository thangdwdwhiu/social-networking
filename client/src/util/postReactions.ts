import type { PostReaction } from "@/types/database";

export const POST_REACTIONS = {
  LIKE: { emoji: "👍", label: "Thích" },
  LOVE: { emoji: "❤️", label: "Yêu thích" },
  HAHA: { emoji: "😂", label: "Haha" },
  WOW: { emoji: "😮", label: "Bất ngờ" },
  SAD: { emoji: "😢", label: "Buồn" },
  ANGRY: { emoji: "😡", label: "Tức giận" },
} satisfies Record<PostReaction, { emoji: string; label: string }>;
