"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import getImageUrl from "@/util/getImageUrl";
import styles from "./admin.module.css";

type ActivityItem = { date: string; label: string; users: number; posts: number };

type Overview = {
  users: number;
  posts: number;
  groups: number;
  comments: number;
  likes: number;
  messages: number;
  notifications: number;
  activeSessions: number;
  onlineUsers: number;
  newUsers7d: number;
  newPosts7d: number;
  activity: ActivityItem[];
};

type UserRow = {
  id: number;
  fullName: string;
  email: string;
  role: string;
  avatarUrl: string | null;
  createdAt: string | null;
  googleAccount: boolean;
  postCount: number;
};

type UsersResponse = {
  users: UserRow[];
  total: number;
  page: number;
  size: number;
  totalPages: number;
};

type AdminMedia = {
  id?: number | null;
  type: "IMAGE" | "VIDEO";
  url: string;
  thumbnailUrl?: string | null;
};

type AdminPost = {
  id: number;
  content: string | null;
  imageUrl?: string | null;
  videoUrl?: string | null;
  videoThumbnail?: string | null;
  visibility?: string;
  media?: AdminMedia[];
  hashtags?: string[];
  createdAt: string;
  author: { id: number; fullName: string; avatarUrl: string | null };
  likes: { userId: number; reaction?: string }[];
  comments: { id: number }[];
};

type PostsResponse = {
  posts: AdminPost[];
  hasMore: boolean;
  total: number;
  page: number;
  size: number;
  totalPages: number;
};

type GroupRow = {
  id: number;
  name: string;
  isPrivate: boolean;
  createdAt: string | null;
  memberCount: number;
  messageCount: number;
};

type GroupsResponse = {
  groups: GroupRow[];
  total: number;
  page: number;
  size: number;
  totalPages: number;
};

type StorageSettings = {
  primaryStorage: "SERVER" | "CLOUDINARY";
  cloudinaryEnabled: boolean;
};

type AdminTab = "overview" | "users" | "posts" | "groups" | "storage";

const PAGE_SIZE = 10;

const VISIBILITY_OPTIONS = [
  { value: "", label: "Tất cả quyền riêng tư" },
  { value: "PUBLIC", label: "Công khai" },
  { value: "FRIENDS", label: "Bạn bè" },
  { value: "PRIVATE", label: "Chỉ mình tôi" },
  { value: "CUSTOM", label: "Một số người" },
];

const visibilityLabel = (visibility?: string) => {
  switch (visibility) {
    case "FRIENDS": return "Bạn bè";
    case "PRIVATE": return "Chỉ mình tôi";
    case "CUSTOM": return "Một số người";
    default: return "Công khai";
  }
};

const visibilityClass = (visibility?: string) => {
  switch (visibility) {
    case "FRIENDS": return styles.visibilityFriends;
    case "PRIVATE": return styles.visibilityPrivate;
    case "CUSTOM": return styles.visibilityCustom;
    default: return styles.visibilityPublic;
  }
};

const formatDateTime = (value?: string | null) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatDate = (value?: string | null) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("vi-VN");
};

const avatarFor = (avatarUrl: string | null | undefined, name: string) =>
  avatarUrl
    ? getImageUrl(avatarUrl)
    : `https://ui-avatars.com/api/?name=${encodeURIComponent(name || "U")}&background=0d6efd&color=fff`;

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const isForbiddenError = (message: string) =>
  message === "Forbidden"
  || message.toLowerCase().includes("administrator")
  || message.toLowerCase().includes("quản trị");

const postMediaFor = (post: AdminPost): AdminMedia[] => {
  if (post.media && post.media.length > 0) return post.media;
  const legacy: AdminMedia[] = [];
  if (post.imageUrl) legacy.push({ type: "IMAGE", url: post.imageUrl });
  if (post.videoUrl) {
    legacy.push({ type: "VIDEO", url: post.videoUrl, thumbnailUrl: post.videoThumbnail });
  }
  return legacy;
};

function Pagination({
  page,
  totalPages,
  onChange,
  loading,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  loading?: boolean;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className={styles.pagination}>
      <span className={styles.pageInfo}>Trang {page + 1} / {totalPages}</span>
      <div className={styles.pageButtons}>
        <button
          type="button"
          className={styles.pageBtn}
          disabled={loading || page <= 0}
          onClick={() => onChange(page - 1)}
        >
          <i className="bi bi-chevron-left me-1"></i> Trước
        </button>
        <span className={styles.pageIndicator}>{page + 1}</span>
        <button
          type="button"
          className={styles.pageBtn}
          disabled={loading || page >= totalPages - 1}
          onClick={() => onChange(page + 1)}
        >
          Sau <i className="bi bi-chevron-right ms-1"></i>
        </button>
      </div>
    </div>
  );
}

