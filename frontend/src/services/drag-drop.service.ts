export interface DragDropCallbacks {
  onDragEnter?: (e: DragEvent) => void;
  onDragOver?: (e: DragEvent) => void;
  onDragLeave?: (e: DragEvent) => void;
  onDrop?: (files: FileList) => void;
  onDragStateChange?: (isDragging: boolean) => void;
}

export class DragDropService {
  private dragCounter = 0;
  private dragTimeout?: number;
  private callbacks: DragDropCallbacks = {};
  private hostElement: HTMLElement;

  constructor(hostElement: HTMLElement, callbacks: DragDropCallbacks) {
    this.hostElement = hostElement;
    this.callbacks = callbacks;
    this.setupEventListeners();
  }

  private setupEventListeners(): void {
    this.hostElement.addEventListener(
      "dragenter",
      this.handleDragEnter.bind(this),
    );
    this.hostElement.addEventListener(
      "dragover",
      this.handleDragOver.bind(this),
    );
    this.hostElement.addEventListener(
      "dragleave",
      this.handleDragLeave.bind(this),
    );
    this.hostElement.addEventListener("drop", this.handleDrop.bind(this));
  }

  private handleDragEnter(e: DragEvent): void {
    e.preventDefault();
    e.stopPropagation();

    // Only handle file drags
    if (e.dataTransfer && e.dataTransfer.types.includes("Files")) {
      this.dragCounter++;
      if (this.dragTimeout) {
        clearTimeout(this.dragTimeout);
      }
      this.callbacks.onDragStateChange?.(true);
      this.callbacks.onDragEnter?.(e);
    }
  }

  private handleDragOver(e: DragEvent): void {
    e.preventDefault();
    e.stopPropagation();

    // Only handle file drags
    if (
      e.dataTransfer &&
      e.dataTransfer.types &&
      e.dataTransfer.types.includes("Files")
    ) {
      e.dataTransfer.dropEffect = "copy";
      this.callbacks.onDragOver?.(e);
    }
  }

  private handleDragLeave(e: DragEvent): void {
    e.preventDefault();
    e.stopPropagation();

    this.dragCounter--;

    // Use counter to prevent premature hiding
    if (this.dragCounter <= 0) {
      this.dragCounter = 0;
      // Small delay to prevent flashing
      this.dragTimeout = window.setTimeout(() => {
        this.callbacks.onDragStateChange?.(false);
      }, 50);
    }

    this.callbacks.onDragLeave?.(e);
  }

  private handleDrop(e: DragEvent): void {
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
  }

  destroy(): void {
    if (this.dragTimeout) {
      clearTimeout(this.dragTimeout);
    }

    this.hostElement.removeEventListener(
      "dragenter",
      this.handleDragEnter.bind(this),
    );
    this.hostElement.removeEventListener(
      "dragover",
      this.handleDragOver.bind(this),
    );
    this.hostElement.removeEventListener(
      "dragleave",
      this.handleDragLeave.bind(this),
    );
    this.hostElement.removeEventListener("drop", this.handleDrop.bind(this));
  }
}
