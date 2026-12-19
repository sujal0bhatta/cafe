// =============================================================
// CAFE CONFIGURATION
// Edit the values below to customize your cafe's QR menu.
// =============================================================

export const CAFE_CONFIG = {
  // Name of your cafe (shown at the top of the menu)
  cafeName: "Roast & Crumb Cafe",

  // WhatsApp number WITH country code (no +, spaces, or dashes).
  // Examples:
  //   India (+91):  "919876543210"
  //   Nepal (+977): "9779800000000"
  //   USA (+1):     "15551234567"
  whatsappNumber: "9779713300962",

  // Currency symbol shown next to prices on the menu
  currency: "₹",

  // Deployed Google Apps Script Web App URL (/exec) returning menu JSON
  menuApiUrl:
    "https://script.google.com/macros/s/AKfycbxcUYvZsEH7fN8wRfMSiTDRLPSoT_dwOrPymYlr85xwgK_n83XjsPE-MsT24JZ7hvO3Zg/exec",

  // Cloudinary unsigned upload configuration (no API secrets here)
  cloudinary: {
    cloudName: "thgjzkcx",
    uploadPreset: "cafe_menu_upload",
    folder: "cafe-menu",
    maxFileSizeMB: 5,
  },
};
