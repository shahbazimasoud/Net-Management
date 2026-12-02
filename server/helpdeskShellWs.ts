import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import {
  openPersistentHelpdeskShellSession,
  HelpdeskPersistentShellSession,
  HelpdeskCommandExecutionError,
  HelpdeskRemoteShellType,
  HelpdeskRemoteExecutionContext,
} from './helpdeskService';
import { authorizeHelpdeskShellWsSession, auditHelpdeskShellWsLifecycle } from './routes';

interface InitPacket {
  type: 'init';
  token?: string;
  simulatedRole?: string;
  targetIp: string;
  protocol?: string;
  port?: number | string;
  jeaConfigName?: string;
  username: string;
  password: string;
  shell?: HelpdeskRemoteShellType;
  executionContext?: HelpdeskRemoteExecutionContext;
  workingDirectory?: string;
  cols?: number;
  rows?: number;
  lang?: 'en' | 'fa';
}

function sendJson(ws: WebSocket, payload: Record<string, any>) {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {}
  }
}

export function setupHelpdeskShellWebSocket(server: http.Server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const url = req.url || '';
    if (url === '/ws/helpdesk-shell' || url.startsWith('/ws/helpdesk-shell?')) {
      if (socket && typeof (socket as any).setNoDelay === 'function') {
        (socket as any).setNoDelay(true);
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
    const wsSock = (ws as any)._socket || req.socket;
    if (wsSock && typeof wsSock.setNoDelay === 'function') {
      wsSock.setNoDelay(true);
    }

    const hostHeader = req.headers.host || '127.0.0.1:3000';
    const parsedUrl = new URL(req.url || '/ws/helpdesk-shell', `http://${hostHeader}`);
    const queryToken = (parsedUrl.searchParams.get('token') || '').trim();
    const querySimRole = (parsedUrl.searchParams.get('simulatedRole') || '').trim();
    const clientIp = (
      req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
      req.socket?.remoteAddress ||
      '127.0.0.1'
    ).replace(/^::ffff:/, '');

    let shellSession: HelpdeskPersistentShellSession | null = null;
    let initializing = false;
    let closedByPeer = false;
    let openMeta: {
      actorName: string;
      actorRole: string;
      targetIp: string;
      hostname: string;
      shell: string;
      executionContext: string;
      executedAs: string;
    } | null = null;

    const cleanupSession = async () => {
      if (shellSession) {
        const s = shellSession;
        shellSession = null;
        try {
          await s.close();
        } catch {}
        if (openMeta) {
          const m = openMeta;
          openMeta = null;
          await auditHelpdeskShellWsLifecycle({
            actorName: m.actorName,
            actorRole: m.actorRole,
            clientIp,
            event: 'close',
            targetIp: m.targetIp,
            hostname: m.hostname,
            shell: m.shell,
            executionContext: m.executionContext,
            executedAs: m.executedAs,
          });
        }
      }
    };

    const pingInterval = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.ping();
        } catch {}
      }
    }, 25000);

    ws.on('close', () => {
      closedByPeer = true;
      clearInterval(pingInterval);
      void cleanupSession();
    });

    ws.on('error', () => {
      closedByPeer = true;
      clearInterval(pingInterval);
      void cleanupSession();
    });

    ws.on('message', async (rawData, isBinary) => {
      if (isBinary) {
        if (shellSession) {
          shellSession.write(Buffer.isBuffer(rawData) ? rawData.toString('utf8') : String(rawData));
        }
        return;
      }

      let msg: any;
      try {
        msg = JSON.parse(rawData.toString('utf8'));
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'ping') {
        sendJson(ws, { type: 'pong' });
        return;
      }

      if (msg.type === 'input') {
        if (shellSession && typeof msg.data === 'string' && msg.data.length > 0 && msg.data.length <= 65536) {
          shellSession.write(msg.data);
        }
        return;
      }

      if (msg.type === 'resize') {
        if (shellSession) {
          const cols = Math.max(20, Math.min(320, Math.floor(Number(msg.cols) || 120)));
          const rows = Math.max(5, Math.min(120, Math.floor(Number(msg.rows) || 32)));
          shellSession.resize(cols, rows);
        }
        return;
      }

      if (msg.type === 'close') {
        await cleanupSession();
        try {
          ws.close(1000, 'Closed by client');
        } catch {}
        return;
      }

      if (msg.type === 'init') {
        if (initializing || shellSession) {
          return;
        }
        initializing = true;
        const init = msg as InitPacket;
        const token = String(init.token || queryToken || '').trim();
        const simulatedRole = String(init.simulatedRole || querySimRole || '').trim();
        const shell = (String(init.shell || 'powershell').trim().toLowerCase() || 'powershell') as HelpdeskRemoteShellType;
        const executionContext = (String(init.executionContext || 'domain_admin').trim().toLowerCase() === 'current_user'
          ? 'current_user'
          : 'domain_admin') as HelpdeskRemoteExecutionContext;

        const targetBody = {
          targetIp: String(init.targetIp || '').trim(),
          protocol: init.protocol || 'auto',
          port: init.port,
          jeaConfigName: init.jeaConfigName,
          username: String(init.username || '').trim(),
          password: String(init.password || ''),
        };

        let resolvedAuth: { actorName: string; actorRole: string } | null = null;
        try {
          const authRes = await authorizeHelpdeskShellWsSession({
            token,
            simulatedRole,
            targetBody,
            clientIp,
          });

          if (!authRes.ok) {
            sendJson(ws, {
              type: 'error',
              status: authRes.status || 403,
              error: authRes.error,
              errorFa: authRes.errorFa,
              blockedByException: Boolean((authRes as any).blockedByException),
              code: (authRes as any).code || (authRes.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN'),
            });
            try {
              ws.close(authRes.status === 401 ? 4401 : authRes.status === 429 ? 4429 : 4403, 'Unauthorized');
            } catch {}
            return;
          }

          resolvedAuth = {
            actorName: authRes.auth.actorName,
            actorRole: authRes.auth.actorRole,
          };

          if (closedByPeer) return;

          const cols = Math.max(40, Math.min(320, Math.floor(Number(init.cols) || 120)));
          const rows = Math.max(10, Math.min(120, Math.floor(Number(init.rows) || 32)));

          const opened = await openPersistentHelpdeskShellSession(authRes.target, {
            shell,
            executionContext,
            workingDirectory: typeof init.workingDirectory === 'string' ? init.workingDirectory : undefined,
            cols,
            rows,
            onOutput: (data) => {
              if (!closedByPeer) {
                sendJson(ws, { type: 'output', data });
              }
            },
            onExit: (code, reason) => {
              if (shellSession === opened) {
                shellSession = null;
              }
              if (!closedByPeer) {
                sendJson(ws, { type: 'exit', code, reason: reason || 'Shell process exited' });
              }
              if (openMeta) {
                const m = openMeta;
                openMeta = null;
                void auditHelpdeskShellWsLifecycle({
                  actorName: m.actorName,
                  actorRole: m.actorRole,
                  clientIp,
                  event: 'close',
                  targetIp: m.targetIp,
                  hostname: m.hostname,
                  shell: m.shell,
                  executionContext: m.executionContext,
                  executedAs: m.executedAs,
                });
              }
            },
            onError: (err) => {
              if (!closedByPeer) {
                sendJson(ws, {
                  type: 'error',
                  error: err.message || 'Interactive terminal stream error',
                  errorFa: err.message || 'خطا در ارتباط زنده ترمینال',
                });
              }
            },
          });

          if (closedByPeer || ws.readyState !== WebSocket.OPEN) {
            await opened.close().catch(() => {});
            return;
          }

          shellSession = opened;
          openMeta = {
            actorName: authRes.auth.actorName,
            actorRole: authRes.auth.actorRole,
            targetIp: opened.host,
            hostname: opened.hostname,
            shell: opened.shell,
            executionContext: opened.executionContext,
            executedAs: opened.executedAs,
          };

          await auditHelpdeskShellWsLifecycle({
            actorName: authRes.auth.actorName,
            actorRole: authRes.auth.actorRole,
            clientIp,
            event: 'open',
            targetIp: opened.host,
            hostname: opened.hostname,
            shell: opened.shell,
            executionContext: opened.executionContext,
            executedAs: opened.executedAs,
            loggedInUser: opened.loggedInUser,
            protocolUsed: opened.protocolUsed,
            mode: opened.mode,
          });

          sendJson(ws, {
            type: 'ready',
            host: opened.host,
            hostname: opened.hostname,
            osFamily: opened.osFamily,
            protocolUsed: opened.protocolUsed,
            portUsed: opened.portUsed,
            shell: opened.shell,
            executionContext: opened.executionContext,
            executedAs: opened.executedAs,
            loggedInUser: opened.loggedInUser,
            resolvedWorkingDirectory: opened.resolvedWorkingDirectory,
            mode: opened.mode,
            rateLimit: authRes.rateLimit,
          });
        } catch (err: any) {
          const isCmdErr = err instanceof HelpdeskCommandExecutionError;
          const msg = String(err?.message || 'Failed to open interactive remote terminal.');
          const msgFa = isCmdErr ? err.errorFa : msg;
          const status = isCmdErr ? err.statusCode : /invalid|required|blocked/i.test(msg) ? 400 : 502;
          const code = isCmdErr ? err.errorCode : 'SHELL_CONNECT_FAILED';

          if (resolvedAuth) {
            await auditHelpdeskShellWsLifecycle({
              actorName: resolvedAuth.actorName,
              actorRole: resolvedAuth.actorRole,
              clientIp,
              event: 'error',
              targetIp: targetBody.targetIp,
              shell,
              executionContext,
              errorMsg: msg,
              errorCode: code,
            }).catch(() => {});
          }

          if (!closedByPeer) {
            sendJson(ws, {
              type: 'error',
              status,
              code,
              error: msg,
              errorFa: msgFa,
            });
          }
        } finally {
          initializing = false;
        }
      }
    });
  });
}
