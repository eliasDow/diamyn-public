"""
Tool definitions with categories and display metadata for enhanced user visibility.
Centralizes tool naming conventions and provides clear distinction between AI and processing operations.
"""

from dataclasses import dataclass
from enum import Enum
from typing import Any, Dict, Optional


class ToolCategory(Enum):
    """Categories for different types of operations."""

    AI = "ai"  # AI/LLM operations
    PROCESSING = "processing"  # Data processing/computation
    IO = "io"  # File I/O operations
    ANALYSIS = "analysis"  # Data analysis (non-AI)


class OperationType(Enum):
    """Specific operation types for better tracking."""

    # File operations
    FILE_UPLOAD = "file_upload"
    FILE_CONVERSION = "file_conversion"
    FILE_DOWNLOAD = "file_download"
    EXCEL_PARSING = "excel_parsing"
    URL_PARSING = "url_parsing"

    # AI operations
    AI_REASONING = "ai_reasoning"
    AI_DATA_SELECTION = "ai_data_selection"
    AI_TABLE_ANALYSIS = "ai_table_analysis"
    AI_CONTENT_GENERATION = "ai_content_generation"

    # Processing operations
    CELL_COMPARISON = "cell_comparison"
    DATA_EXTRACTION = "data_extraction"
    TABLE_PROCESSING = "table_processing"
    VALIDATION = "validation"


@dataclass
class DisplayMetadata:
    """Display hints for frontend visualization."""

    icon: str
    color: str
    show_progress: bool = True
    cancelable: bool = False
    estimated_duration: Optional[str] = None  # e.g., "30 seconds", "2 minutes"


@dataclass
class ToolDefinition:
    """Complete tool definition with all metadata."""

    name: str
    category: ToolCategory
    operation_type: OperationType
    display: DisplayMetadata
    description: str


# Tool definitions organized by category
TOOL_DEFINITIONS = {
    # File I/O Operations
    "file_upload_processing": ToolDefinition(
        name="📁 File Processing",
        category=ToolCategory.IO,
        operation_type=OperationType.FILE_UPLOAD,
        display=DisplayMetadata(
            icon="📁",
            color="gray",
            show_progress=True,
            cancelable=False,
            estimated_duration="10 seconds",
        ),
        description="Reading and processing uploaded files",
    ),
    "excel_conversion": ToolDefinition(
        name="📊 Excel Conversion",
        category=ToolCategory.PROCESSING,
        operation_type=OperationType.FILE_CONVERSION,
        display=DisplayMetadata(
            icon="📊",
            color="green",
            show_progress=True,
            cancelable=False,
            estimated_duration="5 seconds",
        ),
        description="Converting Excel files to CSV format",
    ),
    "file_download": ToolDefinition(
        name="☁️ File Download",
        category=ToolCategory.IO,
        operation_type=OperationType.FILE_DOWNLOAD,
        display=DisplayMetadata(
            icon="☁️",
            color="gray",
            show_progress=True,
            cancelable=True,
            estimated_duration="15 seconds",
        ),
        description="Downloading files from cloud storage",
    ),
    "url_parsing": ToolDefinition(
        name="🔗 URL Parsing",
        category=ToolCategory.PROCESSING,
        operation_type=OperationType.URL_PARSING,
        display=DisplayMetadata(
            icon="🔗",
            color="green",
            show_progress=True,
            cancelable=False,
            estimated_duration="2 seconds",
        ),
        description="Parsing and extracting information from URLs",
    ),
    "excel_parsing": ToolDefinition(
        name="📊 Excel Parsing",
        category=ToolCategory.ANALYSIS,
        operation_type=OperationType.EXCEL_PARSING,
        display=DisplayMetadata(
            icon="📊",
            color="orange",
            show_progress=True,
            cancelable=False,
            estimated_duration="10 seconds",
        ),
        description="Analyzing Excel workbook structure and content",
    ),
    # Data Analysis Operations (non-AI)
    "table_structure_analysis": ToolDefinition(
        name="🔍 Table Analysis",
        category=ToolCategory.ANALYSIS,
        operation_type=OperationType.TABLE_PROCESSING,
        display=DisplayMetadata(
            icon="🔍",
            color="orange",
            show_progress=True,
            cancelable=False,
            estimated_duration="5 seconds",
        ),
        description="Analyzing table structure and data format",
    ),
    "cell_comparison": ToolDefinition(
        name="📊 Cell Comparison",
        category=ToolCategory.PROCESSING,
        operation_type=OperationType.CELL_COMPARISON,
        display=DisplayMetadata(
            icon="📊",
            color="green",
            show_progress=True,
            cancelable=False,
            estimated_duration="10 seconds",
        ),
        description="Comparing cell values to detect changes",
    ),
    "data_extraction": ToolDefinition(
        name="🔍 Data Extraction",
        category=ToolCategory.ANALYSIS,
        operation_type=OperationType.DATA_EXTRACTION,
        display=DisplayMetadata(
            icon="🔍",
            color="orange",
            show_progress=True,
            cancelable=False,
            estimated_duration="3 seconds",
        ),
        description="Extracting relevant data sections from source",
    ),
    # AI Operations
    "ai_understanding": ToolDefinition(
        name="🤖 AI Understanding",
        category=ToolCategory.AI,
        operation_type=OperationType.AI_REASONING,
        display=DisplayMetadata(
            icon="🤖",
            color="blue",
            show_progress=True,
            cancelable=True,
            estimated_duration="30 seconds",
        ),
        description="AI is understanding your request and analyzing context",
    ),
    "ai_data_selection": ToolDefinition(
        name="🤖 AI Data Selection",
        category=ToolCategory.AI,
        operation_type=OperationType.AI_DATA_SELECTION,
        display=DisplayMetadata(
            icon="🤖",
            color="blue",
            show_progress=True,
            cancelable=True,
            estimated_duration="25 seconds",
        ),
        description="AI is identifying relevant data from source documents",
    ),
    "ai_table_analysis": ToolDefinition(
        name="🤖 AI Table Analysis",
        category=ToolCategory.AI,
        operation_type=OperationType.AI_TABLE_ANALYSIS,
        display=DisplayMetadata(
            icon="🤖",
            color="blue",
            show_progress=True,
            cancelable=True,
            estimated_duration="45 seconds",
        ),
        description="AI is analyzing table structure and determining updates",
    ),
    "ai_content_generation": ToolDefinition(
        name="🤖 AI Generation",
        category=ToolCategory.AI,
        operation_type=OperationType.AI_CONTENT_GENERATION,
        display=DisplayMetadata(
            icon="🤖",
            color="blue",
            show_progress=True,
            cancelable=True,
            estimated_duration="40 seconds",
        ),
        description="AI is generating content and table updates",
    ),
}


