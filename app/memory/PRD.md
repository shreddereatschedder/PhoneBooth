# PhoneBooth — PRD

## Original Problem Statement
A virtual photobooth for two people. One person creates a \"booth\" and gets a shareable room code (e.g. ROSE-7842). The partner joins with the code. Both cameras appear live side-by-side in a shared scene with backgrounds removed via MediaPipe. Scene + countdown state syncs between peers. Users can take single photos or 4-photo strips and download the result as a PNG.

## Architecture (chosen by user)
- **Frontend**: React (CRA + Craco), TailwindCSS, sonner toasts, lucide-react icons.
- **Backend**: FastAPI with WebSocket signaling at `/api/ws/{code}`, REST endpoints at `/api/rooms`.
- **Database**: MongoDB stores room metadata; in-memory `RoomHub` holds active WebSocket peers.
- **WebRTC**: Native `RTCPeerConnection` (no PeerJS). Signaling (offer/answer/ICE) relayed by FastAPI WS. Google STUN servers only.
- **Background removal**: `@mediapipe/selfie_segmentation` loaded via CDN script tag in `public/index.html`.
- **Canvas compositing**: 1280×720 (16:9) main canvas. Host on left, guest on right. Per-user offscreen mask canvas → composited with background image + overlays each `requestAnimationFrame`.
- **Photo strip**: Rendered to a separate canvas with vintage warm CSS filter + ☎ PhoneBooth branding + date; downloaded as PNG via `canvas.toDataURL()` + anchor click.

## User Personas
- **Couples / friends apart**: share a quick photobooth moment across distance.
- **Anyone curious**: try the magic of dual-camera composition with background removal.

## Core Requirements (static)
1. Landing page with Create / Join cards.
2. Generated human-readable room code (e.g. `ROSE-7842`).
3. Waiting room with copyable code + invite link.
4. Connect two peers via WebRTC; show connection status indicator.
5. 16:9 canvas with host/guest composited side-by-side over a chosen scene.
6. 6 selectable scenes (Cozy Café, Living Room, Pixel World, Cherry Blossom, Cinema, Space) synced between peers.
7. Overlays: hearts, fairy lights, polaroid border, confetti (synced).
8. Single capture (with flash on both screens) + 4-photo strip with 3-2-1 countdown synced on canvas.
9. Photo strip download as PNG with vintage filter + branding.
10. Mobile-responsive, warm cream / dusty rose / lavender palette, Playfair Display + DM Sans typography, glassmorphism panels.

## What's Been Implemented (2026-02-16)
- ✅ FastAPI WebSocket signaling server with REST room CRUD and message relay (`offer/answer/ice/scene/overlay/countdown/flash/capture`).
- ✅ Mongo persistence for rooms; 24h cleanup on startup.
- ✅ Landing page with Create/Join glassmorphic cards, code validator.
- ✅ Waiting room with large code + copy code/link buttons.
- ✅ Native WebRTC peer connection (host initiates offer once peer joins).
- ✅ Booth page with composited canvas, MediaPipe segmentation, scene selector, overlay toggles, capture controls, countdown + flash overlays, connection status pill.
- ✅ Photo strip rendering with warm vintage filter, white margins, ☎ PhoneBooth + date branding.
- ✅ Tested end-to-end: 100% backend & frontend (testing agent iteration 1).

## Prioritized Backlog
### P1 (deferred / next pass)
- TURN server for users behind strict NATs (currently STUN-only).
- \"Take photo together\" requiring both users to tap before countdown starts (consent UX).
- Sound effects (shutter, countdown beeps).
- Save strips to a private gallery (Mongo + signed URLs).

### P2
- More scenes (user-uploaded backgrounds).
- Stickers / drawable overlays.
- Multi-peer (3+ people) booths.
- Self-hosted signaling redundancy.

## Next Tasks
- Awaiting user testing with real cameras across two devices.
- Optionally add TURN credentials (e.g. Twilio Network Traversal) if cross-NAT connections fail.