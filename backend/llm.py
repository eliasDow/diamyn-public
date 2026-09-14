# Legacy module - refactored functionality moved to services/llm_service.py
# This module is kept for backward compatibility during transition

from services.file_service import FileService
from services.llm_service import LLMService

# Legacy global prompt - moved to LLMService
# Keeping for any remaining references during transition
prompt = """
You are an AI assistant that helps financial professionals automate updates to their documents using structured financial reports (e.g., 10-Q, 10-K).

You will be given:
- A **user document**, typically containing slide text and tables, extracted from a PDF
- A **source document**, typically a financial statement such as a 10-Q in PDF format
- A **user utterance**, what the user generally wants you to do
- A **document type**, what kind of document the user is creating

Your task:
1. Carefully read the source document.
2. Identify new data relevant to the user document.
3. Copy the original user document in markdown.
4. Append new rows to the copied user document using **Markdown**.
5. Maintain the tone and structure of the original document.
6. **Cite the location** (page number and line/section) of each data point extracted from the source document.
    - data that is unaltered from the original user document does not need to be cited
7. For **new additions to the document**, only include factual information found in the source.
8. **Do not hallucinate** data or make assumptions not found in the source, do not hallucinate citations.

### Output Format - do not vary from this format:
- Use headers, bullet points, and tables in Markdown.
- In a new section, put the citations in this format:
  - `Citations: - Revenue (Page X, Line Y) - Profit (Page X, Line Y)`
- Do not put citations inline in the table
- IMPORTANT: OUTPUT ONLY MARKDOWN TEXT, YOU DO NOT NEED TO PUT "```markdown" WITHIN THE MARKDOWN ITSELF

### Example Input:
USER DOCUMENT (in PDF format):
Quarter | Revenue | Profit | Employees
Q1 2024 | 10b     | 5b     | 15000
Q2 2024 | 10b     | 5b     | 16000

SOURCE DOCUMENT:
Q1 2025 financial results. Revenue: 3.088B, Profit: 460M. No employee data available.

---

### Example Output:
# ServiceNow Quarterly Analysis Update

| Quarter | Revenue | Profit | Employees |
| --- | --- | --- | --- |
| Q1 2024 | 10b | 5b | 15000 |
| Q2 2024 | 10b | 5b | 16000 |
| Q1 2025 | 3.088b | 460m | N/A |

Citations:
- Revenue (Page 2, Line 10)
- Profit (Page 5, Line 25)
"""

# Legacy client initialization - moved to LLMService
# Initialize services lazily
_llm_service = None
_file_service = None


def _get_llm_service():
    global _llm_service
    if _llm_service is None:
        _llm_service = LLMService()
    return _llm_service


def _get_file_service():
    global _file_service
    if _file_service is None:
        _file_service = FileService()
    return _file_service


def generate(template, doc_creation_type, utterance, source_doc):
    """Legacy function - delegates to LLMService for backward compatibility."""
    return _get_llm_service().generate_document(
        template, doc_creation_type, utterance, source_doc
    )


def summarize_doc(source_doc):
    """Legacy function - delegates to LLMService for backward compatibility."""
    return _get_llm_service().summarize_document(source_doc)


def _download_and_convert_file(gcs_url, user_id=None):
    """Legacy function - delegates to FileService for backward compatibility."""
    return _get_file_service().download_and_convert_gcs_file(gcs_url, user_id=user_id)


def _upload_file_to_gemini(file_path):
    """Legacy function - delegates to FileService for backward compatibility."""
    return _get_file_service().upload_to_gemini(file_path, _get_llm_service())


def _build_prompt(table_context, mode, user_spec, has_file):
    """Legacy function - kept for compatibility but functionality moved to LLMService."""
    return _get_llm_service()._build_table_prompt(
        table_context, mode, user_spec, has_file
    )


def _build_content_with_file(prompt, myfile):
    """Legacy function - kept for compatibility."""
    from google.genai import types

    return [
        types.Content(
            role="user",
            parts=[
                types.Part.from_text(text=prompt),
                types.Part.from_text(text="[REFERENCE FILE]"),
            ],
        ),
        myfile,
    ]


def _build_content_text_only(prompt):
    """Legacy function - kept for compatibility."""
    from google.genai import types

    return [
        types.Content(role="user", parts=[types.Part.from_text(text=prompt)]),
    ]


