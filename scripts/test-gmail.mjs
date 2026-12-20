/**
 * Check the Gmail login used for "Check Availability" — on your own computer,
 * without the website. Sends NOTHING unless you add a "to" address.
 *
 * Windows (cmd), in the project folder:
 *   set GMAIL_USER=your.new.address@gmail.com
 *   set GMAIL_APP_PASSWORD=abcdefghijklmnop
 *   node scripts/test-gmail.mjs
 * Optional: also send one test e-mail:
 *   node scripts/test-gmail.mjs someone@example.com
 *
 * Type the values only in your own cmd window — never in chat or in a file.
 */
import nodemailer from "nodemailer";

const unquote = (v) => String(v ?? "").trim().replace(/^(["'])([\s\S]*)\1$/, "$2").trim();
const user = unquote(process.env.GMAIL_USER).toLowerCase();
const pass = unquote(process.env.GMAIL_APP_PASSWORD).replace(/\s+/g, "");
const to = process.argv[2];

if (!user || !pass) {
  console.log("Set GMAIL_USER and GMAIL_APP_PASSWORD first (see the top of this file).");
  process.exit(1);
}
console.log(`Gmail: ${user}`);
console.log(`App password: ${pass.length} characters${pass.length === 16 ? " (correct length)" : " — should be 16!"}`);
if (/[^a-z]/i.test(pass)) console.log("Note: a Google App Password has only letters a–z; yours has other characters.");

const t = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
try {
  await t.verify();
  console.log("OK — Gmail accepted this address + app password.");
  if (to) {
    const info = await t.sendMail({ from: user, to, subject: "Test", text: "Test from the availability setup." });
    console.log("Test e-mail sent:", info.messageId);
  }
  console.log("Use exactly these two values in Vercel, then Redeploy.");
} catch (e) {
  console.log("FAILED:", e.code || "", e.responseCode || "", String(e.response || e.message).split("\n")[0]);
  if (e.responseCode === 535) {
    console.log("→ Gmail does not accept this pair. Create a NEW app password while signed in to exactly this Gmail,");
    console.log("  at https://myaccount.google.com/apppasswords (2-Step Verification must be on), and try again.");
  }
  process.exit(2);
}
