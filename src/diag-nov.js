import { google } from "googleapis";
function client() { const e = process.env.GOOGLE_SHEETS_CLIENT_EMAIL; const k = process.env.GOOGLE_SHEETS_PRIVATE_KEY?.replace(/\\n/g, "\n"); const auth = new google.auth.JWT({ email: e, key: k, scopes: ["https://www.googleapis.com/auth/spreadsheets"] }); return google.sheets({ version: "v4", auth }); }
const SID = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
async function gv(s, range, render) { const r = await s.spreadsheets.values.get({ spreadsheetId: SID, range, valueRenderOption: render || "FORMATTED_VALUE" }); return r.data.values || []; }
function cl(i) { let s = ""; i += 1; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
function nd(v) { const t = String(v || "").trim(); const m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0]; const m2 = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m2) return m2[3] + "-" + m2[1].padStart(2, "0") + "-" + m2[2].padStart(2, "0"); return t; }
function num(v) { const n = Number(String(v || "").replace(/[$,]/g, "")); return Number.isFinite(n) ? n : 0; }
async function main() {
  const s = client();
  const out = [];
  for (let start = 24001; start <= 36001; start += 12000) { const c = await gv(s, "'Daily Data'!A" + start + ":Z" + (start + 11999)); c.forEach((r, i) => { out[start - 1 + i] = r; }); if (c.length < 12000) break; }
  const data = [];
  for (let i = 24000; i < out.length; i++) { if (!out[i]) continue; const r = out[i]; const name = String(r[1] || "").trim(); if (!name) continue; data.push({ row: i + 1, date: nd(r[0]), name, v: r }); }
  const nov = data.filter((d) => d.date >= "2026-11-01" && d.date <= "2026-11-30");
  const days = [...new Set(nov.map((d) => d.date))].sort();
  days.forEach((dt) => { const day = nov.filter((d) => d.date === dt); const names = new Set(day.map((d) => d.name)); console.log("DAY " + dt + " rows=" + day.length + " distinctNames=" + names.size); });
  const n15 = nov.filter((d) => d.date === "2026-11-15");
  console.log("NOV15 NAMES: " + JSON.stringify([...new Set(n15.map((d) => d.name))].sort()));
  const dup = {}; n15.forEach((d) => { dup[d.name] = (dup[d.name] || 0) + 1; });
  console.log("NOV15 DUPS: " + JSON.stringify(Object.entries(dup).filter((x) => x[1] > 1)));
  const show = (label, d) => console.log(label + " row=" + d.row + " date=" + d.date + " name=" + JSON.stringify(d.name) + " C=" + (d.v[2] || "") + " D=" + (d.v[3] || "") + " E=" + (d.v[4] || "") + " F=" + (d.v[5] || "") + " G=" + (d.v[6] || "") + " H=" + (d.v[7] || "") + " I=" + (d.v[8] || "") + " J=" + (d.v[9] || "") + " K=" + (d.v[10] || "") + " L=" + (d.v[11] || "") + " M=" + (d.v[12] || "") + " N=" + (d.v[13] || "") + " O=" + (d.v[14] || "") + " P=" + (d.v[15] || "") + " Q=" + (d.v[16] || "") + " R=" + (d.v[17] || "") + " S=" + (d.v[18] || ""));
  nov.filter((d) => d.date === "2026-11-15" && d.name.includes("Feral")).forEach((d) => show("FERAL15", d));
  nov.filter((d) => d.name.includes("Feral") && (num(d.v[2]) !== 0 || num(d.v[5]) !== 0)).slice(0, 40).forEach((d) => show("FERALNZ", d));
  nov.filter((d) => (d.name.includes("Brazos") || d.name.includes("BVYSCO")) && (num(d.v[8]) !== 0 || num(d.v[9]) !== 0 || num(d.v[10]) !== 0 || num(d.v[11]) !== 0 || String(d.v[18] || "").trim() !== "")).forEach((d) => show("BVNZ", d));
  nov.filter((d) => d.date === "2026-11-01" && (d.name.includes("Brazos") || d.name.includes("BVYSCO") || d.name.includes("DPB") || d.name.includes("DBP"))).forEach((d) => show("PAIRNOV1", d));
  nov.filter((d) => d.date === "2026-11-22" && (d.name.includes("Brazos") || d.name.includes("BVYSCO") || d.name.includes("DPB") || d.name.includes("DBP") || d.name.includes("Feral"))).forEach((d) => show("PAIRNOV22", d));
  nov.filter((d) => d.date === "2026-11-30" && (d.name.includes("Brazos") || d.name.includes("BVYSCO") || d.name.includes("Feral"))).forEach((d) => show("NOV30X", d));
  const main = await gv(s, "'MAIN OVERVIEW'!A1:AZ130");
  const mainF = await gv(s, "'MAIN OVERVIEW'!A1:AZ130", "FORMULA");
  console.log("MAINHDR49: " + (main[48] || []).map((h, i) => cl(i) + "=" + h).join(" | "));
  [49, 50, 65, 66, 69, 70, 71].forEach((ri) => { const r = main[ri] || []; const f = mainF[ri] || []; console.log("MAINAC R" + (ri + 1) + " name=" + (r[0] || "") + " AC=" + (r[28] || "") + " AD=" + (r[29] || "") + " AE=" + (r[30] || "") + " AF=" + (r[31] || "") + " AG=" + (r[32] || "")); console.log("MAINACF R" + (ri + 1) + " AC=" + String(f[28] || "").slice(0, 300) + " AD=" + String(f[29] || "").slice(0, 300) + " AE=" + String(f[30] || "").slice(0, 500)); });
  console.log("MAINTOPF R6: " + JSON.stringify((mainF[5] || []).slice(0, 16)));
  console.log("MAINTOPF R3: " + JSON.stringify((mainF[2] || []).slice(0, 16)));
  const full = (ri, ci, label) => { const f = String((mainF[ri] || [])[ci] || ""); for (let p = 0; p < f.length; p += 350) console.log(label + " part" + (p / 350) + ": " + f.slice(p, p + 350)); };
  full(71, 11, "FERAL_L");
  full(71, 14, "FERAL_O");
  full(66, 2, "BVYSCO_C");
  full(70, 2, "DBP_C");
  const meta = await s.spreadsheets.get({ spreadsheetId: SID });
  const mo = (meta.data.sheets || []).find((x) => x.properties.title === "MAIN OVERVIEW");
  console.log("MAIN dims: " + JSON.stringify(mo.properties.gridProperties));
  const cd = await gv(s, "'CLIENT DASHBOARD'!A1:Z60", "FORMULA");
  cd.forEach((r, i) => { (r || []).forEach((c, ci) => { if (/TW Balance|Balance Invoice/i.test(String(c || ""))) console.log("CDTWB R" + (i + 1) + " " + cl(ci) + "=" + c + " next=" + String(r[ci + 1] || "").slice(0, 200)); }); });
}
main().catch((e) => { console.error("FAILED " + e.message); process.exit(1); });
