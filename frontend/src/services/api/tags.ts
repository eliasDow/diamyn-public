// tags.ts - Tag-related API calls
import { ENDPOINTS } from "../../constants";
import { ApiCore } from "./core.js";

/**
 * Normalizes content to unified contentRows format for API consistency
 */
function normalizeContentForAPI(content: any[]): any[] {
  return content
    .filter((item) => {
      // Filter out items with empty content
      if (!item.content) return false;
      if (typeof item.content === "string" && item.content.trim() === "")
        return false;
      return true;
    })
    .map((item) => {
      if (item.shapeType === "table" && Array.isArray(item.content)) {
        // Convert table 2D array to contentRows
        return {
          ...item,
          contentRows: item.content.map((row: any[], rowIndex: number) => ({
            rowIndex,
            cells: row.map((cell: any, columnIndex: number) => ({
              columnIndex,
              value: typeof cell === "string" ? cell : cell.text || "",
            })),
          })),
          // Remove the old content field to avoid confusion
          content: undefined,
        };
      } else if (item.shapeType === "chart" && item.content?.cells) {
        // Convert chart cells to contentRows
        const contentRows = [];
        for (let row = 0; row < item.content.rowCount; row++) {
          const rowCells = item.content.cells
            .filter((cell: any) => cell.rowIndex === row)
            .sort((a: any, b: any) => a.colIndex - b.colIndex)
            .map((cell: any, columnIndex: number) => ({
              columnIndex,
              value: cell.value || "",
            }));
          contentRows.push({ rowIndex: row, cells: rowCells });
        }
        return {
          ...item,
          contentRows,
          // Keep chart-specific metadata and preserve series data
          chartType: item.content.chartType,
          seriesCount: item.content.seriesCount,
          // Preserve original series data from COM event for chart updates
          series: item.content.series,
          // Remove the old content field to avoid confusion
          content: undefined,
        };
      } else if (item.shapeType === "text" && item.content) {
        // Keep text content as-is in the content field
        return {
          ...item,
          content: item.content,
        };
      }

      // Return other content types as-is
      return item;
    });
}

export async function fetchTags(userWorkspaceId: string) {
  // GET /userWorkspaces/:id/tags
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/tags`,
    {
      method: "GET",
    },
  );
  return response.json();
}

export async function createTag(userWorkspaceId: string, tagData: any) {
  // Transform content to unified structure before sending to API
  const normalizedTagData = {
    ...tagData,
    content: normalizeContentForAPI(tagData.content || []),
  };

  // POST /userWorkspaces/:id/tags
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/tags`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(normalizedTagData),
    },
  );
  return response.json();
}

export async function updateTag(
  userWorkspaceId: string,
  tagId: string,
  tagData: any,
) {
  // Only normalize content if it's provided, to prevent data loss on partial updates
  let normalizedTagData = { ...tagData };

  if ("content" in tagData) {
    normalizedTagData.content = normalizeContentForAPI(tagData.content || []);
  }

  // PUT /userWorkspaces/:id/tags/:tagId
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/tags/${tagId}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(normalizedTagData),
    },
  );
  return response.json();
}

export async function deleteTag(userWorkspaceId: string, tagId: string) {
  // DELETE /userWorkspaces/:id/tags/:tagId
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
  // POST /userWorkspaces/:id/tags/:tagId/link-files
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
  // POST /userWorkspaces/:id/tags/:tagId/unlink-files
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

export async function reorderTags(userWorkspaceId: string, tagOrder: string[]) {
  // POST /userWorkspaces/:id/tags/reorder
  const response = await ApiCore.authenticatedFetch(
    `${ENDPOINTS.USER_WORKSPACES}/${userWorkspaceId}/tags/reorder`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tagOrder }),
    },
  );
  return response.json();
}
export {};
