"use client";

import Link from 'next/link';
import styles from './Navbar.module.css';

export default function Navbar() {
  return (
    <nav className={`navbar navbar-expand-lg navbar-light bg-light ${styles.navbar}`}>
      <div className="container-fluid">
        {/* Logo bên trái */}
        <Link className="navbar-brand" href="/">
        <i className="bi bi-globe-asia-australia text-primary me-3"></i>
           Mạng xã hội mini
        </Link>

        {/* Thanh search ở giữa */}
        <div className={styles.searchContainer}>
          <form className="d-flex">
            <input
              className="form-control me-2"
              type="search"
              placeholder="Tìm kiếm..."
              aria-label="Search"
            />
            <button className="btn btn-outline-primary" type="submit">
              <i className="bi bi-search"></i>
            </button>
          </form>
        </div>

        {/* Nút hamburger cho mobile */}
        <button className="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav" aria-controls="navbarNav" aria-expanded="false" aria-label="Toggle navigation">
          <span className="navbar-toggler-icon"></span>
        </button>

        {/* Các tab bên phải - collapse trên mobile */}
        <div className="collapse navbar-collapse" id="navbarNav">
          <div className="navbar-nav ms-auto">
            <Link className={`nav-link ${styles.navLink}`} href="/notifications">
              <i className="bi bi-bell"></i> Thông báo
            </Link>
            <Link className={`nav-link ${styles.navLink}`} href="/chat">
              <i className="bi bi-chat"></i> Nhắn tin
            </Link>
            <Link className={`nav-link ${styles.navLink}`} href="/friends">
              <i className="bi bi-people"></i> Bạn bè
            </Link>
            <Link className={`nav-link ${styles.navLink}`} href="/settings">
              <i className="bi bi-gear"></i> Cài đặt
            </Link>
          </div>
        </div>
      </div>
    </nav>
  );
}