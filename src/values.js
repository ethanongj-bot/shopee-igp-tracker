export function normalizePair(affiliateId, email) {
  const id = typeof affiliateId === "string" ? affiliateId.trim() : "";
  const address = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!id || id.length > 128 || address.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(address)) {
    return null;
  }
  return { id, address };
}

export function base64Url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

