import * as fs from 'fs';
import * as path from 'path';
import { RouteContext } from '../router';

function serveHtml(filePath: string, res: RouteContext['res']): void {
  try {
    const html = fs.readFileSync(filePath, 'utf-8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  } catch {
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('HTML file not found');
  }
}

export function createDashboardHandlers() {
  const dashboardPath = path.join(__dirname, '../../ui/dashboard.html');
  const platformPath = path.join(__dirname, '../../ui/platform.html');
  const workflowEditorPath = path.join(__dirname, '../../ui/workflow-editor.html');
  const teamPath = path.join(__dirname, '../../ui/team.html');

  return {
    async serve({ res }: RouteContext): Promise<void> {
      serveHtml(dashboardPath, res);
    },

    async servePlatform({ res }: RouteContext): Promise<void> {
      serveHtml(platformPath, res);
    },

    async serveWorkflowEditor({ res }: RouteContext): Promise<void> {
      serveHtml(workflowEditorPath, res);
    },

    async serveTeam({ res }: RouteContext): Promise<void> {
      serveHtml(teamPath, res);
    },
  };
}
