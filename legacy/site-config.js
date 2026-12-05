/*
 * Site settings — the only file you need to edit to switch things on.
 * Leave a value as "" to keep that feature off.
 */
window.TTM_CONFIG = {
  // Google Apps Script web-app URL (see integrations/README.md).
  // Every strategy-call application and every Razorpay payment is POSTed here,
  // saved to your Google Sheet, and emailed to you.
  LEAD_WEBHOOK_URL: "",

  // Meta (Facebook/Instagram) Pixel ID, e.g. "123456789012345".
  META_PIXEL_ID: "",

  // Google Analytics 4 measurement ID, e.g. "G-XXXXXXXXXX".
  GA4_ID: "G-PGHCC7DJXE",

  // WhatsApp number (country code, no +) used for follow-up buttons.
  WHATSAPP_NUMBER: "917848942021",

  // Supabase (login, admin panel, first-party analytics + leads). Publishable key: safe in the browser.
  SUPABASE_URL: "https://wvlivgyvuvtjejlxxllv.supabase.co",
  SUPABASE_KEY: "sb_publishable_jJk1Jro0dGCTcf2AcEMkAA_Xx21PAOO",
};
