export const PRIORITY_COLORS: Record<string, string> = {
  Emergency: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
  High: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300",
  Med: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300",
  Low: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  Info: "bg-gray-100 text-gray-700 dark:bg-gray-800/30 dark:text-gray-300",
};

export const STATUS_COLORS: Record<string, string> = {
  New: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
  Complete: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  "Need to Order": "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300",
  Ordered: "bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-300",
  "MCM Maint": "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-300",
  "Info Only": "bg-gray-100 text-gray-700 dark:bg-gray-800/30 dark:text-gray-300",
  "Schedule with Vendor Needed": "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  Escalated: "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300",
  Active: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
  Inactive: "bg-gray-100 text-gray-600 dark:bg-gray-800/30 dark:text-gray-400",
};
