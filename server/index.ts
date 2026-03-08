import express, { type Request, Response, NextFunction } from "express";
import session from "express-session";
import { registerRoutes, runRecurringTaskCreation } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { seedDatabase } from "./seed";
import { processEmailTrigger, type TriggerData } from "./email-notifications";
import { storage } from "./storage";
import { db } from "./db";
import { policySections } from "@shared/schema";

const app = express();
const httpServer = createServer(app);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.removeHeader("ETag");
  next();
});
app.set("etag", false);

app.use(
  session({
    secret: process.env.SESSION_SECRET || "heavens-cabins-dev-secret",
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      secure: false,
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  })
);

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  await registerRoutes(httpServer, app);

  try {
    await seedDatabase();
  } catch (err) {
    console.error("Error seeding database:", err);
  }

  try {
    const { sql } = await import("drizzle-orm");
    await db.execute(sql`UPDATE maintenance_logs SET status = 'Need to Order' WHERE status = 'Order'`);
    await db.execute(sql`UPDATE validation_maint_statuses SET name = 'Need to Order' WHERE name = 'Order'`);
    await db.execute(sql`INSERT INTO validation_maint_statuses (name) SELECT 'Ordered' WHERE NOT EXISTS (SELECT 1 FROM validation_maint_statuses WHERE name = 'Ordered')`);
    await db.execute(sql`UPDATE email_notification_rules SET body_template = REPLACE(body_template, '{{taskList}}', '') WHERE body_template LIKE '%{{taskList}}%'`);
    await db.execute(sql`ALTER TABLE cabin_info ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0`);
    await db.execute(sql`
      WITH ranked AS (
        SELECT id, ROW_NUMBER() OVER (PARTITION BY category ORDER BY field) - 1 AS rn
        FROM cabin_info
        WHERE sort_order = 0 OR sort_order IS NULL
      )
      UPDATE cabin_info SET sort_order = ranked.rn
      FROM ranked WHERE cabin_info.id = ranked.id
    `);
    const policyCount = await db.execute(sql`SELECT COUNT(*) as cnt FROM policy_sections`);
    const count = parseInt(String((policyCount as any).rows?.[0]?.cnt ?? (policyCount as any)[0]?.cnt ?? "0"));
    if (count === 0) {
      await seedPolicySections();
      log("Policy sections seeded");
    }
    log("Startup migrations complete (Order→Need to Order, taskList removal, cabin_info sort_order, policy_sections)");
  } catch (err) {
    console.error("Startup migration error:", err);
  }

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    console.error("Internal Server Error:", err);

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });

  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true,
    },
    () => {
      log(`serving on port ${port}`);
      startRecurringTaskScheduler();
    },
  );
})();

