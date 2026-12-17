from __future__ import annotations

import uuid
from typing import Literal
from pydantic import BaseModel, Field


WorkflowState = Literal[
    "planned",
    "retrieving",
    "awaiting_approval",
    "completed",
    "rejected",
    "escalated",
]


class AgentState(BaseModel):
    run_id: str = Field(default_factory=lambda: f"pywf-{uuid.uuid4().hex[:8]}")
    user_id: str
    user_role: str
    order_id: str
    reason: str
    current_state: WorkflowState = "planned"
    step_count: int = 0
    max_steps: int = 5
    idempotency_key: str
    proposed_refund_cents: int = 0
    policy_citation: str | None = None
    approved_by: str | None = None


class AgentGraphEngine:
    """Bounded LangGraph-style stateful workflow with checkpoints & human-in-the-loop approval."""

    def __init__(self) -> None:
        self.runs: dict[str, AgentState] = {}
        self.idempotency_index: dict[str, str] = {}

    def start_return_workflow(
        self, user_id: str, user_role: str, order_id: str, reason: str, order_total_cents: int, idempotency_key: str
    ) -> AgentState:
        if idempotency_key in self.idempotency_index:
            return self.runs[self.idempotency_index[idempotency_key]]

        state = AgentState(
            user_id=user_id,
            user_role=user_role,
            order_id=order_id,
            reason=reason,
            idempotency_key=idempotency_key,
        )

        # Node 1: Plan & bounds check
        state.step_count += 1
        state.current_state = "retrieving"

        # Node 2: Grounded policy check
        state.step_count += 1
        state.policy_citation = "policy:return-policy-v1"
        state.proposed_refund_cents = order_total_cents

        if state.step_count >= state.max_steps:
            state.current_state = "escalated"
        elif order_total_cents > 100_000:
            # High-value claims escalate to senior support
            state.current_state = "escalated"
        else:
            state.current_state = "awaiting_approval"

        self.runs[state.run_id] = state
        self.idempotency_index[idempotency_key] = state.run_id
        return state

    def decide(self, run_id: str, actor_id: str, approved: bool) -> AgentState:
        state = self.runs[run_id]
        if state.current_state in ("completed", "rejected"):
            return state
        if state.current_state != "awaiting_approval":
            raise ValueError(f"Cannot decide workflow in state {state.current_state}")

        state.step_count += 1
        state.approved_by = actor_id
        state.current_state = "completed" if approved else "rejected"
        return state
