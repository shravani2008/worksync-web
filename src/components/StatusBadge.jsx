const STATUS_STYLES = {
  ACTIVE: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
  COMPLETED: 'bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE]',
  APPROVED: 'bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE]',
  PAID: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
  CHECKED_IN: 'bg-[#CCFBF1] text-[#0F766E] border-[#99F6E4]',
  PENDING: 'bg-[#FEF08A] text-[#B45309] border-[#FDE047]',
  PENDING_APPROVAL: 'bg-[#FEF08A] text-[#A16207] border-[#FDE047]',
  PENDING_ADMIN_REVIEW: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
  SUSPENDED: 'bg-[#FEF08A] text-[#A16207] border-[#FDE047]',
  INACTIVE: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
  INCOMPLETE: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
  REJECTED: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
  REVOKED: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
  EXPIRED: 'bg-[#E2E8F0] text-[#475569] border-[#CBD5E1]',
  CANCELLED: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
  UNPAID: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
  EMERGENCY: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
};

export default function StatusBadge({ status, label }) {
  const key = String(status || 'UNKNOWN').toUpperCase();
  const cls = STATUS_STYLES[key] || 'bg-[#E2E8F0] text-[#334155] border-[#CBD5E1]';
  const text = label || key.replaceAll('_', ' ');
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold border ${cls}`}>
      {text}
    </span>
  );
}
