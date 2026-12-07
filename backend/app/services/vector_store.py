from __future__ import annotations

from functools import lru_cache
from io import BytesIO
from pathlib import Path
from uuid import uuid4

from pypdf import PdfReader
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_chroma import Chroma

from app.config import CHROMA_DIR
from app.services.ai import get_embeddings

COLLECTION_NAME = "zatona_materials"


@lru_cache(maxsize=1)
def get_vector_store() -> Chroma:
    return Chroma(
        collection_name=COLLECTION_NAME,
        embedding_function=get_embeddings(),
        persist_directory=str(CHROMA_DIR),
    )


def ingest_pdf(
    file_bytes: bytes,
    filename: str,
    subject: str,
    document_type: str,
) -> dict:
    """Extract each PDF page, split its text, and add chunks to Chroma."""
    reader = PdfReader(BytesIO(file_bytes))
    document_id = str(uuid4())
    page_documents: list[Document] = []

    for page_number, page in enumerate(reader.pages, start=1):
        text = (page.extract_text() or "").strip()
        if not text:
            continue
        page_documents.append(
            Document(
                page_content=text,
                metadata={
                    "document_id": document_id,
                    "subject": subject.strip(),
                    "document_name": Path(filename).name,
                    "document_type": document_type,
                    "page": page_number,
                },
            )
        )

    if not page_documents:
        raise ValueError(
            "No selectable text was found in this PDF. It may be a scanned document; "
            "the first prototype supports text-based PDFs only."
        )

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=900,
        chunk_overlap=140,
        separators=["\n\n", "\n", ". ", " ", ""],
    )
    chunks = splitter.split_documents(page_documents)
    for index, chunk in enumerate(chunks):
        chunk.metadata["chunk_index"] = index

    ids = [f"{document_id}-{index}" for index in range(len(chunks))]
    # Gemini embedding requests have provider-side batch limits; keep batches comfortably below 100.
    store = get_vector_store()
    for start in range(0, len(chunks), 80):
        store.add_documents(
            documents=chunks[start : start + 80],
            ids=ids[start : start + 80],
        )

    return {
        "id": document_id,
        "filename": Path(filename).name,
        "subject": subject.strip(),
        "document_type": document_type,
        "pages": len(reader.pages),
        "indexed_pages": len(page_documents),
        "chunks": len(chunks),
    }


def retrieve_documents(
    subject: str,
    query: str,
    document_type: str | None = None,
    k: int = 6,
    document_ids: list[str] | None = None,
) -> list[Document]:
    conditions = [{"subject": {"$eq": subject.strip()}}]
    if document_type:
        conditions.append({"document_type": {"$eq": document_type}})
    if document_ids:
        conditions.append({"document_id": {"$in": document_ids}})
    where = conditions[0] if len(conditions) == 1 else {"$and": conditions}
    return get_vector_store().similarity_search(query=query, k=k, filter=where)


def delete_document_vectors(document_id: str) -> None:
    """Delete all Chroma chunks belonging to one uploaded PDF."""
    get_vector_store().delete(where={"document_id": document_id})


def sources_from_documents(documents: list[Document]) -> list[dict]:
    seen: set[tuple[str, int]] = set()
    sources: list[dict] = []
    for document in documents:
        name = str(document.metadata.get("document_name", "Unknown file"))
        page = int(document.metadata.get("page", 0))
        key = (name, page)
        if key in seen:
            continue
        seen.add(key)
        sources.append(
            {
                "document_name": name,
                "page": page,
                "document_type": document.metadata.get("document_type", "lecture"),
            }
        )
    return sources
