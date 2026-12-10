import { google } from "googleapis";
const DRY_RUN = process.env.DRY_RUN !== "false";
const TARGETS = { payments: 389599.89, balance: 60634.91, profit: 235619.95 };
function client() { const e = process.env.GOOGLE_SHEETS_CLIENT_EMAIL; const k = process.env.GOOGLE_SHEETS_PRIVATE_KEY?.replace(/\\n/g, "\n"); const auth = new google.auth.JWT({ email: e, key: k, scopes: ["https://www.googleapis.com/auth/spreadsheets"] }); return google.sheets({ version: "v4", auth }); }
const SID = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
async function gv(s, range, render) { const r = await s.spreadsheets.values.get({ spreadsheetId: SID, range, valueRenderOption: render || "FORMATTED_VALUE" }); return r.data.values || []; }
function cl(i) { let s = ""; i += 1; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
function num(v) { const n = Number(String(v ?? "").replace(/[$,]/g, "")); return Number.isFinite(n) ? n : 0; }
function pad(r, n) { const x = [...(r || [])]; while (x.length < n) x.push(""); return x; }
function norm(n) { return String(n || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
const ALIAS = {
  "Brazos Valley AC Services & Repair": "Brazos Valley AC Services & Repair (BVAC)",
  "Night Owl Technologies": "Night Owl",
  "Comfort Keepers BCS": "Comfort Keepers College Station",
  "Tewar DBP and Consulting, Inc.": "Tewar DBP and Consulting",
  "Tewar DBP and Consulting Inc.": "Tewar DBP and Consulting",
  "Foundation for the Advancement of Wound Care": "Foundation for the Advancement of Wound Care/ABWMS",
  "Law Office of Randy Michel, PLLC": "Law Office Randy Michel",
  "Law Office of Randy Michel PLLC": "Law Office Randy Michel",
  "First United Methodist Church - College Station": "First United Methodist Church",
  "First United Methodist Church College Station": "First United Methodist Church",
  "Texas A&M Innovation": "Texas A&M Innovation Center",
  "ACCWS": "Aggie Catholic Ctr Woman's Soc (ACCWS)",
  "ASBCS": "Aggie Students for Brain Cancer (ASBCS)",
};
function matchAudit(mainName, audit) {
  if (ALIAS[mainName]) { const a = audit.find((x) => x.name === ALIAS[mainName]); if (a) return { audit: a, via: "alias" }; }
  let a = audit.find((x) => x.name === mainName); if (a) return { audit: a, via: "exact" };
  const mn = norm(mainName);
  a = audit.find((x) => norm(x.name) === mn); if (a) return { audit: a, via: "normalized" };
  a = audit.find((x) => norm(x.name).startsWith(mn) || mn.startsWith(norm(x.name))); if (a) return { audit: a, via: "prefix" };
  const toks = ["accws", "bvac", "asbcs", "bfsn", "bni", "sds"];
  for (const t of toks) { if (mn === t || mn.includes(t)) { a = audit.find((x) => norm(x.name).includes(t)); if (a) return { audit: a, via: "token-" + t }; } }
  return null;
}
function auditIdx(col, auditName) { const esc = auditName.replace(/"/g, '""'); return "IFERROR(INDEX(AUDIT!$" + col + "$5:$" + col + "$67,MATCH(\"" + esc + "\",AUDIT!$A$5:$A$67,0)),0)"; }
function guard(oldFormula, auditExpr) { const old = String(oldFormula || "").startsWith("=") ? String(oldFormula).slice(1) : (String(oldFormula || "") === "" ? "0" : String(oldFormula)); if (String(oldFormula).includes("AUDIT!$")) return oldFormula; return "=IF(AND($F$3=\"All Months\",$I$3=2026)," + auditExpr + "," + old + ")"; }
function feralOFix(o) {
  if (!o || o.includes("443-684-9050")) return null;
  const m = o.match(/SUMIFS\(([^()]*"Feral Fitness 1"[^()]*)\)/);
  if (!m) { console.log("FERALO WARN no SUMIFS Feral1 found in: " + o.slice(0, 400)); return null; }
  const idx = o.indexOf(m[0]);
  const prefix = o.slice(0, idx);
  const args = m[1];
  const a2 = args.replace('"Feral Fitness 1"', '"Feral Fitness 2 443-684-9050"');
  const a3 = args.replace('"Feral Fitness 1"', '"Feral Fitness  2 443-684-9050"');
  const suffix = o.slice(idx + m[0].length);
  const nf = prefix + "SUMIFS(" + args + ")+SUMIFS(" + a2 + ")+SUMIFS(" + a3 + ")" + suffix;
  console.log("FERALO old=" + o.slice(0, 250));
  console.log("FERALO new=" + nf.slice(0, 400));
  return nf;
}
async function main() {
  const s = client();
  console.log("ALIGN AUDIT mode=" + (DRY_RUN ? "DRY-RUN" : "APPLY"));
  const auditRows = await gv(s, "AUDIT!A1:J80");
  const audit = [];
  for (let i = 4; i <= 66 && i < auditRows.length; i++) { const r = pad(auditRows[i], 10); if (!r[0]) continue; audit.push({ row: i + 1, name: String(r[0]).trim(), payments: num(r[2]), billable: num(r[3]), cost: num(r[4]), expenses: num(r[5]), balance: num(r[6]), profit: num(r[7]), twBal: r[8] }); }
  console.log("AUDIT clients=" + audit.length);
  const tot = audit.reduce((t, a) => ({ payments: t.payments + a.payments, billable: t.billable + a.billable, cost: t.cost + a.cost, expenses: t.expenses + a.expenses, balance: t.balance + a.balance, profit: t.profit + a.profit }), { payments: 0, billable: 0, cost: 0, expenses: 0, balance: 0, profit: 0 });
  console.log("AUDIT SUMS payments=" + tot.payments.toFixed(2) + " billable=" + tot.billable.toFixed(2) + " cost=" + tot.cost.toFixed(2) + " expenses=" + tot.expenses.toFixed(2) + " balance=" + tot.balance.toFixed(2) + " profit=" + tot.profit.toFixed(2));
  console.log("TARGET DIFF payments=" + (tot.payments - TARGETS.payments).toFixed(2) + " balance=" + (tot.balance - TARGETS.balance).toFixed(2) + " profit=" + (tot.profit - TARGETS.profit).toFixed(2));
  const main = await gv(s, "'MAIN OVERVIEW'!A1:AZ160");
  const mainF = await gv(s, "'MAIN OVERVIEW'!A1:AZ160", "FORMULA");
  const clients = [];
  for (let i = 49; i < main.length; i++) { const r = pad(main[i], 52); const name = String(r[0] || "").trim(); if (!name) continue; clients.push({ row: i + 1, name, C: num(r[2]), D: num(r[3]), AE: num(r[30]), I: num(r[8]), formulas: pad(mainF[i], 52) }); }
  console.log("MAIN client rows=" + clients.length + " first=" + clients[0].row + " last=" + clients[clients.length - 1].row);
  const byAudit = new Map();
  clients.forEach((c) => { const m = matchAudit(c.name, audit); c.match = m; if (m) { if (!byAudit.has(m.audit.name)) byAudit.set(m.audit.name, []); byAudit.get(m.audit.name).push(c); } });
  byAudit.forEach((list, an) => { const a = audit.find((x) => x.name === an); list.sort((x, y) => Math.abs(x.C - a.billable) - Math.abs(y.C - a.billable) || x.row - y.row); list.forEach((c, idx) => { c.primary = idx === 0; }); });
  const matchedAuditNames = new Set(byAudit.keys());
  const unmatchedAudit = audit.filter((a) => !matchedAuditNames.has(a.name));
  console.log("MAPPING matchedAudit=" + matchedAuditNames.size + " unmatchedAudit=" + unmatchedAudit.length);
  unmatchedAudit.forEach((a) => console.log("UNMATCHED-AUDIT " + a.name + " payments=" + a.payments + " billable=" + a.billable + " cost=" + a.cost + " expenses=" + a.expenses));
  clients.forEach((c) => console.log("MAP R" + c.row + " " + c.name + " -> " + (c.match ? c.match.audit.name + " via=" + c.match.via + " primary=" + !!c.primary : "NONE")));
  let varCount = 0; let smallCount = 0;
  clients.filter((c) => c.primary).forEach((c) => {
    const a = c.match.audit;
    const dup = byAudit.get(a.name).length > 1;
    const fields = [["Billable", c.C, a.billable], ["Expenses", c.D, a.expenses], ["Cost", c.AE, a.cost]];
    fields.forEach(([f, mv, av]) => { const v = mv - av; if (Math.abs(v) > 1) { varCount++; let reason = "Daily month-end snapshot (MAXIFS latest date with Teamwork >0) vs Teamwork Finance AUDIT total"; if (dup) reason = "Duplicate MAIN rows split Daily sums; consolidated to primary row R" + c.row + "; " + reason; else if (c.match.via !== "exact") reason = "Name variant MAIN vs AUDIT (" + c.match.via + "); Daily name-group sums differ from Finance; " + reason; else if (mv === 0 && av > 0) reason = "No Daily Teamwork snapshot >0 in 2026 for MAIN name group; AUDIT Finance has amount"; else if (av === 0 && mv > 0) reason = "Daily snapshot includes amount not in AUDIT Finance 2026"; console.log("VAR " + a.name + " " + f + " main=" + mv.toFixed(2) + " audit=" + av.toFixed(2) + " variance=" + v.toFixed(2) + " reason: " + reason); } else smallCount++; });
  });
  console.log("VARIANCES >$1 count=" + varCount + " within-$1 fields=" + smallCount);
  const appendAudit = unmatchedAudit.filter((a) => a.payments !== 0 || a.billable !== 0 || a.cost !== 0 || a.expenses !== 0);
  console.log("APPEND needed=" + appendAudit.length + " " + JSON.stringify(appendAudit.map((a) => a.name)));
  const edits = [];
  const set = (range, v) => edits.push({ range, values: [[v]] });
  set("'MAIN OVERVIEW'!AC49", "QBO Payments 2026");
  set("'MAIN OVERVIEW'!AD49", "Balance");
  set("'MAIN OVERVIEW'!AH49", "TW Balance Invoice");
  const feralC = clients.find((c) => c.name === "Feral Fitness");
  if (feralC) { const nf = feralOFix(String(feralC.formulas[14] || "")); if (nf) set("'MAIN OVERVIEW'!O" + feralC.row, nf); }
  let maxRow = clients[clients.length - 1].row;
  const allRows = [...clients];
  appendAudit.forEach((a) => { maxRow++; allRows.push({ row: maxRow, name: a.name, C: 0, D: 0, AE: 0, I: 0, formulas: pad([], 52), match: { audit: a, via: "appended" }, primary: true, appended: true }); });
  allRows.forEach((c) => {
    const r = c.row;
    if (c.appended) { set("'MAIN OVERVIEW'!A" + r, c.name); set("'MAIN OVERVIEW'!B" + r, 0); set("'MAIN OVERVIEW'!E" + r, 0); set("'MAIN OVERVIEW'!F" + r, 0); set("'MAIN OVERVIEW'!G" + r, "=D" + r + "+AE" + r); set("'MAIN OVERVIEW'!H" + r, 0); set("'MAIN OVERVIEW'!J" + r, 0); set("'MAIN OVERVIEW'!K" + r, "=IF(C" + r + ">0,\"Active\",\"Inactive\")"); set("'MAIN OVERVIEW'!L" + r, 0); set("'MAIN OVERVIEW'!O" + r, 0); set("'MAIN OVERVIEW'!Z" + r, 0); set("'MAIN OVERVIEW'!AA" + r, 0); set("'MAIN OVERVIEW'!AB" + r, 0); }
    if (c.primary && c.match) {
      const an = c.match.audit.name;
      set("'MAIN OVERVIEW'!AC" + r, "=" + auditIdx("C", an));
      set("'MAIN OVERVIEW'!C" + r, guard(c.formulas[2], auditIdx("D", an)));
      set("'MAIN OVERVIEW'!D" + r, guard(c.formulas[3], auditIdx("F", an)));
      set("'MAIN OVERVIEW'!AE" + r, guard(c.formulas[30], auditIdx("E", an)));
      set("'MAIN OVERVIEW'!I" + r, guard(c.formulas[8], "$AC" + r + "-$AE" + r + "-$D" + r));
      set("'MAIN OVERVIEW'!AD" + r, "=IF(AND($F$3=\"All Months\",$I$3=2026),$AC" + r + "-$C" + r + "-$D" + r + ",\"\")");
      set("'MAIN OVERVIEW'!AH" + r, "=" + auditIdx("I", an));
    } else {
      set("'MAIN OVERVIEW'!AC" + r, 0);
      set("'MAIN OVERVIEW'!C" + r, guard(c.formulas[2], "0"));
      set("'MAIN OVERVIEW'!D" + r, guard(c.formulas[3], "0"));
      set("'MAIN OVERVIEW'!AE" + r, guard(c.formulas[30], "0"));
      set("'MAIN OVERVIEW'!I" + r, guard(c.formulas[8], "0"));
      set("'MAIN OVERVIEW'!AD" + r, "=IF(AND($F$3=\"All Months\",$I$3=2026),0,\"\")");
      set("'MAIN OVERVIEW'!AH" + r, "");
    }
  });
  const r6f = pad(mainF[5], 20);
  for (let i = 0; i < 13; i++) { const f = String(r6f[i] || ""); if (f.includes("122")) set("'MAIN OVERVIEW'!" + cl(i) + "6", f.split("122").join(String(maxRow))); }
  set("'MAIN OVERVIEW'!AC5", "TOTAL PAYMENTS (AUDIT)");
  set("'MAIN OVERVIEW'!AC6", "=SUM(AC50:AC" + maxRow + ")");
  set("'MAIN OVERVIEW'!AD5", "TOTAL BALANCE");
  set("'MAIN OVERVIEW'!AD6", "=SUM(AD50:AD" + maxRow + ")");
  set("'MAIN OVERVIEW'!F3", "All Months");
  set("'MAIN OVERVIEW'!I3", 2026);
  console.log("PLANNED edits=" + edits.length + " maxRow=" + maxRow);
  if (DRY_RUN) { console.log("DRY-RUN complete. No writes."); return; }
  await s.spreadsheets.values.batchUpdate({ spreadsheetId: SID, requestBody: { valueInputOption: "USER_ENTERED", data: edits } });
  console.log("APPLIED edits: " + edits.length);
  await new Promise((r) => setTimeout(r, 8000));
  const readMain = async () => await gv(s, "'MAIN OVERVIEW'!A1:AH160");
  let m = await readMain();
  const sumCol = (mm, ci) => { let t = 0; for (let i = 49; i < mm.length; i++) { const r = pad(mm[i], 52); if (r[0]) t += num(r[ci]); } return t; };
  console.log("VERIFY AllMonths2026 Payments=" + sumCol(m, 28).toFixed(2) + " Balance=" + sumCol(m, 29).toFixed(2) + " Profit=" + sumCol(m, 8).toFixed(2) + " Billable=" + sumCol(m, 2).toFixed(2));
  console.log("VERIFY top AC6=" + pad(m[5], 52)[28] + " AD6=" + pad(m[5], 52)[29] + " E6=" + pad(m[5], 52)[4] + " I6=" + pad(m[5], 52)[8]);
  const findRow = (mm, name) => { for (let i = 49; i < mm.length; i++) { if (String(pad(mm[i], 52)[0] || "").trim() === name) return pad(mm[i], 52); } return null; };
  ["Feral Fitness", "Brazos Valley AC Services & Repair", "Cinnaholic"].forEach((n) => { const r = findRow(m, n); console.log("VERIFY " + n + " AC=" + (r ? r[28] : "MISSING") + " C=" + (r ? r[2] : "") + " D=" + (r ? r[3] : "") + " AE=" + (r ? r[30] : "") + " BalanceAD=" + (r ? r[29] : "") + " ProfitI=" + (r ? r[8] : "") + " TWB=" + (r ? r[33] : "")); });
  const daily = await gv(s, "'Daily Data'!A24001:S36000");
  let feralNovMeta = 0; let feral15C = ""; let bvNovJ = 0;
  daily.forEach((r) => { const dt = String(r[0] || ""); const nm = String(r[1] || "").trim(); const isNov = dt.startsWith("2026-11") || dt.startsWith("11/"); if (isNov && (nm === "Feral Fitness 1" || nm === "Feral Fitness 2 443-684-9050" || nm === "Feral Fitness  2 443-684-9050")) feralNovMeta += num(r[2]); if (dt.startsWith("2026-11-15") && nm === "Feral Fitness 2 443-684-9050") feral15C = r[2]; if (nm === "BVYSCO" && dt === "2026-11-30") bvNovJ = num(r[9]); });
  console.log("DAILY Feral Nov Meta expected=" + feralNovMeta.toFixed(2) + " FeralNov15 C=" + feral15C + " BVYSCO Nov30 J=" + bvNovJ);
  await s.spreadsheets.values.update({ spreadsheetId: SID, range: "'MAIN OVERVIEW'!F3", valueInputOption: "USER_ENTERED", requestBody: { values: [["November"]] } });
  await new Promise((r) => setTimeout(r, 8000));
  m = await readMain();
  const bv = findRow(m, "BVYSCO"); const fe = findRow(m, "Feral Fitness");
  console.log("VERIFY November BVYSCO C=" + (bv ? bv[2] : "MISSING") + " E=" + (bv ? bv[4] : ""));
  console.log("VERIFY November Feral L(google)=" + (fe ? fe[11] : "MISSING") + " O(meta)=" + (fe ? fe[14] : "") + " expectedMeta=" + feralNovMeta.toFixed(2));
  await s.spreadsheets.values.batchUpdate({ spreadsheetId: SID, requestBody: { valueInputOption: "USER_ENTERED", data: [{ range: "'MAIN OVERVIEW'!F3", values: [["All Months"]] }, { range: "'MAIN OVERVIEW'!I3", values: [[2026]] }] } });
  await new Promise((r) => setTimeout(r, 8000));
  m = await readMain();
  console.log("RESTORED F3=" + pad(m[2], 16)[5] + " I3=" + pad(m[2], 16)[8] + " Payments=" + sumCol(m, 28).toFixed(2) + " Balance=" + sumCol(m, 29).toFixed(2) + " Profit=" + sumCol(m, 8).toFixed(2));
}
main().catch((e) => { console.error("FAILED: " + e.message); console.error(e.stack); process.exit(1); });
