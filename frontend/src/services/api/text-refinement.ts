// ABOUTME: Text refinement API service for slide content improvement and editing
// ABOUTME: Handles slide text processing, content refinement, and suggestion generation

import { ENDPOINTS } from "../../constants.js";
import type { TextRefinementResponse } from "../../types.js";
import { ApiCore } from "./core.js";

export class TextRefinementApi {
  /**
   * Fetch text refinements for slide content
   */
  static async fetchTextRefinements(
    slideText: any,
    userText: string,
    file?: File,
    gcsUrl?: string,
  ): Promise<TextRefinementResponse> {
    if (!file) {
      // JSON with GCS URL (preferred approach)
      const response = await ApiCore.authenticatedFetch(ENDPOINTS.TEXT_REFINE, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          slide_text: slideText || null,
          user_text: userText || "",
          gcs_url: gcsUrl || null,
        }),
      });
      return response.json();
    } else {
      // FormData for file upload (fallback)
      const formData = new FormData();
      formData.append("file", file);
      formData.append("slide_text", JSON.stringify(slideText));
      formData.append("user_text", userText);

      const response = await ApiCore.authenticatedFetch(ENDPOINTS.TEXT_REFINE, {
        method: "POST",
        body: formData,
      });
      return response.json();
    }
  }

  /**
   * Refine text with user instructions only (no slide context)
   */
  static async refineWithInstructions(
    userText: string,
    file?: File,
    gcsUrl?: string,
  ): Promise<TextRefinementResponse> {
    return this.fetchTextRefinements(null, userText, file, gcsUrl);
  }

  /**
   * Refine existing slide text without additional user input
   */
  static async refineSlideText(
    slideText: any,
    file?: File,
    gcsUrl?: string,
  ): Promise<TextRefinementResponse> {
    return this.fetchTextRefinements(slideText, "", file, gcsUrl);
  }
}
