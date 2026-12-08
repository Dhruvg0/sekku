"""LangChain review chains for Sekku (Gemini first, Ollama as fallback)."""

from __future__ import annotations

import asyncio
import hashlib
import os
from collections.abc import Sequence
from pathlib import PurePosixPath

from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import Runnable
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.exceptions import ConfigurationError
from app.services.github.models import RepoFile

from .models import ReviewCategory, ReviewResult
from .prompts import HUMAN_PROMPT_TEMPLATE, SYSTEM_PROMPTS


class ReviewFileInput(BaseModel):
    """A minimal file payload accepted by the review chains."""

    path: str = Field(..., description="Repository-relative file path.")
    content: str = Field(..., description="Full file contents to review.")


class LLMReviewService:
    """Builds and executes specialized Gemini-backed review chains."""

    _MAX_FILES_PER_REVIEW = 20
    _BATCH_SIZE = 5
    _BATCH_DELAY_SECONDS = 2

    def __init__(self) -> None:
        """Initialize Gemini configuration and construct all review chains."""

        settings = get_settings()
        self._settings = settings
        api_key = settings.gemini_api_key or os.getenv("GOOGLE_API_KEY")
        self._providers = [p.strip().lower() for p in settings.llm_providers.split(",") if p.strip()]
        if "gemini" in self._providers and not api_key:
            self._providers.remove("gemini")
        if "ollama" in self._providers and not settings.ollama_base_url:
            self._providers.remove("ollama")
        if not self._providers:
            raise ConfigurationError(
                "No LLM available. Set GEMINI_API_KEY, or set OLLAMA_BASE_URL and run an Ollama model."
            )

        self._api_key = api_key
        self._model_name = settings.gemini_model
        self._temperature = settings.gemini_temperature
        self._max_output_tokens = settings.gemini_max_output_tokens

        self._security_chain = self._build_chain("security")
        self._performance_chain = self._build_chain("performance")
        self._architecture_chain = self._build_chain("architecture")
        self._code_quality_chain = self._build_chain("code_quality")

    @property
    def security_chain(self) -> Runnable:
        """Return the chain specialized for security review."""

        return self._security_chain

    @property
    def performance_chain(self) -> Runnable:
        """Return the chain specialized for performance review."""

        return self._performance_chain

    @property
    def architecture_chain(self) -> Runnable:
        """Return the chain specialized for architecture review."""

        return self._architecture_chain

    @property
    def code_quality_chain(self) -> Runnable:
        """Return the chain specialized for code quality review."""

        return self._code_quality_chain

    async def review_security(
        self,
        files: Sequence[RepoFile | ReviewFileInput | dict[str, str]],
        repository_context: str = "No additional repository context retrieved.",
    ) -> ReviewResult:
        """Run the security review chain against a list of files."""

        return await self._invoke_chain(self._security_chain, "security", files, repository_context)

    async def review_performance(
        self,
        files: Sequence[RepoFile | ReviewFileInput | dict[str, str]],
        repository_context: str = "No additional repository context retrieved.",
    ) -> ReviewResult:
        """Run the performance review chain against a list of files."""

        return await self._invoke_chain(self._performance_chain, "performance", files, repository_context)

    async def review_architecture(
        self,
        files: Sequence[RepoFile | ReviewFileInput | dict[str, str]],
        repository_context: str = "No additional repository context retrieved.",
    ) -> ReviewResult:
        """Run the architecture review chain against a list of files."""

        return await self._invoke_chain(self._architecture_chain, "architecture", files, repository_context)

    async def review_code_quality(
        self,
        files: Sequence[RepoFile | ReviewFileInput | dict[str, str]],
        repository_context: str = "No additional repository context retrieved.",
    ) -> ReviewResult:
        """Run the code-quality review chain against a list of files."""

        return await self._invoke_chain(self._code_quality_chain, "code_quality", files, repository_context)

    async def review_all(
        self,
        files: Sequence[RepoFile | ReviewFileInput | dict[str, str]],
        context_by_category: dict[str, str] | None = None,
    ) -> dict[str, ReviewResult]:
        """Run all review chains and return results keyed by category."""

        contexts = context_by_category or {}
        return {
            "security": await self.review_security(files, contexts.get("security", "No additional repository context retrieved.")),
            "performance": await self.review_performance(files, contexts.get("performance", "No additional repository context retrieved.")),
            "architecture": await self.review_architecture(files, contexts.get("architecture", "No additional repository context retrieved.")),
            "code_quality": await self.review_code_quality(files, contexts.get("code_quality", "No additional repository context retrieved.")),
        }

    async def review_repo_with_cache(
        self,
        repo_url: str,
        files: Sequence[RepoFile | ReviewFileInput | dict[str, str]],
        rag_service,
    ) -> dict[str, ReviewResult]:
        """Reuse cached review results for a repo or run and persist fresh analysis."""

        source_fingerprint = self._fingerprint_files(files)
        cached_results = await rag_service.get_cached_review_results(repo_url, source_fingerprint)
        if cached_results is not None:
            return cached_results

        await rag_service.prepare_repository(repo_url, files)
        results = await self.review_all(files)
        await rag_service.cache_review_results(repo_url, source_fingerprint, results)
        return results

    def _build_chain(self, category: ReviewCategory) -> Runnable:
        """Construct a structured LangChain pipeline for a single review category."""

        # Providers run in LLM_PROVIDERS order. If one fails (quota, rate limit,
        # network, bad structured output) the next one answers the same prompt.
        runnables = [self._build_llm(name) for name in self._providers]
        llm = runnables[0].with_fallbacks(runnables[1:]) if len(runnables) > 1 else runnables[0]

        prompt = ChatPromptTemplate.from_messages(
            [
                ("system", SYSTEM_PROMPTS[category]),
                ("human", HUMAN_PROMPT_TEMPLATE),
            ]
        )
        return prompt | llm

    def _build_llm(self, provider: str) -> Runnable:
        """Create one structured-output model for the named provider."""

        if provider == "gemini":
            from langchain_google_genai import ChatGoogleGenerativeAI

            model = ChatGoogleGenerativeAI(
                api_key=self._api_key,
                model=self._model_name,
                temperature=self._temperature,
                max_output_tokens=self._max_output_tokens,
                max_retries=1,  # fail over fast instead of retrying a spent quota
            )
        elif provider == "ollama":
            from langchain_ollama import ChatOllama

            options = dict(
                base_url=self._settings.ollama_base_url,
                model=self._settings.ollama_model,
                temperature=self._temperature,
                num_predict=self._max_output_tokens,
                num_ctx=self._settings.ollama_num_ctx,
            )
            try:
                # qwen3 "thinks" first by default, which is slow and can break JSON output.
                model = ChatOllama(**options, reasoning=False)
            except Exception:  # older langchain-ollama without `reasoning`
                model = ChatOllama(**options)
        else:
            raise ConfigurationError(f"Unknown LLM provider: {provider}")
        return model.with_structured_output(ReviewResult)

    async def _invoke_chain(
        self,
        chain: Runnable,
        category: ReviewCategory,
        files: Sequence[RepoFile | ReviewFileInput | dict[str, str]],
        repository_context: str,
    ) -> ReviewResult:
        """Normalize, trim, batch, and invoke the selected chain."""

        selected_files = self._select_priority_files(files)
        if not selected_files:
            return ReviewResult(category=category, findings=[])

        merged_findings = []
        batches = self._chunk_files(selected_files, self._BATCH_SIZE)
        for batch_index, batch in enumerate(batches):
            files_payload = self._serialize_files(batch)
            result = await chain.ainvoke(
                {
                    "category": category,
                    "repository_context": repository_context,
                    "files_payload": files_payload,
                }
            )
            validated_result = result if isinstance(result, ReviewResult) else ReviewResult.model_validate(result)
            merged_findings.extend(validated_result.findings)

            if batch_index < len(batches) - 1:
                await asyncio.sleep(self._BATCH_DELAY_SECONDS)

        return ReviewResult(category=category, findings=merged_findings)

    def _serialize_files(self, files: Sequence[RepoFile | ReviewFileInput | dict[str, str]]) -> str:
        """Convert repository files into a compact review prompt payload."""

        normalized = [self._normalize_file(file_item) for file_item in files]
        serialized_files = []
        for file_item in normalized:
            serialized_files.append(
                "\n".join(
                    [
                        f"FILE: {file_item.path}",
                        "```",
                        file_item.content,
                        "```",
                    ]
                )
            )
        return "\n\n".join(serialized_files)

    def _normalize_file(self, file_item: RepoFile | ReviewFileInput | dict[str, str]) -> ReviewFileInput:
        """Convert supported file input shapes into the shared review payload model."""

        if isinstance(file_item, ReviewFileInput):
            return file_item
        if isinstance(file_item, RepoFile):
            return ReviewFileInput(path=file_item.path, content=file_item.content)
        return ReviewFileInput.model_validate(file_item)

    def _select_priority_files(
        self,
        files: Sequence[RepoFile | ReviewFileInput | dict[str, str]],
    ) -> list[ReviewFileInput]:
        """Choose the highest-priority files while skipping test-oriented files."""

        normalized_files = [self._normalize_file(file_item) for file_item in files]
        filtered_files = [file_item for file_item in normalized_files if not self._is_test_file(file_item.path)]
        prioritized_files = sorted(filtered_files, key=self._file_priority_key)
        return prioritized_files[: self._MAX_FILES_PER_REVIEW]

    def _chunk_files(self, files: Sequence[ReviewFileInput], batch_size: int) -> list[list[ReviewFileInput]]:
        """Split files into sequential fixed-size batches."""

        return [list(files[index : index + batch_size]) for index in range(0, len(files), batch_size)]

    def _file_priority_key(self, file_item: ReviewFileInput) -> tuple[int, int, str]:
        """Sort files so root and `src/` files are reviewed before lower-priority paths."""

        normalized_path = PurePosixPath(file_item.path)
        parts = normalized_path.parts
        depth = len(parts)
        path_str = file_item.path.lower()

        if depth == 1:
            priority = 0
        elif parts and parts[0].lower() == "src":
            priority = 1
        else:
            priority = 2

        return (priority, depth, path_str)

    def _is_test_file(self, path: str) -> bool:
        """Return ``True`` when a file path points to tests or test helpers."""

        normalized_path = path.lower()
        path_parts = {part.lower() for part in PurePosixPath(normalized_path).parts}
        filename = PurePosixPath(normalized_path).name

        if "test" in path_parts or "tests" in path_parts:
            return True
        if filename.startswith("test_") or filename.endswith("_test.py"):
            return True
        if ".test." in filename or ".spec." in filename:
            return True
        return False

    def _fingerprint_files(self, files: Sequence[RepoFile | ReviewFileInput | dict[str, str]]) -> str:
        """Create a stable fingerprint for cache coherence."""

        normalized = sorted((self._normalize_file(file_item) for file_item in files), key=lambda item: item.path)
        digest = hashlib.sha256()
        for file_item in normalized:
            digest.update(file_item.path.encode("utf-8"))
            digest.update(b"\0")
            digest.update(file_item.content.encode("utf-8", errors="ignore"))
            digest.update(b"\0")
        return digest.hexdigest()
