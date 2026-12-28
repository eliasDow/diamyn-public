import { ENDPOINTS } from "../../constants";
import { ApiCore } from "./core.js";

import type { Tag } from "../store.js";

export type NewTag = Pick<
  Tag,
  "name" | "label" | "content" | "source" | "slideMetadata" | "fileIds"
>;
export type TagName = Pick<Tag, "name" | "label">;

export async function fetchTags(userWorkspaceId: string) {
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/tags`,
    {
      method: "GET",
    },
  );
  return response.json();
}

export async function createTag(
  userWorkspaceId: string,
  tagData: NewTag,
): Promise<Tag> {
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/tags`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(tagData),
    },
  );
  return response.json();
}

export async function updateTag(
  userWorkspaceId: string,
  tagId: string,
  tagData: TagName,
) {
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/tags/${tagId}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(tagData),
    },
  );
  return response.json();
}

export async function deleteTag(userWorkspaceId: string, tagId: string) {
  await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/tags/${tagId}`,
    {
      method: "DELETE",
    },
  );
}

export async function linkFilesToTag(
  userWorkspaceId: string,
  tagId: string,
  fileIds: string[],
) {
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/tags/${tagId}/link-files`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileIds }),
    },
  );
  return response.json();
}

export async function unlinkFilesFromTag(
  userWorkspaceId: string,
  tagId: string,
  fileIds: string[],
) {
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/tags/${tagId}/unlink-files`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileIds }),
    },
  );
  return response.json();
}
