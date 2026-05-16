import { Camera, Film, Heart, Sparkles, Star, Frame } from "lucide-react";
import { OVERLAYS } from "@/lib/scenes";

const ICONS = {
  hearts: Heart,
  fairy: Sparkles,
  polaroid: Frame,
  confetti: Star,
};

export default function CaptureControls({
  onSingle,
  onStrip,
  overlays,
  toggleOverlay,
  disabled,
  busy,
}) {
  return (
    <div className="w-full flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-3" data-testid="overlay-toggles">
        {OVERLAYS.map((o) => {
          const Icon = ICONS[o.id] ?? Sparkles;
          const active = overlays[o.id];
          return (
            <button
              key={o.id}
              onClick={() => toggleOverlay(o.id)}
              className="pb-pill flex items-center gap-2"
              data-active={active}
              data-testid={`overlay-${o.id}`}
            >
              <Icon size={14} />
              <span className="text-xs sm:text-sm">{o.name}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-3">
        <button
          onClick={onSingle}
          disabled={disabled || busy}
          className="pb-btn-primary inline-flex items-center gap-2"
          data-testid="capture-single-btn"
        >
          <Camera size={18} /> Snap a photo
        </button>
        <button
          onClick={onStrip}
          disabled={disabled || busy}
          className="pb-btn-secondary inline-flex items-center gap-2"
          data-testid="capture-strip-btn"
        >
          <Film size={18} /> Photo strip (×4)
        </button>
      </div>
    </div>
  );
}
