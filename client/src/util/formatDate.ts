export const formatDateToVietnam = (createdAt: string): string => {
  return new Date(createdAt.replace('Z', '')).toLocaleString(
    "vi-VN",
    { 
      year: "numeric",
      month: "2-digit", 
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    }
  );
};
