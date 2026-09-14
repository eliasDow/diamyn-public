// ABOUTME: Manages file and tag attachments for chat interface
// ABOUTME: Handles attachment validation, limits, conversions, and state management

import { showToast } from "../../components/ui/Toast.js";
import type {
  AttachedFile,
  AttachedTag,
  AttachmentState,
} from "../../types/chat.js";

export class AttachmentManager {
  private static instance: AttachmentManager;
  private static readonly ATTACHMENT_LIMIT = 3;

  private constructor() {}

  static getInstance(): AttachmentManager {
    if (!AttachmentManager.instance) {
      AttachmentManager.instance = new AttachmentManager();
    }
    return AttachmentManager.instance;
  }

  /**
   * Checks if attachment limit has been reached
   */
  private checkAttachmentLimit(
    attachedFiles: AttachedFile[],
    attachedTags: AttachedTag[],
  ): boolean {
    const totalItems = attachedFiles.length + attachedTags.length;
    if (totalItems >= AttachmentManager.ATTACHMENT_LIMIT) {
      showToast(
        `You can attach up to ${AttachmentManager.ATTACHMENT_LIMIT} items per message.`,
        "info",
      );
      return false;
    }
    return true;
  }

  /**
   * Converts any file object to AttachedFile interface
   */
  private convertToAttachedFile(file: any): AttachedFile {
    return {
      id: file.id,
      name: file.name,
      size: file.size || 0,
      type: file.type || "application/octet-stream",
      extension: file.extension || "",
      gcsUrl: file.gcsUrl,
    };
  }

  /**
   * Attaches a file to the current attachment state
   */
  attachFile(file: any, currentState: AttachmentState): AttachmentState {
    if (
      !this.checkAttachmentLimit(
        currentState.attachedFiles,
        currentState.attachedTags,
      )
    ) {
      return currentState;
    }

    if (!currentState.attachedFiles.some((f) => f.id === file.id)) {
      const attachedFile = this.convertToAttachedFile(file);
      return {
        ...currentState,
        attachedFiles: [...currentState.attachedFiles, attachedFile],
      };
    }
    return currentState;
  }

  /**
   * Removes a file from the current attachment state
   */
  removeFile(fileId: string, currentState: AttachmentState): AttachmentState {
    return {
      ...currentState,
      attachedFiles: currentState.attachedFiles.filter((f) => f.id !== fileId),
    };
  }

  /**
   * Attaches a tag to the current attachment state
   */
  attachTag(tag: any, currentState: AttachmentState): AttachmentState {
    if (
      !this.checkAttachmentLimit(
        currentState.attachedFiles,
        currentState.attachedTags,
      )
    ) {
      return currentState;
    }

    if (!currentState.attachedTags.some((t) => t.id === tag.id)) {
      const attachedTag: AttachedTag = {
        id: tag.id,
        name: tag.name,
        associatedFileIds: tag.fileIds || [],
        filesExpanded: false,
      };
      return {
        ...currentState,
        attachedTags: [...currentState.attachedTags, attachedTag],
      };
    }
    return currentState;
  }

  /**
   * Removes a tag from the current attachment state
   */
  removeTag(tagId: string, currentState: AttachmentState): AttachmentState {
    const removedTag = currentState.attachedTags.find((t) => t.id === tagId);
    let updatedState = {
      ...currentState,
      attachedTags: currentState.attachedTags.filter((t) => t.id !== tagId),
    };

    // Remove files that were attached via this tag's expansion
    if (removedTag && removedTag.filesExpanded) {
      const tagFileIds = removedTag.associatedFileIds;
      updatedState.attachedFiles = updatedState.attachedFiles.filter((f) => {
        // Keep files that are directly attached or attached via other expanded tags
        const attachedViaOtherTag = updatedState.attachedTags.some(
          (otherTag) =>
            otherTag.filesExpanded && otherTag.associatedFileIds.includes(f.id),
        );
        return !tagFileIds.includes(f.id) || attachedViaOtherTag;
      });
    }

    return updatedState;
  }

