import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { SCENES } from "@/lib/scenes";
import { createSegmenter } from "@/lib/segmentation";

const CANVAS_W = 1280;
const CANVAS_H = 720;

/**
 * BoothCanvas renders the composited 16:9 photobooth scene.
 *
 * Props:
 *  - localStream, remoteStream
 *  - sceneId, overlays {hearts, fairy, polaroid, confetti}
 *  - countdown: number | null (drawn on canvas)
 *  - flashKey: number — increment to trigger flash overlay
 *  - hostIsLocal: boolean — if true, local goes on LEFT, remote on RIGHT
 *
 * Imperative:
 *  - captureFrame() => dataURL string of current canvas (with overlays, no countdown/flash)
 */
const BoothCanvas = forwardRef(function BoothCanvas(
  { localStream, remoteStream, sceneId, overlays, countdown, flashKey, hostIsLocal },
  ref
) {
  const canvasRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const sceneImgRef = useRef(null);
  const localMaskCanvasRef = useRef(null);
  const remoteMaskCanvasRef = useRef(null);
  const localSegRef = useRef(null);
  const remoteSegRef = useRef(null);
  const rafRef = useRef(null);
  const segLoopRefs = useRef({ local: false, remote: false });
  const [showFlash, setShowFlash] = useState(0);

  // load scene image
  useEffect(() => {
    const scene = SCENES.find((s) => s.id === sceneId) || SCENES[0];
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => { sceneImgRef.current = img; };
    img.src = scene.url;
  }, [sceneId]);

  // setup video els from streams
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
      localVideoRef.current.play().catch(() => {});
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
      remoteVideoRef.current.play().catch(() => {});
    }
  }, [remoteStream]);

  // create mask canvases
  useEffect(() => {
    localMaskCanvasRef.current = document.createElement("canvas");
    localMaskCanvasRef.current.width = 640;
    localMaskCanvasRef.current.height = 720;
    remoteMaskCanvasRef.current = document.createElement("canvas");
    remoteMaskCanvasRef.current.width = 640;
    remoteMaskCanvasRef.current.height = 720;
  }, []);

  // initialise segmenters
  useEffect(() => {
    let cancelled = false;
    const initSegmenters = () => {
      if (cancelled) return;
      const localSeg = createSegmenter();
      const remoteSeg = createSegmenter();
      if (!localSeg || !remoteSeg) {
        // CDN not loaded yet — retry
        setTimeout(initSegmenters, 300);
        return;
      }
      localSeg.onResults((results) => {
        drawMask(results, localMaskCanvasRef.current);
        segLoopRefs.current.local = false;
      });
      remoteSeg.onResults((results) => {
        drawMask(results, remoteMaskCanvasRef.current);
        segLoopRefs.current.remote = false;
      });
      localSegRef.current = localSeg;
      remoteSegRef.current = remoteSeg;
    };
    initSegmenters();
    return () => {
      cancelled = true;
      try { localSegRef.current?.close?.(); } catch {}
      try { remoteSegRef.current?.close?.(); } catch {}
    };
  }, []);

  function drawMask(results, destCanvas) {
    if (!destCanvas) return;
    const ctx = destCanvas.getContext("2d");
    const w = destCanvas.width;
    const h = destCanvas.height;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    // draw mask first
    ctx.drawImage(results.segmentationMask, 0, 0, w, h);
    // keep only person pixels from the image
    ctx.globalCompositeOperation = "source-in";
    ctx.drawImage(results.image, 0, 0, w, h);
    ctx.restore();
  }

  // main draw loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const ctx = canvas.getContext("2d");

    const render = async () => {
      // Background
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      if (sceneImgRef.current) {
        ctx.drawImage(sceneImgRef.current, 0, 0, CANVAS_W, CANVAS_H);
      } else {
        ctx.fillStyle = "#fdf6ec";
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }

      // run segmentation for each video (throttled — one at a time)
      const localVideo = localVideoRef.current;
      const remoteVideo = remoteVideoRef.current;

      if (
        localSegRef.current &&
        localVideo &&
        localVideo.readyState >= 2 &&
        !segLoopRefs.current.local
      ) {
        segLoopRefs.current.local = true;
        try { localSegRef.current.send({ image: localVideo }); }
        catch { segLoopRefs.current.local = false; }
      }
      if (
        remoteSegRef.current &&
        remoteVideo &&
        remoteVideo.readyState >= 2 &&
        !segLoopRefs.current.remote
      ) {
        segLoopRefs.current.remote = true;
        try { remoteSegRef.current.send({ image: remoteVideo }); }
        catch { segLoopRefs.current.remote = false; }
      }

      // determine which mask is left vs right
      const leftMask = hostIsLocal ? localMaskCanvasRef.current : remoteMaskCanvasRef.current;
      const rightMask = hostIsLocal ? remoteMaskCanvasRef.current : localMaskCanvasRef.current;

      // draw left half (host)
      if (leftMask) {
        ctx.drawImage(leftMask, 0, 0, 640, 720, 0, 0, 640, 720);
      } else if (localVideo && hostIsLocal && localVideo.readyState >= 2) {
        // fallback: raw video without segmentation
        drawCover(ctx, localVideo, 0, 0, 640, 720);
      }
      // draw right half (guest)
      if (rightMask) {
        ctx.drawImage(rightMask, 0, 0, 640, 720, 640, 0, 640, 720);
      } else if (remoteVideo && hostIsLocal && remoteVideo.readyState >= 2) {
        drawCover(ctx, remoteVideo, 640, 0, 640, 720);
      }

      // overlays
      drawOverlays(ctx, overlays);

      // countdown / flash drawn separately on top (not part of captureFrame)

      rafRef.current = requestAnimationFrame(render);
    };
    rafRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafRef.current);
  }, [overlays, hostIsLocal]);

  // Trigger flash visually only
  useEffect(() => {
    if (flashKey > 0) {
      setShowFlash((n) => n + 1);
    }
  }, [flashKey]);

  useImperativeHandle(ref, () => ({
    captureFrame() {
      return canvasRef.current?.toDataURL("image/png");
    },
  }));

  return (
    <div className="relative w-full" data-testid="booth-canvas-wrapper">
      <div className="relative w-full overflow-hidden rounded-3xl pb-glass" style={{ aspectRatio: "16/9" }}>
        <canvas
          ref={canvasRef}
          data-testid="booth-canvas"
          className="absolute inset-0 w-full h-full bg-[#fdf6ec]"
        />
        {/* hidden videos to feed into MediaPipe */}
        <video
          ref={localVideoRef}
          playsInline
          autoPlay
          muted
          style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
        />
        <video
          ref={remoteVideoRef}
          playsInline
          autoPlay
          style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
        />

        {/* labels */}
        <div
          className="absolute bottom-3 left-3 pb-glass px-3 py-1.5 rounded-full text-xs font-medium"
          data-testid="label-left"
        >
          {hostIsLocal ? "You" : "Partner"}
        </div>
        <div
          className="absolute bottom-3 right-3 pb-glass px-3 py-1.5 rounded-full text-xs font-medium"
          data-testid="label-right"
        >
          {hostIsLocal ? "Partner" : "You"}
        </div>

        {/* countdown */}
        {countdown != null && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none" data-testid="countdown-display">
            <div
              key={countdown}
              className="font-serif-display text-[18vw] sm:text-[12vw] text-white pb-countdown-num"
              style={{ textShadow: "0 6px 30px rgba(26,26,46,0.6)" }}
            >
              {countdown}
            </div>
          </div>
        )}

        {/* flash */}
        {showFlash > 0 && (
          <div
            key={showFlash}
            className="absolute inset-0 bg-white pointer-events-none pb-flash-anim"
            data-testid="flash-overlay"
          />
        )}
      </div>
    </div>
  );
});

