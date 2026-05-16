import { X, Download } from "lucide-react";

export default function PhotoStripModal({ dataUrl, onClose, onDownload }) {
  if (!dataUrl) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6"
      style={{ background: "rgba(26,26,46,0.55)", backdropFilter: "blur(8px)" }}
      data-testid="photo-strip-modal"
    >
      <div className="pb-glass rounded-3xl p-6 sm:p-8 max-w-md w-full relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/70 hover:bg-white flex items-center justify-center"
          data-testid="close-strip-btn"
          aria-label="Close"
        >
          <X size={18} />
        </button>
        <h3 className="font-serif-display text-2xl text-center mb-4">Your photo strip</h3>
        <div className="flex justify-center">
          <img
            src={dataUrl}
            alt="Photo strip"
            className="max-h-[60vh] rounded-xl shadow-xl"
            data-testid="photo-strip-preview"
          />
        </div>
        <button
          onClick={onDownload}
          className="pb-btn-primary w-full mt-6 inline-flex items-center justify-center gap-2"
          data-testid="download-strip-btn"
        >
          <Download size={18} /> Download as PNG
        </button>
      </div>
    </div>
  );
}
