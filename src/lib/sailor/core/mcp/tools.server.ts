// The MCP tools, in the order clients list them.

import type { McpTool } from './protocol';
import { readTools } from './read-tools.server';
import { writeTools } from './write-tools.server';
import { fileTools } from './file-tools.server';
import { redirectTools } from './redirect-tools.server';

export const mcpTools: McpTool[] = [...readTools, ...writeTools, ...fileTools, ...redirectTools];
