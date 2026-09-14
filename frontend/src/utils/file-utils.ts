// ABOUTME: Shared utilities for file operations, size formatting, and file type detection
// ABOUTME: Consolidates duplicate file utility functions from across components

/**
 * Formats file size in human-readable format
 * Standardized implementation used across all components
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

/**
 * Gets file extension from filename
 */
export function getFileExtension(filename: string): string {
  const lastDotIndex = filename.lastIndexOf(".");
  return lastDotIndex > 0 ? filename.substring(lastDotIndex) : "";
}

/**
 * Gets file icon based on extension
 */
export function getFileIcon(extension: string): string {
  switch (extension.toLowerCase()) {
    case ".pdf":
      return "📄";
    case ".doc":
    case ".docx":
      return "📝";
    case ".xls":
    case ".xlsx":
      return "📊";
    case ".ppt":
    case ".pptx":
      return "📈";
    case ".png":
    case ".jpg":
    case ".jpeg":
    case ".gif":
    case ".bmp":
      return "🖼️";
    case ".txt":
      return "📄";
    case ".csv":
      return "CSV";
    case ".tsv":
      return "TSV";
    default:
      return "📄";
  }
}

/**
 * Checks if file is an image based on extension
 */
export function isImageFile(filename: string): boolean {
  const extension = getFileExtension(filename).toLowerCase();
  return [".png", ".jpg", ".jpeg", ".gif", ".bmp", ".webp", ".svg"].includes(
    extension,
  );
}
