import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";

/* "Selected" — properties ticked in the search list, kept in this browser
   until a share link is made. Max 50 (the link's limit). */

const KEY = "rb_selected_v1";
export const MAX_SELECTED = 50;
const listeners = new Set();

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, MAX_SELECTED) : [];
  } catch { return []; }
}
let current = read();

function write(next) {
  current = [...new Set(next)].slice(0, MAX_SELECTED);
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage blocked — keep in memory */ }
  listeners.forEach((f) => f(current));
}

export const getSelected = () => current;
export const addSelected = (ids) => write([...current, ...ids]);
export const removeSelected = (id) => write(current.filter((x) => x !== id));
export const clearSelected = () => write([]);

/** [ids] of the Selected list, live. */
export function useSelected() {
  const [ids, setIds] = useState(current);
  useEffect(() => {
    listeners.add(setIds);
    setIds(current);
    return () => listeners.delete(setIds);
  }, []);
  return ids;
}

/** One link for all these properties → full URL. */
export async function createSelectionLink(ids, title = "") {
  const { data, error } = await supabase.rpc("create_selection_link", {
    p_ids: ids,
    p_title: title || null,
    p_days: 90,
  });
  if (error) {
    const m = error.message || "";
    if (/create_selection_link|schema cache|function/i.test(m) && !/NOT_AUTHORIZED|NO_PROPERTIES|TOO_MANY/.test(m))
      throw new Error("Run supabase/schema_selection_fix25.sql in the Supabase SQL Editor first.");
    if (/NOT_AUTHORIZED/.test(m)) throw new Error("Only admins and approved agents can make share links.");
    if (/NO_PROPERTIES/.test(m)) throw new Error("None of these properties can be shared.");
    if (/TOO_MANY/.test(m)) throw new Error(`At most ${MAX_SELECTED} properties in one link.`);
    throw error;
  }
  return `${window.location.origin}/s/${data}`;
}
