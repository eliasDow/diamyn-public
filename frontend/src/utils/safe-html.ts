import DOMPurify from "dompurify";

/** A small display vocabulary for legacy stored markup and model-generated text. */
export function sanitizeHtml(value: string): string {
  return DOMPurify.sanitize(value, {
    ALLOWED_TAGS: [
      "p",
      "br",
      "strong",
      "em",
      "b",
      "i",
      "code",
      "pre",
      "blockquote",
      "ul",
      "ol",
      "li",
      "h1",
      "h2",
      "h3",
      "h4",
      "div",
      "span",
      "table",
      "thead",
      "tbody",
      "tfoot",
      "tr",
      "td",
      "th",
      "sup",
      "a",
    ],
    ALLOWED_ATTR: [
      "class",
      "data-citation",
      "href",
      "title",
      "colspan",
      "rowspan",
      "scope",
    ],
    ALLOW_DATA_ATTR: false,
    ADD_URI_SAFE_ATTR: ["data-citation"],
  });
}
