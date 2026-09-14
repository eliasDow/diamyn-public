"""
Unified LLM Service facade that delegates to specialized service modules.
Maintains backward compatibility while providing a clean, modular architecture.
"""

from typing import Any, Dict, List, Optional

from google.genai import types

# Import specialized services
from .document_service import DocumentService
from .slide_service import SlideService
from .table_service import TableService
from .tag_service import TagService


class LLMService:
    """
    Unified LLM service that delegates operations to specialized service modules.
    This facade maintains backward compatibility while providing modular architecture.
    """

    def __init__(self):
        """Initialize all specialized services."""
        self.document_service = DocumentService()
        self.table_service = TableService()
        self.slide_service = SlideService()

    # Document generation methods
    def generate_document(
        self,
        template_path: str,
        doc_creation_type: str,
        utterance: str,
        source_doc_path: str,
    ) -> str:
        """Generate a document using the document service."""
        return self.document_service.generate_document(
            template_path, doc_creation_type, utterance, source_doc_path
        )

    def summarize_document(self, source_doc_path: str) -> str:
        """Summarize a document using the document service."""
        return self.document_service.summarize_document(source_doc_path)

    # Table processing methods
    def autocomplete_table(
        self,
        table_context: List[List[str]],
        mode: str,
        user_spec: Optional[str] = None,
        file_content: Optional[types.Content] = None,
        user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Generate table autocomplete using the table service."""
        return self.table_service.autocomplete_table(
            table_context, mode, user_spec, file_content, user_id
        )

    def upload_file(self, file_path: str) -> Any:
        """Upload a file using the table service."""
        return self.table_service.upload_file(file_path)

    # Slide processing methods
    def refine_slides(
        self,
        slide_text: List[Dict[str, Any]],
        user_text: Optional[str] = None,
        file_content: Optional[types.Content] = None,
        user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Refine slides using the slide service."""
        return self.slide_service.refine_slides(
            slide_text, user_text, file_content, user_id
        )

    # Tag processing methods
    async def process_tag_chat_async(
        self,
        tags: List[Dict[str, Any]],
        user_text: Optional[str] = None,
        file_contents: Optional[List[types.Content]] = None,
        linked_files: Optional[List[Dict[str, Any]]] = None,
        action: str = "add",
        user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Process tags asynchronously using the tag service."""
        # TagService carries linked files and a progress callback: never share it across requests.
        with TagService() as service:
            return await service.process_tag_chat_async(
                tags, user_text, file_contents, linked_files, action, user_id
            )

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
        """Process tags using the tag service."""
        with TagService() as service:
            return service.process_tag_chat(
                tags,
                user_text,
                file_contents,
                linked_files,
                progress_callback,
                action,
                user_id,
            )

    # Legacy compatibility methods - delegate to base services as needed
    def _stream_generate_content(
        self, contents: List[types.Content], config: types.GenerateContentConfig
    ) -> str:
        """Stream generate content - delegate to document service."""
        return self.document_service._stream_generate_content(contents, config)

    def _get_safety_settings(self):
        """Get safety settings - delegate to document service."""
        return self.document_service._get_safety_settings()

    # Properties for backward compatibility
    @property
    def client(self):
        """Get client from document service."""
        return self.document_service.client

    @property
    def model_name(self):
        """Get model name from document service."""
        return self.document_service.model_name

    @property
    def logger(self):
        """Get logger from document service."""
        return self.document_service.logger
