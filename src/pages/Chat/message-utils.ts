/**
 * Message content extraction helpers
 * Ported from OpenClaw's message-extract.ts to handle the various
 * message content formats returned by the Gateway.
 */
import type { RawMessage, ContentBlock } from '@/stores/chat';

/**
 * Clean Gateway metadata from user message text for display.
 * Strips: [media attached: ... | ...], [message_id: ...],
 * and the timestamp prefix [Day Date Time Timezone].
 */
function cleanUserText(text: string): string {
  // Fast path: if the text is short and doesn't contain '[' or 'C', it probably doesn't have metadata
  if (text.length < 50 && !text.includes('[') && !text.includes('C') && !text.includes('R')) {
    return text.trim();
  }

  return text
    // Remove [media attached: path (mime) | path] references
    .replace(/\s*\[media attached:[^\]]*\]/g, '')
    // Remove [message_id: uuid]
    .replace(/\s*\[message_id:\s*[^\]]+\]/g, '')
    // Remove Gateway-injected "Conversation info (untrusted metadata): ```json...```" block
    // Using more restrictive boundaries to prevent catastrophic backtracking
    .replace(/^Conversation info\s*\([^)]*\):\s*```[a-z]*\n(?:[^`]+|`(?!``))*```\s*/i, '')
    // Fallback: remove "Conversation info (...): {...}" without code block wrapper
    .replace(/^Conversation info\s*\([^)]*\):\s*\{[^{}]*\}\s*/i, '')
    // Remove Gateway timestamp prefix like [Fri 2026-02-13 22:39 GMT+8]
    .replace(/^\[(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s+[^\]]+\]\s*/i, '')
    // Pattern: "Current time: Day, Month ..." standalone line
    .replace(/^Current time:\s+[^\n]+\n?/im, '')
    // Pattern: Lines that look like agent bootstrap instructions
    .replace(/^When reading \S+\.md,\s+use workspace file[^\n]*\n?/im, '')
    // Pattern: "Read <FILE>.md if it exists..." multi-line blocks at the start
    // Simplified to prevent catastrophic backtracking on long inputs
    .replace(/^Read\s+\S+\.md\s+if\s+it\s+exists(?:(?!\nCurrent time:)[\s\S])*(?:\nCurrent time:[^\n]*\n?)?/i, '')
    .trim();
}

/**
 * Extract displayable text from a message's content field.
 * Handles both string content and array-of-blocks content.
 * For user messages, strips Gateway-injected metadata.
 */
export function extractText(message: RawMessage | unknown): string {
  if (!message || typeof message !== 'object') return '';
  const msg = message as Record<string, unknown>;
  const content = msg.content;
  const isUser = msg.role === 'user';

  let result = '';

  if (typeof content === 'string') {
    result = content.trim().length > 0 ? content : '';
  } else if (Array.isArray(content)) {
    const parts: string[] = [];
    for (const block of content as ContentBlock[]) {
      if (block.type === 'text' && block.text) {
        if (block.text.trim().length > 0) {
          parts.push(block.text);
        }
      }
    }
    const combined = parts.join('\n\n');
    result = combined.trim().length > 0 ? combined : '';
  } else if (typeof msg.text === 'string') {
    // Fallback: try .text field
    result = msg.text.trim().length > 0 ? msg.text : '';
  }

  // Strip Gateway metadata from user messages for clean display
  if (isUser && result) {
    result = cleanUserText(result);
  }

  return result;
}

/**
 * Extract thinking/reasoning content from a message.
 * Returns null if no thinking content found.
 */
export function extractThinking(message: RawMessage | unknown): string | null {
  if (!message || typeof message !== 'object') return null;
  const msg = message as Record<string, unknown>;
  const content = msg.content;

  if (!Array.isArray(content)) return null;

  const parts: string[] = [];
  for (const block of content as ContentBlock[]) {
    if (block.type === 'thinking' && block.thinking) {
      const cleaned = block.thinking.trim();
      if (cleaned) {
        parts.push(cleaned);
      }
    }
  }

  const combined = parts.join('\n\n').trim();
  return combined.length > 0 ? combined : null;
}

/**
 * Extract media file references from Gateway-formatted user message text.
 * Returns array of { filePath, mimeType } from [media attached: path (mime) | path] patterns.
 */
