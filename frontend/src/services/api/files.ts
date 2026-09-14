// files.ts - File-related API calls
import { ENDPOINTS } from "../../constants";
import { ApiCore } from "./core.js";

export async function fetchFiles(userWorkspaceId: string) {
  // GET /userWorkspaces/:id/files
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/files`,
    {
      method: "GET",
    },
  );
  return response.json();
}

export async function uploadFileToGCS(
  file: File,
  uploadUrl: string,
  contentType?: string,
) {
  // PUT to GCS signed URL
  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": contentType || file.type || "application/octet-stream",
    },
    body: file,
  });
  if (!response.ok) throw new Error("Failed to upload file to GCS");
}

export async function registerUploadedFile(
  userWorkspaceId: string,
  fileData: any,
) {
  // POST /userWorkspaces/:id/files
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/files`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fileData),
    },
  );
  return response.json();
}

export async function deleteFile(userWorkspaceId: string, fileId: string) {
  // DELETE /userWorkspaces/:id/files/:fileId
  await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/files/${fileId}`,
    {
      method: "DELETE",
    },
  );
}

export async function replaceFile(
  userWorkspaceId: string,
  fileId: string,
  fileData: any,
) {
  // PATCH /userWorkspaces/:id/files/:fileId
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/files/${fileId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fileData),
    },
  );
  return response.json();
}
export {};
