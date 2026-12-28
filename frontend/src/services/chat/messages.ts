import type { AttachedTag, ChatMessage, FileUpload } from "../../types.js";
import { getFileExtension } from "../../utils/file-utils.js";
import { ConversationsApi, type SavedMessage } from "../api/conversations.js";

export function createFileMessages(files: FileUpload[]): ChatMessage[] {
  return files.map(({ name, size, file, gcsUrl }) => ({
    role: "user",
    content: { text: `Uploaded file: ${name}` },
    timestamp: new Date(),
    type: "file",
    fileInfo: {
      name,
      size,
      type: file.type,
      extension: getFileExtension(name),
      gcsUrl,
    },
  }));
}

export function createTextMessage(
  text: string,
  attachedTags: AttachedTag[] = [],
): ChatMessage {
  return {
    role: "user",
    type: "text",
    content: { text },
    timestamp: new Date(),
    attachedTags: attachedTags.length ? attachedTags : undefined,
  };
}

export async function sendFileMessages(
  conversationId: string,
  files: FileUpload[],
) {
  for (const { name, size, file, gcsUrl } of files) {
    try {
      await ConversationsApi.addMessage(
        conversationId,
        `Uploaded file: ${name}`,
        "user",
        [{ name, size, type: file.type, gcsUrl }],
      );
    } catch {
      throw new Error(`Failed to send file: ${name}`);
    }
  }
}

export async function sendTextMessage(
  conversationId: string,
  text: string,
  tags: AttachedTag[] = [],
) {
  try {
    await ConversationsApi.addMessage(conversationId, text, "user", [], tags);
  } catch {
    throw new Error("Failed to send message");
  }
}

function timestamp(created: SavedMessage["createdAt"]) {
  if (!created) return undefined;
  const date =
    typeof created === "string"
      ? new Date(created)
      : new Date(
          ("seconds" in created ? created.seconds : created._seconds) * 1000,
        );
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export function transformLoadedMessages(
  messages: SavedMessage[],
): ChatMessage[] {
  return messages.map(
    ({ content, role, createdAt, attachments, attachedTags }) => {
      const file = attachments?.[0];
      const name = file?.name || file?.filename || "file";
      return {
        role: role === "user" ? "user" : "llm",
        content:
          typeof content === "string"
            ? { text: content }
            : {
                ...content,
                citations: new Map(Object.entries(content.citations ?? {})),
              },
        timestamp: timestamp(createdAt),
        type: file ? "file" : "text",
        fileInfo: file
          ? {
              name,
              size: file.size ?? 0,
              type: file.type || "application/octet-stream",
              extension: getFileExtension(name),
              gcsUrl: file.gcsUrl || file.url,
            }
          : undefined,
        attachedTags,
      };
    },
  );
}
