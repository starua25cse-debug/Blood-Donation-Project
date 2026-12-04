export function getLocalTodayISO(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Dhaka",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
}

export function maskNidNumber(nid: string): string {
  const cleaned = nid.trim();
  if (cleaned.length <= 4) return cleaned;
  const visibleTail = cleaned.slice(-4);
  const maskedPrefix = "•".repeat(Math.min(8, cleaned.length - 4));
  return `${maskedPrefix}${visibleTail}`;
}
