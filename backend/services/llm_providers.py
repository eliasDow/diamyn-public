"""
Generic LLM Provider using OpenRouter

This module provides a unified interface for working with multiple LLM models
through OpenRouter's unified API.
"""

import logging
import os
import time
from dataclasses import dataclass
from typing import Any, Dict, Generator, List, Optional, Union

from .prompt_policy import SOURCE_POLICY


@dataclass
class LLMConfig:
    """Configuration for LLM generation"""

    temperature: float = 0.1
    max_tokens: int = 4096
    top_p: float = 1.0
    stream: bool = True
    seed: Optional[int] = None
    stop_sequences: Optional[List[str]] = None
    system_prompt: Optional[str] = None
    reasoning_effort: Optional[str] = None


@dataclass
class LLMMessage:
    """Standard message format for LLM conversations"""

    role: str  # "system", "user", "assistant"
    content: Union[str, List[Dict[str, Any]]]  # Text or multimodal content

    def to_dict(self) -> Dict[str, Any]:
        return {"role": self.role, "content": self.content}


@dataclass
class LLMResponse:
    """Standard response format from LLM"""

    content: str
    model: str
    usage: Optional[Dict[str, int]] = None
    finish_reason: Optional[str] = None
    raw_response: Optional[Any] = None


class OpenRouterLLM:
    """OpenRouter LLM provider - unified API for multiple models"""

    # Popular model constants for convenience
    GPT_4_TURBO = "openai/gpt-4-turbo-preview"
    GPT_4 = "openai/gpt-4"
    GPT_35_TURBO = "openai/gpt-3.5-turbo"
    CLAUDE_3_OPUS = "anthropic/claude-3-opus"
    CLAUDE_3_SONNET = "anthropic/claude-3-sonnet"
    CLAUDE_3_HAIKU = "anthropic/claude-3-haiku"
    GEMINI_PRO = "google/gemini-pro"
    GEMINI_FLASH_2_5 = "google/gemini-2.5-flash"
    MIXTRAL_8X7B = "mistralai/mixtral-8x7b-instruct"
    LLAMA_3_70B = "meta-llama/llama-3-70b-instruct"

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        site_url: Optional[str] = None,
        app_name: Optional[str] = None,
    ):
        """
        Initialize OpenRouter LLM provider

        Args:
            api_key: OpenRouter API key (or set OPENROUTER_API_KEY env var)
            model: Model to use (or set OPENROUTER_MODEL env var)
            site_url: Your site URL (optional but recommended)
            app_name: Your app name (optional but recommended)
        """
        self.logger = logging.getLogger(__name__)

        # Get configuration from environment or parameters
        self.api_key = api_key or os.getenv("OPENROUTER_API_KEY")
        if not self.api_key:
            raise ValueError(
                "OpenRouter API key not found. Set OPENROUTER_API_KEY environment variable."
            )

        self.model = model or os.getenv("OPENROUTER_MODEL", self.GPT_4_TURBO)
        self.site_url = site_url or os.getenv("OPENROUTER_SITE_URL", "")
        self.app_name = app_name or os.getenv("OPENROUTER_APP_NAME", "fin-llm")
        self.base_url = "https://openrouter.ai/api/v1"

        # Initialize OpenAI client (OpenRouter is OpenAI-compatible)
        self._init_client()

    def _init_client(self):
        """Initialize the OpenAI client with OpenRouter configuration"""
        try:
            import openai

            self.client = openai.OpenAI(
                api_key=self.api_key,
                base_url=self.base_url,
                timeout=120.0,
                max_retries=0,
                default_headers={
                    "HTTP-Referer": self.site_url,
                    "X-Title": self.app_name,
                },
            )
        except ImportError:
            raise ImportError("openai package not installed. Run: pip install openai")

    def generate(
        self,
        messages: List[LLMMessage],
        config: Optional[LLMConfig] = None,
        model: Optional[str] = None,
        user_id: Optional[str] = None,
    ) -> LLMResponse:
        """
        Generate response using OpenRouter API

        Args:
            messages: List of conversation messages
            config: Generation configuration
            model: Override default model for this request
            user_id: User ID for usage tracking

        Returns:
            LLLMResponse with generated content
        """
        config = config or LLMConfig()
        model = model or self.model
        start_time = time.time()

        # Format messages
        formatted_messages = [{"role": "system", "content": SOURCE_POLICY}] + [
            msg.to_dict() for msg in messages
        ]

        # Add system prompt if provided
        if config.system_prompt:
            formatted_messages.insert(
                0, {"role": "system", "content": config.system_prompt}
            )

        # Make API call
        response = self.client.chat.completions.create(
            model=model,
            messages=formatted_messages,
            temperature=config.temperature,
            max_tokens=config.max_tokens,
            top_p=config.top_p,
            seed=config.seed,
            stop=config.stop_sequences,
            stream=False,
            reasoning_effort=config.reasoning_effort,
        )

        duration_ms = int((time.time() - start_time) * 1000)

        llm_response = LLMResponse(
            content=response.choices[0].message.content,
            model=response.model,
            usage={
                "prompt_tokens": response.usage.prompt_tokens,
                "completion_tokens": response.usage.completion_tokens,
                "total_tokens": response.usage.total_tokens,
                # Include cost information if provided by OpenRouter
                "total_cost": getattr(response.usage, "total_cost", None)
                if response.usage
                else None,
            }
            if response.usage
            else None,
            finish_reason=response.choices[0].finish_reason,
            raw_response=response,
        )

        # Track usage for internal monitoring
        self._track_usage(llm_response, model, duration_ms, user_id)

        return llm_response

    def generate_stream(
        self,
        messages: List[LLMMessage],
        config: Optional[LLMConfig] = None,
        model: Optional[str] = None,
        reasoning=None,
        user_id: Optional[str] = None,
    ) -> Generator[str, None, None]:
        """
        Generate streaming response using OpenRouter API

        Args:
            messages: List of conversation messages
            config: Generation configuration
            model: Override default model for this request
            user_id: User ID for usage tracking

        Yields:
            Chunks of generated text
        """
        config = config or LLMConfig()
        model = model or self.model
        start_time = time.time()

        # Format messages
        formatted_messages = [{"role": "system", "content": SOURCE_POLICY}] + [
            msg.to_dict() for msg in messages
        ]

        # Add system prompt if provided
        if config.system_prompt:
            formatted_messages.insert(
                0, {"role": "system", "content": config.system_prompt}
            )

        # Make streaming API call
        stream = self.client.chat.completions.create(
            model=model,
            messages=formatted_messages,
            temperature=config.temperature,
            max_tokens=config.max_tokens,
            top_p=config.top_p,
            seed=config.seed,
            stop=config.stop_sequences,
            stream=True,
            reasoning_effort=reasoning,
        )

        # Track accumulated response and usage
        accumulated_content = ""
        usage_data = None
        finish_reason = None

        try:
            for chunk in stream:
                # Extract content if available
                if chunk.choices and chunk.choices[0].delta.content:
                    content = chunk.choices[0].delta.content
                    accumulated_content += content
                    yield content

                # Extract usage data from final chunk if available
                if hasattr(chunk, "usage") and chunk.usage:
                    usage_data = {
                        "prompt_tokens": chunk.usage.prompt_tokens,
                        "completion_tokens": chunk.usage.completion_tokens,
                        "total_tokens": chunk.usage.total_tokens,
                        # Include cost information if provided by OpenRouter
                        "total_cost": getattr(chunk.usage, "total_cost", None),
                    }

                # Extract finish reason
                if chunk.choices and chunk.choices[0].finish_reason:
                    finish_reason = chunk.choices[0].finish_reason

        finally:
            # Always track usage after streaming completes
            duration_ms = int((time.time() - start_time) * 1000)

            # If no usage data from API, estimate token counts
            if not usage_data and accumulated_content:
                # Estimate completion tokens from actual response length
                estimated_completion_tokens = max(
                    1, len(accumulated_content) // 4
                )  # Rough: ~4 chars per token
                # Estimate prompt tokens from input messages
                estimated_prompt_tokens = max(
                    1,
                    sum(len(msg.get("content", "")) for msg in formatted_messages) // 4,
                )
                usage_data = {
                    "prompt_tokens": estimated_prompt_tokens,
                    "completion_tokens": estimated_completion_tokens,
                    "total_tokens": estimated_prompt_tokens
                    + estimated_completion_tokens,
                    "total_cost": None,  # No cost available for estimates
                }

            # Create LLMResponse for usage tracking
            if usage_data:
                llm_response = LLMResponse(
                    content=accumulated_content,
                    model=model,
                    usage=usage_data,
                    finish_reason=finish_reason,
                    raw_response=None,  # Not available for streaming
                )

                # Track usage for internal monitoring
                self._track_usage(llm_response, model, duration_ms, user_id)

    def count_tokens(self, text: str, model: Optional[str] = None) -> int:
        """
        Estimate token count for text

        Args:
            text: Text to count tokens for
            model: Model to use for counting (affects tokenization)

        Returns:
            Estimated token count
        """
        # OpenRouter doesn't provide direct token counting
        # Use rough approximation based on model family
        model = model or self.model

        if "gpt" in model.lower():
            # GPT models: ~4 chars per token
            return len(text) // 4
        elif "claude" in model.lower():
            # Claude models: ~3.5 chars per token
            return int(len(text) / 3.5)
        else:
            # Default approximation
            return len(text) // 4

    def list_models(self) -> List[Dict[str, Any]]:
        """
        List available models on OpenRouter

        Returns:
            List of available models with their details
        """
        try:
            import requests

            response = requests.get(
                f"{self.base_url}/models",
                headers={"Authorization": f"Bearer {self.api_key}"},
            )
            response.raise_for_status()
            return response.json().get("data", [])
        except Exception as e:
            self.logger.error(f"Failed to list OpenRouter models: {e}")
            return []

    def switch_model(self, model: str):
        """Switch the default model"""
        self.model = model

    def _track_usage(
        self,
        response: LLMResponse,
        model: str,
        duration_ms: int,
        user_id: Optional[str] = None,
    ):
        """Track usage for internal monitoring"""
        try:
            from .usage_tracker import usage_tracker

            # Debug logging to trace user_id flow

            # Use provided user_id or fallback to anonymous
            if not user_id:
                user_id = "anonymous"

            if response.usage:
                # Extract actual cost if provided by OpenRouter
                actual_cost = (
                    response.usage.get("total_cost")
                    if isinstance(response.usage, dict)
                    else None
                )

                usage_tracker.track_llm_usage(
                    user_id=user_id,
                    endpoint="llm_generate",
                    model=model,
                    usage_data=response.usage,
                    duration_ms=duration_ms,
                    actual_cost=actual_cost,
                )
        except Exception as e:
            self.logger.error(f"Failed to track usage: {str(e)}")


