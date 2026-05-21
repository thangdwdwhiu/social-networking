"use client";

import React from "react";
import { useVideoCall } from "./VideoCallProvider";

export default function IncomingCallModal() {
  const { callState, remoteName, remoteAvatar, endCall, acceptCall } = useVideoCall();

  if (callState !== "ringing") return null;

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        background: "rgba(0,0,0,0.6)",
        zIndex: 2000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <div
        style={{
          background: "#fff",
          borderRadius: 16,
          padding: "32px 24px",
          textAlign: "center",
          maxWidth: 320,
          width: "100%",
          boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
        }}
      >
        <img
          src={remoteAvatar || "/avatar.jpg"}
          alt=""
          style={{
            width: 80,
            height: 80,
            borderRadius: "50%",
            objectFit: "cover",
            marginBottom: 12,
          }}
        />
        <h5 className="mb-1 fw-bold">{remoteName}</h5>
        <p className="text-muted mb-4" style={{ fontSize: "0.9rem" }}>
          <i className="bi bi-telephone-inbound me-1 text-success"></i>
          Đang gọi video...
        </p>
        <div className="d-flex justify-content-center gap-3">
          <button
            className="btn btn-danger btn-lg rounded-circle"
            style={{ width: 56, height: 56 }}
            onClick={endCall}
            title="Từ chối"
          >
            <i className="bi bi-telephone-x fs-4"></i>
          </button>
          <button
            className="btn btn-success btn-lg rounded-circle"
            style={{ width: 56, height: 56 }}
            onClick={acceptCall}
            title="Nghe"
          >
            <i className="bi bi-telephone-inbound fs-4"></i>
          </button>
        </div>
      </div>
    </div>
  );
}
