"""
Tag Service for handling tag processing, content updates, and shape management.
Provides LLM-based tag content analysis, updates, and parallel processing.
"""

import asyncio
import json
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Dict, List, Optional, Tuple, Union

from google.genai import types

from .base_llm_service import BaseLLMService
from .content_extractor import ContentExtractor
from .llm_providers import LLMConfig, LLMMessage
from .model_output import ModelOutputError, parse_json_object
from .prompt_policy import SOURCE_POLICY
from .tag_processing import chart_suggestions as chart_grid
from .tag_processing import prompts as shape_prompts
from .tag_processing import suggestions as suggestion_grid


class TagService(BaseLLMService):
    """Service class for tag processing and content management operations."""

    def __init__(self):
        """Initialize the tag service with async processing capabilities."""
        super().__init__()
        self.executor = ThreadPoolExecutor(max_workers=3)  # Limit concurrent API calls
        self._current_progress_callback = None
        self._linked_files = []  # For per-tag file content filtering
        self.content_extractor = ContentExtractor()

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        self.executor.shutdown(wait=True, cancel_futures=True)
        self.client.close()

    def _get_file_content_for_tag(self, tag: Dict[str, Any]) -> Optional[str]:
        """
        Get file text content filtered to only files linked to this specific tag.

        This ensures each tag/chart only sees data from files it's actually linked to,
        preventing confusion when multiple files with different data types are attached.

        Args:
            tag: Tag object with fileIds array

        Returns:
            Combined text content from files linked to this tag, or None if no linked files
        """
        tag_file_ids = set(tag.get("fileIds", []))
        if not tag_file_ids or not self._linked_files:
            return None

        # Collect text content from files that match this tag's fileIds
        content_parts = []
        for file_info in self._linked_files:
            file_id = file_info.get("id")
            if file_id in tag_file_ids:
                # Get the processed text content
                text_content = file_info.get("_processedTextContent") or file_info.get(
                    "parsedData"
                )
                if text_content:
                    file_name = file_info.get("name", "Unknown file")
                    content_parts.append(f"=== FILE: {file_name} ===\n{text_content}")

        if content_parts:
            return "\n\n".join(content_parts)

        return None

    def _get_file_content_for_shape(self, shape_data: Dict[str, Any]) -> Optional[str]:
        """
        Get file text content filtered to only files linked to the shape's parent tag.

        This is used in the sync fallback path where we process grouped shapes
        and need to filter file content based on parent_tag_fileIds stored in shape_data.

        Args:
            shape_data: Shape data with parent_tag_fileIds array

        Returns:
            Combined text content from files linked to this shape's parent tag, or None
        """
        shape_file_ids = set(shape_data.get("parent_tag_fileIds", []))
        if not shape_file_ids or not self._linked_files:
            return None

        # Collect text content from files that match this shape's parent tag's fileIds
        content_parts = []
        for file_info in self._linked_files:
            file_id = file_info.get("id")
            if file_id in shape_file_ids:
                # Get the processed text content
                text_content = file_info.get("_processedTextContent") or file_info.get(
                    "parsedData"
                )
                if text_content:
                    file_name = file_info.get("name", "Unknown file")
                    content_parts.append(f"=== FILE: {file_name} ===\n{text_content}")

        if content_parts:
            return "\n\n".join(content_parts)

        return None

    async def process_tag_chat_async(
        self,
        tags: List[Dict[str, Any]],
        user_text: Optional[str] = None,
        file_contents: Optional[List[types.Content]] = None,
        linked_files: Optional[List[Dict[str, Any]]] = None,
        action: str = "add",
        user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Process tags asynchronously by processing each shape individually in parallel."""

        # Store linked_files for per-tag file content filtering
        self._linked_files = linked_files or []

        # Send initialization thinking
        self._send_thinking_update(
            "Analyzing request and preparing to process content..."
        )

        # Separate files into text-convertible and multimodal ONCE (avoid duplication)
        self._send_thinking_update(
            "Examining uploaded files and extracting relevant information..."
        )
        file_text_content, multimodal_files = self._prepare_hybrid_content(
            file_contents
        )

        if file_contents:
            self._send_thinking_update(
                f"Found {len(multimodal_files)} multimodal files and {'text content' if file_text_content else 'no text content'}"
            )

        # Process each tag - check if all shapes are text for combined processing
        semaphore = asyncio.Semaphore(3)  # Rate limiting
        all_tasks = []
        all_results = []

        # Count total shapes for progress tracking
        total_shapes = sum(
            len(
                [
                    item
                    for item in tag.get("content", [])
                    if item.get("shapeType") != "image"
                ]
            )
            for tag in tags
        )
        self._send_thinking_update(
            f"Planning to process {total_shapes} shapes across {len(tags)} tags"
        )

        for tag in tags:
            tag_content = tag.get("content", [])
            # Filter out image shapes
            filtered_content = [
                item for item in tag_content if item.get("shapeType") != "image"
            ]

            if not filtered_content:
                continue

            # Check if all shapes in this tag are text shapes
            shape_types = [item.get("shapeType") for item in filtered_content]
            all_text = (
                all(shape_type == "text" for shape_type in shape_types)
                and len(filtered_content) > 1
            )

            relevant_text = [
                item.get("content")
                for item in filtered_content
                if item.get("shapeType") == "text"
            ]
            if all_text:
                # Process all text shapes together

                self._send_thinking_update(
                    f"Processing {len(filtered_content)} text shapes together for tag '{tag.get('name', 'unknown')}'..."
                )

                # Enrich text shapes with parent metadata before combined processing
                enriched_text_shapes = []
                for content_item in filtered_content:
                    enriched_shape = {
                        **content_item,
                        "parent_tag_id": tag.get("id"),
                        "parent_tag_name": tag.get("name", "N/A"),
                        "slide_metadata": tag.get("slideMetadata", {}),
                        "relevant_text": relevant_text or "",
                    }
                    enriched_text_shapes.append(enriched_shape)

                # Get file content specific to this tag's linked files
                tag_file_content = self._get_file_content_for_tag(tag)
                effective_file_content = (
                    tag_file_content if tag_file_content else file_text_content
                )

                combined_results = await self._process_all_text_shapes_combined(
                    semaphore,
                    tag,
                    enriched_text_shapes,
                    user_text,
                    effective_file_content,
                    multimodal_files,
                    user_id,
                )
                # Extend results directly - each individual shape result
                all_results.extend(combined_results)
            else:
                # Process shapes individually

                self._send_thinking_update(
                    f"Processing {len(filtered_content)} shapes individually for tag '{tag.get('name', 'unknown')}'..."
                )

                # Get file content specific to this tag's linked files
                # This ensures each chart/table only sees data from files it's actually linked to
                tag_file_content = self._get_file_content_for_tag(tag)
                # Fall back to global file content if no tag-specific content found
                effective_file_content = (
                    tag_file_content if tag_file_content else file_text_content
                )

                for content_item in filtered_content:
                    shape_type = content_item.get("shapeType", "unknown")
                    shape_data = {
                        **content_item,
                        "parent_tag_id": tag.get("id"),
                        "parent_tag_name": tag.get("name", "N/A"),
                        "slide_metadata": tag.get("slideMetadata", {}),
                        "relevant_text": relevant_text or "",
                    }

                    task = self._process_single_shape_with_semaphore(
                        semaphore,
                        shape_data,
                        shape_type,
                        user_text,
                        effective_file_content,
                        multimodal_files,
                        action,
                        user_id,
                    )
                    all_tasks.append(task)

        # Wait for individual tasks to complete and add to results
        if all_tasks:
            self._send_thinking_update(
                f"Waiting for {len(all_tasks)} shape processing tasks to complete..."
            )
            individual_results = await asyncio.gather(
                *all_tasks, return_exceptions=True
            )
            # Process results and handle exceptions
            for result in individual_results:
                if result is None:
                    continue
                if isinstance(result, Exception):
                    self.logger.error(
                        f"Task raised exception: {type(result).__name__}: {result}"
                    )
                    continue
                all_results.append(result)

        results = all_results

        # Final reconstruction
        self._send_thinking_update("Reconstructing final response with all updates...")

        final_result = self._reconstruct_tag_response(
            tags, [r for r in results if r is not None]
        )

        # Validate suggestions format
        final_result = self._validate_suggestions_format(final_result, user_id)

        successful_updates = len(
            [
                r
                for r in results
                if r and isinstance(r, dict) and not isinstance(r, Exception)
            ]
        )
        self._send_thinking_update(
            f"✅ Processing complete! {successful_updates}/{total_shapes} shapes successfully updated"
        )

        # Check if we have any successful updates, questions, or only errors (same logic as sync version)
        has_successful_updates = any(
            (
                content_item.get("suggestions")
                and len(content_item.get("suggestions", [])) > 0
            )
            or content_item.get("responseType")
            == "question"  # Questions are valid responses
            for tag in final_result.get("updated_tags", [])
            for content_item in tag.get("content", [])
            if "error" not in content_item
        )

        has_errors = any(
            "error" in content_item
            for tag in final_result.get("updated_tags", [])
            for content_item in tag.get("content", [])
        )

        # If we only have errors and no successful updates, return an error response
        if (
            has_errors
            and not has_successful_updates
            and len(final_result.get("updated_tags", [])) > 0
        ):
            # Collect all error messages
            error_messages = []
            for tag in final_result.get("updated_tags", []):
                for content_item in tag.get("content", []):
                    if "error" in content_item:
                        error_messages.append(content_item["error"])

            # Return consolidated error response
            final_result = {
                "updated_tags": [],
                "error": "; ".join(set(error_messages)),  # Remove duplicates
            }

        # Send final completion through progress callback if available
        if self._current_progress_callback:
            self._current_progress_callback(
                {"stage": "complete", "result": final_result}
            )

        return final_result

    def continue_chart_update(
        self,
        shape_id: int,
        selected_option: str,
        pending_shape_data: Dict[str, Any],
        linked_files: List[Dict[str, Any]],
        tag_id: Optional[str] = None,
        user_id: Optional[str] = None,
        progress_callback: Optional[callable] = None,
    ) -> Dict[str, Any]:
        """
        Continue a chart update after user answers a clarifying question.

        Args:
            shape_id: The shape ID of the chart
            selected_option: The option label the user selected
            pending_shape_data: Original shape data (series, contentRows)
            linked_files: Linked files with parsed data
            tag_id: Optional tag ID for response reconstruction
            user_id: Optional user ID for tracking
            progress_callback: Optional callback for progress updates

        Returns:
            Dictionary with updated_tags containing the chart data
        """

        # Store progress callback for use in retry notifications
        self._current_progress_callback = progress_callback

        try:
            # Extract file content
            file_text_content = None
            for file in linked_files:
                if file.get("parsedData"):
                    file_text_content = file["parsedData"]
                    break

            if not file_text_content:
                return {
                    "updated_tags": [],
                    "error": "No source file data available for chart update",
                }

            # Build shape data for processing
            shape_data = {
                "shapeId": shape_id,
                "shapeType": "chart",
                "series": pending_shape_data.get("series", []),
                "contentRows": pending_shape_data.get("contentRows", []),
                "slideId": pending_shape_data.get("slideId"),
                "slideIndex": pending_shape_data.get("slideIndex"),
                "parent_tag_id": tag_id,
            }

            # Build a continuation prompt with the user's choice
            prompt = shape_prompts.build_chart_continuation_prompt(
                shape_data, selected_option, file_text_content
            )

            # Call LLM for chart data with retry logic for JSON responses
            max_retries = 2
            response = None

            for attempt in range(max_retries + 1):
                if attempt > 0:
                    # This is a retry - send notification to user if callback available

                    self._send_thinking_update(
                        f"Response was in wrong format. Retrying... (attempt {attempt + 1}/{max_retries + 1})"
                    )
                    # Use correction prompt on retry
                    prompt = shape_prompts.build_chart_format_correction_prompt(
                        shape_data, file_text_content
                    )

                response = self._call_llm_for_shape(
                    prompt, shape_data, file_text_content
                )

                # Check if response is JSON (which we don't want)
                if not self._is_json_response(response):
                    if attempt > 0:
                        pass
                    break  # Good format, continue processing

                self.logger.warning(
                    f"Attempt {attempt + 1}: Gemini returned JSON instead of CSV format"
                )

                if attempt == max_retries:
                    # All retries exhausted, return error
                    self.logger.error(
                        "All retry attempts failed - Gemini keeps returning JSON"
                    )
                    return {
                        "updated_tags": [
                            {
                                "id": tag_id,
                                "content": [
                                    {
                                        "shapeId": shape_id,
                                        "shapeType": "chart",
                                        "error": "The AI returned data in the wrong format after multiple attempts. Please try again.",
                                    }
                                ],
                            }
                        ]
                    }

            # Parse the response
            result = self._parse_single_shape_response(response, shape_data)

            # If we got another question (shouldn't happen often), return it
            if result.get("responseType") == "question":
                return {"updated_tags": [{"id": tag_id, "content": [result]}]}

            # Build the response in the expected format
            return {"updated_tags": [{"id": tag_id, "content": [result]}]}

        except Exception as e:
            self.logger.error(f"Error continuing chart update: {e}")
            return {"updated_tags": [], "error": str(e)}

    def _call_llm_for_shape(
        self,
        prompt: str,
        shape_data: Dict[str, Any],
        file_text_content: Optional[str] = None,
    ) -> str:
        """Call LLM with the given prompt for a shape and return the raw response."""
        config = self._get_shape_config(shape_data.get("shapeType", "chart"))

        response = self.client.models.generate_content(
            model=self.model_name, contents=[prompt], config=config
        )

        return response.text

    def process_tag_chat(
        self,
        tags: List[Dict[str, Any]],
        user_text: Optional[str] = None,
        file_contents: Optional[List[types.Content]] = None,
        linked_files: Optional[List[Dict[str, Any]]] = None,
        progress_callback: Optional[callable] = None,
        action: str = "add",
        user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Process tags with their content and linked files to update data.
        Uses async processing when possible, falls back to sync processing.

        Args:
            tags: List of tag objects with content, slideMetadata, etc.
            user_text: Optional user specification for processing
            file_contents: Optional list of file contents for reference
            linked_files: Optional list of linked files with id and _processedTextContent for per-tag filtering
            progress_callback: Optional callback for progress updates
            action: Operation mode for intelligent row adder ('add', 'update', 'add-and-update')
            user_id: Optional user ID for tracking/logging purposes

        Returns:
            Dictionary with updated tags
        """

        # Store linked_files for per-tag file content filtering
        self._linked_files = linked_files or []

        # Store progress callback for use in methods that don't receive it directly
        self._current_progress_callback = progress_callback

        # Choose the execution context before processing. A model failure must not
        # replay the entire job (which can duplicate requests and proposals).
        try:
            asyncio.get_running_loop()
        except RuntimeError:
            return asyncio.run(
                self.process_tag_chat_async(
                    tags, user_text, file_contents, linked_files, action, user_id
                )
            )
        return self._process_tag_chat_sync_fallback(
            tags, user_text, file_contents, action, user_id
        )

    async def _run_async_processing(
        self,
        tags: List[Dict[str, Any]],
        user_text: Optional[str],
        file_contents: Optional[List[types.Content]],
        linked_files: Optional[List[Dict[str, Any]]] = None,
        user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Run the async processing in a new event loop."""
        return await self.process_tag_chat_async(
            tags, user_text, file_contents, linked_files, user_id=user_id
        )

    def _process_tag_chat_sync_fallback(
        self,
        tags: List[Dict[str, Any]],
        user_text: Optional[str] = None,
        file_contents: Optional[List[types.Content]] = None,
        action: str = "add",
        user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Fallback sync processing when async is not available.

        Args:
            tags: List of tag objects with content, slideMetadata, etc.
            user_text: Optional user specification for processing
            file_contents: Optional list of file contents for reference
            action: Operation mode for intelligent row adder ('add', 'update', 'add-and-update')
            user_id: Optional user ID for tracking/logging purposes

        Returns:
            Dictionary with updated tags
        """

        # Send initialization thinking
        self._send_thinking_update(
            "Analyzing request and preparing to process content..."
        )

        # Prepare content for processing
        self._send_thinking_update(
            "Examining uploaded files and extracting relevant information..."
        )
        file_text_content, multimodal_files = self._prepare_hybrid_content(
            file_contents
        )

        if file_contents:
            self._send_thinking_update(
                f"Found {len(multimodal_files)} multimodal files and {'text content' if file_text_content else 'no text content'}"
            )

        # Group shapes by type for efficient processing
        self._send_thinking_update(
            "Organizing content by shape types (tables, text, charts)..."
        )
        shape_groups = self._group_shapes_by_type(tags)

        all_results = []
        total_shapes = sum(len(shapes) for shapes in shape_groups.values())
        processed_count = 0

        self._send_thinking_update(
            f"Planning to process {total_shapes} shapes across {len(shape_groups)} different types"
        )

        # Process each shape group sequentially
        for shape_type, shapes in shape_groups.items():
            self._send_thinking_update(
                f"Starting to process {len(shapes)} {shape_type} shapes..."
            )

            for i, shape_data in enumerate(shapes):
                shape_id = shape_data.get("shapeId", "unknown")
                slide_idx = shape_data.get("slideIndex", "unknown")

                # Send detailed thinking for each shape
                self._send_thinking_update(
                    f"Processing {shape_type} shape #{shape_id} on slide {slide_idx}..."
                )

                try:
                    # Pre-processing analysis
                    if shape_type == "table":
                        rows = len(shape_data.get("contentRows", []))
                        self._send_thinking_update(
                            f"Analyzing table structure: {rows} rows detected"
                        )
                    elif shape_type == "text":
                        content_length = len(str(shape_data.get("content", "")))
                        self._send_thinking_update(
                            f"Analyzing text content: {content_length} characters"
                        )

                    # Get file content specific to this shape's parent tag's linked files
                    # This ensures each chart/table only sees data from files it's actually linked to
                    shape_file_content = self._get_file_content_for_shape(shape_data)
                    # Fall back to global file content if no shape-specific content found
                    effective_file_content = (
                        shape_file_content if shape_file_content else file_text_content
                    )

                    result = self._process_single_shape_sync(
                        shape_data,
                        shape_type,
                        user_text,
                        effective_file_content,
                        multimodal_files,
                        action,
                        user_id,
                    )

                    # Post-processing success
                    if result and isinstance(result, dict):
                        changes_made = (
                            len(result.get("suggestions", []))
                            if "suggestions" in result
                            else 0
                        )
                        if changes_made > 0:
                            self._send_thinking_update(
                                f"✓ Successfully updated {shape_type} with {changes_made} changes"
                            )
                        else:
                            self._send_thinking_update(
                                f"✓ {shape_type} analyzed - no changes needed"
                            )

                    all_results.append(result)
                except Exception as e:
                    self.logger.error(f"Error processing shape {shape_id}: {e}")
                    self._send_thinking_update(
                        f"⚠️ Error processing {shape_type} #{shape_id}: {str(e)}"
                    )
                    all_results.append(
                        e
                    )  # Add exception to results to match async behavior

                processed_count += 1

                # Progress callback if available
                if self._current_progress_callback:
                    progress = (processed_count / total_shapes) * 100
                    # Send structured progress data compatible with SSE format
                    self._current_progress_callback(
                        {
                            "stage": "processing",
                            "message": f"Processed {processed_count}/{total_shapes} shapes ({progress:.1f}%)",
                            "details": {
                                "processed": processed_count,
                                "total": total_shapes,
                                "progress": progress,
                                "current_shape": {
                                    "type": shape_type,
                                    "id": shape_id,
                                    "slide": slide_idx,
                                },
                            },
                        }
                    )

        # Final reconstruction
        self._send_thinking_update("Reconstructing final response with all updates...")

        final_result = self._reconstruct_tag_response(tags, all_results)

        # Validate suggestions format
        final_result = self._validate_suggestions_format(final_result, user_id)

        successful_updates = len(
            [
                r
                for r in all_results
                if r and isinstance(r, dict) and not isinstance(r, Exception)
            ]
        )
        self._send_thinking_update(
            f"✅ Processing complete! {successful_updates}/{total_shapes} shapes successfully updated"
        )

        # Check if we have any successful updates, questions, or only errors
        has_successful_updates = any(
            (
                content_item.get("suggestions")
                and len(content_item.get("suggestions", [])) > 0
            )
            or content_item.get("responseType")
            == "question"  # Questions are valid responses
            for tag in final_result.get("updated_tags", [])
            for content_item in tag.get("content", [])
            if "error" not in content_item
        )

        has_errors = any(
            "error" in content_item
            for tag in final_result.get("updated_tags", [])
            for content_item in tag.get("content", [])
        )

        # If we only have errors and no successful updates/questions, return an error response
        if (
            has_errors
            and not has_successful_updates
            and len(final_result.get("updated_tags", [])) > 0
        ):
            # Collect all error messages
            error_messages = []
            for tag in final_result.get("updated_tags", []):
                for content_item in tag.get("content", []):
                    if "error" in content_item:
                        error_messages.append(content_item["error"])

            # Return consolidated error response
            final_result = {
                "updated_tags": [],
                "error": "; ".join(set(error_messages)),  # Remove duplicates
            }

        # Send final completion through progress callback if available
        if self._current_progress_callback:
            self._current_progress_callback(
                {"stage": "complete", "result": final_result}
            )

        return final_result

    def _send_thinking_update(self, message: str):
        """Send AI thinking process update through progress callback."""
        if self._current_progress_callback:
            self._current_progress_callback(
                {
                    "stage": "thinking",
                    "message": message,
                    "timestamp": None,  # Will be added by the streaming endpoint
                }
            )

    def _stream_generate_content(
        self,
        contents: List[types.Content],
        config: types.GenerateContentConfig,
        model: str = None,
    ) -> str:
        """
        Generate content using streaming API with token-by-token progress updates.

        Args:
            contents: List of content objects for the request
            config: Generation configuration
            model: Optional model override (defaults to self.model_name)

        Returns:
            Complete generated text
        """
        try:
            # Use model override if provided, otherwise use default
            model_to_use = model if model else self.model_name

            # Send initial streaming notification
            if self._current_progress_callback:
                self._current_progress_callback(
                    {
                        "stage": "llm_streaming",
                        "message": "AI is generating response...",
                        "details": {"status": "started", "tokens_received": 0},
                    }
                )

            response = self.client.models.generate_content_stream(
                model=model_to_use, contents=contents, config=config
            )

            complete_text = ""
            token_count = 0
            accumulated_text = ""
            finish_reason = None

            for chunk in response:
                # Check for finish reason
                if chunk.candidates and chunk.candidates[0].finish_reason:
                    finish_reason = chunk.candidates[0].finish_reason
                if chunk.candidates and chunk.candidates[0].content.parts:
                    for part in chunk.candidates[0].content.parts:
                        if hasattr(part, "text") and part.text:
                            chunk_text = part.text
                            complete_text += chunk_text
                            accumulated_text += chunk_text
                            token_count += 1

                            # Send streaming progress every few tokens or for significant chunks
                            if token_count % 5 == 0 or len(chunk_text) > 20:
                                if self._current_progress_callback:
                                    # Get a reasonable preview (last 100 chars)
                                    preview = (
                                        accumulated_text[-100:]
                                        if len(accumulated_text) > 100
                                        else accumulated_text
                                    )
                                    self._current_progress_callback(
                                        {
                                            "stage": "llm_streaming",
                                            "message": f"Generating... ({token_count} tokens)",
                                            "details": {
                                                "status": "streaming",
                                                "tokens_received": token_count,
                                                "preview": preview.strip(),
                                                "total_length": len(complete_text),
                                            },
                                        }
                                    )

            # Log warning if response was truncated
            if finish_reason and str(finish_reason) != "STOP":
                self.logger.warning(f"Unexpected finish_reason: {finish_reason}")

            # Send completion notification
            if self._current_progress_callback:
                # Get a reasonable final preview
                final_preview = (
                    complete_text[:200] + "..."
                    if len(complete_text) > 200
                    else complete_text
                )
                self._current_progress_callback(
                    {
                        "stage": "llm_complete",
                        "message": f"AI generated {token_count} tokens",
                        "details": {
                            "status": "complete",
                            "tokens_received": token_count,
                            "final_length": len(complete_text),
                            "preview": final_preview.strip(),
                        },
                    }
                )

            return complete_text.strip()
        except Exception as e:
            self.logger.error(
                f"Error in streaming generate content: {e}", exc_info=True
            )
            # Send error notification
            if self._current_progress_callback:
                self._current_progress_callback(
                    {
                        "stage": "llm_error",
                        "message": f"AI generation failed: {str(e)}",
                        "details": {"status": "error", "error": str(e)},
                    }
                )
            raise

    def _generate_content_non_streaming(
        self,
        contents: List[types.Content],
        config: types.GenerateContentConfig,
        model: str = None,
    ) -> str:
        """
        Generate content using non-streaming API for reliability with large outputs.

        Args:
            contents: List of content objects for the request
            config: Generation configuration
            model: Optional model override (defaults to self.model_name)

        Returns:
            Complete generated text
        """
        try:
            model_to_use = model if model else self.model_name

            # Send progress notification
            if self._current_progress_callback:
                self._current_progress_callback(
                    {
                        "stage": "llm_streaming",
                        "message": "AI is processing chart data...",
                        "details": {"status": "started", "tokens_received": 0},
                    }
                )

            response = self.client.models.generate_content(
                model=model_to_use, contents=contents, config=config
            )

            # Extract text from response
            if response.candidates and response.candidates[0].content.parts:
                complete_text = ""
                for part in response.candidates[0].content.parts:
                    if hasattr(part, "text") and part.text:
                        complete_text += part.text

                # Check finish reason
                finish_reason = (
                    response.candidates[0].finish_reason
                    if response.candidates
                    else None
                )

                if finish_reason and str(finish_reason) not in [
                    "STOP",
                    "FinishReason.STOP",
                ]:
                    self.logger.warning(f"Unexpected finish_reason: {finish_reason}")

                # Send completion notification
                if self._current_progress_callback:
                    self._current_progress_callback(
                        {
                            "stage": "llm_complete",
                            "message": f"AI generated {len(complete_text)} chars",
                            "details": {
                                "status": "complete",
                                "final_length": len(complete_text),
                                "finish_reason": str(finish_reason)
                                if finish_reason
                                else "unknown",
                            },
                        }
                    )

                return complete_text.strip()
            else:
                raise ValueError("No content in response")

        except Exception as e:
            self.logger.error(
                f"Error in non-streaming generate content: {e}", exc_info=True
            )
            if self._current_progress_callback:
                self._current_progress_callback(
                    {
                        "stage": "llm_error",
                        "message": f"AI generation failed: {str(e)}",
                        "details": {"status": "error", "error": str(e)},
                    }
                )
            raise

    def _stream_generate_content_openrouter(
        self, prompt: str, config: LLMConfig, model: str = None
    ) -> str:
        """
        Generate content using OpenRouter streaming API.

        Args:
            prompt: Text prompt for generation
            config: Generation configuration
            model: Model to use (optional)

        Returns:
            Complete generated text
        """
        try:
            from .llm_providers import OpenRouterLLM

            # Initialize OpenRouter client
            openrouter_client = OpenRouterLLM(model=model)
            messages = [LLMMessage(role="user", content=prompt)]

            complete_text = ""
            for chunk in openrouter_client.generate_stream(messages, config, model):
                complete_text += chunk

            return complete_text.strip()
        except Exception as e:
            self.logger.error(
                f"Error in OpenRouter streaming generate content: {e}", exc_info=True
            )
            raise

    def _parse_tag_chat_response(self, response: str) -> Dict[str, Any]:
        """
        Parse tag chat response from LLM.

        Args:
            response: Raw response from LLM

        Returns:
            Parsed response with updated tags
        """

        # Strip markdown backticks if present
        response = response.strip()
        if response.startswith("```json"):
            response = response[7:]
        if response.startswith("```"):
            response = response[3:]
        if response.endswith("```"):
            response = response[:-3]
        response = response.strip()

        try:
            data = parse_json_object(response)

            # Validate required fields
            if "updated_tags" not in data:
                raise ValueError("Response missing required fields: updated_tags")

            return data
        except (json.JSONDecodeError, ModelOutputError) as e:
            self.logger.warning("Rejected invalid tag chat JSON")
            raise ValueError("LLM did not return valid JSON for tag chat") from e

    def _group_shapes_by_type(
        self, tags: List[Dict[str, Any]]
    ) -> Dict[str, List[Dict[str, Any]]]:
        """Group all shapes from all tags by their type for batch processing."""
        shape_groups = {}

        # First pass: collect all text shapes per tag for context
        text_context_by_tag = {}
        for tag in tags:
            tag_id = tag.get("id")
            text_shapes = []
            for content_item in tag.get("content", []):
                if content_item.get("shapeType") == "text":
                    text_shapes.append(
                        {
                            "shapeId": content_item.get("shapeId"),
                            "content": content_item.get("content", ""),
                            "slideId": content_item.get("slideId"),
                            "slideIndex": content_item.get("slideIndex"),
                        }
                    )
            text_context_by_tag[tag_id] = text_shapes

        # Second pass: group shapes with text context for text shapes
        for tag in tags:
            tag_id = tag.get("id")
            text_context = text_context_by_tag.get(tag_id, [])

            for content_item in tag.get("content", []):
                shape_type = content_item.get("shapeType", "unknown")

                # Skip image shapes for now (they cause parsing issues)
                if shape_type == "image":
                    continue

                shape_data = {
                    **content_item,
                    "parent_tag_id": tag.get("id"),
                    "parent_tag_name": tag.get("name", "N/A"),
                    "parent_tag_fileIds": tag.get(
                        "fileIds", []
                    ),  # Include linked file IDs for filtering
                    "slide_metadata": tag.get("slideMetadata", {}),
                }

                # Add text context for text and table shapes (if text shapes exist)
                if shape_type == "text":
                    shape_data["text_context"] = text_context
                elif shape_type == "table" and text_context:
                    shape_data["text_context"] = text_context

                if shape_type not in shape_groups:
                    shape_groups[shape_type] = []
                shape_groups[shape_type].append(shape_data)

        return shape_groups

    async def _process_single_shape_with_semaphore(
        self,
        semaphore: asyncio.Semaphore,
        shape_data: Dict[str, Any],
        shape_type: str,
        user_text: Optional[str],
        file_text_content: Optional[str],
        multimodal_files: List[types.Content],
        action: str,
        user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Process a single shape with semaphore rate limiting."""
        async with semaphore:
            loop = asyncio.get_event_loop()
            return await loop.run_in_executor(
                self.executor,
                self._process_single_shape_sync,
                shape_data,
                shape_type,
                user_text,
                file_text_content,
                multimodal_files,
                action,
                user_id,
            )

    def _process_single_shape_sync(
        self,
        shape_data: Dict[str, Any],
        shape_type: str,
        user_text: Optional[str],
        file_text_content: Optional[str],
        multimodal_files: List[types.Content],
        action: str = "add",
        user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Process a single shape synchronously."""

        # LLM-GUIDED CONTENT EXTRACTION
        # Use LLM to intelligently identify and extract relevant portions of file content for each shape
        # This reduces token usage while ensuring the right data is sent to the main LLM call
        if file_text_content and shape_type in ["table", "chart"]:
            original_length = len(file_text_content)

            try:
                file_text_content = self.content_extractor.extract_relevant_content(
                    file_text_content, shape_data, shape_type, user_text, self.client
                )
            except Exception as e:
                self.logger.warning(f"LLM-guided extraction failed: {e}")

            new_length = len(file_text_content)
            (
                ((original_length - new_length) / original_length * 100)
                if original_length > 0
                else 0
            )

        # # Check for simplified updater feature flag
        # use_simplified_updater = os.environ.get("USE_SIMPLIFIED_UPDATER", "false").lower() == "true"
        # use_simplified_updater = True
        # if use_simplified_updater and shape_type in ['table', 'chart']:
        #     # Route both tables and charts to simplified updater when feature flag is enabled
        #     self.logger.info(f"Using simplified updater for {shape_type} shape (feature flag enabled)")
        #     simplified_result = self._process_with_simplified_updater(shape_data, file_text_content, user_text, multimodal_files, self._current_progress_callback)
        #     # Return the result directly (including None if no updates found)
        #     return simplified_result

        # Handle table shapes with router-based strategy selection
        if shape_type in ["table", "chart"]:
            # Get shape_id for logging
            shape_id = shape_data.get("shapeId", "unknown")

            # Extract content rows based on shape type
            # Tables use 'contentRows', charts can have data at top-level or inside 'content'
            if shape_type == "chart":
                content_rows = []

                # Chart data can be at top level (from frontend) or inside 'content' object
                # First check top-level contentRows (already formatted)
                if shape_data.get("contentRows"):
                    content_rows = shape_data.get("contentRows", [])

                # Try top-level series data
                if not content_rows and shape_data.get("series"):
                    series = shape_data.get("series", [])
                    if series:
                        # Build content_rows from series data
                        # First row is headers (series names)
                        headers = [""] + [
                            s.get("name", f"Series {i + 1}")
                            for i, s in enumerate(series)
                        ]
                        # Subsequent rows are values
                        max_points = max(
                            (len(s.get("values", [])) for s in series), default=0
                        )
                        content_rows = [headers]
                        for point_idx in range(max_points):
                            row = [f"Point {point_idx + 1}"]
                            for s in series:
                                values = s.get("values", [])
                                row.append(
                                    str(values[point_idx])
                                    if point_idx < len(values)
                                    else ""
                                )
                            content_rows.append(row)

                # Fallback: check inside 'content' object (legacy format)
                if not content_rows:
                    content = shape_data.get("content", {})
                    if isinstance(content, dict):
                        # Try 'cells' first (unified table structure - flattened format)
                        cells = content.get("cells", [])
                        if cells and len(cells) > 0:
                            row_count = content.get("rowCount", 0)
                            col_count = content.get("colCount", 0)
                            if row_count > 0 and col_count > 0:
                                content_rows = [
                                    ["" for _ in range(col_count)]
                                    for _ in range(row_count)
                                ]
                                for cell in cells:
                                    r = cell.get("rowIndex", 0)
                                    c = cell.get("colIndex", 0)
                                    if 0 <= r < row_count and 0 <= c < col_count:
                                        content_rows[r][c] = str(cell.get("value", ""))

                        # Try series inside content
                        if not content_rows and content.get("series"):
                            series = content.get("series", [])
                            if series:
                                headers = [""] + [
                                    s.get("name", f"Series {i + 1}")
                                    for i, s in enumerate(series)
                                ]
                                max_points = max(
                                    (len(s.get("values", [])) for s in series),
                                    default=0,
                                )
                                content_rows = [headers]
                                for point_idx in range(max_points):
                                    row = [f"Point {point_idx + 1}"]
                                    for s in series:
                                        values = s.get("values", [])
                                        row.append(
                                            str(values[point_idx])
                                            if point_idx < len(values)
                                            else ""
                                        )
                                    content_rows.append(row)

            else:
                # Table - use contentRows directly
                content_rows = shape_data.get(
                    "contentRows", shape_data.get("content", [])
                )

            # EARLY DIAGNOSTIC: Log what data we have BEFORE checking conditions

            if not content_rows:
                self.logger.warning(
                    f"⚠️  contentRows is EMPTY or MISSING for shape {shape_id}"
                )
                self.logger.warning(f"   Shape data keys: {list(shape_data.keys())}")
                if shape_type == "chart":
                    # Check top-level chart data
                    self.logger.warning(
                        f"   Top-level contentRows: {bool(shape_data.get('contentRows'))}"
                    )
                    self.logger.warning(
                        f"   Top-level series: {bool(shape_data.get('series'))}"
                    )
                    if shape_data.get("series"):
                        self.logger.warning(
                            f"   Series count: {len(shape_data.get('series', []))}"
                        )
                    # Check nested content
                    content = shape_data.get("content", {})
                    if isinstance(content, dict):
                        self.logger.warning(
                            f"   Nested content keys: {list(content.keys())}"
                        )
                self.logger.warning(
                    "   → Chart appears to be empty or data extraction failed"
                )

            if not file_text_content:
                self.logger.warning("⚠️  file_text_content is EMPTY or MISSING")
                self.logger.warning(
                    "   → Excel file may not have been uploaded or conversion failed"
                )

            if not (content_rows and file_text_content):
                self.logger.error("❌ SKIPPING CHART UPDATE - Missing required data")
                self.logger.error(f"   contentRows present: {bool(content_rows)}")
                self.logger.error(
                    f"   file_text_content present: {bool(file_text_content)}"
                )
                self.logger.error("   → Diagnostic report will NOT be generated")
                self.logger.error(
                    "   → Shape will fall back to regular processing (likely to fail)"
                )

            if content_rows and file_text_content:
                # Charts use regular LLM processing with chart-specific prompt
                # Tables use specialized updaters
                if shape_type == "chart":
                    # Charts go directly to _process_single_shape_regular which uses _build_chart_shape_prompt
                    pass  # Fall through to regular processing below
                else:
                    # Convert to 2D array using simplified updater's method
                    try:
                        from .simplified_table_updater import SimplifiedTableUpdater

                        temp_updater = SimplifiedTableUpdater()
                        table_2d = temp_updater.convert_contentrows_to_2d_array(
                            content_rows
                        )

                        # Route to appropriate updater based on strategy
                        text_context = shape_data.get("text_context", [])
                        strategy = self._route_table_update_strategy(
                            table_2d, file_text_content, user_text, text_context
                        )

                        if strategy == "in_place":
                            # Use table updater for value-only updates

                            table_result = self._process_with_table_updater(
                                shape_data,
                                file_text_content,
                                user_text,
                                multimodal_files,
                                self._current_progress_callback,
                            )
                            if table_result:
                                return table_result
                        else:  # 'structural'
                            # Use simplified updater for structural changes

                            simplified_result = self._process_with_simplified_updater(
                                shape_data,
                                file_text_content,
                                user_text,
                                multimodal_files,
                                self._current_progress_callback,
                                user_id,
                            )
                            if simplified_result:
                                return simplified_result

                    except ImportError:
                        self.logger.warning(
                            "Router failed, falling back to table updater"
                        )
                        table_result = self._process_with_table_updater(
                            shape_data,
                            file_text_content,
                            user_text,
                            multimodal_files,
                            self._current_progress_callback,
                        )
                        if table_result:
                            return table_result
        # elif shape_type == 'chart':
        #     # Check for row adder processing
        #     row_adder_result = self._process_with_row_adder(shape_data, file_text_content, user_text, self._current_progress_callback, action)
        #     if row_adder_result:
        #         return row_adder_result

        # Regular shape processing
        return self._process_single_shape_regular(
            shape_data, user_text, file_text_content, multimodal_files
        )

    def _process_single_shape_regular(
        self,
        shape_data: Dict[str, Any],
        user_text: Optional[str],
        file_text_content: Optional[str],
        multimodal_files: List[types.Content],
    ) -> Dict[str, Any]:
        """Process a single shape using regular LLM processing."""
        shape_type = shape_data.get("shapeType", "unknown")
        shape_id = shape_data.get("shapeId", "unknown")

        try:
            # Build shape-specific prompt
            prompt = self._build_shape_specific_prompt(
                shape_data, shape_type, user_text, False, file_text_content
            )

            # Build content with multimodal files and text
            parts = [types.Part.from_text(text=prompt)]

            contents = [types.Content(role="user", parts=parts)] + multimodal_files

            # Get shape-specific configuration
            config = self._get_shape_config(shape_type)

            # Use full flash model for charts (lite model has lower output token limit)
            model_override = "gemini-2.5-flash" if shape_type == "chart" else None

            # Charts use non-streaming for reliability, other shapes use streaming
            if shape_type == "chart":
                response = self._generate_content_non_streaming(
                    contents, config, model=model_override
                )

                # Check if LLM returned JSON instead of CSV format - retry if so
                if response and self._is_json_response(response):
                    self.logger.warning(
                        "Chart response was JSON, retrying with explicit CSV format instruction"
                    )

                    # Build a correction prompt
                    correction_prompt = f"""Your previous response was in JSON format, which is not supported.

You MUST use this EXACT plain text CSV format:

rowCount:<number>
schema:Category,SeriesName1,SeriesName2
data:
value1,value2,value3
value1,value2,value3

RULES:
- NO JSON (no curly braces {{}}, no square brackets [], no quotes)
- NO markdown code blocks
- First line must be "rowCount:" followed by the number of data rows
- Second line must be "schema:" followed by comma-separated column names
- Third line must be exactly "data:"
- Remaining lines are comma-separated data values

Now provide the chart data in the correct CSV format:

{prompt}"""

                    retry_parts = [types.Part.from_text(text=correction_prompt)]
                    retry_contents = [
                        types.Content(role="user", parts=retry_parts)
                    ] + multimodal_files
                    response = self._generate_content_non_streaming(
                        retry_contents, config, model=model_override
                    )

                    # If still JSON after retry, log error but continue with parse attempt
                    if response and self._is_json_response(response):
                        self.logger.error(
                            "Chart returned JSON format even after retry instruction"
                        )
            else:
                response = self._stream_generate_content(
                    contents, config, model=model_override
                )

            # Store file_text_content in shape_data for post-processing (charts need this)
            if file_text_content and shape_type == "chart":
                shape_data["_file_text_content"] = file_text_content

            # Parse and return result
            return self._parse_single_shape_response(response, shape_data)

        except Exception as e:
            self.logger.error(
                f"Error processing {shape_type} shape {shape_id}: {e}", exc_info=True
            )
            # Return error result in expected format
            return {
                "shapeId": shape_id,
                "parent_tag_id": shape_data.get("parent_tag_id"),
                "error": str(e),
                "suggestions": suggestion_grid.create_unchanged_suggestions(shape_data),
            }

    def _process_chart_server_side(
        self, shape_data: Dict[str, Any], file_text_content: str
    ) -> Dict[str, Any]:
        """
        Process large chart data using hybrid approach:
        1. Gemini provides column mappings (tiny output, ~30 tokens)
        2. Server extracts actual data using those mappings (no token limits)

        This keeps Gemini's intelligence for understanding context while avoiding
        output token limits for large datasets.
        """
        import csv
        from io import StringIO

        # Get series names from shape data
        series_data = shape_data.get("series", [])
        chart_series_names = (
            [s.get("name", f"Series {i}") for i, s in enumerate(series_data)]
            if series_data
            else []
        )

        try:
            # Parse CSV content
            lines = file_text_content.strip().split("\n")

            # Try to detect delimiter
            first_line = lines[0] if lines else ""
            delimiter = "," if "," in first_line else "\t"

            reader = csv.reader(StringIO(file_text_content), delimiter=delimiter)
            rows = list(reader)

            if not rows:
                raise ValueError("Empty CSV content")

            # Get headers (first row)
            headers = [h.strip() for h in rows[0]]
            data_rows = rows[1:]

            # Use Gemini to get column mappings (smart part - tiny output)
            column_mapping = self._get_column_mapping_from_llm(
                headers, chart_series_names
            )

            if column_mapping:
                category_idx = column_mapping.get("category_column", 0)
                series_column_map = column_mapping.get("series", {})
            else:
                # Retry once with more explicit prompt before failing
                column_mapping = self._get_column_mapping_from_llm(
                    headers, chart_series_names, retry=True
                )

                if column_mapping:
                    category_idx = column_mapping.get("category_column", 0)
                    series_column_map = column_mapping.get("series", {})
                else:
                    # Don't fall back to dumb approaches - let Gemini handle the intelligence
                    raise ValueError(
                        f"Gemini could not map columns {headers} to series {chart_series_names}. "
                        "Please check that the source file columns match the chart series names."
                    )

            if not series_column_map:
                raise ValueError(
                    f"Could not map any series {chart_series_names} to columns {headers}"
                )

            # Extract categories and series values
            categories = []
            series_values = {name: [] for name in chart_series_names}

            for row in data_rows:
                if len(row) <= category_idx:
                    continue

                # Get category (date/label)
                categories.append(row[category_idx])

                # Get each series value
                for series_name, col_idx in series_column_map.items():
                    if col_idx < len(row):
                        value = row[col_idx].strip()
                        # Try to convert to number
                        try:
                            # Remove commas from numbers like "652,727,963"
                            value_clean = value.replace(",", "")
                            if "." in value_clean:
                                series_values[series_name].append(float(value_clean))
                            else:
                                series_values[series_name].append(int(value_clean))
                        except ValueError:
                            series_values[series_name].append(value)
                    else:
                        series_values[series_name].append(0)

            # Build series list
            combined_series = [
                {"name": name, "values": values}
                for name, values in series_values.items()
            ]

            # Build suggestions from extracted data
            suggestions = chart_grid.build_suggestions_from_compact(
                categories, combined_series, None
            )

            return {
                "shapeId": shape_data.get("shapeId"),
                "parent_tag_id": shape_data.get("parent_tag_id"),
                "shapeType": "chart",
                "suggestions": suggestions,
                "series": combined_series,
            }

        except Exception as e:
            self.logger.error(
                f"Server-side chart extraction failed: {e}", exc_info=True
            )
            # Return error result
            return {
                "shapeId": shape_data.get("shapeId"),
                "parent_tag_id": shape_data.get("parent_tag_id"),
                "error": f"Server-side extraction failed: {e}",
                "suggestions": suggestion_grid.create_unchanged_suggestions(shape_data),
            }

    def _get_column_mapping_from_llm(
        self, headers: List[str], series_names: List[str], retry: bool = False
    ) -> Optional[Dict[str, Any]]:
        """
        Ask Gemini to map CSV columns to chart series.

        This is the "smart" part - Gemini understands context and can map
        columns like "Adj Close" to a series named "Close", or identify
        that "Date" should be the category column.

        Returns: {"category_column": 0, "series": {"Close": 4, "Volume": 5}}
        """
        if retry:
            # More explicit prompt for retry attempt
            prompt = f"""I need you to map CSV column indices to chart series names.

Here are the CSV columns with their 0-based indices:
{list(enumerate(headers))}

Here are the chart series that need data:
{series_names}

Your task:
1. Identify which column should be the category/x-axis (usually Date, Period, Time, or the first column)
2. For each series name, find the best matching column index

Return a JSON object with this exact structure:
{{"category_column": <integer index>, "series": {{"<series_name>": <integer index>, ...}}}}

Example: If columns are [(0, 'Date'), (1, 'Open'), (2, 'Close')] and series are ['Close']:
{{"category_column": 0, "series": {{"Close": 2}}}}

Return ONLY valid JSON, nothing else."""
        else:
            prompt = f"""Map CSV columns to chart series. Return JSON only.

CSV COLUMNS (0-indexed): {list(enumerate(headers))}

CHART SERIES NEEDED: {series_names}

Return JSON mapping column indices:
{{"category_column": <index of date/label column>, "series": {{<series_name>: <column_index>, ...}}}}

Rules:
- category_column is usually Date, Period, or the first column
- Match series names to the most appropriate columns
- If a series name doesn't match any column, omit it

Return ONLY the JSON, no explanation."""

        try:
            config = types.GenerateContentConfig(
                temperature=0,
                max_output_tokens=500,
            )

            response = self.client.models.generate_content(
                model="gemini-2.0-flash", contents=prompt, config=config
            )

            result = response.text.strip()

            # Strip markdown if present
            if result.startswith("```"):
                result = result.split("\n", 1)[1].rsplit("```", 1)[0].strip()

            mapping = parse_json_object(result)
            return mapping

        except Exception as e:
            self.logger.error(f"LLM column mapping failed: {e}")
            return None

    def _reconstruct_tag_response(
        self,
        original_tags: List[Dict[str, Any]],
        results: List[Union[Dict[str, Any], Exception]],
    ) -> Dict[str, Any]:
        """Reconstruct the original tag structure with processed results."""
        updated_tags = []

        # Create a mapping of shape results by composite key (parent_tag_id + shapeId)
        shape_results = {}
        for result in results:
            if isinstance(result, Exception):
                continue
            if isinstance(result, dict) and "shapeId" in result:
                # Use composite key to handle cases where multiple tags have same shapeId
                parent_tag_id = result.get("parent_tag_id", "unknown")
                shape_id = result["shapeId"]
                composite_key = f"{parent_tag_id}_{shape_id}"
                shape_results[composite_key] = result

        # Rebuild tags with updated content
        for tag in original_tags:
            updated_content = []

            for content_item in tag.get("content", []):
                shape_id = content_item.get("shapeId")
                tag_id = tag.get("id")
                composite_key = f"{tag_id}_{shape_id}"

                if composite_key in shape_results:
                    # Use processed result
                    shape_result = shape_results[composite_key]
                    is_question = shape_result.get("responseType") == "question"

                    # Check if this is an error result
                    if "error" in shape_result:
                        updated_content.append(
                            {
                                "shapeId": shape_id,
                                "slideId": content_item.get("slideId"),
                                "slideIndex": content_item.get("slideIndex"),
                                "shapeType": content_item.get("shapeType"),
                                "error": shape_result["error"],
                                "error_details": shape_result.get("error_details", {}),
                                "suggestions": [],
                            }
                        )
                    elif is_question:
                        # Pass through question response for frontend to display
                        linked_files_for_question = shape_result.get("linkedFiles", [])
                        updated_content.append(
                            {
                                "shapeId": shape_id,
                                "slideId": content_item.get("slideId"),
                                "slideIndex": content_item.get("slideIndex"),
                                "shapeType": content_item.get("shapeType"),
                                "responseType": "question",
                                "question": shape_result.get("question", ""),
                                "options": shape_result.get("options", []),
                                "pendingShapeData": shape_result.get(
                                    "pendingShapeData", {}
                                ),
                                "linkedFiles": linked_files_for_question,  # Include files for continuation
                                "suggestions": [],  # Questions don't have suggestions yet
                            }
                        )
                    else:
                        updated_content.append(
                            {
                                "shapeId": shape_id,
                                "slideId": content_item.get("slideId"),
                                "slideIndex": content_item.get("slideIndex"),
                                "shapeType": content_item.get("shapeType"),
                                "suggestions": shape_result.get("suggestions", []),
                                **(
                                    {"series": shape_result["series"]}
                                    if "series" in shape_result
                                    and content_item.get("shapeType") == "chart"
                                    else {}
                                ),
                            }
                        )
                else:
                    # Skip shapes that weren't processed (no updates found)
                    continue

            updated_tags.append({"id": tag.get("id"), "content": updated_content})

        return {"updated_tags": updated_tags}

    def _validate_suggestions_format(
        self, result: Dict[str, Any], user_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Validate and fix suggestions format to ensure it's always a 2D array.
        This prevents client-side errors like "row.forEach is not a function".

        Args:
            result: The result dict with updated_tags
            user_id: Optional user ID for logging

        Returns:
            The result dict with validated suggestions
        """
        if not result.get("updated_tags"):
            return result

        for tag in result["updated_tags"]:
            if "content" not in tag:
                continue

            for content_item in tag["content"]:
                if "suggestions" not in content_item:
                    continue

                suggestions = content_item["suggestions"]

                # Check if suggestions is a list
                if not isinstance(suggestions, list):
                    self.logger.warning(
                        "Non-list suggestions detected, converting to empty array",
                        extra={
                            "user_id": user_id,
                            "suggestions_type": type(suggestions).__name__,
                            "shape_id": content_item.get("shapeId"),
                        },
                    )
                    content_item["suggestions"] = []
                    continue

                # Validate each row is also a list
                for idx, row in enumerate(suggestions):
                    if not isinstance(row, list):
                        self.logger.warning(
                            f"Non-list row detected at index {idx}, converting to empty array",
                            extra={
                                "user_id": user_id,
                                "row_type": type(row).__name__,
                                "shape_id": content_item.get("shapeId"),
                                "row_index": idx,
                            },
                        )
                        suggestions[idx] = []

        return result

    def _prepare_hybrid_content(
        self, file_contents: Optional[List[types.Content]]
    ) -> Tuple[Optional[str], List[types.Content]]:
        """Separate files into text-convertible and multimodal categories."""
        if not file_contents:
            return None, []

        text_content = ""
        multimodal_files = []

        for i, file_content in enumerate(file_contents):
            try:
                is_text_convertible = False

                # Check if file can be converted to text
                if hasattr(file_content, "parts") and file_content.parts:
                    for part in file_content.parts:
                        if hasattr(part, "text") and part.text:
                            # Direct text content
                            text_content += f"\n{part.text}\n"
                            is_text_convertible = True
                        elif hasattr(part, "inline_data") and part.inline_data:
                            # Handle different file types
                            mime_type = getattr(
                                part.inline_data, "mime_type", ""
                            ).lower()
                            data = part.inline_data.data

                            if "csv" in mime_type or "text" in mime_type:
                                # Convert CSV/text files to text
                                try:
                                    if isinstance(data, bytes):
                                        decoded_text = data.decode("utf-8")
                                    else:
                                        decoded_text = str(data)
                                    text_content += f"\n--- REFERENCE FILE {i + 1} (CSV/TEXT) ---\n{decoded_text}\n"
                                    is_text_convertible = True
                                except UnicodeDecodeError:
                                    self.logger.warning(
                                        f"Could not decode file {i + 1} as UTF-8, treating as multimodal"
                                    )
                                    is_text_convertible = False
                            else:
                                # PDFs, images, Excel, etc. - keep as multimodal
                                is_text_convertible = False

                # If not convertible to text, keep as multimodal file
                if not is_text_convertible:
                    multimodal_files.append(file_content)
                    # Add note in text content about multimodal file
                    file_type = self._get_file_type_description(file_content)
                    text_content += f"\n--- REFERENCE FILE {i + 1} ({file_type}) ---\n[Multimodal file - content processed via file upload]\n"

            except Exception as e:
                self.logger.warning(f"Error processing file content {i + 1}: {e}")
                # On error, treat as multimodal to be safe
                multimodal_files.append(file_content)
                text_content += f"\n--- REFERENCE FILE {i + 1} (ERROR) ---\n[Error processing file: {str(e)} - treating as multimodal]\n"

        return text_content.strip() if text_content.strip() else None, multimodal_files

    def _get_file_type_description(self, file_content: types.Content) -> str:
        """Get a description of the file type for logging/notes."""
        try:
            if hasattr(file_content, "parts") and file_content.parts:
                for part in file_content.parts:
                    if hasattr(part, "inline_data") and part.inline_data:
                        mime_type = getattr(part.inline_data, "mime_type", "").upper()
                        return mime_type if mime_type else "UNKNOWN"
            return "UNKNOWN"
        except:
            return "UNKNOWN"

    def _build_shape_specific_prompt(
        self,
        shape_data: Dict[str, Any],
        shape_type: str,
        user_text: Optional[str],
        has_files: bool,
        file_text_content: Optional[str] = None,
    ) -> str:
        """Build specialized prompt based on shape type."""
        tag_name = shape_data.get("tag_name", "N/A")
        slide_metadata = shape_data.get("slide_metadata", {})

        if shape_type == "chart":
            return shape_prompts.build_chart_shape_prompt(
                shape_data,
                tag_name,
                slide_metadata,
                user_text,
                has_files,
                file_text_content,
            )
        elif shape_type == "table":
            return shape_prompts.build_table_shape_prompt(
                shape_data,
                tag_name,
                slide_metadata,
                user_text,
                has_files,
                file_text_content,
            )
        else:  # text
            # Pass text context for text shapes only
            text_context = shape_data.get("text_context", [])
            return shape_prompts.build_text_shape_prompt(
                shape_data,
                tag_name,
                slide_metadata,
                user_text,
                has_files,
                file_text_content,
                text_context,
            )

    def _get_shape_config(self, shape_type: str) -> types.GenerateContentConfig:
        """Get generation configuration optimized for specific shape types."""
        base_config = {
            "safety_settings": self._get_safety_settings(),
            "max_output_tokens": 32000,
            "top_p": 1,
        }

        if shape_type == "chart":
            # Charts need higher token limit for large datasets (251+ rows)
            return types.GenerateContentConfig(
                safety_settings=self._get_safety_settings(),
                max_output_tokens=65000,  # Gemini 2.5 Flash supports 65536
                top_p=1,
                temperature=0.1,  # Low temperature for data accuracy
                system_instruction=[
                    SOURCE_POLICY,
                    "You are a chart data accuracy assistant.",
                    "Focus on updating chart values with accurate data from reference files.",
                    "IMPORTANT: Always use plain CSV text format, never JSON.",
                    "Your response must start with rowCount: or QUESTION: - nothing else.",
                ],
            )
        elif shape_type == "table":
            return types.GenerateContentConfig(
                **base_config,
                temperature=0.1,  # Low temperature for data accuracy
                system_instruction=[
                    SOURCE_POLICY,
                    "You are a table data accuracy assistant.",
                    "CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.",
                    "USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.",
                    "Focus on updating table cells with accurate data from reference files.",
                    "Maintain table structure and formatting.",
                    "Return only valid JSON responses.",
                ],
            )
        else:  # text
            return types.GenerateContentConfig(
                **base_config,
                temperature=0.2,  # Slightly higher for text refinement
                system_instruction=[
                    SOURCE_POLICY,
                    "You are a text refinement assistant.",
                    "CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.",
                    "USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.",
                    "Focus on improving text content clarity and accuracy.",
                    "Maintain original intent and structure.",
                    "Return only valid JSON responses.",
                ],
            )

    def _parse_single_shape_response(
        self, response: str, shape_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Parse response for a single shape."""
        shape_type = shape_data.get("shapeType", "unknown")

        # Charts use CSV-style format for reliability with large datasets
        if shape_type == "chart":
            # Check if this is a clarifying question response
            response_stripped = response.strip()

            if response_stripped.startswith("QUESTION:"):
                question_data = self._parse_chart_question_response(response_stripped)
                # Extract minimal file info for continuation (without parsedData to keep payload small)
                linked_files_minimal = []
                if hasattr(self, "_linked_files") and self._linked_files:
                    for f in self._linked_files:
                        linked_files_minimal.append(
                            {
                                "id": f.get("id"),
                                "name": f.get("name"),
                                "gcsUrl": f.get("gcsUrl"),
                            }
                        )
                return {
                    "shapeId": shape_data.get("shapeId"),
                    "parent_tag_id": shape_data.get("parent_tag_id"),
                    "shapeType": "chart",
                    "responseType": "question",
                    "question": question_data["question"],
                    "options": question_data["options"],
                    "slideId": shape_data.get("slideId"),
                    "slideIndex": shape_data.get("slideIndex"),
                    # Include shape context for continuation
                    "pendingShapeData": {
                        "series": shape_data.get("series", []),
                        "contentRows": shape_data.get("contentRows", []),
                        "slideId": shape_data.get("slideId"),
                        "slideIndex": shape_data.get("slideIndex"),
                    },
                    # Include linked files for continuation (will be re-enriched from GCS)
                    "linkedFiles": linked_files_minimal,
                }

            # Otherwise parse as CSV data response
            try:
                data = self._parse_csv_chart_response(response)
                # Build suggestions from parsed data
                suggestions = chart_grid.build_suggestions_from_compact(
                    data["categories"],
                    data["series"],
                    data.get("citation"),
                )
                return {
                    "shapeId": shape_data.get("shapeId"),
                    "parent_tag_id": shape_data.get("parent_tag_id"),
                    "shapeType": "chart",
                    "responseType": "data",
                    "suggestions": suggestions,
                    "series": data["series"],
                    "slideId": shape_data.get("slideId"),
                    "slideIndex": shape_data.get("slideIndex"),
                }
            except ValueError as e:
                self.logger.error(f"CSV chart parse error: {e}")

                return {
                    "shapeId": shape_data.get("shapeId"),
                    "parent_tag_id": shape_data.get("parent_tag_id"),
                    "error": str(e),
                    "suggestions": suggestion_grid.create_unchanged_suggestions(
                        shape_data
                    ),
                }

        # Non-chart shapes use JSON format
        try:
            # Strip markdown backticks if present
            response = response.strip()
            if response.startswith("```json"):
                response = response[7:]
            if response.startswith("```"):
                response = response[3:]
            if response.endswith("```"):
                response = response[:-3]
            response = response.strip()

            # Fix truncated JSON - Gemini sometimes drops closing brackets/braces

            data = parse_json_object(response)

            # Ensure data is a dictionary
            if not isinstance(data, dict):
                self.logger.warning(
                    f"LLM returned non-dict response for {shape_type} shape: {type(data)}"
                )
                return {
                    "shapeId": shape_data.get("shapeId"),
                    "parent_tag_id": shape_data.get("parent_tag_id"),
                    "suggestions": suggestion_grid.create_unchanged_suggestions(
                        shape_data
                    ),
                }

            # Handle shape-specific post-processing
            if shape_type == "text":
                data = self._post_process_text_shape_response(data, shape_data)

            # Add shapeId and parent_tag_id to the result for reconstruction
            data["shapeId"] = shape_data.get("shapeId")
            data["parent_tag_id"] = shape_data.get("parent_tag_id")

            return data

        except (json.JSONDecodeError, ModelOutputError) as e:
            self.logger.error(f"JSON parse error: {e}")

            self.logger.error(f"Response length: {len(response)} chars")
            # Return empty suggestions on parse error
            return {
                "shapeId": shape_data.get("shapeId"),
                "parent_tag_id": shape_data.get("parent_tag_id"),
                "suggestions": suggestion_grid.create_unchanged_suggestions(shape_data),
            }

    def _post_process_text_shape_response(
        self, data: Dict[str, Any], shape_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Post-process text shape response to match expected format."""
        # Check if response is already in correct format
        if "suggestions" in data and isinstance(data["suggestions"], list):
            return data

        # Convert from simple format to text shape format
        if all(key in data for key in ["oldValue", "value", "citation"]):
            return {
                "shapeType": "text",
                "suggestions": [
                    [
                        {
                            "oldValue": data["oldValue"],
                            "value": data["value"],
                            "citation": data["citation"],
                        }
                    ]
                ],
            }

        # Fallback: create unchanged suggestions
        return {
            "shapeType": "text",
            "suggestions": suggestion_grid.create_unchanged_suggestions(
                shape_data.get("shape", {})
            ),
        }

    def _post_process_chart_shape_response(
        self, data: Dict[str, Any], shape_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        Post-process chart shape response to build suggestions from Gemini's compact output.

        Gemini returns chart data in a compact format:
        - categories: array of category labels (dates, quarters, etc.)
        - series: array of {name, values} objects
        - citation: source description

        This method converts the compact format into the full suggestions array
        that the client expects.

        Args:
            data: Parsed JSON response from LLM
            shape_data: Original shape data with contentRows

        Returns:
            Data with 'suggestions' array matching the expected format
        """
        # Check if response already has suggestions (legacy format)
        if "suggestions" in data and isinstance(data["suggestions"], list):
            return data

        # Check for new compact format from Gemini
        categories = data.get("categories", [])
        series_list = data.get("series", [])
        citation = data.get("citation")

        if categories and series_list:
            suggestions = chart_grid.build_suggestions_from_compact(
                categories, series_list, citation
            )
            return {
                "shapeType": "chart",
                "suggestions": suggestions,
                "series": series_list,  # Include series data for potential client-side use
            }

        # Legacy: Check for mapping format
        series_mappings = data.get("series_mappings", data.get("column_mappings", []))
        if series_mappings:
            # Fall back to old mapping-based approach
            return self._post_process_chart_mapping_response(data, shape_data)

        return {
            "shapeType": "chart",
            "suggestions": suggestion_grid.create_unchanged_suggestions(shape_data),
        }

    def _parse_chart_question_response(self, response: str) -> Dict[str, Any]:
        """
        Parse a clarifying question response from Gemini for chart updates.

        Expected format:
        ```
        QUESTION: <question text>
        OPTIONS:
        - <option label>: <description>
        - <option label>: <description>
        ```

        Returns:
            Dict with 'question' (str) and 'options' (list of {label, description})
        """
        lines = response.strip().split("\n")

        # Extract the question (first line after QUESTION:)
        question = ""
        options = []
        in_options = False

        for line in lines:
            line = line.strip()

            if line.startswith("QUESTION:"):
                question = line[9:].strip()
            elif line == "OPTIONS:":
                in_options = True
            elif in_options and line.startswith("- "):
                # Parse option line: "- Label: Description"
                option_text = line[2:].strip()
                if ":" in option_text:
                    label, description = option_text.split(":", 1)
                    options.append(
                        {"label": label.strip(), "description": description.strip()}
                    )
                else:
                    # No description, just use the text as label
                    options.append({"label": option_text, "description": ""})

        # Ensure we have at least some options
        if not options:
            options = [
                {
                    "label": "Replace all data",
                    "description": "Replace existing chart data with source data",
                },
                {"label": "Keep existing", "description": "Do not update the chart"},
            ]

        return {"question": question, "options": options}

    def _parse_csv_chart_response(self, response: str) -> Dict[str, Any]:
        """
        Parse CSV-style chart response from Gemini.

        Expected format:
        ```
        rowCount:251
        schema:Category,Close,Volume
        data:
        9/4/2025,56.23,692303655
        9/3/2025,57.01,699775544
        ...
        ```

        Returns:
            Dict with 'categories', 'series' arrays

        Raises:
            ValueError: If response is truncated or malformed
        """
        # Strip markdown code blocks if present (shouldn't happen with updated prompt)
        response = response.strip()
        if response.startswith("```"):
            # Remove opening ``` and any language identifier
            first_newline = response.find("\n")
            if first_newline != -1:
                response = response[first_newline + 1 :]
        if response.endswith("```"):
            response = response[:-3]
        response = response.strip()

        lines = response.split("\n")

        # Parse header lines
        expected_row_count = None
        schema = []
        data_start_idx = None

        for i, line in enumerate(lines):
            line = line.strip()
            if line.startswith("rowCount:"):
                try:
                    expected_row_count = int(line.split(":", 1)[1].strip())
                except ValueError:
                    pass
            elif line.startswith("schema:"):
                schema = [col.strip() for col in line.split(":", 1)[1].split(",")]
            elif line == "data:":
                data_start_idx = i + 1
                break

        if not schema:
            raise ValueError("Missing schema line in chart response")
        if data_start_idx is None:
            raise ValueError("Missing 'data:' marker in chart response")
        if len(schema) < 2:
            raise ValueError(
                f"Schema must have at least Category + 1 series, got: {schema}"
            )

        # Parse data rows
        data_rows = []
        for i in range(data_start_idx, len(lines)):
            line = lines[i].strip()
            if not line:
                continue
            values = line.split(",")
            if len(values) != len(schema):
                # Check if this is truncation (last row incomplete)
                if i == len(lines) - 1 and len(values) < len(schema):
                    self.logger.warning(
                        f"Truncated row detected at line {i}, skipping: {line[:50]}..."
                    )
                    continue
                else:
                    raise ValueError(
                        f"Row {i - data_start_idx + 1} has {len(values)} values, expected {len(schema)}: {line[:100]}"
                    )
            data_rows.append(values)

        # Log row count info (the declared rowCount is informational, not a hard requirement)
        actual_row_count = len(data_rows)
        if expected_row_count is not None and actual_row_count != expected_row_count:
            # This is not necessarily an error - the LLM might have declared the wrong count
            # or intentionally returned a different number of rows based on the data
            pass

        if actual_row_count == 0:
            raise ValueError("No data rows found in chart response")

        # Build categories and series arrays
        categories = [row[0] for row in data_rows]
        series_list = []

        for col_idx in range(1, len(schema)):
            series_name = schema[col_idx]
            values = []
            for row in data_rows:
                val = row[col_idx].strip()
                # Try to convert to number
                try:
                    if "." in val:
                        values.append(float(val))
                    else:
                        values.append(int(val))
                except ValueError:
                    values.append(val)
            series_list.append({"name": series_name, "values": values})

        return {
            "categories": categories,
            "series": series_list,
            "citation": None,
        }

    def _is_json_response(self, response: str) -> bool:
        """
        Check if a response appears to be JSON format instead of expected CSV.
        Used to detect when LLM ignores CSV format instructions.
        """
        if not response:
            return False
        stripped = response.strip()
        # Check for JSON object or array start
        if stripped.startswith("{") or stripped.startswith("["):
            return True
        # Check for markdown JSON code block
        if stripped.startswith("```json"):
            return True
        # Check if it contains JSON-like structure early in the response
        # (e.g., {"rowCount": instead of rowCount:)
        if '{"rowCount"' in stripped[:100] or '{"schema"' in stripped[:100]:
            return True
        return False

    def _post_process_chart_mapping_response(
        self, data: Dict[str, Any], shape_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        Legacy: Post-process chart response using mapping format.

        This is the old approach where Gemini returns column mappings and we parse the CSV server-side.
        Kept for backwards compatibility but new format is preferred.
        """
        series_mappings = data.get("series_mappings", data.get("column_mappings", []))
        category_column = data.get(
            "category_source_column", data.get("category_column", "")
        )
        chart_orientation = data.get("chart_orientation", "rows_are_datapoints")
        citation = data.get("citation")

        if not series_mappings:
            return {
                "shapeType": "chart",
                "suggestions": suggestion_grid.create_unchanged_suggestions(shape_data),
            }

        # Get source file content
        file_text_content = shape_data.get("_file_text_content", "")
        if not file_text_content:
            return {
                "shapeType": "chart",
                "suggestions": suggestion_grid.create_unchanged_suggestions(shape_data),
            }

        # Parse CSV data from file
        source_data = self._parse_csv_data(file_text_content)
        if not source_data or "headers" not in source_data:
            return {
                "shapeType": "chart",
                "suggestions": suggestion_grid.create_unchanged_suggestions(shape_data),
            }

        headers = source_data["headers"]
        rows = source_data["rows"]

        # Build column index mapping from headers
        header_lower = {h.lower(): i for i, h in enumerate(headers)}

        # Find category column index
        category_idx = header_lower.get(category_column.lower(), 0)

        # Map series names to column indices
        series_to_col_idx = {}
        for mapping in series_mappings:
            # Support both field name formats
            series_name = mapping.get("chart_series", mapping.get("series_name", ""))
            source_column = mapping.get("source_column", "")
            col_idx = header_lower.get(source_column.lower())
            if col_idx is not None:
                series_to_col_idx[series_name] = col_idx

        # Get ordered list of series names
        series_names = [
            m.get("chart_series", m.get("series_name", "")) for m in series_mappings
        ]
        len(rows)

        # Build suggestions based on Gemini's determined orientation
        if chart_orientation == "columns_are_datapoints":
            # Transposed layout: rows are series, columns are data points
            # Row 0: [empty, Date1, Date2, Date3, ...]
            # Row 1: [Series1, val1, val2, val3, ...]
            suggestions = chart_grid.build_transposed_suggestions(
                rows, series_names, series_to_col_idx, category_idx, citation
            )
        else:
            # Standard layout: rows are data points, columns are series
            # Row 0: [Date, Series1, Series2, ...]
            # Row 1: [Date1, val1, val2, ...]
            suggestions = chart_grid.build_standard_suggestions(
                rows,
                series_names,
                series_to_col_idx,
                category_idx,
                category_column,
                citation,
            )

        return {"shapeType": "chart", "suggestions": suggestions}

    def _parse_csv_data(self, file_content: str) -> Dict[str, Any]:
        """Parse CSV content into headers and rows."""
        try:
            lines = file_content.strip().split("\n")
            if not lines:
                return {}

            # Parse header row
            headers = [h.strip().strip('"') for h in lines[0].split(",")]

            # Parse data rows
            rows = []
            for line in lines[1:]:
                if not line.strip():
                    continue
                # Simple CSV parsing (handles quoted values)
                values = []
                current = ""
                in_quotes = False
                for char in line:
                    if char == '"':
                        in_quotes = not in_quotes
                    elif char == "," and not in_quotes:
                        values.append(current.strip().strip('"'))
                        current = ""
                    else:
                        current += char
                values.append(current.strip().strip('"'))
                rows.append(values)

            return {"headers": headers, "rows": rows}

        except Exception as e:
            self.logger.error(f"Error parsing CSV data: {e}")
            return {}

    def _route_table_update_strategy(
        self,
        table_2d: List[List[Any]],
        source_document: str,
        user_text: Optional[str],
        text_context: Optional[List[Dict[str, Any]]] = None,
    ) -> str:
        """
        Quick LLM call to determine table update strategy.

        Args:
            table_2d: Current table as 2D array
            source_document: Source data to update from
            user_text: User instructions

        Returns:
            'in_place' for value-only updates, 'structural' for row/column additions
        """
        try:
            # Format table for analysis
            table_preview = self._format_table_preview(table_2d)
            source_preview = source_document if source_document else "No source"

            prompt = f"""Analyze this table update scenario and determine the best strategy.

**CURRENT TABLE:**
{table_preview}

**SOURCE DATA PREVIEW:**
{source_preview}

**USER REQUEST:** {user_text or "Update table with source data"}"""

            # Add text context if available
            if text_context and len(text_context) > 0:
                context_text = ""
                for ctx_shape in text_context:
                    content = ctx_shape.get("content", "").strip()
                    if content:
                        context_text += f'- "{content}"\n'

                if context_text:
                    prompt += f"""

**TEXT CONTEXT FROM SLIDE:**
{context_text.strip()}"""

            prompt += '''

**DECISION CRITERIA:**
- **in_place**: Only cell values need updating, no new rows/columns, no header changes
- **structural**: Adding new time periods (Q4 2024, FY 2025, etc.), new rows, or changing table structure

**EXAMPLES:**
- Source has Q4 2024 data, table only has Q1-Q3 2024 → structural
- Source has updated revenue numbers for existing quarters → in_place
- Source adds new companies/products → structural
- Source just refreshes existing values → in_place

Return ONLY: "in_place" or "structural"'''

            # Use fast, cheap model for routing decision
            config = LLMConfig(
                temperature=0,
                max_tokens=10,  # Very short response
                stream=False,
            )

            response = self._stream_generate_content_openrouter(
                prompt, config, "google/gemini-2.5-flash"
            )
            decision = response.strip().lower()

            # Validate response and default to structural if uncertain
            if decision in ["in_place", "structural"]:
                return decision
            else:
                self.logger.warning(
                    f"Invalid router response: {decision}, defaulting to structural"
                )
                return "in_place"

        except Exception as e:
            self.logger.error(
                f"Error in routing decision: {e}, defaulting to structural"
            )
            return "structural"

    def _format_table_preview(self, table_2d: List[List[Any]]) -> str:
        """Format table for router analysis - keep it concise."""
        if not table_2d:
            return "Empty table"

        # Show first 3 rows maximum to keep prompt short
        preview_rows = table_2d[:3]
        lines = []
        for i, row in enumerate(preview_rows):
            row_str = " | ".join(
                [str(cell)[:20] for cell in row]
            )  # Truncate long cells
            lines.append(f"Row {i}: {row_str}")

        if len(table_2d) > 3:
            lines.append(f"... ({len(table_2d) - 3} more rows)")

        return "\\n".join(lines)

    def _process_with_table_updater(
        self,
        shape_data: Dict[str, Any],
        file_text_content: str,
        user_text: Optional[str],
        multimodal_files: List[types.Content],
        progress_callback: Optional[callable] = None,
    ) -> Optional[Dict[str, Any]]:
        """Process shape with table updater service if available."""
        try:
            # Import here to avoid circular imports
            from .llm_table_updater import LLMTableUpdater

            # Only process table shapes with the table updater
            if shape_data.get("shapeType") != "table":
                return None

            # Check if we have sufficient data to process
            content_rows = shape_data.get("contentRows", shape_data.get("content", []))
            if not content_rows or not file_text_content:
                return None

            # Initialize table updater with progress callback
            table_updater = LLMTableUpdater(progress_callback=progress_callback)

            # Convert contentRows to 2D array format for processing
            table_2d = table_updater.convert_contentrows_to_2d_array(content_rows)
            if not table_2d:
                return None

            # Determine source format from multimodal files or default to csv
            source_format = "csv"  # Default for text content
            if multimodal_files:
                # Get format from first multimodal file
                file_type = multimodal_files[0].mime_type
                if "pdf" in file_type:
                    source_format = "pdf"
                elif "excel" in file_type or "spreadsheet" in file_type:
                    source_format = "excel"
                # Keep csv for other types

            # Use table updater to get updates
            tag_metadata = {
                "shape_id": shape_data.get("shapeId"),
                "slide_id": shape_data.get("slideId"),
                "parent_tag_id": shape_data.get("parent_tag_id"),
                "parent_tag_name": shape_data.get("parent_tag_name"),
            }

            # Add text context if available
            text_context = shape_data.get("text_context", [])
            if text_context:
                tag_metadata["text_context"] = text_context

            update_result = table_updater.update_table(
                existing_table=table_2d,
                source_document=file_text_content,
                source_format=source_format,  # Assume CSV format for text content
                tag_metadata=tag_metadata,
                multimodal_files=multimodal_files,
                user_text=user_text,
            )

            # Check if we got meaningful updates
            updates = update_result.get("updates", [])
            if not updates:
                return None

            # Convert table updater results to tag service format
            suggestions = suggestion_grid.convert_table_updates_to_suggestions(
                updates, None, table_2d, update_result.get("updated_table")
            )

            return {
                "shapeId": shape_data.get("shapeId"),
                "parent_tag_id": shape_data.get("parent_tag_id"),
                "suggestions": suggestions,
                "source": "table_updater",
                "statistics": update_result.get("statistics", {}),
                "validation_report": update_result.get("validation_report", {}),
            }

        except ImportError:
            self.logger.warning("LLMTableUpdater not available")
            return None
        except Exception as e:
            self.logger.error(f"Error in table updater processing: {e}")
            return None

    def _process_with_row_adder(
        self,
        shape_data: Dict[str, Any],
        file_text_content: str,
        user_text: Optional[str],
        progress_callback: Optional[callable] = None,
        action: str = "add",
    ) -> Optional[Dict[str, Any]]:
        """Process shape with row adder service if available."""
        try:
            # Import here to avoid circular imports
            from .intelligent_row_adder import IntelligentDataAdder

            # Only process table shapes with the row adder
            if shape_data.get("shapeType") != "chart":
                return None

            # Check if we have sufficient data to process
            content_rows = shape_data.get("contentRows", shape_data.get("content", []))
            if not content_rows or not file_text_content:
                return None

            # Initialize intelligent data adder
            row_adder = IntelligentDataAdder()

            # Convert contentRows to 2D array format for processing
            table_2d = []
            if isinstance(content_rows[0], dict) and "cells" in content_rows[0]:
                # Complex format with rowIndex and cells
                for row in content_rows:
                    cells = row.get("cells", [])
                    row_values = []
                    # Sort by columnIndex to ensure correct order
                    sorted_cells = sorted(cells, key=lambda x: x.get("columnIndex", 0))
                    for cell in sorted_cells:
                        row_values.append(cell.get("value", ""))
                    table_2d.append(row_values)
            elif isinstance(content_rows[0], list):
                # Already a 2D array
                table_2d = content_rows
            else:
                # Single column format
                table_2d = [[str(row)] for row in content_rows]

            if not table_2d:
                return None
            # Use intelligent data adder to find new rows and columns
            # Focus on rows first, but allow both dimensions
            adder_result = row_adder.add_data(
                table=table_2d,
                source_doc=file_text_content,
                table_type=None,
                dimensions="both",  # Allow both rows and columns to be added
                user_text=user_text,
                action=action,  # Use the action parameter for operation mode
            )

            # Check if we got meaningful additions or updates
            new_rows = adder_result.get("new_rows", [])
            new_columns = adder_result.get("new_columns", [])
            updated_rows = adder_result.get("updated_rows", [])

            if not new_rows and not new_columns and not updated_rows:
                return None

            # Convert row adder results to tag service format
            suggestions = suggestion_grid.convert_adder_results_to_suggestions(
                new_rows, new_columns, updated_rows, table_2d, shape_data
            )

            return {
                "shapeId": shape_data.get("shapeId"),
                "parent_tag_id": shape_data.get("parent_tag_id"),
                "suggestions": suggestions,
                "source": "intelligent_row_adder",
                "statistics": adder_result.get("statistics", {}),
                "validation_report": adder_result.get("validation_report", {}),
                "new_rows_count": len(new_rows),
                "new_columns_count": len(new_columns),
                "updated_rows_count": len(updated_rows),
                "action": action,  # Include the action mode used
            }

        except ImportError:
            self.logger.warning("IntelligentDataAdder not available")
            return None
        except Exception as e:
            self.logger.error(f"Error in intelligent row adder processing: {e}")
            return None

    def _process_with_simplified_updater(
        self,
        shape_data: Dict[str, Any],
        file_text_content: str,
        user_text: Optional[str],
        multimodal_files: List[types.Content],
        progress_callback: Optional[callable] = None,
        user_id: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        """Process shape with simplified table updater service."""
        try:
            # Import here to avoid circular imports
            from .simplified_table_updater import (
                NoUpdatesFoundError,
                SimplifiedTableUpdater,
            )

            # Process both table and chart shapes with simplified updater
            shape_type = shape_data.get("shapeType")
            if shape_type not in ["table", "chart"]:
                return None

            # Check if we have sufficient data to process
            content_rows = shape_data.get("contentRows", shape_data.get("content", []))
            if not content_rows or not (file_text_content or multimodal_files):
                return None

            # Initialize simplified table updater with progress callback and user_id
            simplified_updater = SimplifiedTableUpdater(
                progress_callback=progress_callback, user_id=user_id
            )

            # Convert contentRows to 2D array format for processing
            table_2d = simplified_updater.convert_contentrows_to_2d_array(content_rows)
            if not table_2d:
                return None

            # Determine source format from multimodal files or default to csv
            source_format = "csv"  # Default for text content
            if multimodal_files:
                # Get format from first multimodal file
                first_file = multimodal_files[0]
                file_type = getattr(first_file, "mime_type", "")
                if "pdf" in file_type:
                    source_format = "pdf"
                elif "excel" in file_type or "spreadsheet" in file_type:
                    source_format = "excel"
                # Keep csv for other types

            # Use simplified updater to get updates
            tag_metadata = {
                "shape_id": shape_data.get("shapeId"),
                "slide_id": shape_data.get("slideId"),
                "parent_tag_id": shape_data.get("parent_tag_id"),
                "parent_tag_name": shape_data.get("parent_tag_name"),
                "shape_type": shape_type,
            }

            # Add text context if available
            text_context = shape_data.get("relevant_text", [])
            if text_context:
                tag_metadata["text_context"] = text_context

            update_result = simplified_updater.update_table(
                existing_table=table_2d,
                source_document=file_text_content or "",
                source_format=source_format,
                tag_metadata=tag_metadata,
                multimodal_files=multimodal_files,
                user_text=user_text,
            )

            # Check if we got meaningful updates or new columns
            updates = update_result.get("updates", [])
            new_columns = update_result.get("new_columns", [])
            update_result.get("updated_table", None)
            if not updates and not new_columns:
                return None

            # Convert simplified updater results to tag service format
            suggestions = suggestion_grid.convert_table_updates_to_suggestions(
                updates, new_columns, table_2d, update_result.get("updated_table")
            )

            return {
                "shapeId": shape_data.get("shapeId"),
                "parent_tag_id": shape_data.get("parent_tag_id"),
                "suggestions": suggestions,
                "source": "simplified_table_updater",
                "statistics": update_result.get("statistics", {}),
                "validation_report": update_result.get("validation_report", {}),
            }

        except NoUpdatesFoundError as e:
            # Add diagnostics for charts when no updates are found
            error_result = {
                "shapeId": shape_data.get("shapeId"),
                "parent_tag_id": shape_data.get("parent_tag_id"),
                "error": e.message,
                "error_details": e.details,
                "suggestions": [],
            }

            # Run diagnostics if this is a chart/table shape
            if shape_type in ["chart", "table"] and file_text_content:
                try:
                    from .chart_update_diagnostics import (
                        add_diagnostics_to_tag_service_result,
                    )

                    content_rows = shape_data.get("contentRows", [])
                    if content_rows:
                        # Convert contentRows to 2D array
                        table_2d = []
                        for row in content_rows:
                            if isinstance(row, dict) and "cells" in row:
                                cells = row.get("cells", [])
                                sorted_cells = sorted(
                                    cells, key=lambda x: x.get("columnIndex", 0)
                                )
                                row_values = [
                                    cell.get("value", "") for cell in sorted_cells
                                ]
                                table_2d.append(row_values)
                            elif isinstance(row, list):
                                table_2d.append(row)

                        if table_2d:
                            error_result = add_diagnostics_to_tag_service_result(
                                error_result, table_2d, file_text_content, user_text
                            )
                except Exception as diag_error:
                    self.logger.warning(f"Failed to run diagnostics: {diag_error}")

            return error_result
        except ImportError:
            self.logger.warning("SimplifiedTableUpdater not available")
            return None
        except Exception as e:
            error_message = f"Table processing failed: {str(e)}"
            self.logger.error(f"Error in simplified table updater processing: {e}")
            # Return error result instead of None
            return {
                "shapeId": shape_data.get("shapeId"),
                "parent_tag_id": shape_data.get("parent_tag_id"),
                "error": error_message,
                "suggestions": [],
            }

    def _process_combined_text_shapes(
        self,
        all_text_shapes: List[Dict[str, Any]],
        user_text: Optional[str],
        file_text_content: Optional[str],
        multimodal_files: List[types.Content],
    ) -> Dict[str, Dict[str, Any]]:
        """
        Process multiple text shapes together for better context understanding.
        Returns a dictionary mapping shape IDs to their individual results.
        """
        try:
            # Build combined prompt with all text shapes
            prompt = shape_prompts.build_combined_text_prompt(
                all_text_shapes, user_text, file_text_content
            )

            # Build content with multimodal files and text
            parts = [types.Part.from_text(text=prompt)]
            contents = [types.Content(role="user", parts=parts)] + multimodal_files

            # Get text shape configuration
            config = self._get_shape_config("text")

            # Generate response
            response = self._stream_generate_content(contents, config)

            # Parse combined response into individual shape results
            return self._parse_combined_text_response(response, all_text_shapes)

        except Exception as e:
            self.logger.error(f"Error in combined text processing: {e}", exc_info=True)
            # Return error results for all shapes
            error_results = {}
            for shape in all_text_shapes:
                shape_id = shape.get("shapeId")
                if shape_id:
                    error_results[shape_id] = {
                        "shapeId": shape_id,
                        "parent_tag_id": shape.get("parent_tag_id"),
                        "error": str(e),
                        "suggestions": [
                            [
                                {
                                    "value": shape.get("content", ""),
                                    "citation": None,
                                    "oldValue": shape.get("content", ""),
                                }
                            ]
                        ],
                    }
            return error_results

    def _parse_combined_text_response(
        self, response: str, all_text_shapes: List[Dict[str, Any]]
    ) -> Dict[str, Dict[str, Any]]:
        """Parse combined text response into individual shape results."""
        try:
            # Strip markdown backticks if present
            response = response.strip()
            if response.startswith("```json"):
                response = response[7:]
            if response.startswith("```"):
                response = response[3:]
            if response.endswith("```"):
                response = response[:-3]
            response = response.strip()

            data = parse_json_object(response)

            # Create a mapping of shape results
            results = {}
            updates = data.get("updates", [])

            # Process each update from the LLM
            for update in updates:
                shape_id = update.get("shapeId")
                if shape_id:
                    # Find parent_tag_id from the shape data
                    parent_tag_id = None
                    for shape in all_text_shapes:
                        if shape.get("shapeId") == shape_id:
                            parent_tag_id = shape.get("parent_tag_id")
                            break

                    results[shape_id] = {
                        "shapeId": shape_id,
                        "parent_tag_id": parent_tag_id,
                        "suggestions": [
                            [
                                {
                                    "oldValue": update.get("oldValue", ""),
                                    "value": update.get("value", ""),
                                    "citation": update.get("citation"),
                                }
                            ]
                        ],
                    }

            # For any shapes not returned by LLM, create unchanged results
            for shape in all_text_shapes:
                shape_id = shape.get("shapeId")
                if shape_id and shape_id not in results:
                    content = shape.get("content", "")
                    results[shape_id] = {
                        "shapeId": shape_id,
                        "parent_tag_id": shape.get("parent_tag_id"),
                        "suggestions": [
                            [{"oldValue": content, "value": content, "citation": None}]
                        ],
                    }

            return results

        except (json.JSONDecodeError, ModelOutputError):
            self.logger.error(
                f"Failed to parse JSON from combined text response: {response[:500]}..."
                if len(response) > 500
                else f"Failed to parse JSON from combined text response: {response}"
            )
            # Return unchanged results for all shapes
            results = {}
            for shape in all_text_shapes:
                shape_id = shape.get("shapeId")
                if shape_id:
                    content = shape.get("content", "")
                    results[shape_id] = {
                        "shapeId": shape_id,
                        "suggestions": [
                            [{"oldValue": content, "value": content, "citation": None}]
                        ],
                    }
            return results

    async def _process_all_text_shapes_combined(
        self,
        semaphore: asyncio.Semaphore,
        tag: Dict[str, Any],
        text_shapes: List[Dict[str, Any]],
        user_text: Optional[str],
        file_text_content: Optional[str],
        multimodal_files: List[types.Content],
        user_id: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Process all text shapes in a tag together with full context."""
        async with semaphore:
            loop = asyncio.get_event_loop()
            return await loop.run_in_executor(
                self.executor,
                self._process_all_text_shapes_combined_sync,
                tag,
                text_shapes,
                user_text,
                file_text_content,
                multimodal_files,
                user_id,
            )

    def _process_all_text_shapes_combined_sync(
        self,
        tag: Dict[str, Any],
        text_shapes: List[Dict[str, Any]],
        user_text: Optional[str],
        file_text_content: Optional[str],
        multimodal_files: List[types.Content],
        user_id: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Synchronously process all text shapes together."""
        try:
            # Build combined prompt with all text shapes
            prompt = shape_prompts.build_combined_text_prompt(
                text_shapes, user_text, file_text_content
            )

            # Build content with multimodal files and text
            parts = [types.Part.from_text(text=prompt)]
            contents = [types.Content(role="user", parts=parts)] + multimodal_files

            # Get text shape configuration
            config = self._get_shape_config("text")

            # Generate response
            response = self._stream_generate_content(contents, config)

            # Parse combined response and return individual results for each shape
            return self._parse_combined_response_to_individual_results(
                response, text_shapes, tag
            )

        except Exception as e:
            self.logger.error(f"Error in combined text processing: {e}", exc_info=True)
            # Return error results for all shapes
            results = []
            for shape in text_shapes:
                shape_id = shape.get("shapeId")
                if shape_id:
                    results.append(
                        {
                            "shapeId": shape_id,
                            "parent_tag_id": shape.get("parent_tag_id"),
                            "error": str(e),
                            "suggestions": [
                                [
                                    {
                                        "value": shape.get("content", ""),
                                        "citation": None,
                                        "oldValue": shape.get("content", ""),
                                    }
                                ]
                            ],
                        }
                    )
            return results

    def _parse_combined_response_to_individual_results(
        self, response: str, text_shapes: List[Dict[str, Any]], tag: Dict[str, Any]
    ) -> List[Dict[str, Any]]:
        """Parse combined text response into individual shape results for reconstruction."""
        try:
            # Strip markdown backticks if present
            response = response.strip()
            if response.startswith("```json"):
                response = response[7:]
            if response.startswith("```"):
                response = response[3:]
            if response.endswith("```"):
                response = response[:-3]
            response = response.strip()

            data = parse_json_object(response)
            updates = data.get("updates", [])

            # Create individual results for each text shape
            results = []
            for shape in text_shapes:
                shape_id = shape.get("shapeId")

                # Find corresponding update from LLM
                shape_update = None
                for update in updates:
                    if update.get("shapeId") == shape_id:
                        shape_update = update
                        break

                if shape_update:
                    # Use LLM update
                    result = {
                        "shapeId": shape_id,
                        "parent_tag_id": shape.get("parent_tag_id"),
                        "suggestions": [
                            [
                                {
                                    "oldValue": shape_update.get("oldValue", ""),
                                    "value": shape_update.get("value", ""),
                                    "citation": shape_update.get("citation"),
                                }
                            ]
                        ],
                    }
                else:
                    # No update from LLM, return unchanged
                    content = shape.get("content", "")
                    result = {
                        "shapeId": shape_id,
                        "parent_tag_id": shape.get("parent_tag_id"),
                        "suggestions": [
                            [{"oldValue": content, "value": content, "citation": None}]
                        ],
                    }

                results.append(result)

            return results

        except (json.JSONDecodeError, ModelOutputError):
            self.logger.error(
                f"Failed to parse JSON from combined text response: {response[:500]}..."
                if len(response) > 500
                else f"Failed to parse JSON from combined text response: {response}"
            )
            # Return unchanged results for all shapes
            results = []
            for shape in text_shapes:
                shape_id = shape.get("shapeId")
                if shape_id:
                    content = shape.get("content", "")
                    results.append(
                        {
                            "shapeId": shape_id,
                            "parent_tag_id": shape.get("parent_tag_id"),
                            "suggestions": [
                                [
                                    {
                                        "oldValue": content,
                                        "value": content,
                                        "citation": None,
                                    }
                                ]
                            ],
                        }
                    )
            return results
