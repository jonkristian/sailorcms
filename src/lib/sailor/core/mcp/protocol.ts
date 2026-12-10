// A minimal MCP server over Streamable HTTP: tools only, stateless, JSON
// responses (no SSE stream, no sessions). Pure: give it a Request and the
// tools, get a Response. Auth and the tools themselves live elsewhere.

/** Newest first; `initialize` answers with the client's version when it is one of these. */
export const SUPPORTED_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

export interface McpTool {
  name: string;
  title?: string;
  description: string;
  /** JSON Schema of the arguments object. */
  inputSchema: Record<string, unknown>;
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
    openWorldHint?: boolean;
  };
  /** The permission the tool needs, as `[action, resource]`. Tools the caller lacks it for are hidden. */
  access?: [action: string, resource: string];
  /**
   * Returns the result as a JSON object, or a `ToolResult` to send images
   * along with it. Throw `ToolError` for a failure the client should see.
   */
  run(args: Record<string, unknown>): Promise<Record<string, unknown> | ToolResult>;
}

export interface McpServer {
  name: string;
  version: string;
  instructions?: string;
  tools: McpTool[];
  /** Whether the caller holds a permission. Without it, every tool is offered. */
  allows?: (action: string, resource: string) => boolean;
}

/** A tool's JSON result with images for the model to look at. */
export class ToolResult {
  constructor(
    readonly data: Record<string, unknown>,
    readonly images: { data: string; mimeType: string }[] = []
  ) {}
}

/** A tool failure reported to the client as the tool's result, so the model can read it and adjust. */
export class ToolError extends Error {}

type JsonRpcId = string | number | null;

const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}

function rpcError(id: JsonRpcId, code: number, message: string, status = 200): Response {
  return json({ jsonrpc: '2.0', id, error: { code, message } }, status);
}

async function callTool(tool: McpTool, args: Record<string, unknown>) {
  try {
    const result = await tool.run(args);
    const { data, images } = result instanceof ToolResult ? result : new ToolResult(result);
    return {
      content: [
        { type: 'text', text: JSON.stringify(data, null, 2) },
        ...images.map((image) => ({ type: 'image', ...image }))
      ],
      structuredContent: data
    };
  } catch (error) {
    const message = error instanceof ToolError ? error.message : 'The tool failed unexpectedly';
    if (!(error instanceof ToolError)) console.error(`MCP tool ${tool.name} failed:`, error);
    return { content: [{ type: 'text', text: message }], isError: true };
  }
}

export async function handleMcpRequest(request: Request, server: McpServer): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { allow: 'POST' } });
  }

  const version = request.headers.get('mcp-protocol-version');
  if (version && !SUPPORTED_PROTOCOL_VERSIONS.includes(version)) {
    return rpcError(null, INVALID_REQUEST, `Unsupported protocol version: ${version}`, 400);
  }

  let message: Record<string, unknown>;
  try {
    message = await request.json();
  } catch {
    return rpcError(null, PARSE_ERROR, 'Parse error', 400);
  }
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    return rpcError(null, INVALID_REQUEST, 'Expected one JSON-RPC message', 400);
  }

  // Notifications and responses need no answer
  if (!('id' in message) || !('method' in message)) return new Response(null, { status: 202 });

  const tools = server.tools.filter(
    (tool) => !tool.access || !server.allows || server.allows(...tool.access)
  );
  const id = message.id as JsonRpcId;
  const params = (message.params ?? {}) as Record<string, unknown>;
  const result = (value: unknown) => json({ jsonrpc: '2.0', id, result: value });

  switch (message.method) {
    case 'initialize': {
      const requested = params.protocolVersion as string;
      return result({
        protocolVersion: SUPPORTED_PROTOCOL_VERSIONS.includes(requested)
          ? requested
          : SUPPORTED_PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: server.name, version: server.version },
        ...(server.instructions ? { instructions: server.instructions } : {})
      });
    }
    case 'ping':
      return result({});
    case 'tools/list':
      return result({
        tools: tools.map(({ name, title, description, inputSchema, annotations }) => ({
          name,
          ...(title ? { title } : {}),
          description,
          inputSchema,
          ...(annotations ? { annotations } : {})
        }))
      });
    case 'tools/call': {
      const tool = tools.find((t) => t.name === params.name);
      if (!tool) {
        const hidden = server.tools.some((t) => t.name === params.name);
        return rpcError(
          id,
          INVALID_PARAMS,
          hidden
            ? `This token may not use ${String(params.name)}`
            : `Unknown tool: ${String(params.name)}`
        );
      }
      const args = params.arguments;
      if (
        args !== undefined &&
        (typeof args !== 'object' || args === null || Array.isArray(args))
      ) {
        return rpcError(id, INVALID_PARAMS, 'Tool arguments must be an object');
      }
      return result(await callTool(tool, (args ?? {}) as Record<string, unknown>));
    }
    default:
      return rpcError(id, METHOD_NOT_FOUND, `Method not found: ${String(message.method)}`);
  }
}
