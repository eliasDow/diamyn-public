import type { FileUpload } from "../types.js";
import { getPresentationContext } from "./presentation-context.js";

export interface ConversationData {
  id: string;
  title: string;
}

interface Draft {
  conversationId: string | null;
  conversationTitle: string;
  inputValue: string;
}

function key(name: string) {
  return getPresentationContext().createStorageKey(`diamyn-${name}`);
}

function read<T>(name: string): T | null {
  const value = sessionStorage.getItem(key(name));
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    sessionStorage.removeItem(key(name));
    return null;
  }
}

export class NavigationService {
  private static instance = new NavigationService();
  static getInstance() {
    return this.instance;
  }

  storeCurrentFiles(files: FileUpload[]) {
    const uploaded = files
      .filter((item) => item.uploaded && item.gcsUrl)
      .map(({ file, name, size, gcsUrl }) => ({
        name,
        size,
        gcsUrl,
        type: file.type,
      }));
    sessionStorage.setItem(key("current-files"), JSON.stringify(uploaded));
  }

  getCurrentFiles(): FileUpload[] {
    const files =
      read<{ name: string; size: number; type: string; gcsUrl: string }[]>(
        "current-files",
      );
    if (!Array.isArray(files)) return [];
    return files
      .filter((item) => item.gcsUrl)
      .map(({ name, size, type, gcsUrl }) => ({
        name,
        size,
        gcsUrl,
        uploaded: true,
        file: new File([], name, { type }),
      }));
  }

  clearCurrentFiles() {
    sessionStorage.removeItem(key("current-files"));
  }

  storeCurrentConversationState(state: Draft) {
    sessionStorage.setItem(
      key("current-conversation-state"),
      JSON.stringify(state),
    );
  }

  getCurrentConversationState() {
    return read<Draft>("current-conversation-state");
  }

  storeSelectedConversation(conversation: ConversationData) {
    this.clearCurrentFiles();
    this.storeCurrentConversationState({
      conversationId: conversation.id,
      conversationTitle: conversation.title,
      inputValue: "",
    });
  }

  clearStoredData() {
    this.clearCurrentFiles();
    sessionStorage.removeItem(key("current-conversation-state"));
  }
}
