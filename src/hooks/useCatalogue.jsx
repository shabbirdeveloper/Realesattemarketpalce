import { useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { usePdfFormat } from "../components/PdfFormatPicker.jsx";

/** One PDF of several properties: asks for the format, shows the progress. */
export function useCatalogue() {
  const { role } = useAuth();
  const [busy, setBusy] = useState("");
  const [pick, ui] = usePdfFormat();
  const make = async (list, label, file) => {
    if (busy || !list.length) return false;
    const format = await pick(`${list.length} ${list.length === 1 ? "property" : "properties"} · ${label}`);
    if (!format) return false;
    setBusy(`0/${list.length}`);
    try {
      const { downloadCatalogue } = await import("../utils/catalogPdf.js");
      await downloadCatalogue(list, {
        title: label,
        filename: `rebook-${String(file || label).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "catalogue"}.pdf`,
        format,
        isAdmin: role === "admin",
        onProgress: (d, n) => setBusy(`${d}/${n}`),
      });
      return true;
    } catch (e) {
      console.error(e);
      alert("Could not create the PDF. Please try again.");
      return false;
    } finally {
      setBusy("");
    }
  };
  return { make, busy, ui };
}
