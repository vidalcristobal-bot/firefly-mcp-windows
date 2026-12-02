#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApiEngine } from './api/engine.js';
import { FireflyService } from './service.js';
export declare function createServer(service: FireflyService, api?: ApiEngine): McpServer;
