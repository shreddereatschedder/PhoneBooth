/**
 * Renders an array of frame data URLs into a vertical photo strip PNG.
 * Returns a Promise<string> dataURL.
 */
export async function renderPhotoStrip(frameDataUrls) {
  const FRAME_W = 800;
  const FRAME_H = 450; // 16:9
  const PADDING = 28;
  const GAP = 18;
  const BRAND_H = 90;
  const stripW = FRAME_W + PADDING * 2;
  const stripH =
    PADDING + frameDataUrls.length * FRAME_H + (frameDataUrls.length - 1) * GAP + BRAND_H;

  const canvas = document.createElement("canvas");
  canvas.width = stripW;
  canvas.height = stripH;
  const ctx = canvas.getContext("2d");

  // white paper background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, stripW, stripH);

  // subtle warm tint outer border
  ctx.strokeStyle = "rgba(232,165,152,0.4)";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, stripW - 4, stripH - 4);

  // load all images
  const images = await Promise.all(
    frameDataUrls.map(
      (url) =>
        new Promise((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.src = url;
        })
    )
  );

  // draw each with warm vintage filter
  for (let i = 0; i < images.length; i++) {
    const y = PADDING + i * (FRAME_H + GAP);
    ctx.save();
    ctx.filter = "sepia(0.2) contrast(1.08) brightness(1.05) saturate(1.2)";
    ctx.drawImage(images[i], PADDING, y, FRAME_W, FRAME_H);
    ctx.restore();
    // subtle inner border
    ctx.strokeStyle = "rgba(26,26,46,0.08)";
    ctx.lineWidth = 1;
    ctx.strokeRect(PADDING + 0.5, y + 0.5, FRAME_W - 1, FRAME_H - 1);
  }

  // branding
  const brandY = stripH - BRAND_H + 20;
  ctx.fillStyle = "#1a1a2e";
  ctx.textAlign = "center";
  ctx.font = "italic 28px 'Playfair Display', Georgia, serif";
  ctx.fillText("☎ PhoneBooth", stripW / 2, brandY + 30);
  ctx.font = "12px 'DM Sans', sans-serif";
  ctx.fillStyle = "rgba(26,26,46,0.55)";
  const date = new Date().toLocaleDateString(undefined, {
    year: "numeric", month: "short", day: "numeric",
  });
  ctx.fillText(date, stripW / 2, brandY + 52);

  return canvas.toDataURL("image/png");
}

export function downloadDataUrl(dataUrl, filename) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
