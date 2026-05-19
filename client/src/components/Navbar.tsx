"use client";

import Link from "next/link";
import styles from "./Navbar.module.css";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

import getImageUrl from "@/util/getImageUrl";
import authService from "@/services/auth.service";
import { useSocket } from "@/context/SocketContext";
import { useAuth } from "@/context/AuthContext";
import { CLIENT_AUTH_COOKIE, LEGACY_AUTH_COOKIE, getExpiredCookieHeader } from "@/lib/authCookies";

type NavbarUser = {
  id?: string | number;
  avatarUrl?: string;
  fullName?: string;
};

const getServerUserSnapshot = () => null;
let cachedUserJson: string | null | undefined;
let cachedUserSnapshot: NavbarUser | null = null;

const readUserFromStorage = (): NavbarUser | null => {
  if (typeof window === "undefined") return null;

  const userJson = window.localStorage.getItem("user");
  if (userJson === cachedUserJson) return cachedUserSnapshot;

  cachedUserJson = userJson;

  if (!userJson) {
    cachedUserSnapshot = null;
    return cachedUserSnapshot;
  }

  try {
    cachedUserSnapshot = JSON.parse(userJson) as NavbarUser;
  } catch (error) {
    console.log(error);
    cachedUserSnapshot = null;
  }

  return cachedUserSnapshot;
};

const subscribeToUserStorage = (onStoreChange: () => void) => {
  if (typeof window === "undefined") return () => {};

  window.addEventListener("storage", onStoreChange);

  return () => {
    window.removeEventListener("storage", onStoreChange);
  };
};

