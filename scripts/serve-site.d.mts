import type { Server } from 'node:http';
export function createSiteServer(opts: { unlock: string; sites: string[] }): Server;
