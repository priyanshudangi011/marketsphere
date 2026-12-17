import crypto from 'node:crypto';
import { Router } from 'express';
import { agentApprovalSchema, aiFeedbackSchema, aiQuerySchema } from '@marketsphere/shared';
import { z } from 'zod';
import { config } from '../config/env.js';
import { runDurableTx } from '../db/pgTransactions.js';
import { store } from '../db/store.js';
import {
  MCP_TOOLS,
  PROMPT_REGISTRY,
  aiRuntimeState,
  detectPromptInjection,
  generateGroundedAnswer,
  isAiEnabled,
} from '../integrations/aiService.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { metrics } from '../middleware/requestContext.js';
import { AppError } from '../utils/errors.js';

export const aiRouter = Router();
const aiLimiter = createRateLimiter('ai', 20, 60_000);

aiRouter.get('/ai/tools', authenticate, (req, res) => {
  const allowedTools = MCP_TOOLS.filter((t) => t.allowedRoles.includes(req.user!.role));
  res.json({
    success: true,
    requestId: req.requestId,
    data: {
      aiEnabled: isAiEnabled(),
      activePromptVersion: aiRuntimeState.activePromptVersion,
      tools: allowedTools,
    },
  });
});

aiRouter.post('/ai/query', authenticate, aiLimiter, async (req, res, next) => {
  try {
    const body = aiQuerySchema.parse(req.body);
    const result = await generateGroundedAnswer({
      query: body.query,
      userId: req.user!.sub,
      userRole: req.user!.role,
      sellerId: req.user!.sellerId,
      correlationId: req.requestId,
    });
    res.json({ success: true, requestId: req.requestId, data: result });
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/ai/stream', authenticate, aiLimiter, async (req, res, next) => {
  try {
    const body = aiQuerySchema.parse(req.body);
    const result = await generateGroundedAnswer({
      query: body.query,
      userId: req.user!.sub,
      userRole: req.user!.role,
      sellerId: req.user!.sellerId,
      correlationId: req.requestId,
    });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const words = result.answer.split(' ');
    for (let i = 0; i < words.length; i += 4) {
      const chunk = words.slice(i, i + 4).join(' ') + ' ';
      res.write(`event: token\ndata: ${JSON.stringify({ text: chunk })}\n\n`);
    }
    res.write(
      `event: done\ndata: ${JSON.stringify({
        correlationId: result.correlationId,
        citations: result.citations,
        promptVersion: result.promptVersion,
        degraded: result.degraded,
      })}\n\n`
    );
    res.end();
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/ai/feedback', authenticate, (req, res, next) => {
  try {
    const body = aiFeedbackSchema.parse(req.body);
    const log = store.aiRequestLogs.find((l) => l.correlationId === body.correlationId);
    if (!log) throw new AppError(404, 'CORRELATION_NOT_FOUND', 'AI interaction log not found.');
    log.helpfulFeedback = body.helpful;
    log.feedbackCorrection = body.correction;
    res.json({ success: true, requestId: req.requestId, data: { recorded: true } });
  } catch (err) {
    next(err);
  }
});

/**
 * Bounded Stateful Agentic Workflow (Assessment 07 AI Extension)
 * Plans a return/refund proposal, checks ownership & policy, checkpoints state,
 * and pauses in 'awaiting_approval' until explicit human confirmation.
 */
const agentStartSchema = z.object({
  orderId: z.string().min(1),
  orderItemId: z.string().min(1),
  reason: z.string().min(5).max(500),
  idempotencyKey: z.string().min(4).max(128),
});

aiRouter.post('/ai/agent/return-assistant', authenticate, requireRole('customer', 'support_agent', 'admin'), (req, res, next) => {
  try {
    if (!isAiEnabled()) {
      throw new AppError(503, 'AI_DISABLED', 'Agentic assistant is disabled; please submit standard return request.');
    }

    const body = agentStartSchema.parse(req.body);
    const injection = detectPromptInjection(body.reason);
    if (injection) {
      throw new AppError(400, 'PROMPT_INJECTION_BLOCKED', 'Agent input rejected by security guard.');
    }

    const existing = Array.from(store.agentWorkflowRuns.values()).find(
      (r) => r.idempotencyKey === body.idempotencyKey
    );
    if (existing) {
      return res.json({ success: true, requestId: req.requestId, data: existing });
    }

    const order = store.orders.get(body.orderId);
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
    if (req.user!.role === 'customer' && order.customerId !== req.user!.sub) {
      throw new AppError(403, 'FORBIDDEN', 'Agent cannot access orders belonging to another customer.');
    }

    const item = order.items.find((i) => i.id === body.orderItemId);
    if (!item) throw new AppError(404, 'ORDER_ITEM_NOT_FOUND', 'Order item not found.');

    const runId = `wfr-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();
    const run = {
      id: runId,
      correlationId: req.requestId,
      userId: req.user!.sub,
      userRole: req.user!.role,
      workflowName: 'bounded_return_assistant',
      currentState: 'awaiting_approval' as const,
      stepCount: 2,
      maxSteps: 6,
      statePayload: {
        orderId: order.id,
        orderItemId: item.id,
        orderStatus: order.status,
        refundEstimateCents: item.unitPriceCents,
        policyCitation: 'policy:return-policy-v1',
      },
      proposedAction: {
        toolName: 'propose_return_refund',
        arguments: {
          orderId: order.id,
          orderItemId: item.id,
          reason: body.reason,
        },
        summary: `Create return request for item ${item.id} on order ${order.id} (estimated refund $${(item.unitPriceCents / 100).toFixed(2)}).`,
      },
      idempotencyKey: body.idempotencyKey,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.agentWorkflowRuns.set(runId, run);

    store.recordAudit({
      correlationId: req.requestId,
      actorId: req.user!.sub,
      actorRole: req.user!.role,
      action: 'agent.proposed_action',
      resourceType: 'agent_workflow_run',
      resourceId: runId,
      details: { toolName: 'propose_return_refund', orderId: order.id },
    });

    res.status(201).json({ success: true, requestId: req.requestId, data: run });
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/ai/agent/approve', authenticate, async (req, res, next) => {
  try {
    const body = agentApprovalSchema.parse(req.body);
    const outcome = await runDurableTx(() => {
      const run = store.agentWorkflowRuns.get(body.workflowRunId);
      if (!run) throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Agent workflow run not found.');

      if (run.userId !== req.user!.sub && req.user!.role !== 'admin' && req.user!.role !== 'support_agent') {
        throw new AppError(403, 'FORBIDDEN', 'Not authorized to approve this workflow run.');
      }

      if (run.currentState === 'completed' || run.currentState === 'rejected') {
        return { run, idempotentReplay: true };
      }
      if (run.currentState !== 'awaiting_approval') {
        throw new AppError(409, 'INVALID_WORKFLOW_STATE', `Workflow is in state '${run.currentState}'.`);
      }

      const nowIso = new Date().toISOString();
      run.approvedBy = req.user!.sub;
      run.approvedAt = nowIso;
      run.approvalReason = body.reason;
      run.stepCount += 1;
      run.updatedAt = nowIso;

      if (!body.approved) {
        run.currentState = 'rejected';
        store.recordAudit({
          correlationId: req.requestId,
          actorId: req.user!.sub,
          actorRole: req.user!.role,
          action: 'agent.action_rejected',
          resourceType: 'agent_workflow_run',
          resourceId: run.id,
          details: { reason: body.reason },
        });
        return { run, idempotentReplay: false };
      }

      const args = run.proposedAction!.arguments as {
        orderId: string;
        orderItemId: string;
        reason: string;
      };
      const order = store.orders.get(args.orderId)!;
      const item = order.items.find((i) => i.id === args.orderItemId)!;

      const returnId = `ret-${crypto.randomUUID().slice(0, 8)}`;
      const ret = {
        id: returnId,
        orderId: order.id,
        orderItemId: item.id,
        customerId: order.customerId,
        quantity: 1,
        reason: args.reason,
        status: 'requested' as const,
        refundAmountCents: item.unitPriceCents,
        idempotencyKey: `agent:${run.id}`,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.returns.set(returnId, ret);
      run.currentState = 'completed';
      run.statePayload = { ...run.statePayload, createdReturnId: returnId };

      store.recordAudit({
        correlationId: req.requestId,
        actorId: req.user!.sub,
        actorRole: req.user!.role,
        action: 'agent.action_approved_executed',
        resourceType: 'return',
        resourceId: returnId,
        details: { workflowRunId: run.id },
      });

      return { run, createdReturn: ret, idempotentReplay: false };
    });

    res.json({ success: true, requestId: req.requestId, data: outcome });
  } catch (err) {
    next(err);
  }
});

aiRouter.get('/ai/observability', authenticate, requireRole('admin', 'support_agent'), (req, res) => {
  const logs = store.aiRequestLogs;
  const avgLatencyMs = logs.length
    ? Math.round(logs.reduce((acc, l) => acc + l.latencyMs, 0) / logs.length)
    : 0;
  res.json({
    success: true,
    requestId: req.requestId,
    data: {
      aiEnabled: isAiEnabled(),
      activePromptVersion: aiRuntimeState.activePromptVersion,
      availablePromptVersions: Object.keys(PROMPT_REGISTRY),
      provider: config.ai.provider,
      model: config.ai.modelName,
      dailyBudgetUsd: config.ai.dailyCostBudgetUsd,
      totalCostUsd: metrics.aiTotalCostUsd,
      totalRequests: metrics.aiRequests,
      fallbackCount: metrics.aiFallbacks,
      blockedSecurityCount: metrics.aiBlockedSecurity,
      avgLatencyMs,
      recentLogs: logs.slice(-20).reverse(),
      recentAuditEvents: store.auditEvents.slice(-20).reverse(),
    },
  });
});

aiRouter.post('/ai/admin/config', authenticate, requireRole('admin'), (req, res, next) => {
  try {
    const body = z
      .object({
        enabled: z.boolean().optional(),
        promptVersion: z.string().optional(),
        forceProviderFailure: z.boolean().optional(),
      })
      .parse(req.body);

    if (body.enabled !== undefined) aiRuntimeState.enabledOverride = body.enabled;
    if (body.forceProviderFailure !== undefined) aiRuntimeState.forceProviderFailure = body.forceProviderFailure;
    if (body.promptVersion !== undefined) {
      if (!PROMPT_REGISTRY[body.promptVersion]) {
        throw new AppError(400, 'UNKNOWN_PROMPT_VERSION', 'Prompt version not registered.');
      }
      aiRuntimeState.activePromptVersion = body.promptVersion;
    }

    store.recordAudit({
      correlationId: req.requestId,
      actorId: req.user!.sub,
      actorRole: req.user!.role,
      action: 'ai.config_updated',
      resourceType: 'ai_runtime',
      resourceId: 'global',
      details: body,
    });

    res.json({
      success: true,
      requestId: req.requestId,
      data: {
        aiEnabled: isAiEnabled(),
        activePromptVersion: aiRuntimeState.activePromptVersion,
        forceProviderFailure: Boolean(aiRuntimeState.forceProviderFailure),
      },
    });
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/ai/ingest', authenticate, requireRole('admin'), (req, res, next) => {
  try {
    const body = z
      .object({
        sourceType: z.enum(['product', 'policy', 'order_summary', 'seller_guide', 'faq']),
        sourceId: z.string().min(1),
        tenantId: z.string().default('global'),
        accessScope: z.enum(['public', 'customer_owner', 'seller_owner', 'support_internal', 'admin_only']),
        allowedRoles: z.array(z.enum(['customer', 'seller', 'warehouse_operator', 'support_agent', 'admin'])).min(1),
        content: z.string().min(5),
        isRevoked: z.boolean().default(false),
      })
      .parse(req.body);

    const chunk = store.upsertKnowledgeChunk({
      ...body,
      metadata: {},
    });
    res.status(201).json({ success: true, requestId: req.requestId, data: chunk });
  } catch (err) {
    next(err);
  }
});
