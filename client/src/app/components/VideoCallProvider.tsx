"use client";

import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import { useSocket } from "@/context/SocketContext";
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

function getIceServers(): RTCConfiguration {
  const servers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun3.l.google.com:19302" },
  ];

  const turnUrl = process.env.NEXT_PUBLIC_TURN_URL;
  if (turnUrl) {
    servers.push({
      urls: turnUrl,
      username: process.env.NEXT_PUBLIC_TURN_USERNAME || undefined,
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL || undefined,
    });
  }

  return { iceServers: servers };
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

  const flushQueuedCandidates = useCallback(() => {
    if (!pcRef.current) return;
    const candidates = queuedCandidatesRef.current.splice(0);
    for (const c of candidates) {
      try {
        pcRef.current.addIceCandidate(new RTCIceCandidate(c));
      } catch (e) {}
    }
  }, []);

  const cleanupMedia = useCallback(() => {
    cleanupInProgress.current = true;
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
    const targetId = remoteUserId || pendingFromIdRef.current;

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
      setCallState("connected");
    }
  }, [clearIceTimeout]);

  const createPeerConnection = useCallback(async (userId: number) => {
    const pc = new RTCPeerConnection(getIceServers());
    pcRef.current = pc;

    for (const c of candidatesBeforePeerRef.current.splice(0)) {
      queuedCandidatesRef.current.push(c);
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        emitEvent("video:ice", {
          targetId: userId,
          content: JSON.stringify(e.candidate),
        } as any);
      }
    };

    pc.ontrack = (e) => {
      if (e.streams && e.streams[0]) {
        setRemoteStream(e.streams[0]);
      } else if (e.track) {
        const fallbackStream = new MediaStream([e.track]);
        setRemoteStream(fallbackStream);
      }
      setConnectedIfNeeded();
    };

    pc.oniceconnectionstatechange = () => {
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
      const state = pc.connectionState;
      if (state === "failed" || state === "disconnected" || state === "closed") {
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
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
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
      cleanupMedia();
      setCallState("idle");
    }
  }, [currentUser, createPeerConnection, emitEvent, cleanupMedia, startIceTimeout]);

  const acceptCall = useCallback(async () => {
    const fromId = pendingFromIdRef.current;
    const offerSdp = pendingOfferRef.current;
    if (!fromId || !offerSdp) return;

    try {
      callConnectTimeRef.current = Date.now();
      setCallState("connecting");
      const pc = await createPeerConnection(fromId);
      const offer = JSON.parse(offerSdp);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));

      flushQueuedCandidates();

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
      cleanupMedia();
      setCallState("idle");
    }
  }, [createPeerConnection, emitEvent, cleanupMedia, flushQueuedCandidates, startIceTimeout]);

  const handleVideoMessage = useCallback((data: Record<string, unknown>) => {
    const type = data.type as string;
    const fromId = data.targetId as number;
    const content = data.content as string;

    if (type === "video:offer") {
      if (callState !== "idle") {
        emitEvent("video:reject", { targetId: fromId } as any);
        return;
      }
      isCallerRef.current = false;
      navigator.mediaDevices.getUserMedia({ video: true, audio: true }).then(stream => {
        localStreamRef.current = stream;
        setLocalStream(stream);
        setIsMicOn(true);
        setIsCameraOn(true);

        pendingOfferRef.current = content;
        pendingFromIdRef.current = fromId;
        setRemoteUserId(fromId);
        setRemoteName(data.senderName as string || "");
        setRemoteAvatar(data.avatarUrl as string || "");
        setCallState("ringing");
      }).catch(() => {
        setCallState("idle");
      });
    } else if (type === "video:answer") {
      if (pcRef.current && content) {
        callConnectTimeRef.current = Date.now();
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

  useEffect(() => {
    onVideoMessage(handleVideoMessage);
    return () => removeVideoListener();
  }, [onVideoMessage, removeVideoListener, handleVideoMessage]);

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