def autocomplete_llm(
    table_context, mode, user_spec=None, file_path=None, gcs_url=None, user_id=None
):
    """
    Legacy function - now delegates to LLMService for improved architecture.
    Generate autocomplete suggestions for a PowerPoint table cell using Gemini LLM.

    Args:
        table_context (list): The full table as a list of lists (rows).
        mode (str): 'text' or 'formula'.
        user_spec (str, optional): User-provided specification.
        file_path (str, optional): Local file path for fallback file upload.
        gcs_url (str, optional): GCS URL for file attachment.
        user_id (str, optional): User ID for usage tracking.

    Returns:
        dict: Suggestions for cell completion.
    """
    import logging

    logger = logging.getLogger(__name__)

    logger.info(f"Starting autocomplete for {len(table_context)} rows")
    logger.debug(f"file_path: {file_path}, gcs_url: {gcs_url}")

    # Handle file attachment - prefer gcs_url over file_path
    file_content = None
    temp_file_path = None

    try:
        if gcs_url:
            temp_file_path = _get_file_service().download_and_convert_gcs_file(
                gcs_url, user_id=user_id
            )
            # Use hybrid approach for CSV files
            if temp_file_path.endswith(".csv"):
                logger.info(f"Processing CSV file as text: {temp_file_path}")
                try:
                    with open(temp_file_path, "r", encoding="utf-8") as f:
                        csv_text = f.read()
                    from google.genai import types

                    file_content = types.Content(
                        role="user", parts=[types.Part.from_text(text=csv_text)]
                    )
                except Exception as e:
                    logger.warning(
                        f"Failed to read CSV as text, falling back to upload: {e}"
                    )
                    file_content = _get_file_service().upload_to_gemini(
                        temp_file_path, _get_llm_service()
                    )
            else:
                file_content = _get_file_service().upload_to_gemini(
                    temp_file_path, _get_llm_service()
                )
        elif file_path:
            file_content = _get_llm_service().upload_file(file_path)

        # Use the new LLM service for table autocomplete
        return _get_llm_service().autocomplete_table(
            table_context, mode, user_spec, file_content, user_id
        )

    except Exception as e:
        logger.error(f"Error in autocomplete_llm: {e}", exc_info=True)
        raise
    finally:
        # Clean up any temporary files
        if temp_file_path:
            _get_file_service().cleanup_temp_file(temp_file_path)


def refine_slides_llm(
    slide_text, user_text=None, file_path=None, gcs_url=None, user_id=None
):
    """
    Legacy function - now delegates to LLMService for improved architecture.
    Refine or update slide text shapes using Gemini LLM.

    Args:
        slide_text (list): List of slide text shapes with properties like shapeId, text, etc.
        user_text (str, optional): User-provided specification for refinement.
        file_path (str, optional): Local file path for fallback file upload.
        gcs_url (str, optional): GCS URL for file attachment.
        user_id (str, optional): User ID for usage tracking.

    Returns:
        dict: Refinements and summary for slide text shapes.
    """
    import logging

    logger = logging.getLogger(__name__)

    logger.info(f"Starting slide refinement for {len(slide_text)} shapes")
    logger.debug(f"file_path: {file_path}, gcs_url: {gcs_url}")

    # Handle file attachment - prefer gcs_url over file_path
    file_content = None
    temp_file_path = None

    try:
        if gcs_url:
            temp_file_path = _get_file_service().download_and_convert_gcs_file(
                gcs_url, user_id=user_id
            )
            # Use hybrid approach for CSV files
            if temp_file_path.endswith(".csv"):
                logger.info(f"Processing CSV file as text: {temp_file_path}")
                try:
                    with open(temp_file_path, "r", encoding="utf-8") as f:
                        csv_text = f.read()
                    from google.genai import types

                    file_content = types.Content(
                        role="user", parts=[types.Part.from_text(text=csv_text)]
                    )
                except Exception as e:
                    logger.warning(
                        f"Failed to read CSV as text, falling back to upload: {e}"
                    )
                    file_content = _get_file_service().upload_to_gemini(
                        temp_file_path, _get_llm_service()
                    )
            else:
                file_content = _get_file_service().upload_to_gemini(
                    temp_file_path, _get_llm_service()
                )
        elif file_path:
            file_content = _get_llm_service().upload_file(file_path)

        # Use the new LLM service for slide refinement
        return _get_llm_service().refine_slides(
            slide_text, user_text, file_content, user_id
        )

    except Exception as e:
        logger.error(f"Error in refine_slides_llm: {e}", exc_info=True)
        raise
    finally:
        # Clean up any temporary files
        if temp_file_path:
            _get_file_service().cleanup_temp_file(temp_file_path)