function drawCover(ctx, video, x, y, w, h) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return;
  const ratio = Math.max(w / vw, h / vh);
  const dw = vw * ratio;
  const dh = vh * ratio;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.drawImage(video, dx, dy, dw, dh);
}

function drawOverlays(ctx, overlays) {
  // Polaroid border
  if (overlays.polaroid) {
    ctx.save();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 36;
    ctx.strokeRect(18, 18, CANVAS_W - 36, CANVAS_H - 36);
    ctx.restore();
  }
  // Fairy lights along top
  if (overlays.fairy) {
    ctx.save();
    for (let i = 0; i < 28; i++) {
      const x = (CANVAS_W / 27) * i;
      const y = 24 + Math.sin(i * 0.9 + Date.now() / 500) * 6;
      const r = 6 + (i % 3);
      const grd = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
      grd.addColorStop(0, "rgba(255,238,180,0.95)");
      grd.addColorStop(1, "rgba(255,200,120,0)");
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(x, y, r * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // hanging string
    ctx.strokeStyle = "rgba(60, 40, 20, 0.4)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i <= CANVAS_W; i += 4) {
      const y = 24 + Math.sin(i * 0.04 + Date.now() / 500) * 6;
      if (i === 0) ctx.moveTo(i, y);
      else ctx.lineTo(i, y);
    }
    ctx.stroke();
    ctx.restore();
  }
  // Hearts framing corners
  if (overlays.hearts) {
    drawHeart(ctx, 80, CANVAS_H - 80, 40, "#e8a598");
    drawHeart(ctx, CANVAS_W - 80, CANVAS_H - 80, 40, "#e8a598");
    drawHeart(ctx, CANVAS_W / 2, 70, 32, "#c9b8e8");
  }
  // Confetti
  if (overlays.confetti) {
    const t = Date.now();
    ctx.save();
    for (let i = 0; i < 70; i++) {
      const seed = i * 53;
      const x = (seed * 7 + t / 8) % CANVAS_W;
      const y = ((seed * 13 + t / 5) % (CANVAS_H + 40)) - 20;
      const colors = ["#e8a598", "#c9b8e8", "#ffd6a5", "#a0e7e5"];
      ctx.fillStyle = colors[i % colors.length];
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x, y, 6, 10);
    }
    ctx.restore();
  }
}

function drawHeart(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 30, size / 30);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.bezierCurveTo(0, -2, -16, -2, -16, -10);
  ctx.bezierCurveTo(-16, -20, -4, -22, 0, -12);
  ctx.bezierCurveTo(4, -22, 16, -20, 16, -10);
  ctx.bezierCurveTo(16, -2, 0, -2, 0, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export default BoothCanvas;

