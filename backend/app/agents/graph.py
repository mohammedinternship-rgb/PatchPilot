"""Cyclic LangGraph StateGraph with mandatory HITL interrupt_before=['pr_creator']."""

from langgraph.graph import END, START, StateGraph

from app.agents.nodes import (
    context_gatherer,
    patch_generator,
    pr_creator,
    test_runner,
    test_writer,
)
from app.agents.state import AgentState


def should_continue_or_gate(state: AgentState) -> str:
    """Route to pr_creator (pausing at HITL gate) if tests pass or max iterations reached."""
    if state.get("tests_passed"):
        return "pr_creator"
    if int(state.get("iteration", 0)) >= int(state.get("max_iterations", 3)):
        return "pr_creator"
    return "patch_generator"


def build_patchpilot_graph(checkpointer=None):
    """Compile the PatchPilot cyclic StateGraph with HITL checkpointing."""
    builder = StateGraph(AgentState)
    builder.add_node("context_gatherer", context_gatherer)
    builder.add_node("test_writer", test_writer)
    builder.add_node("patch_generator", patch_generator)
    builder.add_node("test_runner", test_runner)
    builder.add_node("pr_creator", pr_creator)

    builder.add_edge(START, "context_gatherer")
    builder.add_edge("context_gatherer", "test_writer")
    builder.add_edge("test_writer", "patch_generator")
    builder.add_edge("patch_generator", "test_runner")
    builder.add_conditional_edges(
        "test_runner",
        should_continue_or_gate,
        {
            "pr_creator": "pr_creator",
            "patch_generator": "patch_generator",
        },
    )
    builder.add_edge("pr_creator", END)

    return builder.compile(
        checkpointer=checkpointer,
        interrupt_before=["pr_creator"],
    )
