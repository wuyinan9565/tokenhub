import StatusBadge from './StatusBadge.jsx';

export default function ProviderCard({ name, description, abbreviation, tone }) {
  return (
    <article className="provider-card">
      <div className={`provider-logo provider-${tone}`}>{abbreviation}</div>
      <div className="provider-copy">
        <div className="provider-title-row">
          <h3>{name}</h3>
          <StatusBadge label="未配置" status="muted" />
        </div>
        <p>{description}</p>
        <button className="text-button" type="button" disabled>后续接入</button>
      </div>
    </article>
  );
}
