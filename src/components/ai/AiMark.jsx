/** The assistant's own sign: a small house with a spark. */
export default function AiMark({ size = 26, className = "" }) {
  return (
    <svg viewBox="0 0 28 28" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M4.5 13.5L13 6l3 2.6M7 12v9.5h13V16" />
      <path d="M21.5 4.2c.5 2.9 1.4 3.8 4.3 4.3-2.9.5-3.8 1.4-4.3 4.3-.5-2.9-1.4-3.8-4.3-4.3 2.9-.5 3.8-1.4 4.3-4.3z" fill="currentColor" strokeWidth="1" />
    </svg>
  );
}