  /**
   * Toggles tag expansion and manages associated files
   */
  toggleTagExpansion(
    tagId: string,
    currentState: AttachmentState,
  ): AttachmentState {
    let updatedFiles = [...currentState.attachedFiles];

    const updatedTags = currentState.attachedTags.map((tag) => {
      if (tag.id === tagId) {
        const willExpand = !tag.filesExpanded;

        if (willExpand) {
          // Add associated files
          const tagFiles = currentState.allFiles.filter(
            (f) =>
              tag.associatedFileIds.includes(f.id) &&
              !updatedFiles.some((af) => af.id === f.id),
          );

          // Convert to typed files and add them
          const typedFiles: AttachedFile[] = tagFiles.map((f) => ({
            id: f.id,
            name: f.name,
            size: f.size || 0,
            type: f.type || "application/octet-stream",
            extension: f.extension || "",
            gcsUrl: f.gcsUrl,
          }));

          updatedFiles = [...updatedFiles, ...typedFiles];
        } else {
          // Remove associated files
          updatedFiles = updatedFiles.filter(
            (f) =>
              !tag.associatedFileIds.includes(f.id) ||
              // Keep if attached via other expanded tags
              currentState.attachedTags.some(
                (otherTag) =>
                  otherTag.id !== tagId &&
                  otherTag.filesExpanded &&
                  otherTag.associatedFileIds.includes(f.id),
              ),
          );
        }

        return { ...tag, filesExpanded: willExpand };
      }
      return tag;
    });

    return {
      ...currentState,
      attachedFiles: updatedFiles,
      attachedTags: updatedTags,
    };
  }

  /**
   * Clears all attachments
   */
  clearAllAttachments(currentState: AttachmentState): AttachmentState {
    return {
      ...currentState,
      attachedFiles: [],
      attachedTags: [],
    };
  }

  /**
   * Gets available files (excluding attached ones)
   */
  // getAvailableFiles(allFiles: any[], attachedFiles: AttachedFile[]): any[] {
  //   return allFiles.filter(f => !attachedFiles.some(af => af.id === f.id));
  // }

  /**
   * Gets available tags (excluding attached ones)
   */
  getAvailableTags(allTags: any[], attachedTags: AttachedTag[]): any[] {
    return allTags.filter((t) => !attachedTags.some((at) => at.id === t.id));
  }

  /**
   * Formats file size in human-readable format
   */
  formatFileSize(bytes: number): string {
    const units = ["B", "KB", "MB", "GB"];
    let size = bytes;
    let unitIndex = 0;
    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex++;
    }
    return `${size.toFixed(1)} ${units[unitIndex]}`;
  }

  /**
   * Validates attachment state
   */
  validateAttachments(attachmentState: AttachmentState): {
    isValid: boolean;
    error?: string;
  } {
    const totalAttachments =
      attachmentState.attachedFiles.length +
      attachmentState.attachedTags.length;

    if (totalAttachments === 0) {
      return {
        isValid: false,
        error:
          "Please attach at least one tag with PowerPoint content to start chatting.",
      };
    }

    if (attachmentState.attachedTags.length === 0) {
      return {
        isValid: false,
        error: "Please attach tags with PowerPoint content to start chatting.",
      };
    }

    if (totalAttachments > AttachmentManager.ATTACHMENT_LIMIT) {
      return {
        isValid: false,
        error: `You can attach up to ${AttachmentManager.ATTACHMENT_LIMIT} items per message.`,
      };
    }

    return { isValid: true };
  }

  /**
   * Creates initial attachment state
   */
  createInitialState(
    allFiles: any[] = [],
    allTags: any[] = [],
  ): AttachmentState {
    return {
      attachedFiles: [],
      attachedTags: [],
      allFiles,
      allTags,
    };
  }

  /**
   * Updates the available files and tags in the state
   */
  updateAvailableContent(
    currentState: AttachmentState,
    allFiles: any[],
    allTags: any[],
  ): AttachmentState {
    return {
      ...currentState,
      allFiles,
      allTags,
    };
  }
}
