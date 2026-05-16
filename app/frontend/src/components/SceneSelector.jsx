import { SCENES } from "@/lib/scenes";

export default function SceneSelector({ active, onSelect, disabled }) {
  return (
    <div
      className="w-full overflow-x-auto no-scrollbar"
      data-testid="scene-selector"
    >
      <div className="flex items-center gap-3 px-1 py-1 min-w-min">
        {SCENES.map((s) => (
          <button
            key={s.id}
            disabled={disabled}
            onClick={() => onSelect(s.id)}
            className="pb-pill flex items-center gap-2 disabled:opacity-50"
            data-active={active === s.id}
            data-testid={`scene-pill-${s.id}`}
          >
            <span
              className="w-5 h-5 rounded-full bg-cover bg-center border border-white/70"
              style={{ backgroundImage: `url(${s.url})` }}
            />
            <span className="text-sm">{s.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