export function extractMediaRefs(message: RawMessage | unknown): Array<{ filePath: string; mimeType: string }> {
  if (!message || typeof message !== 'object') return [];
  const msg = message as Record<string, unknown>;
  if (msg.role !== 'user') return [];
  const content = msg.content;

  let text = '';
  if (typeof content === 'string') {
    text = content;
  } else if (Array.isArray(content)) {
    text = (content as ContentBlock[])
      .filter(b => b.type === 'text' && b.text)
      .map(b => b.text!)
      .join('\n');
  }

  const refs: Array<{ filePath: string; mimeType: string }> = [];
  const regex = /\[media attached:\s*([^\s(]+)\s*\(([^)]+)\)\s*\|[^\]]*\]/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    refs.push({ filePath: match[1], mimeType: match[2] });
  }
  return refs;
}

/**
 * Extract image attachments from a message.
 * Returns array of { mimeType, data } for base64 images.
 */
export function extractImages(message: RawMessage | unknown): Array<{ mimeType: string; data: string }> {
  if (!message || typeof message !== 'object') return [];
  const msg = message as Record<string, unknown>;
  const content = msg.content;

  if (!Array.isArray(content)) return [];

  const images: Array<{ mimeType: string; data: string }> = [];
  for (const block of content as ContentBlock[]) {
    if (block.type === 'image') {
      // Path 1: Anthropic source-wrapped format
      if (block.source) {
        const src = block.source;
        if (src.type === 'base64' && src.media_type && src.data) {
          images.push({ mimeType: src.media_type, data: src.data });
        }
      }
      // Path 2: Flat format from Gateway tool results {data, mimeType}
      else if (block.data) {
        images.push({ mimeType: block.mimeType || 'image/jpeg', data: block.data });
      }
    }
  }

  return images;
}

/**
 * Extract tool use blocks from a message.
 * Handles both Anthropic format (tool_use in content array) and
 * OpenAI format (tool_calls array on the message object).
 */
export function extractToolUse(message: RawMessage | unknown): Array<{ id: string; name: string; input: unknown }> {
  if (!message || typeof message !== 'object') return [];
  const msg = message as Record<string, unknown>;
  const tools: Array<{ id: string; name: string; input: unknown }> = [];

  // Path 1: Anthropic/normalized format — tool_use / toolCall blocks inside content array
  const content = msg.content;
  if (Array.isArray(content)) {
    for (const block of content as ContentBlock[]) {
      if ((block.type === 'tool_use' || block.type === 'toolCall') && block.name) {
        tools.push({
          id: block.id || '',
          name: block.name,
          input: block.input ?? block.arguments,
        });
      }
    }
  }

  // Path 2: OpenAI format — tool_calls array on the message itself
  // Real-time streaming events from OpenAI-compatible models (DeepSeek, etc.)
  // use this format; the Gateway normalizes to Path 1 when storing history.
  if (tools.length === 0) {
    const toolCalls = msg.tool_calls ?? msg.toolCalls;
    if (Array.isArray(toolCalls)) {
      for (const tc of toolCalls as Array<Record<string, unknown>>) {
        const fn = (tc.function ?? tc) as Record<string, unknown>;
        const name = typeof fn.name === 'string' ? fn.name : '';
        if (!name) continue;
        let input: unknown;
        try {
          input = typeof fn.arguments === 'string' ? JSON.parse(fn.arguments) : fn.arguments ?? fn.input;
        } catch {
          input = fn.arguments;
        }
        tools.push({
          id: typeof tc.id === 'string' ? tc.id : '',
          name,
          input,
        });
      }
    }
  }

  return tools;
}

/**
 * Format a Unix timestamp (seconds) to relative time string.
 */
