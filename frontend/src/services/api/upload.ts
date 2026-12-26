import { ENDPOINTS } from "../../constants.js";
import { ApiCore } from "./core.js";
import { fetchWithTimeout, requireSuccess } from "./http.js";

export const SOURCE_EXTENSIONS = ".txt,.md,.csv,.pdf,.xlsx";

export function sourceError(file: File): string | undefined {
  const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  if (!SOURCE_EXTENSIONS.split(",").includes(extension)) {
    return "Choose a PDF, XLSX, CSV, TXT or Markdown file.";
  }
  if (!file.size || file.size > 10_000_000) {
    return "Choose a nonempty file up to 10 MB.";
  }
  return undefined;
}

interface Reservation {
  upload_url: string;
  gcs_url: string;
  content_type: string;
}

export async function uploadSource(file: File) {
  const error = sourceError(file);
  if (error) throw new Error(error);

  const response = await ApiCore.authenticatedFetch(
    ENDPOINTS.GENERATE_UPLOAD_URL,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: file.name,
        content_type: file.type || "application/octet-stream",
      }),
    },
  );
  const reservation: Reservation = await response.json();

  // The PUT URL holds a single-use token. Only the stable reference belongs in the workspace.
  await requireSuccess(
    await fetchWithTimeout(
      reservation.upload_url,
      {
        method: "PUT",
        headers: { "Content-Type": reservation.content_type },
        body: file,
      },
      120_000,
    ),
  );

  return {
    name: file.name,
    extension: file.name.slice(file.name.lastIndexOf(".")).toLowerCase(),
    size: file.size,
    url: reservation.gcs_url,
    updated: new Date().toISOString(),
  };
}
