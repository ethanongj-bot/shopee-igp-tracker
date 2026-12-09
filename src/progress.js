const trackerFields = [
  [0, "Affiliate ID"], [4, "Email"], [6, "Total Valid Posts"], [7, "Cycle No."], [9, "Deadline"],
  [10, "Posts in Cycle"], [11, "Posts Left"], [13, "Payment?"], [14, "Eligible for new cycle?"],
  [19, "Instagram Cross-Post"], [20, "Facebook Cross-Post"],
  [23, "Latest Total Cross-Post Payout ($)"]
];
const submissionHeaders = ["Affiliate ID", "Cross-posted to FB Videos", "Cross-posted to IG Videos"];
const singaporeDate = new Intl.DateTimeFormat("en-SG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const cell = (value) => String(value ?? "").trim();

function postCount(value) {
  const text = cell(value);
  if (!/^\d+$/.test(text)) return null;
  const count = Number(text);
  return Number.isSafeInteger(count) ? count : null;
}

function isTrackerDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function payoutAmount(value) {
  const match = cell(value).match(/^(-?)(?:S?\$\s*)?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?$/);
  if (!match) return null;
  const amount = Number(match[1] + match[2].replaceAll(",", "") + (match[3] || ""));
  return Number.isFinite(amount) ? amount : null;
}

function refreshKey(value) {
  if (typeof value === "number" && Number.isFinite(value) && value >= 1) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000);
    return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : "";
  }
  return typeof value === "string" && isTrackerDate(value.trim()) ? value.trim() : "";
}

async function refreshLabel(sheets) {
  try {
    const [[first] = [], [second] = []] = await sheets.refreshDates();
    const start = refreshKey(first);
    const end = refreshKey(second);
    return start && end ? singaporeDate.format(new Date(`${start < end ? start : end}T00:00:00Z`)) : "";
  } catch {
    return "";
  }
}

function confirmedCount(value) {
  if (!cell(value)) return 0;
  const count = postCount(value);
  if (count === null) throw new Error("Invalid cross-post count.");
  return count;
}

function remainingCrossPostPayout(row, instagram, facebook, latestPayout) {
  const totalValidPosts = postCount(row[6]);
  const cycle = postCount(row[7]);
  if (totalValidPosts === null || !cycle || (cell(row[23]) && latestPayout === null)) return null;

  // Use the master sheet's Column X limits and batch size with the verified counts.
  const platformCap = Math.min(30 * cycle, totalValidPosts);
  const eligiblePosts = Math.min(instagram, platformCap) + Math.min(facebook, platformCap);
  const earned = Math.floor(eligiblePosts / 10) * 100;
  return Math.max(0, earned - (latestPayout ?? 0));
}

async function crossPostCounts(row, id, paymentDue, sheets) {
  const entries = await sheets.submissions();
  const headers = entries[0];
  if (!headers || submissionHeaders.some((label, index) => cell(headers[index]) !== label)) {
    throw new Error("Cross-post submission columns have changed.");
  }

  let submittedInstagram = 0;
  let submittedFacebook = 0;
  for (const [affiliateId, fb, ig] of entries.slice(1)) {
    if (cell(affiliateId) !== id) continue;
    submittedFacebook += confirmedCount(fb);
    submittedInstagram += confirmedCount(ig);
  }
  const trackedInstagram = confirmedCount(row[19]);
  const trackedFacebook = confirmedCount(row[20]);
  const showInstagram = submittedInstagram > 0 || trackedInstagram > 0;
  const showFacebook = submittedFacebook > 0 || trackedFacebook > 0;
  if (!showInstagram && !showFacebook) return null;

  const instagram = Math.min(submittedInstagram, trackedInstagram);
  const facebook = Math.min(submittedFacebook, trackedFacebook);
  const latestPayout = payoutAmount(row[23]);
  const remainingPayout = remainingCrossPostPayout(row, instagram, facebook, latestPayout);
  return {
    instagram, facebook, showInstagram, showFacebook, lastUpdated: await refreshLabel(sheets),
    latestPayout, remainingPayout, paymentDue: paymentDue && remainingPayout > 0
  };
}

export async function lookupProgress(sheets, { id, address }) {
  const rows = await sheets.tracker();
  if (rows.length < 2) return { status: "noMatch" };
  if (trackerFields.some(([index, label]) => cell(rows[0][index]) !== label)) {
    throw new Error("Tracker columns have changed.");
  }

  let match;
  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index];
    if (cell(row[0]) !== id || cell(row[4]).toLowerCase() !== address) continue;
    if (!match || cell(row[9]) >= cell(match[9])) match = row;
  }
  if (!match) return { status: "noMatch" };

  const cycle = cell(match[7]);
  const deadline = cell(match[9]);
  const posts = postCount(match[10]);
  const postsLeft = postCount(match[11]);
  if (!cycle || !isTrackerDate(deadline) || posts === null || postsLeft === null) {
    throw new Error("Tracker row is incomplete.");
  }

  const paymentDue = cell(match[13]).toLowerCase() === "payment due";
  const [lastUpdated, crossPosts] = await Promise.allSettled([sheets.overview(), crossPostCounts(match, id, paymentDue, sheets)]);
  return {
    status: "ok",
    lastUpdated: lastUpdated.status === "fulfilled" ? cell(lastUpdated.value) : "",
    progress: {
      creatorName: cell(match[1]), // The tracker range starts at B, so C is index 1.
      notEligibleNextCycle: cell(match[14]).toLowerCase() === "no",
      totalValidPosts: postCount(match[6]),
      cycle, deadline, posts, postsLeft,
      paymentDue,
      crossPosts: crossPosts.status === "fulfilled" ? crossPosts.value : null,
      crossPostsUnavailable: crossPosts.status === "rejected"
    }
  };
}
