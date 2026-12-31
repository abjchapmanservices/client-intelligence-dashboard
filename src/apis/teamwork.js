const siteName = "mentmarketingcreativeservices";

const apiKey = process.env.TEAMWORK_API_KEY;

let invoiceCachePromise = null;


function wait(ms) {
  return new Promise(
    resolve =>
      setTimeout(resolve, ms)
  );
}


async function teamworkFetch(
  url,
  options = {},
  attempt = 1
) {

  const response =
    await fetch(
      url,
      options
    );


  if (
    response.status === 429 &&
    attempt <= 5
  ) {

    const retryAfter =
      Number(
        response.headers.get(
          "retry-after"
        )
      );


    const delay =
      retryAfter
        ? retryAfter * 1000
        : attempt * 3000;


    console.log(
      `Teamwork rate limited. Waiting ${delay / 1000}s...`
    );


    await wait(delay);


    return teamworkFetch(
      url,
      options,
      attempt + 1
    );
  }


  return response;
}

const authHeader =
  "Basic " +
  Buffer.from(`${apiKey}:X`).toString("base64");


export async function getTeamworkData(
  projectId,
  date
) {

  try {

    if (!projectId) {
      return {
        hours: 0,
        billable: 0,
        cost: 0,
        expenses: 0,

        lastInvoice: "",
        lastInvoiceNumber: "",
        lastInvoiceDate: "",
        lastInvoiceHours: "",
        lastInvoiceAmount: "",        teamworkBalance: "",        teamworkBalanceError: "",

        success: false,
        error: "No Teamwork Project ID"
      };
    }


    // =====================================================
    // DATE SETUP - per-day (2026-12-30): start=end=run date so Daily I/J/K/L are that day only and SUM to Teamwork actuals. Balance invoice below stays latest snapshot.
    // =====================================================

    const year = date.substring(0, 4);
    const month = date.substring(5, 7);
    const day = date.substring(8, 10);

    const startDate =
      `${year}-${month}-${day}`;

    const endDate =
      `${year}-${month}-${day}`;

    const targetDate =
      new Date(`${date}T23:59:59`);


    // =====================================================
    // TIME TOTALS
    // =====================================================

    const timeUrl =
      `https://${siteName}.teamwork.com/projects/api/v3/time/total.json` +
      `?projectId=${encodeURIComponent(projectId)}` +
      `&returnCostInfo=true` +
      `&returnBillableInfo=true` +
      `&startDate=${startDate}` +
      `&endDate=${endDate}`;


    const timeResponse =
      await teamworkFetch(
        timeUrl,
        {
          headers: {
            Authorization: authHeader
          }
        }
      );


    if (!timeResponse.ok) {
      throw new Error(
        `Teamwork time API error: ${timeResponse.status}`
      );
    }


    const timeData =
      await timeResponse.json();


    let hours =
      Number(
        timeData["time-totals"]?.minutesBillable || 0
      ) / 60;


    hours =
      Number(hours.toFixed(2));


    const billable =
      Number(
        timeData.financialTotals?.totalCostBillable || 0
      );


    const cost =
      Number(
        (hours > 0 ? timeData.financialTotals?.totalCost : 0) /* API returns cumulative totalCost on zero-hour days; guard for per-day sums */ || 0
      );


    // =====================================================
    // EXPENSES
    // =====================================================

    let expensePage = 1; let expenseTotalPages = 1; let expenses = 0; do { const expenseUrl =
      `https://${siteName}.teamwork.com/expenses.json` +
      `?startDate=${startDate.replace(/-/g, "")}` +
      `&endDate=${date.replace(/-/g, "")}&pageSize=100`;


    const expenseResponse =
      await teamworkFetch(
        expenseUrl + "&page=" + expensePage,
        {
          headers: {
            Authorization: authHeader
          }
        }
      );


    if (!expenseResponse.ok) {
      throw new Error(
        `Teamwork expense API error: ${expenseResponse.status}`
      );
    }


    const expenseData =
      await expenseResponse.json();


    /* expenses accumulate across pages */


    for (
      const expense of
      expenseData.expenses || []
    ) {

      const expenseDateRaw = String(expense.date || expense["expense-date"] || expense["date-created"] || ""); const expenseDateMatch = expenseDateRaw.match(/([0-9]{4})-([0-9]{2})-([0-9]{2})/) || expenseDateRaw.match(/([0-9]{2})[/]([0-9]{2})[/]([0-9]{4})/) || expenseDateRaw.match(/^([0-9]{4})([0-9]{2})([0-9]{2})/); const expenseDate = !expenseDateMatch ? "" : (expenseDateMatch[1].length === 4 ? expenseDateMatch[1] + "-" + expenseDateMatch[2] + "-" + expenseDateMatch[3] : expenseDateMatch[3] + "-" + expenseDateMatch[1] + "-" + expenseDateMatch[2]); if (String(expense["project-id"]) === String(projectId) && (!expenseDate || (expenseDate >= startDate && expenseDate <= date))) {

        expenses += Number(expense.cost || expense.amount || 0);

        /* sum all matching expenses */
      }
    }


    // =====================================================
    expenseTotalPages = Number(expenseResponse.headers.get("x-pages") || expenseTotalPages); expensePage += 1; } while (expensePage <= expenseTotalPages && expensePage <= 50); // GET ALL INVOICES
    // =====================================================

    const invoices =
      await getInvoices();


    // =====================================================
    // FIND MOST RECENT INVOICE
    // ON OR BEFORE TARGET DATE
    // =====================================================

    let latestInvoice = null;
    let latestInvoiceTimestamp = -1;


    for (
      const invoice of invoices
    ) {

      if (
        String(invoice["project-id"]) !==
        String(projectId)
      ) {
        continue;
      }


      let invoiceDateString = "";


      // Teamwork often returns display-date as YYYYMMDD

      if (invoice["display-date"]) {

        const displayDate =
          String(
            invoice["display-date"]
          ).trim();


        if (/^\d{8}$/.test(displayDate)) {

          invoiceDateString =
            `${displayDate.substring(0, 4)}-` +
            `${displayDate.substring(4, 6)}-` +
            `${displayDate.substring(6, 8)}`;

        }

        else if (
          /^\d{4}-\d{2}-\d{2}/.test(displayDate)
        ) {

          invoiceDateString =
            displayDate.substring(0, 10);

        }
      }


      // Fall back to date-created

      if (
        !invoiceDateString &&
        invoice["date-created"]
      ) {

        invoiceDateString =
          String(
            invoice["date-created"]
          ).substring(0, 10);
      }


      if (!invoiceDateString) {
        continue;
      }


      const invoiceDateObject =
        new Date(
          `${invoiceDateString}T00:00:00`
        );


      if (
        Number.isNaN(
          invoiceDateObject.getTime()
        )
      ) {
        continue;
      }


      // Ignore future invoices

      if (
        invoiceDateObject >
        targetDate
      ) {
        continue;
      }


      const invoiceTimestamp =
        invoiceDateObject.getTime();


      if (
        invoiceTimestamp >
        latestInvoiceTimestamp
      ) {

        latestInvoiceTimestamp =
          invoiceTimestamp;


        latestInvoice = {

          id:
            invoice.id,

          number:
            invoice.number || "",

          date:
            invoiceDateString,

          created:
            invoice["date-created"] || "",

          fixedCost:
            invoice["fixed-cost"] || 0

        };

      }

      // If same invoice date, choose newest created invoice

      else if (
        invoiceTimestamp ===
          latestInvoiceTimestamp &&
        latestInvoice
      ) {

        const currentCreated =
          new Date(
            invoice["date-created"] || 0
          ).getTime();


        const savedCreated =
          new Date(
            latestInvoice.created || 0
          ).getTime();


        if (
          currentCreated >
          savedCreated
        ) {

          latestInvoice = {

            id:
              invoice.id,

            number:
              invoice.number || "",

            date:
              invoiceDateString,

            created:
              invoice["date-created"] || "",

            fixedCost:
              invoice["fixed-cost"] || 0

          };
        }
      }
    }


    // =====================================================
    // LAST INVOICE DETAILS
    // =====================================================

    let lastInvoice = "";

    let lastInvoiceNumber = "";
    let lastInvoiceDate = "";
    let lastInvoiceHours = "";
    let lastInvoiceAmount = "";


    if (latestInvoice) {

      const invoiceDetails =
        await getInvoiceDetails(
          latestInvoice.id
        );


      // Invoice name / number

      lastInvoiceNumber =
        invoiceDetails.number ||
        latestInvoice.number ||
        "";


      // Invoice date

      lastInvoiceDate =
        latestInvoice.date;


      // ===================================================
      // AMOUNT
      // ===================================================

      const amountRaw =
        invoiceDetails["total-cost"] ??
        invoiceDetails["fixed-cost"] ??
        latestInvoice.fixedCost ??
        0;


      const amountNumber =
        Number.parseFloat(
          amountRaw || 0
        );


      if (
        !Number.isNaN(amountNumber)
      ) {

        lastInvoiceAmount =
          amountNumber.toFixed(2);

      } else {

        lastInvoiceAmount =
          "0.00";
      }


      // ===================================================
      // HOURS
      // ===================================================

      let invoiceHours =
        Number.parseFloat(
          invoiceDetails[
            "total-time-decimal"
          ]
        );


      // Fall back to invoice line items

      if (
        Number.isNaN(invoiceHours)
      ) {

        invoiceHours = 0;


        for (
          const item of
          invoiceDetails["line-items"] || []
        ) {

          const decimalHours =
            Number.parseFloat(
              item["decimal-hours"] || 0
            );


          if (
            !Number.isNaN(
              decimalHours
            )
          ) {

            invoiceHours +=
              decimalHours;
          }
        }
      }


      lastInvoiceHours =
        Number(
          invoiceHours || 0
        ).toFixed(2);


      // ===================================================
      // FORMAT DATE M/D/YYYY
      // ===================================================

      const dateParts =
        lastInvoiceDate.split("-");


      let formattedInvoiceDate =
        lastInvoiceDate;


      if (
        dateParts.length === 3
      ) {

        formattedInvoiceDate =
          `${Number(dateParts[1])}/` +
          `${Number(dateParts[2])}/` +
          `${dateParts[0]}`;
      }


      // ===================================================
      // FINAL SUMMARY
      // ===================================================

      lastInvoice =
        `${lastInvoiceNumber}- ` +
        `${formattedInvoiceDate}- ` +
        `${lastInvoiceHours}- ` +
        `$${lastInvoiceAmount}`;

    }


    // =====================================================
    let teamworkBalance = null; let teamworkBalanceError = ""; const balanceTitle = (inv) => [inv?.title, inv?.name, inv?.number].find((v) => typeof v === "string" && v.trim())?.trim() ?? ""; const balanceMatch = (inv) => { for (const v of [inv?.title, inv?.name, inv?.number]) { const m = String(v ?? "").trim().match(/^balance\s*\(\s*([+-])\s*\)$/i); if (m) return m; } return null; }; const rejectedBalanceTitles = new Set(); let latestBalanceInvoice = null; let latestBalanceTimestamp = -Infinity; let latestBalanceCreated = -Infinity; for (const invoice of invoices) { if (String(invoice["project-id"]) !== String(projectId)) { continue; } if (!balanceMatch(invoice)) { if (/balance/i.test(balanceTitle(invoice)) || /balance/i.test(String(invoice?.number ?? "")) || /balance/i.test(String(invoice?.description ?? ""))) { rejectedBalanceTitles.add(JSON.stringify({ title: invoice?.title ?? null, name: invoice?.name ?? null, number: invoice?.number ?? null })); } continue; } let invoiceDateString = invoice["display-date"]; if (invoiceDateString && /^\d{8}$/.test(invoiceDateString)) { invoiceDateString = invoiceDateString.slice(0, 4) + "-" + invoiceDateString.slice(4, 6) + "-" + invoiceDateString.slice(6, 8); } const balanceCreatedDate = (invoice["date-created"] || "").split("T")[0]; if (!invoiceDateString) { invoiceDateString = balanceCreatedDate; } if (!invoiceDateString || (balanceCreatedDate ? balanceCreatedDate > date : invoiceDateString > date)) { rejectedBalanceTitles.add(JSON.stringify({ excludedByDate: balanceTitle(invoice), displayDate: invoice["display-date"] ?? null, dateCreated: invoice["date-created"] ?? null, id: invoice.id })); continue; } const invoiceTimestamp = new Date(invoiceDateString + "T00:00:00Z").getTime(); const createdTimestamp = new Date(invoice["date-created"] || 0).getTime(); if (invoiceTimestamp > latestBalanceTimestamp || (invoiceTimestamp === latestBalanceTimestamp && createdTimestamp > latestBalanceCreated)) { latestBalanceTimestamp = invoiceTimestamp; latestBalanceCreated = createdTimestamp; latestBalanceInvoice = invoice; } } if (latestBalanceInvoice) { const balanceDetails = await getInvoiceDetails(latestBalanceInvoice.id); const balanceAmount = Number(balanceDetails["total-cost"] ?? balanceDetails["fixed-cost"] ?? latestBalanceInvoice["fixed-cost"]); const balanceSign = balanceMatch(latestBalanceInvoice)[1]; console.log("[Teamwork Balance] project " + projectId + " date " + date + ": matched title " + JSON.stringify(balanceTitle(latestBalanceInvoice)) + " invoiceDate=" + new Date(latestBalanceTimestamp).toISOString().slice(0, 10) + " id=" + (latestBalanceInvoice?.id ?? "") + " amount=" + balanceAmount + " sign=" + balanceSign + " rejected=" + ([...rejectedBalanceTitles].join(", ") || "none")); if (Number.isFinite(balanceAmount)) { teamworkBalance = balanceSign === "-" ? -Math.abs(balanceAmount) : Math.abs(balanceAmount); teamworkBalance = Math.round(teamworkBalance * 100) / 100; } else { teamworkBalanceError = "Unparseable Balance invoice amount for invoice " + (latestBalanceInvoice.number || latestBalanceInvoice.id); teamworkBalance = ""; } } else { console.log("[Teamwork Balance] project " + projectId + " date " + date + ": no exact Balance (+)/(-) invoice; S blank. Rejected=" + ([...rejectedBalanceTitles].join(", ") || "none")); } // RETURN
    // =====================================================

    return {

      hours,
      billable,
      cost,
      expenses,

      lastInvoice,
      lastInvoiceNumber,
      lastInvoiceDate,
      lastInvoiceHours,
      lastInvoiceAmount, teamworkBalance, teamworkBalanceError,

      success: true,
      error: ""

    };


  } catch(error) {

    return {

      hours: 0,
      billable: 0,
      cost: 0,
      expenses: 0,

      lastInvoice: "",
      lastInvoiceNumber: "",
      lastInvoiceDate: "",
      lastInvoiceHours: "",
      lastInvoiceAmount: "",        teamworkBalance: "",        teamworkBalanceError: "",

      success: false,
      error: error.message

    };

  }
}