async function seedPolicySections() {
  const sections = [
    {
      slug: "systems",
      title: "Systems & Software",
      category: "Reservations",
      sortOrder: 0,
      content: `<p>All active platforms used to manage reservations, communication, and property operations.</p>
<div class="sys-grid"><div class="sys-card"><div class="sys-name">Escapia</div><div class="sys-desc">Primary management software</div></div><div class="sys-card"><div class="sys-name">Vrbo</div><div class="sys-desc">Booking platform</div></div><div class="sys-card"><div class="sys-name">Airbnb</div><div class="sys-desc">Booking platform</div></div><div class="sys-card"><div class="sys-name">Savvy</div><div class="sys-desc">Booking platform</div></div><div class="sys-card"><div class="sys-name">Heaven's Cabins Website</div><div class="sys-desc">Direct booking platform</div></div><div class="sys-card"><div class="sys-name">BookingPal</div><div class="sys-desc">Airbnb ↔ Escapia integration</div></div><div class="sys-card"><div class="sys-name">RueBaRue</div><div class="sys-desc">Guest guidebook</div></div><div class="sys-card"><div class="sys-name">Vonix Voice</div><div class="sys-desc">Phone system</div></div><div class="sys-card"><div class="sys-name">Vonix Flex</div><div class="sys-desc">Text messaging platform</div></div><div class="sys-card"><div class="sys-name">Besty AI</div><div class="sys-desc">Automated messaging & upsells</div></div><div class="sys-card"><div class="sys-name">Resort Cleaning</div><div class="sys-desc">Cleaning company software</div></div><div class="sys-card"><div class="sys-name">Ring</div><div class="sys-desc">Cabin cameras</div></div><div class="sys-card"><div class="sys-name">Gmail</div><div class="sys-desc">Email service</div></div><div class="sys-card"><div class="sys-name">Adobe Sign</div><div class="sys-desc">Rental agreement delivery</div></div><div class="sys-card"><div class="sys-name">ChatGPT</div><div class="sys-desc">AI guest reply assistant</div></div><div class="sys-card"><div class="sys-name">Yale / August</div><div class="sys-desc">Door lock software</div></div><div class="sys-card"><div class="sys-name">JotForm</div><div class="sys-desc">Guest feedback & photos (non-emergency)</div></div></div>`,
    },
    {
      slug: "vendors",
      title: "Vendors",
      category: "Reservations",
      sortOrder: 1,
      content: `<h3 class="sub-title">Supply Orders</h3>
<div class="vendor-grid"><div class="vendor-tag"><span class="vendor-num">01</span>A&amp;W Supply (AWOS.com) — garbage bags, all-purpose cleaner</div><div class="vendor-tag"><span class="vendor-num">02</span>Amazon — general supplies</div><div class="vendor-tag"><span class="vendor-num">03</span>American Hospitality (ahscompany.com) — bedding</div></div>
<h3 class="sub-title">Maintenance Vendors</h3>
<div class="vendor-grid"><div class="vendor-tag"><span class="vendor-num">01</span>Josh Stuart — full-time maintenance tech</div><div class="vendor-tag"><span class="vendor-num">02</span>Christia Rearick</div><div class="vendor-tag"><span class="vendor-num">03</span>Ridge Valley Heat &amp; Air</div><div class="vendor-tag"><span class="vendor-num">04</span>Gary Moyer Plumbing</div><div class="vendor-tag"><span class="vendor-num">05</span>Stanbery Electrical (James / Michael)</div><div class="vendor-tag"><span class="vendor-num">06</span>Sevier Fire &amp; Safety</div><div class="vendor-tag"><span class="vendor-num">07</span>Clearview Window Cleaning</div><div class="vendor-tag"><span class="vendor-num">08</span>Mountaineer Cleaning &amp; Maintenance</div><div class="vendor-tag"><span class="vendor-num">09</span>Canter Power Systems (Generators)</div><div class="vendor-tag"><span class="vendor-num">10</span>Sevier County Glass &amp; Mirror</div><div class="vendor-tag"><span class="vendor-num">11</span>Clearview Security</div><div class="vendor-tag"><span class="vendor-num">12</span>Volunteer Billiards — gaming repair &amp; purchases</div><div class="vendor-tag"><span class="vendor-num">13</span>D&amp;J Enterprises — gaming repair</div><div class="vendor-tag"><span class="vendor-num">14</span>Thompson Propane</div><div class="vendor-tag"><span class="vendor-num">15</span>Marsh Propane</div><div class="vendor-tag"><span class="vendor-num">16</span>Dardens Hot Tub Repair</div><div class="vendor-tag"><span class="vendor-num">17</span>Mack Holt — firewood, ice/snow melt, landscaping</div><div class="vendor-tag"><span class="vendor-num">18</span>Valley Pools &amp; Spas</div><div class="vendor-tag"><span class="vendor-num">19</span>Utilities Inc — Jason (Chalet Village Water)</div><div class="vendor-tag"><span class="vendor-num">20</span>Ownby Gas Service — Johnny Ownby</div><div class="vendor-tag"><span class="vendor-num">21</span>Chimney Titans — Josh</div><div class="vendor-tag"><span class="vendor-num">22</span>Top Septic Service — Josh &amp; Heidi</div><div class="vendor-tag"><span class="vendor-num">23</span>First Response Fire Systems — sprinklers</div><div class="vendor-tag"><span class="vendor-num">24</span>Outdoor Spas</div><div class="vendor-tag"><span class="vendor-num">25</span>Spectrum</div><div class="vendor-tag"><span class="vendor-num">26</span>Comcast</div><div class="vendor-tag"><span class="vendor-num">27</span>Tri County Appliance</div><div class="vendor-tag"><span class="vendor-num">28</span>All About Bugs</div><div class="vendor-tag"><span class="vendor-num">29</span>Russells Pest Control</div><div class="vendor-tag"><span class="vendor-num">30</span>Sevier County Electric System</div><div class="vendor-tag"><span class="vendor-num">31</span>Gatlinburg Water</div><div class="vendor-tag"><span class="vendor-num">32</span>Smoky Mountain Grocery — Tim</div><div class="vendor-tag"><span class="vendor-num">33</span>Shultz Lawn Care</div></div>`,
    },
    {
      slug: "new-reservations",
      title: "New Reservations",
      category: "Reservations",
      sortOrder: 2,
      content: `<p>All new reservations are first reviewed in <code>Stay@HeavensCabins.com</code>.</p>
<h3 class="sub-title">Initial Review (All Platforms)</h3>
<ol class="steps"><li>Review the dates. If check-in is within 24 hours, treat as last-minute — continue below.</li><li>Review the calendar for any oddities.</li><li>Log into Resort Cleaning and adjust any cleans — last-minute bookings often don't flow in time.</li><li>Email the cleaning company so they can adjust/plan accordingly.</li><li>Verify no scheduled maintenance (internal or external) is impacted.</li><li>Proceed to the platform-specific steps below.</li></ol>
<h3 class="sub-title">Vrbo / Website / Savvy</h3>
<ol class="steps"><li>Open the reservation and review "Reservation Notes" for unanswered questions.</li><li>If a website booking, reply via email. If Vrbo, reply via the Vrbo dashboard.</li></ol>
<h3 class="sub-title">Airbnb</h3>
<ol class="steps"><li>Review notes in Escapia.</li><li>Process payment in full as cash: <em>Folio → Payment → Payment Type: Cash → Amount Due Type: Current Balance → Save.</em></li><li>An automated message requesting the guest's email is sent. Once they reply, update the email on file.</li></ol>
<div class="callout warning"><span class="callout-icon">⚠️</span><div>Ensure the email is formatted correctly — no leading/trailing spaces and no trailing periods.</div></div>
<h4 class="sub-sub">Editing an Airbnb Reservation</h4>
<p>Airbnb and Escapia figures must match exactly. This applies when a guest submits a change request or when an exception fee is added.</p>
<div class="callout danger"><span class="callout-icon">🚨</span><div><strong>Important:</strong> Always validate the rate before accepting a guest-initiated change request in Airbnb. The auto-populated rate is often incorrect and lower than the actual rate.</div></div>
<h4 class="sub-sub">Adding Fees (Airbnb)</h4>
<ol class="steps compact"><li>Go into the reservation in Airbnb.</li><li>Press "Send or Request Money" → "Request Money" → "Extra Services."</li><li>Enter amount and comment (e.g., "refundable pet deposit"). Press "Next" → "Request."</li><li>Go into Escapia → Booking(s) → Open → add charge to match Airbnb → Save.</li><li>Process payment: <em>Folio → Payment → Cash → Current Balance → Save.</em></li></ol>
<h4 class="sub-sub">Airbnb Reservation Did Not Flow to Escapia</h4>
<div class="callout warning"><span class="callout-icon">⚠️</span><div>A double booking can occur. It is rare, but if it happens, escalate to management immediately. This can only happen with Airbnb because calendar updates take a few minutes.</div></div>
<p>Manually add the reservation into Escapia, matching all info in Airbnb/BookingPal exactly — especially rate info and cleaning fee. Obtain the guest's email directly and resend the rental agreement as a non-Airbnb reservation.</p>
<h3 class="sub-title">Phone / Email Reservations</h3>
<ol class="steps compact"><li>Go into the reservation grid and select the guest's requested dates.</li><li>Right-click the highlighted section → "Quick Quote."</li><li>Verify everything looks correct. If overriding a standard policy, click "Ignore Rate Settings."</li><li>In the two Market Category dropdowns: select EscapiaNET and InterCoastal Net Designs.</li><li>Add travel insurance or applicable fees if needed (pet deposit, underage deposit, etc.).</li><li>Press "Continue" → "New Guest" → fill in name, cell phone, email → "Save Guest" → "Reserve."</li><li>Open the new reservation. Send the "Update Payment Info" email from Escapia so the guest can add a card.</li></ol>`,
    },
    {
      slug: "reservation-edits",
      title: "Reservation Edits",
      category: "Reservations",
      sortOrder: 3,
      content: `<div class="callout info"><span class="callout-icon">ℹ️</span><div>All Airbnb procedures below apply to reservations made after <strong>10/27/2025</strong>. Call management to discuss older reservations. (Note: this line no longer applies after 9/12/2026.)</div></div>
<h3 class="sub-title">Airbnb — Removing Nights</h3>
<ol class="steps compact"><li>If the change request comes from the guest: decline it (the rate will likely be incorrect), then create your own with the correct figures.</li><li>Press "Change Reservation" in the guest's Airbnb reservation.</li><li>Update the dates and manually calculate the cost of the night(s) being removed.</li><li>Update the accommodation cost: original cost minus cost of removed night(s).</li><li>Press "Send Request."</li><li>Send the guest a message in Airbnb: <em>"Hey [Name]. I sent the modification request to remove the night(s). You must accept the change request to update your reservation. Thank you!"</em></li><li>Leave the notification email in the inbox as a task reminder.</li><li>Once accepted, go to Escapia → Booking(s) → Open. Remove the night and update Rent Charge: select Rent radial → Override → input new rent → Save.</li><li>Process refund: <em>Folio → Refund → Refund Method: Check → select Folio box → Generate Refund.</em></li></ol>
<h3 class="sub-title">Airbnb — Adding Nights</h3>
<ol class="steps compact"><li>Decline guest-initiated change request if rate is incorrect; send your own with correct figures.</li><li>Press "Send or Request Money" → "Request money" → "Change dates or guests" → "Change Reservation."</li><li>Update dates. Airbnb will auto-populate a cost — do not use it. Calculate the correct cost manually.</li><li>Input the new Accommodation Cost and press "Send Request."</li><li>Notify the guest in Airbnb: <em>"I sent the modification request to add the night(s). You must accept the change request. Thank you!"</em></li><li>Leave the notification email in the inbox as a task reminder.</li><li>Once accepted: go to Escapia → Booking(s) → Open. Add night, update Rent Charge via Override.</li><li>Process payment: <em>Folio → Payment → Cash → Current Balance → Save.</em></li></ol>
<div class="callout danger"><span class="callout-icon">🚨</span><div><strong>Important:</strong> The figures in Airbnb must match Escapia exactly. Always validate the rate before accepting any guest-initiated change request — the auto-populated rate is almost always incorrect and much lower than the actual rate. Reach out to management to verify the accurate rate.</div></div>
<p>Any changes in Airbnb must also be made in Escapia manually. Edits we initiate must be accepted by the guest before payment is processed and dates are adjusted. If the guest does not accept, manually revert in Escapia. Process payments as cash, refunds as check.</p>`,
    },
    {
      slug: "cancelations",
      title: "Cancelations",
      category: "Reservations",
      sortOrder: 4,
      content: `<div class="policy-box"><div class="policy-label">Cancelation Policy — All Platforms Except Airbnb</div><p>Cancelations or shortened stays made more than 60 days prior to arrival: <strong>full refund</strong>.</p><p>Cancelations or changes made within 60 days of arrival: <strong>non-refundable</strong>. No-shows forfeit all monies paid. Change of date is treated the same as a cancelation.</p></div>
<div class="policy-box"><div class="policy-label">Cancelation Policy — Airbnb</div><p><strong>Within 24 hours of booking</strong> (check-in ≥ 30 days out): full refund.</p><p><strong>More than 30 days before check-in</strong> (after 24-hr grace period): 50% refund of total reservation, plus full refund of taxes.</p><p><strong>Less than 30 days before check-in</strong>: non-refundable. Taxes only are refunded.</p></div>
<h3 class="sub-title">Processing Cancelations — Vrbo / Website</h3>
<p>Determine refund eligibility: more than 60 days out = full refund; within 60 days = non-refundable. Use <a href="http://www.timeanddate.com/date/dateadd.html" target="_blank">timeanddate.com</a> if needed.</p>
<div class="callout warning"><span class="callout-icon">📋</span><div>Travel insurance is typically only refundable within 10 days of purchase (15–30 days in certain states).</div></div>
<ol class="steps compact"><li>Open reservation in Escapia. Press "Cancel Reservation" → OK.</li><li>Cancelation Reason: select "Customer changed their mind" (only this one).</li><li>Add a period (.) in the Notes field.</li><li><strong>Not eligible for refund:</strong> select "Keep unprocessed rent and tax" → Continue. Skip to Step 7.</li><li><strong>Eligible for refund:</strong> select "Remove unprocessed rent and tax" → Continue.</li><li>Open Folio tab → Refund → Refund Method: Credit Card → select card → select correct Terminal (Heaven's Cabins or MMPD) → check Folio box → Generate Refund. Escalate if error.</li><li>Go to Events/Correspondence → Send Reservation Correspondence → Email → Reservations → Cancelation → Generate and Send.</li><li>Forward cancelation email to <code>Patrick@HeavensCabins.com</code> with cabin name and dates.</li></ol>
<h3 class="sub-title">Processing Cancelations — Airbnb</h3>
<p>Airbnb cancelations auto-cancel in Escapia. You will receive 3 emails (Airbnb, Escapia, BookingPal).</p>
<ol class="steps compact"><li>Open reservation in both Escapia and Airbnb.</li><li>Go to Booking tab in Escapia → Open. Override rental numbers to match Airbnb "Guest Paid" section (Rent + Cleaning Fee).</li><li>Save and Close.</li><li>Open Folio → Refund → Refund Method: Check → check Folio box → Generate Refund.</li><li>Forward cancelation email to <code>Patrick@HeavensCabins.com</code> with cabin name and dates.</li></ol>`,
    },
    {
      slug: "credit-future-stay",
      title: "Credit Toward Future Stay",
      category: "Reservations",
      sortOrder: 5,
      content: `<h3 class="sub-title">Offering the Credit</h3>
<p>Note the credit in the reservation notes, date the note, and include your name. Send the guest the following message:</p>
<div class="message-template">Please accept this message as confirmation of your credit in the amount of <strong>$XXXX</strong>, to be used towards a future stay with Heaven's Cabins. This credit must be used within 3 years of the <strong>[cancelation date]</strong>. When rebooking, please reference your original reservation number: <strong>RES-XXXX</strong>. Let us know if you have any questions.</div>
<div class="callout info"><span class="callout-icon">ℹ️</span><div>If a guest is looking to use a credit, escalate to management before proceeding — the cabin owner affects how the credit is handled.</div></div>
<h3 class="sub-title">Applying the Credit</h3>
<div class="callout warning"><span class="callout-icon">⚠️</span><div>Always escalate to Matt before processing. This process only applies when the new RENT is greater than the original. If not, discuss further before proceeding.</div></div>
<ol class="steps compact"><li>Cancel the original reservation and create a new one for the new dates in Escapia.</li><li>Open both reservations with their Booking tabs.</li><li>Calculate: new RENT − old RENT = adjustment. Repeat for SERVICE FEE.</li><li>Override RENT and SERVICE FEE on the new reservation with the adjusted figures.</li><li>If the guest paid the cleaning fee on the original reservation, delete the CLEANING FEE on the new one.</li><li>Verify: (new total before adjustments) − (old total) = new total after credits.</li><li>Add notes to both reservations documenting the credit applied and the corresponding reservation numbers.</li><li>Send updated correspondence to the guest.</li></ol>`,
    },
    {
      slug: "refunds",
      title: "Refunds",
      category: "Reservations",
      sortOrder: 6,
      content: `<p>Refunds take <strong>5–7 business days</strong> to appear in a guest's account.</p>
<div class="callout danger"><span class="callout-icon">🚨</span><div>Always select the correct terminal when processing a refund — <strong>Heaven's Cabins</strong> or <strong>MMPD</strong>.</div></div>`,
    },
    {
      slug: "payments",
      title: "Payments",
      category: "Reservations",
      sortOrder: 7,
      content: `<p>Most payments are handled automatically by Escapia's Automated Payments system, processed in bulk once per day around noon EST.</p>
<p><strong>Accepted methods:</strong> Credit/debit cards (Amex, Visa, Mastercard, Discover) only. No checks, cash, Venmo, PayPal, or money transfers.</p>
<p>A daily email to <code>Stay@HeavensCabins.com</code> reports any issues (declines, etc.). Review the Overdue Payments tab in Escapia's Automated Payments section. Guests get 3 automated retry attempts over 3 days.</p>
<h3 class="sub-title">Processing Payments Manually</h3>
<ol class="steps compact"><li>Open the reservation → Folio tab → Payment button.</li><li>The system will pre-populate the amount owed, or enter a custom amount: set "Amount Due Type" to "User Entered Amount."</li><li>Select the card from the Saved Cards list. If adding a new card: press "Manage Payment Account" → "New Payment Account" → fill in info → Save.</li><li>Press "Submit Payment."</li></ol>
<div class="callout info"><span class="callout-icon">ℹ️</span><div>If a new card has the same last 4 digits as an existing card, the system flags it as a duplicate. Workaround: add a placeholder card → delete the old card → add the new card → delete the placeholder.</div></div>`,
    },
    {
      slug: "besty-upsells",
      title: "Besty Upsells",
      category: "Operations",
      sortOrder: 8,
      content: `<p>Besty identifies calendar gaps and offers discounts to guests on adjacent nights. Messages start 27 days before arrival. The system offers <strong>30% off</strong> the average nightly rate of their reservation.</p>
<h3 class="sub-title">Vrbo Upsells</h3>
<ol class="steps compact"><li>Go to the ROI tab in Besty. Identify cabin, guest name, and added date(s).</li><li>Delete the calendar hold in Escapia: right-click hold → "Cancel Hold" → OK.</li><li>Open the reservation → Booking → Open. Add the night and adjust dates/nights.</li><li>Adjust the Rent Charge by adding the extra-night amount from the Besty email.</li><li>Press "Save and Close."</li><li>If travel insurance is on the reservation: ask the guest if they want the new night included. If not, call Escapia Support (877-238-2287) to update the coverage amount.</li><li>Process payment for the additional night. If multiple cards are on file, confirm which to charge.</li><li>Go to Events/Correspondence → Send Reservation Correspondence → Email → Reservations → Reservation Update → Generate and Send.</li><li>In Besty ROI tab, press "Done."</li></ol>
<h3 class="sub-title">Airbnb Upsells</h3>
<div class="callout info"><span class="callout-icon">ℹ️</span><div>Applies to reservations after 10/27/2025. For Airbnb, guests reply to the Besty message rather than clicking a link. You must then manually process the change in Airbnb.</div></div>
<ol class="steps compact"><li>Once the guest confirms: go to Airbnb reservation → "Send or Request Money" → "Request money" → "Change dates or guests" → "Change Reservation."</li><li>Update dates. Do not use Airbnb's auto-populated cost.</li><li>Add the Besty upsell night cost to the original reservation amount. Input that as the new Accommodation Cost → "Send Request."</li><li>Message the guest: <em>"I made the updates and sent the modification request. You must accept the change request to update your reservation. Thank you!"</em></li><li>Leave notification email in inbox as a follow-up task.</li><li>Once accepted: Escapia → Booking(s) → Open. Add the night, update Rent Charge via Override → Save and Close.</li><li>Process payment: <em>Folio → Payment → Cash → Current Balance → Save.</em></li><li>Delete emails when complete.</li></ol>
<h3 class="sub-title">Website Upsells</h3>
<ol class="steps compact"><li>Go to the ROI tab in Besty. Identify cabin, guest, and added date(s).</li><li>Delete the calendar hold in Escapia (right-click → Cancel Hold).</li><li>Open reservation → Booking → Open. Take a screenshot of current figures before editing.</li><li>Add the night. Adjust dates and "Nights."</li><li>Adjust Rent Charge: add extra-night amount from Besty email. <em>Do not use the figure shown in Besty's ROI tab.</em></li><li>Override the Service Fee to match the original reservation (use your screenshot or Events/Correspondence tab for reference). No additional service fee is charged for the extra night.</li><li>Press "Save and Close." Cross-reference the Besty ROI tab to confirm charge amounts match.</li><li>If travel insurance is present and the stay is far enough out, advise the guest the total will be slightly higher due to travel insurance. Template: <em>"We wanted to give you a heads up that the quoted price will be slightly higher due to the travel insurance on your reservation. The total for the extra night (with travel insurance) is $[amount]."</em></li><li>If guest is currently in the cabin, call Escapia Support (877-238-2287) to update travel insurance to the original amount.</li><li>Process payment for additional night. Confirm which card to use if multiple are on file.</li><li>Events/Correspondence → Send Reservation Correspondence → Email → Reservation Update → Generate and Send.</li><li>In Besty ROI tab, press "Done."</li></ol>`,
    },
    {
      slug: "guest-communication",
      title: "Guest Communication",
      category: "Operations",
      sortOrder: 9,
      content: `<h3 class="sub-title">Mass Guest Communication</h3>
<p>Mass messages are sent through Besty via the "Broadcast" tab.</p>
<h4 class="sub-sub">Common Reasons to Send</h4>
<ul class="bullets"><li>Cable or internet outage</li><li>Power outage</li><li>Road closures</li><li>Weather advisories (wind, snow, rain, mudslides, burn bans)</li><li>Cabin-specific issues</li></ul>
<h4 class="sub-sub">How to Send</h4>
<ol class="steps compact"><li><strong>Listings:</strong> All Listings (all cabins), Individual Listings, or Listing Sets (preset groups).</li><li><strong>Owner Status:</strong> Always set to "All Stays."</li><li><strong>Send Message Via:</strong> Text (preferred for urgent items) or Email.</li><li><strong>Guest Status:</strong> Current stays / Current and all upcoming / Arrival within a custom range / Stay dates within a custom range.</li><li>Write the message. Press "Previous Broadcast" to reference past messages as templates. Be specific and thorough — more detail reduces follow-up questions.</li></ol>
<h4 class="sub-sub">Message Templates by Situation</h4>
<div class="card"><div class="card-title">❄️ Freezing Temperatures</div><div class="message-template">Hello all guests — temperatures will be below freezing today/tonight, which could lead to frozen pipes and water loss. To help prevent this, please leave multiple faucets dripping and keep vanity doors open to allow heat to reach the pipes. If pipes freeze, water will be unavailable until they thaw naturally. Thank you, Heaven's Cabins.</div></div>
<div class="card"><div class="card-title">🌨️ Winter Weather Alert</div><div class="message-template">Please review the special weather statement issued by NWS: [NWS link]. Reminder: 4-wheel drive and/or snow chains are needed on all mountain roads when snow or ice conditions are present. Primary roads are treated and plowed first; secondary roads are treated after. Stock up on food and supplies in case overnight weather makes the road impassable the next day.</div></div>
<div class="card"><div class="card-title">💨 High Wind / Burn Ban</div><div class="message-template">There is a burn ban in effect due to HIGH WINDS and LOW HUMIDITY. Do not use firepits and never leave them unattended. Secure all items on the deck: hot tub covers, cushions, etc. Bring loose items inside. There is a chance of power outages — report directly to the electric company at 865-453-2887 and email us at Stay@HeavensCabins.com. View the outage map at SCES.net.</div></div>
<div class="card"><div class="card-title">🌊 Water Main Break</div><div class="message-template">Please disregard if you currently have water. There is a water main break in Chalet Village. Once water is restored it may come out brown — flush lines until clear. A boil water advisory is in effect until further notice. We will send another message when the advisory has been lifted.</div></div>
<div class="card"><div class="card-title">💡 Power Outage</div><div class="message-template">There is a power outage affecting your area. It has been reported to the power company and they are aware. The electric company does not share restoration estimates. We will keep you updated as we receive information.</div></div>
<div class="card"><div class="card-title">📺 Cable Outage</div><div class="message-template">There is currently a widespread internet and TV outage affecting the Gatlinburg area. The cable provider is aware and working to restore service. We apologize for the inconvenience. If your services are working normally, please disregard this message.</div></div>
<div class="card"><div class="card-title">✅ Cable Outage Resolved</div><div class="message-template">The internet/TV outage has been resolved. If your service is still not working, try resetting: Unplug the modem and router, wait 60 seconds, plug back in. For TV: unplug the cable box, wait 60 seconds, plug back in (or press the reset button and select "Reboot"). Let us know if you need further help.</div></div>
<div class="card"><div class="card-title">🔥 Burn Ban</div><div class="message-template">A VERY HIGH Fire Danger warning has been issued for the City of Gatlinburg and surrounding areas. An outdoor burn ban is in effect, including brush piles, wood fire pits, charcoal grills, bonfires, and campfires. Gas grills and gas fire pits are still permitted. This ban remains in effect until significant rainfall is received.</div></div>
<h3 class="sub-title">Automated Communication Flow</h3>
<h4 class="sub-sub">Airbnb</h4>
<ol class="steps compact"><li><strong>At booking:</strong> Confirmation message in Airbnb platform + text via Escapia/Adobe Sign.</li><li><strong>Check-in info:</strong> Message in Airbnb + text 7 days prior and 1 day prior (RueBaRue). Separate message for cabins with pools.</li><li><strong>Check-out instructions:</strong> Airbnb message sent 1 day before check-out.</li></ol>
<h4 class="sub-sub">All Other Platforms (Vrbo, Website, Savvy, Phone/Email)</h4>
<ol class="steps compact"><li><strong>At booking:</strong> Confirmation email from Escapia (unit-specific template) + Rental agreement email from Escapia/Adobe Sign.</li><li><strong>1st Payment Notification:</strong> Confirmation or issue email from Escapia.</li><li><strong>2nd Payment Reminder:</strong> Reminder email sent 3 days prior to final payment due date.</li><li><strong>30-Day Countdown:</strong> Email from Escapia (unit-specific template).</li><li><strong>2nd Payment Notification:</strong> Confirmation or issue email.</li><li><strong>Check-in Information:</strong> Email sent 8 days prior (unit-specific) + RueBaRue text 7 days and 1 day prior.</li><li><strong>Check-out Instructions:</strong> Emailed 1 day before check-out.</li></ol>`,
    },
    {
      slug: "maintenance",
      title: "Maintenance",
      category: "Operations",
      sortOrder: 10,
      content: `<p>Create maintenance tasks in Escapia as issues arise. Contact Josh Stuart (full-time maintenance tech) as the first point of contact for on-site needs.</p>
<h3 class="sub-title">Current Guest Issues — Quick Reference</h3>
<h4 class="sub-sub">Ice Maker Not Working</h4>
<p>The ice maker bin is likely not set properly. The metal arm must be fully lowered. Even a slight raise will stop ice production. Have the guest reset the bin all the way back in its slot.</p>
<h4 class="sub-sub">HVAC</h4>
<p>Ask the guest to describe the issue: Is air blowing from vents? Is it cool or warm? Note that thermostats have limits set — lowest cool is 68°F, highest heat is 78°F.</p>
<h4 class="sub-sub">Electrical</h4>
<p>Check breakers (note: tripped breakers must be turned off first, then back on). Check GFCI outlets — most commonly found in kitchens, bathrooms, and outdoors. Press "Test" then "Reset."</p>
<h4 class="sub-sub">Propane (Firepits, Fireplaces, Grills)</h4>
<p>Propane levels are tracked by satellite — the propane company is alerted when levels are low. Running out of propane is unlikely unless a monitor or gauge has failed. Send the guests the troubleshooting videos first.</p>
<h4 class="sub-sub">Garbage Disposal</h4>
<p>Check for jammed blades (unplug first). Check the breaker panel for a tripped breaker. Press the small red reset button on the bottom of the disposal.</p>`,
    },
    {
      slug: "spectrum",
      title: "Spectrum / Cable",
      category: "Operations",
      sortOrder: 11,
      content: `<p><strong>Bulk cable remote orders:</strong> Call Property Support at <strong>877-647-7732</strong>.</p>
<p>When scheduling a service call, update the phone number on the account to your cell phone — their callback system is automated and cannot navigate our phone system.</p>
<p>When asked for your name, say <strong>"Andre or Lauren Therrien."</strong></p>
<p><strong>Have ready:</strong> Account number, service address, zip code (37738), Security code: 1275 or "Bella."</p>`,
    },
    {
      slug: "lost-found",
      title: "Lost & Found",
      category: "Procedures",
      sortOrder: 12,
      content: `<p>See the Communication Templates document for the guest-facing response. Internally, the cleaning company drops items at the local UPS Store every Wednesday. The UPS Store (865-428-7225) will contact the guest for shipping payment.</p>`,
    },
    {
      slug: "bed-bug",
      title: "Bed Bug Treatment",
      category: "Procedures",
      sortOrder: 13,
      content: `<p><strong>Schedule:</strong> Treat every 10 days for 3 treatments, then every 4 weeks for 6 months. Treat all rooms.</p>
<div class="callout danger"><span class="callout-icon">🚨</span><div>CimeXa Insecticide Dust can irritate skin. Always wear gloves during application.</div></div>
<h3 class="sub-title">First Treatment</h3>
<ol class="steps compact"><li>Remove all bedding from all beds. Bag and seal linen for housekeepers to take. Ensure bags are sealed.</li><li>Remove and discard all bed bug encasements from mattresses and box springs (bag before removing).</li><li>Remove pillowcase encasements — wash and dry on the hottest settings. Also wash bed scarfs.</li><li>Visually inspect room, mattress, and box spring. Vacuum any active bed bugs and surrounding area. Clean the vacuum thoroughly after.</li><li>Remove mattress and box springs from frame and lean against wall. Pull frame away from wall. Mix Crossfire concentrate: 13oz to 1 gallon water. Spray entire bed frame (head/foot boards, rails, legs — all sides) and pillows.</li><li>Spray entire mattress and box spring — all sides with extra attention to folds. Mattress should be damp, not soaked.</li><li>Remove drawers from nightstands. Spray inside, outside, back, and underneath.</li><li>Spray a 5-foot perimeter around the bed: walls, trim, floor, and all upholstered items (chairs, curtains).</li><li>Remove all light switch and outlet covers. Use CimeXa Dust with hand duster bulb — insert straw behind each plate and puff in dust. (Dust is first-treatment only.)</li><li>Puff CimeXa Dust behind wall decor corners if easily removable.</li><li>Once bed frame is dry: lightly brush CimeXa Dust onto all frame surfaces the mattress contacts using a 2″ paintbrush.</li><li>Use Crossfire Aerosol Can with straw to spray gaps between baseboards and walls/floors, and any hard-to-reach areas.</li><li>Once mattress is dry: install new Mattress Safe Bed Encasement per instructions (zipper must be hooked and zip-tied closed). Repeat for box springs with Twin size Box Spring Encasements.</li><li>Place box springs back on frame. Install an Active Guard Twin Liner on each (like a fitted sheet).</li><li>Wrap box springs with new stretchy Box Spring Cover (King size).</li><li>Place encased mattress on box springs. Install Active Guard King Liner.</li><li>Install new Utopia Mattress Pad/Cover on top of the liner.</li><li>Return laundered encasements to pillows.</li></ol>
<h3 class="sub-title">2nd and 3rd Treatments</h3>
<ol class="steps compact"><li>Remove mattress and box springs from frame (do NOT remove encasements — remove mattress pad and liner only to spray encasement). Spray entire bed frame all sides. Spray pillows.</li><li>Spray entire mattress and box spring surfaces on top of encasements.</li><li>Spray inside, outside, back, and underneath of nightstand drawers.</li><li>Spray 5-foot perimeter around bed and all upholstered items.</li><li>Once dry, reinstall box springs and mattress. Reinstall Active Guard Liners, Box Spring Cover, and Mattress Pad.</li><li>Use Crossfire Aerosol Can to spray baseboard gaps.</li></ol>
<h3 class="sub-title">Ongoing Treatments (Every 4 Weeks)</h3>
<ol class="steps compact"><li>Remove sheets only. Spray mattress and box springs on top of encasements. No need to remove bed from frame. Spray under the bed focusing on furniture legs.</li><li>Use the Aerosol Can straw along the edge where mattress/box spring meets the bed frame.</li><li>Spray bed frame, headboards, footboards, and nightstand exteriors.</li><li>Use Aerosol Can for baseboards if needed.</li></ol>`,
    },
    {
      slug: "situational",
      title: "Situational Items",
      category: "Procedures",
      sortOrder: 14,
      content: `<h3 class="sub-title">Bears Breaking Car Windows</h3>
<ol class="steps compact"><li>Request all videos of the incident.</li><li>Recommend they file a police report (insurance may require it).</li></ol>
<h4 class="sub-sub">Police Contacts</h4>
<ul class="bullets"><li>Gatlinburg Police Dept (non-emergency): (865) 436-5181</li><li>Sevier County Sheriff's Office: (865) 453-5506</li></ul>
<h4 class="sub-sub">Auto Glass Vendors</h4>
<ul class="bullets"><li><strong>(865) 973-4650</strong> — Smoky Mountain Auto Glass — will come to cabin</li><li><strong>(865) 773-0405</strong> — A Touch of Class Auto Glass — must drive to Sevierville</li><li><strong>865-410-1894</strong> — Jarhead Auto Glass</li><li><strong>(865) 722-4991</strong> — Volunteer Auto Glass</li></ul>
<h3 class="sub-title">Troubleshooting</h3>
<p>See the Communication Templates document for guest-facing troubleshooting scripts for: fireplace pilot light, cable/TV, firepit, Keurig, hot tub jets, hot tub overheating, and hot tub not heating.</p>`,
    },
  ];

  for (const section of sections) {
    await db.insert(policySections).values(section);
  }
}

