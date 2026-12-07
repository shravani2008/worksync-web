import { X } from 'lucide-react';

export default function Modal({ open, title, subtitle, onClose, children, maxWidth = 'max-w-lg' }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[400] flex items-center justify-center bg-graphite/55 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className={`w-full ${maxWidth} ws-cut shadow-card overflow-hidden`}>
        <div className="flex items-start justify-between gap-4 border-b border-graphite-2 px-6 py-4 ws-graphite">
          <div className="min-w-0">
            <h3 className="font-display text-lg font-semibold text-graphite-ink leading-tight">
              {title}
            </h3>
            {subtitle && <p className="text-xs text-graphite-muted mt-1">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-input p-1.5 text-graphite-muted hover:bg-graphite-2 hover:text-graphite-ink transition-colors duration-150 shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <div className="max-h-[80vh] overflow-y-auto bg-key-face p-6">{children}</div>
      </div>
    </div>
  );
}
