import type {
  AttachedTag,
  FileUpload,
  TagChatChart,
  TagChatSemanticData,
  TagChatTable,
  TagChatTableCell,
} from "../../types.js";
import type {
  Tag as RequestTag,
  LinkedFile,
  TagChatRequest,
  TagChatResponse,
  UpdatedTagContent,
} from "../api/tag-chat.js";
import type { File as WorkspaceFile, Tag } from "../store.js";

export function buildRequest(
  workspaceId: string,
  instruction: string,
  selected: AttachedTag[],
  attachments: FileUpload[],
  workspaceTags: Tag[],
  files: WorkspaceFile[],
): TagChatRequest {
  const linked = new Map<string, LinkedFile>();
  const uploads = attachments.map(({ name, gcsUrl }, i) => {
    if (!gcsUrl) throw new Error(`Finish uploading ${name} before sending.`);
    const id = `upload-${i}`;
    linked.set(id, { id, name, gcsUrl });
    return id;
  });

  const tags = selected.map(({ id }) => {
    const tag = workspaceTags.find((item) => item.id === id);
    if (!tag?.content?.length)
      throw new Error("Select a tag with slide content.");
    const fileIds = tag.fileIds ?? [];
    for (const key of fileIds) {
      const file = files.find((item) => item.id === key);
      const gcsUrl = file?.url || file?.gcsUrl;
      if (!file || !gcsUrl)
        throw new Error(`Check the files linked to ${tag.name}.`);
      linked.set(key, { id: key, name: file.name, gcsUrl });
    }
    return {
      id,
      name: tag.name,
      content: tag.content,
      slideMetadata: tag.slideMetadata,
      fileIds: [...fileIds, ...uploads],
    };
  });

  return {
    presentation_id: workspaceId,
    source_mode: "search",
    user_text: instruction,
    tags,
    linked_files: [...linked.values()],
  };
}

function grid(item: UpdatedTagContent, tagName: string): TagChatTable {
  const { suggestions, slideId, slideIndex, shapeId, shapeType } = item;
  const cells = suggestions.flatMap((row, rowIndex) =>
    row.map(
      ({ value, oldValue, citation }, colIndex): TagChatTableCell => ({
        rowIndex,
        colIndex,
        value,
        ...(oldValue !== value && { oldValue }),
        ...(citation && { citation }),
      }),
    ),
  );
  return {
    cells,
    rowCount: suggestions.length,
    colCount: suggestions[0].length,
    metadata: { tagName, slideId, slideIndex, shapeId, shapeType },
  };
}

export function reviewData(
  response: TagChatResponse,
  tags: RequestTag[],
): TagChatSemanticData {
  const tables: TagChatTable[] = [];
  const charts: TagChatChart[] = [];
  let totalChanges = response.text_refinements.length;
  for (const update of response.updated_tags) {
    const tag = tags.find((item) => item.id === update.id);
    for (const item of update.content) {
      if (!item.suggestions.length) continue;
      const table = grid(item, tag?.name ?? update.name ?? update.id);
      // Match the snapshot submitted with this request, even if the user retagged while waiting.
      table.metadata.hostRevision = tag?.content.find(
        (shape) =>
          shape.slideId === item.slideId &&
          shape.shapeId === item.shapeId &&
          shape.shapeType === item.shapeType,
      )?.hostRevision;
      const changes = table.cells.filter(
        (cell) => cell.oldValue !== undefined,
      ).length;
      if (!changes) continue;
      totalChanges += changes;
      if (item.shapeType === "chart") {
        const { cells, ...rest } = table;
        charts.push({ ...rest, excelCells: cells });
      } else if (item.shapeType === "table") tables.push(table);
    }
  }

  const summary = [
    totalChanges
      ? `${totalChanges} proposed change${totalChanges === 1 ? "" : "s"}.`
      : "No changes proposed.",
    ...(response.questions ?? []),
    ...(response.warnings ?? []),
  ].join("\n\n");

  return {
    summary,
    tables,
    charts,
    textRefinements: response.text_refinements.map((edit) => ({
      ...edit,
      hostRevision: tags
        .flatMap((tag) => tag.content)
        .find(
          (shape) =>
            shape.slideId === edit.slideId &&
            shape.shapeId === edit.shapeId &&
            shape.shapeType === "text",
        )?.hostRevision,
    })),
    schemaVersion: 1,
    hasUpdates: totalChanges > 0,
    updatedTagsCount: response.updated_tags.length,
    totalChanges,
  };
}

export function citationNumbers(data: TagChatSemanticData) {
  const numbers = new Map<string, number>();
  const cells = [
    ...data.tables.flatMap((table) => table.cells),
    ...data.charts.flatMap((chart) => chart.excelCells),
  ];
  for (const { citation } of cells) {
    if (citation && !numbers.has(citation))
      numbers.set(citation, numbers.size + 1);
  }
  return numbers;
}
