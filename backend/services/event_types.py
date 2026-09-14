"""
Standardized event types and data structures for server-side events (SSE).
Provides consistent event formatting for real-time progress updates during file processing.
"""

import time
import uuid
from datetime import datetime
from enum import Enum
from typing import Any, Dict, Optional


class EventStage(Enum):
    """Standardized event stage names for SSE streaming."""

    # Tool call stages (for static operations that update in place)
    TOOL_CALL = "tool_call"  # Start a new tool operation
    TOOL_UPDATE = "tool_update"  # Update existing tool operation
    TOOL_COMPLETE = "tool_complete"  # Complete tool operation

    # LLM streaming stages
    LLM_THINKING = "llm_thinking"  # AI reasoning/thinking content
    LLM_CHUNK = "llm_chunk"  # Incremental content chunk
    LLM_COMPLETE = "llm_complete"  # LLM generation complete
    LLM_ERROR = "llm_error"  # LLM generation error

    # Legacy stages (still supported for compatibility)
    FILE_UPLOAD_START = "file_upload_start"
    FILE_UPLOAD_PROCESSING = "file_upload_processing"
    FILE_TYPE_DETECTED = "file_type_detected"
    FILE_CONVERSION_START = "file_conversion_start"
    FILE_CONVERSION_WRITING = "file_conversion_writing"
    FILE_CONVERSION_COMPLETE = "file_conversion_complete"
    FILE_SAVING = "file_saving"
    FILE_SAVE_COMPLETE = "file_save_complete"

    # GCS file download stages
    FILE_DOWNLOAD_START = "file_download_start"
    FILE_GCS_PARSING = "file_gcs_parsing"
    FILE_METADATA = "file_metadata"
    FILE_DIRECT_DOWNLOAD = "file_direct_download"
    FILE_DIRECT_COMPLETE = "file_direct_complete"

    # Excel processing stages
    FILE_EXCEL_DOWNLOAD = "file_excel_download"
    FILE_EXCEL_ANALYSIS = "file_excel_analysis"
    FILE_EXCEL_SHEETS = "file_excel_sheets"
    FILE_EXCEL_MULTISHEET = "file_excel_multisheet"
    FILE_EXCEL_SHEET_PROCESSING = "file_excel_sheet_processing"
    FILE_EXCEL_SINGLE_SHEET = "file_excel_single_sheet"
    FILE_EXCEL_WRITING = "file_excel_writing"
    FILE_EXCEL_COMPLETE = "file_excel_complete"

    # Table update processing stages
    INITIALIZATION = "initialization"
    DATA_SELECTION = "data_selection"
    DATA_PARSING = "data_parsing"
    DATA_PARSING_COMPLETE = "data_parsing_complete"
    DATA_TEXT_CONVERSION = "data_text_conversion"
    DATA_EXTRACTION_STRATEGY = "data_extraction_strategy"
    DATA_EXTRACTION_FALLBACK = "data_extraction_fallback"
    DATA_EXTRACTION_ERROR = "data_extraction_error"
    DATA_APPLICATION = "data_application"

    # Legacy LLM stages
    LLM_STREAMING = "llm_streaming"

    # Cell-level processing stages
    CELL_COMPARISON = "cell_comparison"
    CELL_UPDATE = "cell_update"
    CELL_PROGRESS = "cell_progress"

    # Completion stages
    UPDATER_COMPLETE = "updater_complete"
    PROCESSING_COMPLETE = "processing_complete"

    # Error and status stages
    ERROR = "error"
    KEEPALIVE = "keepalive"


class ToolStatus(Enum):
    """Status values for tool operations."""

    STARTING = "starting"
    RUNNING = "running"
    COMPLETE = "complete"
    ERROR = "error"


