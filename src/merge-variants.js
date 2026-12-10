import { google } from "googleapis";
const DRY_RUN = process.env.DRY_RUN !== "false";
const START = "2026-11-01";
const END = "2026-11-22";
const MERGES = [
  { oldName: "Brazos Valley Youth String Chamber Orchestra, LLC", newName: "BVYSCO", match: (n) => n === "Brazos Valley Youth String Chamber Orchestra, LLC" },
  { oldName: "DPB Doc*", newName: "DBP Doc PLLC/Adoption and Beyond", match: (n) => n === "DPB Doc*" || n.startsWith("DPB Doc") },
  { oldName: "Feral Fitness 2", newName: "Feral Fitness 2 443-684-9050", match: (n) => n === "Feral Fitness 2" },
];
const RENAMES = [
  ["Comfort Keepers College Station", "Comfort Keepers BCS"],
  ["Foundation for the Advancement of Wound Care", "Foundation for the Advancement of Wound Care/ABWMS"],
  ["Tewar DBP and Consulting, Inc.", "Tewar DBP and Consulting Inc."],
];
const AMBIGUOUS = ["Chris Reyes", "Chris Rogers", "Grove", "The Grove", "Top Point", "TPT"];
function getSheetsClient() { const e = process.env.GOOGLE_SHEETS_CLIENT_EMAIL; const k = process.env.GOOGLE_SHEETS_PRIVATE_KEY?.replace(/\\n/g, "\n"); if (!e || !k) throw new Error("Missing Google Sheets credentials"); const auth = new google.auth.JWT({ email: e, key: k, scopes: ["https://www.googleapis.com/auth/spreadsheets"] }); return google.sheets({ version: "v4", auth }); }
function getSpreadsheetId() { const id = process.env.GOOGLE_SHEETS_SPREADSHEET_ID; if (!id) throw new Error("Missing GOOGLE_SHEETS_SPREADSHEET_ID"); return id; }
function colLetter(i) { let s = ""; i += 1; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
function isBlank(v) { return v === undefined || v === null || String(v).trim() === ""; }
function num(v) { if (isBlank(v)) return null; const n = Number(String(v).replace(/[$,]/g, "").replace(/%$/, "")); return Number.isFinite(n) ? n : null; }
function isBlankOrZero(v) { if (isBlank(v)) return true; const n = num(v); return n !== null && n === 0; }
function normDate(v) { const t = String(v || "").trim(); const m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[1] + "-" + m[2] + "-" + m[3]; const m2 = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m2) return m2[3] + "-" + m2[1].padStart(2, "0") + "-" + m2[2].padStart(2, "0"); const d = new Date(t); if (!isNaN(d)) return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); return t; }
function pad(row, n) { const r = [...(row || [])]; while (r.length < n) r.push(""); return r; }
async function getValues(sheets, spreadsheetId, range, render) { const res = await sheets.spreadsheets.values.get({ spreadsheetId, range, valueRenderOption: render || "FORMATTED_VALUE" }); return res.data.values || []; }
async function getDaily(sheets, spreadsheetId) { const out = []; for (let start = 1; start <= 60001; start += 12000) { const end = start + 11999; const chunk = await getValues(sheets, spreadsheetId, "'Daily Data'!A" + start + ":Z" + end); console.log("DAILY CHUNK " + start + "-" + end + " rows=" + chunk.length); chunk.forEach((r, i) => { out[start - 1 + i] = r; }); if (chunk.length < 12000) break; } return out; }
function mergeRows(oldRow, newRow, maxCol, ctx, conflicts) {
  const oldR = pad(oldRow, maxCol); const newR = pad(newRow, maxCol); const merged = [...newR]; merged[1] = ctx.newName;
  const dupGoogle = [0, 1, 2].every((k) => { const o = num(oldR[5 + k]); const n = num(newR[2 + k]); return o !== null && n !== null && Math.abs(o - n) < 0.005; }) && [0, 1, 2].some((k) => (num(oldR[5 + k]) || 0) !== 0);
  if (dupGoogle) ctx.droppedDuplicateGoogle++;
  const sBearing = !isBlank(newR[18]) ? newR : (!isBlank(oldR[18]) ? oldR : null);
  for (let i = 0; i < maxCol; i++) {
    if (i === 0 || i === 1) continue;
    const ov = oldR[i]; const nv = newR[i];
    if (i === 12) { merged[i] = sBearing ? sBearing[12] : (!isBlank(nv) ? nv : ov); continue; }
    if (i === 18) { merged[i] = !isBlank(nv) ? nv : ov; if (!isBlank(nv) && !isBlank(ov) && String(nv) !== String(ov)) conflicts.push({ ...ctx.base, col: "S", old: ov, new: nv, kept: merged[i] }); continue; }
    if (i >= 5 && i <= 7 && dupGoogle) { merged[i] = nv; continue; }
    const zeroBlank = i >= 2 && i <= 17;
    const newEmpty = zeroBlank ? isBlankOrZero(nv) : isBlank(nv);
    const oldEmpty = zeroBlank ? isBlankOrZero(ov) : isBlank(ov);
    if (newEmpty && !oldEmpty) { merged[i] = ov; continue; }
    if (!newEmpty && !oldEmpty && String(nv) !== String(ov)) { const on = num(ov); const nn = num(nv); if (on === null || nn === null || Math.abs(on - nn) >= 0.005) conflicts.push({ ...ctx.base, col: colLetter(i), old: ov, new: nv, kept: nv }); }
    merged[i] = nv;
  }
  return merged;
}
async function diagnose(sheets, spreadsheetId) {
  console.log("=== DIAGNOSTICS ===");
  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  console.log("SHEETS: " + (meta.data.sheets || []).map((s) => s.properties.title + "(gid=" + s.properties.sheetId + ")").join(" | "));
  const main = await getValues(sheets, spreadsheetId, "'MAIN OVERVIEW'!A1:AZ130");
  const mainF = await getValues(sheets, spreadsheetId, "'MAIN OVERVIEW'!A1:AZ130", "FORMULA");
  for (let i = 0; i < 7 && i < main.length; i++) console.log("MAINTOP R" + (i + 1) + " " + JSON.stringify((main[i] || []).slice(0, 16)));
  (main[48] || []).forEach((h, i) => { if (h) console.log("MAINHDR " + colLetter(i) + "=" + h); });
  const kw = ["Feral", "DBP", "DPB", "Tewar", "BVYSCO", "Brazos", "Comfort", "Foundation", "Cinnaholic", "Chris", "Grove", "Top Point", "TPT"];
  for (let i = 49; i < main.length; i++) {
    const r = pad(main[i], 52); if (!r[0]) continue;
    console.log("MAINROW R" + (i + 1) + " name=" + r[0] + " C=" + r[2] + " D=" + r[3] + " G=" + r[6] + " H=" + r[7] + " I=" + r[8] + " J=" + r[9] + " K=" + r[10] + " L=" + r[11] + " O=" + r[14] + " Y=" + r[24] + " Z=" + r[25] + " AF=" + r[31]);
    if (kw.some((k) => String(r[0]).includes(k))) { const fr = pad(mainF[i], 52); [2, 3, 4, 6, 7, 8, 11, 14, 24, 25, 31].forEach((c) => console.log("MAINFORM R" + (i + 1) + " " + colLetter(c) + "=" + String(fr[c] || "").slice(0, 400))); }
  }
  const audit = await getValues(sheets, spreadsheetId, "AUDIT!A1:J200");
  audit.forEach((r, i) => { if (r[0]) console.log("AUDITROW R" + (i + 1) + " " + JSON.stringify(r)); });
  const cs = await getValues(sheets, spreadsheetId, "'Client Source'!A1:F200");
  cs.forEach((r, i) => { if (i === 0 || kw.some((k) => String(r[0] || "").includes(k))) console.log("CLIENTSRC R" + (i + 1) + " " + JSON.stringify(r)); });
  console.log("CLIENTSRC total=" + cs.length);
  const cm = await getValues(sheets, spreadsheetId, "'Campaign Matching'!A1:C100");
  cm.forEach((r, i) => console.log("CAMPMATCH R" + (i + 1) + " " + JSON.stringify(r)));
}
async function main() {
  const sheets = getSheetsClient(); const spreadsheetId = getSpreadsheetId();
  console.log("MERGE VARIANTS mode=" + (DRY_RUN ? "DRY-RUN" : "APPLY") + " range=" + START + ".." + END);
  const rows = await getDaily(sheets, spreadsheetId);
  const header = rows[0] || []; const maxCol = Math.max(19, header.length);
  console.log("Daily header: " + JSON.stringify(header));
  const data = [];
  for (let i = 1; i < rows.length; i++) { if (!rows[i]) continue; const r = pad(rows[i], maxCol); const date = normDate(r[0]); const name = String(r[1] || "").trim(); if (!name) continue; data.push({ sheetRow: i + 1, date, name, values: r }); }
  const inRange = data.filter((d) => d.date >= START && d.date <= END);
  const perDay = {}; inRange.forEach((d) => { perDay[d.date] = (perDay[d.date] || 0) + 1; });
  console.log("PER-DAY BEFORE: " + JSON.stringify(perDay));
  const nov30 = data.filter((d) => d.date === "2026-11-30");
  console.log("NOV30 rows=" + nov30.length + " S-populated=" + nov30.filter((d) => !isBlank(d.values[18])).length + " MetaSum=" + nov30.reduce((s, d) => s + (num(d.values[2]) || 0), 0).toFixed(2) + " MetaNonZero=" + nov30.filter((d) => (num(d.values[2]) || 0) !== 0).length);
  const ambBefore = {}; AMBIGUOUS.forEach((a) => { ambBefore[a] = inRange.filter((d) => d.name.includes(a)).length; });
  console.log("AMBIGUOUS BEFORE: " + JSON.stringify(ambBefore));
  const conflicts = []; const updates = []; const deletions = []; const renameUpdates = []; const anomalies = []; const distinctOld = new Set();
  let mergesFound = 0; let droppedDup = 0;
  const dates = [...new Set(inRange.map((d) => d.date))].sort();
  for (const date of dates) {
    const day = inRange.filter((d) => d.date === date);
    for (const pair of MERGES) {
      const olds = day.filter((d) => pair.match(d.name)); const news = day.filter((d) => d.name === pair.newName);
      olds.forEach((o) => distinctOld.add(o.name));
      if (olds.length !== 1 || news.length !== 1) { anomalies.push(date + " " + pair.oldName + "->" + pair.newName + " olds=" + olds.length + " news=" + news.length + " oldNames=" + JSON.stringify(olds.map((o) => o.name))); continue; }
      mergesFound++;
      const ctx = { newName: pair.newName, droppedDuplicateGoogle: 0, base: { date, pair: pair.oldName + "->" + pair.newName, oldRow: olds[0].sheetRow, newRow: news[0].sheetRow } };
      const merged = mergeRows(olds[0].values, news[0].values, maxCol, ctx, conflicts);
      droppedDup += ctx.droppedDuplicateGoogle;
      if (ctx.droppedDuplicateGoogle) console.log("DROPPED-DUP-GOOGLE " + date + " " + pair.oldName + " oldFGH=" + [5, 6, 7].map((i) => olds[0].values[i]).join("/") + " newCDE=" + [2, 3, 4].map((i) => news[0].values[i]).join("/"));
      updates.push({ sheetRow: news[0].sheetRow, values: merged, date, pair: pair.oldName + "->" + pair.newName, changed: merged.some((v, i) => String(v ?? "") !== String(news[0].values[i] ?? "")) });
      deletions.push({ sheetRow: olds[0].sheetRow, date, name: olds[0].name });
    }
    for (const [oldN, newN] of RENAMES) { const hits = day.filter((d) => d.name === oldN); if (hits.length !== 1) anomalies.push(date + " RENAME " + oldN + " hits=" + hits.length); hits.forEach((h) => renameUpdates.push({ sheetRow: h.sheetRow, date, oldName: oldN, newName: newN })); }
  }
  console.log("DISTINCT OLD: " + JSON.stringify([...distinctOld]));
  console.log("ANOMALIES (" + anomalies.length + "): " + JSON.stringify(anomalies.slice(0, 60)));
  console.log("COUNTS merges=" + mergesFound + " deletions=" + deletions.length + " renames=" + renameUpdates.length + " changed=" + updates.filter((u) => u.changed).length + " droppedDupGoogle=" + droppedDup);
  console.log("CONFLICTS (" + conflicts.length + "):");
  conflicts.slice(0, 200).forEach((c) => console.log("CONFLICT " + JSON.stringify(c)));
  const f15 = updates.find((u) => u.date === "2026-11-15" && u.pair.startsWith("Feral"));
  if (f15) console.log("FERAL NOV15 PREVIEW C=" + f15.values[2] + " D=" + f15.values[3] + " E=" + f15.values[4] + " F=" + f15.values[5] + " G=" + f15.values[6] + " H=" + f15.values[7] + " R=" + f15.values[17] + " S=" + f15.values[18]);
  const bv = updates.filter((u) => u.pair.endsWith("BVYSCO"));
  console.log("BVYSCO PREVIEW I=" + bv.reduce((s, u) => s + (num(u.values[8]) || 0), 0).toFixed(2) + " J=" + bv.reduce((s, u) => s + (num(u.values[9]) || 0), 0).toFixed(2) + " K=" + bv.reduce((s, u) => s + (num(u.values[10]) || 0), 0).toFixed(2) + " L=" + bv.reduce((s, u) => s + (num(u.values[11]) || 0), 0).toFixed(2));
  await diagnose(sheets, spreadsheetId);
  const gateOk = mergesFound === 66 && deletions.length === 66 && renameUpdates.length === 66;
  console.log("GATE 66/66/66: " + (gateOk ? "PASS" : "FAIL"));
  if (DRY_RUN) { console.log("DRY-RUN complete. No writes."); return; }
  if (!gateOk) { console.error("APPLY BLOCKED gate failed"); process.exit(1); }
  const endCol = colLetter(maxCol - 1);
  await sheets.spreadsheets.values.batchUpdate({ spreadsheetId, requestBody: { valueInputOption: "USER_ENTERED", data: updates.map((u) => ({ range: "'Daily Data'!A" + u.sheetRow + ":" + endCol + u.sheetRow, values: [u.values] })) } });
  console.log("APPLIED merged updates: " + updates.length);
  await sheets.spreadsheets.values.batchUpdate({ spreadsheetId, requestBody: { valueInputOption: "USER_ENTERED", data: renameUpdates.map((r) => ({ range: "'Daily Data'!B" + r.sheetRow, values: [[r.newName]] })) } });
  console.log("APPLIED renames: " + renameUpdates.length);
  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const dd = (meta.data.sheets || []).find((s) => s.properties.title === "Daily Data");
  const sorted = [...deletions].sort((a, b) => b.sheetRow - a.sheetRow);
  await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: sorted.map((d) => ({ deleteDimension: { range: { sheetId: dd.properties.sheetId, dimension: "ROWS", startIndex: d.sheetRow - 1, endIndex: d.sheetRow } } })) } });
  console.log("APPLIED deletions bottom-up: " + sorted.length);
  const rows2 = await getDaily(sheets, spreadsheetId);
  const data2 = [];
  for (let i = 1; i < rows2.length; i++) { if (!rows2[i]) continue; const r = pad(rows2[i], maxCol); const name = String(r[1] || "").trim(); if (name) data2.push({ sheetRow: i + 1, date: normDate(r[0]), name, values: r }); }
  const in2 = data2.filter((d) => d.date >= START && d.date <= END);
  const per2 = {}; in2.forEach((d) => { per2[d.date] = (per2[d.date] || 0) + 1; });
  console.log("PER-DAY AFTER: " + JSON.stringify(per2));
  const cnt = (n) => in2.filter((d) => d.name === n).length;
  console.log("AFTER BVYSCO=" + cnt("BVYSCO") + " DBP=" + cnt("DBP Doc PLLC/Adoption and Beyond") + " Feral443=" + cnt("Feral Fitness 2 443-684-9050") + " ComfortBCS=" + cnt("Comfort Keepers BCS") + " FoundABWMS=" + cnt("Foundation for the Advancement of Wound Care/ABWMS") + " TewarInc=" + cnt("Tewar DBP and Consulting Inc."));
  console.log("AFTER OLD longBV=" + cnt("Brazos Valley Youth String Chamber Orchestra, LLC") + " Feral2=" + cnt("Feral Fitness 2") + " DPBprefix=" + in2.filter((d) => d.name.startsWith("DPB Doc")).length);
  const f15a = in2.find((d) => d.date === "2026-11-15" && d.name === "Feral Fitness 2 443-684-9050");
  console.log("FERAL NOV15 AFTER C=" + (f15a ? f15a.values[2] : "MISSING") + " F=" + (f15a ? f15a.values[5] : ""));
  const bva = in2.filter((d) => d.name === "BVYSCO");
  console.log("BVYSCO AFTER I=" + bva.reduce((s, u) => s + (num(u.values[8]) || 0), 0).toFixed(2) + " J=" + bva.reduce((s, u) => s + (num(u.values[9]) || 0), 0).toFixed(2));
  console.log("VERIFY all82=" + Object.values(per2).every((v) => v === 82) + " days=" + Object.keys(per2).length);
}
main().catch((e) => { console.error("FAILED: " + e.message); console.error(e.stack); process.exit(1); });