# Convenience functions
def create_llm(model: Optional[str] = None, **kwargs) -> OpenRouterLLM:
    """
    Create an OpenRouter LLM instance

    Args:
        model: Model to use (e.g., "openai/gpt-4", "anthropic/claude-3-opus")
        **kwargs: Additional configuration options

    Returns:
        OpenRouterLLM instance
    """
    return OpenRouterLLM(model=model, **kwargs)


def process_text(
    text: str,
    instruction: str,
    model: Optional[str] = None,
    user_id: Optional[str] = None,
) -> str:
    """
    Process text with an instruction using OpenRouter

    Args:
        text: Text to process
        instruction: What to do with the text
        model: Model to use (optional)
        user_id: User ID for usage tracking (optional)

    Returns:
        Processed result
    """
    llm = create_llm(model=model)

    messages = [
        LLMMessage(role="user", content=f"Text:\n{text}\n\nInstruction: {instruction}")
    ]

    response = llm.generate(messages, user_id=user_id)
    return response.content


# Compatibility layer for existing Gemini-based code
class GeminiCompatibleLLM:
    """
    Adapter that makes OpenRouter compatible with existing Gemini-specific code
    """

    def __init__(self, model: Optional[str] = None):
        self.llm = OpenRouterLLM(model=model)
        self.model_name = self.llm.model

    def _stream_generate_content(self, contents: List[Any], config: Any) -> str:
        """
        Compatibility method for existing Gemini code
        """
        # Convert Gemini-style content to standard messages
        messages = self._convert_gemini_content(contents)

        # Convert Gemini config to standard config
        llm_config = self._convert_gemini_config(config)

        # Collect streaming response
        response_text = ""
        for chunk in self.llm.generate_stream(messages, llm_config):
            response_text += chunk

        return response_text

    def _convert_gemini_content(self, contents: List[Any]) -> List[LLMMessage]:
        """Convert Gemini content format to standard messages"""
        messages = []

        for content in contents:
            if hasattr(content, "role") and hasattr(content, "parts"):
                role = content.role if content.role != "model" else "assistant"

                text_parts = []
                for part in content.parts:
                    if hasattr(part, "text"):
                        text_parts.append(part.text)
                    elif isinstance(part, str):
                        text_parts.append(part)

                if text_parts:
                    messages.append(
                        LLMMessage(role=role, content="\n".join(text_parts))
                    )
            elif isinstance(content, dict):
                role = content.get("role", "user")
                if role == "model":
                    role = "assistant"
                messages.append(
                    LLMMessage(role=role, content=content.get("content", ""))
                )

        return messages

    def _convert_gemini_config(self, config: Any) -> LLMConfig:
        """Convert Gemini config to standard config"""
        llm_config = LLMConfig()

        if hasattr(config, "temperature"):
            llm_config.temperature = config.temperature
        if hasattr(config, "max_output_tokens"):
            llm_config.max_tokens = config.max_output_tokens
        if hasattr(config, "top_p"):
            llm_config.top_p = config.top_p
        if hasattr(config, "stop_sequences"):
            llm_config.stop_sequences = config.stop_sequences

        # Extract system instruction
        if hasattr(config, "system_instruction"):
            if isinstance(config.system_instruction, list):
                llm_config.system_prompt = "\n".join(config.system_instruction)
            else:
                llm_config.system_prompt = str(config.system_instruction)

        return llm_config
