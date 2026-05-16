const getTypeInfo = (type: string) => {
  switch (type) {
    case "like":
      return {
        label: "Like mới",
        badge: "badge bg-success",
        icon: "bi-heart-fill text-danger",
      };
    case "comment":
      return {
        label: "Bình luận mới",
        badge: "badge bg-primary",
        icon: "bi-chat-fill text-primary",
      };
    case "friendRequest":
      return {
        label: "Lời mời kết bạn",
        badge: "badge bg-info text-dark",
        icon: "bi-person-plus-fill text-info",
      };
      case "new_post" :
          return {
        label: "Bài đăng mới",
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