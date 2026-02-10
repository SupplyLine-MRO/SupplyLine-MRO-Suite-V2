# AI Agents Implementation Plan — SupplyLine MRO Suite V2

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Architecture Overview](#2-architecture-overview)
3. [New Dependencies](#3-new-dependencies)
4. [Database Schema Additions](#4-database-schema-additions)
5. [Background Job System](#5-background-job-system)
6. [Agent Runtime Engine](#6-agent-runtime-engine)
7. [Agent Tool System](#7-agent-tool-system)
8. [MRO-Specific Agent Definitions](#8-mro-specific-agent-definitions)
9. [Error Handling, Recovery & Resilience](#9-error-handling-recovery--resilience)
10. [API Endpoints](#10-api-endpoints)
11. [Security Considerations](#11-security-considerations)
12. [File Structure](#12-file-structure)
13. [Implementation Phases](#13-implementation-phases)

---

## 1. Executive Summary

This plan adds an **AI agent system** to the SupplyLine MRO Suite that can autonomously execute multi-step MRO tasks (inventory management, procurement, work order handling, predictive maintenance) on behalf of users. Agents run as **background jobs** with full crash recovery, checkpointing, and human-in-the-loop approval gates.

### Key Design Principles

- **Durable execution**: Every agent step is checkpointed to the database so work survives process restarts, crashes, and deployments.
- **Tool-based architecture**: Agents don't have raw database access. They invoke typed, audited *tools* that enforce the same RBAC and validation the REST API does.
- **Human-in-the-loop**: High-impact actions (approving POs, reassigning work orders) pause the agent and wait for user approval before proceeding.
- **Provider-agnostic LLM layer**: The LLM adapter is swappable (OpenAI, Anthropic, local models) so you aren't locked to one vendor.
- **Observable**: Every tool call, LLM interaction, and state transition is logged and visible through both the API and audit log.

---

## 2. Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                        Express API                          │
│  POST /api/v2/agents/runs  (start agent)                    │
│  GET  /api/v2/agents/runs/:id  (check status)               │
│  POST /api/v2/agents/runs/:id/approve  (human approval)     │
│  POST /api/v2/agents/runs/:id/cancel                        │
└──────────┬──────────────────────────────────────────────────┘
           │  enqueue
           ▼
┌──────────────────────┐     ┌──────────────────────────────┐
│   BullMQ Job Queue   │────▶│      Agent Worker Process    │
│   (Redis-backed)     │     │                              │
│                      │     │  ┌────────────────────────┐  │
│  • agent.run         │     │  │   Agent Runtime Engine  │  │
│  • agent.step        │     │  │                        │  │
│  • agent.resume      │     │  │  1. Load checkpoint    │  │
│  • agent.schedule    │     │  │  2. Build LLM prompt   │  │
│                      │     │  │  3. Call LLM           │  │
│                      │     │  │  4. Execute tools      │  │
│                      │     │  │  5. Save checkpoint    │  │
│                      │     │  │  6. Loop or finish     │  │
│                      │     │  └────────┬───────────────┘  │
└──────────────────────┘     │           │                  │
                             │           ▼                  │
                             │  ┌────────────────────────┐  │
                             │  │     Tool Registry       │  │
                             │  │                        │  │
                             │  │  • inventory.*         │  │
                             │  │  • procurement.*       │  │
                             │  │  • workorder.*         │  │
                             │  │  • equipment.*         │  │
                             │  │  • analytics.*         │  │
                             │  │  • notification.*      │  │
                             │  └────────┬───────────────┘  │
                             │           │                  │
                             └───────────┼──────────────────┘
                                         │
                    ┌────────────────────┼────────────────────┐
                    │                    │                    │
                    ▼                    ▼                    ▼
             ┌────────────┐      ┌────────────┐      ┌────────────┐
             │ PostgreSQL │      │   Redis     │      │  LLM API   │
             │ (state,    │      │ (queues,    │      │ (OpenAI /  │
             │  audit)    │      │  cache)     │      │  Anthropic)│
             └────────────┘      └────────────┘      └────────────┘
```

### How it works — step by step

1. A user (or a cron schedule) triggers an agent run via the API.
2. The API creates an `AgentRun` row in Postgres (status: `queued`) and enqueues a BullMQ job.
3. The **worker process** picks up the job, loads the agent definition (system prompt + available tools), and enters the **agent loop**.
4. Each iteration: the runtime sends the conversation history to the LLM, the LLM responds with either a final answer or a tool call, the runtime executes the tool, appends the result, and **checkpoints** the full state to Postgres.
5. If the LLM requests a tool flagged `requiresApproval`, the run pauses (status: `awaiting_approval`). A notification is sent to the user. The run resumes only when the user hits the `/approve` endpoint.
6. When the agent finishes (or hits the step limit), the run is marked `completed` or `failed` with a summary.

---

## 3. New Dependencies

```jsonc
// additions to package.json "dependencies"
{
  "bullmq": "^5.12.0",        // Durable job queue (uses existing Redis)
  "openai": "^4.60.0",        // OpenAI-compatible LLM client (works with Anthropic via proxy too)
  "@anthropic-ai/sdk": "^0.30.0",  // Native Anthropic SDK
  "node-cron": "^3.0.3",      // Cron scheduling for recurring agent runs
  "eventemitter3": "^5.0.1"   // Typed event emitter for agent events
}

// additions to "devDependencies"
{
  "@types/node-cron": "^3.0.11"
}
```

**Why BullMQ?** The application already uses Redis. BullMQ gives us durable, retryable, rate-limited job queues with zero additional infrastructure. It supports delayed jobs, repeatable jobs (cron), job prioritization, and dead letter queues — all requirements for a resilient agent system.

---

## 4. Database Schema Additions

```prisma
// Add to prisma/schema.prisma

model AgentDefinition {
  id            String   @id @default(uuid())
  name          String   @unique                 // e.g., "inventory-reorder-agent"
  displayName   String   @map("display_name")    // e.g., "Inventory Reorder Agent"
  description   String
  systemPrompt  String   @map("system_prompt")   // The agent's system instructions
  tools         String[] @default([])            // Tool names this agent can use
  maxSteps      Int      @default(20) @map("max_steps")
  isActive      Boolean  @default(true) @map("is_active")
  allowedRoles  String[] @default(["admin", "manager"]) @map("allowed_roles")
  config        String?  // JSON: model, temperature, scheduling, etc.
  createdAt     DateTime @default(now()) @map("created_at")
  updatedAt     DateTime @updatedAt @map("updated_at")

  runs AgentRun[]

  @@map("agent_definitions")
}

model AgentRun {
  id                String    @id @default(uuid())
  agentDefinitionId String    @map("agent_definition_id")
  triggeredById     String    @map("triggered_by_id")
  status            String    @default("queued")
  // Statuses: queued, running, awaiting_approval, completed, failed, cancelled, timed_out

  // Input / Output
  userMessage       String    @map("user_message")         // The user's request
  result            String?                                 // Final agent output
  errorMessage      String?   @map("error_message")        // Error details if failed

  // Execution tracking
  currentStep       Int       @default(0) @map("current_step")
  maxSteps          Int       @map("max_steps")
  totalTokensUsed   Int       @default(0) @map("total_tokens_used")
  totalToolCalls    Int       @default(0) @map("total_tool_calls")

  // Timing
  startedAt         DateTime? @map("started_at")
  completedAt       DateTime? @map("completed_at")
  timeoutAt         DateTime? @map("timeout_at")           // Hard deadline

  // Recovery
  retryCount        Int       @default(0) @map("retry_count")
  lastCheckpointAt  DateTime? @map("last_checkpoint_at")

  createdAt         DateTime  @default(now()) @map("created_at")
  updatedAt         DateTime  @updatedAt @map("updated_at")

  // Relations
  agentDefinition AgentDefinition @relation(fields: [agentDefinitionId], references: [id])
  triggeredBy     User            @relation(fields: [triggeredById], references: [id])
  steps           AgentStep[]
  approvals       AgentApproval[]

  @@index([status])
  @@index([agentDefinitionId])
  @@index([triggeredById])
  @@index([createdAt])
  @@map("agent_runs")
}

model AgentStep {
  id          String   @id @default(uuid())
  agentRunId  String   @map("agent_run_id")
  stepNumber  Int      @map("step_number")

  // What happened in this step
  role        String   // "assistant" | "tool_result" | "user" | "system"
  content     String?  // LLM text response or user message
  toolName    String?  @map("tool_name")        // Which tool was called
  toolInput   String?  @map("tool_input")       // JSON: arguments passed to tool
  toolOutput  String?  @map("tool_output")      // JSON: tool return value
  toolError   String?  @map("tool_error")       // Error message if tool failed

  // Metadata
  tokensUsed  Int      @default(0) @map("tokens_used")
  durationMs  Int      @default(0) @map("duration_ms")

  createdAt   DateTime @default(now()) @map("created_at")

  // Relations
  agentRun AgentRun @relation(fields: [agentRunId], references: [id], onDelete: Cascade)

  @@index([agentRunId, stepNumber])
  @@map("agent_steps")
}

model AgentApproval {
  id           String    @id @default(uuid())
  agentRunId   String    @map("agent_run_id")
  toolName     String    @map("tool_name")       // Tool that needs approval
  toolInput    String    @map("tool_input")       // JSON: proposed arguments
  reason       String                             // Why approval is needed
  decision     String?                            // "approved" | "rejected" | "modified"
  decidedById  String?   @map("decided_by_id")
  modifiedInput String?  @map("modified_input")   // JSON: if user changed the args
  decidedAt    DateTime? @map("decided_at")
  expiresAt    DateTime  @map("expires_at")       // Auto-reject after this time
  createdAt    DateTime  @default(now()) @map("created_at")

  // Relations
  agentRun AgentRun @relation(fields: [agentRunId], references: [id], onDelete: Cascade)

  @@index([agentRunId])
  @@index([decision])
  @@map("agent_approvals")
}

model AgentSchedule {
  id                  String    @id @default(uuid())
  agentDefinitionId   String    @map("agent_definition_id")
  createdById         String    @map("created_by_id")
  cronExpression      String    @map("cron_expression")   // e.g., "0 6 * * *" (daily 6AM)
  defaultMessage      String    @map("default_message")   // Default user message for scheduled runs
  isActive            Boolean   @default(true) @map("is_active")
  lastRunAt           DateTime? @map("last_run_at")
  nextRunAt           DateTime? @map("next_run_at")
  createdAt           DateTime  @default(now()) @map("created_at")
  updatedAt           DateTime  @updatedAt @map("updated_at")

  @@index([isActive, nextRunAt])
  @@map("agent_schedules")
}
```

Also add to the `User` model:

```prisma
// Add to User model relations
agentRuns AgentRun[]
```

---

## 5. Background Job System

### 5.1 Queue Architecture

```
src/agents/queues/
├── agent.queue.ts        # Queue definition and job producers
├── agent.worker.ts       # Worker that processes agent jobs
└── scheduler.worker.ts   # Worker that processes cron schedules
```

### 5.2 Job Types

| Job Name | Purpose | Retry Policy |
|----------|---------|-------------|
| `agent.run` | Execute a full agent run from scratch | 3 retries, exponential backoff (30s, 2min, 10min) |
| `agent.resume` | Resume a paused/crashed run from checkpoint | 3 retries, exponential backoff |
| `agent.step` | Execute a single agent step (used after approval) | 2 retries, 30s backoff |
| `agent.cleanup` | Clean up stale/timed-out runs | 1 retry |
| `agent.schedule.tick` | Repeatable job that checks cron schedules | No retry (next tick handles it) |

### 5.3 Queue Configuration

```typescript
// src/agents/queues/agent.queue.ts

import { Queue, QueueEvents } from 'bullmq';
import { redisConnection } from '../../config/redis';

export const agentQueue = new Queue('agent', {
  connection: redisConnection,
  defaultJobOptions: {
    removeOnComplete: { age: 7 * 24 * 3600 },   // Keep completed jobs 7 days
    removeOnFail: { age: 30 * 24 * 3600 },       // Keep failed jobs 30 days
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 30_000,  // 30s initial
    },
  },
});

// Producer functions
export async function enqueueAgentRun(runId: string, priority?: number) {
  return agentQueue.add('agent.run', { runId }, {
    priority: priority ?? 10,
    jobId: `run:${runId}`,  // Prevents duplicate jobs for the same run
  });
}

export async function enqueueAgentResume(runId: string) {
  return agentQueue.add('agent.resume', { runId }, {
    jobId: `resume:${runId}:${Date.now()}`,
  });
}

export async function enqueueAgentStep(runId: string) {
  return agentQueue.add('agent.step', { runId }, {
    priority: 5,  // Higher priority than new runs
  });
}
```

### 5.4 Worker Process

```typescript
// src/agents/queues/agent.worker.ts

import { Worker, Job } from 'bullmq';
import { redisConnection } from '../../config/redis';
import { AgentRuntime } from '../runtime/agent-runtime';
import { logger } from '../../utils/logger';

const worker = new Worker('agent', async (job: Job) => {
  const { runId } = job.data;
  const runtime = new AgentRuntime(runId);

  switch (job.name) {
    case 'agent.run':
      await runtime.execute();
      break;
    case 'agent.resume':
      await runtime.resume();
      break;
    case 'agent.step':
      await runtime.executeNextStep();
      break;
    case 'agent.cleanup':
      await runtime.cleanup();
      break;
  }
}, {
  connection: redisConnection,
  concurrency: 3,            // Max 3 agents running simultaneously
  limiter: {
    max: 10,                 // Max 10 jobs per minute (LLM rate limiting)
    duration: 60_000,
  },
  stalledInterval: 60_000,   // Check for stalled jobs every 60s
  lockDuration: 300_000,     // Lock job for 5 minutes (agent steps can be slow)
});

worker.on('failed', (job, err) => {
  logger.error('Agent job failed', {
    jobId: job?.id,
    runId: job?.data.runId,
    error: err.message,
    attempt: job?.attemptsMade,
  });
});

worker.on('stalled', (jobId) => {
  logger.warn('Agent job stalled — will be retried', { jobId });
});

export { worker as agentWorker };
```

### 5.5 Startup Integration

```typescript
// Added to src/server.ts startup sequence
import { agentWorker } from './agents/queues/agent.worker';
import { schedulerWorker } from './agents/queues/scheduler.worker';

// In graceful shutdown handler, add:
await agentWorker.close();
await schedulerWorker.close();
await agentQueue.close();
```

---

## 6. Agent Runtime Engine

The runtime is the core loop that orchestrates LLM calls, tool execution, and state management.

### 6.1 Core Loop

```
src/agents/runtime/
├── agent-runtime.ts       # Main orchestration loop
├── llm-adapter.ts         # Provider-agnostic LLM interface
├── checkpoint.ts          # State serialization/deserialization
└── conversation.ts        # Message history management
```

### 6.2 Runtime Implementation

```typescript
// src/agents/runtime/agent-runtime.ts  (simplified)

export class AgentRuntime {
  private runId: string;
  private run: AgentRun;
  private definition: AgentDefinition;
  private conversation: ConversationManager;
  private llm: LLMAdapter;
  private toolRegistry: ToolRegistry;

  constructor(runId: string) { this.runId = runId; }

  async execute(): Promise<void> {
    // 1. Load run + definition from DB
    this.run = await this.loadRun();
    this.definition = await this.loadDefinition();

    // 2. Initialize components
    this.llm = LLMAdapterFactory.create(this.definition.config);
    this.toolRegistry = new ToolRegistry(this.definition.tools, this.run.triggeredById);
    this.conversation = new ConversationManager(this.definition.systemPrompt);

    // 3. Add user message
    this.conversation.addUser(this.run.userMessage);

    // 4. Update status
    await this.updateRunStatus('running');

    // 5. Enter agent loop
    await this.loop();
  }

  async resume(): Promise<void> {
    // 1. Load run + definition
    this.run = await this.loadRun();
    this.definition = await this.loadDefinition();

    // 2. Restore conversation from checkpointed steps
    this.conversation = await this.restoreConversation();

    // 3. Resume loop
    await this.updateRunStatus('running');
    await this.loop();
  }

  private async loop(): Promise<void> {
    while (this.run.currentStep < this.run.maxSteps) {
      // 1. Call LLM with full conversation + tool definitions
      const response = await this.llm.chat({
        messages: this.conversation.getMessages(),
        tools: this.toolRegistry.getToolDefinitions(),
      });

      // 2. Record token usage
      this.run.totalTokensUsed += response.usage.totalTokens;
      this.run.currentStep += 1;

      // 3. If LLM returned a text response (no tool call) → agent is done
      if (response.type === 'text') {
        await this.saveStep('assistant', response.content);
        await this.complete(response.content);
        return;
      }

      // 4. If LLM wants to call a tool
      if (response.type === 'tool_call') {
        const { toolName, toolInput } = response;

        // 4a. Check if tool requires approval
        if (this.toolRegistry.requiresApproval(toolName)) {
          await this.saveStep('assistant', null, toolName, toolInput);
          await this.requestApproval(toolName, toolInput);
          return; // Pauses execution — resumed via /approve endpoint
        }

        // 4b. Execute tool
        const startMs = Date.now();
        const toolResult = await this.executeTool(toolName, toolInput);
        const durationMs = Date.now() - startMs;

        // 4c. Record step
        await this.saveStep('tool_result', null, toolName, toolInput, toolResult, durationMs);

        // 4d. Add to conversation
        this.conversation.addAssistantToolCall(toolName, toolInput);
        this.conversation.addToolResult(toolName, toolResult);

        // 4e. Checkpoint
        await this.checkpoint();
      }
    }

    // Hit step limit
    await this.fail('Reached maximum step limit');
  }

  private async executeTool(toolName: string, toolInput: unknown): Promise<ToolResult> {
    try {
      const result = await this.toolRegistry.execute(toolName, toolInput);
      this.run.totalToolCalls += 1;
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}
```

### 6.3 LLM Adapter Interface

```typescript
// src/agents/runtime/llm-adapter.ts

export interface LLMAdapter {
  chat(request: ChatRequest): Promise<ChatResponse>;
}

export interface ChatRequest {
  messages: Message[];
  tools: ToolDefinition[];
  temperature?: number;
  maxTokens?: number;
}

export interface ChatResponse {
  type: 'text' | 'tool_call';
  content?: string;        // Present when type = 'text'
  toolName?: string;       // Present when type = 'tool_call'
  toolInput?: unknown;     // Present when type = 'tool_call'
  usage: { promptTokens: number; completionTokens: number; totalTokens: number; };
}

// Implementations
export class OpenAIAdapter implements LLMAdapter { /* ... */ }
export class AnthropicAdapter implements LLMAdapter { /* ... */ }
```

### 6.4 Checkpoint System

```typescript
// src/agents/runtime/checkpoint.ts

export class CheckpointManager {
  /**
   * Saves the current state of an agent run to the database.
   * Called after every tool execution so the run can be resumed
   * from this exact point if the process crashes.
   */
  async save(runId: string, state: CheckpointState): Promise<void> {
    await prisma.agentRun.update({
      where: { id: runId },
      data: {
        currentStep: state.currentStep,
        totalTokensUsed: state.totalTokensUsed,
        totalToolCalls: state.totalToolCalls,
        lastCheckpointAt: new Date(),
      },
    });
  }

  /**
   * Restores conversation history from saved AgentSteps.
   * Rebuilds the exact conversation state the LLM needs.
   */
  async restore(runId: string): Promise<Message[]> {
    const steps = await prisma.agentStep.findMany({
      where: { agentRunId: runId },
      orderBy: { stepNumber: 'asc' },
    });
    return steps.map(stepToMessage);
  }
}
```

---

## 7. Agent Tool System

Tools are the functions the AI agent can call. Each tool has a typed schema, execution logic, and metadata about whether it requires approval.

### 7.1 Tool Interface

```typescript
// src/agents/tools/tool.interface.ts

export interface AgentTool<TInput = unknown, TOutput = unknown> {
  name: string;                          // Unique identifier: "inventory.check_stock"
  description: string;                   // Shown to LLM so it knows when to use this tool
  category: ToolCategory;                // "inventory" | "procurement" | "workorder" | "equipment" | "analytics" | "notification"
  inputSchema: ZodSchema<TInput>;        // Zod schema for input validation
  requiresApproval: boolean;             // If true, agent pauses for human review
  requiredRole: UserRole;                // Minimum role needed to execute
  execute(input: TInput, context: ToolContext): Promise<TOutput>;
}

export interface ToolContext {
  userId: string;       // The user who triggered the agent run
  userRole: UserRole;   // Their role for RBAC checks
  runId: string;        // Current agent run ID
}
```

### 7.2 Tool Registry

```typescript
// src/agents/tools/tool-registry.ts

export class ToolRegistry {
  private tools: Map<string, AgentTool> = new Map();

  register(tool: AgentTool): void {
    this.tools.set(tool.name, tool);
  }

  /** Returns only the tools this agent definition is allowed to use */
  getToolDefinitions(allowedTools: string[]): ToolDefinition[] {
    return allowedTools
      .map(name => this.tools.get(name))
      .filter(Boolean)
      .map(tool => ({
        name: tool.name,
        description: tool.description,
        parameters: zodToJsonSchema(tool.inputSchema),
      }));
  }

  async execute(name: string, input: unknown, context: ToolContext): Promise<unknown> {
    const tool = this.tools.get(name);
    if (!tool) throw new Error(`Unknown tool: ${name}`);

    // Validate input
    const validatedInput = tool.inputSchema.parse(input);

    // RBAC check
    if (!hasRequiredRole(context.userRole, tool.requiredRole)) {
      throw new Error(`Insufficient permissions for tool: ${name}`);
    }

    // Execute with audit logging
    const result = await tool.execute(validatedInput, context);
    await auditService.log(context.userId, 'agent_tool_call', 'agent_runs', context.runId, {
      tool: name,
      input: validatedInput,
      success: true,
    });

    return result;
  }
}
```

### 7.3 Complete Tool Catalog

Below is every tool the agents should have access to, organized by domain.

---

#### INVENTORY TOOLS

| Tool Name | Description | Requires Approval | Min Role |
|-----------|-------------|:-:|----------|
| `inventory.search_parts` | Search parts by name, category, manufacturer, or part number | No | viewer |
| `inventory.get_part_details` | Get full details for a specific part including stock level and location | No | viewer |
| `inventory.check_stock_levels` | Check current stock vs reorder point for one or many parts | No | viewer |
| `inventory.get_low_stock_parts` | List all parts below their reorder point | No | viewer |
| `inventory.update_quantity` | Adjust quantity on hand for a part (e.g., after receiving goods) | **Yes** | manager |
| `inventory.bulk_stock_report` | Generate a stock report across categories with totals and valuation | No | viewer |
| `inventory.get_usage_history` | Get historical usage rate for a part based on work order consumption | No | viewer |
| `inventory.suggest_reorder_quantities` | Calculate optimal reorder quantity based on usage rate and lead time | No | viewer |

```typescript
// Example: inventory.check_stock_levels
{
  name: 'inventory.check_stock_levels',
  description: 'Check current stock levels for parts. Returns quantity on hand, reorder point, and whether reorder is needed. Accepts an optional category filter or a list of part IDs.',
  category: 'inventory',
  requiresApproval: false,
  requiredRole: 'viewer',
  inputSchema: z.object({
    partIds: z.array(z.string().uuid()).optional(),
    category: z.string().optional(),
    onlyBelowReorderPoint: z.boolean().default(false),
  }),
  async execute(input, context) {
    const where: any = { isActive: true };
    if (input.partIds) where.id = { in: input.partIds };
    if (input.category) where.category = input.category;
    if (input.onlyBelowReorderPoint) {
      where.quantityOnHand = { lt: prisma.raw('reorder_point') };
    }
    const parts = await prisma.part.findMany({ where, select: {
      id: true, partNumber: true, name: true, category: true,
      quantityOnHand: true, reorderPoint: true, reorderQuantity: true, location: true,
    }});
    return parts.map(p => ({
      ...p,
      needsReorder: p.quantityOnHand <= p.reorderPoint,
      shortfall: Math.max(0, p.reorderPoint - p.quantityOnHand),
    }));
  },
}
```

---

#### PROCUREMENT TOOLS

| Tool Name | Description | Requires Approval | Min Role |
|-----------|-------------|:-:|----------|
| `procurement.search_suppliers` | Search suppliers by name, rating, or active status | No | viewer |
| `procurement.get_supplier_details` | Get full supplier profile including order history summary | No | viewer |
| `procurement.get_supplier_parts` | List which parts a supplier has provided via past POs | No | viewer |
| `procurement.create_purchase_order` | Create a new draft PO with line items for a supplier | **Yes** | manager |
| `procurement.add_po_line_item` | Add a line item to an existing draft PO | **Yes** | manager |
| `procurement.submit_purchase_order` | Change PO status from draft to submitted | **Yes** | manager |
| `procurement.get_purchase_orders` | List POs with filters (status, supplier, date range) | No | viewer |
| `procurement.get_po_details` | Get full PO details including line items and status history | No | viewer |
| `procurement.suggest_best_supplier` | Recommend the best supplier for a part based on rating, price history, and lead time | No | viewer |

```typescript
// Example: procurement.create_purchase_order
{
  name: 'procurement.create_purchase_order',
  description: 'Create a new purchase order in draft status. Requires a supplier ID and at least one line item with part ID, quantity, and unit price. The PO will be created in draft status and will need to be submitted separately.',
  category: 'procurement',
  requiresApproval: true,  // Human must approve before PO is created
  requiredRole: 'manager',
  inputSchema: z.object({
    supplierId: z.string().uuid(),
    notes: z.string().optional(),
    items: z.array(z.object({
      partId: z.string().uuid(),
      quantity: z.number().int().positive(),
      unitPrice: z.number().positive(),
    })).min(1),
  }),
  async execute(input, context) {
    const orderNumber = await generateOrderNumber();
    const totalAmount = input.items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);

    const po = await prisma.purchaseOrder.create({
      data: {
        orderNumber,
        supplierId: input.supplierId,
        createdById: context.userId,
        status: 'draft',
        totalAmount,
        notes: input.notes,
        items: {
          create: input.items.map(item => ({
            partId: item.partId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: item.quantity * item.unitPrice,
          })),
        },
      },
      include: { items: true, supplier: true },
    });

    return { purchaseOrderId: po.id, orderNumber: po.orderNumber, totalAmount, itemCount: po.items.length };
  },
}
```

---

#### WORK ORDER TOOLS

| Tool Name | Description | Requires Approval | Min Role |
|-----------|-------------|:-:|----------|
| `workorder.search` | Search work orders by status, priority, assignee, equipment, or date range | No | viewer |
| `workorder.get_details` | Get full work order details including assigned parts and equipment | No | viewer |
| `workorder.create` | Create a new work order with title, description, priority, assignee, and equipment | **Yes** | manager |
| `workorder.update_status` | Change work order status (e.g., open → in_progress → completed) | **Yes** | technician |
| `workorder.assign_parts` | Attach parts to a work order (deducts from inventory) | **Yes** | manager |
| `workorder.reassign` | Reassign a work order to a different technician | **Yes** | manager |
| `workorder.get_overdue` | List work orders past their due date | No | viewer |
| `workorder.suggest_priority` | Suggest priority level based on equipment criticality and historical data | No | viewer |
| `workorder.get_technician_workload` | Get current workload for each technician (open/in-progress counts) | No | viewer |

---

#### EQUIPMENT TOOLS

| Tool Name | Description | Requires Approval | Min Role |
|-----------|-------------|:-:|----------|
| `equipment.search` | Search equipment by name, location, status, or asset tag | No | viewer |
| `equipment.get_details` | Get full equipment details including maintenance history (work orders) | No | viewer |
| `equipment.get_warranty_status` | Check warranty expiration for equipment, flag items expiring soon | No | viewer |
| `equipment.update_status` | Change equipment status (operational, maintenance, out_of_service, retired) | **Yes** | manager |
| `equipment.get_maintenance_history` | Get chronological list of all work orders for a piece of equipment | No | viewer |
| `equipment.get_failing_equipment` | List equipment with frequent recent work orders (potential reliability issues) | No | viewer |

---

#### ANALYTICS TOOLS

| Tool Name | Description | Requires Approval | Min Role |
|-----------|-------------|:-:|----------|
| `analytics.inventory_valuation` | Calculate total inventory value by category | No | manager |
| `analytics.spending_by_supplier` | Summarize PO spending per supplier over a date range | No | manager |
| `analytics.spending_by_category` | Summarize spending grouped by part category | No | manager |
| `analytics.work_order_metrics` | Get work order KPIs: avg completion time, on-time %, by priority | No | manager |
| `analytics.parts_consumption_rate` | Calculate how fast parts are being consumed (per week/month) | No | viewer |
| `analytics.equipment_downtime` | Calculate downtime per equipment based on maintenance work orders | No | manager |
| `analytics.cost_per_equipment` | Calculate total maintenance cost per piece of equipment | No | manager |

---

#### NOTIFICATION TOOLS

| Tool Name | Description | Requires Approval | Min Role |
|-----------|-------------|:-:|----------|
| `notification.send_alert` | Send an in-app notification/alert to a user or role group | No | manager |
| `notification.send_summary_email` | Queue an email summary (e.g., daily low-stock report) | **Yes** | manager |

---

#### UTILITY TOOLS

| Tool Name | Description | Requires Approval | Min Role |
|-----------|-------------|:-:|----------|
| `util.get_current_user` | Get profile info for the user who triggered this agent run | No | viewer |
| `util.get_users_by_role` | List active users filtered by role | No | manager |
| `util.get_current_datetime` | Get current date/time (agents don't inherently know the time) | No | viewer |
| `util.format_currency` | Format a number as currency (for display in reports) | No | viewer |

---

**Total: 39 tools** across 6 categories.

---

## 8. MRO-Specific Agent Definitions

These are the pre-built agents to seed into `AgentDefinition`.

### 8.1 Inventory Reorder Agent

```
Name:         inventory-reorder-agent
Display Name: Inventory Reorder Agent
Trigger:      Scheduled (daily at 6:00 AM) or manual
Tools:        inventory.*, procurement.create_purchase_order, procurement.suggest_best_supplier,
              procurement.search_suppliers, analytics.parts_consumption_rate, notification.send_alert
Purpose:      Scans all parts, identifies items below reorder point, calculates optimal order
              quantities based on consumption rate, selects the best supplier, and creates
              draft purchase orders for review.
Max Steps:    30
Approval Gates: PO creation
```

**System Prompt Summary:**
> You are the Inventory Reorder Agent for a maintenance supply chain system. Your job is to proactively identify parts that are below their reorder point, calculate how much to order based on recent consumption rates, find the best-rated supplier for each part, and create draft purchase orders. Group items by supplier to minimize PO count. Always explain your reasoning.

### 8.2 Work Order Assistant

```
Name:         work-order-assistant
Display Name: Work Order Assistant
Trigger:      Manual (user describes a maintenance issue)
Tools:        workorder.*, equipment.*, inventory.check_stock_levels, inventory.search_parts,
              util.get_users_by_role, util.get_current_datetime
Purpose:      Helps users create well-structured work orders. Identifies the right equipment,
              suggests priority based on equipment status and history, finds an available
              technician, and ensures required parts are in stock.
Max Steps:    20
Approval Gates: Work order creation, part assignment
```

**System Prompt Summary:**
> You are the Work Order Assistant. When a user describes a maintenance issue, help them create a complete work order. Ask clarifying questions if the issue is vague. Look up the equipment involved, check its maintenance history for patterns, suggest an appropriate priority level, find a technician with capacity, verify required parts are in stock, and create the work order.

### 8.3 Procurement Optimization Agent

```
Name:         procurement-optimizer
Display Name: Procurement Optimization Agent
Trigger:      Manual or scheduled (weekly)
Tools:        procurement.*, analytics.spending_by_supplier, analytics.spending_by_category,
              inventory.get_usage_history, notification.send_summary_email
Purpose:      Analyzes procurement spending, identifies cost-saving opportunities, flags
              suppliers with declining ratings, and recommends consolidation of orders.
Max Steps:    25
Approval Gates: Email sending
```

### 8.4 Predictive Maintenance Agent

```
Name:         predictive-maintenance-agent
Display Name: Predictive Maintenance Agent
Trigger:      Scheduled (weekly) or manual
Tools:        equipment.*, workorder.search, workorder.create, analytics.equipment_downtime,
              analytics.cost_per_equipment, inventory.check_stock_levels, notification.send_alert
Purpose:      Analyzes equipment maintenance history to identify machines that may be at risk
              of failure (high frequency of recent work orders, increasing downtime). Creates
              preventive work orders before failures occur.
Max Steps:    30
Approval Gates: Work order creation
```

### 8.5 Daily Operations Summary Agent

```
Name:         daily-ops-summary
Display Name: Daily Operations Summary Agent
Trigger:      Scheduled (daily at 7:00 AM)
Tools:        analytics.*, workorder.get_overdue, inventory.get_low_stock_parts,
              equipment.get_warranty_status, notification.send_alert
Purpose:      Generates a daily summary of MRO operations: overdue work orders, low-stock
              alerts, expiring warranties, spending trends, and technician utilization.
Max Steps:    15
Approval Gates: None (read-only analysis)
```

---

## 9. Error Handling, Recovery & Resilience

### 9.1 Failure Modes and Mitigations

| Failure Mode | Detection | Mitigation |
|---|---|---|
| **Process crash mid-step** | BullMQ stalled job detection (60s interval) | Job is retried from last checkpoint. `AgentStep` records provide exact conversation history to rebuild. |
| **LLM API timeout** | HTTP timeout (30s) + BullMQ job timeout | Retry with exponential backoff. After 3 failures, mark run as `failed` with error message. |
| **LLM API rate limit** | 429 status code | BullMQ rate limiter (10 jobs/min). Worker-level retry with `Retry-After` header. |
| **LLM returns invalid tool call** | Zod validation on tool input | Feed validation error back to LLM as a tool error message so it can self-correct. Count as a step. |
| **Tool execution error** | try/catch in tool executor | Error is returned to LLM as a tool result with `success: false`. Agent can retry or choose a different approach. |
| **Database unavailable** | Prisma connection error | Worker catches error, BullMQ retries the job. Checkpoint ensures no duplicate side effects. |
| **Redis unavailable** | ioredis connection error | Workers stop processing. BullMQ reconnects automatically. Jobs are durable on disk (Redis AOF). |
| **Agent infinite loop** | `maxSteps` limit per run | Run is stopped and marked `timed_out` with a summary of what was accomplished. |
| **Agent exceeds time budget** | `timeoutAt` field on AgentRun | Cleanup job checks for expired runs every 5 minutes and cancels them. |
| **Human approval timeout** | `expiresAt` on AgentApproval | If no approval within expiry window (default 24h), the approval is auto-rejected and the agent run fails gracefully. |
| **Deployment / rolling restart** | SIGTERM handler | Graceful shutdown: worker stops taking new jobs, waits for current job to finish step + checkpoint, then exits. BullMQ picks up remaining jobs on the new instance. |

### 9.2 Idempotency

Tools that mutate state (create POs, update quantities) must be designed for safe retry:

- **PO creation**: Uses `jobId`-based deduplication in BullMQ. The tool checks if a PO with the same parameters already exists before creating.
- **Quantity updates**: Use relative adjustments (`increment`/`decrement` in Prisma) inside a transaction with optimistic concurrency (check `updatedAt`).
- **Status changes**: Check current status before transitioning. If the status is already the target, return success without modification.

### 9.3 Circuit Breaker for LLM Calls

```typescript
// src/agents/runtime/circuit-breaker.ts

export class LLMCircuitBreaker {
  private failures = 0;
  private lastFailure: Date | null = null;
  private state: 'closed' | 'open' | 'half-open' = 'closed';

  private readonly failureThreshold = 5;
  private readonly recoveryTimeMs = 60_000;   // 1 minute

  async call<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === 'open') {
      if (Date.now() - this.lastFailure!.getTime() > this.recoveryTimeMs) {
        this.state = 'half-open';
      } else {
        throw new CircuitBreakerOpenError('LLM circuit breaker is open');
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess() {
    this.failures = 0;
    this.state = 'closed';
  }

  private onFailure() {
    this.failures++;
    this.lastFailure = new Date();
    if (this.failures >= this.failureThreshold) {
      this.state = 'open';
    }
  }
}
```

### 9.4 Dead Letter Queue

Jobs that fail all retries are moved to a dead letter queue for manual inspection:

```typescript
const agentQueue = new Queue('agent', {
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 30_000 },
    // After all retries exhausted, BullMQ keeps the job in 'failed' state
    // Our cleanup worker scans failed jobs and creates incident records
  },
});
```

### 9.5 Graceful Shutdown Sequence

```
1. Receive SIGTERM
2. Stop accepting new HTTP requests (Express server.close())
3. Stop BullMQ workers from picking up new jobs (worker.close())
4. Wait for in-progress agent step to complete + checkpoint (up to 30s)
5. Close Redis connections
6. Close Prisma connection
7. Exit process
```

---

## 10. API Endpoints

### Agent Runs

```
POST   /api/v2/agents/runs
  Body: { agentName: string, message: string }
  Auth: JWT (role must be in agent's allowedRoles)
  Response: 201 { runId, status: "queued" }

GET    /api/v2/agents/runs
  Query: ?status=running&page=1&limit=20
  Auth: JWT (admin sees all, others see own runs)
  Response: 200 PaginatedResponse<AgentRunSummary>

GET    /api/v2/agents/runs/:id
  Auth: JWT (owner or admin)
  Response: 200 { run details + steps[] }

POST   /api/v2/agents/runs/:id/cancel
  Auth: JWT (owner or admin)
  Response: 200 { status: "cancelled" }

DELETE /api/v2/agents/runs/:id
  Auth: JWT (admin only, soft delete)
  Response: 204
```

### Approvals

```
GET    /api/v2/agents/approvals
  Query: ?decision=pending
  Auth: JWT (admin/manager)
  Response: 200 PaginatedResponse<AgentApproval>

POST   /api/v2/agents/runs/:id/approve
  Body: { approvalId: string, decision: "approved" | "rejected", modifiedInput?: object }
  Auth: JWT (admin/manager)
  Response: 200 { status: "running" }  // Agent resumes
```

### Agent Definitions (Admin)

```
GET    /api/v2/agents/definitions
  Auth: JWT (any authenticated)
  Response: 200 AgentDefinition[]

GET    /api/v2/agents/definitions/:id
  Auth: JWT (any authenticated)
  Response: 200 AgentDefinition

POST   /api/v2/agents/definitions
  Auth: JWT (admin only)
  Response: 201 AgentDefinition

PATCH  /api/v2/agents/definitions/:id
  Auth: JWT (admin only)
  Response: 200 AgentDefinition
```

### Schedules (Admin)

```
GET    /api/v2/agents/schedules
  Auth: JWT (admin/manager)
  Response: 200 AgentSchedule[]

POST   /api/v2/agents/schedules
  Body: { agentDefinitionId, cronExpression, defaultMessage }
  Auth: JWT (admin)
  Response: 201 AgentSchedule

PATCH  /api/v2/agents/schedules/:id
  Auth: JWT (admin)
  Response: 200 AgentSchedule

DELETE /api/v2/agents/schedules/:id
  Auth: JWT (admin)
  Response: 204
```

---

## 11. Security Considerations

1. **RBAC enforcement in tools**: Every tool checks the triggering user's role before executing. The agent cannot escalate privileges beyond what the user is allowed to do.

2. **Tool allowlisting per agent**: Each `AgentDefinition` specifies exactly which tools it can access. The runtime refuses to execute any tool not in the allowlist.

3. **Approval gates**: All mutating operations (creating POs, changing inventory, creating work orders) require human approval. The agent pauses and waits.

4. **Prompt injection defense**:
   - User messages are treated as untrusted input in the LLM prompt.
   - Tool outputs are sandboxed in the conversation (marked as tool results, not system messages).
   - The system prompt includes explicit instructions to ignore attempts to override its behavior.
   - Agent definitions and system prompts are only editable by admins via the API, not by end users.

5. **Token budgets**: Each run has a `maxSteps` limit and a `timeoutAt` deadline to prevent runaway costs.

6. **Audit trail**: Every tool call is recorded in both `AgentStep` and the existing `AuditLog` with full input/output details.

7. **Secret isolation**: LLM API keys are stored in environment variables, never exposed to the agent or logged. The LLM adapter strips sensitive fields from tool outputs before adding them to the conversation.

8. **Rate limiting**: The BullMQ worker has a rate limiter (10 jobs/min) to prevent excessive LLM API calls. The API endpoints for starting runs are also rate-limited.

---

## 12. File Structure

```
src/
├── agents/
│   ├── index.ts                          # Barrel exports
│   │
│   ├── queues/
│   │   ├── agent.queue.ts                # BullMQ queue + producer functions
│   │   ├── agent.worker.ts               # Main agent job worker
│   │   └── scheduler.worker.ts           # Cron schedule checker worker
│   │
│   ├── runtime/
│   │   ├── agent-runtime.ts              # Core agent loop orchestrator
│   │   ├── llm-adapter.ts               # LLM provider interface + implementations
│   │   ├── checkpoint.ts                 # State checkpoint/restore logic
│   │   ├── conversation.ts               # Message history builder
│   │   └── circuit-breaker.ts            # LLM call circuit breaker
│   │
│   ├── tools/
│   │   ├── tool.interface.ts             # Tool type definitions
│   │   ├── tool-registry.ts              # Tool registration + execution
│   │   ├── inventory/
│   │   │   ├── search-parts.tool.ts
│   │   │   ├── check-stock.tool.ts
│   │   │   ├── get-low-stock.tool.ts
│   │   │   ├── update-quantity.tool.ts
│   │   │   ├── usage-history.tool.ts
│   │   │   └── suggest-reorder.tool.ts
│   │   ├── procurement/
│   │   │   ├── search-suppliers.tool.ts
│   │   │   ├── create-po.tool.ts
│   │   │   ├── submit-po.tool.ts
│   │   │   ├── get-purchase-orders.tool.ts
│   │   │   └── suggest-supplier.tool.ts
│   │   ├── workorder/
│   │   │   ├── search.tool.ts
│   │   │   ├── create.tool.ts
│   │   │   ├── update-status.tool.ts
│   │   │   ├── assign-parts.tool.ts
│   │   │   ├── get-overdue.tool.ts
│   │   │   └── technician-workload.tool.ts
│   │   ├── equipment/
│   │   │   ├── search.tool.ts
│   │   │   ├── get-details.tool.ts
│   │   │   ├── warranty-status.tool.ts
│   │   │   ├── maintenance-history.tool.ts
│   │   │   └── failing-equipment.tool.ts
│   │   ├── analytics/
│   │   │   ├── inventory-valuation.tool.ts
│   │   │   ├── spending-by-supplier.tool.ts
│   │   │   ├── work-order-metrics.tool.ts
│   │   │   ├── parts-consumption.tool.ts
│   │   │   └── equipment-downtime.tool.ts
│   │   ├── notification/
│   │   │   ├── send-alert.tool.ts
│   │   │   └── send-summary-email.tool.ts
│   │   └── util/
│   │       ├── get-current-user.tool.ts
│   │       ├── get-users-by-role.tool.ts
│   │       └── get-datetime.tool.ts
│   │
│   ├── definitions/
│   │   ├── inventory-reorder.agent.ts    # Agent definition + system prompt
│   │   ├── work-order-assistant.agent.ts
│   │   ├── procurement-optimizer.agent.ts
│   │   ├── predictive-maintenance.agent.ts
│   │   └── daily-ops-summary.agent.ts
│   │
│   └── services/
│       └── agent.service.ts              # Business logic for agent CRUD + run management
│
├── routes/
│   └── agent.routes.ts                   # REST endpoints for agents
│
└── middleware/
    └── (existing files unchanged)
```

---

## 13. Implementation Phases

### Phase 1 — Foundation (Core Infrastructure)

- Add BullMQ dependency and configure queue with existing Redis
- Add new Prisma models (`AgentDefinition`, `AgentRun`, `AgentStep`, `AgentApproval`, `AgentSchedule`)
- Run migration
- Implement `ToolInterface`, `ToolRegistry`, and `ToolContext`
- Implement `LLMAdapter` interface with OpenAI and Anthropic implementations
- Implement `CheckpointManager` for state persistence
- Implement `AgentRuntime` core loop
- Implement `AgentWorker` with BullMQ
- Add graceful shutdown hooks for worker
- Add environment variables: `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, `AGENT_MAX_CONCURRENCY`

### Phase 2 — Read-Only Tools + First Agent

- Implement all read-only tools (search, list, get-details across all categories)
- Implement analytics tools
- Implement `util.*` tools
- Seed the **Daily Operations Summary Agent** definition (read-only, low risk)
- Implement agent REST API endpoints (runs, definitions)
- Test end-to-end: user triggers agent via API → BullMQ job → runtime → LLM → tools → response

### Phase 3 — Mutating Tools + Approval System

- Implement mutating tools (create PO, update quantity, create work order, etc.)
- Implement `AgentApproval` workflow (pause, notify, resume)
- Implement approval API endpoints
- Seed **Inventory Reorder Agent** and **Work Order Assistant** definitions
- Test approval flow end-to-end

### Phase 4 — Scheduling + Remaining Agents

- Implement `SchedulerWorker` for cron-based agent runs
- Implement schedule CRUD API endpoints
- Seed **Procurement Optimization Agent** and **Predictive Maintenance Agent**
- Set up default schedules (daily inventory check, weekly procurement review)

### Phase 5 — Resilience Hardening

- Implement circuit breaker for LLM calls
- Implement dead letter queue inspection API
- Add cleanup worker for stale/timed-out runs
- Add idempotency checks to all mutating tools
- Load testing: verify checkpoint/resume works under crash conditions
- Add monitoring metrics (agent runs/min, avg steps, failure rate, LLM latency)

---

## Environment Variables to Add

```bash
# LLM Configuration
LLM_PROVIDER=openai                    # "openai" | "anthropic"
LLM_API_KEY=sk-...                     # API key for the LLM provider
LLM_MODEL=gpt-4o                       # Model identifier
LLM_MAX_TOKENS=4096                    # Max tokens per LLM response
LLM_TEMPERATURE=0.1                    # Low temperature for deterministic tool use

# Agent System Configuration
AGENT_MAX_CONCURRENCY=3                # Max simultaneous agent runs
AGENT_DEFAULT_MAX_STEPS=20             # Default step limit per run
AGENT_DEFAULT_TIMEOUT_HOURS=1          # Default run timeout
AGENT_APPROVAL_EXPIRY_HOURS=24         # Auto-reject approvals after this
AGENT_QUEUE_RATE_LIMIT=10              # Max jobs per minute
```