async function executeRecurringTaskRun() {
  try {
    const result = await runRecurringTaskCreation();
    const timestamp = new Date().toLocaleString("en-US", { timeZone: "America/New_York" });
    await storage.setSetting("recurring_auto_run_last", timestamp);
    log(`[SCHEDULER] Recurring task auto-check complete: ${result.createdCount} created, ${result.skippedAlreadyOpenCount} already open, ${result.skippedNotDueCount} not due`);

    if (result.createdCount > 0) {
      const triggerData: TriggerData = {
        cabinId: "",
        cabinName: "",
        task: "",
        notes: "",
        priority: "",
        status: "",
        assignedTo: "",
        type: "Recurring",
        comment: "",
        photoCount: 0,
        createdCount: result.createdCount,
      };
      await processEmailTrigger("recurring_tasks_auto_created", triggerData, "system (automated)");
    }
  } catch (err) {
    console.error("[SCHEDULER] Recurring task auto-check failed:", err);
  }
}

function startRecurringTaskScheduler() {
  setTimeout(() => {
    log("[SCHEDULER] Running initial recurring task check on startup...");
    executeRecurringTaskRun();
  }, 10000);

  function getMsUntilTargetET(targetHour: number): number {
    const now = new Date();
    const etString = now.toLocaleString("en-US", { timeZone: "America/New_York", hour12: false });
    const [datePart, timePart] = etString.split(", ");
    const [hours, minutes, seconds] = timePart.split(":").map(Number);

    const etNowMs = hours * 3600000 + minutes * 60000 + seconds * 1000;
    const targetMs = targetHour * 3600000;
    const msInDay = 24 * 3600000;
    let ms = targetMs - etNowMs;
    if (ms <= 0) ms += msInDay;
    return ms;
  }

  function scheduleNextRun() {
    const msUntilRun = getMsUntilTargetET(6);

    log(`[SCHEDULER] Next recurring task check scheduled in ${Math.round(msUntilRun / 60000)} minutes (6:00 AM ET)`);
    setTimeout(() => {
      log("[SCHEDULER] Running scheduled 6:00 AM ET recurring task check...");
      executeRecurringTaskRun();
      scheduleNextRun();
    }, msUntilRun);
  }

  scheduleNextRun();
}
