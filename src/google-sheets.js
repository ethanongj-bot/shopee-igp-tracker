import { base64Url } from "./values.js";

const tokenUrl = "https://oauth2.googleapis.com/token";
const encoder = new TextEncoder();
let tokenCache;

function encodeJson(value) {
  return base64Url(encoder.encode(JSON.stringify(value)));
}

async function exchangeToken(credential) {
  const account = JSON.parse(credential);
  const now = Math.floor(Date.now() / 1000);
  const payload = encodeJson({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets.readonly",
    aud: tokenUrl,
    iat: now,
    exp: now + 3600
  });
  const message = `${encodeJson({ alg: "RS256", typ: "JWT" })}.${payload}`;
  const pem = account.private_key.replace(/-----[^-]+-----|\s/g, "");
  const privateKey = Uint8Array.from(atob(pem), (character) => character.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "pkcs8", privateKey, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]
  );
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(message));
  const response = await fetch(tokenUrl, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${message}.${base64Url(new Uint8Array(signature))}`
    })
  });
  if (!response.ok) {
    console.warn("Google OAuth request failed", response.status);
    throw new Error("Google authentication failed.");
  }
  const result = await response.json();
  if (!result.access_token || !Number.isFinite(result.expires_in)) throw new Error("Invalid Google token response.");
  tokenCache = { credential, value: result.access_token, expires: Date.now() + (result.expires_in - 60) * 1000 };
  return result.access_token;
}

export function googleSheets(env) {
  const credential = env.GOOGLE_SERVICE_ACCOUNT;

  async function readValues(spreadsheetId, range, valueRenderOption = "FORMATTED_VALUE") {
    const query = new URLSearchParams({ valueRenderOption, dateTimeRenderOption: "SERIAL_NUMBER" });
    const path = `/values/${encodeURIComponent(range)}?${query}`;
    const result = await fetchSheets(spreadsheetId, path, credential);
    return result.values ?? [];
  }

  return {
    tracker() {
      return readValues(env.TRACKER_SHEET_ID, "'[3] Performance Tracking (TT)'!B2:Z");
    },
    async overview() {
      return (await readValues(env.TRACKER_SHEET_ID, "'Overview'!C2"))[0]?.[0];
    },
    refreshDates() {
      return readValues(env.TRACKER_SHEET_ID, "'Summary'!C3:C4", "UNFORMATTED_VALUE");
    },
    submissions() {
      return readValues(env.SUBMISSION_SHEET_ID, "'TT x IGP Content Submission Form'!AJ1:AL");
    }
  };
}

async function fetchSheets(spreadsheetId, path, credential) {
  if (!credential || !spreadsheetId) throw new Error("Google Sheets access is not configured.");
  const token = tokenCache?.credential === credential && tokenCache.expires > Date.now()
    ? tokenCache.value : await exchangeToken(credential);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}${path}`;
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    console.warn("Google Sheets request failed", response.status);
    throw new Error("Google Sheets request failed.");
  }
  return response.json();
}