def get_tool_definition(tool_key: str) -> Optional[ToolDefinition]:
    """
    Get tool definition by key.

    Args:
        tool_key: Key identifying the tool type

    Returns:
        ToolDefinition if found, None otherwise
    """
    return TOOL_DEFINITIONS.get(tool_key)


def get_tools_by_category(category: ToolCategory) -> Dict[str, ToolDefinition]:
    """
    Get all tools of a specific category.

    Args:
        category: Tool category to filter by

    Returns:
        Dictionary of tool definitions for the category
    """
    return {
        key: tool for key, tool in TOOL_DEFINITIONS.items() if tool.category == category
    }


def get_ai_tools() -> Dict[str, ToolDefinition]:
    """Get all AI-related tools."""
    return get_tools_by_category(ToolCategory.AI)


def get_processing_tools() -> Dict[str, ToolDefinition]:
    """Get all processing-related tools."""
    return get_tools_by_category(ToolCategory.PROCESSING)


def get_io_tools() -> Dict[str, ToolDefinition]:
    """Get all I/O-related tools."""
    return get_tools_by_category(ToolCategory.IO)


def create_tool_event_data(
    tool_key: str, message: str, details: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    Create tool event data with proper categorization and display metadata.

    Args:
        tool_key: Key identifying the tool type
        message: Tool message
        details: Optional additional details

    Returns:
        Dictionary with tool event data including metadata
    """
    tool_def = get_tool_definition(tool_key)
    if not tool_def:
        # Fallback for unknown tools
        return {
            "tool_name": message,
            "tool_category": ToolCategory.PROCESSING.value,
            "operation_type": "unknown",
            "display": {
                "icon": "⚙️",
                "color": "gray",
                "show_progress": True,
                "cancelable": False,
            },
            "details": details or {},
        }

    return {
        "tool_name": tool_def.name,
        "tool_category": tool_def.category.value,
        "operation_type": tool_def.operation_type.value,
        "description": tool_def.description,
        "display": {
            "icon": tool_def.display.icon,
            "color": tool_def.display.color,
            "show_progress": tool_def.display.show_progress,
            "cancelable": tool_def.display.cancelable,
            "estimated_duration": tool_def.display.estimated_duration,
        },
        "details": details or {},
    }


# Helper functions for common tool keys
def get_file_upload_tool() -> str:
    """Get tool key for file upload operations."""
    return "file_upload_processing"


def get_excel_conversion_tool() -> str:
    """Get tool key for Excel conversion operations."""
    return "excel_conversion"


def get_file_download_tool() -> str:
    """Get tool key for file download operations."""
    return "file_download"


def get_url_parsing_tool() -> str:
    """Get tool key for URL parsing operations."""
    return "url_parsing"


def get_excel_parsing_tool() -> str:
    """Get tool key for Excel parsing operations."""
    return "excel_parsing"


def get_ai_understanding_tool() -> str:
    """Get tool key for AI understanding operations."""
    return "ai_understanding"


def get_ai_data_selection_tool() -> str:
    """Get tool key for AI data selection operations."""
    return "ai_data_selection"


def get_ai_table_analysis_tool() -> str:
    """Get tool key for AI table analysis operations."""
    return "ai_table_analysis"


def get_ai_content_generation_tool() -> str:
    """Get tool key for AI content generation operations."""
    return "ai_content_generation"


def get_cell_comparison_tool() -> str:
    """Get tool key for cell comparison operations."""
    return "cell_comparison"


def get_data_extraction_tool() -> str:
    """Get tool key for data extraction operations."""
    return "data_extraction"


def get_table_analysis_tool() -> str:
    """Get tool key for table analysis operations."""
    return "table_structure_analysis"
