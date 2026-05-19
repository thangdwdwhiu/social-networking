"use client";

import Link from "next/link";
import styles from "./Navbar.module.css";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter, usePathname } from "next/navigation";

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
  const pathname = usePathname();
  const { unreadNotifCount, unreadChatCount } = useSocket();

  const [showSetting, setShowSetting] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const user = useSyncExternalStore(
    subscribeToUserStorage,
    readUserFromStorage,
    getServerUserSnapshot
  );
  const { setCurrentUser } = useAuth();

  const isHomePage = pathname === "/";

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

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (showSetting) {
        const target = e.target as HTMLElement;
        if (!target.closest(`.${styles.settingTrigger}`) && !target.closest(`.${styles.settingOp}`)) {
          setShowSetting(false);
        }
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [showSetting]);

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

  const handleGoBack = () => {
    navigate.back();
  };

  return (
    <nav className={`navbar navbar-expand-lg ${styles.navbar}`}>
      <div className="container-fluid">
        <div className="d-flex align-items-center gap-2">
          {!isHomePage && (
            <button
              className={`btn ${styles.backBtn}`}
              onClick={handleGoBack}
              aria-label="Quay lại"
              title="Quay lại"
            >
              <i className="bi bi-arrow-left"></i>
            </button>
          )}

          <Link className={styles.brand} href="/">
            <i className="bi bi-globe-asia-australia"></i>
            <span>WEB VIP</span>
          </Link>
        </div>

        <div className={styles.searchContainer}>
          <form
            className={styles.searchForm}
            onSubmit={(event) => {
              event.preventDefault();
              const keyword = new FormData(event.currentTarget).get("keyword");

              if (keyword) {
                navigate.push(`/search?q=${encodeURIComponent(keyword as string)}`);
              }
            }}
          >
            <i className={`bi bi-search ${styles.searchIcon}`}></i>
            <input
              className={styles.searchInput}
              type="search"
              name="keyword"
              placeholder="Tìm kiếm..."
              aria-label="Search"
            />

          </form>
        </div>

        <button
          className={styles.toggler}
          type="button"
          aria-label="Mở menu"
          aria-controls="mobileNav"
          aria-expanded={isMobileMenuOpen}
          onClick={() => setIsMobileMenuOpen(true)}
        >
          <i className="bi bi-list"></i>
        </button>

        <div className="collapse navbar-collapse" id="navbarNav">
          <div className={`navbar-nav ms-auto ${styles.navLinks}`}>
            <Link
              className={`nav-link ${styles.navLink} position-relative`}
              href="/notifications"
            >
              <i className="bi bi-bell"></i>
              {unreadNotifCount > 0 && (
                <span className={styles.badge}>{unreadNotifCount}</span>
              )}
            </Link>

            <Link
              className={`nav-link ${styles.navLink} position-relative`}
              href="/chat"
            >
              <i className="bi bi-chat"></i>
              {unreadChatCount > 0 && (
                <span className={styles.badge}>{unreadChatCount}</span>
              )}
            </Link>

            <Link className={`nav-link ${styles.navLink}`} href="/friendships">
              <i className="bi bi-people"></i>
            </Link>

            <div className={`position-relative ${styles.settingTrigger}`}>
              <button
                className={`nav-link btn ${styles.navLink} ${styles.avatarBtn}`}
                onClick={() => setShowSetting(!showSetting)}
                aria-label="Cài đặt"
              >
                <img
                  className={styles.navAvatar}
                  src={getImageUrl(user?.avatarUrl || "")}
                  alt="avatar"
                />
              </button>

              {showSetting && (
                <div className={styles.settingOp}>
                  <div className={styles.settingUser}>
                    <img
                      className={styles.settingAvatar}
                      src={getImageUrl(user?.avatarUrl || "")}
                      alt="avatar"
                    />
                    <div className={styles.settingName}>{user?.fullName}</div>
                  </div>

                  <Link className={styles.settingItem} href="/settings" onClick={() => setShowSetting(false)}>
                    <i className="bi bi-gear"></i>
                    Cài đặt tài khoản
                  </Link>
                  {user?.id && (
                    <Link className={styles.settingItem} href={`/profile/${user.id}`} onClick={() => setShowSetting(false)}>
                      <i className="bi bi-file-person"></i>
                      Trang cá nhân
                    </Link>
                  )}
                  <hr className={styles.settingDivider} />
                  <button onClick={handleLogout} className={styles.logoutBtn}>
                    <i className="bi bi-box-arrow-right"></i>
                    Đăng xuất
                  </button>
                </div>
              )}
            </div>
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
              <p className={styles.mobileName}>{user?.fullName || "Menu"}</p>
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
            href="/"
            onClick={closeMobileMenu}
          >
            <span>
              <i className="bi bi-house-door"></i>
              Trang chủ
            </span>
          </Link>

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
