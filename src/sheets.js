import { google } from "googleapis";


function getSheetsClient() {

  const clientEmail =
    process.env.GOOGLE_SHEETS_CLIENT_EMAIL;

  const privateKey =
    process.env.GOOGLE_SHEETS_PRIVATE_KEY
      ?.replace(/\\n/g, "\n");


  if (!clientEmail) {
    throw new Error(
      "Missing GOOGLE_SHEETS_CLIENT_EMAIL"
    );
  }


  if (!privateKey) {
    throw new Error(
      "Missing GOOGLE_SHEETS_PRIVATE_KEY"
    );
  }


  const auth =
    new google.auth.JWT({
      email: clientEmail,

      key: privateKey,

      scopes: [
        "https://www.googleapis.com/auth/spreadsheets"
      ]
    });


  return google.sheets({
    version: "v4",
    auth
  });
}


function getSpreadsheetId() {

  const spreadsheetId =
    process.env
      .GOOGLE_SHEETS_SPREADSHEET_ID;


  if (!spreadsheetId) {

    throw new Error(
      "Missing GOOGLE_SHEETS_SPREADSHEET_ID"
    );
  }


  return spreadsheetId;
}


// ============================================
// DAILY DATA
// ============================================

let dailyDataCache = null; function normalizeDailyDateKey(value) { const text = String(value || "").trim(); const iso = text.match(/^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})/); if (iso) { return iso[1] + "-" + iso[2].padStart(2, "0") + "-" + iso[3].padStart(2, "0"); } const us = text.match(/^([0-9]{1,2})[/]([0-9]{1,2})[/]([0-9]{4})/); if (us) { return us[3] + "-" + us[1].padStart(2, "0") + "-" + us[2].padStart(2, "0"); } return text; } export async function appendClientData(
  data
) {

  try {

    const spreadsheetId =
      getSpreadsheetId();

    const sheets =
      getSheetsClient();


    const values = [[

      data.date,

      data.client,

      data.metaSpend,
      data.metaImpressions,
      data.metaClicks,

      data.googleSpend,
      data.googleImpressions,
      data.googleClicks,

      data.teamworkHours,
      data.teamworkBillable,
      data.teamworkCost,
      data.teamworkExpenses,

      data.lastInvoice,

      data.quickbooksBalance,
      data.quickbooksOverdue,
      data.quickbooksStatus,
      data.quickbooksOpenInvoices, "", data.teamworkBalance ?? "", data.quickbooksPaymentsYTD ?? ""

    ]];


    if (!dailyDataCache) { const existingResponse = await sheets.spreadsheets.values.get({ spreadsheetId, range: "Daily Data!A:T" }); dailyDataCache = existingResponse.data.values || []; } const targetDateKey = normalizeDailyDateKey(data.date); const targetClient = String(data.client || "").trim(); let existingIndex = -1; let duplicateCount = 0; for (let rowIndex = 1; rowIndex < dailyDataCache.length; rowIndex++) { const row = dailyDataCache[rowIndex] || []; if (normalizeDailyDateKey(row[0]) === targetDateKey && String(row[1] || "").trim() === targetClient) { if (existingIndex === -1) { existingIndex = rowIndex; } else { duplicateCount += 1; } } } if (existingIndex >= 0) { const existingRow = dailyDataCache[existingIndex] || []; const mergedValues = values[0].map((value, colIndex) => ((value === "" || value === undefined || value === null) && !(colIndex === 18 && data.teamworkBalance === null) && existingRow[colIndex] ? existingRow[colIndex] : value)); await sheets.spreadsheets.values.update({ spreadsheetId, range: "Daily Data!A" + (existingIndex + 1) + ":T" + (existingIndex + 1), valueInputOption: "USER_ENTERED", requestBody: { values: [mergedValues] } }); dailyDataCache[existingIndex] = mergedValues; console.log("Daily Data updated existing row " + (existingIndex + 1) + " for " + data.date + " " + data.client + (duplicateCount ? " (pre-existing duplicates: " + duplicateCount + ")" : "")); return { success: true, error: "", updated: true }; } await sheets.spreadsheets.values.append({ spreadsheetId, range: "Daily Data!A:T", valueInputOption: "USER_ENTERED", insertDataOption: "INSERT_ROWS", requestBody: { values } }); dailyDataCache.push(values[0]);


    return {
      success: true,
      error: ""
    };


  } catch(error) {

    return {
      success: false,
      error:
        error.message
    };

  }
}


