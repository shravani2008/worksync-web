import { CheckCircle2, Clock, AlertTriangle, XCircle } from 'lucide-react';

const STATUS_META = {
  ACTIVE: { label: 'Active', icon: CheckCircle2, tone: 'text-success border-rule bg-key-face' },
  COMPLETED: { label: 'Completed', icon: CheckCircle2, tone: 'text-accent border-rule bg-accent-wash' },
  APPROVED: { label: 'Approved', icon: CheckCircle2, tone: 'text-accent border-rule bg-accent-wash' },
  PAID: { label: 'Paid', icon: CheckCircle2, tone: 'text-success border-rule bg-key-face' },
  CHECKED_IN: { label: 'Checked in', icon: Clock, tone: 'text-accent border-rule bg-accent-wash' },
  PENDING: { label: 'Pending', icon: Clock, tone: 'text-ink-2 border-rule-2 bg-paper-2' },
  PENDING_APPROVAL: { label: 'Pending approval', icon: Clock, tone: 'text-ink-2 border-rule-2 bg-paper-2' },
  PENDING_ADMIN_REVIEW: { label: 'Admin review required', icon: AlertTriangle, tone: 'text-error border-error bg-key-face' },
  SUSPENDED: { label: 'Suspended', icon: AlertTriangle, tone: 'text-ink-2 border-rule-2 bg-paper-2' },
  INACTIVE: { label: 'Inactive', icon: XCircle, tone: 'text-muted border-rule bg-paper-2' },
  INCOMPLETE: { label: 'Incomplete', icon: AlertTriangle, tone: 'text-error border-error bg-key-face' },
  REJECTED: { label: 'Rejected', icon: XCircle, tone: 'text-error border-error bg-key-face' },
  REVOKED: { label: 'Revoked', icon: XCircle, tone: 'text-error border-error bg-key-face' },
  EXPIRED: { label: 'Expired', icon: Clock, tone: 'text-muted border-rule bg-paper-2' },
  CANCELLED: { label: 'Cancelled', icon: XCircle, tone: 'text-muted border-rule bg-paper-2' },
  UNPAID: { label: 'Unpaid', icon: Clock, tone: 'text-ink-2 border-rule-2 bg-paper-2' },
  EMERGENCY: { label: 'Emergency', icon: AlertTriangle, tone: 'text-error border-error bg-key-face' },
};

export default function StatusBadge({ status, label }) {
  const key = String(status || 'UNKNOWN').toUpperCase();
  const meta = STATUS_META[key] || {
    label: label || key.toLowerCase().replaceAll('_', ' '),
    icon: Clock,
    tone: 'text-ink-2 border-rule bg-paper-2',
  };
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-input border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.tone}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label || meta.label}</span>
    </span>
  );
}
