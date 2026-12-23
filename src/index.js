import { getGoogleAds } from "./googleAds.js";
import { getTeamworkData } from "./apis/teamwork.js";
import { getQuickBooksData } from "./quickbooks.js";
import {
  appendClientData,
  getClientsFromSheet
} from "./sheets.js";

import { getMeta } from "./meta.js";


console.log("Client Intelligence Dashboard Started");

const date =
  new Date()
    .toLocaleDateString(
      "en-CA",
      {
        timeZone: "America/Chicago"
      }
    );


// Client Source is now the source of truth for the client list
// was data/clients.json.
const clients = await getClientsFromSheet();
const activeClients = clients.filter(
  client => client.active === true
);


let metaErrorCount = 0; let googleErrorCount = 0; for (const client of activeClients) {


  console.log("----------------------------");

  console.log(
    "Client:",
    client.name
  );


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
    "Meta Success:",
    meta.success
  );


  console.log(
    "Meta Error:",
    meta.error); if (meta.error) { metaErrorCount++; } void(0
  );
const google =
  await getGoogleAds(
    client.googleAdsId,
    date
  );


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
  google.success
);

console.log(
  "Google Error:",
  google.error); if (google.error && client.googleAdsId) { googleErrorCount++; console.log("GOOGLE ERROR " + client.name + " " + date + ": " + google.error); } void(0
);
const teamwork =
  await getTeamworkData(
    client.teamworkProjectId,
    date
  );


console.log("Teamwork Hours:", teamwork.hours);
console.log("Teamwork Billable:", teamwork.billable);
console.log("Teamwork Expenses:", teamwork.expenses);
console.log("Last Invoice:", teamwork.lastInvoice);
console.log("Teamwork Success:", teamwork.success);
console.log("Teamwork Error:", teamwork.error); console.log("Teamwork Balance:", teamwork.teamworkBalance === "" || teamwork.teamworkBalance == null ? "none" : teamwork.teamworkBalance); if (teamwork.teamworkBalanceError) { console.log("Teamwork Balance Error:", teamwork.teamworkBalanceError); }


// QUICKBOOKS

const quickbooks =
  await getQuickBooksData(
    client.quickbooksCustomerId,
    date
  );


console.log(
  "QuickBooks Balance:",
  quickbooks.balance
);

console.log(
  "QuickBooks Overdue:",
  quickbooks.overdueBalance
);

console.log(
  "QuickBooks Status:",
  quickbooks.status
);

console.log(
  "QuickBooks Payments YTD:", quickbooks.paymentsYTD, "QuickBooks Open Invoices:",
  quickbooks.openInvoices
);

console.log(
  "QuickBooks Success:",
  quickbooks.success
);

console.log(
  "QuickBooks Error:",
  quickbooks.error
);

const sheetResult =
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
      teamwork.cost || 0,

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


console.log(
  "Sheets Success:",
  sheetResult.success
);

console.log(
  "Sheets Error:",
  sheetResult.error
);


// CLOSE CLIENT LOOP
}


console.log("META ERRORS THIS RUN: " + metaErrorCount + " (existing Meta spend preserved) | GOOGLE ERRORS THIS RUN: " + googleErrorCount + " (existing Google spend preserved) | Complete");
