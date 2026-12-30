import {
  LIST_KEYS,
  loadStatePart,
  getSyncMeta,
  saveFullState,
  upsertRecord,
  applyChanges,
  getEvidenceAsset,
  getEvidenceDataUrl,
  getMaterialPhotoDataUrl,
  getWorkOrderSecurityMeta,
  sanitizeTechnicianEquipmentRecord,
  getUserNotifications,
  saveUserNotifications,
  markUserNotificationsRead,
  recordWorkOrderReviewExit,
  upsertWorkOrderReport,
  findLoginUser,
  getUserProfile,
  updateUserProfile,
  updateUserPassword,
  deletePlans,
  updatePlanStopSchedule,
  deleteRecord,
  getDashboardGoal,
  setDashboardGoal,
  isSessionUserActive,
  createPasswordResetRequest,
  listTrashItems,
  restoreTrashItem,
  ensureRelationalSchema,
  isRelationalSchemaReady,
  checkPersistentRateLimit,
  recordPersistentRateLimitAttempt,
  clearPersistentRateLimit,
  savePushSubscription,
  deletePushSubscription,
  dispatchWebPushForUser,
  exportDatabaseBackup,
  migrateEvidenceToR2Batch
} from './relational-store.js';
import { sendEncryptedWebPush } from './web-push-crypto.js';

const CORS = {
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Cache-Control',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'Pragma': 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
};

const SESSION_COOKIE = 'netops_session';
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const REMEMBER_ME_TTL_SECONDS = 30 * 24 * 60 * 60;
const LOGIN_ATTEMPT_WINDOW_MS = 5 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 15;
const loginAttemptsByIp = new Map();
const HTML_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob: https://cdnjs.cloudflare.com https://cdn.jsdelivr.net",
  "worker-src 'self' blob: https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
  "font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' blob: data: https://api.open-meteo.com https://router.project-osrm.org https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://netops-api.asistencias.workers.dev",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join('; ');

function getClientIpKey(request) {
  return String(
    request.headers.get('cf-connecting-ip')
    || String(request.headers.get('x-forwarded-for') || '').split(',')[0]
    || 'local'
  ).trim() || 'local';
}

function checkLoginRateLimit(ipKey, now = Date.now()) {
  const entry = loginAttemptsByIp.get(ipKey);
  if (!entry) return { limited: false, retryAfter: 0 };
  if (now - entry.windowStart >= LOGIN_ATTEMPT_WINDOW_MS) {
    loginAttemptsByIp.delete(ipKey);
    return { limited: false, retryAfter: 0 };
  }
  if (entry.count >= LOGIN_MAX_ATTEMPTS) {
    const retryAfter = Math.max(1, Math.ceil((LOGIN_ATTEMPT_WINDOW_MS - (now - entry.windowStart)) / 1000));
    return { limited: true, retryAfter };
  }
  return { limited: false, retryAfter: 0 };
}

function recordFailedLoginAttempt(ipKey, now = Date.now()) {
  if (loginAttemptsByIp.size > 500) loginAttemptsByIp.clear();
  const prev = loginAttemptsByIp.get(ipKey);
  if (!prev || now - prev.windowStart >= LOGIN_ATTEMPT_WINDOW_MS) {
    loginAttemptsByIp.set(ipKey, { count: 1, windowStart: now });
  } else {
    prev.count += 1;
  }
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json', ...extraHeaders },
  });
}

function encodeBase64Url(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeBase64Url(value) {
  const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), character => character.charCodeAt(0));
}

async function signSessionPayload(payload, secret) {
  const key = await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{ name:'HMAC',hash:'SHA-256' },false,['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(payload)));
}

function sessionSecret(env) {
  const secret = String(env.AUTH_SECRET || '');
  return secret.length >= 32 ? secret : '';
}

async function createSessionToken(env,user,ttlSeconds=SESSION_TTL_SECONDS) {
  const secret = sessionSecret(env);
  if (!secret) throw new Error('AUTH_SECRET no esta configurado o es demasiado corto');
  const ttl = Number(ttlSeconds) > 0 ? Math.floor(Number(ttlSeconds)) : SESSION_TTL_SECONDS;
  const now = Math.floor(Date.now() / 1000);
  const payload = encodeBase64Url(JSON.stringify({sub:String(user.id||''),name:String(user.name||''),username:String(user.username||''),role:String(user.role||''),iat:now,exp:now+ttl}));
  const signature = encodeBase64Url(await signSessionPayload(payload,secret));
  return {token:`v1.${payload}.${signature}`,expiresAt:new Date((now+ttl)*1000).toISOString(),ttlSeconds:ttl};
}

function readCookie(request,name) {
  for (const cookie of String(request.headers.get('cookie')||'').split(';')) {
    const separator=cookie.indexOf('=');
    if (separator>=0 && cookie.slice(0,separator).trim()===name) return cookie.slice(separator+1).trim();
  }
  return '';
}

function constantTimeEqual(left,right) {
  const a=decodeBase64Url(left); const b=decodeBase64Url(right);
  if (a.length!==b.length) return false;
  let difference=0;
  for (let index=0;index<a.length;index+=1) difference|=a[index]^b[index];
  return difference===0;
}

async function getSession(request,env) {
  const secret=sessionSecret(env);
  const authHeader=String(request.headers.get('authorization')||'').trim();
  const bearerToken=authHeader.toLowerCase().startsWith('bearer ')?authHeader.slice(7).trim():'';
  const token=bearerToken||readCookie(request,SESSION_COOKIE);
  if (!secret||!token) return null;
  const parts=token.split('.');
  if (parts.length!==3||parts[0]!=='v1') return null;
  try {
    const expected=encodeBase64Url(await signSessionPayload(parts[1],secret));
    if (!constantTimeEqual(parts[2],expected)) return null;
    const payload=JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1])));
    if (!payload.sub||!payload.exp||payload.exp<=Math.floor(Date.now()/1000)) return null;
    if (env?.DB && !(await isSessionUserActive(env, payload.sub))) return null;
    return payload;
  } catch { return null; }
}

