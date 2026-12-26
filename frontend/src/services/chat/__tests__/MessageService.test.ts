import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ChatMessage,
  FileUpload as FileUploadType,
} from "../../../types.js";
import { ConversationsApi } from "../../api/conversations.js";
import { MessageService } from "../MessageService.js";

// Mock dependencies
vi.mock("../../api/conversations.js", () => ({
  ConversationsApi: {
    addMessage: vi.fn(),
  },
}));

vi.mock("../../../components/ui/Toast.js", () => ({
  showToast: vi.fn(),
}));

describe("MessageService", () => {
  let messageService: MessageService;

  beforeEach(() => {
    vi.clearAllMocks();
    messageService = MessageService.getInstance();
  });

  describe("createFileMessages", () => {
    it("should create file messages from uploaded files", () => {
      const mockFiles: FileUploadType[] = [
        {
          file: new File(["test"], "test.xlsx", {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          }),
          name: "test.xlsx",
          size: 1024,
          uploaded: true,
          gcsUrl: "https://storage.googleapis.com/test/file.xlsx",
        },
      ];

      const messages = messageService.createFileMessages(mockFiles);

      expect(messages).toHaveLength(1);
      expect(messages[0]).toMatchObject({
        role: "user",
        content: {
          text: "Uploaded file: test.xlsx",
        },
        type: "file",
        fileInfo: {
          name: "test.xlsx",
          size: 1024,
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          extension: ".xlsx",
          gcsUrl: "https://storage.googleapis.com/test/file.xlsx",
        },
      });
      expect(messages[0].timestamp).toBeInstanceOf(Date);
    });
  });

  describe("createTextMessage", () => {
    it("should create text message", () => {
      const message = messageService.createTextMessage("Hello world");

      expect(message).toMatchObject({
        role: "user",
        content: {
          text: "Hello world",
        },
        type: "text",
      });
      expect(message.timestamp).toBeInstanceOf(Date);
    });

    it("should create text message with attached tags", () => {
      const attachedTags = [
        {
          id: "tag1",
          name: "Tag 1",
          associatedFileIds: [],
          filesExpanded: false,
        },
      ];

      const message = messageService.createTextMessage("Hello", attachedTags);

      expect(message.attachedTags).toEqual(attachedTags);
    });
  });

  describe("sendTextMessage", () => {
    it("should send text message successfully", async () => {
      vi.mocked(ConversationsApi.addMessage).mockResolvedValue({
        content: {
          text: "Hello",
        },
        role: "user",
      });

      await messageService.sendTextMessage("conv-123", "Hello");

      expect(ConversationsApi.addMessage).toHaveBeenCalledWith(
        "conv-123",
        "Hello",
        "user",
        [],
        [],
      );
    });

    it("should handle send text message failure", async () => {
      vi.mocked(ConversationsApi.addMessage).mockRejectedValue(
        new Error("Network error"),
      );

      await expect(
        messageService.sendTextMessage("conv-123", "Hello"),
      ).rejects.toThrow("Failed to send message");
    });
  });

  describe("transformLoadedMessages", () => {
    it("should transform API messages to ChatMessage format", async () => {
      const apiMessages = [
        {
          role: "user",
          content: {
            text: "Hello",
          },
          createdAt: { seconds: 1609459200 }, // Firestore timestamp format
        },
        {
          role: "llm",
          content: {
            text: "Hi there",
            citations: { source1: 1 },
            textRefinements: [
              {
                shapeId: 1,
                originalText: "old",
                suggestedText: "new",
                reasoning: "Updated source",
              },
            ],
          },
          createdAt: { _seconds: 1609459260 },
        },
      ];

      const messages =
        await messageService.transformLoadedMessages(apiMessages);

      expect(messages).toHaveLength(2);
      expect(messages[0]).toMatchObject({
        role: "user",
        content: {
          text: "Hello",
        },
        type: "text",
      });
      expect(messages[0].timestamp).toEqual(new Date(1609459200 * 1000));

      expect(messages[1]).toMatchObject({
        role: "llm",
        content: {
          text: "Hi there",
        },
        type: "text",
      });
      expect(messages[1].content.citations).toBeInstanceOf(Map);
      expect(messages[1].content.citations?.get("source1")).toBe(1);
      expect(messages[1].content.textRefinements).toEqual([
        {
          shapeId: 1,
          originalText: "old",
          suggestedText: "new",
          reasoning: "Updated source",
        },
      ]);
    });

    it("should handle file attachments", async () => {
      const apiMessages = [
        {
          role: "user",
          content: {
            text: "File uploaded",
          },
          attachments: [
            {
              name: "document.pdf",
              size: 2048,
              type: "application/pdf",
              gcsUrl: "https://storage.googleapis.com/file.pdf",
            },
          ],
          createdAt: new Date().toISOString(),
        },
      ];

      const messages =
        await messageService.transformLoadedMessages(apiMessages);

      expect(messages[0]).toMatchObject({
        role: "user",
        content: {
          text: "File uploaded",
        },
        type: "file",
        fileInfo: {
          name: "document.pdf",
          size: 2048,
          type: "application/pdf",
          extension: ".pdf",
          gcsUrl: "https://storage.googleapis.com/file.pdf",
        },
      });
    });
  });

  describe("shouldShowCitations", () => {
    it("should return true when message has citations", () => {
      const message: ChatMessage = {
        role: "llm",
        content: {
          text: "Message with citations",
          citations: new Map([["source1", 1]]),
        },
        timestamp: new Date(),
        type: "text",
      };

      expect(messageService.shouldShowCitations(message)).toBe(true);
    });

    it("should return false when message has no citations", () => {
      const message: ChatMessage = {
        role: "llm",
        content: {
          text: "Message without citations",
        },
        timestamp: new Date(),
        type: "text",
      };

      expect(messageService.shouldShowCitations(message)).toBe(false);
    });
  });

  describe("shouldShowTextRefinements", () => {
    it("should return true when message has text refinements", () => {
      const message: ChatMessage = {
        role: "llm",
        content: {
          text: "Message with refinements",
          textRefinements: [
            {
              shapeId: 1,
              originalText: "old",
              suggestedText: "new",
              reasoning: "Updated source",
            },
          ],
        },
        timestamp: new Date(),
        type: "text",
      };

      expect(messageService.shouldShowTextRefinements(message)).toBe(true);
    });

    it("should return false when message has no text refinements", () => {
      const message: ChatMessage = {
        role: "llm",
        content: {
          text: "Message without refinements",
        },
        timestamp: new Date(),
        type: "text",
      };

      expect(messageService.shouldShowTextRefinements(message)).toBe(false);
    });
  });
});
