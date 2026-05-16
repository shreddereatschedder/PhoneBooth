import { useEffect, useState } from "react";
import { Copy, Check, ArrowLeft, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

export default function WaitingRoom({ code }) {
  const [copied, setCopied] = useState(false);

  const shareUrl = `${window.location.origin}/booth/${code}?role=guest`;

  const copy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      toast.success(`${label} copied`);
    } catch {
      toast.error("Couldn't copy");
    }
  };

  useEffect(() => {
    document.title = `PhoneBooth · ${code}`;
  }, [code]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 py-10">
      <Link
        to="/"
        className="self-start sm:self-auto mb-8 inline-flex items-center gap-2 text-[#1a1a2e]/60 hover:text-[#1a1a2e] text-sm"
        data-testid="back-home-link"
      >
        <ArrowLeft size={16} /> Back home
      </Link>

      <div className="pb-glass rounded-3xl p-8 sm:p-12 max-w-xl w-full text-center" data-testid="waiting-room">
        <div className="text-[11px] uppercase tracking-[0.22em] text-[#1a1a2e]/55 mb-4">
          waiting for your partner
        </div>
        <h1 className="font-serif-display text-3xl sm:text-4xl tracking-tight mb-6">
          Share your booth code
        </h1>
        <div
          className="font-serif-display text-5xl sm:text-6xl tracking-[0.3em] text-[#1a1a2e] mb-7"
          data-testid="room-code-display"
        >
          {code}
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => copy(code, "Code")}
            className="pb-btn-secondary inline-flex items-center justify-center gap-2"
            data-testid="copy-code-btn"
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            Copy code
          </button>
          <button
            onClick={() => copy(shareUrl, "Link")}
            className="pb-btn-primary inline-flex items-center justify-center gap-2"
            data-testid="copy-link-btn"
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            Copy invite link
          </button>
        </div>

        <div className="mt-8 inline-flex items-center gap-2 text-sm text-[#1a1a2e]/60">
          <Loader2 size={14} className="animate-spin" />
          Waiting for them to join…
        </div>
      </div>

      <p className="mt-8 text-xs text-[#1a1a2e]/45 tracking-wide text-center max-w-md">
        Once they enter the code, you'll both step into the booth together.
      </p>
    </div>
  );
}
