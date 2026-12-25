import React, { useEffect, useRef, useState, useContext } from "react";
import { useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  MonitorOff,
  MessageSquare,
  PhoneOff,
  Copy,
  Check,
  Link2,
  Send,
  X,
  AlertCircle,
  ArrowLeft,
} from "lucide-react";
import { AuthContext } from "../context/AuthContext";
import { BACKEND_URL } from "../api/api";

// Build ICE servers from env vars (optional TURN for strict NAT/corporate Wi-Fi)
const buildIceConfig = () => {
  const iceServers = [{ urls: "stun:stun.l.google.com:19302" }];

  const turnUrl = import.meta.env.VITE_TURN_URL;
  const turnUsername = import.meta.env.VITE_TURN_USERNAME;
  const turnCredential = import.meta.env.VITE_TURN_CREDENTIAL;

  if (turnUrl) {
    const urls = turnUrl
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      const server = { urls };
      if (turnUsername) server.username = turnUsername;
      if (turnCredential) server.credential = turnCredential;
      iceServers.push(server);
    }
  }

  return { iceServers };
};

const ICE_CONFIG = buildIceConfig();

const getInitials = (name) => {
  if (!name?.trim()) return "?";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
};

const formatDuration = (seconds) => {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
};

const formatTime = (ts) => {
  if (!ts) return "";
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function VideoCall({ roomId }) {
  const { auth, logout } = useContext(AuthContext);
  const navigate = useNavigate();

  // Refs
  const localRef = useRef(null);
  const remoteRef = useRef(null);
  const socketRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const chatEndRef = useRef(null);
  const chatOpenRef = useRef(false);

  const hasStartedCallRef = useRef(false);
  const makingOfferRef = useRef(false);

  // Call & media state
  const [connected, setConnected] = useState(false);
  const [peerName, setPeerName] = useState("");
  const [hasAudio, setHasAudio] = useState(false);
  const [hasVideo, setHasVideo] = useState(false);
  const [muted, setMuted] = useState(false);
  const [videoOff, setVideoOff] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [mediaNotice, setMediaNotice] = useState("");
  const [joinError, setJoinError] = useState("");
  const [callSeconds, setCallSeconds] = useState(0);

  // Copy feedback
  const [copiedType, setCopiedType] = useState(null); // "id" | "link" | null

  // Chat state
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    chatOpenRef.current = chatOpen;
    if (chatOpen) setUnreadCount(0);
  }, [chatOpen]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatOpen]);

  // Re-attach media streams whenever layout switches between waiting and in-call
  useEffect(() => {
    const activeLocal = screenStreamRef.current || localStreamRef.current;
    if (localRef.current && localRef.current.srcObject !== activeLocal) {
      localRef.current.srcObject = activeLocal || null;
    }
    if (remoteRef.current && remoteStreamRef.current && remoteRef.current.srcObject !== remoteStreamRef.current) {
      remoteRef.current.srcObject = remoteStreamRef.current;
    }
  }, [connected, screenSharing, hasVideo]);

  // Call duration timer
  useEffect(() => {
    if (!connected) {
      setCallSeconds(0);
      return;
    }
    const interval = setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [connected]);

  const safeEmit = (ev, data) => {
    if (socketRef.current?.connected) socketRef.current.emit(ev, data);
  };

  const attachLocalTracksToPC = (pc) => {
    if (!pc || !localStreamRef.current) return;
    const existingSenders = pc.getSenders?.() || [];
    localStreamRef.current.getTracks().forEach((track) => {
      if (existingSenders.some((s) => s.track === track)) return;
      try {
        pc.addTrack(track, localStreamRef.current);
      } catch {
        // Ignore duplicate track errors
      }
    });
  };

  // Ensure receive-only transceivers exist if local user joined without camera/mic
  const ensureRecvTransceivers = (pc) => {
    const existingKinds = new Set(
      (pc.getTransceivers?.() || []).map(
        (t) => t.sender?.track?.kind || t.receiver?.track?.kind
      )
    );
    if (!existingKinds.has("audio")) {
      try {
        pc.addTransceiver("audio", { direction: "recvonly" });
      } catch {
        // Ignore if unsupported
      }
    }
    if (!existingKinds.has("video")) {
      try {
        pc.addTransceiver("video", { direction: "recvonly" });
      } catch {
        // Ignore if unsupported
      }
    }
  };

  const createPeerConnection = () => {
    if (pcRef.current) return pcRef.current;

    const pc = new RTCPeerConnection(ICE_CONFIG);
    pcRef.current = pc;

    attachLocalTracksToPC(pc);

    pc.ontrack = (e) => {
      remoteStreamRef.current = e.streams[0];
      if (remoteRef.current && remoteRef.current.srcObject !== e.streams[0]) {
        remoteRef.current.srcObject = e.streams[0];
      }
      setConnected(true);
      hasStartedCallRef.current = true;
    };

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        safeEmit("candidate", { roomId, candidate: e.candidate });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        setConnected(true);
      }
      if (
        pc.connectionState === "disconnected" ||
        pc.connectionState === "failed"
      ) {
        setConnected(false);
        try {
          pc.restartIce?.();
        } catch {
          // Ignore restart errors
        }
      }
    };

    return pc;
  };

  const startCall = async () => {
    if (hasStartedCallRef.current || makingOfferRef.current) return;
    makingOfferRef.current = true;
    try {
      const pc = createPeerConnection();
      attachLocalTracksToPC(pc);
      ensureRecvTransceivers(pc);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      safeEmit("offer", { roomId, offer });
      hasStartedCallRef.current = true;
    } catch (err) {
      console.error("startCall error:", err);
    } finally {
      makingOfferRef.current = false;
    }
  };

  const handleOffer = async (offer) => {
    if (hasStartedCallRef.current) return;
    try {
      const pc = createPeerConnection();
      attachLocalTracksToPC(pc);

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      safeEmit("answer", { roomId, answer });
      hasStartedCallRef.current = true;
    } catch (err) {
      console.error("handleOffer error:", err);
    }
  };

  const handleAnswer = async (answer) => {
    try {
      const pc = createPeerConnection();
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
      hasStartedCallRef.current = true;
    } catch (err) {
      console.error("handleAnswer error:", err);
    }
  };

  const handleCandidate = async (candidate) => {
    try {
      const pc = createPeerConnection();
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // Ignore stale ICE candidates
    }
  };

  const resetCallState = () => {
    try {
      pcRef.current?.close();
    } catch {}
    pcRef.current = null;
    remoteStreamRef.current = null;
    hasStartedCallRef.current = false;
    makingOfferRef.current = false;
    if (remoteRef.current) remoteRef.current.srcObject = null;
    setConnected(false);
    setPeerName("");
  };

  const stopScreenShare = async () => {
    const screenStream = screenStreamRef.current;
    screenStreamRef.current = null;
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
    }

    const cameraTrack = localStreamRef.current?.getVideoTracks?.()[0] || null;
    const videoSender = pcRef.current
      ?.getSenders?.()
      .find((s) => s.track?.kind === "video");

    if (videoSender && cameraTrack) {
      try {
        await videoSender.replaceTrack(cameraTrack);
      } catch (err) {
        console.warn("replaceTrack restore error:", err);
      }
    }

    if (localRef.current) {
      localRef.current.srcObject = localStreamRef.current || null;
    }
    setScreenSharing(false);
  };

  const toggleScreenShare = async () => {
    if (screenSharing) {
      await stopScreenShare();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMediaNotice("Screen sharing is not supported in this browser.");
      return;
    }

    const videoSender = pcRef.current
      ?.getSenders?.()
      .find((s) => s.track?.kind === "video");

    if (!videoSender && pcRef.current) {
      setMediaNotice(
        "Screen sharing requires an active camera stream in the current call."
      );
      return;
    }

    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
      });
      const screenTrack = screenStream.getVideoTracks()[0];
      screenStreamRef.current = screenStream;

      if (videoSender) {
        await videoSender.replaceTrack(screenTrack);
      }
      if (localRef.current) {
        localRef.current.srcObject = screenStream;
      }

      screenTrack.onended = () => {
        stopScreenShare();
      };
      setScreenSharing(true);
    } catch {
      // User cancelled share picker — no error needed
    }
  };

  const toggleMute = () => {
    if (!hasAudio) return;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !t.enabled;
    });
    setMuted((s) => !s);
  };

  const toggleVideo = () => {
    if (!hasVideo) return;
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !t.enabled;
    });
    setVideoOff((s) => !s);
  };

  const copyText = async (value, type) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      setMediaNotice("Could not copy automatically — please copy from the address bar.");
    }
  };

  const sendMessage = (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    safeEmit("send-message", { roomId, text });
    setInput("");
  };

  const cleanupMedia = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
  };

  const endCall = () => {
    safeEmit("leave-room", { roomId });
    try {
      socketRef.current?.disconnect();
    } catch {}
    resetCallState();
    cleanupMedia();
    navigate("/dashboard");
  };

  useEffect(() => {
    if (!auth?.token || !auth?.user?._id) return;

    let mounted = true;

    const init = async () => {
      // Acquire media gracefully: video+audio -> audio only -> watch/chat only
      if (navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true,
          });
          if (!mounted) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          localStreamRef.current = stream;
          if (localRef.current) localRef.current.srcObject = stream;
          setHasVideo(stream.getVideoTracks().length > 0);
          setHasAudio(stream.getAudioTracks().length > 0);
        } catch {
          try {
            const audioOnly = await navigator.mediaDevices.getUserMedia({
              video: false,
              audio: true,
            });
            if (!mounted) {
              audioOnly.getTracks().forEach((t) => t.stop());
              return;
            }
            localStreamRef.current = audioOnly;
            setHasVideo(false);
            setHasAudio(true);
            setVideoOff(true);
            setMediaNotice("Camera unavailable — joined with audio only.");
          } catch {
            if (!mounted) return;
            setHasVideo(false);
            setHasAudio(false);
            setVideoOff(true);
            setMuted(true);
            setMediaNotice(
              "Camera and microphone unavailable — you can still watch and chat."
            );
          }
        }
      } else {
        setMediaNotice(
          "Camera and microphone require HTTPS or localhost — joined in chat mode."
        );
      }

      if (!mounted) return;

      const socket = io(BACKEND_URL, {
        auth: { token: auth.token },
        transports: ["websocket", "polling"],
      });
      socketRef.current = socket;

      socket.on("connect", () => {
        safeEmit("join-room", { roomId });
      });

      socket.on("connect_error", async (err) => {
        if (!mounted) return;
        if (err.message?.toLowerCase().includes("unauthorized")) {
          await logout();
          navigate("/login", { state: { from: `/room/${roomId}` }, replace: true });
          return;
        }
        setJoinError("Could not connect to signaling server. Please retry.");
      });

      socket.on("join-error", ({ message }) => {
        if (!mounted) return;
        setJoinError(message || "Unable to join this room.");
        socket.disconnect();
        cleanupMedia();
      });

      socket.on("ready-for-call", ({ creator, participants }) => {
        const peer = (participants || []).find(
          (p) => p.userId !== auth.user._id
        );
        if (peer?.name) setPeerName(peer.name);

        createPeerConnection();
        if (creator === socket.id) {
          startCall();
        }
      });

      socket.on("offer", ({ offer, from }) => {
        if (from) setPeerName(from);
        handleOffer(offer);
      });

      socket.on("answer", ({ answer, from }) => {
        if (from) setPeerName(from);
        handleAnswer(answer);
      });

      socket.on("candidate", ({ candidate }) => {
        if (candidate) handleCandidate(candidate);
      });

      socket.on("receive-message", (msg) => {
        setMessages((m) => [...m, msg]);
        if (!chatOpenRef.current && msg.userId !== auth.user._id) {
          setUnreadCount((c) => c + 1);
        }
      });

      socket.on("user-disconnected", () => {
        if (screenStreamRef.current) stopScreenShare();
        resetCallState();
      });

      socket.on("disconnect", () => {
        resetCallState();
      });
    };

    init();

    return () => {
      mounted = false;
      try {
        socketRef.current?.disconnect();
      } catch {}
      resetCallState();
      cleanupMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth?.token, auth?.user?._id, roomId]);

  if (joinError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas px-4">
        <div className="w-full max-w-sm bg-indigoSpace/55 border border-grape/60 rounded-xl p-6 text-center">
          <div className="h-10 w-10 rounded-full bg-red-950/70 border border-red-800/80 flex items-center justify-center mx-auto">
            <AlertCircle className="h-5 w-5 text-red-400" />
          </div>
          <h1 className="text-lg font-semibold text-snow mt-4">
            Cannot enter room
          </h1>
          <p className="text-sm text-paleSky mt-1.5">{joinError}</p>
          <button
            onClick={() => navigate("/dashboard")}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-indigoSpace hover:bg-grape text-snow border border-grape/80 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to dashboard
          </button>
        </div>
      </div>
    );
  }

  const inviteUrl = `${window.location.origin}/room/${roomId}`;

  return (
    <div className="h-screen flex flex-col bg-canvas text-snow overflow-hidden">
      {/* Top Bar */}
      <header className="h-14 shrink-0 border-b border-grape/40 bg-canvas px-4 sm:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`h-2 w-2 rounded-full shrink-0 ${
              connected ? "bg-emerald-400" : "bg-amber-400"
            }`}
          />
          <span className="text-sm font-medium text-snow truncate">
            {connected
              ? peerName
                ? `In call with ${peerName}`
                : "Connected"
              : "Waiting for participant"}
          </span>
          {connected && (
            <span className="text-xs text-paleSky tabular-nums border-l border-grape/60 pl-3">
              {formatDuration(callSeconds)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => copyText(roomId, "id")}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono text-snow bg-indigoSpace/80 hover:bg-grape border border-grape/70 rounded-lg transition-colors"
            title="Copy room code"
          >
            <span>{roomId}</span>
            {copiedType === "id" ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-paleSky" />
            )}
          </button>

          <button
            onClick={() => copyText(inviteUrl, "link")}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-snow bg-indigoSpace/80 hover:bg-grape border border-grape/70 rounded-lg transition-colors"
            title="Copy invite link"
          >
            {copiedType === "link" ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="hidden sm:inline">Copied</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5 text-paleSky" />
                <span className="hidden sm:inline">Copy link</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Media notice banner */}
      {mediaNotice && (
        <div className="shrink-0 bg-indigoSpace/60 border-b border-grape/50 px-4 py-2 flex items-center justify-between gap-3 text-xs text-snow">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span>{mediaNotice}</span>
          </div>
          <button
            onClick={() => setMediaNotice("")}
            className="text-paleSky hover:text-snow p-0.5"
            aria-label="Dismiss notice"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Video Stage */}
        <div className="flex-1 min-w-0 p-3 sm:p-5 flex flex-col items-center justify-center relative">
          {connected ? (
            <>
              {/* Remote large video */}
              <div className="w-full h-full relative rounded-xl overflow-hidden bg-indigoSpace/40 border border-grape/55">
                <video
                  ref={remoteRef}
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-canvas/85 border border-grape/50 text-xs font-medium text-snow">
                  {peerName || "Participant"}
                </div>
              </div>

              {/* Local PiP */}
              <div className="absolute bottom-6 right-6 w-36 sm:w-56 aspect-video rounded-xl overflow-hidden bg-indigoSpace/60 border border-paleSky/35 shadow-lg">
                <video
                  ref={localRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${
                    screenSharing ? "" : "-scale-x-100"
                  } ${videoOff && !screenSharing ? "opacity-0" : "opacity-100"}`}
                />
                {videoOff && !screenSharing && (
                  <div className="absolute inset-0 flex items-center justify-center bg-indigoSpace/80">
                    <div className="h-11 w-11 rounded-full bg-indigoSpace border border-paleSky/40 flex items-center justify-center text-sm font-semibold text-snow">
                      {getInitials(auth?.user?.name)}
                    </div>
                  </div>
                )}
                <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-canvas/85 border border-grape/50 text-[11px] font-medium text-snow">
                  {screenSharing ? "You (sharing)" : "You"}
                </div>
              </div>
            </>
          ) : (
            <div className="w-full max-w-3xl flex flex-col items-center gap-4">
              {/* Keep remoteRef mounted but hidden so tracks attach seamlessly */}
              <video ref={remoteRef} autoPlay playsInline className="hidden" />

              <div className="w-full aspect-video relative rounded-xl overflow-hidden bg-indigoSpace/40 border border-grape/55">
                <video
                  ref={localRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${
                    screenSharing ? "" : "-scale-x-100"
                  } ${videoOff && !screenSharing ? "opacity-0" : "opacity-100"}`}
                />
                {videoOff && !screenSharing && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-indigoSpace/50 gap-2">
                    <div className="h-16 w-16 rounded-full bg-indigoSpace border border-paleSky/40 flex items-center justify-center text-xl font-semibold text-snow">
                      {getInitials(auth?.user?.name)}
                    </div>
                    <span className="text-xs text-paleSky">Camera is off</span>
                  </div>
                )}
                <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-canvas/85 border border-grape/50 text-xs font-medium text-snow">
                  {auth?.user?.name || "You"}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-paleSky">
                <span>Share the invite link so someone can join this room.</span>
                <button
                  onClick={() => copyText(inviteUrl, "link")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigoSpace hover:bg-grape text-snow border border-grape/70 transition-colors"
                >
                  {copiedType === "link" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Link copied
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3.5 w-3.5 text-paleSky" />
                      Copy invite link
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Chat Drawer */}
        {chatOpen && (
          <aside className="absolute inset-y-0 right-0 z-20 w-full sm:w-80 md:static flex flex-col bg-indigoSpace/45 border-l border-grape/50">
            <div className="h-12 shrink-0 px-4 border-b border-grape/50 flex items-center justify-between bg-canvas/75">
              <span className="text-sm font-medium text-snow">Chat</span>
              <button
                onClick={() => setChatOpen(false)}
                className="text-paleSky hover:text-snow p-1 rounded"
                aria-label="Close chat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto thin-scroll p-4 space-y-3 bg-canvas/95 md:bg-transparent">
              {messages.length === 0 ? (
                <p className="text-xs text-paleSky/75 text-center mt-8">
                  Messages sent here are only visible during this call.
                </p>
              ) : (
                messages.map((m, i) => {
                  const isMe = m.userId === auth.user._id;
                  return (
                    <div
                      key={i}
                      className={`flex flex-col ${
                        isMe ? "items-end" : "items-start"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1 text-[11px] text-paleSky/75">
                        <span className="font-medium text-paleSky">
                          {isMe ? "You" : m.from}
                        </span>
                        <span>{formatTime(m.time)}</span>
                      </div>
                      <div
                        className={`max-w-[85%] rounded-lg px-3 py-2 text-sm break-words ${
                          isMe
                            ? "bg-grape text-snow border border-paleSky/25"
                            : "bg-indigoSpace text-snow border border-grape/60"
                        }`}
                      >
                        {m.text}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={sendMessage}
              className="shrink-0 p-3 border-t border-grape/50 flex gap-2 bg-canvas/75"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg bg-canvas border border-grape/70 text-snow placeholder-paleSky/60 focus:outline-none focus:border-paleSky"
                placeholder="Type a message..."
              />
              <button
                type="submit"
                disabled={!input.trim()}
                className="px-3 py-2 rounded-lg bg-paleSky hover:bg-snow text-canvas transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </aside>
        )}
      </div>

      {/* Bottom Controls */}
      <footer className="h-16 shrink-0 border-t border-grape/40 bg-canvas px-4 flex items-center justify-center gap-2.5 sm:gap-3">
        <button
          onClick={toggleMute}
          disabled={!hasAudio}
          title={!hasAudio ? "No microphone available" : muted ? "Unmute" : "Mute"}
          className={`h-10 w-10 rounded-full flex items-center justify-center border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
            muted
              ? "bg-red-600 hover:bg-red-500 border-red-500 text-snow"
              : "bg-indigoSpace hover:bg-grape border-grape/80 text-snow"
          }`}
          aria-label={muted ? "Unmute microphone" : "Mute microphone"}
        >
          {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>

        <button
          onClick={toggleVideo}
          disabled={!hasVideo}
          title={
            !hasVideo
              ? "No camera available"
              : videoOff
              ? "Turn on camera"
              : "Turn off camera"
          }
          className={`h-10 w-10 rounded-full flex items-center justify-center border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
            videoOff
              ? "bg-red-600 hover:bg-red-500 border-red-500 text-snow"
              : "bg-indigoSpace hover:bg-grape border-grape/80 text-snow"
          }`}
          aria-label={videoOff ? "Turn on camera" : "Turn off camera"}
        >
          {videoOff ? (
            <VideoOff className="h-4 w-4" />
          ) : (
            <Video className="h-4 w-4" />
          )}
        </button>

        <button
          onClick={toggleScreenShare}
          title={screenSharing ? "Stop sharing screen" : "Share screen"}
          className={`h-10 w-10 rounded-full flex items-center justify-center border transition-colors ${
            screenSharing
              ? "bg-paleSky hover:bg-snow border-snow/50 text-canvas"
              : "bg-indigoSpace hover:bg-grape border-grape/80 text-snow"
          }`}
          aria-label={screenSharing ? "Stop sharing screen" : "Share screen"}
        >
          {screenSharing ? (
            <MonitorOff className="h-4 w-4" />
          ) : (
            <MonitorUp className="h-4 w-4" />
          )}
        </button>

        <button
          onClick={() => setChatOpen((s) => !s)}
          title={chatOpen ? "Close chat" : "Open chat"}
          className={`relative h-10 w-10 rounded-full flex items-center justify-center border transition-colors ${
            chatOpen
              ? "bg-grape border-paleSky/60 text-snow"
              : "bg-indigoSpace hover:bg-grape border-grape/80 text-snow"
          }`}
          aria-label={chatOpen ? "Close chat" : "Open chat"}
        >
          <MessageSquare className="h-4 w-4" />
          {!chatOpen && unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-paleSky text-[10px] font-bold text-canvas flex items-center justify-center">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>

        <div className="w-px h-6 bg-grape/50 mx-1" />

        <button
          onClick={endCall}
          title="Leave call"
          className="h-10 px-4 rounded-full bg-red-600 hover:bg-red-500 text-snow flex items-center gap-2 text-sm font-medium transition-colors"
          aria-label="Leave call"
        >
          <PhoneOff className="h-4 w-4" />
          <span className="hidden sm:inline">Leave</span>
        </button>
      </footer>
    </div>
  );
}
