import { useState } from "react";
import { Heart, Search, Download } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import PropertyCard from "../components/PropertyCard.jsx";
import AddToDelegationButton from "../components/AddToDelegationButton.jsx";
import PropertyCardSkeleton from "../components/PropertyCardSkeleton.jsx";
import Reveal from "../components/Reveal.jsx";
import { useProperties } from "../hooks/useProperties.js";
import { useSaved } from "../context/SavedContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { usePdfFormat } from "../components/PdfFormatPicker.jsx";
import { STAGE } from "../components/StageBadge.jsx";
import { useFullAccess } from "../components/AgentLock.jsx";
import Ic from "../components/v35/Ic.jsx";
import SwapSheet from "../components/v40/SwapSheet.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { holdFor, useMyBookings } from "../hooks/useMyBookings.js";
import { isFree } from "../utils/homes.js";
import { swapList } from "../utils/planNeed.js";

export default function WishlistPage() {
  const { properties, loading } = useProperties();
  const { saved, toggleSaved } = useSaved(), { full } = useFullAccess(), toast = useToast(), mine = useMyBookings(), [swap, setSwap] = useState(null);
  const gone = (p) => !isFree(p) && !holdFor(mine, p.id);
  const { role } = useAuth();
  const navigate = useNavigate();
  const [pdfBusy, setPdfBusy] = useState("");

  const wishlisted = properties.filter((p) => saved.includes(p.id));

  // All saved properties → one catalogue PDF (cover + one page each)
  const [pickFormat, pdfPicker] = usePdfFormat();
  const downloadOne = async (p) => {
    const fmt = await pickFormat(p.title);
    if (fmt) navigate(`/brochure/${p.slug}?download=1&format=${fmt}`);
  };
  const downloadAll = async () => {
    if (pdfBusy || wishlisted.length === 0) return;
    const format = await pickFormat(`My Wishlist · ${wishlisted.length} properties`);
    if (!format) return;
    setPdfBusy(`0/${wishlisted.length}`);
    try {
      const { downloadCatalogue } = await import("../utils/catalogPdf.js");
      await downloadCatalogue(wishlisted, {
        title: "My Wishlist",
        filename: "rebook-wishlist.pdf",
        format,
        isAdmin: role === "admin",
        onProgress: (d, n) => setPdfBusy(`${d}/${n}`),
      });
    } catch {
      alert("Could not create the PDF. Please try again.");
    } finally {
      setPdfBusy("");
    }
  };

  return (
    <>
      {pdfPicker}
      {swap && <SwapSheet old={swap} full={full} list={swapList(properties, swap, saved)} onClose={() => setSwap(null)} onPick={(p) => { toggleSaved(swap.id); toggleSaved(p.id); setSwap(null); toast.success(`Swapped for ${p.title}`); }} />}
      <section className="border-b border-charcoal/[0.06] bg-cloud">
        <div className="container-luxe py-14 text-center">
          <span className="eyebrow">Your Collection</span>
          <h1 className="mt-3 font-serif text-3xl font-semibold text-charcoal sm:text-4xl lg:text-5xl">
            Wishlist
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-charcoal/60">
            {wishlisted.length > 0
              ? `${wishlisted.length} saved ${
                  wishlisted.length === 1 ? "property" : "properties"
                }.`
              : "Properties you save will appear here."}
          </p>
          {wishlisted.length > 0 && (
            <button
              type="button"
              onClick={downloadAll}
              disabled={!!pdfBusy}
              className="btn mt-6 bg-red-500 px-7 py-3 text-white shadow-soft hover:bg-red-600 disabled:opacity-70"
            >
              <Download className="h-4 w-4" />
              {pdfBusy
                ? `Creating PDF… ${pdfBusy}`
                : wishlisted.length === 1
                ? "Download as PDF"
                : `Download all ${wishlisted.length} as one PDF`}
            </button>
          )}
        </div>
      </section>

      <section className="container-luxe py-12">
        {loading ? (
          <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <PropertyCardSkeleton key={i} />
            ))}
          </div>
        ) : wishlisted.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-charcoal/15 bg-cloud px-6 py-20 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gold/10 text-gold">
              <Heart className="h-8 w-8" />
            </span>
            <h3 className="mt-6 text-xl font-semibold text-charcoal">
              No saved properties yet
            </h3>
            <p className="mt-2 max-w-md text-sm text-charcoal/60">
              Tap the heart icon on any property to save it to your wishlist.
            </p>
            <Link to="/listings" className="btn-primary mt-6">
              <Search className="h-4 w-4" />
              Browse Listings
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {wishlisted.map((p, i) => (
              <Reveal key={p.id} delay={(i % 3) * 80}>
                {gone(p) && <div className="v35"><div className="gonebar mb-3 !mt-0"><span>{STAGE[p.stage]?.label || "Taken"}, not available</span><button type="button" className="vbtn gold" onClick={() => setSwap(p)}><Ic n="swap" />Swap</button></div></div>}
                <div className={gone(p) ? "opacity-[.34] saturate-[.25]" : ""}><PropertyCard property={p} /></div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <AddToDelegationButton property={p} variant="button"
                    className="w-full justify-center whitespace-nowrap px-3 text-sm" />
                  {/* full magazine brochure of this one property */}
                  <button
                    type="button"
                    onClick={() => downloadOne(p)}
                    className={`btn w-full justify-center bg-red-500 px-3 text-sm text-white hover:bg-red-600 ${role === "vendor" ? "col-span-2" : ""}`}
                  >
                    <Download className="h-4 w-4" /> PDF
                  </button>
                </div>
              </Reveal>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
