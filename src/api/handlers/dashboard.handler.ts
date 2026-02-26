import * as fs from 'fs';
import * as path from 'path';
import { RouteContext } from '../router';

/**
 * Dashboard UI 处理器
 */
export function createDashboardHandlers() {
  const htmlPath = path.join(__dirname, '../../ui/dashboard.html');

  return {
    async serve({ res }: RouteContext): Promise<void> {
      try {
        const html = fs.readFileSync(htmlPath, 'utf-8');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
      } catch {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Dashboard HTML not found');
      }
    },
  };
}
