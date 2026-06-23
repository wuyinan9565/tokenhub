export default function StatusBadge({ label, status = 'muted' }) {
  return <span className={`status-badge status-${status}`}>{label}</span>;
}
