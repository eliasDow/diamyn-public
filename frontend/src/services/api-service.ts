import { EarlyAccessAPI } from "./api/early-access.js";
import {
  deleteFile as deleteFileApi,
  fetchFiles,
  registerUploadedFile,
  replaceFile as replaceFileApi,
  uploadFileToGCS,
} from "./api/files.js";
import {
  createTag,
  deleteTag as deleteTagApi,
  fetchTags,
  linkFilesToTag as linkFilesToTagApi,
  unlinkFilesFromTag as unlinkFilesFromTagApi,
  updateTag as updateTagApi,
} from "./api/tags.js";
import { UploadApi } from "./api/upload.js";
import {
  addFile,
  addTag,
  removeFile,
  removeTag,
  setFiles,
  setLoading,
  setTags,
  updateFile,
  updateTag,
} from "./store.js";

export class ApiServiceManager {
  private static instance: ApiServiceManager;

  static getInstance(): ApiServiceManager {
    if (!ApiServiceManager.instance) {
      ApiServiceManager.instance = new ApiServiceManager();
    }
    return ApiServiceManager.instance;
  }

  // Tags
  async loadTags(userWorkspaceId: string) {
    try {
      setLoading(true);
      const tags = await fetchTags(userWorkspaceId);
      setTags(tags);
      return tags;
    } catch (error) {
      console.error("Failed to load tags:", error);
      throw error;
    } finally {
      setLoading(false);
    }
  }

  async createTag(userWorkspaceId: string, tagData: any) {
    try {
      const newTag = await createTag(userWorkspaceId, tagData);
      addTag(newTag);
      return newTag;
    } catch (error) {
      console.error("Failed to create tag:", error);
      throw error;
    }
  }

  async updateTag(userWorkspaceId: string, tagId: string, updates: any) {
    try {
      const updatedTag = await updateTagApi(userWorkspaceId, tagId, updates);
      // Update local store with the updates that were sent, not the full response
      updateTag(tagId, updates);
      return updatedTag;
    } catch (error) {
      console.error("Failed to update tag:", error);
      throw error;
    }
  }

  async deleteTag(userWorkspaceId: string, tagId: string) {
    try {
      await deleteTagApi(userWorkspaceId, tagId);
      removeTag(tagId);
    } catch (error) {
      console.error("Failed to delete tag:", error);
      throw error;
    }
  }

  // Files
  async loadFiles(userWorkspaceId: string) {
    try {
      setLoading(true);
      const files = await fetchFiles(userWorkspaceId);
      setFiles(files);
      return files;
    } catch (error) {
      console.error("Failed to load files:", error);
      throw error;
    } finally {
      setLoading(false);
    }
  }

  async uploadFile(userWorkspaceId: string, file: File) {
    try {
      // 1. Get upload URL
      const { upload_url, gcs_url, content_type } =
        await UploadApi.generateUploadUrl(file.name, file.type);

      // 2. Upload to GCS
      await uploadFileToGCS(file, upload_url, content_type);

      // 3. Register file in backend
      const newFile = await registerUploadedFile(userWorkspaceId, {
        name: file.name,
        url: gcs_url,
        extension: file.name.slice(file.name.lastIndexOf(".")),
        size: file.size,
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
      });

      addFile(newFile);
      return newFile;
    } catch (error) {
      console.error("Failed to upload file:", error);
      throw error;
    }
  }

  async replaceFile(userWorkspaceId: string, fileId: string, file: File) {
    try {
      // 1. Get upload URL
      const { upload_url, gcs_url, content_type } =
        await UploadApi.generateUploadUrl(file.name, file.type);

      // 2. Upload to GCS
      await uploadFileToGCS(file, upload_url, content_type);

      // 3. Update file in backend
      const updatedFile = await replaceFileApi(userWorkspaceId, fileId, {
        name: file.name,
        url: gcs_url,
        extension: file.name.slice(file.name.lastIndexOf(".")),
        size: file.size,
        updated: new Date().toISOString(),
        replaced: true,
      });

      updateFile(fileId, updatedFile);
      return updatedFile;
    } catch (error) {
      console.error("Failed to replace file:", error);
      throw error;
    }
  }

  async deleteFile(userWorkspaceId: string, fileId: string) {
    try {
      await deleteFileApi(userWorkspaceId, fileId);
      removeFile(fileId);
    } catch (error) {
      console.error("Failed to delete file:", error);
      throw error;
    }
  }

  // Bulk operations
  async deleteMultipleFiles(userWorkspaceId: string, fileIds: string[]) {
    try {
      for (const fileId of fileIds) {
        await deleteFileApi(userWorkspaceId, fileId);
        removeFile(fileId);
      }
    } catch (error) {
      console.error("Failed to delete multiple files:", error);
      throw error;
    }
  }

  // File-Tag Linking
  async linkFilesToTag(
    userWorkspaceId: string,
    tagId: string,
    fileIds: string[],
  ) {
    try {
      const response = await linkFilesToTagApi(userWorkspaceId, tagId, fileIds);

      // Update the tag in store with the response
      updateTag(tagId, response.tag);
      return response.tag;
    } catch (error) {
      console.error("Failed to link files to tag:", error);
      throw error;
    }
  }

  async unlinkFilesFromTag(
    userWorkspaceId: string,
    tagId: string,
    fileIds: string[],
  ) {
    try {
      const response = await unlinkFilesFromTagApi(
        userWorkspaceId,
        tagId,
        fileIds,
      );

      // Update the tag in store with the response
      updateTag(tagId, response.tag);
      return response.tag;
    } catch (error) {
      console.error("Failed to unlink files from tag:", error);
      throw error;
    }
  }

  // Load all content data
  async loadContentData(userWorkspaceId: string) {
    try {
      setLoading(true);
      const [tags, files] = await Promise.all([
        fetchTags(userWorkspaceId),
        fetchFiles(userWorkspaceId),
      ]);

      setTags(tags);
      setFiles(files);

      return { tags, files };
    } catch (error) {
      console.error("Failed to load content data:", error);
      throw error;
    } finally {
      setLoading(false);
    }
  }

  // Early Access methods
  async validateAccessCode(code: string) {
    try {
      const result = await EarlyAccessAPI.validateAccessCode(code);
      return result;
    } catch (error) {
      console.error("Failed to validate access code:", error);
      throw error;
    }
  }

  async getUserAccessStatus() {
    try {
      const result = await EarlyAccessAPI.getUserAccessStatus();
      return result;
    } catch (error) {
      console.error("Failed to get user access status:", error);
      throw error;
    }
  }

  async userHasAccess() {
    try {
      const hasAccess = await EarlyAccessAPI.userHasAccess();
      return hasAccess;
    } catch (error) {
      console.error("Failed to check user access:", error);
      return false;
    }
  }
}

// Export singleton instance
export const apiService = ApiServiceManager.getInstance();
