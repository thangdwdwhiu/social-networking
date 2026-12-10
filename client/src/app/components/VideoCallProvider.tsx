"use client";

import {toast} from "react-toastify";
import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import { useSocket } from "@/context/SocketContext";
import type { VideoCallback } from "@/types/socket";
import { useAuth } from "@/context/AuthContext";
import IncomingCallModal from "./IncomingCallModal";
import ActiveCall from "./ActiveCall";
import { useCallSound } from "./useCallSound";

export type CallState = "idle" | "calling" | "ringing" | "connecting" | "connected";

interface VideoCallContextType {
  callState: CallState;
  remoteUserId: number | null;
  remoteName: string;
  remoteAvatar: string;
  startCall: (userId: number, userName: string, userAvatar: string) => void;
  acceptCall: () => void;
  endCall: () => void;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isMicOn: boolean;
  isCameraOn: boolean;
  toggleMic: () => void;
  toggleCamera: () => void;
  switchCamera: () => void;
}

// TURN dự phòng miễn phí (Open Relay). Chỉ dùng khi chưa cấu hình NEXT_PUBLIC_TURN_URL.
// Khi có TURN riêng (coturn/VPS) thì biến môi trường sẽ ghi đè.
const FALLBACK_TURN: RTCIceServer = {
  urls: [
    "turn:openrelay.metered.ca:80",
    "turn:openrelay.metered.ca:443",
    "turn:openrelay.metered.ca:443?transport=tcp",
  ],
  username: "openrelayproject",
  credential: "openrelayproject",
};

function getIceServers(): RTCConfiguration {
  const servers: RTCIceServer[] = [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  ];

  const turnUrl = (process.env.NEXT_PUBLIC_TURN_URL || "").trim();
  if (turnUrl) {
    servers.push({
      urls: turnUrl.split(",").map((url) => url.trim()).filter(Boolean),
      username: process.env.NEXT_PUBLIC_TURN_USERNAME || undefined,
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL || undefined,
    });
  } else {
    servers.push(FALLBACK_TURN);
  }

  return { iceServers: servers, iceCandidatePoolSize: 2 };
}

const VideoCallContext = createContext<VideoCallContextType>({
  callState: "idle",
  remoteUserId: null,
  remoteName: "",
  remoteAvatar: "",
  startCall: () => {},
  acceptCall: () => {},
  endCall: () => {},
  localStream: null,
  remoteStream: null,
  isMicOn: true,
  isCameraOn: true,
  toggleMic: () => {},
  toggleCamera: () => {},
  switchCamera: () => {},
});

export const useVideoCall = () => useContext(VideoCallContext);

