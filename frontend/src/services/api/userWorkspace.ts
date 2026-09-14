// userWorkspace.ts - UserWorkspace-related API calls
import { ENDPOINTS } from "../../constants";
import { ApiCore } from "./core.js";

export async function fetchOrCreateUserWorkspace(
  userId: string,
  fileHash: string,
  fileName: string,
) {
  // POST /userWorkspaces/fetch-or-create
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/fetch-or-create`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, fileHash, fileName }),
    },
  );
  if (!response.ok) throw new Error("Failed to fetch or create UserWorkspace");
  return response.json();
}

export async function updateUserWorkspaceContent(
  userWorkspaceId: string,
  content: any,
) {
  // PUT /userWorkspaces/:id/content
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/content`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
    },
  );
  if (!response.ok) throw new Error("Failed to update UserWorkspace content");
  return response.json();
}

export async function addConversationToUserWorkspace(
  userWorkspaceId: string,
  conversationId: string,
) {
  // POST /userWorkspaces/:id/conversations/add
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/conversations/add`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId }),
    },
  );
  if (!response.ok)
    throw new Error("Failed to add conversation to UserWorkspace");
  return response.json();
}
export {};
