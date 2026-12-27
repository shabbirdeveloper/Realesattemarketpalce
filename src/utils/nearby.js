/* Distances from a property's nearby places. No React here: the AI server uses it too. */

/** Shared helper: congress / promenade distance from a property's nearby places. */
export const nearbyDistance = (places, word) => {
  const hit = (places || []).find((n) =>
    `${n.type || ""} ${n.name || ""}`.toLowerCase().includes(word));
  return hit?.distance || null;
};

/** Approx. travel times to the Congress Center from a distance string ("1.5 km"). */
export const congressTravel = (dist) => {
  const km = parseFloat(String(dist || "").replace(",", "."));
  if (!km || Number.isNaN(km)) return null;
  return {
    drive: `\u2248${Math.max(1, Math.round(km * 2))} min`,
    walk: `\u2248${Math.max(1, Math.round(km * 12))} min`,
  };
};