export default function VideoCallProvider({ children }: { children: React.ReactNode }) {
  const { currentUser } = useAuth();
  const { emitEvent, onVideoMessage, removeVideoListener } = useSocket();
  const [callState, setCallState] = useState<CallState>("idle");
  const [remoteUserId, setRemoteUserId] = useState<number | null>(null);
  const [remoteName, setRemoteName] = useState("");
  const [remoteAvatar, setRemoteAvatar] = useState("");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isMicOn, setIsMicOn] = useState(true);
  const [isCameraOn, setIsCameraOn] = useState(true);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const peerIdRef=useRef<number|null>(null);
  const remoteTracksRef=useRef<MediaStream|null>(null);
  const disconnectTimerRef=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pendingOfferRef = useRef<string | null>(null);
  const pendingFromIdRef = useRef<number | null>(null);
  const cleanupInProgress = useRef(false);
  const isCallerRef = useRef(false);
  const callConnectTimeRef = useRef<number | null>(null);
  const facingModeRef = useRef<"user" | "environment">("user");
  const callStateRef = useRef<CallState>("idle");
  const iceTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const queuedCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const candidatesBeforePeerRef = useRef<RTCIceCandidateInit[]>([]);

  callStateRef.current = callState;

  useCallSound(callState);

  const clearIceTimeout = useCallback(() => {
    if (iceTimeoutRef.current) {
      clearTimeout(iceTimeoutRef.current);
      iceTimeoutRef.current = undefined;
    }
  }, []);

  const flushQueuedCandidates = useCallback(async () => {
    if (!pcRef.current) return;
    const candidates = queuedCandidatesRef.current.splice(0);
    for (const c of candidates) {
      try {
        await pcRef.current.addIceCandidate(new RTCIceCandidate(c));
      } catch (e) {}
    }
  }, []);

  const cleanupMedia = useCallback(() => {
    cleanupInProgress.current = true;
    clearTimeout(disconnectTimerRef.current);
    remoteTracksRef.current=null; peerIdRef.current=null;
    callStateRef.current="idle";
    clearIceTimeout();
    queuedCandidatesRef.current = [];
    candidatesBeforePeerRef.current = [];
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(t => t.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    pendingOfferRef.current = null;
    pendingFromIdRef.current = null;
    callConnectTimeRef.current = null;
    isCallerRef.current = false;
    cleanupInProgress.current = false;
  }, [clearIceTimeout]);

  const endCall = useCallback(() => {
    const targetId = peerIdRef.current || pendingFromIdRef.current;

    if (isCallerRef.current && targetId) {
      const connectTime = callConnectTimeRef.current;
      const status = connectTime ? "completed" : "missed";
      const duration = connectTime ? Math.floor((Date.now() - connectTime) / 1000) : 0;
      if (status === "completed" || status === "missed") {
        emitEvent("video:call_ended", {
          targetId,
          content: JSON.stringify({ status, duration }),
        } as any);
      }
    }

    if (targetId) {
      emitEvent("video:end", { targetId } as any);
    }
    cleanupMedia();
    setCallState("idle");
    setRemoteUserId(null);
    setRemoteName("");
    setRemoteAvatar("");
  }, [remoteUserId, emitEvent, cleanupMedia]);

  const startIceTimeout = useCallback(() => {
    clearIceTimeout();
    iceTimeoutRef.current = setTimeout(() => {
      if (callStateRef.current === "calling" || callStateRef.current === "connecting") {
        cleanupMedia();
        setCallState("idle");
        setRemoteUserId(null);
        setRemoteName("");
        setRemoteAvatar("");
      }
    }, 35000);
  }, [clearIceTimeout, cleanupMedia]);

  const toggleMic = useCallback(() => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMicOn(audioTrack.enabled);
      }
    }
  }, []);

  const toggleCamera = useCallback(() => {
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsCameraOn(videoTrack.enabled);
      }
    }
  }, []);

  const switchCamera = useCallback(async () => {
    if (!localStreamRef.current) return;
    const oldStream = localStreamRef.current;
    const newFacingMode = facingModeRef.current === "user" ? "environment" : "user";

    try {
      const videoStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: newFacingMode },
        audio: false,
      });
      const newVideoTrack = videoStream.getVideoTracks()[0];
      if (!newVideoTrack) { videoStream.getTracks().forEach(t => t.stop()); return; }

      const oldVideoTrack = oldStream.getVideoTracks()[0];

      oldStream.removeTrack(oldVideoTrack);
      oldStream.addTrack(newVideoTrack);
      oldVideoTrack.stop();

      facingModeRef.current = newFacingMode;
      setLocalStream(oldStream);

      if (pcRef.current) {
        const sender = pcRef.current.getSenders().find(s => s.track?.kind === "video");
        if (sender) {
          await sender.replaceTrack(newVideoTrack);
        }
      }
    } catch (err) {
      // ignore – keep old track
    }
  }, []);

  const setConnectedIfNeeded = useCallback(() => {
    if (callStateRef.current === "calling" || callStateRef.current === "connecting") {
      clearIceTimeout();
      callConnectTimeRef.current ??= Date.now();
      callStateRef.current="connected";
      setCallState("connected");
    }
  }, [clearIceTimeout]);

  const createPeerConnection = useCallback(async (userId: number) => {
    peerIdRef.current=userId;
    const pc = new RTCPeerConnection(getIceServers());
    pcRef.current = pc;

    for (const c of candidatesBeforePeerRef.current.splice(0)) {
      queuedCandidatesRef.current.push(c);
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        console.debug(`[call] ICE ${e.candidate.type || "?"} ${e.candidate.protocol || ""} ${e.candidate.address || ""}`);
        emitEvent("video:ice", {
          targetId: userId,
          content: JSON.stringify(e.candidate),
        } as any);
      }
    };

    pc.onicecandidateerror = (event) => {
      const iceError = event as RTCPeerConnectionIceErrorEvent;
      console.warn("[call] ICE candidate error", iceError.errorCode, iceError.errorText, iceError.url);
    };

    pc.ontrack = (e) => {
      if(pcRef.current!==pc)return;
      const stream=remoteTracksRef.current ?? new MediaStream();
      remoteTracksRef.current=stream;
      for(const track of (e.streams[0]?.getTracks() ?? [e.track])) {
        if(!stream.getTracks().some(t=>t.id===track.id))stream.addTrack(track);
      }
      setRemoteStream(new MediaStream(stream.getTracks()));
      setConnectedIfNeeded();
    };

    pc.oniceconnectionstatechange = () => {
      if(pcRef.current!==pc)return;
      const state = pc.iceConnectionState;
      if (state === "connected" || state === "completed") {
        setConnectedIfNeeded();
      } else if (state === "failed") {
        if (!cleanupInProgress.current) {
          endCall();
        }
      }
    };

    pc.onconnectionstatechange = () => {
      if(pcRef.current!==pc)return;
      const state = pc.connectionState;
      clearTimeout(disconnectTimerRef.current);
      if(state==="disconnected") {
        disconnectTimerRef.current=setTimeout(()=>{if(pcRef.current===pc&&pc.connectionState==="disconnected")endCall()},12000);
      }
      if (state === "failed") {
        if (!cleanupInProgress.current) {
          endCall();
        }
      }
    };

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(t => pc.addTrack(t, localStreamRef.current!));
    }

    return pc;
  }, [emitEvent, endCall, setConnectedIfNeeded]);

  const startCall = useCallback(async (userId: number, userName: string, userAvatar: string) => {
    if(callStateRef.current!=="idle")return;
    callStateRef.current="calling";peerIdRef.current=userId;setCallState("calling");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      if(peerIdRef.current!==userId){stream.getTracks().forEach(t=>t.stop());return;}
      localStreamRef.current = stream;
      setLocalStream(stream);
      setIsMicOn(true);
      setIsCameraOn(true);

      isCallerRef.current = true;
      callConnectTimeRef.current = null;
      setRemoteUserId(userId);
      setRemoteName(userName);
      setRemoteAvatar(userAvatar);
      setCallState("calling");

      const pc = await createPeerConnection(userId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      startIceTimeout();

      emitEvent("video:offer", {
        targetId: userId,
        content: JSON.stringify(offer),
        senderName: currentUser?.fullName,
        avatarUrl: currentUser?.avatarUrl,
      } as any);
    } catch (err) {
      const targetId=peerIdRef.current; if(targetId)emitEvent("video:end",{targetId});
      toast.error("Không thể mở camera/mic hoặc thiết lập cuộc gọi. Kiểm tra quyền truy cập và kết nối.");
      cleanupMedia();
      setCallState("idle");
    }
  }, [currentUser, createPeerConnection, emitEvent, cleanupMedia, startIceTimeout]);

  const acceptCall = useCallback(async () => {
    if(callStateRef.current!=="ringing")return;
    const fromId = pendingFromIdRef.current;
    const offerSdp = pendingOfferRef.current;
    if (!fromId || !offerSdp) return;

    try {
      callStateRef.current="connecting";
      setCallState("connecting");
      const stream=await navigator.mediaDevices.getUserMedia({video:true,audio:true});
      if(peerIdRef.current!==fromId){stream.getTracks().forEach(t=>t.stop());return;}
      localStreamRef.current=stream;setLocalStream(stream);setIsMicOn(true);setIsCameraOn(true);
      const pc = await createPeerConnection(fromId);
      const offer = JSON.parse(offerSdp);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));

      await flushQueuedCandidates();

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      startIceTimeout();

      emitEvent("video:answer", {
        targetId: fromId,
        content: JSON.stringify(answer),
      } as any);

      pendingOfferRef.current = null;
      pendingFromIdRef.current = null;
    } catch (err) {
      const targetId=peerIdRef.current; if(targetId)emitEvent("video:end",{targetId});
      toast.error("Không thể mở camera/mic hoặc thiết lập cuộc gọi. Kiểm tra quyền truy cập và kết nối.");
      cleanupMedia();
      setCallState("idle");
    }
  }, [createPeerConnection, emitEvent, cleanupMedia, flushQueuedCandidates, startIceTimeout]);

  const handleVideoMessage = useCallback((data: Record<string, unknown>) => {
    const type = data.type as string;
    const fromId = data.targetId as number;
    const content = data.content as string;

    if (type !== "video:offer" && peerIdRef.current !== fromId) return;
    if (type === "video:offer") {
      if (callStateRef.current !== "idle") {
        if(peerIdRef.current!==fromId)emitEvent("video:reject", {targetId:fromId});
        return;
      }
      isCallerRef.current=false;callStateRef.current="ringing";peerIdRef.current=fromId;
      pendingOfferRef.current=content;pendingFromIdRef.current=fromId;
      setRemoteUserId(fromId);setRemoteName(data.senderName as string || "");
      setRemoteAvatar(data.avatarUrl as string || "");setCallState("ringing");
    } else if (type === "video:answer") {
      if (pcRef.current && content) {
        setCallState("connecting");callStateRef.current="connecting";
        const answer = JSON.parse(content);
        pcRef.current.setRemoteDescription(new RTCSessionDescription(answer)).then(() => {
          flushQueuedCandidates();
        }).catch(() => {});
      }
    } else if (type === "video:ice") {
      if (content) {
        const candidate = JSON.parse(content) as RTCIceCandidateInit;
        if (pcRef.current) {
          if (!pcRef.current.currentRemoteDescription) {
            queuedCandidatesRef.current.push(candidate);
          } else {
            pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
          }
        } else {
          candidatesBeforePeerRef.current.push(candidate);
        }
      }
    } else if (type === "video:reject") {
      clearIceTimeout();
      if (isCallerRef.current) {
        emitEvent("video:call_ended", {
          targetId: fromId,
          content: JSON.stringify({ status: "missed", duration: 0 }),
        } as any);
      }
      cleanupMedia();
      setCallState("idle");
      setRemoteUserId(null);
      setRemoteName("");
      setRemoteAvatar("");
    } else if (type === "video:end") {
      clearIceTimeout();
      if (isCallerRef.current) {
        const connectTime = callConnectTimeRef.current;
        const status = connectTime ? "completed" : "missed";
        const duration = connectTime ? Math.floor((Date.now() - connectTime) / 1000) : 0;
        emitEvent("video:call_ended", {
          targetId: fromId,
          content: JSON.stringify({ status, duration }),
        } as any);
      }
      cleanupMedia();
      setCallState("idle");
      setRemoteUserId(null);
      setRemoteName("");
      setRemoteAvatar("");
    }
  }, [callState, emitEvent, cleanupMedia, clearIceTimeout, flushQueuedCandidates]);

  const videoHandlerRef = useRef(handleVideoMessage);
  videoHandlerRef.current = handleVideoMessage;

  useEffect(() => {
    // Dùng ref để không phải đăng ký lại listener mỗi khi callState đổi
    // (tránh khoảng trống làm rơi gói tin signaling answer/ICE).
    const handler: VideoCallback = (data) => videoHandlerRef.current(data);
    onVideoMessage(handler);
    return () => removeVideoListener();
  }, [onVideoMessage, removeVideoListener]);

  useEffect(() => {
    if (!currentUser) {
      endCall();
    }
  }, [currentUser, endCall]);

  return (
    <VideoCallContext.Provider value={{
      callState,
      remoteUserId,
      remoteName,
      remoteAvatar,
      startCall,
      acceptCall,
      endCall,
      localStream,
      remoteStream,
      isMicOn,
      isCameraOn,
      toggleMic,
      toggleCamera,
      switchCamera,
    }}>
      {children}
      <IncomingCallModal />
      <ActiveCall />
    </VideoCallContext.Provider>
  );
}
