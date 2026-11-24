import { useState, useEffect, useRef, useCallback } from "react";
import { Images, X, ChevronLeft, ChevronRight, Expand } from "lucide-react";
import { imgUrl, imgLabel } from "../utils/media.js";

/**
 * Property gallery — swipeable auto-sliding carousel.
 * All photos in one slider: swipe on touch, arrows on desktop,
 * auto-advance every 3.5s (pauses after manual interaction / in lightbox).
 */
export default function PropertyGallery({ images = [], title }) {
  const [lightbox, setLightbox] = useState(false);
  const [index, setIndex] = useState(0);
  const touchX = useRef(null);
  const pauseRef = useRef(0); // timestamp until which autoplay is paused

  const count = images.length;

  const next = useCallback(() => setIndex((i) => (i + 1) % count), [count]);
  const prev = useCallback(() => setIndex((i) => (i - 1 + count) % count), [count]);

  const manual = (fn) => {
    pauseRef.current = Date.now() + 8000; // pause autoplay 8s after user acts
    fn();
  };

  // Auto-slide
  useEffect(() => {
    if (count < 2) return;
    const t = setInterval(() => {
      if (lightbox) return;
      if (Date.now() < pauseRef.current) return;
      if (document.hidden) return;
      setIndex((i) => (i + 1) % count);
    }, 3500);
    return () => clearInterval(t);
  }, [count, lightbox]);

  // Lightbox keys + scroll lock
  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e) => {
      if (e.key === "Escape") setLightbox(false);
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [lightbox, next, prev]);

  if (count === 0) return null;
  const cur = images[index];

  return (
    <>
      {/* Carousel */}
      <div
        className="group relative overflow-hidden rounded-2xl shadow-card"
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touchX.current == null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 40) manual(dx < 0 ? next : prev);
        }}
      >
        <div
          className="flex h-72 transition-transform duration-500 ease-out sm:h-96 lg:h-[520px]"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {images.map((src, i) => (
            <button
              key={i}
              onClick={() => setLightbox(true)}
              className="relative h-full w-full shrink-0 cursor-zoom-in"
              aria-label={`Open photo ${i + 1}`}
            >
              <img
                src={imgUrl(src)}
                alt={imgLabel(src) || `${title} ${i + 1}`}
                loading={i === 0 ? "eager" : "lazy"}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-charcoal/45 via-transparent to-transparent" />
            </button>
          ))}
        </div>

        {/* Label chip */}
        {imgLabel(cur) && (
          <span className="absolute bottom-4 left-4 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-charcoal backdrop-blur">
            {imgLabel(cur)}
          </span>
        )}

        {/* Counter + expand */}
        <span className="absolute right-4 top-4 flex items-center gap-2">
          <span className="rounded-full bg-charcoal/55 px-3 py-1.5 text-xs font-bold text-white backdrop-blur">
            {index + 1} / {count}
          </span>
          <button
            onClick={() => setLightbox(true)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-charcoal backdrop-blur transition hover:bg-gold hover:text-white"
            aria-label="View full screen"
          >
            <Expand className="h-4 w-4" />
          </button>
        </span>

        {/* Arrows */}
        {count > 1 && (
          <>
            <button
              onClick={() => manual(prev)}
              className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-charcoal shadow-soft backdrop-blur transition hover:bg-gold hover:text-white"
              aria-label="Previous photo"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              onClick={() => manual(next)}
              className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-charcoal shadow-soft backdrop-blur transition hover:bg-gold hover:text-white"
              aria-label="Next photo"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}

        {/* Dots */}
        {count > 1 && count <= 12 && (
          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-1.5">
            {images.map((_, i) => (
              <button
                key={i}
                onClick={() => manual(() => setIndex(i))}
                aria-label={`Go to photo ${i + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  i === index ? "w-5 bg-gold" : "w-1.5 bg-white/70 hover:bg-white"
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Thumbnail strip */}
      {count > 1 && (
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
          {images.map((src, i) => (
            <button
              key={i}
              onClick={() => manual(() => setIndex(i))}
              className={`relative shrink-0 overflow-hidden rounded-xl transition ${
                i === index ? "ring-2 ring-gold" : "opacity-70 hover:opacity-100"
              }`}
              aria-label={`Photo ${i + 1}`}
            >
              <img
                src={imgUrl(src)}
                alt=""
                loading="lazy"
                className="h-14 w-20 object-cover sm:h-16 sm:w-24"
              />
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between">
        <span className="text-sm text-charcoal/50">{count} photos</span>
        <button
          onClick={() => setLightbox(true)}
          className="flex items-center gap-2 rounded-full bg-charcoal px-4 py-2 text-sm font-medium text-white transition hover:bg-gold"
        >
          <Images className="h-4 w-4" />
          View All Photos
        </button>
      </div>

      {/* Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-charcoal/95 p-4"
          onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (touchX.current == null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) > 40) (dx < 0 ? next : prev)();
          }}
        >
          <button
            onClick={() => setLightbox(false)}
            className="absolute right-5 top-5 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-gold"
            aria-label="Close gallery"
          >
            <X className="h-5 w-5" />
          </button>

          <button
            onClick={prev}
            className="absolute left-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-gold sm:left-8"
            aria-label="Previous"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>

          <figure className="max-h-[85vh] max-w-5xl">
            <img
              src={imgUrl(images[index])}
              alt={imgLabel(images[index]) || `${title} ${index + 1}`}
              className="max-h-[85vh] w-full rounded-xl object-contain"
            />
            <figcaption className="mt-4 text-center text-sm text-white/70">
              {imgLabel(images[index]) && (
                <span className="mr-2 font-semibold text-gold">
                  {imgLabel(images[index])}
                </span>
              )}
              {index + 1} / {count}
            </figcaption>
          </figure>

          <button
            onClick={next}
            className="absolute right-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-gold sm:right-8"
            aria-label="Next"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </div>
      )}
    </>
  );
}
