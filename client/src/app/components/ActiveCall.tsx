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

  const safelyPlayVideo = React.useCallback((el: HTMLVideoElement) => {
    const promise = el.play();
    if (promise) {
      promise.catch(() => {
        const onInteraction = () => {
          el.play().catch(() => {});
          document.removeEventListener("click", onInteraction);
          document.removeEventListener("touchstart", onInteraction);
        };
        document.addEventListener("click", onInteraction, { once: true });
        document.addEventListener("touchstart", onInteraction, { once: true });
      });
    }
  }, []);

  const setLocalVideo = React.useCallback((el: HTMLVideoElement | null) => {
    if (el) {
      (localVideoRef as React.MutableRefObject<HTMLVideoElement | null>).current = el;
      if (localStream) {
        el.srcObject = localStream;
        el.muted = true;
        safelyPlayVideo(el);
      }
    }
  }, [localStream, safelyPlayVideo]);

  const setRemoteVideo = React.useCallback((el: HTMLVideoElement | null) => {
    if (el) {
      (remoteVideoRef as React.MutableRefObject<HTMLVideoElement | null>).current = el;
      if (remoteStream) {
        el.srcObject = remoteStream;
        safelyPlayVideo(el);
      }
    }
  }, [remoteStream, safelyPlayVideo]);

  React.useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
      localVideoRef.current.muted = true;
      safelyPlayVideo(localVideoRef.current);
    }
  }, [localStream, safelyPlayVideo]);

  React.useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
      safelyPlayVideo(remoteVideoRef.current);
    }
  }, [remoteStream, safelyPlayVideo]);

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
        <div style={{ flex: 1, position: "relative", minHeight: 0, overflow: "hidden" }}>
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