class SSEEvent:
    """Standardized SSE event structure."""

    def __init__(
        self,
        stage: EventStage,
        message: str,
        details: Optional[Dict[str, Any]] = None,
        timestamp: Optional[str] = None,
        tool_id: Optional[str] = None,
        tool_name: Optional[str] = None,
        status: Optional[ToolStatus] = None,
        content: Optional[str] = None,
        is_complete: Optional[bool] = None,
        tool_category: Optional[str] = None,
        operation_type: Optional[str] = None,
        display: Optional[Dict[str, Any]] = None,
    ):
        """
        Initialize SSE event.

        Args:
            stage: Event stage from EventStage enum
            message: Human-readable message
            details: Optional additional details dictionary
            timestamp: Optional ISO timestamp (auto-generated if not provided)
            tool_id: Optional unique ID for tool operations
            tool_name: Optional display name for the tool
            status: Optional status for tool operations
            content: Optional content for streaming events
            is_complete: Optional completion flag for streaming content
            tool_category: Optional category (ai, processing, io, analysis)
            operation_type: Optional specific operation type
            display: Optional display metadata for frontend
        """
        self.stage = stage.value if isinstance(stage, EventStage) else stage
        self.message = message
        self.details = details or {}
        self.timestamp = timestamp or datetime.utcnow().isoformat()
        self.tool_id = tool_id
        self.tool_name = tool_name
        self.status = status.value if isinstance(status, ToolStatus) else status
        self.content = content
        self.is_complete = is_complete
        self.tool_category = tool_category
        self.operation_type = operation_type
        self.display = display

    def to_dict(self) -> Dict[str, Any]:
        """Convert event to dictionary for JSON serialization."""
        event_dict = {
            "stage": self.stage,
            "message": self.message,
            "details": self.details,
            "timestamp": self.timestamp,
        }

        # Add optional fields only if they are set
        if self.tool_id is not None:
            event_dict["tool_id"] = self.tool_id
        if self.tool_name is not None:
            event_dict["tool_name"] = self.tool_name
        if self.status is not None:
            event_dict["status"] = self.status
        if self.content is not None:
            event_dict["content"] = self.content
        if self.is_complete is not None:
            event_dict["is_complete"] = self.is_complete
        if self.tool_category is not None:
            event_dict["tool_category"] = self.tool_category
        if self.operation_type is not None:
            event_dict["operation_type"] = self.operation_type
        if self.display is not None:
            event_dict["display"] = self.display

        return event_dict

    def to_json(self) -> str:
        """Convert event to JSON string."""
        import json

        return json.dumps(self.to_dict())

    @classmethod
    def create_file_progress(
        cls,
        stage: EventStage,
        filename: str,
        current: int,
        total: int,
        operation: str = "Processing",
    ) -> "SSEEvent":
        """
        Create a file processing progress event.

        Args:
            stage: Event stage
            filename: Name of file being processed
            current: Current progress value
            total: Total progress value
            operation: Operation description

        Returns:
            SSEEvent instance
        """
        progress_pct = (current / total * 100) if total > 0 else 0
        return cls(
            stage=stage,
            message=f"{operation} {filename}: {current}/{total} ({progress_pct:.1f}%)",
            details={
                "filename": filename,
                "current": current,
                "total": total,
                "progress": progress_pct,
                "operation": operation,
            },
        )

    @classmethod
    def create_error(
        cls,
        error_message: str,
        error_type: str = None,
        stage: EventStage = EventStage.ERROR,
        tool_id: Optional[str] = None,
    ) -> "SSEEvent":
        """
        Create an error event.

        Args:
            error_message: Error description
            error_type: Type of error (optional)
            stage: Event stage (defaults to ERROR)
            tool_id: Optional tool ID if error is related to a specific tool

        Returns:
            SSEEvent instance
        """
        return cls(
            stage=stage,
            message=f"Error: {error_message}",
            details={"error": error_message, "error_type": error_type or "Unknown"},
            tool_id=tool_id,
            status=ToolStatus.ERROR,
        )

    @classmethod
    def create_completion(
        cls,
        message: str,
        results: Optional[Dict[str, Any]] = None,
        tool_id: Optional[str] = None,
    ) -> "SSEEvent":
        """
        Create a completion event.

        Args:
            message: Completion message
            results: Optional results dictionary
            tool_id: Optional tool ID for completion

        Returns:
            SSEEvent instance
        """
        return cls(
            stage=EventStage.PROCESSING_COMPLETE,
            message=message,
            details={"results": results or {}},
            tool_id=tool_id,
            status=ToolStatus.COMPLETE,
        )

    @classmethod
    def create_tool_call(
        cls,
        tool_id: str,
        tool_name: str,
        message: str,
        details: Optional[Dict[str, Any]] = None,
        tool_category: Optional[str] = None,
        operation_type: Optional[str] = None,
        display: Optional[Dict[str, Any]] = None,
    ) -> "SSEEvent":
        """
        Create a tool call start event.

        Args:
            tool_id: Unique identifier for this tool operation
            tool_name: Display name for the tool
            message: Initial message
            details: Optional details
            tool_category: Optional category (ai, processing, io, analysis)
            operation_type: Optional specific operation type
            display: Optional display metadata for frontend

        Returns:
            SSEEvent instance
        """
        return cls(
            stage=EventStage.TOOL_CALL,
            message=message,
            details=details or {},
            tool_id=tool_id,
            tool_name=tool_name,
            status=ToolStatus.STARTING,
            tool_category=tool_category,
            operation_type=operation_type,
            display=display,
        )

    @classmethod
    def create_tool_update(
        cls,
        tool_id: str,
        message: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None,
        status: ToolStatus = ToolStatus.RUNNING,
    ) -> "SSEEvent":
        """
        Create a tool update event.

        Args:
            tool_id: Tool ID to update
            message: Optional updated message
            details: Optional updated details
            status: Tool status

        Returns:
            SSEEvent instance
        """
        return cls(
            stage=EventStage.TOOL_UPDATE,
            message=message or "",
            details=details or {},
            tool_id=tool_id,
            status=status,
        )

    @classmethod
    def create_llm_thinking(cls, content: str, is_complete: bool = False) -> "SSEEvent":
        """
        Create an LLM thinking event.

        Args:
            content: Thinking content
            is_complete: Whether this thinking is complete

        Returns:
            SSEEvent instance
        """
        return cls(
            stage=EventStage.LLM_THINKING,
            message="AI is reasoning...",
            content=content,
            is_complete=is_complete,
        )

    @classmethod
    def create_llm_chunk(cls, content: str, is_complete: bool = False) -> "SSEEvent":
        """
        Create an LLM chunk event for incremental streaming.

        Args:
            content: Content chunk to append
            is_complete: Whether streaming is complete

        Returns:
            SSEEvent instance
        """
        return cls(
            stage=EventStage.LLM_CHUNK,
            message="AI generating response...",
            content=content,
            is_complete=is_complete,
        )


