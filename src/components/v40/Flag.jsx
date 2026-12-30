import { useState } from "react";
import { flagUrl } from "../../config/countries.js";

/** Flag of the delegation, or its first letters (also when the flag cannot be loaded). */
export function Flag({ d }) {
  const url = flagUrl(d.country), [bad, setBad] = useState("");
  return url && bad !== url ? <img className="dflag" src={url} alt="" onError={() => setBad(url)} /> : <span className="dflag">{(d.name || "D").trim().slice(0, 2).toUpperCase()}</span>;
}
