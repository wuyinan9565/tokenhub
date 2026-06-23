export default function BudgetCard({ title, amount, used, color = 'blue' }) {
  return (
    <article className="budget-card">
      <div className="budget-copy">
        <span>{title}</span>
        <strong>{amount}</strong>
        <small>当前使用 {used}%</small>
      </div>
      <div className={`budget-gauge gauge-${color}`} aria-label={`已使用 ${used}%`}>
        <span style={{ height: `${Math.max(used, 7)}%` }} />
        <i>{used}%</i>
      </div>
    </article>
  );
}
