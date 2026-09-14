import { render, type LitElement, type TemplateResult } from "lit";
import { afterEach, vi } from "vitest";

/** Mount a Lit component in jsdom and wait for its initial render. */
export async function fixture<T extends LitElement>(
  template: TemplateResult,
): Promise<T> {
  const container = document.createElement("div");
  document.body.append(container);
  render(template, container);
  const element = container.firstElementChild as T;
  await element.updateComplete;
  return element;
}

// jsdom does not implement drag-and-drop. These doubles model its data contract;
// real Office and browser integration still require a host smoke test.
class TestDataTransfer {
  private readonly data = new Map<string, string>();
  private readonly uploadedFiles: File[] = [];
  readonly items = {
    add: (file: File) => {
      this.uploadedFiles.push(file);
    },
  };
  get files() {
    return this.uploadedFiles;
  }
  get types() {
    return [
      ...this.data.keys(),
      ...(this.uploadedFiles.length ? ["Files"] : []),
    ];
  }
  setData(type: string, value: string) {
    this.data.set(type, value);
  }
  getData(type: string) {
    return this.data.get(type) ?? "";
  }
  clearData() {
    this.data.clear();
  }
}
class TestDragEvent extends MouseEvent {
  readonly dataTransfer: DataTransfer | null;
  constructor(type: string, init: DragEventInit = {}) {
    super(type, init);
    this.dataTransfer = init.dataTransfer ?? null;
  }
}
vi.stubGlobal("DataTransfer", TestDataTransfer);
vi.stubGlobal("DragEvent", TestDragEvent);
afterEach(() => {
  document.body.replaceChildren();
});
