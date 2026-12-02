import type { NextFunction, Request, Response } from "express";
import { AuditAction } from "../modules/audit/domain/entities/AuditEntry";
import type { IAuditLogRepository } from "../modules/audit/domain/repositories/IAuditLogRepository";
import { PrismaAuditLogRepository } from "../modules/audit/infra/repositories/PrismaAuditLogRepository";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const RESOURCE_ID_PARAMS = ["id", "collectionPointId", "categoryId"] as const;
export const READ_AUDIT_WINDOW_MS = 30 * 60 * 1000;

/**
 * Leituras não são auditadas por padrão. Uma rota cuja leitura precisa ser registrada
 * (ex.: consultar a própria trilha de auditoria, exigência da LGPD) declara a ação com
 * `auditRead(...)`, que só vira registro se a resposta for 2xx. Para não poluir a trilha
 * a cada filtro ou página, cada usuário gera no máximo um registro de leitura por ação
 * dentro de `READ_AUDIT_WINDOW_MS`.
 */
export function auditRead(action: AuditAction) {
  return (_req: Request, res: Response, next: NextFunction) => {
    res.locals.auditReadAction = action;
    next();
  };
}

export function auditSelf(req: Request, res: Response, next: NextFunction) {
  res.locals.auditResourceId = req.user?.id;
  next();
}

function resolveAction(
  method: string,
  statusCode: number,
  readAction: AuditAction | undefined,
): AuditAction | null {
  if (statusCode === 403) {
    return AuditAction.ACCESS_DENIED;
  }
  if (readAction && statusCode >= 200 && statusCode < 300) {
    return readAction;
  }
  if (MUTATING_METHODS.has(method) && statusCode < 400) {
    return AuditAction.RESOURCE_CHANGED;
  }

  return null;
}

function resolveResourceId(params: Record<string, string | string[]> | undefined) {
  for (const name of RESOURCE_ID_PARAMS) {
    const value = params?.[name];
    if (typeof value === "string") {
      return value;
    }
  }

  return null;
}

export function createAuditTrail(repository: IAuditLogRepository) {
  return (req: Request, res: Response, next: NextFunction) => {
    res.on("finish", () => {
      const action = req.user
        ? resolveAction(req.method, res.statusCode, res.locals.auditReadAction)
        : null;

      if (!req.user || !action) {
        return;
      }

      const userId = req.user.id;
      const route = req.route ? `${req.baseUrl}${req.route.path}` : null;
      const entry = {
        userId,
        action,
        method: req.method,
        route,
        resourceId: res.locals.auditResourceId ?? resolveResourceId(res.locals.requestParams),
        statusCode: res.statusCode,
      };
      const isRead = action === res.locals.auditReadAction;

      const pending = isRead
        ? repository
            .hasRecentEntry(userId, action, new Date(Date.now() - READ_AUDIT_WINDOW_MS))
            .then((recent) => (recent ? undefined : repository.record(entry)))
        : repository.record(entry);

      pending.catch((error: unknown) => {
        console.error("[audit-trail] failed to record entry", {
          action,
          route,
          error: error instanceof Error ? error.message : "unknown error",
        });
      });
    });

    next();
  };
}

export const auditTrail = createAuditTrail(new PrismaAuditLogRepository());
