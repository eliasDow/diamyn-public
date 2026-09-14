"""
Document Service for handling document generation and summarization.
Provides LLM-based document processing and content transformation.
"""

import mimetypes
import pathlib
from typing import List

from google.genai import types

from .base_llm_service import BaseLLMService
from .prompt_policy import SOURCE_POLICY


class DocumentService(BaseLLMService):
    """Service class for document generation and summarization operations."""

    def generate_document(
        self,
        template_path: str,
        doc_creation_type: str,
        utterance: str,
        source_doc_path: str,
    ) -> str:
        """
        Generate a document based on template and source documents.

        Args:
            template_path: Path to template document
            doc_creation_type: Type of document being created
            utterance: User's instruction
            source_doc_path: Path to source document

        Returns:
            Generated document content
        """

        self._get_document_generation_prompt()

        # Build content with both template and source documents
        template_file = pathlib.Path(template_path)
        source_file = pathlib.Path(source_doc_path)

        template_mimetype = mimetypes.guess_type(template_file)[0]
        source_mimetype = mimetypes.guess_type(source_file)[0]

        contents = [
            types.Content(
                role="user",
                parts=[
                    types.Part.from_text(text="[SOURCE DOCUMENT]"),
                    types.Part.from_bytes(
                        data=source_file.read_bytes(),
                        mime_type=source_mimetype,
                    ),
                    types.Part.from_text(text="[USER DOCUMENT]"),
                    types.Part.from_bytes(
                        data=template_file.read_bytes(),
                        mime_type=template_mimetype,
                    ),
                    types.Part.from_text(text=f"[DOCUMENT TYPE] {doc_creation_type}"),
                    types.Part.from_text(text=f"[USER UTTERANCE] {utterance}"),
                ],
            ),
        ]

        config = types.GenerateContentConfig(
            temperature=0.45,
            top_p=1,
            max_output_tokens=8192,
            safety_settings=self._get_safety_settings(),
            system_instruction=[
                SOURCE_POLICY,
                "You are a professional assistant specialized in transforming financial presentation documents using structured data from source documents like 10-Ks and 10-Qs.",
                "Your output must be:",
                "- In Markdown",
                "- Fact-based and verifiable",
                "- Structured similarly to the user document",
                "- Including source citations in the format (Page X, Line Y)",
                "Only use information explicitly stated in the provided source. If the source does not support a requested claim, state that the evidence is missing. Stay consistent in tone and format with the original document. Prioritize accuracy and clarity.",
            ],
        )

        return self._stream_generate_content(contents, config)

    def summarize_document(self, source_doc_path: str) -> str:
        """
        Summarize a financial document.

        Args:
            source_doc_path: Path to document to summarize

        Returns:
            Document summary
        """

        filepath = pathlib.Path(source_doc_path)
        mimetype = mimetypes.guess_type(filepath)[0]

        contents = [
            types.Content(
                role="user",
                parts=[
                    types.Part.from_text(
                        text="summarize this please. get all the high level points in bullet summary. make sure to include ALL original financial stats."
                    ),
                    types.Part.from_bytes(
                        data=filepath.read_bytes(),
                        mime_type=mimetype,
                    ),
                ],
            ),
        ]

        config = types.GenerateContentConfig(
            temperature=1,
            top_p=1,
            max_output_tokens=8192,
            safety_settings=self._get_safety_settings(),
            system_instruction=[
                SOURCE_POLICY,
                "You are an assistant to a financial analyst.",
                "Your job is to summarize long financial documents into bullet point summaries. You must also keep all numbers and financial statistics intact and report them back.",
                "Make sure to cite where you got all your stats from. Page and line number.",
            ],
        )

        return self._stream_generate_content(contents, config)

    def _stream_generate_content(
        self, contents: List[types.Content], config: types.GenerateContentConfig
    ) -> str:
        """
        Generate content using streaming API.

        Args:
            contents: List of content objects for the request
            config: Generation configuration

        Returns:
            Complete generated text
        """
        try:
            response = self.client.models.generate_content_stream(
                model=self.model_name, contents=contents, config=config
            )

            complete_text = ""
            for chunk in response:
                if chunk.candidates and chunk.candidates[0].content.parts:
                    for part in chunk.candidates[0].content.parts:
                        if hasattr(part, "text") and part.text:
                            complete_text += part.text

            return complete_text.strip()
        except Exception as e:
            self.logger.error(
                f"Error in streaming generate content: {e}", exc_info=True
            )
            raise

    def _get_document_generation_prompt(self) -> str:
        """Get the prompt for document generation."""
        return """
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
