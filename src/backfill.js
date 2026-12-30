
import { getMeta } from "./meta.js";
import { getGoogleAds } from "./googleAds.js";
import { getTeamworkData } from "./apis/teamwork.js";
import { appendClientData, getClientsFromSheet } from "./sheets.js"; import { getQuickBooksData } from "./quickbooks.js";


console.log(
  "Client Intelligence Historical Backfill Started"
);


// Daily sync: pull yesterday in America/Chicago.
// Get today's date in America/Chicago, subtract one day, and format it as
// YYYY-MM-DD. For example, a run on 2026-11-22 pulls 2026-11-21.
function getYesterdayInChicago() {
  const todayInChicago = new Date().toLocaleDateString("en-CA", {
    timeZone: "America/Chicago",
  });
  const yesterday = new Date(`${todayInChicago}T12:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  return yesterday.toISOString().slice(0, 10);
}

const START_DATE = process.env.START_DATE || getYesterdayInChicago();
const END_DATE = process.env.END_DATE || START_DATE; const YESTERDAY_CHICAGO = getYesterdayInChicago(); let quickBooksAuthFailed = false;


if (!/^\d{4}-\d{2}-\d{2}$/.test(START_DATE) || !/^\d{4}-\d{2}-\d{2}$/.test(END_DATE) || END_DATE < START_DATE) { throw new Error('Invalid START_DATE/END_DATE range: ' + START_DATE + ' to ' + END_DATE); } function getDates(start, end) {

  const dates = [];

  const current =
    new Date(`${start}T12:00:00Z`);

  const final =
    new Date(`${end}T12:00:00Z`);


  while (current <= final) {

    dates.push(
      current
        .toISOString()
        .slice(0, 10)
    );

    current.setUTCDate(
      current.getUTCDate() + 1
    );
  }


  return dates;
}


function wait(ms) {

  return new Promise(
    resolve =>
      setTimeout(resolve, ms)
  );
}


const dates =
  getDates(
    START_DATE,
    END_DATE
  );


// Client Source is now the source of truth for the client list
// was data/clients.json. This file is the scheduled daily sync,
// so it filters to Active clients only, as src/index.js does:
// every client in data/clients.json was active, so this preserves
// the previous behaviour of the sync.
const clients = await getClientsFromSheet();
const activeClients = clients.filter(client => client.active === true && (!process.env.CLIENT_FILTER || client.name.toLowerCase().includes(process.env.CLIENT_FILTER.toLowerCase())));
console.log(
  "Clients:",
  activeClients.length
);

console.log(
  "Dates:",
  dates.length
);

console.log(
  "Expected rows:",
  activeClients.length *
  dates.length
);


let metaErrorCount = 0; let googleErrorCount = 0; for (const date of dates) {

  console.log(
    "================================"
  );

  console.log(
    "Processing Date:",
    date
  );


  for (const client of activeClients) {

    console.log(
      `${date} | ${client.name}`
    );


    // ============================
    // META
    // ============================

    const meta =
      await getMeta(
        client,
        process.env.META_ACCESS_TOKEN,
        date
      );


    console.log(
      "Meta Spend:",
      meta.spend
    );

    console.log(
      "Meta Impressions:",
      meta.impressions
    );

    console.log(
      "Meta Clicks:",
      meta.clicks
    );

    console.log(
      "Meta Matched Campaigns:",
      meta.matchedCampaigns
    );

    console.log(
      "Meta Campaign Names:",
      meta.matchedCampaignNames
    );

    console.log(
      "Meta Success:",
      meta.success
    );

    if (meta.error) { metaErrorCount++;

      console.log(
        "Meta Error:",
        meta.error
      );
    }


    // ============================
    // GOOGLE ADS
    // ============================

    let google = {
      spend: "",
      impressions: "",
      clicks: "",
      success: false,
      error: ""
    };


    if (client.googleAdsId) {

      google =
        await getGoogleAds(
          client.googleAdsId,
          date
        );
    }


    console.log(
      "Google Spend:",
      google.spend
    );

    console.log(
      "Google Impressions:",
      google.impressions
    );

    console.log(
      "Google Clicks:",
      google.clicks
    );

    console.log(
      "Google Success:",
      google.success); if (google.error && client.googleAdsId) { googleErrorCount++; console.log("GOOGLE ERROR " + client.name + " " + date + ": " + google.error); } void(0
    );


    if (
      google.error &&
      client.googleAdsId
    ) {

      console.log(
        "Google Error:",
        google.error
      );
    }


    // ============================
    // TEAMWORK
    // ============================

    let teamwork = {
      hours: "",
      billable: "",
      cost: "",
      expenses: "",
      lastInvoice: "", teamworkBalance: "", teamworkBalanceError: "",
      success: false,
      error: ""
    };


    if (client.teamworkProjectId) {

      teamwork =
        await getTeamworkData(
          client.teamworkProjectId,
          date
        );
    }


    console.log(
      "Teamwork Hours:",
      teamwork.hours
    );

    console.log(
      "Teamwork Billable:",
      teamwork.billable
    );

    console.log(
      "Teamwork Cost:",
      teamwork.cost
    );

    console.log(
      "Teamwork Expenses:",
      teamwork.expenses
    );

    console.log(
      "Teamwork Last Invoice:",
      teamwork.lastInvoice
    );

    console.log(
      "Teamwork Success:",
      teamwork.success); if (teamwork.teamworkBalanceError) { console.log("Teamwork Balance Error:", teamwork.teamworkBalanceError); } console.log("Teamwork Balance:", teamwork.teamworkBalance === "" || teamwork.teamworkBalance == null ? "none" : teamwork.teamworkBalance
    );


    if (
      teamwork.error &&
      client.teamworkProjectId
    ) {

      console.log(
        "Teamwork Error:",
        teamwork.error
      );
    }


    // ============================
    // QUICKBOOKS
    // HISTORICAL DATA DISABLED
    // CURRENT DATE ONLY
    // ============================

    let quickbooks = { balance: "", overdueBalance: "", status: "", openInvoices: "" }; const quickBooksEnabled = date >= YESTERDAY_CHICAGO; if (quickBooksEnabled && !quickBooksAuthFailed && client.quickbooksCustomerId) { try { const quickBooksResult = await getQuickBooksData(client.quickbooksCustomerId, date); if (quickBooksResult.success) { quickbooks = quickBooksResult; } else { const quickBooksErrorText = String(quickBooksResult.error || ""); console.log("QBO failed for " + client.name + ": " + quickBooksErrorText); if (/invalid_grant|token|unauthor|401/i.test(quickBooksErrorText)) { quickBooksAuthFailed = true; console.log("QBO AUTH FAILURE: QuickBooks authorization failed; remaining clients will skip QBO but other sources continue."); } } console.log("QBO Success: " + quickBooksResult.success); } catch (quickBooksError) { console.log("QBO failed for " + client.name + ": " + quickBooksError.message); console.log("QBO Success: false"); } } else { console.log("QBO Success: skipped"); }


    // ============================
    // WRITE ROW
    // ============================

    console.log("QuickBooks Payments YTD:", date, client.name, quickbooks.paymentsYTD); const sheetResult =
      await appendClientData({

        date,

        client:
          client.name,

        metaSpend:
          meta.spend,

        metaImpressions:
          meta.impressions,

        metaClicks:
          meta.clicks,

        googleSpend:
          google.spend,

        googleImpressions:
          google.impressions,

        googleClicks:
          google.clicks,

        teamworkHours:
          teamwork.hours,

        teamworkBillable:
          teamwork.billable,

        teamworkCost:
          teamwork.cost ?? "",

        teamworkExpenses:
          teamwork.expenses,

        lastInvoice:
          teamwork.lastInvoice, teamworkBalance: teamwork.teamworkBalance,

        quickbooksBalance:
          quickbooks.balance,

        quickbooksOverdue:
          quickbooks.overdueBalance,

        quickbooksStatus:
          quickbooks.status,

        quickbooksPaymentsYTD: quickbooks.paymentsYTD, quickbooksOpenInvoices:
          quickbooks.openInvoices

      });


    if (!sheetResult.success) {

      console.log(
        "Sheets Error:",
        sheetResult.error
      );

    } else {

      console.log(
        "Sheets Success: true"
      );
    }


    console.log(
      "--------------------------------"
    );


    // Reduce API pressure between clients

    await wait(1000);

  }
}


console.log(
  "META ERRORS THIS RUN: " + metaErrorCount + " (existing Meta spend preserved) | GOOGLE ERRORS THIS RUN: " + googleErrorCount + " (existing Google spend preserved) | Historical Backfill Complete"
);