export default function Navbar() {
  const navigate = useRouter();
  const { unreadNotifCount, unreadChatCount } = useSocket();

  const [showSetting, setShowSetting] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const user = useSyncExternalStore(
    subscribeToUserStorage,
    readUserFromStorage,
    getServerUserSnapshot
  );
  const { setCurrentUser } = useAuth();

  useEffect(() => {
    if (!readUserFromStorage()) {
      navigate.push("/auth");
    }
  }, [navigate]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isMobileMenuOpen]);

  const closeMobileMenu = () => {
    setIsMobileMenuOpen(false);
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch (error) {
      console.error("Logout API failed", error);
    }

    setCurrentUser(null);
    document.cookie = getExpiredCookieHeader(CLIENT_AUTH_COOKIE);
    document.cookie = getExpiredCookieHeader(LEGACY_AUTH_COOKIE);
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    closeMobileMenu();
    navigate.push("/auth");
  };

  return (
    <nav className={`navbar navbar-expand-lg navbar-light bg-light ${styles.navbar}`}>
      <div className="container-fluid">
        <Link className="navbar-brand" href="/">
          <i className="bi bi-globe-asia-australia text-primary me-3"></i>
            WEB VIP
        </Link>

        <div className={styles.searchContainer}>
          <form
            className="d-flex"
            onSubmit={(event) => {
              event.preventDefault();
              const keyword = new FormData(event.currentTarget).get("keyword");

              if (keyword) {
                navigate.push(`/search?q=${encodeURIComponent(keyword as string)}`);
              }
            }}
          >
            <input
              className="form-control me-2"
              type="search"
              name="keyword"
              placeholder="Tìm kiếm tên hoặc bài viết"
              aria-label="Search"
            />

            <button className="btn btn-outline-primary" type="submit">
              <i className="bi bi-search"></i>
            </button>
          </form>
        </div>

        <button
          className="navbar-toggler"
          type="button"
          aria-label="Mở menu"
          aria-controls="mobileNav"
          aria-expanded={isMobileMenuOpen}
          onClick={() => setIsMobileMenuOpen(true)}
        >
          <span className="navbar-toggler-icon"></span>
        </button>

        <div className="collapse navbar-collapse" id="navbarNav">
          <div className="navbar-nav ms-auto gap-4">
            <Link
              className={`nav-link ${styles.navLink} position-relative`}
              href="/notifications"
            >
              <i className="bi bi-bell"></i>
              {unreadNotifCount > 0 && (
                <span className="position-absolute top-25 start-100 translate-middle badge rounded-pill bg-danger">
                  {unreadNotifCount}
                  <span className="visually-hidden">unread notifications</span>
                </span>
              )}
            </Link>

            <Link
              className={`nav-link ${styles.navLink} position-relative`}
              href="/chat"
            >
              <i className="bi bi-chat"></i>
              {unreadChatCount > 0 && (
                <span className="position-absolute top-25 start-100 translate-middle badge rounded-pill bg-danger">
                  {unreadChatCount}
                  <span className="visually-hidden">unread messages</span>
                </span>
              )}
            </Link>

            <Link className={`nav-link ${styles.navLink}`} href="/friendships">
              <i className="bi bi-people"></i>
            </Link>

            <span
              className={`nav-link ${styles.navLink}`}
              onClick={() => setShowSetting(!showSetting)}
            >
              <i className={`bi bi-gear ${styles.setting}`}></i>
              {showSetting && (

                <div className={styles.settingOp}>
                  <button className="btn text-danger"><i className="bi bi-x-octagon"></i> Close</button>
                  <img
                    className={styles.avatar}
                    src={getImageUrl(user?.avatarUrl || "")}
                    alt="avatar"
                  />

                  <p>{user?.fullName}</p>

                  <Link className={`nav-link ${styles.navLink}`} href="/settings">
                   <i className="bi bi-gear"></i> Cài đặt tài khoản
                  </Link>
                  {user?.id && (
                    <Link className={`nav-link ${styles.navLink}`} href={`/profile/${user.id}`}>
                      <i className="bi bi-file-person"></i> Trang cá nhân
                    </Link>
                  )}
                  <button onClick={handleLogout} className="btn btn-danger">
                    Đăng xuất
                  </button>
                </div>
              )}
            </span>
          </div>
        </div>
      </div>

      {isMobileMenuOpen && (
        <button
          className={styles.mobileOverlay}
          type="button"
          aria-label="Đóng menu"
          onClick={closeMobileMenu}
        />
      )}

      <aside
        id="mobileNav"
        className={`${styles.mobileDrawer} ${isMobileMenuOpen ? styles.mobileDrawerOpen : ""}`}
        aria-hidden={!isMobileMenuOpen}
      >
        <div className={styles.mobileDrawerHeader}>
          <div className={styles.mobileUser}>
            {user?.avatarUrl && (
              <img
                className={styles.mobileAvatar}
                src={getImageUrl(user.avatarUrl)}
                alt="avatar"
              />
            )}
            <div>
              <p className={styles.mobileTitle}>Menu</p>
              {user?.fullName && <p className={styles.mobileName}>{user.fullName}</p>}
            </div>
          </div>

          <button
            className={styles.mobileClose}
            type="button"
            aria-label="Đóng menu"
            onClick={closeMobileMenu}
          >
            <i className="bi bi-x-lg"></i>
          </button>
        </div>

        <div className={styles.mobileLinks}>
          <Link
            className={styles.mobileLink}
            href="/notifications"
            onClick={closeMobileMenu}
          >
            <span>
              <i className="bi bi-bell"></i>
              Thông báo
            </span>
            {unreadNotifCount > 0 && (
              <span className={styles.mobileBadge}>{unreadNotifCount}</span>
            )}
          </Link>

          <Link className={styles.mobileLink} href="/chat" onClick={closeMobileMenu}>
            <span>
              <i className="bi bi-chat"></i>
              Nhắn tin
            </span>
            {unreadChatCount > 0 && (
              <span className={styles.mobileBadge}>{unreadChatCount}</span>
            )}
          </Link>

          <Link
            className={styles.mobileLink}
            href="/friendships"
            onClick={closeMobileMenu}
          >
            <span>
              <i className="bi bi-people"></i>
              Bạn bè
            </span>
          </Link>

          <Link className={styles.mobileLink} href="/settings" onClick={closeMobileMenu}>
            <span>
              <i className="bi bi-gear"></i>
              Cài đặt
            </span>
          </Link>
        </div>
      </aside>
    </nav>
  );
}
