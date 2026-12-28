export interface DragDropCallbacks {
  onDrop?: (files: FileList) => void;
  onDragStateChange?: (isDragging: boolean) => void;
}

export class DragDropService {
  private dragCounter = 0;
  private dragTimeout?: number;
  constructor(
    private hostElement: HTMLElement,
    private callbacks: DragDropCallbacks,
  ) {
    hostElement.addEventListener("dragenter", this.handleDragEnter);
    hostElement.addEventListener("dragover", this.handleDragOver);
    hostElement.addEventListener("dragleave", this.handleDragLeave);
    hostElement.addEventListener("drop", this.handleDrop);
  }

  private handleDragEnter = (e: DragEvent): void => {
    e.preventDefault();
    e.stopPropagation();

    if (e.dataTransfer?.types.includes("Files")) {
      this.dragCounter++;
      if (this.dragTimeout) {
        clearTimeout(this.dragTimeout);
      }
      this.callbacks.onDragStateChange?.(true);
    }
  };

  private handleDragOver = (e: DragEvent): void => {
    e.preventDefault();
    e.stopPropagation();

    if (e.dataTransfer?.types.includes("Files")) {
      e.dataTransfer.dropEffect = "copy";
    }
  };

  private handleDragLeave = (e: DragEvent): void => {
    e.preventDefault();
    e.stopPropagation();

    this.dragCounter--;

    // Entering a child element also fires dragleave on its parent.
    if (this.dragCounter <= 0) {
      this.dragCounter = 0;
      this.dragTimeout = window.setTimeout(() => {
        this.callbacks.onDragStateChange?.(false);
      }, 50);
    }
  };

  private handleDrop = (e: DragEvent): void => {
    e.preventDefault();
    e.stopPropagation();

    this.dragCounter = 0;
    this.callbacks.onDragStateChange?.(false);

    if (this.dragTimeout) {
      clearTimeout(this.dragTimeout);
    }

    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      this.callbacks.onDrop?.(e.dataTransfer.files);
    }
  };

  destroy(): void {
    if (this.dragTimeout) {
      clearTimeout(this.dragTimeout);
    }

    this.hostElement.removeEventListener("dragenter", this.handleDragEnter);
    this.hostElement.removeEventListener("dragover", this.handleDragOver);
    this.hostElement.removeEventListener("dragleave", this.handleDragLeave);
    this.hostElement.removeEventListener("drop", this.handleDrop);
  }
}
