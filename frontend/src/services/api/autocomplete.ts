// ABOUTME: Autocomplete API service for table suggestions and data completion
// ABOUTME: Handles table context processing, file uploads, and suggestion generation

import { ENDPOINTS } from "../../constants.js";
import type { AutoCompleteResponse } from "../../types.js";
import { ApiCore } from "./core.js";

export class AutocompleteApi {
  /**
   * Fetch suggestions based on table context and user input
   */
  static async fetchSuggestions(
    tableContext: [string, any][][] | null,
    userText: string,
    file?: File,
    gcsUrl?: string,
  ): Promise<AutoCompleteResponse> {
    if (!file) {
      // JSON with GCS URL (preferred approach)
      const response = await ApiCore.authenticatedFetch(
        ENDPOINTS.AUTOCOMPLETE,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            table_context: tableContext || "",
            user_text: userText || "",
            gcs_url: gcsUrl || null,
          }),
        },
      );
      return response.json();
    } else {
      // FormData for file upload (fallback)
      const formData = new FormData();
      formData.append("file", file);
      formData.append("table_context", JSON.stringify(tableContext));
      formData.append("mode", "text");
      formData.append("user_text", userText);

      const response = await ApiCore.authenticatedFetch(
        ENDPOINTS.AUTOCOMPLETE,
        {
          method: "POST",
          body: formData,
        },
      );
      return response.json();
    }
  }

  /**
   * Fetch suggestions with only text input (no table context)
   */
  static async fetchTextSuggestions(
    userText: string,
    file?: File,
    gcsUrl?: string,
  ): Promise<AutoCompleteResponse> {
    return this.fetchSuggestions(null, userText, file, gcsUrl);
  }

  /**
   * Fetch suggestions with table context only
   */
  static async fetchTableSuggestions(
    tableContext: [string, any][][],
    file?: File,
    gcsUrl?: string,
  ): Promise<AutoCompleteResponse> {
    return this.fetchSuggestions(tableContext, "", file, gcsUrl);
  }
}
