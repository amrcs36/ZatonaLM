from __future__ import annotations

from functools import lru_cache
from typing import Annotated, TypedDict

from langchain_core.messages import AIMessage, AnyMessage, HumanMessage, SystemMessage
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages

from app.services.ai import invoke_chat
from app.services.vector_store import retrieve_documents, sources_from_documents


class TutorState(TypedDict):
    messages: Annotated[list[AnyMessage], add_messages]
    subject: str
    sources: list[dict]


def _message_text(message: AnyMessage) -> str:
    """Return plain text from a LangChain message.

    Gemini 4 models return content as a list of content blocks, e.g.
    ``[{"type": "text", "text": "..."}]`` rather than a plain string. Calling
    ``str(message.content)`` would leak that raw structure into the UI.
    """
    content = message.content
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts: list[str] = []
        for block in content:
            if isinstance(block, str):
                parts.append(block)
            elif isinstance(block, dict):
                text = block.get("text")
                if isinstance(text, str):
                    parts.append(text)
        return "\n".join(part for part in parts if part.strip()).strip()
    return str(content)


def answer_from_material(state: TutorState) -> dict:
    question_message = state["messages"][-1]
    question = _message_text(question_message)
    subject = state["subject"]

    documents = retrieve_documents(subject=subject, query=question, k=6)
    sources = sources_from_documents(documents)

    if not documents:
        answer = (
            "I couldn't find relevant text in the uploaded materials for this subject. "
            "Try uploading the lecture or asking about a topic covered in your files."
        )
        return {"messages": [AIMessage(content=answer)], "sources": []}

    context_parts = []
    for index, document in enumerate(documents, start=1):
        name = document.metadata.get("document_name", "Unknown file")
        page = document.metadata.get("page", "?")
        kind = document.metadata.get("document_type", "lecture")
        context_parts.append(
            f"[SOURCE {index} | File: {name} | Page: {page} | Type: {kind}]\n"
            f"{document.page_content}"
        )
    context = "\n\n---\n\n".join(context_parts)

    system_prompt = f"""You are ZatonaLM, a careful academic tutor.
The selected subject is: {subject}.
Answer the student's question using ONLY the source excerpts below.
If the excerpts do not contain enough evidence, say clearly that the uploaded materials do not provide enough information. Do not invent facts, page numbers, formulas, or citations.
Cite important claims inline using this exact style: [FileName.pdf, p. 4]. Use the page numbers given in the source labels.
Explain in the same language as the student's question. Prefer a clear, student-friendly explanation and a small example when the source supports it.
End with ONE short Socratic check question to test understanding. Do not answer that check question.

SOURCE EXCERPTS:
{context}
"""
    response = invoke_chat(
        [SystemMessage(content=system_prompt), *state["messages"]]
    )
    return {"messages": [response], "sources": sources}


@lru_cache(maxsize=1)
def get_tutor_graph():
    builder = StateGraph(TutorState)
    builder.add_node("answer_from_material", answer_from_material)
    builder.add_edge(START, "answer_from_material")
    builder.add_edge("answer_from_material", END)
    return builder.compile(checkpointer=InMemorySaver())


def ask_tutor(question: str, subject: str, session_id: str) -> dict:
    graph = get_tutor_graph()
    result = graph.invoke(
        {
            "messages": [HumanMessage(content=question)],
            "subject": subject,
            "sources": [],
        },
        config={"configurable": {"thread_id": session_id}},
    )
    answer = result["messages"][-1]
    return {
        "answer": _message_text(answer),
        "sources": result.get("sources", []),
    }