export default function AdminPage() {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [overview, setOverview] = useState<Overview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);

  const [userPage, setUserPage] = useState(0);
  const [userQuery, setUserQuery] = useState("");
  const [userRole, setUserRole] = useState("");
  const [usersData, setUsersData] = useState<UsersResponse | null>(null);
  const [usersLoading, setUsersLoading] = useState(false);

  const [postPage, setPostPage] = useState(1);
  const [postQuery, setPostQuery] = useState("");
  const [postVisibility, setPostVisibility] = useState("");
  const [postsData, setPostsData] = useState<PostsResponse | null>(null);
  const [postsLoading, setPostsLoading] = useState(false);

  const [groupPage, setGroupPage] = useState(0);
  const [groupQuery, setGroupQuery] = useState("");
  const [groupsData, setGroupsData] = useState<GroupsResponse | null>(null);
  const [groupsLoading, setGroupsLoading] = useState(false);

  const [storageData, setStorageData] = useState<StorageSettings | null>(null);
  const [storageLoading, setStorageLoading] = useState(false);
  const [storageSaving, setStorageSaving] = useState(false);

  const handleLoadError = useCallback((err: unknown) => {
    const message = getErrorMessage(err, "Không thể tải dữ liệu quản trị");
    if (isForbiddenError(message)) {
      setAccessDenied(true);
      setError("");
    } else {
      setError(message);
    }
  }, []);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const data = await api<Overview>("/admin/overview");
      setOverview(data);
      setAccessDenied(false);
      setError("");
    } catch (err) {
      handleLoadError(err);
    } finally {
      setOverviewLoading(false);
    }
  }, [handleLoadError]);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const params = new URLSearchParams({ page: String(userPage), size: String(PAGE_SIZE) });
      if (userQuery.trim()) params.set("q", userQuery.trim());
      if (userRole) params.set("role", userRole);
      const data = await api<UsersResponse>(`/admin/users?${params.toString()}`);
      setUsersData(data);
      setAccessDenied(false);
      setError("");
    } catch (err) {
      handleLoadError(err);
    } finally {
      setUsersLoading(false);
    }
  }, [handleLoadError, userPage, userQuery, userRole]);

  const loadPosts = useCallback(async () => {
    setPostsLoading(true);
    try {
      const params = new URLSearchParams({ page: String(postPage), size: String(PAGE_SIZE) });
      if (postQuery.trim()) params.set("q", postQuery.trim());
      if (postVisibility) params.set("visibility", postVisibility);
      const data = await api<PostsResponse>(`/admin/posts?${params.toString()}`);
      setPostsData(data);
      setAccessDenied(false);
      setError("");
    } catch (err) {
      handleLoadError(err);
    } finally {
      setPostsLoading(false);
    }
  }, [handleLoadError, postPage, postQuery, postVisibility]);

  const loadGroups = useCallback(async () => {
    setGroupsLoading(true);
    try {
      const params = new URLSearchParams({ page: String(groupPage), size: String(PAGE_SIZE) });
      if (groupQuery.trim()) params.set("q", groupQuery.trim());
      const data = await api<GroupsResponse>(`/admin/groups?${params.toString()}`);
      setGroupsData(data);
      setAccessDenied(false);
      setError("");
    } catch (err) {
      handleLoadError(err);
    } finally {
      setGroupsLoading(false);
    }
  }, [handleLoadError, groupPage, groupQuery]);

  const loadStorage = useCallback(async () => {
    setStorageLoading(true);
    try {
      const data = await api<StorageSettings>("/admin/storage-settings");
      setStorageData(data);
      setAccessDenied(false);
      setError("");
    } catch (err) {
      handleLoadError(err);
    } finally {
      setStorageLoading(false);
    }
  }, [handleLoadError]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (accessDenied || activeTab === "overview") return;
    const timer = setTimeout(() => {
      if (activeTab === "users") void loadUsers();
      else if (activeTab === "posts") void loadPosts();
      else if (activeTab === "groups") void loadGroups();
      else if (activeTab === "storage") void loadStorage();
    }, 220);
    return () => clearTimeout(timer);
  }, [activeTab, accessDenied, loadUsers, loadPosts, loadGroups, loadStorage]);

  const handleRefresh = async () => {
    await loadOverview();
    if (activeTab === "users") await loadUsers();
    else if (activeTab === "posts") await loadPosts();
    else if (activeTab === "groups") await loadGroups();
    else if (activeTab === "storage") await loadStorage();
    toast.success("Đã làm mới dữ liệu");
  };

  const handleSaveStorage = async (next: StorageSettings) => {
    setStorageSaving(true);
    try {
      const saved = await api<StorageSettings>("/admin/storage-settings", {
        method: "PATCH",
        body: JSON.stringify(next),
      });
      setStorageData(saved);
      toast.success("Đã lưu cấu hình lưu trữ");
    } catch (err) {
      toast.error(getErrorMessage(err, "Không thể lưu cấu hình lưu trữ"));
    } finally {
      setStorageSaving(false);
    }
  };

  const handleRoleChange = async (user: UserRow, role: string) => {
    if (role === user.role) return;
    setBusyKey(`role-${user.id}`);
    try {
      await api(`/admin/users/${user.id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });
      toast.success(`Đã cập nhật quyền cho ${user.fullName}`);
      await loadUsers();
    } catch (err) {
      toast.error(getErrorMessage(err, "Không thể đổi quyền người dùng"));
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeletePost = async (post: AdminPost) => {
    if (!window.confirm(`Gỡ bài viết #${post.id} của ${post.author.fullName}?`)) return;
    setBusyKey(`post-${post.id}`);
    try {
      await api(`/admin/posts/${post.id}`, { method: "DELETE" });
      toast.success("Đã gỡ bài viết");
      await Promise.all([loadPosts(), loadOverview()]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Không thể gỡ bài viết"));
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteGroup = async (group: GroupRow) => {
    if (!window.confirm(`Xóa vĩnh viễn "${group.name}" cùng toàn bộ tin nhắn?`)) return;
    setBusyKey(`group-${group.id}`);
    try {
      await api(`/admin/groups/${group.id}`, { method: "DELETE" });
      toast.success("Đã xóa nhóm trò chuyện");
      await Promise.all([loadGroups(), loadOverview()]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Không thể xóa nhóm"));
    } finally {
      setBusyKey(null);
    }
  };

  if (accessDenied) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <div className={styles.deniedCard}>
            <div className={styles.deniedIcon}><i className="bi bi-shield-lock-fill"></i></div>
            <div className={styles.deniedTitle}>Không có quyền truy cập</div>
            <p className={styles.deniedText}>
              Chỉ tài khoản có quyền quản trị viên mới được phép vào trang này.
            </p>
            <Link href="/" className="btn btn-primary">
              <i className="bi bi-house-door me-1"></i> Về trang chủ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const maxActivity = Math.max(
    1,
    ...(overview?.activity || []).flatMap(item => [item.users, item.posts])
  );

  const tabs: { key: AdminTab; label: string; icon: string; count?: number }[] = [
    { key: "overview", label: "Tổng quan", icon: "bi-speedometer2" },
    { key: "users", label: "Người dùng", icon: "bi-people-fill", count: overview?.users },
    { key: "posts", label: "Bài viết", icon: "bi-file-post-fill", count: overview?.posts },
    { key: "groups", label: "Nhóm chat", icon: "bi-chat-square-text-fill", count: overview?.groups },
    { key: "storage", label: "Lưu trữ", icon: "bi-hdd-network-fill" },
  ];

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.hero}>
          <div className={styles.heroLeft}>
            <span className={styles.heroIcon}><i className="bi bi-shield-fill-check"></i></span>
            <div>
              <h1 className={styles.heroTitle}>Trung tâm quản trị</h1>
              <p className={styles.heroSubtitle}>Theo dõi hoạt động, quản lý thành viên và kiểm duyệt nội dung hệ thống</p>
            </div>
          </div>
          <div className={styles.heroActions}>
            <button
              type="button"
              className={styles.refreshBtn}
              onClick={() => void handleRefresh()}
              disabled={overviewLoading}
            >
              <i className={`bi bi-arrow-clockwise ${overviewLoading ? "spin" : ""}`}></i>
              Làm mới
            </button>
          </div>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Khu vực quản trị">
          {tabs.map(tab => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              className={`${styles.tab} ${activeTab === tab.key ? styles.tabActive : ""}`}
              onClick={() => setActiveTab(tab.key)}
            >
              <i className={`bi ${tab.icon}`}></i>
              {tab.label}
              {typeof tab.count === "number" && (
                <span className={styles.tabCount}>{tab.count}</span>
              )}
            </button>
          ))}
        </div>

        {error && (
          <div className={styles.errorBox} role="alert">
            <i className="bi bi-exclamation-triangle-fill"></i>
            <span>{error}</span>
          </div>
        )}

        {activeTab === "overview" && (
          <>
            {overviewLoading && !overview ? (
              <div className={styles.panel}>
                <div className={styles.loadingBox}>
                  <div className="spinner-border text-primary" role="status" />
                </div>
              </div>
            ) : overview ? (
              <>
                <div className={styles.statsGrid}>
                  <div className={styles.statCard}>
                    <span className={`${styles.statIcon} ${styles.blue}`}><i className="bi bi-people-fill"></i></span>
                    <div>
                      <div className={styles.statValue}>{overview.users}</div>
                      <div className={styles.statLabel}>Người dùng</div>
                    </div>
                  </div>
                  <div className={styles.statCard}>
                    <span className={`${styles.statIcon} ${styles.purple}`}><i className="bi bi-file-post-fill"></i></span>
                    <div>
                      <div className={styles.statValue}>{overview.posts}</div>
                      <div className={styles.statLabel}>Bài viết</div>
                    </div>
                  </div>
                  <div className={styles.statCard}>
                    <span className={`${styles.statIcon} ${styles.teal}`}><i className="bi bi-chat-square-text-fill"></i></span>
                    <div>
                      <div className={styles.statValue}>{overview.groups}</div>
                      <div className={styles.statLabel}>Hội thoại</div>
                    </div>
                  </div>
                  <div className={styles.statCard}>
                    <span className={`${styles.statIcon} ${styles.orange}`}><i className="bi bi-chat-dots-fill"></i></span>
                    <div>
                      <div className={styles.statValue}>{overview.comments}</div>
                      <div className={styles.statLabel}>Bình luận</div>
                    </div>
                  </div>
                  <div className={styles.statCard}>
                    <span className={`${styles.statIcon} ${styles.pink}`}><i className="bi bi-heart-fill"></i></span>
                    <div>
                      <div className={styles.statValue}>{overview.likes}</div>
                      <div className={styles.statLabel}>Lượt cảm xúc</div>
                    </div>
                  </div>
                  <div className={styles.statCard}>
                    <span className={`${styles.statIcon} ${styles.green}`}><i className="bi bi-envelope-fill"></i></span>
                    <div>
                      <div className={styles.statValue}>{overview.messages}</div>
                      <div className={styles.statLabel}>Tin nhắn</div>
                    </div>
                  </div>
                </div>

                <div className={styles.secondaryStats}>
                  <div className={styles.miniStat}>
                    <span className={`${styles.miniStatIcon} ${styles.green}`}><i className="bi bi-broadcast"></i></span>
                    <div>
                      <div className={styles.miniStatValue}>{overview.onlineUsers}</div>
                      <div className={styles.miniStatLabel}>Đang online</div>
                    </div>
                  </div>
                  <div className={styles.miniStat}>
                    <span className={`${styles.miniStatIcon} ${styles.blue}`}><i className="bi bi-phone"></i></span>
                    <div>
                      <div className={styles.miniStatValue}>{overview.activeSessions}</div>
                      <div className={styles.miniStatLabel}>Phiên đang hoạt động</div>
                    </div>
                  </div>
                  <div className={styles.miniStat}>
                    <span className={`${styles.miniStatIcon} ${styles.orange}`}><i className="bi bi-person-plus-fill"></i></span>
                    <div>
                      <div className={styles.miniStatValue}>{overview.newUsers7d}</div>
                      <div className={styles.miniStatLabel}>Người dùng mới (7 ngày)</div>
                    </div>
                  </div>
                  <div className={styles.miniStat}>
                    <span className={`${styles.miniStatIcon} ${styles.purple}`}><i className="bi bi-pencil-square"></i></span>
                    <div>
                      <div className={styles.miniStatValue}>{overview.newPosts7d}</div>
                      <div className={styles.miniStatLabel}>Bài viết mới (7 ngày)</div>
                    </div>
                  </div>
                </div>

                <div className={styles.panel}>
                  <div className={styles.panelHeader}>
                    <h2 className={styles.panelTitle}>
                      <i className="bi bi-bar-chart-line-fill text-primary"></i>
                      Hoạt động 7 ngày gần đây
                    </h2>
                    <div className={styles.chartLegend}>
                      <span><span className={`${styles.legendDot} ${styles.chartBarUsers}`}></span>Người dùng mới</span>
                      <span><span className={`${styles.legendDot} ${styles.chartBarPosts}`}></span>Bài viết mới</span>
                    </div>
                  </div>
                  <div className={styles.panelBody}>
                    <div className={styles.chart}>
                      {(overview.activity || []).map(day => (
                        <div className={styles.chartCol} key={day.date} title={`${day.label}: ${day.users} người dùng, ${day.posts} bài viết`}>
                          <div className={styles.chartBars}>
                            <div
                              className={`${styles.chartBar} ${styles.chartBarUsers}`}
                              style={{ height: `${Math.max(4, (day.users / maxActivity) * 100)}%` }}
                            ></div>
                            <div
                              className={`${styles.chartBar} ${styles.chartBarPosts}`}
                              style={{ height: `${Math.max(4, (day.posts / maxActivity) * 100)}%` }}
                            ></div>
                          </div>
                          <span className={styles.chartLabel}>{day.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className={styles.quickGrid}>
                  <button type="button" className={styles.quickCard} onClick={() => setActiveTab("users")}>
                    <span className={`${styles.quickIcon} ${styles.blue}`}><i className="bi bi-people-fill"></i></span>
                    <span>
                      <span className={styles.quickTitle}>Quản lý người dùng</span>
                      <span className={styles.quickDesc}>Tìm kiếm, phân quyền thành viên</span>
                    </span>
                  </button>
                  <button type="button" className={styles.quickCard} onClick={() => setActiveTab("posts")}>
                    <span className={`${styles.quickIcon} ${styles.purple}`}><i className="bi bi-file-post-fill"></i></span>
                    <span>
                      <span className={styles.quickTitle}>Kiểm duyệt bài viết</span>
                      <span className={styles.quickDesc}>Xem và gỡ nội dung vi phạm</span>
                    </span>
                  </button>
                  <button type="button" className={styles.quickCard} onClick={() => setActiveTab("groups")}>
                    <span className={`${styles.quickIcon} ${styles.teal}`}><i className="bi bi-chat-square-text-fill"></i></span>
                    <span>
                      <span className={styles.quickTitle}>Quản lý nhóm chat</span>
                      <span className={styles.quickDesc}>Thống kê và xóa hội thoại</span>
                    </span>
                  </button>
                </div>
              </>
            ) : (
              <div className={styles.panel}>
                <div className={styles.emptyBox}>Không có dữ liệu tổng quan.</div>
              </div>
            )}
          </>
        )}

        {activeTab === "users" && (
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <div className={styles.toolbar} style={{ flex: 1 }}>
                <div className={styles.searchBox}>
                  <i className="bi bi-search"></i>
                  <input
                    className={styles.searchInput}
                    type="search"
                    placeholder="Tìm theo tên hoặc email..."
                    value={userQuery}
                    onChange={(event) => {
                      setUserQuery(event.target.value);
                      setUserPage(0);
                    }}
                    aria-label="Tìm người dùng"
                  />
                </div>
                <select
                  className={styles.filterSelect}
                  value={userRole}
                  onChange={(event) => {
                    setUserRole(event.target.value);
                    setUserPage(0);
                  }}
                  aria-label="Lọc theo quyền"
                >
                  <option value="">Tất cả quyền</option>
                  <option value="USER">Thành viên</option>
                  <option value="ADMIN">Quản trị viên</option>
                </select>
                <span className={styles.totalBadge}>{usersData?.total ?? 0} người dùng</span>
              </div>
            </div>

            <div className={`${styles.userGrid} ${styles.userGridHeader}`}>
              <span>Người dùng</span>
              <span>Phương thức</span>
              <span>Bài viết</span>
              <span>Ngày tạo</span>
              <span>Quyền</span>
              <span>Thao tác</span>
            </div>

            {usersLoading && !usersData ? (
              <div className={styles.loadingBox}>
                <div className="spinner-border text-primary" role="status" />
              </div>
            ) : (usersData?.users?.length ?? 0) === 0 ? (
              <div className={styles.emptyBox}>
                <i className={`bi bi-people ${styles.emptyIcon}`}></i>
                Không tìm thấy người dùng phù hợp.
              </div>
            ) : (
              usersData?.users.map(user => {
                const isSelf = currentUser?.id === user.id;
                return (
                  <div className={styles.userGrid} key={user.id}>
                    <div className={styles.userMain}>
                      <img
                        src={avatarFor(user.avatarUrl, user.fullName)}
                        alt={user.fullName}
                        className={styles.avatar}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div className={styles.userNameLine}>
                          <span className={styles.userName}>{user.fullName}</span>
                          {isSelf && <span className={styles.meBadge}>Bạn</span>}
                          {user.role === "ADMIN" && (
                            <span className={`${styles.badge} ${styles.badgeAdmin}`}>
                              <i className="bi bi-shield-fill-check"></i> Admin
                            </span>
                          )}
                        </div>
                        <div className={styles.userEmail}>{user.email}</div>
                      </div>
                    </div>
                    <div className={styles.cell}>
                      <span className={styles.cellLabel}>Phương thức</span>
                      <span className={`${styles.badge} ${user.googleAccount ? styles.badgeGoogle : styles.badgePassword}`}>
                        <i className={`bi ${user.googleAccount ? "bi-google" : "bi-key-fill"}`}></i>
                        {user.googleAccount ? "Google" : "Mật khẩu"}
                      </span>
                    </div>
                    <div className={styles.cell}>
                      <span className={styles.cellLabel}>Bài viết</span>
                      <span>{user.postCount}</span>
                    </div>
                    <div className={styles.cell}>
                      <span className={styles.cellLabel}>Ngày tạo</span>
                      <span>{formatDate(user.createdAt)}</span>
                    </div>
                    <div className={styles.cell}>
                      <span className={styles.cellLabel}>Quyền</span>
                      <select
                        className={styles.roleSelect}
                        value={user.role}
                        disabled={busyKey === `role-${user.id}` || isSelf}
                        title={isSelf ? "Không thể tự thay đổi quyền của chính mình" : "Thay đổi quyền người dùng"}
                        onChange={(event) => void handleRoleChange(user, event.target.value)}
                        aria-label={`Quyền của ${user.fullName}`}
                      >
                        <option value="USER">Thành viên</option>
                        <option value="ADMIN">Quản trị viên</option>
                      </select>
                    </div>
                    <div className={styles.cell}>
                      <span className={styles.cellLabel}>Thao tác</span>
                      <Link href={`/profile/${user.id}`} className={styles.iconBtn} target="_blank">
                        <i className="bi bi-box-arrow-up-right"></i>
                        Hồ sơ
                      </Link>
                    </div>
                  </div>
                );
              })
            )}

            <Pagination
              page={usersData?.page ?? userPage}
              totalPages={usersData?.totalPages ?? 1}
              onChange={setUserPage}
              loading={usersLoading}
            />
          </div>
        )}

        {activeTab === "posts" && (
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <div className={styles.toolbar} style={{ flex: 1 }}>
                <div className={styles.searchBox}>
                  <i className="bi bi-search"></i>
                  <input
                    className={styles.searchInput}
                    type="search"
                    placeholder="Tìm nội dung hoặc tên tác giả..."
                    value={postQuery}
                    onChange={(event) => {
                      setPostQuery(event.target.value);
                      setPostPage(1);
                    }}
                    aria-label="Tìm bài viết"
                  />
                </div>
                <select
                  className={styles.filterSelect}
                  value={postVisibility}
                  onChange={(event) => {
                    setPostVisibility(event.target.value);
                    setPostPage(1);
                  }}
                  aria-label="Lọc theo quyền riêng tư"
                >
                  {VISIBILITY_OPTIONS.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
                <span className={styles.totalBadge}>{postsData?.total ?? 0} bài viết</span>
              </div>
            </div>

            <div className={styles.panelBody}>
              {postsLoading && !postsData ? (
                <div className={styles.loadingBox}>
                  <div className="spinner-border text-primary" role="status" />
                </div>
              ) : (postsData?.posts?.length ?? 0) === 0 ? (
                <div className={styles.emptyBox}>
                  <i className={`bi bi-file-post ${styles.emptyIcon}`}></i>
                  Không tìm thấy bài viết phù hợp.
                </div>
              ) : (
                <div className={styles.postList}>
                  {postsData?.posts.map(post => {
                    const media = postMediaFor(post);
                    const isDeleting = busyKey === `post-${post.id}`;
                    return (
                      <div className={styles.postCard} key={post.id}>
                        <div className={styles.postHeader}>
                          <div className={styles.postAuthor}>
                            <img
                              src={avatarFor(post.author.avatarUrl, post.author.fullName)}
                              alt={post.author.fullName}
                              className={styles.postAuthorAvatar}
                            />
                            <div>
                              <div className={styles.postAuthorName}>{post.author.fullName}</div>
                              <div className={styles.postTime}>#{post.id} • {formatDateTime(post.createdAt)}</div>
                            </div>
                          </div>
                          <div className={styles.postBadges}>
                            <span className={`${styles.badge} ${visibilityClass(post.visibility)}`}>
                              <i className="bi bi-shield-lock"></i>
                              {visibilityLabel(post.visibility)}
                            </span>
                          </div>
                        </div>

                        {post.content ? (
                          <p className={styles.postContent}>{post.content}</p>
                        ) : (
                          <p className={`${styles.postContent} ${styles.postContentEmpty}`}>Bài viết không có nội dung chữ</p>
                        )}

                        {(post.hashtags?.length ?? 0) > 0 && (
                          <div className={styles.hashtagRow}>
                            {post.hashtags?.map(tag => (
                              <span className={styles.hashtagChip} key={tag}>#{tag}</span>
                            ))}
                          </div>
                        )}

                        {media.length > 0 && (
                          <div className={styles.mediaStrip}>
                            {media.slice(0, 4).map((item, index) => (
                              item.type === "VIDEO" ? (
                                item.thumbnailUrl ? (
                                  <div style={{ position: "relative" }} key={item.id ?? index}>
                                    <img
                                      src={getImageUrl(item.thumbnailUrl)}
                                      alt="Video"
                                      className={styles.mediaThumb}
                                    />
                                    <i className="bi bi-play-circle-fill text-white" style={{ position: "absolute", inset: 0, margin: "auto", width: "fit-content", height: "fit-content", fontSize: "1.4rem", textShadow: "0 1px 4px rgba(0,0,0,0.5)" }}></i>
                                  </div>
                                ) : (
                                  <div className={styles.mediaMore} key={item.id ?? index}>
                                    <i className="bi bi-play-btn fs-4"></i>
                                  </div>
                                )
                              ) : (
                                <img
                                  key={item.id ?? index}
                                  src={getImageUrl(item.url)}
                                  alt="Media"
                                  className={styles.mediaThumb}
                                />
                              )
                            ))}
                            {media.length > 4 && (
                              <div className={styles.mediaMore}>+{media.length - 4}</div>
                            )}
                          </div>
                        )}

                        <div className={styles.postFooter}>
                          <div className={styles.postStats}>
                            <span><i className="bi bi-hand-thumbs-up me-1"></i>{post.likes?.length ?? 0} cảm xúc</span>
                            <span><i className="bi bi-chat me-1"></i>{post.comments?.length ?? 0} bình luận</span>
                            <span><i className="bi bi-images me-1"></i>{media.length} media</span>
                          </div>
                          <div className={styles.postActions}>
                            <a
                              href={`/post/${post.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className={styles.iconBtn}
                            >
                              <i className="bi bi-box-arrow-up-right"></i>
                              Xem bài
                            </a>
                            <button
                              type="button"
                              className={styles.dangerBtn}
                              onClick={() => void handleDeletePost(post)}
                              disabled={isDeleting}
                            >
                              <i className="bi bi-trash"></i>
                              {isDeleting ? "Đang gỡ..." : "Gỡ bài"}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <Pagination
              page={Math.max(0, (postsData?.page ?? postPage) - 1)}
              totalPages={postsData?.totalPages ?? 1}
              onChange={(nextZeroBased) => setPostPage(nextZeroBased + 1)}
              loading={postsLoading}
            />
          </div>
        )}

        {activeTab === "groups" && (
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <div className={styles.toolbar} style={{ flex: 1 }}>
                <div className={styles.searchBox}>
                  <i className="bi bi-search"></i>
                  <input
                    className={styles.searchInput}
                    type="search"
                    placeholder="Tìm nhóm chat theo tên..."
                    value={groupQuery}
                    onChange={(event) => {
                      setGroupQuery(event.target.value);
                      setGroupPage(0);
                    }}
                    aria-label="Tìm nhóm chat"
                  />
                </div>
                <span className={styles.totalBadge}>{groupsData?.total ?? 0} hội thoại</span>
              </div>
            </div>

            <div className={styles.panelBody}>
              {groupsLoading && !groupsData ? (
                <div className={styles.loadingBox}>
                  <div className="spinner-border text-primary" role="status" />
                </div>
              ) : (groupsData?.groups?.length ?? 0) === 0 ? (
                <div className={styles.emptyBox}>
                  <i className={`bi bi-chat-square-text ${styles.emptyIcon}`}></i>
                  Không tìm thấy nhóm chat phù hợp.
                </div>
              ) : (
                <div className={styles.groupList}>
                  {groupsData?.groups.map(group => {
                    const isDeleting = busyKey === `group-${group.id}`;
                    return (
                      <div className={styles.groupCard} key={group.id}>
                        <span className={`${styles.groupIcon} ${group.isPrivate ? styles.groupIconPrivate : ""}`}>
                          <i className={`bi ${group.isPrivate ? "bi-chat-heart-fill" : "bi-people-fill"}`}></i>
                        </span>
                        <div className={styles.groupInfo}>
                          <div className={styles.groupName}>{group.name}</div>
                          <div className={styles.groupMeta}>
                            <span className={`${styles.badge} ${group.isPrivate ? styles.badgeUser : styles.badgeAdmin}`}>
                              {group.isPrivate ? "Trò chuyện riêng" : "Nhóm"}
                            </span>
                            <span><i className="bi bi-people me-1"></i>{group.memberCount} thành viên</span>
                            <span><i className="bi bi-chat-dots me-1"></i>{group.messageCount} tin nhắn</span>
                            <span><i className="bi bi-calendar3 me-1"></i>{formatDate(group.createdAt)}</span>
                          </div>
                        </div>
                        <div className={styles.groupActions}>
                          <Link href={`/chat?group=${group.id}`} className={styles.iconBtn} target="_blank">
                            <i className="bi bi-box-arrow-up-right"></i>
                            Mở chat
                          </Link>
                          <button
                            type="button"
                            className={styles.dangerBtn}
                            onClick={() => void handleDeleteGroup(group)}
                            disabled={isDeleting}
                          >
                            <i className="bi bi-trash"></i>
                            {isDeleting ? "Đang xóa..." : "Xóa nhóm"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <Pagination
              page={groupsData?.page ?? groupPage}
              totalPages={groupsData?.totalPages ?? 1}
              onChange={setGroupPage}
              loading={groupsLoading}
            />
          </div>
        )}

        {activeTab === "storage" && (
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>
                <i className="bi bi-hdd-network-fill text-primary"></i>
                Cấu hình lưu trữ ảnh & video
              </h2>
              <span className={styles.totalBadge}>Dành cho quản trị viên</span>
            </div>
            <div className={styles.panelBody}>
              {storageLoading && !storageData ? (
                <div className={styles.loadingBox}>
                  <div className="spinner-border text-primary" role="status" />
                </div>
              ) : storageData ? (
                <div className={styles.storageConfig}>
                  <div className={styles.storageBlock}>
                    <div className={styles.storageLabel}>Nơi lưu chính</div>
                    <p className={styles.storageHint}>
                      URL trả về cho bài viết, ảnh đại diện và tin nhắn sẽ lấy từ nơi lưu chính.
                      Khi Cloudinary được bật, hệ thống luôn lưu đồng thời cả server và Cloudinary;
                      nếu một nơi lỗi sẽ tự động dùng bản lưu ở nơi còn lại.
                    </p>
                    <div className={styles.storageOptions}>
                      <label className={`${styles.storageOption} ${storageData.primaryStorage === "SERVER" ? styles.storageOptionActive : ""}`}>
                        <input
                          type="radio"
                          name="primaryStorage"
                          checked={storageData.primaryStorage === "SERVER"}
                          onChange={() => setStorageData({ ...storageData, primaryStorage: "SERVER" })}
                        />
                        <span>
                          <span className={styles.storageOptionTitle}>Server (ổ đĩa máy chủ)</span>
                          <span className={styles.storageOptionDesc}>Mặc định, nhanh, không phụ thuộc mạng ngoài. File lưu tại thư mục uploads trên ổ D:.</span>
                        </span>
                      </label>
                      <label className={`${styles.storageOption} ${storageData.primaryStorage === "CLOUDINARY" ? styles.storageOptionActive : ""}`}>
                        <input
                          type="radio"
                          name="primaryStorage"
                          checked={storageData.primaryStorage === "CLOUDINARY"}
                          onChange={() => setStorageData({ ...storageData, primaryStorage: "CLOUDINARY", cloudinaryEnabled: true })}
                        />
                        <span>
                          <span className={styles.storageOptionTitle}>Cloudinary (CDN đám mây)</span>
                          <span className={styles.storageOptionDesc}>Dùng CDN và tự tạo thumbnail video; vẫn lưu bản sao trên server.</span>
                        </span>
                      </label>
                    </div>
                  </div>

                  <label className={styles.storageToggleRow}>
                    <span>
                      <span className={styles.storageOptionTitle}>Lưu đồng thời lên Cloudinary</span>
                      <span className={styles.storageOptionDesc}>
                        Tắt để chỉ lưu trên server. Không thể chọn Cloudinary làm nơi lưu chính khi đã tắt mục này.
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={storageData.cloudinaryEnabled}
                      onChange={(event) => {
                        const enabled = event.target.checked;
                        setStorageData({
                          ...storageData,
                          cloudinaryEnabled: enabled,
                          primaryStorage: enabled ? storageData.primaryStorage : "SERVER",
                        });
                      }}
                    />
                  </label>

                  <div className={styles.storageNote}>
                    <i className="bi bi-info-circle me-1"></i>
                    Ảnh/video cũ đang dùng URL Cloudinary vẫn hoạt động bình thường. Khi xóa bài viết hoặc đổi ảnh đại diện,
                    hệ thống xóa cả bản trên server lẫn Cloudinary.
                  </div>

                  <div className={styles.storageActions}>
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      onClick={() => void handleSaveStorage(storageData)}
                      disabled={storageSaving}
                    >
                      <i className="bi bi-check2-circle me-1"></i>
                      {storageSaving ? "Đang lưu..." : "Lưu cấu hình"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className={styles.emptyBox}>Không tải được cấu hình lưu trữ.</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
