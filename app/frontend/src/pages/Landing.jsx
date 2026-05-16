import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Phone, Sparkles, Loader2 } from "lucide-react";
import { createRoom, checkRoom } from "@/lib/api";
import { toast } from "sonner";

export default function Landing() {
  const navigate = useNavigate();
  const [mode, setMode] = useState(null); // null | 'create' | 'join'
  const [joinCode, setJoinCode] = useState("");
  const [loading, setLoading] = useState(false);

  const handleCreate = async () => {
    setLoading(true);
    try {
      const room = await createRoom();
      navigate(`/booth/${room.code}?role=host`);
    } catch (e) {
      toast.error("Couldn't create a booth. Try again?");
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (e) => {
    e?.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!/^[A-Z]{3,5}-\d{3,5}$/.test(code)) {
      toast.error("Code looks like ROSE-7842");
      return;
    }
    setLoading(true);
    const room = await checkRoom(code);
    setLoading(false);
    if (!room) {
      toast.error("That booth doesn't exist (yet)");
      return;
    }
    navigate(`/booth/${code}?role=guest`);
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center px-6 py-10 sm:py-16">
      {/* Logo */}
      <div className="flex items-center gap-3 mb-10 sm:mb-14" data-testid="brand-logo">
        <div className="w-11 h-11 rounded-2xl bg-[#1a1a2e] flex items-center justify-center shadow-lg shadow-[#1a1a2e]/20">
          <Phone className="text-[#e8a598]" size={22} />
        </div>
        <span className="font-serif-display text-3xl tracking-tight text-[#1a1a2e]">PhoneBooth</span>
      </div>

      {/* Hero */}
      <div className="text-center max-w-2xl mb-10 sm:mb-14">
        <h1 className="font-serif-display text-4xl sm:text-5xl lg:text-6xl tracking-tight text-[#1a1a2e]">
          Step into the same little world.
        </h1>
        <p className="mt-5 text-base sm:text-lg text-[#1a1a2e]/70 leading-relaxed">
          A virtual photobooth for two. Share a code, see each other side by side
          in a cozy scene, and take a strip of photos you'll keep forever.
        </p>
      </div>

      {/* Cards */}
      <div className="grid sm:grid-cols-2 gap-5 sm:gap-6 w-full max-w-3xl">
        <div className="pb-glass rounded-3xl p-7 sm:p-9 flex flex-col" data-testid="create-card">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-[#1a1a2e]/55 mb-3">
            <Sparkles size={14} className="text-[#e8a598]" /> host the booth
          </div>
          <h2 className="font-serif-display text-2xl sm:text-3xl tracking-tight">Create a Booth</h2>
          <p className="text-[#1a1a2e]/70 mt-2 mb-7 text-sm sm:text-base">
            Get a shareable room code and wait for your favourite person to step in.
          </p>
          <button
            onClick={handleCreate}
            disabled={loading}
            className="pb-btn-primary mt-auto self-start inline-flex items-center gap-2"
            data-testid="create-booth-btn"
          >
            {loading && mode !== "join" ? <Loader2 size={18} className="animate-spin" /> : null}
            Create a Booth
          </button>
        </div>

        <div className="pb-glass rounded-3xl p-7 sm:p-9 flex flex-col" data-testid="join-card">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-[#1a1a2e]/55 mb-3">
            <Phone size={14} className="text-[#c9b8e8]" /> got a code?
          </div>
          <h2 className="font-serif-display text-2xl sm:text-3xl tracking-tight">Join a Booth</h2>
          <p className="text-[#1a1a2e]/70 mt-2 mb-5 text-sm sm:text-base">
            Enter your partner's room code to slide in beside them.
          </p>
          <form onSubmit={handleJoin} className="flex flex-col sm:flex-row gap-3 mt-auto">
            <input
              type="text"
              placeholder="ROSE-7842"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              className="flex-1 px-4 py-3 rounded-full bg-white/70 border border-white/70 focus:bg-white outline-none focus:ring-2 focus:ring-[#c9b8e8] tracking-[0.2em] font-serif-display text-lg text-center"
              data-testid="join-code-input"
              maxLength={11}
            />
            <button
              type="submit"
              disabled={loading}
              className="pb-btn-primary inline-flex items-center justify-center gap-2"
              data-testid="join-booth-btn"
              onClick={() => setMode("join")}
            >
              {loading && mode === "join" ? <Loader2 size={18} className="animate-spin" /> : null}
              Join
            </button>
          </form>
        </div>
      </div>

      <p className="mt-12 text-xs text-[#1a1a2e]/45 tracking-wide">
        Made with warmth · runs in your browser · no signups
      </p>
    </div>
  );
}
