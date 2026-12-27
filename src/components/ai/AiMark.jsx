/** The assistant's sign: the sparks people know from AI tools. */
export default function AiMark({ size = 26, className = "" }) {
  const star = (x, y, r) => { const k = r * 0.17; return `M${x} ${y - r}C${x + k} ${y - k * 1.6} ${x + k * 1.6} ${y - k} ${x + r} ${y}C${x + k * 1.6} ${y + k} ${x + k} ${y + k * 1.6} ${x} ${y + r}C${x - k} ${y + k * 1.6} ${x - k * 1.6} ${y + k} ${x - r} ${y}C${x - k * 1.6} ${y - k} ${x - k} ${y - k * 1.6} ${x} ${y - r}Z`; };
  return (
    <svg viewBox="0 0 28 28" width={size} height={size} fill="currentColor" aria-hidden="true" className={className}>
      <path d={star(11.5, 16, 10.5)} /><path d={star(22.5, 6, 5)} />
    </svg>
  );
}