// ============================================
// CAMPAIGN MATCHING
// READ CURRENT MATCHES
// ============================================

export async function getCampaignMappings() {

  const spreadsheetId =
    getSpreadsheetId();

  const sheets =
    getSheetsClient();


  const response =
    await sheets.spreadsheets.values.get({

      spreadsheetId,

      range:
        "Campaign Matching!A2:C"

    });


  const rows =
    response.data.values || [];


  return rows.map(
    row => ({
      campaignName:
        String(row[0] || "").trim(),

      client:
        String(row[1] || "").trim(),

      adAccountId:
        String(row[2] || "").trim()
    })
  );
}


// ============================================
// CAMPAIGN MATCHING
// ADD NEW CAMPAIGNS
// ============================================

export async function appendCampaignMappings(
  mappings
) {

  if (
    !Array.isArray(mappings) ||
    mappings.length === 0
  ) {

    return {
      success: true,
      added: 0,
      error: ""
    };
  }


  try {

    const spreadsheetId =
      getSpreadsheetId();

    const sheets =
      getSheetsClient();


    const values =
      mappings.map(
        mapping => [

          mapping.campaignName || "",

          mapping.client || "",

          mapping.adAccountId || ""

        ]
      );


    await sheets.spreadsheets.values.append({

      spreadsheetId,

      range:
        "Campaign Matching!A:C",

      valueInputOption:
        "USER_ENTERED",

      insertDataOption:
        "INSERT_ROWS",

      requestBody: {
        values
      }

    });


    return {
      success: true,
      added:
        mappings.length,
      error: ""
    };


  } catch(error) {

    return {
      success: false,
      added: 0,
      error:
        error.message
    };
  }
}

// ============================================
// CLIENT SOURCE
// READ THE CLIENT LIST
// ============================================

// Client Source is now the source of truth for the client list
// (it replaces data/clients.json, which is kept in the repo for
// reference only and is no longer read by the sync).
// Reads the Client Source tab with the same authenticated Google
// Sheets service account already used to write Daily Data
// (GOOGLE_SHEETS_CLIENT_EMAIL / GOOGLE_SHEETS_PRIVATE_KEY /
// GOOGLE_SHEETS_SPREADSHEET_ID). The sheet is not public, so this
// must go through the Sheets API, not a public gviz URL.
// Columns, in order: Client Name, Teamwork Project ID,
// QuickBooks Customer ID, Meta Ad Account ID, Google Ads
// Customer ID, Active. Blank IDs stay blank ("") so a missing
// Meta, Google, Teamwork or QuickBooks ID behaves exactly as it
// did from clients.json. Client Source has no metaMatch column,
// so metaMatch is always [].

export async function getClientsFromSheet() {

  const spreadsheetId =
    getSpreadsheetId();

  const sheets =
    getSheetsClient();

  const response =
    await sheets.spreadsheets.values.get({

      spreadsheetId,

      range:
        "Client Source!A2:F"

    });


  const rows =
    response.data.values || [];


  return rows
    .map(
      row => ({
        name:
          String(row[0] || "").trim(),

        teamworkProjectId:
          String(row[1] || "").trim(),

        quickbooksCustomerId:
          String(row[2] || "").trim(),

        metaAdAccountId:
          String(row[3] || "").trim(),

        metaMatch: [],

        googleAdsId:
          String(row[4] || "").trim(),

        active:
          String(row[5] || "").trim().toLowerCase() === "yes"
      })
    )
    .filter(
      client => client.name
    );
}
