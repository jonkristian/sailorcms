import { describe, expect, it } from 'vitest';
import {
  handleMcpRequest,
  SUPPORTED_PROTOCOL_VERSIONS,
  ToolError,
  ToolResult,
  type McpServer
} from '../src/lib/sailor/core/mcp/protocol';

const server: McpServer = {
  name: 'test',
  version: '1.0.0',
  instructions: 'Hello',
  tools: [
    {
      name: 'echo',
      description: 'Echoes its arguments',
      inputSchema: { type: 'object' },
      run: async (args) => ({ args })
    },
    {
      name: 'picture',
      description: 'Returns an image',
      inputSchema: { type: 'object' },
      run: async () => new ToolResult({ name: 'a.jpg' }, [{ data: 'AAAA', mimeType: 'image/jpeg' }])
    },
    {
      name: 'refuse',
      description: 'Always refuses',
      inputSchema: { type: 'object' },
      run: async () => {
        throw new ToolError('Not allowed');
      }
    },
    {
      name: 'crash',
      description: 'Always crashes',
      inputSchema: { type: 'object' },
      run: async () => {
        throw new Error('secret internals');
      }
    }
  ]
};

function post(body: unknown, headers: Record<string, string> = {}) {
  return handleMcpRequest(
    new Request('http://localhost/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body)
    }),
    server
  );
}

async function rpc(method: string, params?: unknown) {
  const response = await post({ jsonrpc: '2.0', id: 1, method, params });
  return response.json();
}

describe('handleMcpRequest', () => {
  it('negotiates the protocol version on initialize', async () => {
    const known = await rpc('initialize', { protocolVersion: '2025-06-18' });
    expect(known.result.protocolVersion).toBe('2025-06-18');
    expect(known.result.serverInfo).toEqual({ name: 'test', version: '1.0.0' });
    expect(known.result.instructions).toBe('Hello');

    const unknown = await rpc('initialize', { protocolVersion: '1999-01-01' });
    expect(unknown.result.protocolVersion).toBe(SUPPORTED_PROTOCOL_VERSIONS[0]);
  });

  it('rejects an unsupported protocol version header', async () => {
    const response = await post(
      { jsonrpc: '2.0', id: 1, method: 'ping' },
      { 'mcp-protocol-version': '1999-01-01' }
    );
    expect(response.status).toBe(400);
  });

  it('accepts notifications without a body', async () => {
    const response = await post({ jsonrpc: '2.0', method: 'notifications/initialized' });
    expect(response.status).toBe(202);
  });

  it('allows only POST', async () => {
    const response = await handleMcpRequest(new Request('http://localhost/mcp'), server);
    expect(response.status).toBe(405);
  });

  it('answers a parse error for bad JSON', async () => {
    const response = await post('{nope');
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe(-32700);
  });

  it('lists tools without their run functions', async () => {
    const { result } = await rpc('tools/list');
    expect(result.tools.map((t: { name: string }) => t.name)).toEqual([
      'echo',
      'picture',
      'refuse',
      'crash'
    ]);
    expect(result.tools[0]).not.toHaveProperty('run');
  });

  it('calls a tool and returns text and structured content', async () => {
    const { result } = await rpc('tools/call', { name: 'echo', arguments: { a: 1 } });
    expect(result.structuredContent).toEqual({ args: { a: 1 } });
    expect(JSON.parse(result.content[0].text)).toEqual({ args: { a: 1 } });
  });

  it('sends images after the JSON text', async () => {
    const { result } = await rpc('tools/call', { name: 'picture' });
    expect(result.structuredContent).toEqual({ name: 'a.jpg' });
    expect(result.content[1]).toEqual({ type: 'image', data: 'AAAA', mimeType: 'image/jpeg' });
  });

  it('reports a ToolError to the model and hides other errors', async () => {
    const refused = await rpc('tools/call', { name: 'refuse' });
    expect(refused.result).toEqual({
      content: [{ type: 'text', text: 'Not allowed' }],
      isError: true
    });
    const crashed = await rpc('tools/call', { name: 'crash' });
    expect(crashed.result.isError).toBe(true);
    expect(crashed.result.content[0].text).not.toContain('secret');
  });

  it('answers JSON-RPC errors for unknown tools, bad arguments and unknown methods', async () => {
    expect((await rpc('tools/call', { name: 'missing' })).error.code).toBe(-32602);
    expect((await rpc('tools/call', { name: 'echo', arguments: [1] })).error.code).toBe(-32602);
    expect((await rpc('resources/list')).error.code).toBe(-32601);
  });

  it('hides tools the caller may not use, and refuses calls to them', async () => {
    const guarded: McpServer = {
      ...server,
      tools: server.tools.map((t) =>
        t.name === 'echo' ? { ...t, access: ['update', 'content'] as [string, string] } : t
      ),
      allows: (action) => action === 'read'
    };
    const call = (method: string, params?: unknown) =>
      handleMcpRequest(
        new Request('http://localhost/mcp', {
          method: 'POST',
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
        }),
        guarded
      ).then((r) => r.json());

    const listed = await call('tools/list');
    expect(listed.result.tools.map((t: { name: string }) => t.name)).toEqual([
      'picture',
      'refuse',
      'crash'
    ]);
    const refused = await call('tools/call', { name: 'echo' });
    expect(refused.error.message).toBe('This token may not use echo');
  });
});
