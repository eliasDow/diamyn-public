import {
  deleteFile as deleteFileApi,
  fetchFiles,
  registerUploadedFile,
  replaceFile as replaceFileApi,
} from "./api/files.js";
import {
  type NewTag,
  type TagName,
  createTag,
  deleteTag as deleteTagApi,
  fetchTags,
  linkFilesToTag as linkFilesToTagApi,
  unlinkFilesFromTag as unlinkFilesFromTagApi,
  updateTag as updateTagApi,
} from "./api/tags.js";
import { uploadSource } from "./api/upload.js";
import {
  addFile,
  appStore,
  addTag,
  removeFile,
  removeTag,
  setFiles,
  setLoading,
  setTags,
  updateFile,
  updateTag,
} from "./store.js";

class WorkspaceApi {
  async createTag(userWorkspaceId: string, tagData: NewTag) {
    const newTag = await createTag(userWorkspaceId, tagData);
    if (userWorkspaceId === appStore.get().userWorkspaceId) addTag(newTag);
    return newTag;
  }

  async updateTag(userWorkspaceId: string, tagId: string, updates: TagName) {
    const updatedTag = await updateTagApi(userWorkspaceId, tagId, updates);
    // Update local store with the updates that were sent, not the full response
    if (userWorkspaceId === appStore.get().userWorkspaceId)
      updateTag(tagId, updates);
    return updatedTag;
  }

  async deleteTag(userWorkspaceId: string, tagId: string) {
    await deleteTagApi(userWorkspaceId, tagId);
    if (userWorkspaceId === appStore.get().userWorkspaceId) removeTag(tagId);
  }

  // Files
  async uploadFile(userWorkspaceId: string, file: File) {
    const source = await uploadSource(file);
    const registered = await registerUploadedFile(userWorkspaceId, {
      ...source,
      created: source.updated,
    });
    if (userWorkspaceId === appStore.get().userWorkspaceId) addFile(registered);
    return registered;
  }

  async replaceFile(userWorkspaceId: string, fileId: string, file: File) {
    const source = await uploadSource(file);
    const updated = await replaceFileApi(userWorkspaceId, fileId, {
      ...source,
      replaced: true,
    });
    if (userWorkspaceId === appStore.get().userWorkspaceId)
      updateFile(fileId, updated);
    return updated;
  }

  async deleteFile(userWorkspaceId: string, fileId: string) {
    await deleteFileApi(userWorkspaceId, fileId);
    if (userWorkspaceId === appStore.get().userWorkspaceId) removeFile(fileId);
  }

  // Bulk operations
  async deleteMultipleFiles(userWorkspaceId: string, fileIds: string[]) {
    for (const fileId of fileIds) {
      await this.deleteFile(userWorkspaceId, fileId);
    }
  }

  // File-Tag Linking
  async linkFilesToTag(
    userWorkspaceId: string,
    tagId: string,
    fileIds: string[],
  ) {
    const response = await linkFilesToTagApi(userWorkspaceId, tagId, fileIds);

    if (userWorkspaceId === appStore.get().userWorkspaceId)
      updateTag(tagId, response.tag);
    return response.tag;
  }

  async unlinkFilesFromTag(
    userWorkspaceId: string,
    tagId: string,
    fileIds: string[],
  ) {
    const response = await unlinkFilesFromTagApi(
      userWorkspaceId,
      tagId,
      fileIds,
    );

    if (userWorkspaceId === appStore.get().userWorkspaceId)
      updateTag(tagId, response.tag);
    return response.tag;
  }

  // Load all content data
  async loadContentData(userWorkspaceId: string) {
    try {
      setLoading(true);
      const [tags, files] = await Promise.all([
        fetchTags(userWorkspaceId),
        fetchFiles(userWorkspaceId),
      ]);

      if (userWorkspaceId !== appStore.get().userWorkspaceId) return;
      setTags(tags);
      setFiles(files);

      return { tags, files };
    } finally {
      if (userWorkspaceId === appStore.get().userWorkspaceId) setLoading(false);
    }
  }
}

export const apiService = new WorkspaceApi();
