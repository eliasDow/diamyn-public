import type { Tag } from "../services/store.js";

const created = (tag: Tag) => new Date(tag.createdAt || tag.created || 0);

export function newestTagsFirst(tags: Tag[]) {
  return [...tags].sort((a, b) => created(b).getTime() - created(a).getTime());
}

export function tagDate(tag: Tag) {
  if (!tag.createdAt && !tag.created) return "";
  const date = created(tag);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year:
      date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
}

export interface TagTitleData {
  slideMetadata: { slideIndex: number };
  shapes: ReadonlyArray<{
    shapeType?: string;
    type?: string;
    isTable?: boolean;
  }>;
}

const labels: Record<string, [string, string]> = {
  table: ["Table", "Tables"],
  chart: ["Chart", "Charts"],
  image: ["Image", "Images"],
  text: ["Text", "Text Boxes"],
};

/** PowerPoint supplies one-based slide indices; preserve them in display labels. */
export function generateSmartTagTitle({
  slideMetadata,
  shapes,
}: TagTitleData): string {
  const counts = new Map<string, number>();
  for (const shape of shapes) {
    const type = (
      shape.shapeType ||
      shape.type ||
      (shape.isTable ? "table" : "")
    ).toLowerCase();
    if (type && type !== "unknown")
      counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  const parts = [...counts].map(([type, count]) => {
    const fallback = type[0].toUpperCase() + type.slice(1);
    const [singular, plural] = labels[type] ?? [fallback, `${fallback}s`];
    return count === 1 ? singular : `${count} ${plural}`;
  });
  const description = new Intl.ListFormat("en", {
    style: "long",
    type: "conjunction",
  }).format(parts);
  return [`Slide ${slideMetadata.slideIndex}`, description]
    .filter(Boolean)
    .join(" ");
}
