import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Build guard: the frontend may only ship the PUBLIC anon key.
 * If a service_role / secret ("master") key is set as VITE_SUPABASE_ANON_KEY
 * (locally or in Vercel), the build FAILS so it can never be deployed.
 */
function assertNoMasterKey(env) {
  const key = env.VITE_SUPABASE_ANON_KEY || "";
  if (key.startsWith("sb_secret_")) throw new Error("VITE_SUPABASE_ANON_KEY is a SECRET key. Use the anon/publishable key.");
  try {
    const payload = JSON.parse(Buffer.from(key.split(".")[1] || "", "base64url").toString("utf8"));
    if (payload.role === "service_role") {
      throw new Error("VITE_SUPABASE_ANON_KEY is the service_role (master) key! Use the anon public key instead.");
    }
  } catch (e) {
    if (String(e.message).includes("service_role")) throw e;
  }
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  assertNoMasterKey({ ...loadEnv(mode, process.cwd(), ""), ...process.env });
  return { plugins: [react()] };
});
