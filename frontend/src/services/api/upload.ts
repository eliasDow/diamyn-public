// ABOUTME: File upload API service for GCS uploads and signed URL generation
// ABOUTME: Handles file upload workflow, content type management, and upload progress

import { ENDPOINTS } from "../../constants.js";
import { ApiCore } from "./core.js";

export interface UploadUrlResponse {
  upload_url: string;
  gcs_url: string;
  filename: string;
  content_type: string;
}

export class UploadApi {
  /**
   * Generate signed upload URL for file uploads
   */
  static async generateUploadUrl(
    filename: string,
    contentType: string,
  ): Promise<UploadUrlResponse> {
    const response = await ApiCore.authenticatedFetch(
      ENDPOINTS.GENERATE_UPLOAD_URL,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          filename,
          content_type: contentType,
        }),
      },
    );
    return response.json();
  }

  /**
   * Upload file to GCS using signed URL
   */
  static async uploadFileToGCS(
    file: File,
    uploadUrl: string,
    contentType?: string,
  ): Promise<void> {
    return ApiCore.retryOperation(
      async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 120000); // 2 minute timeout for file uploads

        try {
          // Use the same content type that was used to generate the signed URL
          const finalContentType =
            contentType || file.type || "application/octet-stream";

          const response = await fetch(uploadUrl, {
            method: "PUT",
            headers: {
              "Content-Type": finalContentType,
            },
            body: file,
            signal: controller.signal,
          });

          clearTimeout(timeoutId);

          if (!response.ok) {
            const errorText = await response.text().catch(() => "");
            console.error("GCS Upload Error Details:", {
              status: response.status,
              statusText: response.statusText,
              headers: Object.fromEntries(response.headers.entries()),
              errorText,
              contentType: finalContentType,
              fileSize: file.size,
              fileName: file.name,
            });
            throw new Error(
              `Upload failed with status ${response.status}: ${errorText}`,
            );
          }
        } catch (error) {
          clearTimeout(timeoutId);

          if (error instanceof Error) {
            if (error.name === "AbortError") {
              throw new Error("File upload timed out after 2 minutes");
            }
            throw error;
          }

          throw new Error("An unexpected error occurred during file upload");
        }
      },
      0,
      2000,
    ).catch((error) => {
      // Convert to user-friendly error
      const userError = new Error(ApiCore.getUserFriendlyError(error));
      (userError as any).cause = error;
      throw userError;
    });
  }

  /**
   * Complete file upload workflow (generate URL + upload)
   */
  static async uploadFile(file: File): Promise<UploadUrlResponse> {
    const validation = this.validateFile(file);
    if (!validation.valid) throw new Error(validation.error);
    // 1. Generate upload URL
    const uploadResponse = await this.generateUploadUrl(file.name, file.type);

    // 2. Upload file to GCS
    await this.uploadFileToGCS(
      file,
      uploadResponse.upload_url,
      uploadResponse.content_type,
    );

    // 3. Return the response with GCS URL
    return uploadResponse;
  }

  /**
   * Validate file before upload
   */
  static validateFile(
    file: File,
    maxSizeMB: number = 10,
  ): { valid: boolean; error?: string } {
    // Check file size
    const maxSizeBytes = maxSizeMB * 1_000_000;
    if (file.size > maxSizeBytes) {
      return {
        valid: false,
        error: `File size exceeds ${maxSizeMB}MB limit`,
      };
    }

    if (
      !["txt", "md", "csv", "pdf", "xlsx"].includes(
        file.name.split(".").pop()?.toLowerCase() || "",
      )
    ) {
      return {
        valid: false,
        error: "Use a PDF, XLSX, CSV, TXT, or Markdown source.",
      };
    }

    // Check file name
    if (!file.name || file.name.trim().length === 0) {
      return {
        valid: false,
        error: "File must have a valid name",
      };
    }

    return { valid: true };
  }
}
