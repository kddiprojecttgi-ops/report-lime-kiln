/**
 * strings.js
 * -----------------------------------------------------------------------------
 * Centralized UI text strings for the Lime Kiln Record application.
 * Edit any value below to customize labels, headings, placeholders,
 * buttons, or notification messages without modifying application logic.
 * -----------------------------------------------------------------------------
 */

export const STRINGS = {
  // Page & Brand Header
  appTitle: "ထုံးဖို မှတ်တမ်းစာရင်း",
  brandName: "ထုံးဖို မှတ်တမ်း",

  // Top Header Buttons
  btnReloadPage: "ပြန်လည်စတင်မည်",
  btnPrintPdf: "PDF ထုတ်ရန်",

  // Month abbreviations used for Date format: DD-MMM-YYYY (e.g. 20-Jan-2026)
  monthNamesShort: [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ],

  // Table Section & Column Headers
  tableSectionTitle: "ထုံးဖို မှတ်တမ်းဇယား",
  tableCountTemplate: "စုစုပေါင်း {total} ခုမှ {filtered} ခု ပြသထားသည်",
  paginationSummaryTemplate: "စာမျက်နှာ {page} / {totalPages} ({start}–{end} / {total})",
  btnPrevPage: "ရှေ့စာမျက်နှာ",
  btnNextPage: "နောက်စာမျက်နှာ",
  btnClearFilters: "စစ်ထုတ်မှု ရှင်းမည်",
  btnSortTooltip: "အစီအစဉ်ပြောင်းရန်",

  // Exact Table Column Titles
  colNo: "No",
  colDate: "နေ့စွဲ",
  colTruck: "ကားနံပါတ်",
  colForest: "ထင်းတော",
  colKiln: "ဖိုနံပါတ်",
  colRemarks: "မှတ်ချက်",

  // Column Filter Dropdown Labels
  filterAllOption: "အားလုံး",
  filterSelectedCountTemplate: "{count} ခု ရွေးထား",
  filterStartDateLabel: "မှ",
  filterEndDateLabel: "ထိ",
  filterRemarksPlaceholder: "မှတ်ချက် ရှာရန်...",
  btnClearColumnFilter: "အားလုံး (ရှင်းမည်)",
  btnCloseFilter: "ပိတ်မည်",
  activeFiltersSummaryLabel: "ပေါင်းစပ်စစ်ထုတ်မှု -",

  // Row Fallbacks
  emptyRemarksFallback: "—",

  // Empty & Loading States
  loadingRecordsText: "မှတ်တမ်းများ ခေါ်ယူနေပါသည်...",
  emptyStateTitle: "မှတ်တမ်း မရှိသေးပါ",
  emptyStateDesc: "လက်ရှိတွင် ထုံးဖိုမှတ်တမ်း မရှိသေးပါ။",
  filteredEmptyTitle: "ရှာဖွေမှုနှင့် ကိုက်ညီသော မှတ်တမ်း မတွေ့ပါ",
  filteredEmptyDesc: "စစ်ထုတ်ထားသော စာသားများကို ပြန်လည်ရှင်းလင်းပြီး ထပ်မံကြည့်ရှုပါ။",
  optionEmptyList: "စာရင်းမရှိသေးပါ",

  // Print / PDF Report Labels
  printReportTitle: "ထုံးဖို မှတ်တမ်းစာရင်း အစီရင်ခံစာ",
  printDateLabel: "ထုတ်ယူသည့်နေ့စွဲ -",
  printTotalLabel: "စုစုပေါင်းမှတ်တမ်း -",
  printActiveFiltersLabel: "စစ်ထုတ်မှု -",
  printNoFiltersText: "အားလုံး (စစ်ထုတ်မှုမရှိ)",

  // Supabase Connection / Sync Notices
  syncLocalFallbackNotice: "Supabase ဇယားများ (lime_kiln_records, kiln_dropdown_options) မတွေ့ရသေးပါ သို့မဟုတ် ချိတ်ဆက်ခွင့် မရှိသေးပါ။ လက်ရှိတွင် Browser Local Storage ဖြင့် ယာယီသိမ်းဆည်းထားပါသည်။",
  syncBtnRetry: "Supabase ပြန်ချိတ်မည်",
  syncConnectingStatus: "အင်တာနက်ချိတ်ဆက်နေသည် (ချိတ်မရလျှင် VPN သုံးပါ)",
  syncConnectedStatus: "အင်တာနက်ချိတ်ဆက်ပြီးပြီ",
  syncLocalStatus: "Local Storage (ယာယီ)",
};
