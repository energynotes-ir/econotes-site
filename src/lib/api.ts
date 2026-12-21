export const staticDataMode = process.env.NEXT_PUBLIC_STATIC_DATA === "1";

const apiBase = (process.env.NEXT_PUBLIC_API_BASE_URL || "/api/v1").replace(/\/$/, "");
const staticDataBase = (process.env.NEXT_PUBLIC_STATIC_DATA_BASE_URL || "/data/api/v1").replace(/\/$/, "");

export function apiUrl(path: string): string {
  const endpoint = path.replace(/^\/+/, "");
  if (staticDataMode) {
    return `${staticDataBase}/${endpoint.split("?", 1)[0]}.json`;
  }
  return `${apiBase}/${endpoint}`;
}

export function snapshotArchiveUrl(snapshotId: string | null, base = staticDataBase): string | null {
  if (!snapshotId || !/^sha256:[a-f0-9]{64}$/.test(snapshotId)) return null;
  const normalizedBase = base.replace(/\/$/, "");
  if (!normalizedBase.endsWith("/api/v1")) return null;
  return `${normalizedBase.slice(0, -"/api/v1".length)}/snapshots/${snapshotId.slice(7)}.json`;
}
