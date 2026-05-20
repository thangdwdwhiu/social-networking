export function formatLastSeen(lastSeen?: string | null): string {
  if (!lastSeen) return "";
  const now = Date.now();
  const then = new Date(lastSeen.endsWith("Z") || lastSeen.includes("+") ? lastSeen : lastSeen + "Z").getTime();
  const diffMs = now - then;
  if (diffMs < 0) return "Vừa xong";

  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return "Vài giây trước";

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ngày trước`;

  return new Date(lastSeen).toLocaleDateString("vi-VN");
}

export function getStatusText(isOnline: boolean, lastSeen?: string | null): string {
  if (isOnline) return "Đang hoạt động";
  const seen = formatLastSeen(lastSeen);
  return seen ? ` ${seen}` : "";
}