function sessionCookie(request,token,maxAge=SESSION_TTL_SECONDS) {
  const secure=new URL(request.url).protocol==='https:'?'; Secure':'';
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

function normalizeServerRole(role) {
  const raw = String(role || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (raw === 'admin' || raw === 'administrador') return 'administrador';
  if (raw === 'soporte') return 'soporte';
  if (raw === 'atencion' || raw === 'atencion_clientes' || raw === 'atencion a clientes' || raw === 'atencion_a_clientes') return 'atencion_clientes';
  if (raw === 'tecnico' || raw === 'tecnica') return 'tecnico';
  return raw;
}

function hasRole(session,...roles) {
  const sessionRole = normalizeServerRole(session?.role);
  return roles.some(role => normalizeServerRole(role) === sessionRole);
}

function isTechSession(session) {
  return hasRole(session, 'tecnico') || (!hasRole(session, 'administrador', 'admin', 'soporte', 'atencion_clientes', 'atencion'));
}

function collectPlannedWorkOrderIdsFromChanges(changes) {
  const ids = new Set();
  for (const change of Array.isArray(changes) ? changes : []) {
    if (String(change?.key || '').trim() !== 'weekPlan') continue;
    const weekPlan = change?.value && typeof change.value === 'object' ? change.value : null;
    if (!weekPlan) continue;
    for (const scope of Object.values(weekPlan)) {
      if (!scope || typeof scope !== 'object') continue;
      for (const value of Object.values(scope)) {
        if (Array.isArray(value)) {
          for (const item of value) {
            if (Array.isArray(item?.stops)) {
              for (const stop of item.stops) {
                if (Array.isArray(stop?.detailIds)) stop.detailIds.forEach(id => id && ids.add(String(id)));
              }
            } else if (Array.isArray(item?.detailIds)) {
              item.detailIds.forEach(id => id && ids.add(String(id)));
            }
          }
        }
      }
    }
  }
  return ids;
}

function isPrincipalAdministrator(session, env = {}) {
  if (!hasRole(session, 'administrador', 'admin')) return false;
  const restrictedUser = String(env?.PRINCIPAL_ADMIN_USER || '').trim().toLowerCase();
  if (!restrictedUser) return true;
  return String(session?.username || '').trim().toLowerCase() === restrictedUser;
}

function hasTrustedOrigin(request) {
  const origin=String(request.headers.get('origin')||'').trim();
  if (!origin || origin===new URL(request.url).origin) return true;
  return false;
}

function forbidden(requestId) {
  return json({ok:false,success:false,error:'No tienes permiso para realizar esta operacion',errorType:'AUTORIZACION',errorCode:'FORBIDDEN',requestId},403);
}

function isDetailCompletionAuditAction(action) {
  const normalized = String(action || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return /complet|termin|marc.*listo|marc.*hecho|resolv|solucion|resuelto|concl|cerr|confirm.*cierre|envi.*concluir/.test(normalized);
}

function canWriteCollection(session, listKey) {
  if (hasRole(session, 'administrador', 'admin')) return true;
  const key = String(listKey || '').trim();
  if (key === 'users') return false;
  if (hasRole(session, 'soporte')) return true;
  if (hasRole(session, 'atencion_clientes')) {
    return !['routes', 'technicians', 'users'].includes(key);
  }
  // Técnico: no puede modificar usuarios, técnicos, rutas ni nodos directamente;
  // las actualizaciones de equipo quedan restringidas a material de torre en equipos existentes.
  return !['users', 'technicians', 'routes', 'nodes'].includes(key);
}

async function assertWorkOrderWriteAllowed(env, session, rec, requestId, { reportEndpoint = false, plannedWorkOrderIds = null } = {}) {
  if (!rec || typeof rec !== 'object') return null;
  if (hasRole(session, 'administrador', 'admin')) return null;
  const existing = rec.id ? await getWorkOrderSecurityMeta(env, rec.id) : null;
  const detailKind = String(rec.detailKind || existing?.detail_kind || 'physical').trim().toLowerCase();
  const isTech = isTechSession(session);

  if (isTech && rec.deletedAt && !existing?.deleted_at) {
    return forbidden(requestId);
  }

  const assignedToSession = Boolean(
    session?.sub
    && String(existing?.assigned_user_id || rec.assignedUserId || rec.assignedTo || '') === String(session.sub)
  );
  const assignedToPlan = Boolean(
    Number(existing?.is_in_plan) > 0
    || (plannedWorkOrderIds instanceof Set && rec.id && plannedWorkOrderIds.has(String(rec.id)))
  );

  if (isTech && detailKind === 'network' && !assignedToPlan && !assignedToSession) {
    return forbidden(requestId);
  }

  if (isTech && detailKind === 'residential') {
    const incomingRes = rec.technicianReport?.residentialInstallation;
    if (incomingRes && typeof incomingRes === 'object' && Object.prototype.hasOwnProperty.call(incomingRes, 'ip')) {
      const incomingIp = String(incomingRes.ip || '').trim();
      const existingIp = String(existing?.residential_ip || '').trim();
      if (incomingIp && incomingIp !== existingIp) {
        return json({
          ok: false,
          success: false,
          error: 'Solo Soporte técnico o Administrador pueden asignar o editar la IP.',
          errorType: 'AUTORIZACION',
          errorCode: 'IP_ROLE_RESTRICTED',
          requestId
        }, 403);
      }
    }
  }

  if (reportEndpoint && detailKind === 'network') {
    const targetRole = String(existing?.target_role || rec.targetRole || '').trim().toLowerCase();
    const originRole = String(existing?.origin_role || rec.originRole || '').trim().toLowerCase();
    const isTargetAttention = targetRole === 'atencion_clientes' || targetRole === 'atencion' || originRole === 'soporte';
    if (hasRole(session, 'soporte') && isTargetAttention) {
      return forbidden(requestId);
    }
    if (hasRole(session, 'atencion_clientes', 'atencion') && !isTargetAttention) {
      return forbidden(requestId);
    }
  }

  return null;
}

function sanitizeDataForSession(data,session) {
  if (!data||typeof data!=='object'||hasRole(session,'administrador','admin','soporte')) return data;
  if (Array.isArray(data.users)) data.users=hasRole(session,'atencion_clientes')?data.users.filter(user=>['tecnico','administrador','admin','soporte','atencion_clientes','atencion'].includes(String(user.role||'').toLowerCase())):data.users.filter(user=>String(user.id||'')===String(session.sub||''));
  if (Array.isArray(data.auditLog)) {
    data.auditLog = hasRole(session,'atencion_clientes')
      ? data.auditLog.filter(item => isDetailCompletionAuditAction(item?.action) || String(item.byRole||'').toLowerCase()==='tecnico')
      : data.auditLog.filter(item => isDetailCompletionAuditAction(item?.action) || String(item.byId||'')===String(session.sub||''));
  }
  return data;
}

function classifyApiError(error) {
  if (error?.status === 409 || error?.code === 'CONFLICT_STALE_RECORD') {
    return {
      type: error.type || 'CONFLICTO',
      code: error.code || 'CONFLICT_STALE_RECORD',
      status: 409,
      userMessage: error.message,
      latestRecord: error.latestRecord || null
    };
  }
  if (error?.status && (error?.type || error?.syncType)) {
    return { type: error.type || error.syncType, code: error.code || 'VALIDATION_FAILED', status: error.status, userMessage: error.message };
  }
  if (error?.status === 400 || error?.syncType === 'DATOS_INVALIDOS') {
    return { type: 'DATOS_INVALIDOS', code: error.code || 'INVALID_DATA', status: 400, userMessage: error.message };
  }
  const message = String(error?.message || error || 'Error desconocido');
  const lower = message.toLowerCase();
  if (lower.includes('unique constraint failed: users.username') || (lower.includes('sqlite_constraint_unique') && lower.includes('username'))) {
    return {
      type: 'DATOS_INVALIDOS',
      code: 'USERNAME_ALREADY_EXISTS',
      status: 400,
      userMessage: 'El nombre de usuario ya está registrado en la base de datos. Por favor elige otro.'
    };
  }
  if (error instanceof SyntaxError || lower.includes('json') || lower.includes('ya está en uso') || lower.includes('ya existe') || lower.includes('obligatorio')) {
    return { type:'DATOS_INVALIDOS', code:'INVALID_DATA', status:400, userMessage: message };
  }
  if (lower.includes('d1') || lower.includes('sqlite') || lower.includes('sql') || lower.includes('constraint') || lower.includes('foreign key')) {
    return { type:'BASE_DE_DATOS', code:'D1_OPERATION_FAILED', status:500 };
  }
  return { type:'SERVIDOR', code:'WORKER_OPERATION_FAILED', status:500 };
}

function dataUrlToImageResponse(dataUrl) {
  const match = String(dataUrl || '').match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
  if (!match) return json({ ok: false, error: 'Evidencia invalida' }, 404);
  const bytes = Uint8Array.from(atob(match[2]), ch => ch.charCodeAt(0));
  return new Response(bytes, {
    headers: {
      ...CORS,
      'Content-Type': match[1],
      'Cache-Control': 'private, max-age=86400, immutable'
    }
  });
}

async function recordSuccessfulLogin(env, user, request) {
  if (!user) return;
  try {
    await upsertRecord(env, 'auditLog', {
      id: `au-login-${crypto.randomUUID()}`,
      action: 'inició sesión',
      at: new Date().toISOString(),
      byId: String(user.id || ''),
      byName: String(user.name || user.username || 'Usuario'),
      byUsername: String(user.username || ''),
      byRole: String(user.role || ''),
      targetId: 'platform-login',
      targetName: 'Acceso a la plataforma',
      targetType: 'sesión',
      userAgent: String(request.headers.get('user-agent') || '')
    });
  } catch (error) {
    console.error('No se pudo registrar el inicio de sesión', error);
  }
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });

    const url = new URL(request.url);
    const isApiRequest = url.pathname.startsWith('/api/');

    if (!isApiRequest) {
      if (url.pathname === '/tecnico-ruta.html') {
        const dest = new URL(`/planificar.html${url.search}`, url.origin);
        return Response.redirect(dest.toString(), 302);
      }
      if (url.pathname === '/usuarios.html') {
        const dest = new URL('/tecnicos.html', url.origin);
        return Response.redirect(dest.toString(), 302);
      }
      if (env.ASSETS) {
        const assetResponse = await env.ASSETS.fetch(request);
        const headers = new Headers(assetResponse.headers);
        const contentType = String(headers.get('content-type') || '').toLowerCase();
        const isHtml = url.pathname === '/' || url.pathname.endsWith('.html') || contentType.includes('text/html');
        headers.set('Cache-Control', !assetResponse.ok
          ? 'no-store'
          : isHtml
            ? 'no-cache, must-revalidate'
            : 'public, max-age=3600, stale-while-revalidate=86400');
        headers.set('X-Content-Type-Options', 'nosniff');
        headers.set('Referrer-Policy', 'same-origin');
        if (isHtml && assetResponse.ok) {
          headers.set('X-Frame-Options', 'DENY');
          headers.set('Content-Security-Policy', HTML_CSP);
        }
        headers.delete('Pragma');
        return new Response(assetResponse.body, {
          status: assetResponse.status,
          statusText: assetResponse.statusText,
          headers
        });
      }
      return json({ error: 'Ruta no encontrada' }, 404);
    }

    const requestId = request.headers.get('cf-ray') || crypto.randomUUID();
    try {
      if (request.method === 'POST' && !hasTrustedOrigin(request)) {
        return json({ok:false,success:false,error:'Origen de solicitud no permitido',errorType:'AUTORIZACION',errorCode:'ORIGIN_NOT_ALLOWED',requestId},403);
      }
      const skipSchemaInit =
        url.pathname === '/api/ping' ||
        url.pathname === '/api/session' ||
        url.pathname === '/api/logout' ||
        url.pathname === '/api/sync-meta' ||
        url.pathname.startsWith('/api/evidence/') ||
        url.pathname.startsWith('/api/material-photo/');
      if (!skipSchemaInit && env?.SKIP_RUNTIME_DDL !== '1' && !isRelationalSchemaReady()) {
        try {
          await ensureRelationalSchema(env);
        } catch (schemaErr) {
          console.warn('[Worker] ensureRelationalSchema error:', schemaErr?.message || schemaErr);
        }
      }
      if (request.method === 'POST' && url.pathname === '/api/login') {
        if (!sessionSecret(env)) {
          return json({success:false,message:'El acceso seguro no esta configurado',errorType:'CONFIGURACION',errorCode:'AUTH_SECRET_MISSING',requestId},503);
        }
        const ipKey = getClientIpKey(request);
        const limitState = (await checkPersistentRateLimit(env, `login:${ipKey}`, LOGIN_ATTEMPT_WINDOW_MS, LOGIN_MAX_ATTEMPTS)) || checkLoginRateLimit(ipKey);
        if (limitState.limited) {
          return json({
            success: false,
            message: `Demasiados intentos fallidos. Espera ${limitState.retryAfter} segundos antes de intentar de nuevo.`,
            errorType: 'SEGURIDAD',
            errorCode: 'TOO_MANY_ATTEMPTS',
            requestId
          }, 429, { 'Retry-After': String(limitState.retryAfter) });
        }
        const body = await request.json();
        const username = String(body.username || '').trim();
        const password = String(body.password || '').trim();
        const rememberMe = Boolean(body.rememberMe);
        const sessionTtl = rememberMe ? REMEMBER_ME_TTL_SECONDS : SESSION_TTL_SECONDS;
        const found = await findLoginUser(env, username, password);
        if (found) {
          loginAttemptsByIp.delete(ipKey);
          await clearPersistentRateLimit(env, `login:${ipKey}`);
          const session = await createSessionToken(env, found, sessionTtl);
          const auditPromise = recordSuccessfulLogin(env, found, request);
          if (ctx?.waitUntil) ctx.waitUntil(auditPromise);
          else await auditPromise;
          return json({success:true,token:'active',expiresAt:session.expiresAt,rememberMe,user:found},200,{'Set-Cookie':sessionCookie(request,session.token,sessionTtl)});
        }

        const recorded = await recordPersistentRateLimitAttempt(env, `login:${ipKey}`, LOGIN_ATTEMPT_WINDOW_MS);
        if (!recorded) recordFailedLoginAttempt(ipKey);
        return json({ success: false, message: 'Usuario o contraseña incorrectos' }, 401);
      }

      if (request.method === 'POST' && url.pathname === '/api/password-reset-request') {
        const ipKey = `reset:${getClientIpKey(request)}`;
        const limitState = (await checkPersistentRateLimit(env, ipKey, LOGIN_ATTEMPT_WINDOW_MS, LOGIN_MAX_ATTEMPTS)) || checkLoginRateLimit(ipKey);
        if (limitState.limited) {
          return json({
            ok: false,
            error: `Demasiadas solicitudes. Espera ${limitState.retryAfter} segundos.`,
            errorType: 'SEGURIDAD',
            errorCode: 'TOO_MANY_ATTEMPTS',
            requestId
          }, 429, { 'Retry-After': String(limitState.retryAfter) });
        }
        const recorded = await recordPersistentRateLimitAttempt(env, ipKey, LOGIN_ATTEMPT_WINDOW_MS);
        if (!recorded) recordFailedLoginAttempt(ipKey);
        const body = await request.json();
        await createPasswordResetRequest(env, body?.username, body?.note);
        return json({
          ok: true,
          message: 'Si el usuario existe y está activo, se notificó al administrador para restablecer tu contraseña.'
        });
      }

      if (request.method === 'POST' && url.pathname === '/api/logout') {
        return json({ok:true},200,{'Set-Cookie':sessionCookie(request,'',0)});
      }

      if (url.pathname === '/api/ping') {
        const meta = await getSyncMeta(env);
        return json({ok:true,time:new Date().toISOString(),storage:'relational-v3',updatedAt:meta.updatedAt});
      }

      const session = await getSession(request,env);
      if (!session) {
        return json({ok:false,success:false,error:'La sesion vencio o no es valida',errorType:'AUTENTICACION',errorCode:'UNAUTHORIZED',requestId},401,{'Set-Cookie':sessionCookie(request,'',0)});
      }

      if (request.method === 'GET' && url.pathname === '/api/session') {
        return json({ok:true,user:{id:session.sub,name:session.name,username:session.username,role:session.role},expiresAt:new Date(session.exp*1000).toISOString()});
      }

      if (request.method === 'GET' && url.pathname === '/api/notifications') {
        const notifications = await getUserNotifications(env, session.sub);
        return json({ ok: true, notifications });
      }

      if (request.method === 'POST' && url.pathname === '/api/notifications') {
        const body = await request.json();
        const targetUid = String(body?.targetUserId || '').trim();
        const canNotifyOther = targetUid && targetUid !== session.sub && hasRole(session, 'administrador', 'admin', 'soporte', 'atencion_clientes');
        const effectiveUid = canNotifyOther ? targetUid : session.sub;
        const incomingList = body?.notifications || body?.notification || body;
        const notifications = await saveUserNotifications(env, effectiveUid, incomingList);
        if (env?.VAPID_PUBLIC_KEY && env?.VAPID_PRIVATE_KEY) {
          const latest = Array.isArray(incomingList) ? incomingList[0] : (incomingList && typeof incomingList === 'object' ? incomingList : null);
          if (latest && !latest.read && !latest.readAt) {
            const pushJob = dispatchWebPushForUser(env, effectiveUid, {
              title: latest.title || 'WiFiMex NetOps',
              body: latest.message || 'Tienes una notificación operativa.',
              orderId: latest.orderId || '',
              url: latest.orderId ? `/ordenes.html?detailKind=network&orderId=${encodeURIComponent(latest.orderId)}` : '/ordenes.html?detailKind=network'
            }, sendEncryptedWebPush);
            if (ctx?.waitUntil) ctx.waitUntil(pushJob);
          }
        }
        return json({ ok: true, notifications });
      }

      if (request.method === 'GET' && url.pathname === '/api/push/public-key') {
        const pub = String(env?.VAPID_PUBLIC_KEY || '').trim();
        const priv = String(env?.VAPID_PRIVATE_KEY || '').trim();
        return json({ ok: true, enabled: Boolean(pub && priv), publicKey: pub });
      }

      if (request.method === 'POST' && url.pathname === '/api/push/subscribe') {
        const body = await request.json();
        const result = await savePushSubscription(env, session.sub, body?.subscription || body, request.headers.get('user-agent') || '');
        return json(result);
      }

      if (request.method === 'POST' && url.pathname === '/api/push/unsubscribe') {
        const body = await request.json();
        const result = await deletePushSubscription(env, session.sub, body?.endpoint || '');
        return json(result);
      }

      if (request.method === 'POST' && url.pathname === '/api/notifications/read') {
        const body = await request.json();
        const result = await markUserNotificationsRead(env, session.sub, {
          ids: body?.ids,
          orderId: body?.orderId,
          all: Boolean(body?.all)
        });
        return json(result);
      }

      if (request.method === 'GET' && url.pathname === '/api/profile') {
        const profile = await getUserProfile(env, session.sub);
        if (!profile) {
          return json({ok:false,error:'Usuario no encontrado',errorType:'DATOS_INVALIDOS',errorCode:'USER_NOT_FOUND',requestId},404);
        }
        return json({ok:true,profile,user:profile});
      }

      if (request.method === 'POST' && url.pathname === '/api/profile') {
        const body = await request.json();
        const result = await updateUserProfile(env, session.sub, body || {});
        const nextProfile = result.profile;
        const headers = {};
        if (nextProfile && (nextProfile.name !== session.name || nextProfile.username !== session.username)) {
          const currentTtl = (Number(session.exp) - Number(session.iat)) > SESSION_TTL_SECONDS ? REMEMBER_ME_TTL_SECONDS : SESSION_TTL_SECONDS;
          const refreshed = await createSessionToken(env, nextProfile, currentTtl);
          headers['Set-Cookie'] = sessionCookie(request, refreshed.token, currentTtl);
        }
        return json({ok:true,time:result.time,profile:nextProfile,user:nextProfile},200,headers);
      }

      if (request.method === 'POST' && url.pathname === '/api/profile/password') {
        const body = await request.json();
        const currentPassword = String(body?.currentPassword || '').trim();
        const newPassword = String(body?.newPassword || '').trim();
        const confirmPassword = body?.confirmPassword !== undefined ? String(body.confirmPassword || '').trim() : null;
        if (confirmPassword !== null && newPassword !== confirmPassword) {
          return json({ok:false,error:'La confirmación de contraseña no coincide.',errorType:'DATOS_INVALIDOS',errorCode:'PASSWORD_MISMATCH',requestId},400);
        }
        const result = await updateUserPassword(env, session.sub, currentPassword, newPassword);
        return json({ok:true,time:result.time,message:'Contraseña actualizada correctamente.'});
      }

      if (request.method === 'GET' && url.pathname === '/api/data') {
        const part = String(url.searchParams.get('part') || '').trim();
        if (!part) {
          return json({
            ok: false,
            error: 'La carga completa de datos fue deshabilitada para proteger el Worker. Actualiza la pagina para usar la carga por secciones.',
            errorType: 'DATOS_INVALIDOS',
            errorCode: 'DATA_PART_REQUIRED',
            requestId
          }, 400);
        }
        const page = {};
        for (const key of ['offset','limit','paged','windowed','scoped','id','q','status','type','zone','priority','category','creator','sort','stockStatus','from','to','user','action','role','includeRelated','includeMapCatalog','equipmentIds','nodeIds','north','south','east','west','detailKind','residentialView']) {
          const value = url.searchParams.get(key);
          if (value !== null && value !== '') page[key] = value;
        }
        if (part === 'audit') {
          page.viewerRole = String(session.role||'').trim().toLowerCase()==='admin'?'administrador':String(session.role||'').trim().toLowerCase();
          page.viewerId = session.sub;
          page.hidePrincipal = '1';
        }
        if (part === 'people') {
          page.hidePrincipal = '1';
        }
        if (part === 'planning') {
          page.viewerRole = String(session.role||'').trim().toLowerCase()==='admin'?'administrador':String(session.role||'').trim().toLowerCase();
          page.viewerId = [session.sub, session.username, session.name].filter(Boolean).join(',');
        }
        const data = sanitizeDataForSession(await loadStatePart(env,part,page),session);
        if (url.searchParams.get('includeSyncMeta') === '1' && !data.syncMeta) {
          data.syncMeta = await getSyncMeta(env);
        }
        data.__serverTime = new Date().toISOString();
        return json(data);
      }

      if (request.method === 'GET' && url.pathname === '/api/sync-meta') {
        return json({ ok: true, ...(await getSyncMeta(env)) });
      }

      if (request.method === 'GET' && url.pathname === '/api/dashboard-goal') {
        if (!hasRole(session,'administrador','admin','soporte','atencion_clientes')) return forbidden(requestId);
        return json({ok:true,...(await getDashboardGoal(env))});
      }

      if (request.method === 'POST' && url.pathname === '/api/dashboard-goal') {
        if (!isPrincipalAdministrator(session, env)) return forbidden(requestId);
        const body=await request.json();
        const monthlyGoal=Number(body?.monthlyGoal);
        if(!Number.isInteger(monthlyGoal)||monthlyGoal<1||monthlyGoal>100000) return json({ok:false,error:'La meta mensual debe ser un entero entre 1 y 100000',errorType:'DATOS_INVALIDOS',errorCode:'INVALID_DASHBOARD_GOAL',requestId},400);
        return json({ok:true,...(await setDashboardGoal(env,monthlyGoal))});
      }

      if (request.method === 'GET' && url.pathname.startsWith('/api/evidence/')) {
        const id = decodeURIComponent(url.pathname.replace('/api/evidence/', ''));
        const asset = await getEvidenceAsset(env, id);
        if (!asset) return json({ ok:false,error:'Evidencia no encontrada' },404);
        if (asset.body) {
          return new Response(asset.body, {
            headers: {
              ...CORS,
              'Content-Type': asset.contentType || 'image/jpeg',
              'Cache-Control': 'private, max-age=86400, immutable'
            }
          });
        }
        return dataUrlToImageResponse(asset.dataUrl || await getEvidenceDataUrl(env, id));
      }

      if (request.method === 'GET' && url.pathname.startsWith('/api/material-photo/')) {
        const id = decodeURIComponent(url.pathname.replace('/api/material-photo/', ''));
        const dataUrl = await getMaterialPhotoDataUrl(env, id);
        if (!dataUrl) return json({ ok:false,error:'Foto de material no encontrada' },404);
        return dataUrlToImageResponse(dataUrl);
      }

      if (request.method === 'POST' && url.pathname === '/api/work-orders/review-exit') {
        if (!hasRole(session,'administrador','admin','soporte','atencion_clientes')) return forbidden(requestId);
        const body = await request.json();
        const result = await recordWorkOrderReviewExit(env,body?.orderId,{id:session.sub,name:session.name,username:session.username});
        return json({ok:true,...result});
      }

      if (request.method === 'POST' && url.pathname === '/api/data') {
        if (!hasRole(session,'administrador','admin','soporte')) return forbidden(requestId);
        const body = await request.json();
        if(Object.prototype.hasOwnProperty.call(body||{},'users')&&!hasRole(session,'administrador','admin')) return forbidden(requestId);
        const time = await saveFullState(env, body || {});
        return json({ ok:true,time });
      }

      if (request.method === 'POST' && url.pathname === '/api/record') {
        const body = await request.json();
        const listKey = String(body?.listKey || '').trim();
        const record = body?.record;
        if (!LIST_KEYS.has(listKey) || !record || typeof record !== 'object' || !record.id) {
          return json({ ok:false,error:'Parametros invalidos',errorType:'DATOS_INVALIDOS',errorCode:'INVALID_RECORD',requestId },400);
        }
        if (!canWriteCollection(session, listKey)) return forbidden(requestId);
        let finalRecord = record;
        if (listKey === 'equipment' && isTechSession(session)) {
          finalRecord = await sanitizeTechnicianEquipmentRecord(env, record);
          if (!finalRecord) return forbidden(requestId);
        }
        if (listKey === 'workOrders') {
          const authCheck = await assertWorkOrderWriteAllowed(env, session, finalRecord, requestId);
          if (authCheck) return authCheck;
        }
        const result = await upsertRecord(env,listKey,finalRecord);
        return json({ ok:true,time:result.time,record:result.record });
      }

      if (request.method === 'POST' && url.pathname === '/api/delete-record') {
        const body = await request.json();
        const listKey = String(body?.listKey || '').trim();
        const isAdmin = hasRole(session, 'administrador', 'admin');
        const supportAllowed = hasRole(session, 'soporte') && ['routes', 'deletionRequests'].includes(listKey);
        if (!isAdmin && !supportAllowed) return forbidden(requestId);
        const time = await deleteRecord(env, listKey, String(body?.id || ''));
        return json({ ok: true, time });
      }

      if (request.method === 'POST' && url.pathname === '/api/work-order-report') {
        if (!canWriteCollection(session, 'workOrders')) return forbidden(requestId);
        const body = await request.json();
        const authCheck = await assertWorkOrderWriteAllowed(env, session, body?.workOrder, requestId, { reportEndpoint: true });
        if (authCheck) return authCheck;
        const result = await upsertWorkOrderReport(env, body?.workOrder);
        return json({ ok:true,time:result.time,workOrder:result.record });
      }

      if (request.method === 'POST' && url.pathname === '/api/changes') {
        const body = await request.json();
        const rawChanges = Array.isArray(body?.changes) ? body.changes : [];
        if (rawChanges.some(change => !canWriteCollection(session, change?.key))) return forbidden(requestId);
        const plannedWorkOrderIds = collectPlannedWorkOrderIdsFromChanges(rawChanges);
        const isTech = isTechSession(session);
        const changes = [];
        for (const change of rawChanges) {
          const key = String(change?.key || '').trim();
          if (key === 'workOrders') {
            const recs = Array.isArray(change.records) ? change.records : [];
            for (const rec of recs) {
              const authCheck = await assertWorkOrderWriteAllowed(env, session, rec, requestId, { plannedWorkOrderIds });
              if (authCheck) return authCheck;
            }
            changes.push(change);
          } else if (key === 'equipment' && isTech) {
            const recs = Array.isArray(change.records) ? change.records : [];
            const sanitizedRecs = [];
            for (const rec of recs) {
              const sanitized = await sanitizeTechnicianEquipmentRecord(env, rec);
              if (!sanitized) return forbidden(requestId);
              sanitizedRecs.push(sanitized);
            }
            changes.push({ ...change, records: sanitizedRecs });
          } else {
            changes.push(change);
          }
        }
        const result = await applyChanges(env, changes);
        return json({ ok:true,time:result.time,touched:result.touched });
      }

      if (request.method === 'POST' && url.pathname === '/api/plans/delete') {
        if (!hasRole(session,'administrador','admin','soporte')) return forbidden(requestId);
        const body = await request.json();
        const ids = Array.isArray(body?.ids) ? body.ids : [];
        if (!ids.length) return json({ ok:false,error:'Debes indicar al menos un plan',errorType:'DATOS_INVALIDOS',errorCode:'MISSING_PLAN_IDS',requestId },400);
        const result = await deletePlans(env,ids);
        return json({ ok:true,time:result.time,deletedIds:result.deletedIds });
      }

      if (request.method === 'POST' && url.pathname === '/api/plans/stop-schedule') {
        if (!hasRole(session,'administrador','admin','soporte')) return forbidden(requestId);
        const body = await request.json();
        const result = await updatePlanStopSchedule(env,body?.planId,body?.stopId,body?.scheduledDate,body?.position);
        return json({ok:true,time:result.time,stop:result.stop});
      }

      if (request.method === 'GET' && url.pathname === '/api/trash') {
        if (!hasRole(session,'administrador','admin')) return forbidden(requestId);
        const items = await listTrashItems(env);
        return json({ ok: true, items });
      }

      if (request.method === 'POST' && url.pathname === '/api/trash/restore') {
        if (!hasRole(session,'administrador','admin')) return forbidden(requestId);
        const body = await request.json();
        const result = await restoreTrashItem(env, body?.listKey, body?.id, {
          id: session.sub, name: session.name, username: session.username, role: session.role
        });
        return json(result);
      }

      if (request.method === 'GET' && url.pathname === '/api/admin/export-backup') {
        if (!hasRole(session, 'administrador', 'admin')) return forbidden(requestId);
        const backup = await exportDatabaseBackup(env);
        const dateTag = new Date().toISOString().slice(0, 10);
        return json(backup, 200, {
          'Content-Disposition': `attachment; filename="wifimex-respaldo-${dateTag}.json"`
        });
      }

      if (request.method === 'POST' && url.pathname === '/api/admin/migrate-evidence-r2') {
        if (!hasRole(session, 'administrador', 'admin')) return forbidden(requestId);
        const body = await request.json().catch(() => ({}));
        const result = await migrateEvidenceToR2Batch(env, { limit: body?.limit });
        return json(result);
      }

      return json({ error: 'Ruta no encontrada' }, 404);
    } catch (err) {
      const failure = classifyApiError(err);
      const finalErrorMessage = failure.userMessage || err?.message || String(err);
      console.error(JSON.stringify({ event:'api_error',requestId,path:url.pathname,errorType:failure.type,errorCode:failure.code,message:finalErrorMessage }));
      return json({
        ok:false,
        success:false,
        error:finalErrorMessage,
        errorType:failure.type,
        errorCode:failure.code,
        requestId,
        ...(failure.latestRecord ? { latestRecord: failure.latestRecord } : {})
      }, failure.status);
    }
  }
};
