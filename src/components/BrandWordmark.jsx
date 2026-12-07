export default function BrandWordmark({ variant = 'sidebar' }) {
  if (variant === 'header') {
    return (
      <div className="ws-wordmark-enter min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display text-base sm:text-lg font-semibold tracking-tight text-ink truncate">
            Workplace
          </span>
          <span className="ws-keycap-360 px-1.5 py-0.5 text-xs ws-mono-num font-semibold shrink-0">
            360
          </span>
          <span className="hidden sm:inline font-display text-sm font-medium text-muted truncate">
            Executive Portal
          </span>
        </div>
        <div className="text-xs text-muted truncate">Student Welfare Association</div>
      </div>
    );
  }

  if (variant === 'login') {
    return (
      <div className="ws-wordmark-enter min-w-0">
        <div className="flex items-center gap-2.5">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-graphite-ink">
            Workplace
          </h1>
          <span className="ws-keycap-360 px-2.5 py-1 text-sm ws-mono-num font-semibold shrink-0">
            360
          </span>
        </div>
        <p className="text-xs text-graphite-muted mt-1.5">
          Student Welfare Association digital team admin portal
        </p>
      </div>
    );
  }

  return (
    <div className="ws-wordmark-enter min-w-0">
      <div className="flex items-center gap-2">
        <span className="font-display text-lg font-semibold tracking-tight text-graphite-ink truncate">
          Workplace
        </span>
        <span className="ws-keycap-360 px-2 py-0.5 text-xs ws-mono-num font-semibold shrink-0">
          360
        </span>
      </div>
      <div className="text-xs text-graphite-muted truncate mt-1">
        Student Welfare Association
      </div>
    </div>
  );
}