// =========================================================
// GET ALL INVOICES WITH PAGINATION
// =========================================================
async function getInvoices() {

  if (!invoiceCachePromise) {

    invoiceCachePromise =
      fetchAllInvoices();
  }


  return invoiceCachePromise;
}
async function fetchAllInvoices() {

  let allInvoices = [];

  let page = 1;
  let totalPages = 1;


  do {

    const url =
      `https://${siteName}.teamwork.com/invoices.json` +
      `?type=all&page=${page}&pageSize=100`;


    const response =
      await teamworkFetch(
        url,
        {
          headers: {
            Authorization: authHeader
          }
        }
      );


    if (!response.ok) {

      throw new Error(
        `Teamwork invoice API error: ${response.status}`
      );
    }


    const data =
      await response.json();


    if (
      Array.isArray(
        data.invoices
      )
    ) {

      allInvoices.push(
        ...data.invoices
      );
    }


    const pagesHeader = response.headers.get("x-pages") || response.headers.get("x-total-pages") || response.headers.get("x-page-count"); const invoiceBatchCount = Array.isArray(data.invoices) ? data.invoices.length : 0; if (pagesHeader) { totalPages = Number.parseInt(pagesHeader, 10) || 1; } else if (invoiceBatchCount >= 100) { totalPages = page + 1; } else { totalPages = page; } page++;


  } while (
    page <= totalPages && page <= 100
  );


  return allInvoices;
}


// =========================================================
// GET FULL INVOICE DETAILS
// =========================================================

async function getInvoiceDetails(
  invoiceId
) {

  const url =
    `https://${siteName}.teamwork.com/invoices/${invoiceId}.json`;


  const response =
    await teamworkFetch(
      url,
      {
        headers: {
          Authorization: authHeader
        }
      }
    );


  if (!response.ok) {

    throw new Error(
      `Teamwork invoice detail API error: ${response.status}`
    );
  }


  const data =
    await response.json();


  return data.invoice || {};
}
