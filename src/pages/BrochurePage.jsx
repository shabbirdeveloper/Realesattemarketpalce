import { useEffect, useRef, useState } from "react";
import { useParams, Link, useSearchParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { imgUrl } from "../utils/media.js";
import { useProperty } from "../hooks/useProperties.js";
import { useAuth } from "../context/AuthContext.jsx";
import AgentLock, { useFullAccess } from "../components/AgentLock.jsx";

/**
 * Property brochure — downloads the magazine-style PDF
 * (design: src/utils/brochurePdf.js, same as every other PDF on the site).
 * Opened with ?download=1 → downloads straight away, then goes back.
 */
export default function BrochurePage() {
  const { role, loading: authLoading } = useAuth();
  const { slug } = useParams();
  const { property, loading, complete } = useProperty(slug);
  const { full } = useFullAccess(); // admin or approved agent
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const started = useRef(false);

  const urlFormat = params.get("format") === "portrait" ? "portrait" : "landscape";

  async function downloadPdf(format = urlFormat) {
    if (busy || !property) return false;
    setBusy(format);
    try {
      const { downloadBrochure } = await import("../utils/brochurePdf.js");
      await downloadBrochure(property, {
        isAdmin: role === "admin",
        showPrice: false,
        format,
        onProgress: (d, n) => setProgress(`${d} / ${n}`),
      });
      return true;
    } catch (e) {
      console.error(e);
      alert("Could not create the PDF. Please try again.");
      return false;
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  useEffect(() => {
    if (!property || !complete || !full || started.current || params.get("download") !== "1") return;
    const t = setTimeout(async () => {
      started.current = true;
      const ok = await downloadPdf(urlFormat);
      if (ok) navigate(`/property/${property.slug}`, { replace: true });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [property, full, complete]);

  if (loading || authLoading || !complete)
    return <div className="p-10 text-center text-charcoal/50">Preparing brochure…</div>;

  if (!property)
    return (
      <div className="p-10 text-center">
        <p className="text-charcoal/60">Property not found.</p>
        <Link to="/listings" className="btn-gold mt-6">Back to Listings</Link>
      </div>
    );

  if (!full)
    return (
      <div className="mx-auto max-w-xl p-8">
        <AgentLock title="Brochures are available to registered agents" />
      </div>
    );

  const cover = property.gallery?.[0];
  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-[#2e2e2e] px-5 py-12">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-[#1b1b1b] text-white shadow-lift">
        {cover && (
          <div className="relative aspect-[1.414] w-full">
            <img src={imgUrl(cover, 1200)} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
            <div className="absolute bottom-5 left-6 right-6">
              <p className="text-[11px] font-medium tracking-[0.3em] text-[#d8d1c4]">WEF DAVOS 2027</p>
              <p className="mt-1 font-serif text-3xl font-bold leading-tight">{property.title}</p>
              <p className="text-lg italic text-[#eee8dd]">{property.location}</p>
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <Link to={`/property/${property.slug}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-white/70 hover:text-gold">
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>
          <div className="flex gap-2">
            {[["landscape", "Landscape"], ["portrait", "Portrait (mobile)"]].map(([f, label]) => (
              <button key={f} onClick={() => downloadPdf(f)} disabled={!!busy}
                className={f === "landscape" ? "btn-gold" : "btn border border-white/30 text-white hover:border-gold hover:text-gold"}>
                {busy === f ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                {busy === f ? `Creating… ${progress}` : label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
