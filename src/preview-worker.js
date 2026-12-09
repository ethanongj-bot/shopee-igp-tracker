import { createWorker } from "./worker.js";

const headers = Array(25).fill("");
for (const [index, name] of Object.entries({
  0: "Affiliate ID", 1: "Creator name", 4: "Email", 6: "Total Valid Posts", 7: "Cycle No.", 9: "Deadline", 10: "Posts in Cycle", 11: "Posts Left",
  13: "Payment?", 14: "Eligible for new cycle?", 15: "Date of Rejection", 19: "Instagram Cross-Post", 20: "Facebook Cross-Post",
  23: "Latest Total Cross-Post Payout ($)"
})) headers[Number(index)] = name;

const row = Array(25).fill("");
for (const [index, value] of Object.entries({
  0: "00123", 1: "Jamie Tan", 4: "creator@example.test", 6: "32", 7: "2", 9: "2027-01-10", 10: "2", 11: "28",
  13: "Payment Due", 20: "20", 23: "S$100"
})) row[Number(index)] = value;

const ineligibleRow = [...row];
ineligibleRow[0] = "00234";
ineligibleRow[13] = "";
ineligibleRow[14] = "No";
ineligibleRow[15] = "2026-12-01";

const sample = {
  tracker: async () => [headers, row, ineligibleRow],
  overview: async () => "5 Dec 2026",
  refreshDates: async () => [["2026-12-05"], ["2026-12-06"]],
  submissions: async () => [["Affiliate ID", "Cross-posted to FB Videos", "Cross-posted to IG Videos"], ["00123", "20", ""], ["00234", "20", ""]]
};

export default createWorker(() => sample);
