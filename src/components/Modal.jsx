import { X } from 'lucide-react';

export default function Modal({ open, title, subtitle, onClose, children, maxWidth = 'max-w-lg' }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className={`w-full ${maxWidth} rounded-2xl bg-white shadow-2xl border border-[#CBD5E1] overflow-hidden`}>
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4 bg-[#1E3A8A] text-white">
          <div>
            <h3 className="text-lg font-bold leading-tight">{title}</h3>
            {subtitle && <p className="text-xs text-blue-100 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-blue-100 hover:bg-white/15 hover:text-white transition"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="max-h-[80vh] overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}
