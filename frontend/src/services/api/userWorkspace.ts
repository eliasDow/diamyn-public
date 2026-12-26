// userWorkspace.ts - UserWorkspace-related API calls
import { ENDPOINTS } from "../../constants";
import { ApiCore } from "./core.js";

export async function fetchOrCreateUserWorkspace(
  userId: string,
  fileHash: string,
  fileName: string,
): Promise<{ id: string }> {
  // POST /userWorkspaces/fetch-or-create
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/fetch-or-create`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, fileHash, fileName }),
    },
  );
  const workspace = await response.json();
  if (!workspace || typeof workspace.id !== "string" || !workspace.id) {
    throw new Error("Missing workspace ID");
  }
  return workspace;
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