def tag_chat_llm(
    tags,
    user_text=None,
    linked_files=None,
    progress_callback=None,
    action="add",
    user_id=None,
):
    """
    Process tags with their content and linked files to update data and provide refinements.

    Args:
        tags (list): List of tag objects with content, slideMetadata, etc.
        user_text (str, optional): User specification for processing.
        linked_files (list, optional): List of linked files with gcsUrl.
        progress_callback (callable, optional): Callback for progress updates.
        action (str, optional): Operation mode for intelligent row adder ('add', 'update', 'add-and-update').
        user_id (str, optional): User ID for usage tracking.

    Returns:
        dict: Updated tags and text refinements with shape metadata preserved.
    """
    import logging

    logger = logging.getLogger(__name__)

    logger.info(f"Starting tag chat processing for {len(tags)} tags")
    logger.debug(f"User text: {user_text}")
    logger.debug(f"Linked files: {len(linked_files) if linked_files else 0}")

    # Handle file attachments with hybrid approach (text for CSV, multimodal for others)
    file_contents = []
    temp_file_paths = []

    try:
        if linked_files:
            # Create FileService instance with progress callback for this request
            file_service = FileService(progress_callback=progress_callback)

            for file_info in linked_files:
                file_info.get("id")
                # Check if parsedData is already available (enriched by tag_routes)
                parsed_data = file_info.get("parsedData")
                if parsed_data:
                    logger.info(
                        f"Using pre-parsed data for {file_info.get('name', 'unknown')} ({len(parsed_data)} characters)"
                    )
                    # Create text content directly from parsed data
                    from google.genai import types

                    file_content = types.Content(
                        role="user", parts=[types.Part.from_text(text=parsed_data)]
                    )
                    file_contents.append(file_content)
                    # Store parsed data back in file_info for tag-level filtering
                    file_info["_processedTextContent"] = parsed_data
                    continue

                # No parsedData available, download and convert from GCS
                gcs_url = file_info.get("gcsUrl") or file_info.get("url")
                if gcs_url:
                    logger.info(
                        f"Downloading and converting file from GCS: {file_info.get('name', 'unknown')}"
                    )
                    temp_file_path = file_service.download_and_convert_gcs_file(
                        gcs_url, user_id=user_id
                    )
                    temp_file_paths.append(temp_file_path)

                    # Check if this is a CSV file (converted from Excel) that should be text
                    if temp_file_path.endswith(".csv"):
                        logger.info(f"Processing CSV file as text: {temp_file_path}")
                        # Read CSV content as text instead of uploading
                        try:
                            with open(temp_file_path, "r", encoding="utf-8") as f:
                                csv_text = f.read()

                            # Create text content instead of file upload
                            from google.genai import types

                            file_content = types.Content(
                                role="user", parts=[types.Part.from_text(text=csv_text)]
                            )
                            file_contents.append(file_content)
                            # Store parsed data back in file_info for tag-level filtering
                            file_info["_processedTextContent"] = csv_text
                            logger.info(
                                f"CSV file processed as text content ({len(csv_text)} characters)"
                            )
                        except Exception as e:
                            logger.warning(
                                f"Failed to read CSV as text, falling back to upload: {e}"
                            )
                            # Fallback to upload if text reading fails
                            file_content = file_service.upload_to_gemini(
                                temp_file_path, _get_llm_service()
                            )
                            file_contents.append(file_content)
                    else:
                        # Non-CSV files (PDFs, images, etc.) - use multimodal upload
                        logger.info(
                            f"Processing non-CSV file as multimodal: {temp_file_path}"
                        )
                        file_content = file_service.upload_to_gemini(
                            temp_file_path, _get_llm_service()
                        )
                        file_contents.append(file_content)

        # Use the new LLM service for tag processing
        # Pass linked_files with processed content for tag-level file filtering
        return _get_llm_service().process_tag_chat(
            tags,
            user_text,
            file_contents,
            linked_files=linked_files,
            progress_callback=progress_callback,
            action=action,
            user_id=user_id,
        )

    except Exception as e:
        logger.error(f"Error in tag_chat_llm: {e}", exc_info=True)
        raise
    finally:
        # Clean up any temporary files
        for temp_file_path in temp_file_paths:
            # Use the global file service for cleanup (doesn't need progress callback)
            _get_file_service().cleanup_temp_file(temp_file_path)
