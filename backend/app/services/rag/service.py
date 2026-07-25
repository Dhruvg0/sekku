"""Chunking, embedding, and Chroma-backed cache management for Sekku."""

from __future__ import annotations

import asyncio
import hashlib
from collections.abc import Sequence
from pathlib import PurePosixPath

import chromadb
import structlog
from chromadb.api.models.Collection import Collection
from langchain_text_splitters import RecursiveCharacterTextSplitter
from sentence_transformers import SentenceTransformer

from app.core.config import get_settings
from app.services.github.models import RepoFile
from app.services.github.parser import LanguageParser
from app.services.llm.models import ReviewResult

from .models import CachedReviewPayload, ChunkRecord, RepoContext

logger = structlog.get_logger(__name__)


class RAGService:
    """Manages repository chunk storage and review-result caching in ChromaDB."""

    _REVIEW_CACHE_ID = "review_cache"

    def __init__(self) -> None:
        """Initialize the Chroma client, embedder, and text splitter from settings."""

        settings = get_settings()
        self._chroma_path = settings.chroma_persist_directory
        self._embedding_model_name = settings.rag_embedding_model
        self._chunk_size = settings.rag_chunk_size
        self._chunk_overlap = settings.rag_chunk_overlap
        self._default_query_limit = settings.rag_query_limit

        self._client = chromadb.PersistentClient(path=self._chroma_path)
        self._embedder = SentenceTransformer(self._embedding_model_name)
        self._language_parser = LanguageParser()
        self._splitter = RecursiveCharacterTextSplitter(
            chunk_size=self._chunk_size,
            chunk_overlap=self._chunk_overlap,
            add_start_index=True,
        )

    async def prepare_repository(self, repo_url: str, files: Sequence[RepoFile | dict[str, str]]) -> RepoContext:
        """Return cached repository chunks or create them if this repo has not been indexed yet."""

        collection = self._get_collection(repo_url)
        existing_chunks = await asyncio.to_thread(self._load_chunk_records, collection)
        if existing_chunks:
            logger.info(
                "rag.cache_hit",
                repo_url=repo_url,
                collection_name=collection.name,
                chunk_count=len(existing_chunks),
            )
            return RepoContext(
                repo_url=repo_url,
                collection_name=collection.name,
                cached=True,
                chunks=existing_chunks,
            )

        chunk_records = self._build_chunk_records(repo_url, files)
        if chunk_records:
            await asyncio.to_thread(self._upsert_chunks, collection, chunk_records)

        logger.info(
            "rag.index_complete",
            repo_url=repo_url,
            collection_name=collection.name,
            chunk_count=len(chunk_records),
        )
        return RepoContext(
            repo_url=repo_url,
            collection_name=collection.name,
            cached=False,
            chunks=chunk_records,
        )

    async def search_repository(
        self,
        repo_url: str,
        query: str,
        limit: int | None = None,
    ) -> list[ChunkRecord]:
        """Query the repository vector cache for relevant code chunks."""

        collection = self._get_collection(repo_url)
        query_limit = limit or self._default_query_limit
        query_embedding = await asyncio.to_thread(
            self._embedder.encode,
            [query],
            convert_to_numpy=True,
            show_progress_bar=False,
        )
        results = await asyncio.to_thread(
            collection.query,
            query_embeddings=query_embedding.tolist(),
            n_results=query_limit,
            where={"kind": "code_chunk"},
            include=["documents", "metadatas"],
        )
        return self._query_results_to_chunks(results)

    async def get_cached_review_results(self, repo_url: str, source_fingerprint: str) -> dict[str, ReviewResult] | None:
        """Return cached review outputs for a repository if they exist."""

        collection = self._get_collection(repo_url)
        payload = await asyncio.to_thread(self._read_review_cache, collection)
        if payload is None:
            return None
        if payload.source_fingerprint != source_fingerprint:
            logger.info(
                "rag.review_cache_stale",
                repo_url=repo_url,
                collection_name=collection.name,
                cached_fingerprint=payload.source_fingerprint,
                source_fingerprint=source_fingerprint,
            )
            return None

        logger.info(
            "rag.review_cache_hit",
            repo_url=repo_url,
            collection_name=collection.name,
            categories=sorted(payload.results.keys()),
        )
        return payload.results

    async def cache_review_results(
        self,
        repo_url: str,
        source_fingerprint: str,
        results: dict[str, ReviewResult],
    ) -> None:
        """Persist review outputs in the repository's Chroma collection."""

        collection = self._get_collection(repo_url)
        payload = CachedReviewPayload(repo_url=repo_url, source_fingerprint=source_fingerprint, results=results)
        await asyncio.to_thread(self._write_review_cache, collection, payload)
        logger.info(
            "rag.review_cache_store",
            repo_url=repo_url,
            collection_name=collection.name,
            categories=sorted(results.keys()),
        )

    def _get_collection(self, repo_url: str) -> Collection:
        """Return the Chroma collection for a repository URL."""

        collection_name = self._collection_name(repo_url)
        return self._client.get_or_create_collection(
            name=collection_name,
            metadata={"repo_url": repo_url},
        )

    def _collection_name(self, repo_url: str) -> str:
        """Build a stable Chroma-safe collection name from a repository URL."""

        digest = hashlib.sha256(repo_url.strip().lower().encode("utf-8")).hexdigest()[:24]
        return f"repo_{digest}"

    def _build_chunk_records(
        self,
        repo_url: str,
        files: Sequence[RepoFile | dict[str, str]],
    ) -> list[ChunkRecord]:
        """Chunk repository files into records suitable for embedding and storage."""

        chunk_records: list[ChunkRecord] = []
        for file_item in files:
            repo_file = self._normalize_repo_file(file_item)
            documents = self._splitter.create_documents(
                [repo_file.content],
                metadatas=[
                    {
                        "path": repo_file.path,
                        "language": repo_file.language,
                        "filename": repo_file.filename,
                    }
                ],
            )
            for chunk_index, document in enumerate(documents):
                start_index = int(document.metadata.get("start_index", 0))
                start_line = repo_file.content[:start_index].count("\n") + 1
                chunk_id = self._chunk_id(repo_url, repo_file.path, chunk_index)
                chunk_records.append(
                    ChunkRecord(
                        chunk_id=chunk_id,
                        path=repo_file.path,
                        language=repo_file.language,
                        content=document.page_content,
                        chunk_index=chunk_index,
                        start_index=start_index,
                        start_line=start_line,
                    )
                )
        return chunk_records

    def _upsert_chunks(self, collection: Collection, chunks: Sequence[ChunkRecord]) -> None:
        """Embed and upsert chunk records into Chroma."""

        documents = [chunk.content for chunk in chunks]
        embeddings = self._embedder.encode(
            documents,
            convert_to_numpy=True,
            show_progress_bar=False,
        ).tolist()
        collection.upsert(
            ids=[chunk.chunk_id for chunk in chunks],
            embeddings=embeddings,
            documents=documents,
            metadatas=[
                {
                    "kind": "code_chunk",
                    "path": chunk.path,
                    "language": chunk.language,
                    "chunk_index": chunk.chunk_index,
                    "start_index": chunk.start_index,
                    "start_line": chunk.start_line,
                }
                for chunk in chunks
            ],
        )

    def _load_chunk_records(self, collection: Collection) -> list[ChunkRecord]:
        """Load all stored chunk records from a repository collection."""

        records = collection.get(where={"kind": "code_chunk"}, include=["documents", "metadatas"])
        documents = records.get("documents") or []
        metadatas = records.get("metadatas") or []
        ids = records.get("ids") or []

        chunks: list[ChunkRecord] = []
        for record_id, document, metadata in zip(ids, documents, metadatas, strict=False):
            if not document or not metadata:
                continue
            chunks.append(
                ChunkRecord(
                    chunk_id=record_id,
                    path=str(metadata.get("path", "")),
                    language=str(metadata.get("language", "Unknown")),
                    content=document,
                    chunk_index=int(metadata.get("chunk_index", 0)),
                    start_index=int(metadata.get("start_index", 0)),
                    start_line=int(metadata.get("start_line", 1)),
                )
            )
        chunks.sort(key=lambda chunk: (chunk.path, chunk.chunk_index))
        return chunks

    def _read_review_cache(self, collection: Collection) -> CachedReviewPayload | None:
        """Read serialized review results from Chroma if present."""

        records = collection.get(ids=[self._REVIEW_CACHE_ID], include=["documents"])
        documents = records.get("documents") or []
        if not documents:
            return None
        try:
            return CachedReviewPayload.model_validate_json(documents[0])
        except Exception:
            return None

    def _write_review_cache(self, collection: Collection, payload: CachedReviewPayload) -> None:
        """Upsert serialized review results into Chroma."""

        document = payload.model_dump_json()
        embedding = self._embedder.encode(
            [f"review cache {payload.repo_url}"],
            convert_to_numpy=True,
            show_progress_bar=False,
        ).tolist()
        collection.upsert(
            ids=[self._REVIEW_CACHE_ID],
            embeddings=embedding,
            documents=[document],
            metadatas=[{"kind": "review_cache", "repo_url": payload.repo_url}],
        )

    def _query_results_to_chunks(self, results: dict[str, object]) -> list[ChunkRecord]:
        """Convert a Chroma query response into chunk records."""

        documents = (results.get("documents") or [[]])[0]
        metadatas = (results.get("metadatas") or [[]])[0]
        ids = (results.get("ids") or [[]])[0]
        chunks: list[ChunkRecord] = []
        for record_id, document, metadata in zip(ids, documents, metadatas, strict=False):
            if not document or not metadata:
                continue
            chunks.append(
                ChunkRecord(
                    chunk_id=record_id,
                    path=str(metadata.get("path", "")),
                    language=str(metadata.get("language", "Unknown")),
                    content=document,
                    chunk_index=int(metadata.get("chunk_index", 0)),
                    start_index=int(metadata.get("start_index", 0)),
                    start_line=int(metadata.get("start_line", 1)),
                )
            )
        return chunks

    def _chunk_id(self, repo_url: str, path: str, chunk_index: int) -> str:
        """Create a stable per-chunk identifier."""

        raw = f"{repo_url.strip().lower()}::{path}::{chunk_index}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    def _normalize_repo_file(self, file_item: RepoFile | dict[str, str]) -> RepoFile:
        """Normalize lightweight file payloads into ``RepoFile`` records."""

        if isinstance(file_item, RepoFile):
            return file_item

        path = str(file_item["path"])
        content = str(file_item["content"])
        filename = str(file_item.get("filename") or PurePosixPath(path).name)
        language = str(file_item.get("language") or self._language_parser.detect_language(path))
        return RepoFile(
            filename=filename,
            path=path,
            content=content,
            language=language,
            size_lines=len(content.splitlines()),
        )
