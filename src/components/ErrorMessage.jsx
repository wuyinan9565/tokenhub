export default function ErrorMessage({ title = '暂时无法加载', message }) {
  return (
    <div className="error-message" role="alert">
      <strong>{title}</strong>
      <span>{message}</span>
    </div>
  );
}
