import { createWorker } from "./worker.js";

const headers = Array(25).fill("");
for (const [index, name] of Object.entries({
  0: "Affiliate ID", 4: "Email", 7: "Cycle No.", 9: "Deadline", 10: "Posts in Cycle", 11: "Posts Left",
  13: "Payment?", 19: "Instagram Cross-Post", 20: "Facebook Cross-Post",
  23: "Latest Total Cross-Post Payout ($)", 24: "Remaining $ of Cross-Posts to Payout"
})) headers[Number(index)] = name;

const row = Array(25).fill("");
for (const [index, value] of Object.entries({
  0: "00123", 4: "creator@example.test", 7: "2", 9: "2026-12-06", 10: "30", 11: "0",
  13: "Payment Due", 20: "20", 23: "S$100", 24: "S$100"
})) row[Number(index)] = value;

const sample = {
  tracker: async () => [headers, row],
  overview: async () => "5 Dec 2026",
  refreshDates: async () => [["2026-12-05"], ["2026-12-06"]],
  submissions: async () => [["Affiliate ID", "Cross-posted to FB Videos", "Cross-posted to IG Videos"], ["00123", "20", ""]]
};

export default createWorker(() => sample);
