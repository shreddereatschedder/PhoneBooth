import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams, useNavigate, Link } from "react-router-dom";
import { ArrowLeft, Wifi, WifiOff, Loader2, Phone } from "lucide-react";
import { toast } from "sonner";

import { buildWsUrl, checkRoom } from "@/lib/api";
import BoothCanvas from "@/components/BoothCanvas";
import SceneSelector from "@/components/SceneSelector";
import CaptureControls from "@/components/CaptureControls";
import PhotoStripModal from "@/components/PhotoStripModal";
import WaitingRoom from "@/components/WaitingRoom";
import { renderPhotoStrip, downloadDataUrl } from "@/lib/photoStrip";

const ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

export default function Booth() {
  const { code } = useParams();
  const [params] = useSearchParams();
  const role = params.get("role") === "host" ? "host" : "guest";
  const navigate = useNavigate();

  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [peerConnected, setPeerConnected] = useState(false);
  const [wsStatus, setWsStatus] = useState("connecting"); // connecting | connected | disconnected | error
  const [sceneId, setSceneId] = useState("cafe");
  const [overlays, setOverlays] = useState({ hearts: false, fairy: false, polaroid: false, confetti: false });
  const [countdown, setCountdown] = useState(null);
  const [flashKey, setFlashKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [stripDataUrl, setStripDataUrl] = useState(null);
  const [roomMissing, setRoomMissing] = useState(false);

  const wsRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const canvasApiRef = useRef(null);
  const negotiatingRef = useRef(false);

  // Verify room exists once
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const room = await checkRoom(code);
      if (!cancelled && !room) setRoomMissing(true);
    })();
    return () => { cancelled = true; };
  }, [code]);

  // Get user media
  useEffect(() => {
    let stream;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        localStreamRef.current = stream;
        setLocalStream(stream);
      } catch (e) {
        toast.error("Couldn't access your camera");
      }
    })();
    return () => { stream?.getTracks?.().forEach((t) => t.stop()); };
  }, []);

  // WebSocket + WebRTC
  useEffect(() => {
    if (!localStream) return;
    const ws = new WebSocket(buildWsUrl(code, role));
    wsRef.current = ws;
    setWsStatus("connecting");

    ws.onopen = () => setWsStatus("connected");
    ws.onclose = () => setWsStatus("disconnected");
    ws.onerror = () => setWsStatus("error");

    ws.onmessage = async (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      switch (msg.type) {
        case "joined":
          // we have our role
          break;
        case "peer_status":
          setPeerConnected(!!msg.peer_connected);
          if (msg.peer_connected) {
            ensurePeerConnection();
            // host initiates offer
            if (role === "host" && pcRef.current && !negotiatingRef.current) {
              try {
                negotiatingRef.current = true;
                const offer = await pcRef.current.createOffer();
                await pcRef.current.setLocalDescription(offer);
                send({ type: "offer", sdp: offer });
              } catch (e) {
                console.error("offer error", e);
              } finally {
                negotiatingRef.current = false;
              }
            }
          } else {
            setRemoteStream(null);
            // teardown peer connection so a fresh negotiation can happen on reconnect
            try { pcRef.current?.close(); } catch {}
            pcRef.current = null;
          }
          break;
        case "offer": {
          ensurePeerConnection();
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          const answer = await pcRef.current.createAnswer();
          await pcRef.current.setLocalDescription(answer);
          send({ type: "answer", sdp: answer });
          break;
        }
        case "answer":
          if (pcRef.current) {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          }
          break;
        case "ice":
          if (pcRef.current && msg.candidate) {
            try { await pcRef.current.addIceCandidate(msg.candidate); }
            catch (e) { console.warn("ICE add failed", e); }
          }
          break;
        case "scene":
          setSceneId(msg.scene);
          break;
        case "overlay":
          setOverlays(msg.overlays);
          break;
        case "countdown":
          setCountdown(msg.value);
          break;
        case "flash":
          setFlashKey((n) => n + 1);
          break;
        case "capture":
          // host orchestrates; guest just flashes (already covered)
          break;
        default:
          break;
      }
    };

    return () => {
      try { ws.close(); } catch {}
      try { pcRef.current?.close(); } catch {}
      pcRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localStream, code, role]);

  const send = (obj) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(obj));
    }
  };

  function ensurePeerConnection() {
    if (pcRef.current) return pcRef.current;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;
    // add local tracks
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => pc.addTrack(t, localStreamRef.current));
    }
    pc.onicecandidate = (e) => {
      if (e.candidate) send({ type: "ice", candidate: e.candidate });
    };
    pc.ontrack = (e) => {
      const [stream] = e.streams;
      setRemoteStream(stream);
    };
    pc.onconnectionstatechange = () => {
      if (["failed", "disconnected", "closed"].includes(pc.connectionState)) {
        // keep UI graceful; signaling layer drives reconnects
      }
    };
    return pc;
  }

  // Handlers
  const onSceneSelect = (id) => {
    setSceneId(id);
    send({ type: "scene", scene: id });
  };

  const onToggleOverlay = (key) => {
    const next = { ...overlays, [key]: !overlays[key] };
    setOverlays(next);
    send({ type: "overlay", overlays: next });
  };

  const captureSingle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // sync flash to both
      send({ type: "flash" });
      setFlashKey((n) => n + 1);
      await wait(120);
      const data = canvasApiRef.current?.captureFrame();
      if (data) {
        downloadDataUrl(data, `phonebooth-${code}-${Date.now()}.png`);
        toast.success("Saved!");
      }
    } finally {
      setBusy(false);
    }
  };

  const captureStrip = async () => {
    if (busy) return;
    setBusy(true);
    const frames = [];
    try {
      for (let i = 0; i < 4; i++) {
        // 3-2-1 countdown synced
        for (let n = 3; n >= 1; n--) {
          send({ type: "countdown", value: n });
          setCountdown(n);
          await wait(1000);
        }
        send({ type: "countdown", value: null });
        setCountdown(null);
        send({ type: "flash" });
        setFlashKey((m) => m + 1);
        await wait(80);
        const data = canvasApiRef.current?.captureFrame();
        if (data) frames.push(data);
        await wait(700);
      }
      const stripUrl = await renderPhotoStrip(frames);
      setStripDataUrl(stripUrl);
    } catch (e) {
      console.error(e);
      toast.error("Something went wrong");
    } finally {
      setCountdown(null);
      setBusy(false);
    }
  };

  const downloadStrip = () => {
    if (stripDataUrl) {
      downloadDataUrl(stripDataUrl, `phonebooth-strip-${code}-${Date.now()}.png`);
    }
  };

  if (roomMissing) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <h1 className="font-serif-display text-3xl mb-2">That booth has closed.</h1>
        <p className="text-[#1a1a2e]/60 mb-6">Maybe ask your partner for a fresh code?</p>
        <button onClick={() => navigate("/")} className="pb-btn-primary" data-testid="back-home-btn">
          Back home
        </button>
      </div>
    );
  }

  // Show waiting room for host while peer isn't connected.
  // Guest also briefly sees it while WS connects.
  if (!peerConnected) {
    return <WaitingRoom code={code} />;
  }

  const hostIsLocal = role === "host";
  const statusLabel = wsStatus === "connected" && peerConnected ? "connected" : wsStatus;

  return (
    <div className="min-h-screen flex flex-col px-4 sm:px-8 py-6 sm:py-8">
      {/* Top bar */}
      <div className="flex items-center justify-between mb-5">
        <Link to="/" className="inline-flex items-center gap-2 text-[#1a1a2e]/70 hover:text-[#1a1a2e]" data-testid="leave-booth-link">
          <ArrowLeft size={16} /> <span className="hidden sm:inline">Leave booth</span>
        </Link>
        <div className="flex items-center gap-2">
          <span className="font-serif-display text-lg sm:text-xl tracking-[0.18em]" data-testid="room-code-pill">{code}</span>
        </div>
        <div className="flex items-center gap-2" data-testid="connection-status">
          {statusLabel === "connected" ? (
            <span className="inline-flex items-center gap-1.5 text-xs pb-glass rounded-full px-3 py-1.5 text-emerald-700">
              <Wifi size={14} /> connected
            </span>
          ) : statusLabel === "connecting" ? (
            <span className="inline-flex items-center gap-1.5 text-xs pb-glass rounded-full px-3 py-1.5">
              <Loader2 size={14} className="animate-spin" /> connecting
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs pb-glass rounded-full px-3 py-1.5 text-rose-700">
              <WifiOff size={14} /> {statusLabel}
            </span>
          )}
        </div>
      </div>

      {/* Canvas */}
      <div className="max-w-6xl w-full mx-auto">
        <BoothCanvas
          ref={canvasApiRef}
          localStream={localStream}
          remoteStream={remoteStream}
          sceneId={sceneId}
          overlays={overlays}
          countdown={countdown}
          flashKey={flashKey}
          hostIsLocal={hostIsLocal}
        />
      </div>

      {/* Scene selector */}
      <div className="max-w-6xl w-full mx-auto mt-6">
        <div className="text-[11px] uppercase tracking-[0.22em] text-[#1a1a2e]/55 mb-2 px-1">scene</div>
        <SceneSelector active={sceneId} onSelect={onSceneSelect} disabled={busy} />
      </div>

      {/* Controls */}
      <div className="max-w-6xl w-full mx-auto mt-7">
        <CaptureControls
          onSingle={captureSingle}
          onStrip={captureStrip}
          overlays={overlays}
          toggleOverlay={onToggleOverlay}
          disabled={!remoteStream}
          busy={busy}
        />
      </div>

      <div className="mt-10 flex items-center justify-center gap-2 text-xs text-[#1a1a2e]/45">
        <Phone size={12} /> PhoneBooth — share the moment
      </div>

      <PhotoStripModal
        dataUrl={stripDataUrl}
        onClose={() => setStripDataUrl(null)}
        onDownload={downloadStrip}
      />
    </div>
  );
}

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
