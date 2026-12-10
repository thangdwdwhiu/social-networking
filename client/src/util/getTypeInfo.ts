const getTypeInfo = (type: string) => {
  switch (type) {
    case "mention": return {label: "đã nhắc đến bạn trong nhóm",badge:"badge bg-info",icon:"bi-at"};
    case "changeNameGroup":
      return {
        label: "Đã đổi tên nhóm",
        badge: "badge bg-success",
        icon: "bi-heart-fill text-danger",
      };
    case "like":
      return {
        label: "Thích bài viết của bạn",
        badge: "badge bg-success",
        icon: "bi-heart-fill text-danger",
      };
    case "comment":
      return {
        label: "Bình luận mới về bài viết của bạn",
        badge: "badge bg-primary",
        icon: "bi-chat-fill text-primary",
      };
    case "friendRequest":
      return {
        label: "Lời mời kết bạn",
        badge: "badge bg-info text-dark",
        icon: "bi-person-plus-fill text-info",
      };
      case "newPost" :
          return {
        label: "Bài đăng mới",
        badge: "badge bg-info text-dark",
        icon: "bi-file-post",
      };
      case "chatMessage" :
          return {
        label: "Tin nhắn mới",
        badge: "badge bg-info text-dark",
        icon: "bi-file-post",
      };
      case "friendAccepted" :
        return {
        label: "đã chấp nhận lời mời kết bạn",
        badge: "badge bg-info text-dark",
        icon: "bi-file-post",
      };
    default:
      return {
        label: "Thông báo",
        badge: "badge bg-secondary",
        icon: "bi-bell-fill",
      };
  }
};
export default getTypeInfo