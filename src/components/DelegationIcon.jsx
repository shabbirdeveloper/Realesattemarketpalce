/** The delegation icon: a lead person in a circle, linked to three people.
 *  Drawn in the text colour. bold = thicker lines, for small sizes (default); use bold={false} from about 40 px. */
export default function DelegationIcon({ className = "h-5 w-5", bold = true }) {
  const body = "M0 68C2 40 14 22 29 22S56 40 58 68C39 75 19 75 0 68Z";
  return (
    <svg viewBox="-6 24 290 312" className={className} fill="none" stroke="currentColor" strokeWidth={bold ? 17 : 10}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ fill: "none", strokeWidth: bold ? 17 : 10 }}>
      <circle cx="139" cy="98" r="61" />
      <circle cx="139" cy="85" r="19" />
      <path d="M108 148C111 124 122 108 139 108S167 124 170 148M84 138C61 147 50 164 49 188M139 160V214M194 138C217 147 228 164 229 188" />
      <circle cx="42" cy="222" r="20" /><path d={body} transform="translate(13 222)" />
      <circle cx="139" cy="252" r="20" /><path d={body} transform="translate(110 252)" />
      <circle cx="236" cy="222" r="20" /><path d={body} transform="translate(207 222)" />
    </svg>
  );
}
