"use client";

import React from "react";
import { useVideoCall } from "./VideoCallProvider";

export default function ActiveCall() {
  const {
    callState, remoteName, remoteAvatar,
    localStream, remoteStream,
    isMicOn, isCameraOn,
    toggleMic, toggleCamera, switchCamera, endCall,
  } = useVideoCall();

  const localVideoRef = React.useRef<HTMLVideoElement>(null);
  const remoteVideoRef = React.useRef<HTMLVideoElement>(null);

  const [needsTap, setNeedsTap] = React.useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = React.useState(false);
  const [waitingLong, setWaitingLong] = React.useState(false);

  const tryPlay = React.useCallback(async (el: HTMLVideoElement | null) => {
    if (!el) return;
    try {
      await el.play();
      setNeedsTap(false);
    } catch {
      // Trình duyệt chặn tự động phát: hiện nút để người dùng bấm.
      setNeedsTap(true);
    }
  }, []);

  const setLocalVideo = React.useCallback((el: HTMLVideoElement | null) => {
    if (!el) return;
    localVideoRef.current = el;
    if (localStream) {
      el.srcObject = localStream;
      el.muted = true;
      tryPlay(el);
    }
  }, [localStream, tryPlay]);

  const setRemoteVideo = React.useCallback((el: HTMLVideoElement | null) => {
    if (!el) return;
    remoteVideoRef.current = el;
    if (remoteStream && el.srcObject !== remoteStream) {
      el.srcObject = remoteStream;
      tryPlay(el);
    }
  }, [remoteStream, tryPlay]);

  React.useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
      localVideoRef.current.muted = true;
      tryPlay(localVideoRef.current);
    }
  }, [localStream, tryPlay]);

  React.useEffect(() => {
    const el = remoteVideoRef.current;
    if (!el || !remoteStream) {
      setHasRemoteVideo(false);
      return;
    }

    if (el.srcObject !== remoteStream) el.srcObject = remoteStream;

    const track = remoteStream.getVideoTracks()[0];
    const update = () => {
      setHasRemoteVideo(!!track && track.readyState === "live" && !track.muted);
    };

    update();
    if (track) {
      track.addEventListener("unmute", update);
      track.addEventListener("mute", update);
      track.addEventListener("ended", update);
    }

    el.onloadedmetadata = () => { tryPlay(el); };
    tryPlay(el);

    return () => {
      if (track) {
        track.removeEventListener("unmute", update);
        track.removeEventListener("mute", update);
        track.removeEventListener("ended", update);
      }
      el.onloadedmetadata = null;
    };
  }, [remoteStream, tryPlay]);

  React.useEffect(() => {
    if (callState !== "connected" || hasRemoteVideo) {
      setWaitingLong(false);
      return;
    }
    const timer = setTimeout(() => setWaitingLong(true), 8000);
    return () => clearTimeout(timer);
  }, [callState, hasRemoteVideo]);

  if (callState === "idle" || callState === "ringing") return null;

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100%",
        height: "100dvh",
        background: "#111",
        zIndex: 2000,
        display: "flex",
        flexDirection: "column",
      }}
    >
      {callState === "calling" && (
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            color: "#fff",
            gap: 16,
            minHeight: 0,
          }}
        >
          <img
            src={remoteAvatar || "/avatar.jpg"}
            alt=""
            style={{ width: 80, height: 80, borderRadius: "50%", objectFit: "cover" }}
          />
          <h4 className="fw-bold mb-0">{remoteName}</h4>
          <p className="text-muted mb-0"><i className="bi bi-phone-vibrate me-1"></i>Đang gọi...</p>
        </div>
      )}

      {callState === "connecting" && (
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            color: "#fff",
            gap: 16,
            minHeight: 0,
          }}
        >
          <div className="spinner-border text-light" style={{ width: 48, height: 48 }} role="status">
            <span className="visually-hidden">Đang kết nối...</span>
          </div>
          <p className="text-muted mb-0"><i className="bi bi-wifi me-1"></i>Đang kết nối...</p>
        </div>
      )}

      {callState === "connected" && (
        <div style={{ flex: 1, position: "relative", minHeight: 0, overflow: "hidden", background: "#000" }}>
          <video
            ref={setRemoteVideo}
            autoPlay
            playsInline
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              background: "#000",
            }}
          />

          {!hasRemoteVideo && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 12,
                color: "#fff",
                textAlign: "center",
                padding: 24,
              }}
            >
              <div className="spinner-border text-light" style={{ width: 42, height: 42 }} role="status" />
              <div>Đang chờ hình ảnh từ {remoteName || "đối phương"}...</div>
              {waitingLong && (
                <div style={{ fontSize: 13, opacity: 0.75, maxWidth: 320 }}>
                  Đã kết nối nhưng chưa nhận được hình. Mạng hiện tại có thể đang chặn kết nối trực tiếp, hãy thử lại bằng Wi-Fi hoặc 4G khác.
                </div>
              )}
            </div>
          )}

          {needsTap && (
            <button
              className="btn btn-light"
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                transform: "translate(-50%, -50%)",
                zIndex: 5,
              }}
              onClick={() => tryPlay(remoteVideoRef.current)}
            >
              <i className="bi bi-play-fill me-1"></i>Nhấn để xem hình
            </button>
          )}

          <video
            ref={setLocalVideo}
            autoPlay
            playsInline
            muted
            style={{
              position: "absolute",
              top: 16,
              right: 16,
              width: 120,
              height: 180,
              borderRadius: 12,
              objectFit: "cover",
              background: "#333",
              border: "2px solid rgba(255,255,255,0.3)",
              transform: "scaleX(-1)",
            }}
          />
        </div>
      )}

      <div
        style={{
          display: "flex",
          justifyContent: "center",
          gap: 24,
          padding: "20px 16px",
          paddingBottom: "calc(20px + env(safe-area-inset-bottom, 0px))",
          background: "rgba(0,0,0,0.8)",
          flexShrink: 0,
        }}
      >
        <button
          className="btn btn-light rounded-circle"
          style={{ width: 52, height: 52 }}
          onClick={toggleMic}
          title={isMicOn ? "Tắt mic" : "Bật mic"}
        >
          <i className={`bi ${isMicOn ? "bi-mic" : "bi-mic-mute text-danger"} fs-5`}></i>
        </button>
        <button
          className="btn btn-danger rounded-circle"
          style={{ width: 52, height: 52 }}
          onClick={endCall}
          title="Kết thúc cuộc gọi"
        >
          <i className="bi bi-telephone fs-5"></i>
        </button>
        <button
          className="btn btn-light rounded-circle"
          style={{ width: 52, height: 52 }}
          onClick={toggleCamera}
          title={isCameraOn ? "Tắt camera" : "Bật camera"}
        >
          <i className={`bi ${isCameraOn ? "bi-camera-video" : "bi-camera-video-off text-danger"} fs-5`}></i>
        </button>
        <button
          className="btn btn-light rounded-circle"
          style={{ width: 52, height: 52 }}
          onClick={switchCamera}
          title="Đổi camera"
        >
          <i className="bi bi-arrow-repeat fs-5"></i>
        </button>
      </div>
    </div>
  );
}