def create_progress_callback(event_emitter_func):
    """
    Create a standardized progress callback function.

    Args:
        event_emitter_func: Function to call with SSEEvent objects

    Returns:
        Progress callback function that accepts event data dictionaries
    """

    def progress_callback(progress_data: Dict[str, Any]):
        """Progress callback that converts dict data to SSEEvent and emits."""
        try:
            # If stage is already an EventStage enum, use it; otherwise try to convert
            stage_value = progress_data.get("stage", "unknown")
            if isinstance(stage_value, str):
                # Try to find matching EventStage
                stage = None
                for event_stage in EventStage:
                    if event_stage.value == stage_value:
                        stage = event_stage
                        break
                if stage is None:
                    # Create a generic stage if not found
                    stage = stage_value
            else:
                stage = stage_value

            event = SSEEvent(
                stage=stage,
                message=progress_data.get("message", "Processing..."),
                details=progress_data.get("details", {}),
                timestamp=progress_data.get("timestamp"),
            )

            event_emitter_func(event)

        except Exception as e:
            # Fallback error event if event creation fails
            error_event = SSEEvent.create_error(f"Event creation failed: {str(e)}")
            event_emitter_func(error_event)

    return progress_callback


# Common event factory functions for convenience
def file_upload_started(filename: str) -> SSEEvent:
    """Create file upload started event."""
    return SSEEvent(
        stage=EventStage.FILE_UPLOAD_START,
        message=f"Starting upload processing for {filename}",
        details={"filename": filename},
    )


def file_conversion_progress(
    filename: str, format_from: str, format_to: str
) -> SSEEvent:
    """Create file conversion progress event."""
    return SSEEvent(
        stage=EventStage.FILE_CONVERSION_START,
        message=f"Converting {filename} from {format_from} to {format_to}",
        details={
            "filename": filename,
            "format_from": format_from,
            "format_to": format_to,
        },
    )


def llm_streaming_progress(tokens_received: int, preview: str = None) -> SSEEvent:
    """Create LLM streaming progress event."""
    return SSEEvent(
        stage=EventStage.LLM_STREAMING,
        message=f"AI generating response... ({tokens_received} tokens)",
        details={
            "status": "streaming",
            "tokens_received": tokens_received,
            "preview": preview or "",
        },
    )


