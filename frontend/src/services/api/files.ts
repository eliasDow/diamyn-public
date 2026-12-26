// files.ts - File-related API calls
import type { File as WorkspaceFile } from "../store.js";
import { ENDPOINTS } from "../../constants";
import { ApiCore } from "./core.js";

export async function fetchFiles(
  userWorkspaceId: string,
): Promise<WorkspaceFile[]> {
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/files`,
    {
      method: "GET",
    },
  );
  return response.json();
}

export async function registerUploadedFile(
  userWorkspaceId: string,
  fileData: Omit<WorkspaceFile, "id">,
): Promise<WorkspaceFile> {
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
  fileData: Omit<WorkspaceFile, "id" | "created">,
): Promise<WorkspaceFile> {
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
