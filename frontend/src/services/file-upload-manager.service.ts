// ABOUTME: Centralized file upload service with duplicate detection and consolidated upload logic
// ABOUTME: Handles SHA-256 hashing for duplicate detection and provides unified upload interface

import { isFeatureEnabled } from "../config/feature-flags.js";

interface FileUploadResult {
  success: boolean;
  isDuplicate: boolean;
  file?: any;
  error?: string;
  hash?: string;
}

interface FileHash {
  hash: string;
  fileName: string;
  size: number;
  uploadTime: Date;
  fileId?: string; // Track file ID for deletion
}

export class FileUploadManager {
  private static instance: FileUploadManager;
  private fileHashes: Map<string, FileHash> = new Map();
  private readonly HASH_STORAGE_KEY_PREFIX = "diamyn_file_hashes";
  private currentWorkspaceId: string | null = null;

  private constructor() {
    this.loadHashesFromStorage();
  }

  static getInstance(): FileUploadManager {
    if (!FileUploadManager.instance) {
      FileUploadManager.instance = new FileUploadManager();
    }
    return FileUploadManager.instance;
  }

  /**
   * Set the current workspace ID to ensure isolation
   */
  setWorkspaceId(workspaceId: string | null): void {
    if (this.currentWorkspaceId !== workspaceId) {
      this.currentWorkspaceId = workspaceId;
      // Clear current hashes and reload for the new workspace
      this.fileHashes.clear();
      this.loadHashesFromStorage();
    }
  }

  /**
   * Get workspace-specific storage key
   */
  private getStorageKey(): string {
    return this.currentWorkspaceId
      ? `${this.HASH_STORAGE_KEY_PREFIX}_${this.currentWorkspaceId}`
      : `${this.HASH_STORAGE_KEY_PREFIX}_default`;
  }

  /**
   * Calculate SHA-256 hash of file content
   */
  private async calculateFileHash(file: File): Promise<string> {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  /**
   * Check if file is duplicate based on content hash
   */
  private isDuplicateFile(
    hash: string,
    _fileName: string,
    size: number,
  ): boolean {
    const existingFile = this.fileHashes.get(hash);
    if (!existingFile) return false;

    // Consider duplicate if hash matches and size is same
    // File name can be different (renamed file with same content)
    return existingFile.size === size;
  }

  /**
   * Store file hash for future duplicate detection
   */
  private storeFileHash(
    hash: string,
    fileName: string,
    size: number,
    fileId?: string,
  ): void {
    const fileHash: FileHash = {
      hash,
      fileName,
      size,
      uploadTime: new Date(),
      fileId,
    };

    this.fileHashes.set(hash, fileHash);
    this.saveHashesToStorage();
  }

  /**
   * Update stored hash with file ID after upload
   */
  updateFileId(hash: string, fileId: string): void {
    const existingHash = this.fileHashes.get(hash);
    if (existingHash) {
      existingHash.fileId = fileId;
      this.fileHashes.set(hash, existingHash);
      this.saveHashesToStorage();
    }
  }

  /**
   * Remove hash by file ID (when file is deleted)
   */
  removeByFileId(fileId: string): boolean {
    for (const [hash, fileHash] of this.fileHashes.entries()) {
      if (fileHash.fileId === fileId) {
        this.fileHashes.delete(hash);
        this.saveHashesToStorage();
        return true;
      }
    }
    return false;
  }

  /**
   * Remove hash directly
   */
  removeByHash(hash: string): boolean {
    const removed = this.fileHashes.delete(hash);
    if (removed) {
      this.saveHashesToStorage();
    }
    return removed;
  }

  /**
   * Load hashes from localStorage
   */
  private loadHashesFromStorage(): void {
    try {
      const storageKey = this.getStorageKey();
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const data = JSON.parse(stored);
        this.fileHashes = new Map(
          data.map((item: any) => [
            item.hash,
            { ...item, uploadTime: new Date(item.uploadTime) },
          ]),
        );
      }
    } catch (error) {
      console.warn("Failed to load file hashes from storage:", error);
      this.fileHashes.clear();
    }
  }

  /**
   * Save hashes to localStorage
   */
  private saveHashesToStorage(): void {
    try {
      const storageKey = this.getStorageKey();
      const data = Array.from(this.fileHashes.values()).map((fileHash) => ({
        ...fileHash,
        uploadTime: fileHash.uploadTime.toISOString(),
      }));
      localStorage.setItem(storageKey, JSON.stringify(data));
    } catch (error) {
      console.warn("Failed to save file hashes to storage:", error);
    }
  }

  /**
   * Process single file upload with duplicate detection
   */
  async processFileUpload(
    file: File,
    uploadFunction: (file: File) => Promise<any>,
  ): Promise<FileUploadResult> {
    try {
      let hash = "";

      // Only calculate hash and check for duplicates if feature is enabled
      if (isFeatureEnabled("enableDuplicateFileDetection")) {
        // Calculate file hash
        hash = await this.calculateFileHash(file);

        // Check for duplicate
        if (this.isDuplicateFile(hash, file.name, file.size)) {
          return {
            success: false,
            isDuplicate: true,
            error: `File "${file.name}" appears to be a duplicate of previously uploaded content`,
            hash,
          };
        }
      }

      // Upload file
      const uploadedFile = await uploadFunction(file);

      // Store hash for future duplicate detection only if feature is enabled
      if (isFeatureEnabled("enableDuplicateFileDetection") && hash) {
        this.storeFileHash(hash, file.name, file.size);
      }

      return {
        success: true,
        isDuplicate: false,
        file: uploadedFile,
        hash,
      };
    } catch (error) {
      return {
        success: false,
        isDuplicate: false,
        error: error instanceof Error ? error.message : "Upload failed",
      };
    }
  }

  /**
   * Process multiple files with duplicate detection
   */
  async processMultipleFiles(
    files: FileList | File[],
    uploadFunction: (file: File) => Promise<any>,
    onProgress?: (
      processed: number,
      total: number,
      results: FileUploadResult[],
    ) => void,
  ): Promise<FileUploadResult[]> {
    const fileArray = Array.from(files);
    const results: FileUploadResult[] = [];

    for (let i = 0; i < fileArray.length; i++) {
      const result = await this.processFileUpload(fileArray[i], uploadFunction);
      results.push(result);

      if (onProgress) {
        onProgress(i + 1, fileArray.length, results);
      }
    }

    return results;
  }

  /**
   * Clear stored hashes (for testing or reset)
   */
  clearStoredHashes(): void {
    this.fileHashes.clear();
    const storageKey = this.getStorageKey();
    localStorage.removeItem(storageKey);
  }

  /**
   * Get duplicate file info by hash
   */
  getDuplicateFileInfo(hash: string): FileHash | undefined {
    return this.fileHashes.get(hash);
  }

  /**
   * Get all stored hashes count
   */
  getStoredHashCount(): number {
    return this.fileHashes.size;
  }

  /**
   * Debug method - get all stored hashes info
   */
  getStoredHashesInfo(): Array<{
    hash: string;
    fileName: string;
    fileId?: string;
    uploadTime: string;
  }> {
    return Array.from(this.fileHashes.entries()).map(([hash, fileHash]) => ({
      hash: hash.substring(0, 8) + "...", // Truncate hash for readability
      fileName: fileHash.fileName,
      fileId: fileHash.fileId,
      uploadTime: fileHash.uploadTime.toISOString(),
    }));
  }
}