export function formatTimestamp(timestamp: unknown): string {
  if (!timestamp) return '';
  const ts = typeof timestamp === 'number' ? timestamp : Number(timestamp);
  if (!ts || isNaN(ts)) return '';

  // OpenClaw timestamps can be in seconds or milliseconds
  const ms = ts > 1e12 ? ts : ts * 1000;
  const date = new Date(ms);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();

  if (diffMs < 60000) return 'just now';
  if (diffMs < 3600000) return `${Math.floor(diffMs / 60000)}m ago`;
  if (diffMs < 86400000) return `${Math.floor(diffMs / 3600000)}h ago`;

  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export interface ThinkingStep {
  type: 'command' | 'thinking' | 'text' | 'tool_result';
  content: string;       // 命令描述 / 思考内容 / 中间文本 / 工具结果摘要
  toolName?: string;     // 原始工具名称
  toolId?: string;       // 工具调用 ID
  status?: 'success' | 'error' | 'running';  // 工具执行状态
}

function getToolDescription(name: string, input: unknown): string {
  const lowerName = name.toLowerCase();
  const inp = (input && typeof input === 'object') ? input as Record<string, unknown> : {};

  // Shell / command execution
  if (['bash', 'execute_command', 'terminal', 'shell', 'run_command', 'cmd', 'command'].includes(lowerName)) {
    const cmd = typeof inp.command === 'string' ? inp.command : (typeof inp.cmd === 'string' ? inp.cmd : '');
    return cmd ? `执行命令: ${cmd}` : `执行命令`;
  }

  // File read
  if (['read', 'read_file', 'readfile', 'cat', 'get_file', 'load_file'].includes(lowerName)) {
    const path = typeof inp.path === 'string' ? inp.path : (typeof inp.file_path === 'string' ? inp.file_path : (typeof inp.filePath === 'string' ? inp.filePath : ''));
    return path ? `读取文件: ${path}` : `读取文件`;
  }

  // File write
  if (['write', 'write_file', 'writefile', 'create_file', 'save_file'].includes(lowerName)) {
    const path = typeof inp.path === 'string' ? inp.path : (typeof inp.file_path === 'string' ? inp.file_path : (typeof inp.filePath === 'string' ? inp.filePath : ''));
    return path ? `写入文件: ${path}` : `写入文件`;
  }

  // File edit
  if (['edit', 'edit_file', 'editfile', 'patch', 'replace', 'modify_file', 'update_file'].includes(lowerName)) {
    const path = typeof inp.path === 'string' ? inp.path : (typeof inp.file_path === 'string' ? inp.file_path : (typeof inp.filePath === 'string' ? inp.filePath : ''));
    return path ? `编辑文件: ${path}` : `编辑文件`;
  }

  // Search / grep
  if (['search', 'grep', 'find', 'ripgrep', 'glob_search', 'glob', 'search_files', 'rg'].includes(lowerName)) {
    const query = typeof inp.query === 'string' ? inp.query : (typeof inp.pattern === 'string' ? inp.pattern : (typeof inp.search === 'string' ? inp.search : ''));
    return query ? `搜索: ${query}` : `搜索文件`;
  }

  // List directory
  if (['ls', 'list', 'list_dir', 'listdir', 'list_files', 'dir'].includes(lowerName)) {
    const path = typeof inp.path === 'string' ? inp.path : (typeof inp.directory === 'string' ? inp.directory : '');
    return path ? `列出目录: ${path}` : `列出目录`;
  }

  // Web fetch / request
  if (['webfetch', 'fetch', 'http', 'request', 'get', 'curl', 'wget', 'download'].includes(lowerName)) {
    const url = typeof inp.url === 'string' ? inp.url : (typeof inp.uri === 'string' ? inp.uri : '');
    return url ? `获取网页: ${url}` : `获取网页`;
  }

  // Web search
  if (['websearch', 'search_web', 'google', 'bing', 'search_online'].includes(lowerName)) {
    const query = typeof inp.query === 'string' ? inp.query : '';
    return query ? `网络搜索: ${query}` : `网络搜索`;
  }

  // Database operations
  if (['query', 'sql', 'database', 'db_query'].includes(lowerName)) {
    const sql = typeof inp.sql === 'string' ? inp.sql : (typeof inp.query === 'string' ? inp.query : '');
    return sql ? `查询数据库: ${sql.slice(0, 50)}${sql.length > 50 ? '...' : ''}` : `查询数据库`;
  }

  // Git operations
  if (lowerName.startsWith('git') || ['git_status', 'git_log', 'git_diff', 'git_commit', 'git_push', 'git_pull'].includes(lowerName)) {
    const action = lowerName.replace('git_', '').replace('git', '');
    return action ? `Git ${action}` : `Git 操作`;
  }

  // Agent / subagent dispatch
  if (['agent', 'dispatch_agent', 'subagent', 'spawn_agent', 'delegate'].includes(lowerName)) {
    const task = typeof inp.task === 'string' ? inp.task : (typeof inp.prompt === 'string' ? inp.prompt : '');
    return task ? `派发子代理: ${task.slice(0, 40)}${task.length > 40 ? '...' : ''}` : `派发子代理`;
  }

  // Thinking / reasoning
  if (['think', 'reasoning', 'reflect', 'analyze'].includes(lowerName)) {
    return `思考分析`;
  }

  // Code execution / run
  if (['run', 'execute', 'exec', 'run_code', 'execute_code', 'python', 'node', 'script'].includes(lowerName)) {
    const code = typeof inp.code === 'string' ? inp.code : '';
    return code ? `执行代码: ${code.slice(0, 30)}${code.length > 30 ? '...' : ''}` : `执行代码`;
  }

  // Default - show original name with args summary if available
  const argsStr = Object.keys(inp).length > 0
    ? ` (${Object.keys(inp).slice(0, 3).join(', ')})`
    : '';
  return `使用工具: ${name}${argsStr}`;
}

/**
 * Extract a unified timeline of thinking steps (tool calls, thinking blocks,
 * tool results, and intermediate text) from a message, plus the final response text.
 * Used to render the combined "已完成思考" collapsible section.
 */
export function extractThinkingSteps(message: RawMessage | unknown): {
  steps: ThinkingStep[];
  finalText: string;
} {
  if (!message || typeof message !== 'object') return { steps: [], finalText: '' };
  const msg = message as Record<string, unknown>;
  const content = msg.content;
  const isUser = msg.role === 'user';

  if (isUser || !Array.isArray(content)) {
    return { steps: [], finalText: extractText(message) };
  }

  const blocks = content as ContentBlock[];

  // Single-pass: classify all blocks and detect tool usage / thinking
  const timeline: Array<ThinkingStep | { _marker: 'text'; text: string }> = [];
  let hasToolUse = false;
  let hasThinking = false;
  let hasToolResult = false;

  for (const block of blocks) {
    if (block.type === 'thinking' && block.thinking?.trim()) {
      hasThinking = true;
      timeline.push({ type: 'thinking', content: block.thinking.trim() });
    } else if ((block.type === 'tool_use' || block.type === 'toolCall') && block.name) {
      hasToolUse = true;
      const input = block.input ?? block.arguments;
      timeline.push({
        type: 'command',
        content: getToolDescription(block.name, input),
        toolName: block.name,
        toolId: block.id,
        status: 'running',
      });
    } else if ((block.type === 'tool_result' || block.type === 'toolResult') && block.id) {
      hasToolResult = true;
      // Extract result summary
      const resultContent = block.content ?? block.text ?? '';
      const resultText = typeof resultContent === 'string'
        ? resultContent
        : (Array.isArray(resultContent)
          ? resultContent.filter((b: ContentBlock) => b.type === 'text' && b.text).map((b: ContentBlock) => b.text).join('\n')
          : '');
      const isError = block.is_error === true || (typeof resultText === 'string' && resultText.toLowerCase().includes('error'));
      const summary = resultText.trim().slice(0, 100) || (isError ? '执行出错' : '执行完成');
      timeline.push({
        type: 'tool_result',
        content: summary.length > 100 ? `${summary.slice(0, 100)}…` : summary,
        toolId: block.id,
        status: isError ? 'error' : 'success',
      });
    } else if (block.type === 'text' && block.text?.trim()) {
      timeline.push({ _marker: 'text', text: block.text.trim() } as unknown as ThinkingStep);
    }
  }

  // Early exit: no tool use and no thinking → regular message
  if (!hasToolUse && !hasThinking && !hasToolResult) {
    return { steps: [], finalText: extractText(message) };
  }

  // Separate text markers into intermediate vs final
  const textEntries: Array<{ idx: number; text: string }> = [];
  for (let i = 0; i < timeline.length; i++) {
    const item = timeline[i] as unknown as Record<string, unknown>;
    if (item._marker === 'text') {
      textEntries.push({ idx: i, text: item.text as string });
    }
  }

  let finalText = '';

  if (hasToolUse && textEntries.length > 0) {
    // Last text block = final response; others = intermediate steps
    finalText = textEntries[textEntries.length - 1].text;

    // Convert intermediate text entries in-place (replace the marker with a real step)
    for (let t = 0; t < textEntries.length - 1; t++) {
      const entry = textEntries[t];
      timeline[entry.idx] = { type: 'text', content: entry.text };
    }
    // Set the last text entry to null instead of splicing it out
    // Splicing shifts the array elements and changes their indices, leading to O(N^2) time
    timeline[textEntries[textEntries.length - 1].idx] = null as any;
  } else if (!hasToolUse && textEntries.length > 0) {
    // Only thinking, no tools → all text is final response
    finalText = textEntries.map(e => e.text).join('\n\n');
    // Set text entries to null instead of splicing
    for (let i = 0; i < timeline.length; i++) {
      const item = timeline[i] as unknown as Record<string, unknown>;
      if (item && item._marker === 'text') {
        timeline[i] = null as any;
      }
    }
  }

  // Filter out any remaining text markers that weren't converted and nulls
  const steps: ThinkingStep[] = timeline.filter(
    item => item !== null && (item as unknown as Record<string, unknown>)._marker !== 'text'
  ) as ThinkingStep[];

  if (steps.length === 0) {
    return { steps: [], finalText: finalText || extractText(message) };
  }

  return { steps, finalText };
}