def table_update_progress(updates_count: int, columns_count: int = 0) -> SSEEvent:
    """Create table update progress event."""
    message = f"Applied {updates_count} cell updates"
    if columns_count > 0:
        message += f" and {columns_count} new columns"

    return SSEEvent(
        stage=EventStage.UPDATER_COMPLETE,
        message=message,
        details={
            "updates_count": updates_count,
            "new_columns_count": columns_count,
            "status": "complete",
        },
    )


# Tool ID generation helpers
def generate_tool_id(operation_type: str) -> str:
    """
    Generate a unique tool ID for tracking operations.

    Args:
        operation_type: Type of operation (e.g., 'file_processing', 'table_analysis')

    Returns:
        Unique tool ID string
    """
    timestamp = str(int(time.time() * 1000))  # Milliseconds since epoch
    short_uuid = str(uuid.uuid4())[:8]  # Short UUID for uniqueness
    return f"{operation_type}_{timestamp}_{short_uuid}"


def create_file_processing_tool_id() -> str:
    """Create tool ID for file processing operations."""
    return generate_tool_id("file_processing")


def create_table_analysis_tool_id() -> str:
    """Create tool ID for table analysis operations."""
    return generate_tool_id("table_analysis")


def create_cell_comparison_tool_id() -> str:
    """Create tool ID for cell comparison operations."""
    return generate_tool_id("cell_comparison")


def create_cell_updates_tool_id() -> str:
    """Create tool ID for cell update operations."""
    return generate_tool_id("cell_updates")


def create_llm_generation_tool_id() -> str:
    """Create tool ID for LLM generation operations."""
    return generate_tool_id("llm_generation")


# Tool call helper classes
class ToolCallManager:
    """Helper class for managing tool call operations with progress tracking."""

    def __init__(self, progress_callback):
        """
        Initialize tool call manager.

        Args:
            progress_callback: Callback function for emitting events
        """
        self.progress_callback = progress_callback
        self.active_tools = {}  # Track active tool calls

    def start_tool(
        self,
        tool_id: str,
        tool_name: str,
        message: str,
        details: Optional[Dict[str, Any]] = None,
        tool_category: Optional[str] = None,
        operation_type: Optional[str] = None,
        display: Optional[Dict[str, Any]] = None,
    ) -> str:
        """
        Start a new tool operation.

        Args:
            tool_id: Unique tool ID
            tool_name: Display name for tool
            message: Initial message
            details: Optional details
            tool_category: Optional category (ai, processing, io, analysis)
            operation_type: Optional specific operation type
            display: Optional display metadata for frontend

        Returns:
            Tool ID for tracking
        """
        event = SSEEvent.create_tool_call(
            tool_id, tool_name, message, details, tool_category, operation_type, display
        )
        self.progress_callback(event.to_dict())
        self.active_tools[tool_id] = {
            "tool_name": tool_name,
            "tool_category": tool_category,
            "operation_type": operation_type,
            "status": ToolStatus.STARTING,
        }
        return tool_id

    def update_tool(
        self,
        tool_id: str,
        message: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None,
        status: ToolStatus = ToolStatus.RUNNING,
    ):
        """
        Update an existing tool operation.

        Args:
            tool_id: Tool ID to update
            message: Optional updated message
            details: Optional updated details
            status: Tool status
        """
        if tool_id in self.active_tools:
            self.active_tools[tool_id]["status"] = status
            event = SSEEvent.create_tool_update(tool_id, message, details, status)
            self.progress_callback(event.to_dict())

    def complete_tool(
        self, tool_id: str, message: str, details: Optional[Dict[str, Any]] = None
    ):
        """
        Complete a tool operation.

        Args:
            tool_id: Tool ID to complete
            message: Completion message
            details: Optional completion details
        """
        self.update_tool(tool_id, message, details, ToolStatus.COMPLETE)
        if tool_id in self.active_tools:
            del self.active_tools[tool_id]

    def error_tool(self, tool_id: str, error_message: str):
        """
        Mark a tool operation as failed.

        Args:
            tool_id: Tool ID that failed
            error_message: Error message
        """
        self.update_tool(
            tool_id,
            f"Error: {error_message}",
            {"error": error_message},
            ToolStatus.ERROR,
        )
        if tool_id in self.active_tools:
            del self.active_tools[tool_id]
