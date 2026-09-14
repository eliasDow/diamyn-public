import { showToast } from "../components/ui/Toast.js";
import type { FileUpload as FileUploadType } from "../types.js";
import { UploadApi } from "./api/upload.js";
import { AuthService } from "./auth.js";

export interface FileUploadCallbacks {
  onFileUploaded?: (file: FileUploadType, gcsUrl: string) => Promise<void>;
}

export class FileUploadService {
  private static instance: FileUploadService;
  private authService = AuthService.getInstance();

  static getInstance(): FileUploadService {
    if (!FileUploadService.instance) {
      FileUploadService.instance = new FileUploadService();
    }
    return FileUploadService.instance;
  }

  async uploadFileToGCS(
    files: FileUploadType[],
    fileIndex: number,
    onUpdate: (files: FileUploadType[]) => void,
    callbacks?: FileUploadCallbacks,
  ): Promise<void> {
    const fileUpload = files[fileIndex];
    if (!fileUpload) return;

    try {
      // Ensure authentication
      if (!this.authService.isAuthenticated()) {
        throw new Error("Authentication required");
      }

      // Mark as uploading
      const updatedFiles = files.map((f, i) =>
        i === fileIndex ? { ...f, uploading: true, error: undefined } : f,
      );
      onUpdate(updatedFiles);

      // Get pre-signed URL - backend will determine proper content type
      const urlData = await UploadApi.generateUploadUrl(
        fileUpload.file.name,
        fileUpload.file.type || "application/octet-stream",
      );

      // Upload to GCS with backend-determined content type
      await UploadApi.uploadFileToGCS(
        fileUpload.file,
        urlData.upload_url,
        urlData.content_type,
      );

      // Mark as uploaded
      const finalFiles = files.map((f, i) =>
        i === fileIndex
          ? { ...f, uploading: false, uploaded: true, gcsUrl: urlData.gcs_url }
          : f,
      );
      onUpdate(finalFiles);

      // Call the onFileUploaded callback if provided
      if (callbacks?.onFileUploaded) {
        try {
          await callbacks.onFileUploaded(fileUpload, urlData.gcs_url);
        } catch (error) {
          console.warn("File upload callback failed:", error);
          // Don't fail the upload if the callback fails
        }
      }

      showToast(`File "${fileUpload.name}" uploaded successfully`, "success");
    } catch (error) {
      // Get user-friendly error message
      const errorMessage =
        error instanceof Error ? error.message : "Upload failed";

      // Mark as error
      const errorFiles = files.map((f, i) =>
        i === fileIndex ? { ...f, uploading: false, error: errorMessage } : f,
      );
      onUpdate(errorFiles);

      // Show generic error message to user
      showToast(
        `Failed to upload "${fileUpload.name}". Click to retry.`,
        "error",
      );
      throw error;
    }
  }

  async uploadAllFiles(
    files: FileUploadType[],
    onUpdate: (files: FileUploadType[]) => void,
    callbacks?: FileUploadCallbacks,
  ): Promise<void> {
    for (let i = 0; i < files.length; i++) {
      const fileUpload = files[i];
      if (!fileUpload.uploading && !fileUpload.uploaded && !fileUpload.gcsUrl) {
        await this.uploadFileToGCS(files, i, onUpdate, callbacks);
      }
    }
  }

  async retryFailedUploads(
    files: FileUploadType[],
    onUpdate: (files: FileUploadType[]) => void,
    callbacks?: FileUploadCallbacks,
  ): Promise<void> {
    for (let i = 0; i < files.length; i++) {
      const fileUpload = files[i];
      if (fileUpload.error && !fileUpload.uploading && !fileUpload.uploaded) {
        // Clear error state and retry
        const clearedFiles = files.map((f, index) =>
          index === i ? { ...f, error: undefined } : f,
        );
        onUpdate(clearedFiles);

        try {
          await this.uploadFileToGCS(clearedFiles, i, onUpdate, callbacks);
        } catch (error) {
          // Error handling is already done in uploadFileToGCS
          console.error(`Retry failed for ${fileUpload.name}:`, error);
        }
      }
    }
  }

  validateFiles(files: FileUploadType[]): { valid: boolean; message?: string } {
    // Check if any files are still uploading
    const uploadingFiles = files.filter((f) => f.uploading);
    if (uploadingFiles.length > 0) {
      return {
        valid: false,
        message: `Please wait for ${uploadingFiles.length} file(s) to finish uploading`,
      };
    }

    // Check if any files failed to upload
    const failedFiles = files.filter((f) => f.error);
    if (failedFiles.length > 0) {
      return {
        valid: false,
        message: `${failedFiles.length} file(s) failed to upload. Please remove them or try again.`,
      };
    }

    return { valid: true };
  }

  serializeFilesForStorage(files: FileUploadType[]): string {
    const fileData = files.map((f) => ({
      name: f.name,
      size: f.size,
      type: f.file.type,
      gcsUrl: f.gcsUrl,
      uploaded: f.uploaded,
    }));
    return JSON.stringify(fileData);
  }

  deserializeFilesFromStorage(serializedFiles: string): FileUploadType[] {
    try {
      const parsedFileData = JSON.parse(serializedFiles) as Array<{
        name: string;
        size: number;
        type: string;
        gcsUrl?: string;
        uploaded: boolean;
      }>;

      return parsedFileData.map((fileData) => ({
        name: fileData.name,
        size: fileData.size,
        file: new File([], fileData.name, { type: fileData.type }), // Placeholder file
        uploading: false,
        uploaded: fileData.uploaded,
        gcsUrl: fileData.gcsUrl,
        error: undefined,
      }));
    } catch (error) {
      console.error("Error parsing files from storage:", error);
      return [];
    }
  }
}
