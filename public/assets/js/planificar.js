const GENERAL_PLAN_DAY = { id: 'general', label: 'General' };
const SHARED_PLAN_ID = '__shared__';
const PLAN_DAYS = [
    GENERAL_PLAN_DAY,
    { id: 'lunes', label: 'Lunes' },
    { id: 'martes', label: 'Martes' },
    { id: 'miercoles', label: 'Miercoles' },
    { id: 'jueves', label: 'Jueves' },
    { id: 'viernes', label: 'Viernes' },
    { id: 'sabado', label: 'Sabado' },
    { id: 'domingo', label: 'Domingo' }
];

let selectedTechId = '';
let selectedDay = 'general';
let selectedGeneralPlanId = 'general-1';
let selectedCalendarDate = '';
let selectedEquipmentId = '';
let planMap = null;
let planRouteLayer = null;
let planRouteRenderId = 0;
let planRouteRenderAt = 0;  // timestamp del último render de ruta iniciado
let planMarkers = [];
let planAntennaMarkers = [];
let planMapExpanded = false;
let planFullscreenMap = null;
let planFullscreenLayerGroup = null;
let planFullscreenRouteLayer = null;
let planFullscreenDirectRouteLayer = null;
let planFullscreenLinkLayer = null;
let planFullscreenMarkerLayer = null;
let planFullscreenEntityMarkers = [];
let planFullscreenLabelRaf = 0;
let planFullscreenRouteRenderId = 0;
let planFullscreenNamesVisible = false;
let planFullscreenStopNamesVisible = false;
let planFullscreenIconsMode = false;
const planRoadRouteCache = new Map();
const planRoadRouteInFlight = new Map();
let captureMap = null;
let captureMarker = null;
let editingStopContext = null;
let routeFullMap = null;
let routeFullLayer = null;
let routeFullMarkers = [];
let technicianDayMap = null;
let technicianDayMapLayer = null;
let currentPlanTechRouteLink = '';
let lastFocusedStartedStopId = '';
const expandedResolvedStops = new Set();
let planCardDisplayMode = 'all';
let activePlanCardIndex = 0;
let expandedPendingStopId = '';
const collapsedTechnicianStopIds = new Set();
let expandedCompletedStopId = '';
const planEvidenceGalleries = new Map();
let technicianInstallationPhotos = [];
let technicianNewEntryMode = 'installation';
let technicianInstallationSelectedNodeId = '';
let adminPlannerWeekStart = '';
let planCalendarExpanded = false;
let adminWeekMapScope = 'general';
let adminWeekRouteMap = null;
let adminWeekRouteLayer = null;
let adminWeekRouteRenderId = 0;
let technicianSummaryMode = 'day';
let technicianCompletionDetailId = '';
let technicianCompletionPhotos = [];
let technicianModemSerialPhoto = '';
let technicianModemContractPhotos = [];
let technicianModemContractDetected = null;
let technicianContractOcrPromise = null;
let technicianResidentialCompletionPhotos = { password: '', contract: '', payment: '', modem: '', installation: [] };
let pendingPlanAssignmentResolver = null;

function isPlanReadOnly() {
    return isTechnicianPlanView();
}

function canManagePlanStops() {
    return typeof userHasRole === 'function' && userHasRole('administrador', 'admin', 'soporte');
}

function canAssignPlanTechnicians() {
    return canManagePlanStops() && !isTechnicianPlanView();
}

function isTechnicianPlanView() {
    if (typeof window !== 'undefined' && window.location && window.location.search) {
        const params = new URLSearchParams(window.location.search);
        const v = (params.get('view') || '').toLowerCase().trim();
        if (v === 'tecnico' || v === 'tech' || v === 'mobile' || v === 'celular') return true;
        if (v === 'admin' || v === 'desktop' || v === 'pc') return false;
    }

    const isMobileScreen = typeof window !== 'undefined' && (
        (typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= 768) ||
        (window.matchMedia && window.matchMedia('(max-width: 768px)').matches)
    );

    if (typeof userHasRole === 'function' && userHasRole('tecnico')) return true;

    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    const role = typeof normalizeRole === 'function' ? normalizeRole(user?.role) : String(user?.role || '').toLowerCase().trim();
    if (role === 'tecnico') return true;

    const isAdminOrOffice = role === 'administrador' || role === 'admin' || role === 'soporte' || role === 'atencion_clientes' ||
        (typeof userHasRole === 'function' && userHasRole('administrador', 'admin', 'soporte', 'atencion_clientes'));

    if (isAdminOrOffice) {
        return Boolean(isMobileScreen);
    }

    if (typeof document !== 'undefined' && document.body && (
        document.body.classList.contains('plan-technician-view') ||
        (document.body.dataset && document.body.dataset.techView)
    )) {
        return true;
    }

    const username = (user?.username || '').toLowerCase();
    const name = (user?.name || '').toLowerCase();
    const userId = String(user?.id || '');
    if (Array.isArray(state?.technicians) && state.technicians.some(t =>
        !t.deletedAt && (
            (userId && String(t.userId || '') === userId) ||
            (t.id && String(t.id) === userId) ||
            (username && (t.usuario || '').toLowerCase() === username) ||
            (name && (t.nombre || '').toLowerCase() === name)
        )
    )) {
        return true;
    }

    return Boolean(isMobileScreen);
}

function getLoggedTechnicianId() {
    if (!isTechnicianPlanView()) return '';
    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    const username = normalizeName(user?.username || '');
    const userDisplayName = normalizeName(user?.name || '');
    const userFirstName = userDisplayName.split(' ')[0] || '';
    const userId = String(user?.id || '').trim();

    const generalPlans = (state.weekPlan?.[SHARED_PLAN_ID]?._generalPlans || []).filter(p => p && !p.deletedAt);
    const planHasTechId = id => {
        const clean = String(id || '').trim();
        if (!clean) return false;
        return generalPlans.some(p =>
            String(p.assignedTechId || '').trim() === clean ||
            (Array.isArray(p.assignedTechIds) && p.assignedTechIds.map(String).includes(clean))
        );
    };

    // 1. Buscar TODOS los registros de técnicos que correspondan al usuario logueado
    const matchingTechs = (state.technicians || []).filter(tech => {
        if (!tech || tech.deletedAt) return false;
        const tName = normalizeName(tech.nombre || tech.name || '');
        const tUser = normalizeName(tech.usuario || '');
        return (
            (userId && String(tech.userId || '') === userId) ||
            (tech.id && String(tech.id) === userId) ||
            (username && tUser === username) ||
            (username && normalizeName(tech.nombre || tech.name || '') === username) ||
            (userDisplayName && normalizeName(tech.nombre || tech.name || '') === userDisplayName) ||
            (userDisplayName && userDisplayName.length >= 3 && tName && (tName.includes(userDisplayName) || userDisplayName.includes(tName))) ||
            (userFirstName && userFirstName.length >= 3 && tName && (tName === userFirstName || tName.startsWith(`${userFirstName} `)))
        );
    });

    // Si hay múltiples registros para el mismo técnico, priorizar el que realmente tiene un plan asignado
    if (matchingTechs.length > 0) {
        const withAssignedPlan = matchingTechs.find(t => planHasTechId(t.id) || (t.userId && planHasTechId(t.userId)));
        const chosen = withAssignedPlan || matchingTechs[0];
        if (chosen && chosen.id) return String(chosen.id);
    }

    // 2. Si no se encontró en técnicos, buscar en planes generales reales (weekPlan.__shared__._generalPlans)
    const matchingPlan = generalPlans.find(plan => {
        const assignedIds = [plan.assignedTechId, ...(Array.isArray(plan.assignedTechIds) ? plan.assignedTechIds : [])].filter(Boolean).map(String);
        if (userId && assignedIds.includes(userId)) return true;
        const pName = normalizeName(plan.name || '');
        const pTechName = normalizeName(plan.assignedTechName || plan.technician || '');
        return (username && (pName.includes(username) || pTechName.includes(username))) ||
            (userDisplayName && userDisplayName.length >= 3 && (pName.includes(userDisplayName) || pTechName.includes(userDisplayName))) ||
            (userFirstName && userFirstName.length >= 3 && (pName.includes(userFirstName) || pTechName.includes(userFirstName)));
    });
    if (matchingPlan) {
        const assignedId = String(matchingPlan.assignedTechId || (Array.isArray(matchingPlan.assignedTechIds) ? matchingPlan.assignedTechIds[0] : '') || '').trim();
        if (assignedId) return assignedId;
    }

    // 3. Fallback seguro: para técnico logueado nunca devolver cadena vacía
    return userId || user?.username || user?.name || 'tecnico';
}

function ensureLoggedTechnicianRecord() {
    if (!isTechnicianPlanView()) return;
    const myTechId = getLoggedTechnicianId();
    if (!myTechId) return;
    if (!Array.isArray(state.technicians)) state.technicians = [];
    let tech = state.technicians.find(t => !t.deletedAt && (String(t.id) === myTechId || String(t.userId || '') === myTechId));
    if (!tech) {
        const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
        tech = {
            id: myTechId,
            userId: String(user?.id || myTechId),
            nombre: user?.name || user?.username || 'Técnico',
            usuario: user?.username || '',
            rol: 'tecnico',
            estado: 'activo',
            _localFallbackOnly: true
        };
        state.technicians.push(tech);
        try {
            if (typeof _previousStateSaved !== 'undefined' && _previousStateSaved && Array.isArray(_previousStateSaved.technicians)) {
                if (!_previousStateSaved.technicians.some(t => t && (t.id === myTechId || t.userId === myTechId))) {
                    _previousStateSaved.technicians.push(typeof cloneData === 'function' ? cloneData(tech) : { ...tech });
                }
            }
        } catch (_) {}
    }
}

function resetPlanMapScrollLock() {
    document.body.classList.remove('plan-fullscreen-open');
    document.body.classList.remove('plan-map-open');
    document.body.classList.remove('modal-open');
    document.body.classList.remove('lock-scroll');
    document.body.classList.remove('no-scroll');
    document.body.style.overflow = '';
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.width = '';
    document.documentElement.style.overflow = '';
    document.documentElement.style.position = '';
    document.documentElement.classList.remove('lock-scroll');
    document.documentElement.classList.remove('no-scroll');
    const oldBox = document.getElementById('plan-map-box');
    if (oldBox) oldBox.classList.remove('map-expanded');
}

const PLANIFICAR_OFFLINE_SNAPSHOT_KEY = 'netops_planificar_offline_snapshot_v1';
const PLANIFICAR_OFFLINE_IDB_KEY = 'netops_planificar_offline_snapshot_v1';
const PLANIFICAR_TECH_EVIDENCE_CACHE = 'wifimex-tech-evidence-v1';
const PLAN_WIFIMEX_REGEX = /wifi[\s_-]*mex/i;
const PLAN_WIFIMEX_FALLBACK = {
    type: 'equipment',
    equipmentId: 'eqmr9qmpr81rc',
    name: 'WiFi-Mex',
    lat: 17.5288335,
    lng: -99.4977258,
    region: ''
};

function findWiFiMexOriginData() {
    if (typeof findWiFiMexOrigin === 'function') {
        const found = findWiFiMexOrigin();
        if (found && Number.isFinite(Number(found.lat)) && Number.isFinite(Number(found.lng))) {
            return found;
        }
    }
    const eqList = Array.isArray(state?.equipment) ? state.equipment : [];
    const wmEq = eqList.find(e => e && !e.deletedAt && (
        e.id === 'eqmr9qmpr81rc' ||
        PLAN_WIFIMEX_REGEX.test(String(e.name || ''))
    ));
    if (wmEq) {
        const lat = Number(wmEq.lat);
        const lng = Number(wmEq.lng);
        return {
            type: 'equipment',
            equipmentId: wmEq.id,
            name: wmEq.name || 'WiFi-Mex',
            lat: Number.isFinite(lat) && !(lat === 0 && lng === 0) ? lat : PLAN_WIFIMEX_FALLBACK.lat,
            lng: Number.isFinite(lng) && !(lat === 0 && lng === 0) ? lng : PLAN_WIFIMEX_FALLBACK.lng,
            region: wmEq.region || ''
        };
    }
    const nodeList = Array.isArray(state?.nodes) ? state.nodes : [];
    const wmNode = nodeList.find(n => n && !n.deletedAt && PLAN_WIFIMEX_REGEX.test(String(n.town || n.name || '')));
    if (wmNode) {
        const lat = Number(wmNode.lat);
        const lng = Number(wmNode.lng);
        return {
            type: 'equipment',
            equipmentId: wmNode.equipmentId || PLAN_WIFIMEX_FALLBACK.equipmentId,
            nodeId: wmNode.id,
            name: wmNode.town || wmNode.name || 'WiFi-Mex',
            lat: Number.isFinite(lat) && !(lat === 0 && lng === 0) ? lat : PLAN_WIFIMEX_FALLBACK.lat,
            lng: Number.isFinite(lng) && !(lat === 0 && lng === 0) ? lng : PLAN_WIFIMEX_FALLBACK.lng,
            region: wmNode.zone || wmNode.region || ''
        };
    }
    return { ...PLAN_WIFIMEX_FALLBACK };
}

function buildWiFiMexOriginStop(existingId = '') {
    const wm = findWiFiMexOriginData();
    const nowIso = new Date().toISOString();
    return {
        id: existingId || (typeof gid === 'function' ? gid('p') : `p_${Date.now()}_wifimex`),
        type: 'equipment',
        equipmentId: wm.equipmentId || PLAN_WIFIMEX_FALLBACK.equipmentId,
        linkedNodeIds: (typeof getEquipmentLinkedNodeIds === 'function' && wm.equipmentId ? getEquipmentLinkedNodeIds(wm.equipmentId) : []),
        includeLinkedNodeDetails: false,
        name: wm.name || 'WiFi-Mex',
        lat: Number(wm.lat) || PLAN_WIFIMEX_FALLBACK.lat,
        lng: Number(wm.lng) || PLAN_WIFIMEX_FALLBACK.lng,
        region: wm.region || '',
        detailIds: [],
        notes: 'Salida / Base Central WiFi-Mex',
        materialPlanned: '',
        assignedTechId: '',
        siteStatus: 'pendiente',
        planJoinedAt: nowIso,
        createdAt: nowIso
    };
}

function isWiFiMexStop(stop) {
    if (!stop) return false;
    if (stop.equipmentId === 'eqmr9qmpr81rc') return true;
    const label = String(stop.name || stop.town || '');
    return PLAN_WIFIMEX_REGEX.test(label);
}

function ensureRoutePointsStartAtWiFiMex(points) {
    const valid = (Array.isArray(points) ? points : []).filter(p => p && !isNaN(safeFloat(p.lat)) && !isNaN(safeFloat(p.lng)));
    if (!valid.length) return [];
    if (isWiFiMexStop(valid[0])) return valid;
    const wm = findWiFiMexOriginData();
    const originPoint = {
        id: 'wifimex-origin',
        equipmentId: wm.equipmentId,
        name: wm.name || 'WiFi-Mex',
        mapLabel: `Base · ${wm.name || 'WiFi-Mex'}`,
        lat: safeFloat(wm.lat),
        lng: safeFloat(wm.lng),
        isOrigin: true
    };
    return [originPoint, ...valid];
}

function getDetailNoRealizadoAt(detail) {
    if (!detail) return '';
    const hist = Array.isArray(detail.incompleteHistory) ? detail.incompleteHistory : [];
    const lastAttempt = hist.length ? hist[hist.length - 1] : null;
    return detail.technicianReport?.completedAt || lastAttempt?.at || detail.completedAt || detail.updatedAt || '';
}

function formatNoRealizadoDate(detail) {
    const at = getDetailNoRealizadoAt(detail);
    if (!at) return '';
    const d = new Date(at);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/\./g, '');
}

function formatNoRealizadoBadgeLabel(detail) {
    const dateText = formatNoRealizadoDate(detail);
    return dateText ? `No realizado · ${dateText}` : 'No realizado';
}

function wasNoRealizadoInCurrentStop(detail, stop) {
    if (!detail || !stop || detail.status !== 'no_realizado') return false;
    const reportStopId = detail.technicianReport?.stopId;
    if (reportStopId) {
        if (String(reportStopId) !== String(stop.id)) return false;
        const joinedAt = new Date(stop.planJoinedAt || stop.createdAt || '').getTime();
        const completedAt = getPlanDetailCompletionTime(detail);
        if (Number.isFinite(joinedAt) && Number.isFinite(completedAt)) {
            return completedAt >= joinedAt;
        }
        return true;
    }
    const joinedAt = new Date(stop.planJoinedAt || stop.createdAt || '').getTime();
    if (!Number.isFinite(joinedAt)) return false;
    const completedAt = getPlanDetailCompletionTime(detail);
    return Number.isFinite(completedAt) && completedAt >= joinedAt;
}

function isDetailCompletedInStop(detail, stop) {
    if (!detail || detail.deletedAt) return false;
    if (detail.status === 'completada') return true;
    if (detail.status === 'no_realizado') return wasNoRealizadoInCurrentStop(detail, stop);
    return false;
}

function isDetailPendingInStop(detail, stop) {
    if (!detail || detail.deletedAt) return false;
    if (['completada', 'eliminada'].includes(detail.status || '')) return false;
    if (detail.status === 'no_realizado') return !wasNoRealizadoInCurrentStop(detail, stop);
    return true;
}

function wasDetailNoRealizadoOnDate(detail, dateKey) {
    if (!detail || detail.status !== 'no_realizado') return false;
    const at = getDetailNoRealizadoAt(detail);
    if (!at) return false;
    const d = new Date(at);
    if (Number.isNaN(d.getTime())) return false;
    const localKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return localKey === dateKey;
}

function hasLoadedPlanData(targetState = state) {
    if (!targetState || typeof targetState !== 'object') return false;
    const sharedPlans = targetState.weekPlan?.[SHARED_PLAN_ID]?._generalPlans;
    const hasStops = Array.isArray(sharedPlans) && sharedPlans.some(p => !p.deletedAt && Array.isArray(p.stops) && p.stops.length > 0);
    const hasPlans = Array.isArray(sharedPlans) && sharedPlans.some(p => !p.deletedAt);
    const hasOrders = Array.isArray(targetState.workOrders) && targetState.workOrders.length > 0;
    const hasNodes = Array.isArray(targetState.nodes) && targetState.nodes.length > 0;
    const hasEq = Array.isArray(targetState.equipment) && targetState.equipment.length > 0;
    return Boolean(hasStops || hasOrders || hasNodes || hasEq || hasPlans);
}

function updateTechOfflineCacheMeta(payload = null) {
    try {
        const src = payload || state || {};
        const plans = (src.weekPlan?.[SHARED_PLAN_ID]?._generalPlans || []).filter(p => p && !p.deletedAt);
        let stopsCount = 0;
        if (typeof getPlanStopsForView === 'function') {
            stopsCount = getPlanStopsForView('general').length;
        } else {
            stopsCount = plans.reduce((acc, p) => acc + ((p.stops || []).filter(s => !s.deletedAt).length), 0);
        }
        const detailsCount = Array.isArray(src.workOrders) ? src.workOrders.filter(w => w && !w.deletedAt).length : 0;
        const prev = window._techOfflineCacheMeta || {};
        window._techOfflineCacheMeta = {
            ...prev,
            savedAt: payload?.savedAt || prev.savedAt || new Date().toISOString(),
            stopsCount,
            detailsCount,
            nodesCount: Array.isArray(src.nodes) ? src.nodes.length : 0,
            equipmentCount: Array.isArray(src.equipment) ? src.equipment.length : 0
        };
    } catch (_) {}
}

async function requestTechnicianPersistentStorage() {
    try {
        if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
        const persisted = await navigator.storage.persisted?.().catch(() => false);
        const result = persisted || await navigator.storage.persist().catch(() => false);
        window._techStoragePersisted = Boolean(result);
        return Boolean(result);
    } catch (_) {
        return false;
    }
}

function savePlanificarOfflineSnapshot() {
    try {
        if (!hasLoadedPlanData(state)) return;
        const payload = {
            savedAt: new Date().toISOString(),
            selectedGeneralPlanId: selectedGeneralPlanId || '',
            selectedCalendarDate: selectedCalendarDate || '',
            weekPlan: state.weekPlan || {},
            workOrders: (state.workOrders || []).slice(0, 3500),
            nodes: state.nodes || [],
            equipment: state.equipment || [],
            technicians: state.technicians || [],
            users: state.users || [],
            routes: state.routes || [],
            materials: state.materials || [],
            materialMovements: state.materialMovements || [],
            prepChecked: state.prepChecked || {}
        };
        updateTechOfflineCacheMeta(payload);
        // 1. Guardar copia ÍNTEGRA con fotos en IndexedDB (sin límite práctico de 5 MB)
        if (typeof idbSetOfflineCache === 'function') {
            void idbSetOfflineCache(PLANIFICAR_OFFLINE_IDB_KEY, { savedAt: payload.savedAt, data: payload });
        }
        // 2. Espejo rápido en localStorage para arranque inmediato antes de IndexedDB
        if (typeof localStorage !== 'undefined') {
            try {
                localStorage.setItem(PLANIFICAR_OFFLINE_SNAPSHOT_KEY, JSON.stringify(payload));
            } catch (_) {
                const compactOrders = (payload.workOrders || []).map(w => {
                    if (!w || !w.technicianReport) return w;
                    const rep = { ...w.technicianReport };
                    if (typeof rep.evidencePhoto === 'string' && rep.evidencePhoto.length > 16000) rep.evidencePhoto = '';
                    if (Array.isArray(rep.evidencePhotos)) rep.evidencePhotos = rep.evidencePhotos.filter(p => typeof p === 'string' && p.length <= 16000);
                    if (rep.residentialInstallation) rep.residentialInstallation = {
                        ...rep.residentialInstallation,
                        passwordPhoto: '', contractPhoto: '', contractPhotos: [], paymentProofPhoto: '', modemPhoto: '', serialPhoto: '', installationPhotos: []
                    };
                    return { ...w, technicianReport: rep };
                });
                try {
                    localStorage.setItem(PLANIFICAR_OFFLINE_SNAPSHOT_KEY, JSON.stringify({ ...payload, workOrders: compactOrders }));
                } catch (__) {}
            }
        }
        if (typeof updateTechnicianSyncPill === 'function') updateTechnicianSyncPill();
    } catch (err) {
        console.warn('No se pudo guardar snapshot offline de planificar:', err);
    }
}

function loadPlanificarOfflineSnapshot() {
    try {
        if (typeof localStorage === 'undefined') return null;
        const raw = localStorage.getItem(PLANIFICAR_OFFLINE_SNAPSHOT_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) {
        return null;
    }
}

function applyPlanificarSnapshotObject(snap) {
    if (!snap || typeof snap !== 'object') return false;
    let hydrated = false;
    if (snap.weekPlan && typeof snap.weekPlan === 'object' && Object.keys(snap.weekPlan).length) {
        if (!state.weekPlan || typeof state.weekPlan !== 'object' || !Object.keys(state.weekPlan).length) {
            state.weekPlan = snap.weekPlan;
        } else if (typeof mergeWeekPlan === 'function') {
            state.weekPlan = mergeWeekPlan(state.weekPlan, snap.weekPlan);
        } else {
            state.weekPlan = snap.weekPlan;
        }
        hydrated = true;
    }
    if (Array.isArray(snap.workOrders) && snap.workOrders.length) {
        if (!Array.isArray(state.workOrders) || !state.workOrders.length) {
            state.workOrders = snap.workOrders.slice();
        } else {
            const map = new Map(state.workOrders.map(w => [w.id, w]));
            snap.workOrders.forEach(w => {
                if (!w?.id) return;
                const existing = map.get(w.id);
                if (!existing) {
                    state.workOrders.push(w);
                    map.set(w.id, w);
                } else if (typeof mergeRecordVersions === 'function') {
                    const merged = mergeRecordVersions(existing, w);
                    Object.assign(existing, merged);
                }
            });
        }
        hydrated = true;
    }
    if (Array.isArray(snap.nodes) && snap.nodes.length && (!(state.nodes || []).length || snap.nodes.length > state.nodes.length)) { state.nodes = snap.nodes; hydrated = true; }
    if (Array.isArray(snap.equipment) && snap.equipment.length && (!(state.equipment || []).length || snap.equipment.length > state.equipment.length)) { state.equipment = snap.equipment; hydrated = true; }
    if (Array.isArray(snap.technicians) && snap.technicians.length && !(state.technicians || []).length) { state.technicians = snap.technicians; hydrated = true; }
    if (Array.isArray(snap.users) && snap.users.length && !(state.users || []).length) { state.users = snap.users; hydrated = true; }
    if (Array.isArray(snap.routes) && snap.routes.length && !(state.routes || []).length) { state.routes = snap.routes; hydrated = true; }
    if (Array.isArray(snap.materials) && snap.materials.length && !(state.materials || []).length) { state.materials = snap.materials; hydrated = true; }
    if (Array.isArray(snap.materialMovements) && snap.materialMovements.length && !(state.materialMovements || []).length) { state.materialMovements = snap.materialMovements; hydrated = true; }
    if (snap.prepChecked && typeof snap.prepChecked === 'object' && !Object.keys(state.prepChecked || {}).length) { state.prepChecked = snap.prepChecked; }
    if (snap.selectedGeneralPlanId && !selectedGeneralPlanId) {
        selectedGeneralPlanId = snap.selectedGeneralPlanId;
    }
    if (hydrated) updateTechOfflineCacheMeta(snap);
    return hydrated;
}

function hydratePlanificarFromOfflineSnapshot() {
    const snap = loadPlanificarOfflineSnapshot();
    return applyPlanificarSnapshotObject(snap);
}

async function hydratePlanificarFromIndexedDBAsync() {
    if (typeof idbGetOfflineCache !== 'function') return false;
    try {
        const entry = await idbGetOfflineCache(PLANIFICAR_OFFLINE_IDB_KEY);
        const snap = entry?.data && typeof entry.data === 'object' ? entry.data : entry;
        return applyPlanificarSnapshotObject(snap);
    } catch (_) {
        return false;
    }
}

async function precacheTechnicianEvidenceImages() {
    if (typeof caches === 'undefined' || (typeof navigator !== 'undefined' && navigator.onLine === false)) return 0;
    try {
        const stops = getPlanStopsForView('general');
        const urls = new Set();
        const addUrl = (val) => {
            if (typeof val === 'string' && val.startsWith('/api/evidence/')) urls.add(val);
        };
        const collectFromOrder = (w) => {
            if (!w || w.deletedAt) return;
            const rep = w.technicianReport || {};
            addUrl(rep.evidencePhoto);
            if (Array.isArray(rep.evidencePhotos)) rep.evidencePhotos.forEach(addUrl);
            const res = rep.residentialInstallation || {};
            ['passwordPhoto', 'contractPhoto', 'paymentProofPhoto', 'modemPhoto', 'serialPhoto'].forEach(k => addUrl(res[k]));
            if (Array.isArray(res.contractPhotos)) res.contractPhotos.forEach(addUrl);
            if (Array.isArray(res.installationPhotos)) res.installationPhotos.forEach(addUrl);
        };
        stops.forEach(stop => getStopDetails(stop).forEach(collectFromOrder));
        (state.workOrders || []).slice(0, 150).forEach(collectFromOrder);

        const targetUrls = [...urls].slice(0, 200);
        if (!targetUrls.length) return 0;
        const cache = await caches.open(PLANIFICAR_TECH_EVIDENCE_CACHE);
        let cachedCount = 0;
        let idx = 0;
        const workers = Array.from({ length: Math.min(3, targetUrls.length) }, async () => {
            while (idx < targetUrls.length) {
                const url = targetUrls[idx++];
                try {
                    const existing = await cache.match(url, { ignoreSearch: true });
                    if (existing) { cachedCount += 1; continue; }
                    const resp = await fetch(url, { cache: 'default' });
                    if (resp && resp.ok) {
                        await cache.put(url, resp.clone());
                        cachedCount += 1;
                    }
                } catch (_) {}
            }
        });
        await Promise.all(workers);
        window._techOfflineCacheMeta = { ...(window._techOfflineCacheMeta || {}), photosCached: cachedCount };
        if (typeof updateTechnicianSyncPill === 'function') updateTechnicianSyncPill();
        return cachedCount;
    } catch (_) {
        return 0;
    }
}

async function buildTechnicianOfflineBackupPayload() {
    const pendingChanges = typeof getPendingChangesAsync === 'function' ? await getPendingChangesAsync() : [];
    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    return {
        format: 'wifimex-tech-offline-v1',
        exportedAt: new Date().toISOString(),
        technician: {
            id: user?.id || '',
            name: user?.name || user?.username || 'Tecnico',
            username: user?.username || ''
        },
        selectedGeneralPlanId: selectedGeneralPlanId || '',
        selectedCalendarDate: selectedCalendarDate || '',
        data: {
            weekPlan: state.weekPlan || {},
            workOrders: state.workOrders || [],
            nodes: state.nodes || [],
            equipment: state.equipment || [],
            technicians: state.technicians || [],
            users: state.users || [],
            routes: state.routes || [],
            materials: state.materials || [],
            materialMovements: state.materialMovements || [],
            prepChecked: state.prepChecked || {}
        },
        pendingChanges
    };
}

async function downloadTechnicianLocalBackupFile() {
    try {
        savePlanificarOfflineSnapshot();
        const bundle = await buildTechnicianOfflineBackupPayload();
        const rawUser = String(bundle.technician?.username || bundle.technician?.name || 'tecnico').toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
        const dateTag = localDateKey();
        const filename = `wifimex-ruta-${rawUser}-${dateTag}.json`;
        const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        if (typeof notify === 'function') notify(`Respaldo descargado en tu celular (${filename}).`, 'ok');
    } catch (err) {
        if (typeof notify === 'function') notify('No se pudo generar el archivo de respaldo local.', 'err');
    }
}

async function importTechnicianLocalBackupFile(file) {
    if (!file) return;
    try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const payload = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
        if (!payload || (!payload.weekPlan && !Array.isArray(payload.workOrders))) {
            throw new Error('Archivo inválido');
        }
        applyPlanificarSnapshotObject(payload);
        if (Array.isArray(parsed?.pendingChanges) && parsed.pendingChanges.length && typeof setPendingChanges === 'function') {
            const existing = typeof getPendingChangesAsync === 'function' ? await getPendingChangesAsync() : [];
            setPendingChanges([...existing, ...parsed.pendingChanges]);
            if (typeof markLocalDirty === 'function') markLocalDirty();
        }
        if (typeof allowMutations === 'function') allowMutations();
        try { normalizeWeekPlan(); } catch (_) {}
        initPlanSelectors();
        savePlanificarOfflineSnapshot();
        renderPlan();
        if (typeof openTechnicianOfflineCacheModal === 'function') openTechnicianOfflineCacheModal();
        if (typeof notify === 'function') notify('Respaldo local restaurado correctamente en el dispositivo.', 'ok');
    } catch (err) {
        if (typeof notify === 'function') notify('No se pudo leer el respaldo seleccionado.', 'err');
    }
}

async function forceDownloadTechnicianOfflinePack() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return notify('Necesitas conexión para actualizar el caché desde el servidor.', 'warn');
    }
    const btn = document.getElementById('tech-offline-refresh-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Descargando todo...'; }
    try {
        await requestTechnicianPersistentStorage();
        await loadDB({ showOverlay: false, preferCache: false, globalFeedback: false, noTimeout: true, includeMapCatalog: true });
        if (isTechnicianPlanView()) ensureLoggedTechnicianRecord();
        try { normalizeWeekPlan(); } catch (_) {}
        initPlanSelectors();
        savePlanificarOfflineSnapshot();
        await precacheTechnicianEvidenceImages();
        renderPlan();
        if (document.getElementById('tech-offline-cache-mo')?.classList.contains('open')) {
            openTechnicianOfflineCacheModal();
        }
        notify('Ruta, catálogos y fotos guardados completos en el almacenamiento local.', 'ok');
    } catch (err) {
        notify('Error descargando datos actualizados; se conserva el caché local.', 'warn');
    } finally {
        const freshBtn = document.getElementById('tech-offline-refresh-btn');
        if (freshBtn) { freshBtn.disabled = false; freshBtn.textContent = 'Actualizar y guardar todo en caché'; }
    }
}

async function syncTechnicianPendingNow() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return notify('Aún no tienes señal para sincronizar cambios.', 'warn');
    }
    if (typeof retryPendingCloudSave === 'function') {
        const ok = await retryPendingCloudSave({ silent: false });
        updateTechnicianSyncPill();
        if (ok && document.getElementById('tech-offline-cache-mo')?.classList.contains('open')) {
            openTechnicianOfflineCacheModal();
        }
    }
}

function openTechnicianOfflineCacheModal() {
    let modal = document.getElementById('tech-offline-cache-mo');
    if (!modal) {
        document.body.insertAdjacentHTML('beforeend', `<div class="mo" id="tech-offline-cache-mo"><div class="md tech-installation-modal tech-offline-cache-dialog"><div class="tech-installation-head"><div><div class="mt2">Almacenamiento local y caché</div><small>Tu ruta funciona incluso sin señal o con red lenta (sin límite de espera).</small></div><button class="btn bsm bgh" type="button" onclick="CM('tech-offline-cache-mo')">Cerrar</button></div><div id="tech-offline-cache-body"></div></div></div>`);
        modal = document.getElementById('tech-offline-cache-mo');
        modal.addEventListener('click', e => { if (e.target === modal) CM('tech-offline-cache-mo'); });
    }
    updateTechOfflineCacheMeta();
    const meta = window._techOfflineCacheMeta || {};
    const pendingCount = typeof getPendingOutboxCount === 'function' ? Number(getPendingOutboxCount()) || 0 : 0;
    const savedAtLabel = meta.savedAt ? new Date(meta.savedAt).toLocaleString('es-MX') : 'Sin respaldo aún';
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    const body = document.getElementById('tech-offline-cache-body');
    if (body) {
        body.innerHTML = `
            <div class="tech-offline-stats-grid">
                <div><small>Paradas en caché</small><strong>${meta.stopsCount ?? 0}</strong></div>
                <div><small>Detalles guardados</small><strong>${meta.detailsCount ?? 0}</strong></div>
                <div><small>Sitios / Pueblos</small><strong>${(meta.nodesCount ?? 0) + (meta.equipmentCount ?? 0)}</strong></div>
                <div><small>Fotos en caché</small><strong>${meta.photosCached ?? 0}</strong></div>
            </div>
            <div class="tech-offline-meta-box">
                <div><b>Último guardado local:</b> ${escapeHtml(savedAtLabel)}</div>
                <div><b>Estado de red:</b> ${online ? 'En línea' : 'Sin conexión (usando caché)'}${window._techStoragePersisted ? ' · Almacenamiento persistente activo' : ''}</div>
                <div><b>Pendientes por subir:</b> ${pendingCount} cambio(s)</div>
            </div>
            <div class="tech-offline-actions-col">
                <button type="button" class="btn bc bfu" id="tech-offline-refresh-btn" onclick="forceDownloadTechnicianOfflinePack()">Actualizar y guardar todo en caché</button>
                ${pendingCount > 0 ? `<button type="button" class="btn bg2 bfu" onclick="syncTechnicianPendingNow()">Subir ${pendingCount} cambio(s) pendiente(s) ahora</button>` : ''}
                <button type="button" class="btn bgh bfu" onclick="downloadTechnicianLocalBackupFile()">Descargar archivo respaldo al celular (.json)</button>
                <label class="btn bgh bfu tech-offline-import-label">Cargar respaldo desde archivo (.json)<input type="file" accept=".json,application/json" onchange="importTechnicianLocalBackupFile(this.files[0]);this.value=''" hidden></label>
            </div>
        `;
    }
    OM('tech-offline-cache-mo');
}

function capturePlanStateBackup() {
    if (!hasLoadedPlanData(state)) return null;
    const copy = val => (typeof cloneData === 'function' ? cloneData(val) : JSON.parse(JSON.stringify(val)));
    return {
        weekPlan: copy(state.weekPlan || {}),
        workOrders: copy(state.workOrders || []),
        nodes: copy(state.nodes || []),
        equipment: copy(state.equipment || []),
        technicians: copy(state.technicians || []),
        routes: copy(state.routes || []),
        materials: copy(state.materials || [])
    };
}

function restorePlanBackupIfNeeded(backup) {
    if (!backup) return false;
    const cloudFailed = typeof window !== 'undefined' && window.netopsCloudLoadOk === false;
    const backupPlans = backup.weekPlan?.[SHARED_PLAN_ID]?._generalPlans || [];
    const currentPlans = state.weekPlan?.[SHARED_PLAN_ID]?._generalPlans || [];
    const backupStopsCount = backupPlans.reduce((n, p) => n + ((p?.stops || []).filter(s => !s.deletedAt).length), 0);
    const currentStopsCount = currentPlans.reduce((n, p) => n + ((p?.stops || []).filter(s => !s.deletedAt).length), 0);
    const lostOrders = (backup.workOrders?.length || 0) > 0 && !(state.workOrders || []).length;
    const lostStops = backupStopsCount > 0 && currentStopsCount === 0;
    if (cloudFailed || lostOrders || lostStops) {
        if (backup.weekPlan && Object.keys(backup.weekPlan).length) state.weekPlan = backup.weekPlan;
        if (backup.workOrders?.length) state.workOrders = backup.workOrders;
        if (backup.nodes?.length && !(state.nodes || []).length) state.nodes = backup.nodes;
        if (backup.equipment?.length && !(state.equipment || []).length) state.equipment = backup.equipment;
        if (backup.technicians?.length && !(state.technicians || []).length) state.technicians = backup.technicians;
        if (backup.routes?.length && !(state.routes || []).length) state.routes = backup.routes;
        if (backup.materials?.length && !(state.materials || []).length) state.materials = backup.materials;
        return true;
    }
    return false;
}

function updatePlanOfflineIndicator(isOffline) {
    try {
        if (typeof document === 'undefined' || !document.body) return;
        let pill = document.getElementById('plan-offline-indicator');
        if (!isOffline) {
            if (pill) pill.style.display = 'none';
            return;
        }
        if (!pill) {
            pill = document.createElement('div');
            pill.id = 'plan-offline-indicator';
            pill.className = 'plan-offline-indicator';
            pill.setAttribute('role', 'status');
            pill.setAttribute('aria-live', 'polite');
            pill.innerHTML = '<span class="plan-offline-dot"></span><span>Sin conexión · Caché local</span>';
            document.body.appendChild(pill);
        }
        pill.style.display = 'inline-flex';
    } catch (_) { }
}

if (typeof window !== 'undefined') {
    window.findWiFiMexOriginData = findWiFiMexOriginData;
    window.buildWiFiMexOriginStop = buildWiFiMexOriginStop;
    window.ensureRoutePointsStartAtWiFiMex = ensureRoutePointsStartAtWiFiMex;
    window.formatNoRealizadoBadgeLabel = formatNoRealizadoBadgeLabel;
    window.savePlanificarOfflineSnapshot = savePlanificarOfflineSnapshot;
    window.loadPlanificarOfflineSnapshot = loadPlanificarOfflineSnapshot;
    window.hydratePlanificarFromOfflineSnapshot = hydratePlanificarFromOfflineSnapshot;
    window.hydratePlanificarFromIndexedDBAsync = hydratePlanificarFromIndexedDBAsync;
    window.hasLoadedPlanData = hasLoadedPlanData;
    window.precacheTechnicianEvidenceImages = precacheTechnicianEvidenceImages;
    window.openTechnicianOfflineCacheModal = openTechnicianOfflineCacheModal;
    window.forceDownloadTechnicianOfflinePack = forceDownloadTechnicianOfflinePack;
    window.downloadTechnicianLocalBackupFile = downloadTechnicianLocalBackupFile;
    window.importTechnicianLocalBackupFile = importTechnicianLocalBackupFile;
    window.syncTechnicianPendingNow = syncTechnicianPendingNow;
}

function dismissPlanInitialLoader() {
    try {
        const loader = document.getElementById('plan-initial-loader');
        if (loader) {
            loader.classList.add('is-hidden');
            setTimeout(() => {
                try { loader.remove(); } catch (_) { }
            }, 320);
        }
        if (typeof hideLoading === 'function') hideLoading();
    } catch (_) { }
}

function mergeGlobalWorkOrdersCacheIntoPlanState() {
    if (typeof getGlobalWorkOrdersCache !== 'function') return;
    const cached = getGlobalWorkOrdersCache() || {};
    const cachedList = Object.values(cached);
    if (!cachedList.length) return;
    if (!Array.isArray(state.workOrders) || state.workOrders.length === 0) {
        state.workOrders = cachedList;
    } else {
        const existingMap = new Map(state.workOrders.map(w => [w.id, w]));
        for (const ord of cachedList) {
            if (ord?.id && !existingMap.has(ord.id)) {
                state.workOrders.push(ord);
                existingMap.set(ord.id, ord);
            }
        }
    }
}

let _planInitialCloudLoading = true;
let _planCloudSyncing = true;
let _planificarInitStarted = false;
let _knownTechPendingDetailIds = null;

function collectCurrentTechnicianPendingDetails() {
    if (!isTechnicianPlanView()) return [];
    const stops = getPlanStopsForView('general');
    const detailsMap = new Map();
    stops.forEach(stop => {
        getStopDetails(stop).forEach(detail => {
            if (detail && detail.id && isDetailPendingInStop(detail, stop)) {
                detailsMap.set(detail.id, { detail, stop });
            }
        });
    });
    return Array.from(detailsMap.values());
}

function snapshotKnownTechPendingDetails() {
    if (!isTechnicianPlanView()) return;
    _knownTechPendingDetailIds = new Set(collectCurrentTechnicianPendingDetails().map(item => item.detail.id));
}

function notifyNewTechnicianDetailsIfAny() {
    if (!isTechnicianPlanView()) return 0;
    const currentEntries = collectCurrentTechnicianPendingDetails();
    const currentIds = new Set(currentEntries.map(item => item.detail.id));
    if (_knownTechPendingDetailIds === null) {
        _knownTechPendingDetailIds = currentIds;
        return 0;
    }
    const newlyAdded = currentEntries.filter(item => !_knownTechPendingDetailIds.has(item.detail.id));
    _knownTechPendingDetailIds = currentIds;
    if (!newlyAdded.length) return 0;
    if (typeof notify === 'function') {
        if (newlyAdded.length === 1) {
            const entry = newlyAdded[0];
            const place = entry.stop?.name || entry.detail?.nodeName || entry.detail?.town || '';
            const label = place ? ` en ${place}` : '';
            notify(`Se agregó 1 detalle nuevo${label} a tu lista.`);
        } else {
            notify(`Se agregaron ${newlyAdded.length} detalles nuevos a tu lista.`);
        }
    }
    return newlyAdded.length;
}

function renderTechnicianMobileLoadingHtml(titleText = 'Cargando ruta y detalles...', subText = 'Consultando paradas asignadas...') {
    return `
        <div class="tech-mobile-loading-state" role="status" aria-live="polite" aria-label="Cargando ruta y detalles">
            <div class="tech-mobile-loading-banner">
                <div class="tech-mobile-loading-top">
                    <span class="tech-mobile-loader-ring" aria-hidden="true"></span>
                    <div class="tech-mobile-loading-copy">
                        <span class="tech-mobile-loading-pill"><i class="tech-mobile-pulse-dot" aria-hidden="true"></i>Sincronizando datos</span>
                        <strong>${escapeHtml(titleText)}</strong>
                        <span>${escapeHtml(subText)}</span>
                    </div>
                </div>
                <div class="tech-mobile-loading-bar" aria-hidden="true"><span class="tech-mobile-loading-bar-fill"></span></div>
            </div>
            <div class="tech-skeleton-card" aria-hidden="true">
                <div class="tech-skeleton-line is-title"></div>
                <div class="tech-skeleton-line is-sub"></div>
                <div class="tech-skeleton-line is-full"></div>
                <div class="tech-skeleton-pills">
                    <span class="tech-skeleton-pill"></span>
                    <span class="tech-skeleton-pill"></span>
                </div>
            </div>
            <div class="tech-skeleton-card" aria-hidden="true">
                <div class="tech-skeleton-line is-title"></div>
                <div class="tech-skeleton-line is-sub"></div>
                <div class="tech-skeleton-line is-full"></div>
                <div class="tech-skeleton-pills">
                    <span class="tech-skeleton-pill"></span>
                    <span class="tech-skeleton-pill"></span>
                </div>
            </div>
        </div>
    `;
}

function renderTechnicianMobileSyncingStripHtml(titleText = 'Sincronizando datos...', subText = 'Buscando actualizaciones y nuevos detalles en tu ruta') {
    return `
        <div class="tech-mobile-syncing-strip" role="status" aria-live="polite" aria-label="Sincronizando datos">
            <div class="tech-mobile-syncing-strip-row">
                <span class="tech-mobile-loader-ring" aria-hidden="true"></span>
                <div class="tech-mobile-syncing-strip-text">
                    <strong>${escapeHtml(titleText)}</strong>
                    <small>${escapeHtml(subText)}</small>
                </div>
            </div>
            <div class="tech-mobile-loading-bar" aria-hidden="true"><span class="tech-mobile-loading-bar-fill"></span></div>
        </div>
    `;
}

function renderDesktopPlanLoadingHtml() {
    return `
        <div class="plan-desktop-loading-state" role="status" aria-live="polite" aria-label="Cargando plan y paradas">
            <div class="tech-mobile-loading-banner">
                <div class="tech-mobile-loading-top">
                    <span class="tech-mobile-loader-ring" aria-hidden="true"></span>
                    <div class="tech-mobile-loading-copy">
                        <span class="tech-mobile-loading-pill"><i class="tech-mobile-pulse-dot" aria-hidden="true"></i>Cargando información</span>
                        <strong>Cargando plan y paradas asignadas...</strong>
                        <span>Consultando rutas, pueblos y detalles actualizados.</span>
                    </div>
                </div>
                <div class="tech-mobile-loading-bar" aria-hidden="true"><span></span></div>
            </div>
            <div class="tech-skeleton-card" aria-hidden="true">
                <div class="tech-skeleton-line is-title"></div>
                <div class="tech-skeleton-line is-sub"></div>
                <div class="tech-skeleton-line is-full"></div>
            </div>
            <div class="tech-skeleton-card" aria-hidden="true">
                <div class="tech-skeleton-line is-title"></div>
                <div class="tech-skeleton-line is-sub"></div>
                <div class="tech-skeleton-line is-full"></div>
            </div>
        </div>
    `;
}

function renderTechnicianConnectionErrorHtml() {
    return `
        <div class="tech-connection-retry-card" role="alert">
            <div class="tech-connection-retry-icon" aria-hidden="true">📡</div>
            <strong>No fue posible cargar la ruta</strong>
            <p>No se pudo establecer conexión con el servidor. Intente recargar en unos momentos.</p>
            <button type="button" class="btn bc tech-connection-retry-btn" onclick="retryTechnicianPlanLoad()">Reintentar carga</button>
        </div>
    `;
}

async function retryTechnicianPlanLoad() {
    _planInitialCloudLoading = true;
    _planCloudSyncing = true;
    const board = document.getElementById('plan-days');
    if (board) board.innerHTML = isTechnicianPlanView() ? renderTechnicianMobileLoadingHtml('Reintentando conexión...', 'Descargando tu ruta y detalles desde el servidor...') : renderDesktopPlanLoadingHtml();
    renderTechnicianPlanBanner();
    updateTechnicianProgressCard();
    const dateLabel = document.getElementById('tech-day-map-date');
    if (dateLabel) dateLabel.textContent = `${formatCalendarDate(selectedCalendarDate || localDateKey())} · Cargando ubicaciones...`;
    try {
        await loadDB({ showOverlay: false, preferCache: false, globalFeedback: false, noTimeout: true, includeMapCatalog: true });
        _planInitialCloudLoading = false;
        _planCloudSyncing = false;
        if (isTechnicianPlanView()) ensureLoggedTechnicianRecord();
        try { normalizeWeekPlan(); } catch (err) { console.warn('normalizeWeekPlan warning:', err); }
        initPlanSelectors();
        savePlanificarOfflineSnapshot();
        void precacheTechnicianEvidenceImages();
        updatePlanOfflineIndicator(window.netopsCloudLoadOk === false);
        configureTechnicianDashboard();
        renderPlan();
        snapshotKnownTechPendingDetails();
    } catch (err) {
        _planInitialCloudLoading = false;
        _planCloudSyncing = false;
        console.warn('Reintento de carga fallido:', err);
        updatePlanOfflineIndicator(true);
        renderTechnicianPlanBanner();
        updateTechnicianProgressCard();
        renderPlanDays();
    }
}
window.retryTechnicianPlanLoad = retryTechnicianPlanLoad;

async function initPlanificarPage() {
    if (_planificarInitStarted) return;
    _planificarInitStarted = true;
    if (!checkAuth()) return;
    _planInitialCloudLoading = true;
    _planCloudSyncing = true;
    initCommon();
    const isTechView = isTechnicianPlanView();
    if (isTechView) {
        document.body.classList.add('plan-technician-view');
        applyTechnicianViewportLayout();
        const logo = document.querySelector('.logo-link');
        if (logo) logo.href = 'planificar.html';
        void requestTechnicianPersistentStorage();
        try { configureTechnicianDashboard(); } catch (_) { }
    } else {
        applyTechnicianViewportLayout();
    }
    const stopSearch = document.getElementById('plan-stop-search');
    if (stopSearch) stopSearch.placeholder = 'Buscar cliente, pueblo o antena...';
    resetPlanMapScrollLock();

    let hydratedFromCache = false;
    try {
        // 1. Hidratar primero desde el snapshot rápido de localStorage
        if (hydratePlanificarFromOfflineSnapshot()) {
            hydratedFromCache = true;
        }
        // 1b. Hidratar desde IndexedDB (contiene copia íntegra sin pérdida de fotos ni truncado)
        if (await hydratePlanificarFromIndexedDBAsync()) {
            hydratedFromCache = true;
        }
        // 2. Complementar desde getLastGoodCloudState si falta información
        if (!hydratedFromCache && typeof getLastGoodCloudState === 'function' && typeof applyStateData === 'function') {
            const cachedState = getLastGoodCloudState();
            if (cachedState?.data && typeof cachedState.data === 'object') {
                applyStateData(cachedState.data);
                hydratedFromCache = true;
            }
        }
        mergeGlobalWorkOrdersCacheIntoPlanState();
        if (hydratedFromCache) {
            if (isTechView) {
                ensureLoggedTechnicianRecord();
            }
            try { normalizeWeekPlan(); } catch (err) { console.warn('normalizeWeekPlan warning:', err); }
            initPlanSelectors();
            const hasCachedWeekData = Boolean(
                state.weekPlan && typeof state.weekPlan === 'object' && Object.keys(state.weekPlan).length > 0
            );
            const hasCachedAssignedPlan = isTechView
                ? (Boolean(getSelectedGeneralPlan() && getVisiblePlanStops().length > 0) || hasCachedWeekData)
                : Boolean(getGeneralPlans().some(p => !p.deletedAt && (p.stops || []).some(s => !s.deletedAt)));
            if (hasCachedAssignedPlan) {
                _planInitialCloudLoading = false;
            }
            configureTechnicianDashboard();
            renderPlan();
            if (hasCachedAssignedPlan) snapshotKnownTechPendingDetails();
            setTimeout(initPlanMap, 40);
            dismissPlanInitialLoader();
        } else if (isTechView) {
            // En vista técnico mostrar animación de carga fluida en lugar de pantalla bloqueante o mensaje vacío prematuro
            dismissPlanInitialLoader();
            const board = document.getElementById('plan-days');
            if (board) board.innerHTML = renderTechnicianMobileLoadingHtml();
            renderTechnicianPlanBanner();
            updateTechnicianProgressCard();
            const mapDate = document.getElementById('tech-day-map-date');
            if (mapDate) mapDate.textContent = `${formatCalendarDate(selectedCalendarDate || localDateKey())} · Cargando ubicaciones...`;
            document.getElementById('tech-day-map-card')?.classList.add('is-loading');
        } else {
            const board = document.getElementById('plan-days');
            if (board) board.innerHTML = renderDesktopPlanLoadingHtml();
        }
    } catch (cacheErr) {
        console.warn('Cache hydration warning:', cacheErr);
        if (isTechView) dismissPlanInitialLoader();
    }

    const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (isOfflineNow) {
        _planInitialCloudLoading = false;
        _planCloudSyncing = false;
        if (hydratedFromCache && typeof allowMutations === 'function') allowMutations();
        updatePlanOfflineIndicator(true);
        dismissPlanInitialLoader();
        if (!hydratedFromCache) {
            try {
                try { normalizeWeekPlan(); } catch (err) { console.warn('normalizeWeekPlan warning:', err); }
                initPlanSelectors();
                configureTechnicianDashboard();
                renderPlan();
            } catch (_) { }
        } else {
            try { renderPlanDays(); } catch (_) { }
        }
        return;
    }

    const safetyHideTimer = setTimeout(() => {
        dismissPlanInitialLoader();
    }, isTechView ? 1200 : 3500);

    // Si la red móvil tarda > 6s sin caché previa, informar que seguimos esperando sin límite de tiempo
    const slowConnectionNoticeTimer = isTechView ? setTimeout(() => {
        if (!_planInitialCloudLoading) return;
        const board = document.getElementById('plan-days');
        if (board && board.querySelector('.tech-mobile-loading-state')) {
            board.innerHTML = renderTechnicianMobileLoadingHtml('Conexión lenta detectada...', 'Esperando al servidor sin límite de tiempo para descargar todo tu plan y guardarlo en caché...');
        }
    }, 6000) : 0;

    const backupBeforeLoad = capturePlanStateBackup();
    try {
        await loadDB({ showOverlay: false, preferCache: true, globalFeedback: false, noTimeout: isTechView, includeMapCatalog: isTechView });
        let restored = restorePlanBackupIfNeeded(backupBeforeLoad);
        mergeGlobalWorkOrdersCacheIntoPlanState();
        if (isTechnicianPlanView()) {
            ensureLoggedTechnicianRecord();
        }
        try { normalizeWeekPlan(); } catch (err) { console.warn('normalizeWeekPlan warning:', err); }
        initPlanSelectors();

        // Si falló el primer intento online en vista técnico, reintentar completo sin límite de tiempo.
        if (isTechnicianPlanView() && window.netopsCloudLoadOk === false && navigator.onLine !== false) {
            try {
                await loadDB({ showOverlay: false, preferCache: false, globalFeedback: false, noTimeout: true, includeMapCatalog: true });
                restored = restorePlanBackupIfNeeded(backupBeforeLoad) || restored;
                mergeGlobalWorkOrdersCacheIntoPlanState();
                ensureLoggedTechnicianRecord();
                try { normalizeWeekPlan(); } catch (err) { console.warn('normalizeWeekPlan warning:', err); }
                initPlanSelectors();
            } catch (retryErr) {
                console.warn('Reintento automático de plan técnico falló:', retryErr);
            }
        }

        // Si por alguna razón aún faltan nodos o antenas en vista técnico, descargar catálogo completo sin límite de tiempo y cachear fotos
        if (isTechnicianPlanView() && window.netopsCloudLoadOk === true && navigator.onLine !== false) {
            if ((!(state.equipment || []).length || !(state.nodes || []).length) && typeof fetchDataPage === 'function') {
                setTimeout(() => {
                    const viewerId = String(getCurrentUser()?.id || '').trim();
                    fetchDataPage('planning', { includeMapCatalog: '1', ...(viewerId ? { viewerId } : {}), silent: true, noTimeout: true }, 0)
                        .then(cat => {
                            if (!cat) return;
                            if (Array.isArray(cat.equipment) && cat.equipment.length) {
                                const byId = new Map((state.equipment || []).map(e => [e.id, e]));
                                cat.equipment.forEach(e => { if (e?.id) byId.set(e.id, e); });
                                state.equipment = Array.from(byId.values());
                            }
                            if (Array.isArray(cat.nodes) && cat.nodes.length) {
                                const byId = new Map((state.nodes || []).map(n => [n.id, n]));
                                cat.nodes.forEach(n => { if (n?.id) byId.set(n.id, n); });
                                state.nodes = Array.from(byId.values());
                            }
                            savePlanificarOfflineSnapshot();
                            void precacheTechnicianEvidenceImages();
                        })
                        .catch(() => { });
                }, 400);
            } else {
                setTimeout(() => { void precacheTechnicianEvidenceImages(); }, 400);
            }
        }

        _planInitialCloudLoading = false;
        _planCloudSyncing = false;
        if (restored || (typeof window !== 'undefined' && window.netopsCloudLoadOk === false)) {
            updatePlanOfflineIndicator(true);
        } else {
            updatePlanOfflineIndicator(false);
            savePlanificarOfflineSnapshot();
        }
        configureTechnicianDashboard();
        renderPlan();
        snapshotKnownTechPendingDetails();
        setTimeout(initPlanMap, 100);
    } catch (err) {
        _planInitialCloudLoading = false;
        _planCloudSyncing = false;
        console.warn('Error durante la carga inicial de Planificar:', err);
        restorePlanBackupIfNeeded(backupBeforeLoad);
        mergeGlobalWorkOrdersCacheIntoPlanState();
        updatePlanOfflineIndicator(true);
        try {
            try { normalizeWeekPlan(); } catch (err) { console.warn('normalizeWeekPlan warning:', err); }
            initPlanSelectors();
            configureTechnicianDashboard();
            renderPlan();
            snapshotKnownTechPendingDetails();
            setTimeout(initPlanMap, 100);
        } catch (_) { }
    } finally {
        _planInitialCloudLoading = false;
        _planCloudSyncing = false;
        clearTimeout(safetyHideTimer);
        if (slowConnectionNoticeTimer) clearTimeout(slowConnectionNoticeTimer);
        dismissPlanInitialLoader();
    }
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('DOMContentLoaded', () => {
        try { initPlanificarPage(); } catch (_) { }
    });
}

let _lastPlanWakeTime = 0;
async function handlePlanWakeRefresh() {
    const now = Date.now();
    if (now - _lastPlanWakeTime < 1200) return;
    _lastPlanWakeTime = now;

    try {
        mergeGlobalWorkOrdersCacheIntoPlanState();
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            updatePlanOfflineIndicator(true);
            return;
        }
        if (isTechnicianPlanView()) {
            ensureLoggedTechnicianRecord();
            selectedTechId = getLoggedTechnicianId();
        }
        const backupBeforeRefresh = capturePlanStateBackup();
        if (navigator.onLine && typeof loadDB === 'function') {
            await loadDB({ showOverlay: false, globalFeedback: false, preferCache: false });
            const restored = restorePlanBackupIfNeeded(backupBeforeRefresh);
            mergeGlobalWorkOrdersCacheIntoPlanState();
            if (restored || (typeof window !== 'undefined' && window.netopsCloudLoadOk === false)) {
                updatePlanOfflineIndicator(true);
            } else {
                updatePlanOfflineIndicator(false);
                savePlanificarOfflineSnapshot();
            }
            if (isTechnicianPlanView()) {
                ensureLoggedTechnicianRecord();
                selectedTechId = getLoggedTechnicianId();
            }
            initPlanSelectors();
            renderPlan();
            notifyNewTechnicianDetailsIfAny();
        }
        if (planMap) {
            setTimeout(() => { try { planMap.invalidateSize(); } catch (_) { } }, 100);
        }
    } catch (e) {
        console.warn('Wake refresh quiet sync error:', e);
        updatePlanOfflineIndicator(true);
    }
}

if (typeof window !== 'undefined' && !window._planWakeRefreshBound) {
    window._planWakeRefreshBound = true;
    window.addEventListener('pageshow', () => { handlePlanWakeRefresh(); });
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) handlePlanWakeRefresh();
    });
    window.addEventListener('offline', () => {
        savePlanificarOfflineSnapshot();
        updatePlanOfflineIndicator(true);
    });
    window.addEventListener('online', () => {
        updatePlanOfflineIndicator(false);
        handlePlanWakeRefresh();
    });
}

function checkTechnicianDailyStopsNotice() {
    if (!isTechnicianPlanView()) return;
    const today = typeof localDateKey === 'function' ? localDateKey() : new Date().toISOString().slice(0, 10);
    const stats = typeof getTechnicianDayProgressStats === 'function' ? getTechnicianDayProgressStats(today) : null;
    if (!stats || stats.totalStops <= 0) return;
    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    const noticeKey = `netops_tech_daily_notice_${String(user?.id || user?.username || 'tech')}_${today}`;
    try {
        if (sessionStorage.getItem(noticeKey) === '1') return;
        sessionStorage.setItem(noticeKey, '1');
    } catch (_) { }
    const pendingMsg = stats.pending > 0
        ? ` · ${stats.pending} detalle${stats.pending === 1 ? '' : 's'} pendiente${stats.pending === 1 ? '' : 's'}`
        : ' · Todo atendido';
    notify(`Hoy tienes ${stats.totalStops} parada${stats.totalStops === 1 ? '' : 's'} en ruta${pendingMsg}.`, 'info');
}

function configureTechnicianDashboard() {
    checkTechnicianDailyStopsNotice();
    if (!isTechnicianPlanView()) {
        applyTechnicianViewportLayout();
        return;
    }
    const continuityBanner = document.getElementById('plan-continuity-recommendations-banner');
    if (continuityBanner) {
        continuityBanner.style.display = 'none';
        continuityBanner.innerHTML = '';
    }
    applyTechnicianViewportLayout();
    if (!document.body.dataset.techView) document.body.dataset.techView = 'details';
    if (!selectedCalendarDate) selectedCalendarDate = localDateKey();
    const user = getCurrentUser();
    const firstName = String(user?.name || user?.username || 'Tecnico').trim().split(/\s+/)[0];
    const todayText = new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const hero = document.querySelector('.hero-panel');
    if (hero) {
        hero.classList.add('tech-dashboard-hero');
        hero.innerHTML = `<div><div class="tech-hero-eyebrow">Mi día</div><h1>¡Hola, ${escapeHtml(firstName)}!</h1><p>${escapeHtml(todayText.charAt(0).toUpperCase() + todayText.slice(1))}</p></div><div class="tech-hero-signal" aria-hidden="true"><span></span><i></i><b></b></div>`;
    }
    const shell = document.querySelector('.plan-shell');
    const calendar = document.getElementById('plan-calendar');
    const kpis = document.querySelector('.plan-kpi-bar');
    const mapBox = document.getElementById('plan-map-box');
    const board = document.querySelector('.plan-board');
    if (shell) {
        const today = new Date(`${selectedCalendarDate}T12:00:00`);
        const monday = new Date(today);
        monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
        const allStops = getPlanStopsForView('general');
        const days = Array.from({ length: 7 }, (_, index) => {
            const date = new Date(monday);
            date.setDate(monday.getDate() + index);
            const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
            const active = dateKey === selectedCalendarDate ? 'active' : '';
            const dayStopsCount = allStops.filter(s => (s.scheduledDate || '') === dateKey).length;
            const hasWork = dayStopsCount > 0 ? 'has-work' : '';
            return `<button type="button" class="tech-week-day ${active} ${hasWork}" onclick="selectTechnicianAgendaDate('${dateKey}')"><small>${date.toLocaleDateString('es-MX', { weekday: 'short' }).replace('.', '')}</small><strong>${date.getDate()}</strong>${dayStopsCount > 0 ? '<i class="tech-work-dot" title="Trabajo asignado"></i>' : ''}</button>`;
        }).join('');
        const toolbarInner = `
            <div class="tech-agenda-title">
                <h1>Mi agenda</h1>
                <button type="button" class="tech-today-pill" onclick="selectTechnicianAgendaDate('${localDateKey()}')">Hoy</button>
            </div>
            <div class="tech-day-label">Elige el día</div>
            <div class="tech-month-row">
                <button type="button" onclick="shiftTechnicianAgendaWeek(-1)" aria-label="Semana anterior">&#8249;</button>
                <strong>${today.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })}</strong>
                <button type="button" onclick="shiftTechnicianAgendaWeek(1)" aria-label="Semana siguiente">&#8250;</button>
            </div>
            <div class="tech-week-strip">${days}</div>
        `;
        const existingToolbar = document.querySelector('.tech-calendar-toolbar');
        if (existingToolbar) {
            existingToolbar.innerHTML = toolbarInner;
        } else {
            shell.insertAdjacentHTML('afterbegin', `<section class="tech-calendar-toolbar">${toolbarInner}</section>`);
        }
    }
    const toolbar = document.querySelector('.tech-calendar-toolbar');
    toolbar?.querySelector('.tech-summary-toggle')?.remove();

    // Inyectar barra compacta de progreso en móvil/pantalla técnica (máxima prioridad a los detalles)
    if (shell && !document.getElementById('tech-progress-card')) {
        const progressCardHtml = `
            <section class="tech-progress-compact" id="tech-progress-card">
                <div class="tech-progress-compact-row">
                    <div class="tech-progress-compact-info">
                        <svg class="tech-progress-compact-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 20V10M12 20V4M6 20v-6"/></svg>
                        <span class="tech-progress-compact-label">Avance</span>
                        <strong class="tech-progress-compact-pct" id="tech-progress-percent-badge">0%</strong>
                        <span class="tech-progress-compact-sep">·</span>
                        <span class="tech-progress-compact-detail" id="tech-stat-detalles">0 de 0</span>
                        <span class="tech-progress-compact-sep">·</span>
                        <span class="tech-progress-compact-pueblos" id="tech-stat-pueblos">0 pueblos</span>
                        <span class="tech-compact-urgent-tag" id="tech-stat-pill-urgent" style="display:none">
                            <span id="tech-stat-urgentes">0</span>
                        </span>
                    </div>
                    <button type="button" class="tech-compact-summary-btn" onclick="openTechnicianProductivitySummary()" title="Ver resumen del día">
                        Resumen
                    </button>
                </div>
                <div class="tech-progress-bar-track">
                    <div class="tech-progress-bar-fill" id="tech-progress-bar-fill" style="width: 0%"></div>
                </div>
            </section>
        `;
        if (toolbar) {
            toolbar.insertAdjacentHTML('afterend', progressCardHtml);
        } else {
            shell.insertAdjacentHTML('afterbegin', progressCardHtml);
        }
    }
    if (!document.getElementById('tech-weather-card')) {
        const progressCard = document.getElementById('tech-progress-card') || document.getElementById('tech-progress-compact');
        if (progressCard) {
            progressCard.insertAdjacentHTML('afterend', '<section id="tech-weather-card" class="tech-weather-card" style="display:none;"></section>');
        }
    }

    if (shell && calendar && calendar.parentElement !== shell && typeof shell.appendChild === 'function') shell.appendChild(calendar);
    if (mapBox) {
        mapBox.classList?.add?.('tech-route-map-card');
        const head = mapBox.querySelector?.('.plan-map-panel-head');
        if (head) head.innerHTML = `<strong><span class="tech-map-icon">◇</span> Mapa de paradas</strong>`;
        if (!document.getElementById('tech-route-overview') && typeof mapBox.insertAdjacentHTML === 'function') {
            mapBox.insertAdjacentHTML('beforebegin', `<section id="tech-route-overview" class="tech-route-overview"><div class="tech-route-overview-head"><span>Tu ruta</span><h2 id="tech-route-overview-title">Ruta asignada</h2><small id="tech-route-overview-date"></small></div><div id="tech-route-overview-kpis" class="tech-route-overview-kpis"></div><div id="tech-route-travel-summary" class="tech-route-travel-summary"></div><div id="tech-route-stop-names" class="tech-route-stop-names"></div></section>`);
        }
    }
    if (board) {
        board.classList?.add?.('tech-today-board');
        const title = board.querySelector?.('#plan-title');
        if (title) title.textContent = 'Trabajos de hoy';
        let dayMapCard = document.getElementById('tech-day-map-card');
        const buildDayMapInner = () => `
    <div class="tech-day-map-header">
        <div>
            <strong>Mapa de hoy</strong>
            <small id="tech-day-map-date"></small>
        </div>
        <button type="button" class="btn bsm bgh" id="tech-day-map-toggle-btn" onclick="toggleTechnicianDayMapCard()">Ver mapa del día</button>
    </div>
    <div class="tech-day-map-body">
        <div class="tech-map-privacy-notice" id="tech-map-privacy-notice" style="margin:0 14px 10px;padding:10px 12px;border-radius:10px;background:#f0fdf4;border:1px solid #bbf7d0;color:#166534;font-size:11px;line-height:1.4;display:flex;align-items:flex-start;gap:8px;">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0;margin-top:1px;"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            <span>Tu ubicación solo se utiliza localmente en este dispositivo para calcular la ruta y no se almacena ni se usa para ningún otro fin.</span>
        </div>
        <div id="tech-day-map" class="tech-day-map"></div>
        <div id="tech-locations-sheet" class="tech-map-locations-sheet" style="display:none;"></div>
    </div>`;
        if (!dayMapCard) {
            if (typeof board.insertAdjacentHTML === 'function') {
                board.insertAdjacentHTML('afterend', `<section id="tech-day-map-card" class="tech-day-map-card is-collapsed">${buildDayMapInner()}</section>`);
                dayMapCard = document.getElementById('tech-day-map-card');
            }
        } else if (dayMapCard.parentElement === board && typeof board.after === 'function') {
            board.after(dayMapCard);
        }
        if (dayMapCard && typeof dayMapCard.querySelector === 'function' && !dayMapCard.querySelector('#tech-day-map')) {
            dayMapCard.classList?.add?.('is-collapsed');
            dayMapCard.innerHTML = buildDayMapInner();
        }
        if (dayMapCard && (!document.body.dataset.techView || document.body.dataset.techView === 'details')) {
            dayMapCard.style.display = 'block';
        }
    }
    const initials = String(firstName || 'TC').trim().slice(0, 2).toUpperCase() || 'TC';
    if (!document.querySelector('.tech-mobile-header')) {
        document.body.insertAdjacentHTML('afterbegin', `<header class="tech-mobile-header" id="tech-mobile-header">
            <div class="tech-header-brand">
                <div class="tech-header-avatar" id="tech-header-avatar" aria-hidden="true">${escapeHtml(initials)}</div>
                <div class="tech-header-title">
                    <strong id="tech-header-user-name">Hola, ${escapeHtml(firstName)}</strong>
                    <small id="tech-header-today-date">${escapeHtml(todayText.charAt(0).toUpperCase() + todayText.slice(1))}</small>
                </div>
            </div>
            <div class="tech-header-right">
                <button type="button" class="tech-sync-pill is-online" id="tech-sync-pill" onclick="openTechnicianOfflineCacheModal()" title="Almacenamiento local y caché offline">
                    <span class="tech-sync-dot" aria-hidden="true"></span>
                    <span id="tech-sync-pill-text">En línea</span>
                </button>
                <button type="button" class="tech-header-refresh" onclick="typeof retryTechnicianPlanLoad === 'function' ? retryTechnicianPlanLoad() : renderPlan()" aria-label="Actualizar ruta" title="Actualizar ruta">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>
                </button>
                <button type="button" class="tech-header-logout" onclick="logout()" aria-label="Cerrar sesión" title="Cerrar sesión">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5"></path><path d="M15 12H3"></path><path d="M14 4h4a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-4"></path></svg>
                </button>
            </div>
        </header>`);
    } else {
        const headerEl = document.querySelector('.tech-mobile-header');
        headerEl?.querySelector('a[href*="detailKind=residential"]')?.remove();
        const avatarEl = document.getElementById('tech-header-avatar');
        const titleStrong = headerEl?.querySelector('.tech-header-title strong');
        const titleSmall = headerEl?.querySelector('.tech-header-title small');
        if (avatarEl) avatarEl.textContent = initials;
        if (titleStrong) titleStrong.textContent = `Hola, ${firstName}`;
        if (titleSmall) titleSmall.textContent = todayText.charAt(0).toUpperCase() + todayText.slice(1);
        const existingBell = document.querySelector('.tech-header-bell');
        if (existingBell) existingBell.remove();
        const existingBadge = document.getElementById('tech-mobile-bell-count');
        if (existingBadge) existingBadge.remove();
    }
    if (!document.querySelector('.tech-bottom-nav')) {
        document.body.insertAdjacentHTML('beforeend', `<nav class="tech-bottom-nav tech-bottom-nav-three" id="tech-bottom-nav" aria-label="Opciones del técnico"><button class="active" type="button" onclick="openTechnicianDetails()"><svg class="tech-nav-svg" viewBox="0 0 24 24"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v0a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v0Zm0 9h6m-6 4h4"/></svg><span>Detalles</span></button><button type="button" onclick="openTechnicianRouteMap()"><svg class="tech-nav-svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg><span>Ruta</span></button><button type="button" onclick="openTechnicianAddMenu()"><svg class="tech-nav-svg" viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><span>Agregar</span></button></nav>`);
    }
    updateTechnicianSyncPill();
    renderTechnicianRouteOverview();
    renderTechnicianPlanBanner();
    updateTechnicianProgressCard();
    updateTechnicianMobileBellBadge();
    setTimeout(renderTechnicianDayMap, 0);
    requestTechnicianRealtimeWeather();
}

function toggleTechnicianDayMapCard() {
    const card = document.getElementById('tech-day-map-card');
    const btn = document.getElementById('tech-day-map-toggle-btn');
    if (!card) return;
    const collapsed = card.classList.toggle('is-collapsed');
    if (btn) btn.textContent = collapsed ? 'Ver mapa del día' : 'Ocultar mapa';
    if (!collapsed) {
        setTimeout(() => {
            if (typeof renderTechnicianDayMap === 'function') renderTechnicianDayMap();
            if (typeof techDayMap !== 'undefined' && techDayMap && typeof techDayMap.invalidateSize === 'function') {
                techDayMap.invalidateSize();
            }
        }, 80);
    }
}

function updateTechnicianSyncPill() {
    const pill = document.getElementById('tech-sync-pill');
    const textEl = document.getElementById('tech-sync-pill-text');
    if (!pill?.classList || !textEl) return;
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    const pending = typeof getPendingOutboxCount === 'function' ? Number(getPendingOutboxCount()) || 0 : 0;
    const hasLocal = Boolean(window._techOfflineCacheMeta?.savedAt);
    pill.classList.remove('is-online', 'is-offline', 'is-pending');
    if (!online) {
        pill.classList.add('is-offline');
        textEl.textContent = pending > 0 ? `Sin red (${pending})` : (hasLocal ? 'Caché local' : 'Sin red');
    } else if (pending > 0) {
        pill.classList.add('is-pending');
        textEl.textContent = `${pending} por subir`;
    } else if (window.netopsUsingCachedState && hasLocal) {
        pill.classList.add('is-pending');
        textEl.textContent = 'Caché local';
    } else {
        pill.classList.add('is-online');
        textEl.textContent = hasLocal ? 'En caché' : 'En línea';
    }
}

if (typeof window !== 'undefined' && !window.__techSyncListenerBound) {
    window.__techSyncListenerBound = true;
    window.addEventListener('online', () => { if (typeof updateTechnicianSyncPill === 'function') updateTechnicianSyncPill(); });
    window.addEventListener('offline', () => { if (typeof updateTechnicianSyncPill === 'function') updateTechnicianSyncPill(); });
}

function renderTechnicianPlanBanner() {
    if (!isTechnicianPlanView()) {
        const existing = document.getElementById('tech-plan-banner');
        if (existing) existing.style.display = 'none';
        return;
    }
    const shell = document.querySelector('.plan-shell');
    if (!shell) return;
    const myTechId = getLoggedTechnicianId();
    const allGeneralPlans = getGeneralPlans().filter(p => !p.deletedAt);
    const isActualTech = typeof userHasRole === 'function' && userHasRole('tecnico');
    let techPlans = allGeneralPlans.filter(p => isPlanAssignedToTech(p, myTechId));
    if (!techPlans.length && !isActualTech && allGeneralPlans.length > 0) {
        techPlans = allGeneralPlans;
    }
    const currentPlan = getSelectedGeneralPlan();
    let banner = document.getElementById('tech-plan-banner');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'tech-plan-banner';
        banner.className = 'tech-plan-banner';
        const progressCard = document.getElementById('tech-progress-card');
        if (progressCard && progressCard.parentNode === shell) {
            shell.insertBefore(banner, progressCard);
        } else {
            shell.insertAdjacentElement('afterbegin', banner);
        }
    }

    if (!techPlans.length || !currentPlan) {
        if (_planInitialCloudLoading) {
            banner.className = 'tech-plan-banner is-loading-hidden';
            banner.innerHTML = '';
            banner.style.display = 'none';
            return;
        }
        banner.classList.remove('is-loading-hidden');
        if (typeof window !== 'undefined' && window.netopsCloudLoadOk === false) {
            banner.className = 'tech-plan-banner is-empty';
            banner.innerHTML = `
                <span class="tech-plan-banner-icon">📡</span>
                <div class="tech-plan-banner-text">
                    <strong style="font-size:13px;color:#92400e;">Sin conexión con el servidor</strong>
                    <small style="font-size:11px;color:#b45309;">Pulsa reintentar para descargar tu ruta.</small>
                </div>
                <button type="button" class="btn bsm bc" onclick="retryTechnicianPlanLoad()" style="margin-left:auto;white-space:nowrap;">Reintentar</button>
            `;
            banner.style.display = 'flex';
            return;
        }
        banner.className = 'tech-plan-banner is-empty';
        banner.innerHTML = `
            <span class="tech-plan-banner-icon">⚠️</span>
            <div class="tech-plan-banner-text">
                <strong style="font-size:13px;color:#92400e;">Sin ruta asignada</strong>
                <small style="font-size:11px;color:#b45309;">Actualmente no hay un plan de trabajo asignado.</small>
            </div>
        `;
        banner.style.display = 'flex';
        return;
    }

    const currentStopsCount = (currentPlan.stops || []).filter(s => !s.deletedAt).length;

    if (techPlans.length <= 1) {
        banner.className = 'tech-plan-banner';
        banner.innerHTML = `
            <div class="tech-plan-banner-pill">
                <span class="tech-plan-banner-icon">🗺️</span>
                <div class="tech-plan-banner-text">
                    <span class="tech-plan-banner-label">Ruta asignada</span>
                    <strong class="tech-plan-banner-name">${escapeHtml(currentPlan.name)}</strong>
                </div>
                <span class="tech-plan-banner-count">${currentStopsCount} parada${currentStopsCount === 1 ? '' : 's'}</span>
            </div>
        `;
        banner.style.display = 'block';
    } else {
        banner.className = 'tech-plan-banner';
        banner.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
                <span class="tech-plan-banner-label">Tus rutas asignadas (${techPlans.length}):</span>
                <span class="tech-plan-banner-count">${currentStopsCount} parada${currentStopsCount === 1 ? '' : 's'} en actual</span>
            </div>
            <div class="tech-plan-banner-chips">
                ${techPlans.map(p => {
                    const isActive = currentPlan && p.id === currentPlan.id;
                    const stopCount = (p.stops || []).filter(s => !s.deletedAt).length;
                    return `
                        <button type="button" class="tech-plan-chip ${isActive ? 'is-active' : ''}" onclick="selectGeneralPlan('${escapeAttr(p.id)}')">
                            <span>🗺️</span>
                            <strong>${escapeHtml(p.name)}</strong>
                            <small>(${stopCount})</small>
                        </button>
                    `;
                }).join('')}
            </div>
        `;
        banner.style.display = 'block';
    }
}
window.renderTechnicianPlanBanner = renderTechnicianPlanBanner;

function getTechnicianPendingDispatches() {
    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    const username = normalizeName(user?.username || '');
    const userDisplayName = normalizeName(user?.name || '');
    const userId = String(user?.id || '');
    const tech = (state.technicians || []).find(t =>
        !t.deletedAt && (
            (userId && String(t.userId || '') === userId) ||
            (t.id && String(t.id) === userId) ||
            (username && normalizeName(t.usuario || '') === username) ||
            (username && normalizeName(t.nombre || '') === username) ||
            (userDisplayName && normalizeName(t.nombre || '') === userDisplayName)
        )
    );
    const techId = tech?.id || '';
    const techUserId = tech?.userId || '';
    const techNombre = normalizeName(tech?.nombre || '');
    const techUsuario = normalizeName(tech?.usuario || '');

    const isMatch = mov => {
        if (!mov) return false;
        const movTechId = String(mov.technicianId || '');
        const movTechUserId = String(mov.technicianUserId || '');
        if (techId && (movTechId === techId || movTechUserId === techId)) return true;
        if (techUserId && (movTechId === techUserId || movTechUserId === techUserId)) return true;
        if (userId && (movTechId === userId || movTechUserId === userId)) return true;
        const movName = normalizeName(mov.technicianName || '');
        if (movName) {
            if (username && movName === username) return true;
            if (userDisplayName && movName === userDisplayName) return true;
            if (techNombre && movName === techNombre) return true;
            if (techUsuario && movName === techUsuario) return true;
        }
        return false;
    };

    const pending = [];
    const seen = new Set();

    // 1. Movimientos directos desde la tabla de movimientos de material
    const directMovements = Array.isArray(state.materialMovements) ? state.materialMovements : [];
    for (const mov of directMovements) {
        if (!mov || !mov.id || seen.has(mov.id)) continue;
        if (isMatch(mov)) {
            const status = mov.status || 'pending_receipt';
            if (status === 'pending_receipt' || status === 'pending_handover') {
                seen.add(mov.id);
                const items = Array.isArray(mov.items) && mov.items.length
                    ? mov.items
                    : [{ materialId: mov.materialId || '', materialName: mov.materialName || 'Material', quantity: Number(mov.quantity) || 0, unit: mov.unit || 'pieza' }];
                pending.push({
                    ...mov,
                    items,
                    status,
                    isEdited: !!mov.isEdited,
                    editedAt: mov.editedAt || null,
                    editedByName: mov.editedByName || '',
                    returnDetails: mov.returnDetails || null
                });
            }
        }
    }

    // 2. Historial en state.materials
    for (const m of (state.materials || [])) {
        for (const mov of (m.movements || [])) {
            if (!mov || !mov.id || seen.has(mov.id)) continue;
            if (isMatch(mov)) {
                const status = mov.status || 'pending_receipt';
                if (status === 'pending_receipt' || status === 'pending_handover') {
                    seen.add(mov.id);
                    const items = Array.isArray(mov.items) && mov.items.length
                        ? mov.items
                        : [{ materialId: mov.materialId || m.id, materialName: mov.materialName || m.name, quantity: Number(mov.quantity) || 0, unit: mov.unit || m.unit || 'pieza' }];
                    pending.push({
                        ...mov,
                        materialId: mov.materialId || m.id,
                        materialName: mov.materialName || m.name,
                        items,
                        status,
                        isEdited: !!mov.isEdited,
                        editedAt: mov.editedAt || null,
                        editedByName: mov.editedByName || '',
                        returnDetails: mov.returnDetails || null
                    });
                }
            }
        }
    }
    return pending;
}

function dismissTechnicianMaterialPrompt() {
    try {
        sessionStorage.setItem('dismissed_tech_material_prompt', '1');
    } catch (_) { }
    if (typeof CM === 'function') CM('tech-pending-material-prompt-mo');
}
window.dismissTechnicianMaterialPrompt = dismissTechnicianMaterialPrompt;

function checkTechnicianPendingMaterialPrompt(force = false) {
    if (!isTechnicianPlanView()) return;
    if (!force) {
        try {
            if (sessionStorage.getItem('dismissed_tech_material_prompt') === '1') return;
        } catch (_) { }
    }
    const pending = getTechnicianPendingDispatches();
    const promptMo = document.getElementById('tech-pending-material-prompt-mo');
    const container = document.getElementById('tech-pending-prompt-content');
    if (!promptMo || !container) return;

    if (!pending.length) {
        if (typeof CM === 'function') CM('tech-pending-material-prompt-mo');
        return;
    }

    const hasPendingReceipt = pending.some(d => d.status === 'pending_receipt');
    const hasPendingHandover = pending.some(d => d.status === 'pending_handover');

    const promptTitle = document.getElementById('tech-pending-prompt-title');
    const promptDesc = document.getElementById('tech-pending-prompt-desc');
    if (promptTitle && promptDesc) {
        if (hasPendingReceipt && !hasPendingHandover) {
            promptTitle.textContent = 'Material entregado';
            promptDesc.textContent = 'Soporte te asignó material. Confirma lo que recibiste para usarlo hoy.';
        } else if (!hasPendingReceipt && hasPendingHandover) {
            promptTitle.textContent = 'Confirmar material devuelto';
            promptDesc.textContent = 'Soporte anotó el material que devolviste. Confirma las cantidades para cerrar la entrega.';
        } else {
            promptTitle.textContent = 'Avisos de material';
            promptDesc.textContent = 'Revisa y confirma las entregas y recepciones de material pendientes con soporte.';
        }
    }

    container.innerHTML = pending.map(d => {
        const isReceipt = d.status === 'pending_receipt';
        const isHandover = d.status === 'pending_handover';
        const isEdited = !!d.isEdited;
        const items = Array.isArray(d.items) && d.items.length ? d.items : [{ materialName: d.materialName, quantity: d.quantity, unit: d.unit || 'pieza' }];
        const dateStr = d.at ? new Date(d.at).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : 'Reciente';

        // Determinar folios claros ENT-###### y REC-###### con id único compartido
        let numFolioStr = '';
        if (d.deliveryFolio && /^ENT-(\d+)/i.test(d.deliveryFolio)) {
            numFolioStr = d.deliveryFolio.match(/^ENT-(\d+)/i)[1].padStart(6, '0');
        } else if (d.receiptFolio && /^REC-(\d+)/i.test(d.receiptFolio)) {
            numFolioStr = d.receiptFolio.match(/^REC-(\d+)/i)[1].padStart(6, '0');
        } else if (d.folio && /^(?:ENT|REC)-(\d+)/i.test(d.folio)) {
            numFolioStr = d.folio.match(/^(?:ENT|REC)-(\d+)/i)[1].padStart(6, '0');
        } else {
            let hash = 0;
            const str = String(d.id || '0');
            for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) & 0xffffffff;
            numFolioStr = String(Math.abs(hash) % 1000000).padStart(6, '0');
        }

        const deliveryFolio = `ENT-${numFolioStr}`;
        const receiptFolio = `REC-${numFolioStr}`;
        const currentFolio = isHandover ? receiptFolio : deliveryFolio;

        if (isReceipt) {
            const itemsHtml = items.map(it => `
                <div class="dispatch-item-line">
                    <span class="mat-name">${escapeHtml(it.materialName)}</span>
                    <span class="mat-qty">${Number(it.quantity || 0).toLocaleString('es-MX')} ${escapeHtml(it.unit || 'pieza')}</span>
                </div>
            `).join('');

            return `
                <div class="dispatch-card" style="margin-bottom:12px;background:#fff;border:1px solid #dfe6ef;border-radius:14px;padding:16px">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                        <span class="dispatch-folio-tag delivery" style="display:inline-flex;padding:3px 8px;border-radius:6px;font-family:monospace;font-size:12px;font-weight:800;background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe">${escapeHtml(deliveryFolio)}</span>
                        <span class="dispatch-badge status-pending_receipt">Por confirmar</span>
                    </div>

                    ${isEdited ? `
                        <div class="dispatch-edited-warning">
                            <span class="dispatch-edited-badge">Cambio en material</span>
                            <p>Soporte actualizó las piezas de esta entrega. Revísalas antes de confirmar.</p>
                        </div>
                    ` : ''}

                    <div class="dispatch-items-table">
                        <div style="font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase;margin-bottom:4px">
                            Materiales entregados (${items.length}):
                        </div>
                        ${itemsHtml}
                    </div>

                    <div style="font-size:12px;color:#64748b;margin:8px 0">
                        <div>Entregó soporte: <strong>${escapeHtml(d.createdByName || 'Soporte')}</strong> · ${dateStr}</div>
                        ${d.reference ? `<div>Referencia: <strong>${escapeHtml(d.reference)}</strong></div>` : ''}
                        ${d.notes ? `<div style="font-style:italic;margin-top:2px">${escapeHtml(d.notes)}</div>` : ''}
                    </div>

                    <div style="display:grid;grid-template-columns:1fr auto;gap:8px;margin-top:6px">
                        <button type="button" class="btn bg2" onclick="confirmarRecepcionDesdePlan('${d.id}')" style="min-height:46px;font-size:13px;font-weight:800;border-radius:10px">
                            ${isEdited ? 'Confirmar recepción (actualizado)' : '✓ Confirmar que recibí'}
                        </button>
                        <button type="button" class="btn br" onclick="rechazarRecepcionDesdePlan('${d.id}')" style="min-height:46px;padding:0 14px;font-size:12px;font-weight:800;border-radius:10px;background:#fee2e2;color:#dc2626;border:1px solid #fecdd3" title="No estoy de acuerdo con este material y deseo devolverlo a soporte">
                            Devolver
                        </button>
                    </div>
                </div>
            `;
        }

        // isHandover (Soporte colocó cantidades y espera confirmación del técnico)
        const returnDateStr = d.receivedAt ? new Date(d.receivedAt).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : dateStr;
        const returnAdmin = d.receivedByAdminName || d.returnDetails?.adminReceivedByName || 'Soporte';
        const returnNotes = d.receiveNotes || d.returnDetails?.adminNotes || d.notes || '';
        const returnItems = Array.isArray(d.returnDetails?.items) && d.returnDetails.items.length ? d.returnDetails.items : null;

        let returnBreakdownHtml = '';
        if (returnItems) {
            returnBreakdownHtml = returnItems.map(rit => `
                <div style="padding:6px 0;border-bottom:1px dashed #fed7aa;display:flex;justify-content:space-between;align-items:center;font-size:12px">
                    <div>
                        <strong style="color:#0b1f46">${escapeHtml(rit.materialName)}</strong>
                        <div style="font-size:11px;color:#64748b">Entregado original: ${Number(rit.deliveredQuantity || 0).toLocaleString('es-MX')} ${escapeHtml(rit.unit || 'pieza')}</div>
                    </div>
                    <div style="text-align:right">
                        <span style="color:#047857;font-weight:800">Devuelto: ${Number(rit.returnedGood || 0).toLocaleString('es-MX')}</span>
                        ${rit.usedQuantity > 0 ? `<div style="color:#0284c7;font-weight:700;font-size:11px">Utilizado: ${Number(rit.usedQuantity).toLocaleString('es-MX')}</div>` : ''}
                        ${rit.returnedDamaged > 0 ? `<div style="color:#dc2626;font-weight:700;font-size:11px">Dañado: ${Number(rit.returnedDamaged).toLocaleString('es-MX')}</div>` : ''}
                    </div>
                </div>
            `).join('');
        } else {
            returnBreakdownHtml = `
                <div style="font-size:12px;padding:4px 0">
                    <div>Material: <strong>${escapeHtml(d.materialName)}</strong></div>
                    <div style="color:#047857;font-weight:700;margin-top:2px">Devuelto buen estado: ${Number(d.returnedChange || 0).toLocaleString('es-MX')} ${escapeHtml(d.unit || 'pieza')}</div>
                    ${d.usedQuantity > 0 ? `<div style="color:#0284c7;font-weight:700">Utilizado: ${Number(d.usedQuantity).toLocaleString('es-MX')}</div>` : ''}
                    ${d.returnedDamaged > 0 ? `<div style="color:#dc2626;font-weight:700">Dañado: ${Number(d.returnedDamaged).toLocaleString('es-MX')}</div>` : ''}
                </div>
            `;
        }

        return `
            <div class="dispatch-card" style="margin-bottom:12px;background:#fff;border:1px solid #dfe6ef;border-radius:14px;padding:16px">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                    <span class="dispatch-folio-tag receipt" style="display:inline-flex;padding:3px 8px;border-radius:6px;font-family:monospace;font-size:12px;font-weight:800;background:#f0fdf4;color:#15803d;border:1px solid #bbf7d0">${escapeHtml(receiptFolio)}</span>
                    <span class="dispatch-badge status-pending_handover">Por confirmar devolución</span>
                </div>

                <div style="background:#fff8f1;border:1px solid #fed7aa;border-radius:10px;padding:10px 14px;margin:8px 0">
                    <div style="font-size:11px;font-weight:800;color:#9a3412;text-transform:uppercase;margin-bottom:6px">
                        Cantidades registradas por Soporte:
                    </div>
                    ${returnBreakdownHtml}
                </div>

                <div style="font-size:12px;color:#64748b;margin:8px 0">
                    <div>Recibió soporte: <strong>${escapeHtml(returnAdmin)}</strong> · ${returnDateStr}</div>
                    <div>Folio de entrega base: <span style="font-family:monospace;font-weight:700;color:#1d4ed8">${escapeHtml(deliveryFolio)}</span></div>
                    ${d.reference ? `<div>Referencia: <strong>${escapeHtml(d.reference)}</strong></div>` : ''}
                    ${returnNotes ? `<div style="font-style:italic;margin-top:2px">Notas de recepción: ${escapeHtml(returnNotes)}</div>` : ''}
                </div>

                <div style="display:grid;grid-template-columns:1fr auto;gap:8px;margin-top:6px">
                    <button type="button" class="btn bc" onclick="confirmarEntregaTecnicoDesdePlan('${d.id}')" style="min-height:46px;font-size:13px;font-weight:800;border-radius:10px;background:#ea580c;border-color:#ea580c">
                        ✓ Confirmar devolución
                    </button>
                    <button type="button" class="btn br" onclick="rechazarEntregaDesdePlan('${d.id}')" style="min-height:46px;padding:0 14px;font-size:12px;font-weight:800;border-radius:10px;background:#fee2e2;color:#dc2626;border:1px solid #fecdd3" title="No estoy de acuerdo con las cantidades y deseo devolverlo a soporte">
                        Devolver
                    </button>
                </div>
            </div>
        `;
    }).join('');

    if (typeof OM === 'function') OM('tech-pending-material-prompt-mo');
}

async function confirmarRecepcionDesdePlan(dispatchId) {
    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    const now = new Date().toISOString();
    let targetDispatch = null;

    if (Array.isArray(state.materialMovements)) {
        targetDispatch = state.materialMovements.find(x => x.id === dispatchId);
    }
    if (!targetDispatch) {
        for (const m of (state.materials || [])) {
            for (const mov of (m.movements || [])) {
                if (mov.id === dispatchId) {
                    targetDispatch = mov;
                    break;
                }
            }
            if (targetDispatch) break;
        }
    }

    if (!targetDispatch) return notify('Envío de material no encontrado.', 'err');

    const itemsText = Array.isArray(targetDispatch.items) && targetDispatch.items.length
        ? targetDispatch.items.map(i => `${i.quantity} ${i.unit} de ${i.materialName}`).join(', ')
        : `${targetDispatch.quantity} ${targetDispatch.unit} de ${targetDispatch.materialName}`;

    // Cerrar aviso para dar paso directo y limpio a la firma digital en celular/web
    if (typeof CM === 'function') CM('tech-pending-material-prompt-mo');

    // FIRMA DIGITAL DEL TÉCNICO EN CELULAR / WEB (OBLIGATORIA)
    const techSignerName = user.name || user.username || targetDispatch.technicianName || 'Técnico';
    const sig = typeof promptDigitalSignature === 'function'
        ? await promptDigitalSignature({
            title: 'Firma de recepción de material',
            subtitle: `Firma con tu dedo para confirmar que recibiste: ${itemsText}.`,
            signerName: techSignerName,
            role: 'Recibe (Técnico)'
        })
        : (typeof window.promptDigitalSignature === 'function'
            ? await window.promptDigitalSignature({
                title: 'Firma de recepción de material',
                subtitle: `Firma con tu dedo para confirmar que recibiste: ${itemsText}.`,
                signerName: techSignerName,
                role: 'Recibe (Técnico)'
            })
            : null);

    if (!sig || !sig.signature) {
        if (typeof OM === 'function') OM('tech-pending-material-prompt-mo');
        if (typeof notify === 'function') notify('Firma requerida para confirmar recepción.', 'warn');
        return;
    }

    targetDispatch.status = 'received';
    targetDispatch.acceptedAt = now;
    targetDispatch.acceptedBy = user.id || '';
    targetDispatch.acceptedByName = techSignerName;
    targetDispatch.receiverSignature = sig.signature;
    targetDispatch.receiverSignatureAt = sig.timestamp || now;
    targetDispatch.receiverSignatureName = sig.signerName || techSignerName;
    targetDispatch.receiverSignatureRole = sig.role || 'Recibe (Técnico)';
    targetDispatch.updatedAt = now;

    if (Array.isArray(state.materialMovements)) {
        const idx = state.materialMovements.findIndex(x => x.id === dispatchId);
        if (idx >= 0) state.materialMovements[idx] = { ...targetDispatch };
    }

    for (const m of (state.materials || [])) {
        const idx = (m.movements || []).findIndex(x => x.id === dispatchId);
        if (idx >= 0) {
            m.movements[idx] = { ...targetDispatch };
            m.updatedAt = now;
        }
    }

    if (typeof saveRecord === 'function') {
        await saveRecord('materialMovements', targetDispatch);
    }
    if (typeof notify === 'function') notify('✓ Recepción física confirmada y firmada de conformidad.', 'ok');

    checkTechnicianPendingMaterialPrompt();
}

async function rechazarRecepcionDesdePlan(dispatchId) {
    if (typeof askReasonPrompt !== 'function') return;
    const motivo = await askReasonPrompt({
        title: 'Devolución de entrega a Soporte Técnico',
        message: 'Indique formalmente el motivo de no conformidad o devolución física del material asignado:',
        placeholder: 'Especifique el motivo, material faltante o inconsistencia física...',
        confirmText: 'Registrar devolución'
    });
    if (!motivo) return;

    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    const now = new Date().toISOString();
    let targetDispatch = null;
    if (Array.isArray(state.materialMovements)) {
        targetDispatch = state.materialMovements.find(x => x.id === dispatchId);
    }
    if (!targetDispatch) {
        for (const m of (state.materials || [])) {
            for (const mov of (m.movements || [])) {
                if (mov.id === dispatchId) {
                    targetDispatch = mov;
                    break;
                }
            }
            if (targetDispatch) break;
        }
    }
    if (!targetDispatch) return notify('Envío de material no encontrado.', 'err');

    targetDispatch.status = 'rejected_delivery';
    targetDispatch.rejectionReason = motivo;
    targetDispatch.rejectedAt = now;
    targetDispatch.rejectedBy = user.id || '';
    targetDispatch.rejectedByName = user.name || user.username || 'Técnico';
    targetDispatch.updatedAt = now;

    if (Array.isArray(state.materialMovements)) {
        const idx = state.materialMovements.findIndex(x => x.id === dispatchId);
        if (idx >= 0) state.materialMovements[idx] = { ...targetDispatch };
    }
    for (const m of (state.materials || [])) {
        const idx = (m.movements || []).findIndex(x => x.id === dispatchId);
        if (idx >= 0) {
            m.movements[idx] = { ...targetDispatch };
            m.updatedAt = now;
        }
    }

    if (typeof saveRecord === 'function') {
        await saveRecord('materialMovements', targetDispatch);
    }
    if (typeof notify === 'function') notify('La entrega de material ha sido devuelta a Soporte Técnico para su corrección.', 'ok');
    checkTechnicianPendingMaterialPrompt();
}

async function rechazarEntregaDesdePlan(dispatchId) {
    if (typeof askReasonPrompt !== 'function') return;
    const motivo = await askReasonPrompt({
        title: 'Devolución de recepción a Soporte Técnico',
        message: 'Indique formalmente el motivo de inconformidad con las cantidades registradas por Soporte Técnico:',
        placeholder: 'Especifique las observaciones o cantidades reales...',
        confirmText: 'Registrar inconformidad'
    });
    if (!motivo) return;

    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    const now = new Date().toISOString();
    let targetDispatch = null;
    if (Array.isArray(state.materialMovements)) {
        targetDispatch = state.materialMovements.find(x => x.id === dispatchId);
    }
    if (!targetDispatch) {
        for (const m of (state.materials || [])) {
            for (const mov of (m.movements || [])) {
                if (mov.id === dispatchId) {
                    targetDispatch = mov;
                    break;
                }
            }
            if (targetDispatch) break;
        }
    }
    if (!targetDispatch) return notify('Envío de material no encontrado.', 'err');

    targetDispatch.status = 'rejected_receipt';
    targetDispatch.receiptRejectionReason = motivo;
    targetDispatch.receiptRejectedAt = now;
    targetDispatch.receiptRejectedBy = user.id || '';
    targetDispatch.receiptRejectedByName = user.name || user.username || 'Técnico';
    targetDispatch.updatedAt = now;

    if (Array.isArray(state.materialMovements)) {
        const idx = state.materialMovements.findIndex(x => x.id === dispatchId);
        if (idx >= 0) state.materialMovements[idx] = { ...targetDispatch };
    }
    for (const m of (state.materials || [])) {
        const idx = (m.movements || []).findIndex(x => x.id === dispatchId);
        if (idx >= 0) {
            m.movements[idx] = { ...targetDispatch };
            m.updatedAt = now;
        }
    }

    if (typeof saveRecord === 'function') {
        await saveRecord('materialMovements', targetDispatch);
    }
    if (typeof notify === 'function') notify('La recepción de material ha sido devuelta a Soporte Técnico para su corrección.', 'ok');
    checkTechnicianPendingMaterialPrompt();
}


async function confirmarEntregaTecnicoDesdePlan(dispatchId) {
    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    const now = new Date().toISOString();
    let targetDispatch = null;

    if (Array.isArray(state.materialMovements)) {
        targetDispatch = state.materialMovements.find(x => x.id === dispatchId);
    }
    if (!targetDispatch) {
        for (const m of (state.materials || [])) {
            for (const mov of (m.movements || [])) {
                if (mov.id === dispatchId) {
                    targetDispatch = mov;
                    break;
                }
            }
            if (targetDispatch) break;
        }
    }

    if (!targetDispatch) return notify('Envío de material no encontrado.', 'err');

    // Cerrar aviso para dar paso directo y limpio a la firma digital en celular/web
    if (typeof CM === 'function') CM('tech-pending-material-prompt-mo');

    // FIRMA DIGITAL DEL TÉCNICO EN CELULAR / WEB (OBLIGATORIA)
    const techSignerName = user.name || user.username || targetDispatch.technicianName || 'Técnico';
    const sig = typeof promptDigitalSignature === 'function'
        ? await promptDigitalSignature({
            title: 'Firma de devolución de material',
            subtitle: 'Firma con tu dedo para certificar la devolución del material a Soporte Técnico.',
            signerName: techSignerName,
            role: 'Entrega (Técnico)'
        })
        : (typeof window.promptDigitalSignature === 'function'
            ? await window.promptDigitalSignature({
                title: 'Firma de devolución de material',
                subtitle: 'Firma con tu dedo para certificar la devolución del material a Soporte Técnico.',
                signerName: techSignerName,
                role: 'Entrega (Técnico)'
            })
            : null);

    if (!sig || !sig.signature) {
        if (typeof OM === 'function') OM('tech-pending-material-prompt-mo');
        if (typeof notify === 'function') notify('Firma requerida para confirmar devolución.', 'warn');
        return;
    }

    targetDispatch.status = targetDispatch.returnReceiverSignature ? 'completed' : 'pending_handover';
    targetDispatch.handoverAcceptedAt = now;
    targetDispatch.handoverAcceptedBy = user.id || '';
    targetDispatch.handoverAcceptedByName = techSignerName;
    targetDispatch.returnGiverSignature = sig.signature;
    targetDispatch.returnGiverSignatureAt = sig.timestamp || now;
    targetDispatch.returnGiverSignatureName = sig.signerName || techSignerName;
    targetDispatch.returnGiverSignatureRole = sig.role || 'Entrega (Técnico)';
    if (targetDispatch.returnDetails) {
        targetDispatch.returnDetails.techConfirmedAt = now;
        targetDispatch.returnDetails.techConfirmedBy = user.id || '';
        targetDispatch.returnDetails.techConfirmedByName = techSignerName;
    }
    targetDispatch.updatedAt = now;

    if (Array.isArray(state.materialMovements)) {
        const idx = state.materialMovements.findIndex(x => x.id === dispatchId);
        if (idx >= 0) state.materialMovements[idx] = { ...targetDispatch };
    }

    for (const m of (state.materials || [])) {
        const idx = (m.movements || []).findIndex(x => x.id === dispatchId);
        if (idx >= 0) {
            m.movements[idx] = { ...targetDispatch };
            m.updatedAt = now;
        }
    }

    if (typeof saveRecord === 'function') {
        await saveRecord('materialMovements', targetDispatch);
    }
    if (typeof notify === 'function') notify('✓ Entrega de material confirmada y firmada de conformidad.', 'ok');

    checkTechnicianPendingMaterialPrompt();
}

function setTechnicianNavActive(index) {
    document.querySelectorAll('.tech-bottom-nav-three > *').forEach((item, itemIndex) => item.classList.toggle('active', itemIndex === index));
}

function openTechnicianDetails() {
    document.body.dataset.techView = 'details';
    setTechnicianNavActive(0);
    applyTechnicianViewportLayout();
    const dayMapCard = document.getElementById('tech-day-map-card');
    if (dayMapCard) dayMapCard.style.display = 'block';
    try { document.querySelector('.tech-calendar-toolbar')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); } catch (_) { }
    setTimeout(() => {
        renderTechnicianDayMap();
        try { technicianDayMap?.invalidateSize(); } catch (_) { }
    }, 80);
    requestTechnicianRealtimeWeather();
}

function openTechnicianRouteMap() {
    document.body.dataset.techView = 'map';
    setTechnicianNavActive(1);
    const box = document.getElementById('plan-map-box');
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (_) { }
    setTimeout(() => {
        renderTechnicianRouteOverview();
        if (typeof initPlanMap === 'function' && !planMap) {
            initPlanMap();
        }
        planMap?.invalidateSize();
        renderPlanMap();
        setTimeout(() => planMap?.invalidateSize(), 120);
    }, 180);
}

function openTechnicianRecommendedRoutes() {
    setTechnicianNavActive(2);
    if (typeof openPresetRoutesModal === 'function') {
        openPresetRoutesModal();
    }
}

const expandedTechRouteStopIds = new Set();

function getDetailLocationInfo(detail) {
    if (!detail) return { hasLocation: false, label: 'Sin ubicación', url: '' };
    const raw = detail.detailLocation || detail.technicianReport?.location || '';
    if (raw && typeof getLocationDisplay === 'function') {
        const loc = getLocationDisplay(raw);
        if (loc && (loc.hasLocation || loc.url)) {
            return {
                hasLocation: true,
                label: loc.label || (loc.lat && loc.lng ? `${loc.lat}, ${loc.lng}` : 'Ubicación registrada'),
                url: loc.url || (loc.lat && loc.lng ? `https://www.google.com/maps?q=${loc.lat},${loc.lng}` : '')
            };
        }
    }
    const lat = safeFloat(detail.lat);
    const lng = safeFloat(detail.lng);
    if (!isNaN(lat) && !isNaN(lng)) {
        return {
            hasLocation: true,
            label: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
            url: `https://www.google.com/maps?q=${lat},${lng}`
        };
    }
    return {
        hasLocation: false,
        label: 'Sin ubicación registrada',
        url: ''
    };
}

function toggleTechnicianRouteStopDetails(stopId) {
    if (expandedTechRouteStopIds.has(stopId)) {
        expandedTechRouteStopIds.delete(stopId);
    } else {
        expandedTechRouteStopIds.add(stopId);
    }
    renderTechnicianRouteOverview();
}

function renderTechnicianRouteOverview() {
    if (!isTechnicianPlanView()) return;
    const plan = getSelectedGeneralPlan();
    const stops = getPlanStopsForView('general');
    const totals = stops.reduce((result, stop) => {
        const progress = getStopProgress(stop);
        result.details += progress.total;
        result.done += progress.done;
        result.pending += progress.pending;
        return result;
    }, { details: 0, done: 0, pending: 0 });
    const title = document.getElementById('tech-route-overview-title');
    const dateBox = document.getElementById('tech-route-overview-date');
    const kpis = document.getElementById('tech-route-overview-kpis');
    if (_planInitialCloudLoading && !stops.length) {
        if (title) title.textContent = 'Cargando tu ruta...';
        if (dateBox) dateBox.textContent = 'Sincronizando paradas asignadas...';
        if (kpis) kpis.innerHTML = `<div><strong>…</strong><small>pueblos</small></div><div><strong>…</strong><small>trabajos</small></div><div><strong>…</strong><small>listos</small></div><div><strong>…</strong><small>pendientes</small></div>`;
        const travelSummaryLoading = document.getElementById('tech-route-travel-summary');
        if (travelSummaryLoading) { travelSummaryLoading.style.display = 'none'; travelSummaryLoading.innerHTML = ''; }
        const namesLoading = document.getElementById('tech-route-stop-names');
        if (namesLoading) namesLoading.innerHTML = renderTechnicianMobileLoadingHtml();
        return;
    }
    if (title) title.textContent = plan ? (plan.name || 'Ruta asignada') : 'Sin ruta asignada';
    if (dateBox) dateBox.textContent = plan
        ? `${stops.length} parada${stops.length === 1 ? '' : 's'} programada${stops.length === 1 ? '' : 's'}`
        : 'Actualmente no tienes una ruta asignada';
    if (kpis) kpis.innerHTML = `<div><strong>${stops.length}</strong><small>pueblos</small></div><div><strong>${totals.details}</strong><small>trabajos</small></div><div><strong>${totals.done}</strong><small>listos</small></div><div><strong>${totals.pending}</strong><small>pendientes</small></div>`;
    const feasibility = calculateDayRouteFeasibility(stops);
    const travelSummary = document.getElementById('tech-route-travel-summary');
    if (travelSummary) {
        if (stops.length > 1 && feasibility && feasibility.totalKm > 0) {
            travelSummary.style.display = 'flex';
            travelSummary.innerHTML = `
                <div class="tech-route-travel-chip">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1 .4-1 1v7c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>
                    <span>Carretera total: <strong>~${feasibility.totalKm} km</strong></span>
                </div>
                <div class="tech-route-travel-chip">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                    <span>Traslado acumulado: <strong>~${feasibility.travelFormatted}</strong></span>
                </div>
            `;
        } else {
            travelSummary.style.display = 'none';
            travelSummary.innerHTML = '';
        }
    }
    const names = document.getElementById('tech-route-stop-names');
    if (names) names.innerHTML = stops.length ? stops.map((stop, index) => {
        const equipment = stop.equipmentId ? (state.equipment || []).find(item => item.id === stop.equipmentId && !item.deletedAt) : null;
        const node = stop.nodeId ? (state.nodes || []).find(item => item.id === stop.nodeId && !item.deletedAt) : null;
        const progress = getStopProgress(stop);
        const isExpanded = expandedTechRouteStopIds.has(stop.id);
        const stopName = getTechnicianStopName(stop, equipment, node);
        const details = getStopDetails(stop);
        const pendingDetails = sortPendingPlanDetails(details.filter(d => isDetailPendingInStop(d, stop)));
        const completedDetails = details.filter(d => isDetailCompletedInStop(d, stop));
        const countablePendingCount = Number.isFinite(Number(progress?.pending))
            ? progress.pending
            : pendingDetails.filter(d => typeof isNonRealDetailCategory !== 'function' || !isNonRealDetailCategory(d?.category)).length;
        const countableCompletedCount = Number.isFinite(Number(progress?.done))
            ? progress.done
            : completedDetails.filter(d => typeof isNonRealDetailCategory !== 'function' || !isNonRealDetailCategory(d?.category)).length;

        let currentSubtab = techStopSubtabs.get(stop.id);
        if (!currentSubtab) {
            currentSubtab = pendingDetails.length > 0 ? 'pending' : (completedDetails.length > 0 ? 'completed' : 'pending');
        }
        const activeList = currentSubtab === 'completed' ? completedDetails : pendingDetails;

        const detailsHtml = isExpanded ? `
            <div class="tech-route-stop-expanded-details" id="tech-stop-expanded-${escapeAttr(stop.id)}">
                <div class="tech-expanded-tabs-bar">
                    <button type="button" class="tech-stop-subtab ${currentSubtab === 'pending' ? 'active' : ''}" onclick="event.stopPropagation();setTechnicianStopSubtab('${escapeAttr(stop.id)}','pending')">
                        Pendientes (${countablePendingCount})
                    </button>
                    <button type="button" class="tech-stop-subtab ${currentSubtab === 'completed' ? 'active' : ''}" onclick="event.stopPropagation();setTechnicianStopSubtab('${escapeAttr(stop.id)}','completed')">
                        Completados (${countableCompletedCount})
                    </button>
                </div>
                ${activeList.length ? activeList.map(detail => {
            const done = detail.status === 'completada';
            const noDone = detail.status === 'no_realizado';
            const noDoneBadgeLabel = noDone ? formatNoRealizadoBadgeLabel(detail) : '';
            const noDoneReason = noDone ? String(detail.technicianReport?.reason || '').trim() : '';
            const reattendableNoDone = noDone && isDetailPendingInStop(detail, stop);
            const category = getPlanDetailCategory(detail);
            const folio = getDetailFolio(detail);
            const hasClient = !!(detail.clientName && String(detail.clientName).trim());
            const client = hasClient ? detail.clientName.trim() : '';
            const rawPhone = String(detail.clientPhone || detail.phone || detail.technicianReport?.phone || '').replace(/\D/g, '');
            const hasValidPhone = rawPhone.length >= 7 && !/^0+$/.test(rawPhone);
            const detailText = getWorkOrderRequestedText(detail, 'Sin especificación');
            const locInfo = getDetailLocationInfo(detail);

            const phoneBtn = hasValidPhone ? `
                        <a href="tel:${escapeAttr(rawPhone)}" class="tech-call-btn" title="Llamar al cliente" onclick="event.stopPropagation()">
                            <svg class="tech-btn-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                            Llamar
                        </a>
                        <a href="https://wa.me/52${escapeAttr(rawPhone.slice(-10))}" target="_blank" rel="noopener" class="tech-whatsapp-btn" title="Enviar WhatsApp al cliente" onclick="event.stopPropagation()">
                            <svg class="tech-btn-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 3.5A11.9 11.9 0 0 0 12 0C5.4 0 0 5.4 0 12c0 2.1.5 4.1 1.6 5.9L0 24l6.3-1.6c1.7 1 3.7 1.6 5.7 1.6 6.6 0 12-5.4 12-12 0-3.2-1.2-6.2-3.5-8.5zm-8.5 18.5c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4c-1-1.6-1.5-3.4-1.5-5.4 0-5.5 4.5-10 10-10s10 4.5 10 10-4.5 10-10 10zm5.5-7.5c-.3-.2-1.8-.9-2.1-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.2-1.3-.5-2.5-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6.1-.1.3-.3.5-.5.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5-.1-.2-.7-1.7-.9-2.3-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1.1 1.1-1.1 2.6s1.1 3 1.3 3.2c.2.2 2.2 3.4 5.3 4.8.7.3 1.3.5 1.8.7.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2.1-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z"/></svg>
                            WhatsApp
                        </a>` : '';

            const actionsHtml = `
                        <button type="button" class="btn bsm bgh" onclick="event.stopPropagation();openPlanDetailReport('${escapeAttr(detail.id)}','${escapeAttr(stop.id)}')">Detalle</button>
                        ${done
                    ? `<button type="button" class="btn bsm tech-detail-edit" onclick="event.stopPropagation();openTechnicianCompletionForm('${escapeAttr(detail.id)}')">Editar</button>`
                    : (noDone && !reattendableNoDone
                        ? `<button type="button" class="btn bsm bg2 tech-detail-finish tech-detail-finish-later" onclick="event.stopPropagation();openTechnicianCompletionForm('${escapeAttr(detail.id)}')">Terminar</button>`
                        : `<button type="button" class="btn bsm bg2 tech-detail-finish" onclick="event.stopPropagation();openTechnicianCompletionForm('${escapeAttr(detail.id)}')">Terminar</button><button type="button" class="btn bsm ba tech-detail-incomplete" onclick="event.stopPropagation();reportPlanDetailIncomplete('${escapeAttr(detail.id)}','${escapeAttr(stop.id)}')">No realizado</button>`)}`;

            const gpsHtml = locInfo.hasLocation ? `
                        <div class="tech-detail-location-badge has-gps">
                            <svg class="tech-gps-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/><circle cx="12" cy="10" r="3"/></svg>
                            <a class="order-location-link" href="${escapeAttr(locInfo.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Maps (${escapeHtml(locInfo.label)})</a>
                        </div>` : '';

            return `
                        <div class="tech-inline-detail-card ${done ? 'is-done' : (noDone ? 'is-nodone' : 'is-pending')}" style="border-left-color:${pc(detail.priority)}">
                            <div class="tech-inline-detail-top">
                                <div class="tech-inline-detail-badges">
                                    <span class="detail-folio">${escapeHtml(folio)}</span>
                                    <span class="badge ${done ? 'bgn' : (noDone ? 'ba tech-no-realizado-badge' : 'bty')}">${done ? 'Completado' : (noDone ? escapeHtml(noDoneBadgeLabel) : 'Pendiente')}</span>
                                    <span class="plan-category-badge category-${escapeAttr(category)}">${escapeHtml(planCategoryLabel(category))}</span>${(!isTechnicianPlanView() && (typeof isInformationalNonDetailCategory === 'function' ? isInformationalNonDetailCategory(category) : category === 'antena_inalambrica_proposito')) ? '<span class="badge plan-nonreal-badge" title="Registro informativo: no cuenta en métricas ni prioridad">No cuenta</span>' : ''}
                                    <span class="priority-badge priority-${escapeAttr(detail.priority || 'media')}"><span class="priority-dot"></span>${escapeHtml(pl(detail.priority || 'media'))}</span>
                                </div>
                            </div>
                            <div class="tech-inline-detail-body">
                                ${client ? `<div class="tech-inline-detail-client"><strong>Cliente:</strong> ${escapeHtml(client)}</div>` : ''}
                                ${hasValidPhone ? `<div class="tech-inline-detail-phone"><strong>Teléfono:</strong> <a href="tel:${escapeAttr(rawPhone)}" onclick="event.stopPropagation()">${escapeHtml(detail.clientPhone || detail.phone || detail.technicianReport?.phone || rawPhone)}</a></div>` : ''}
                                <div class="tech-inline-detail-desc">${escapeHtml(detailText)}</div>
                                ${noDoneReason ? `<div class="tech-no-realizado-reason-chip"><strong>Motivo anterior:</strong> ${escapeHtml(noDoneReason)}</div>` : ''}
                                ${gpsHtml}
                            </div>
                            <div class="tech-inline-detail-actions">
                                ${phoneBtn}
                                ${actionsHtml}
                            </div>
                        </div>
                    `;
        }).join('') : `<div class="tech-route-detail-empty">${currentSubtab === 'completed' ? 'Sin trabajos completados en esta parada.' : 'Sin trabajos pendientes en esta parada.'}</div>`}
            </div>` : '';

        let legTransitHtml = '';
        if (index > 0 && feasibility && feasibility.legs && feasibility.legs[index - 1]) {
            const leg = feasibility.legs[index - 1];
            legTransitHtml = `
                <div class="tech-route-leg-transit">
                    <div class="tech-route-leg-badge" title="Distancia estimada por carretera (38 km/h)">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1 .4-1 1v7c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>
                        <span><b>~${leg.minutes} min</b> (${leg.km} km)</span>
                    </div>
                </div>`;
        }
        const stopStateCls = progress.complete ? 'is-complete' : (progress.done > 0 ? 'is-partial' : 'is-pending');
        return legTransitHtml + `
            <div class="tech-route-stop-item ${stopStateCls} ${isExpanded ? 'expanded' : ''}">
                <button type="button" class="tech-route-stop-btn ${isExpanded ? 'active' : ''}" onclick="toggleTechnicianRouteStopDetails('${escapeAttr(stop.id)}')">
                    <span>${index + 1}</span>
                    <strong class="tech-stop-name">${escapeHtml(stopName)}<span class="tech-stop-weather-chip" id="tech-overview-weather-${escapeAttr(stop.id)}"></span></strong>
                    <div class="tech-stop-badge-col">
                        <small class="tech-stop-progress-text">${progress.complete ? 'Listo' : `${progress.done}/${progress.total} listos`}</small>
                        <svg class="tech-chevron-icon ${isExpanded ? 'open' : ''}" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>
                    </div>
                </button>
                ${detailsHtml}
            </div>
        `;
    }).join('') : `<div class="plan-empty">${!plan ? '<p style="margin:0;font-weight:700;color:#475569;">No tienes una ruta asignada.</p>' : 'No hay paradas para este día.'}</div>`;

    const legacyCompletedModemBox = document.getElementById('tech-completed-modems-box');
    if (legacyCompletedModemBox) {
        legacyCompletedModemBox.style.display = 'none';
        legacyCompletedModemBox.innerHTML = '';
    }
    updateStopsWeatherBadges(stops);
}

const techStopSubtabs = new Map();
function setTechnicianStopSubtab(stopId, tabName) {
    techStopSubtabs.set(stopId, tabName);
    renderTechnicianRouteOverview();
}

function openTechnicianRouteStop(stopId) {
    const marker = planMarkers.find(item => item._planStopId === stopId);
    const mapBox = document.getElementById('plan-map-box');
    if (!marker || !planMap) return notify('Esta parada no tiene una ubicación disponible.', 'err');
    const position = marker.getLatLng();
    planMap.setView(position, Math.max(planMap.getZoom(), 15), { animate: true });
    marker.openPopup();
    mapBox?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function selectTechnicianAgendaDate(dateKey) {
    selectedCalendarDate = dateKey;
    if (dateKey) {
        sessionStorage.setItem('plan_selected_calendar_date', dateKey);
    }
    technicianSummaryMode = 'day';
    document.querySelector('.tech-calendar-toolbar')?.remove();
    configureTechnicianDashboard();
    renderPlanKpis();
    renderPlanDays();
    renderPlanMap();
    renderTechnicianDayMap();
}

function toggleTechnicianSummaryMode() {
    technicianSummaryMode = technicianSummaryMode === 'general' ? 'day' : 'general';
    const button = document.querySelector('.tech-summary-toggle');
    if (button) button.textContent = technicianSummaryMode === 'general' ? 'Ver resumen del día' : 'Ver resumen general';
    const title = document.getElementById('plan-title');
    if (title) title.textContent = technicianSummaryMode === 'general' ? 'Todos los detalles' : 'Detalles del día';
    renderPlanKpis();
    renderPlanDays();
    if (isTechnicianPlanView()) {
        setTimeout(renderTechnicianDayMap, 60);
    }
}

function getTechnicianSummaryMode() {
    return technicianSummaryMode;
}

function renderTechnicianDayMap() {
    if (!isTechnicianPlanView() || typeof L === 'undefined') return;
    const element = document.getElementById('tech-day-map');
    if (!element) return;
    if (!selectedTechId && isTechnicianPlanView()) {
        selectedTechId = getLoggedTechnicianId();
    }
    if (!technicianDayMap || technicianDayMap.getContainer?.() !== element) {
        if (technicianDayMap) {
            try { technicianDayMap.remove(); } catch (_) { }
            technicianDayMap = null;
        }
        if (element._leaflet_id) {
            delete element._leaflet_id;
            element.innerHTML = '';
        }
        try {
            technicianDayMap = L.map(element, { scrollWheelZoom: false }).setView([17.55, -99.50], 8);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap', maxZoom: 19 }).addTo(technicianDayMap);
            technicianDayMapLayer = L.layerGroup().addTo(technicianDayMap);
        } catch (mapErr) {
            console.warn('Error inicializando mapa de hoy del técnico:', mapErr);
            return;
        }
    }
    if (!technicianDayMapLayer) {
        technicianDayMapLayer = L.layerGroup().addTo(technicianDayMap);
    } else {
        technicianDayMapLayer.clearLayers();
    }
    if (typeof ResizeObserver !== 'undefined' && !element._hasTechResizeObserver) {
        element._hasTechResizeObserver = true;
        try {
            const ro = new ResizeObserver(() => {
                try { technicianDayMap?.invalidateSize(); } catch (_) { }
            });
            ro.observe(element);
        } catch (_) { }
    }
    const date = selectedCalendarDate || localDateKey();
    const points = [];
    const allStops = getPlanStopsForView('general');
    let targetStops = allStops.filter(stop => stop.scheduledDate === date);
    if (!targetStops.length && (!selectedCalendarDate || selectedCalendarDate === localDateKey())) {
        const unscheduled = allStops.filter(stop => !stop.scheduledDate);
        if (unscheduled.length) targetStops = unscheduled;
        else if (allStops.length) targetStops = allStops;
    }
    if (technicianSummaryMode === 'general') {
        targetStops = allStops;
    }
    targetStops.forEach(stop => {
        if (stop.equipmentId && !stop.nodeId) {
            const equipment = (state.equipment || []).find(item => item.id === stop.equipmentId && !item.deletedAt);
            const lat = safeFloat(equipment?.lat);
            const lng = safeFloat(equipment?.lng);
            if (!isNaN(lat) && !isNaN(lng)) points.push({ lat, lng, name: equipment?.name || stop.name || 'Sin nombre', stop, isAntenna: true });
        }
        const stopLat = safeFloat(stop.lat);
        const stopLng = safeFloat(stop.lng);
        if (!isNaN(stopLat) && !isNaN(stopLng) && !(stopLat === 0 && stopLng === 0)) {
            const stopDisplay = typeof getPlanMapStopDisplayName === 'function' ? getPlanMapStopDisplayName(stop) : (stop.name || 'Sin nombre');
            points.push({ lat: stopLat, lng: stopLng, name: stopDisplay, stop, isAntenna: Boolean(stop.equipmentId && !stop.nodeId) });
        }
        getStopDetails(stop).forEach(detail => {
            const parsed = typeof parseOptionalLocation === 'function' ? parseOptionalLocation(detail.detailLocation || '') : {};
            const lat = safeFloat(detail.lat ?? parsed.lat);
            const lng = safeFloat(detail.lng ?? parsed.lng);
            const fallbackLat = safeFloat(parsed.lat);
            const fallbackLng = safeFloat(parsed.lng);
            const validPoint = (a, b) => !isNaN(a) && !isNaN(b) && !(a === 0 && b === 0);
            if (validPoint(lat, lng)) points.push({ lat, lng, name: `${getDetailFolio(detail)} · ${detail.clientName || detail.title || 'Detalle'}`, detail, stop });
            else if (validPoint(fallbackLat, fallbackLng)) points.push({ lat: fallbackLat, lng: fallbackLng, name: `${getDetailFolio(detail)} · ${detail.clientName || detail.title || 'Detalle'}`, detail, stop });
        });
    });
    const routedPoints = ensureRoutePointsStartAtWiFiMex(points);
    routedPoints.forEach((point, index) => {
        const markerOpts = typeof makePlanStopMarkerIcon === 'function'
            ? { icon: makePlanStopMarkerIcon(point.detail ? { ...point.stop, isDetail: true } : (point.isOrigin ? point : { ...(point.stop || {}), isAntenna: point.isAntenna }), index + 1) }
            : {};
        const marker = L.marker([point.lat, point.lng], markerOpts).bindTooltip(point.isOrigin ? `Base · ${point.name}` : `${index + 1}. ${point.name}`).addTo(technicianDayMapLayer);
        if (point.isOrigin) {
            marker.bindPopup(`
                <div class="plan-map-popup">
                    <strong>${escapeHtml(point.name || 'WiFi-Mex')}</strong>
                    <div style="font-size:11px;color:#0f766e;font-weight:700;margin:3px 0">Parada principal · Base de salida</div>
                    <div style="font-size:11px;color:#64748b">${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}</div>
                </div>
            `);
        } else if (point.detail) {
            const d = point.detail;
            const folio = getDetailFolio(d);
            const client = d.clientName || 'Sin cliente';
            const locInfo = getDetailLocationInfo(d);
            marker.bindPopup(`
                <div class="plan-map-popup">
                    <strong>${index + 1}. ${escapeHtml(folio)}</strong>
                    <div style="font-size:12px;font-weight:700;margin:3px 0">${escapeHtml(client)}</div>
                    <div style="font-size:11px;color:#64748b;margin-bottom:6px">${escapeHtml(d.title || d.desc || '')}</div>
                    ${locInfo.hasLocation ? `<div style="margin-top:6px"><a class="order-location-link" href="${escapeAttr(locInfo.url)}" target="_blank" rel="noopener">Abrir en Google Maps</a></div>` : ''}
                </div>
            `);
        } else if (point.stop) {
            marker.bindPopup(`
                <div class="plan-map-popup">
                    <strong>${index + 1}. ${escapeHtml(point.name)}</strong>
                    <div style="font-size:11px;color:#64748b;margin:3px 0">${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}</div>
                    <div style="margin-top:6px"><a class="order-location-link" href="https://www.google.com/maps?q=${point.lat},${point.lng}" target="_blank" rel="noopener">Abrir en Google Maps</a></div>
                </div>
            `);
        }
    });
    const applyPointsBounds = () => {
        if (routedPoints.length) technicianDayMap.fitBounds(routedPoints.map(point => [point.lat, point.lng]), { padding: [28, 28], maxZoom: 15 });
        else technicianDayMap.setView([17.55, -99.50], 8);
    };

    const drawUserPosition = (userLat, userLng) => {
        if (!technicianDayMap || !technicianDayMapLayer) return;
        try {
            const pulseIcon = L.divIcon({
                className: 'tech-realtime-gps-icon',
                html: '<div class="gps-pulse-outer"></div><div class="gps-pulse-inner"></div>',
                iconSize: [24, 24],
                iconAnchor: [12, 12]
            });
            L.marker([userLat, userLng], { icon: pulseIcon, zIndexOffset: 1000 })
                .bindPopup('<strong>Tu ubicación en tiempo real</strong>')
                .addTo(technicianDayMapLayer);

            let closest = null;
            let minKm = Infinity;
            routedPoints.forEach(p => {
                if (p.detail && isDetailPendingInStop(p.detail, p.stop)) {
                    const km = calculateHaversineKm(userLat, userLng, p.lat, p.lng);
                    if (km < minKm) {
                        minKm = km;
                        closest = { ...p, km };
                    }
                }
            });

            const chipContainer = element.closest('.tech-day-map-card') || element.parentElement;
            let chip = document.getElementById('tech-closest-point-chip');
            if (!chip && chipContainer) {
                chip = document.createElement('div');
                chip.id = 'tech-closest-point-chip';
                chip.className = 'tech-closest-point-chip';
                element.before(chip);
            }
            if (chip) {
                if (closest) {
                    chip.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/><circle cx="12" cy="10" r="3"/></svg><span>Detalle más cercano: <b>${escapeHtml(closest.name)}</b> (~${closest.km.toFixed(1)} km)</span>`;
                    chip.onclick = () => {
                        technicianDayMap?.setView([closest.lat, closest.lng], 16, { animate: true });
                    };
                    chip.style.display = 'flex';
                } else {
                    chip.style.display = 'none';
                }
            }

            const allCoords = points.map(p => [p.lat, p.lng]).concat([[userLat, userLng]]);
            technicianDayMap.fitBounds(allCoords, { padding: [28, 28], maxZoom: 15 });
        } catch (gpsDrawErr) {
            console.warn('No se pudo dibujar la ubicación del técnico:', gpsDrawErr);
            applyPointsBounds();
        }
    };

    // Reutiliza la última posición GPS (máx. 2 min) para no pedir GPS en cada redibujado.
    const cachedGps = window._techLastGpsPosition;
    if (cachedGps && (Date.now() - cachedGps.at) < 120000) {
        drawUserPosition(cachedGps.lat, cachedGps.lng);
    } else if (navigator.geolocation && !window._techGpsRequestInFlight) {
        applyPointsBounds();
        window._techGpsRequestInFlight = true;
        navigator.geolocation.getCurrentPosition(pos => {
            window._techGpsRequestInFlight = false;
            window._techLastGpsPosition = { lat: pos.coords.latitude, lng: pos.coords.longitude, at: Date.now() };
            drawUserPosition(pos.coords.latitude, pos.coords.longitude);
        }, () => {
            window._techGpsRequestInFlight = false;
        }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 120000 });
    } else {
        applyPointsBounds();
    }
    const dateLabel = document.getElementById('tech-day-map-date');
    const dayMapCardEl = document.getElementById('tech-day-map-card');
    if (_planInitialCloudLoading && points.length === 0) {
        if (dateLabel) dateLabel.textContent = `${formatCalendarDate(date)} · Cargando ubicaciones...`;
        if (dayMapCardEl) dayMapCardEl.classList.add('is-loading');
    } else {
        if (dateLabel) dateLabel.textContent = `${formatCalendarDate(date)} · ${points.length} ubicaci${points.length === 1 ? 'ón' : 'ones'}`;
        if (dayMapCardEl) dayMapCardEl.classList.remove('is-loading');
    }
    setTimeout(() => technicianDayMap?.invalidateSize(), 50);
}

function toggleTechLocationsSheet() {
    const sheet = document.getElementById('tech-locations-sheet');
    const btn = document.getElementById('tech-toggle-sheet-btn');
    if (!sheet) return;
    if (sheet.style.display === 'none' || !sheet.style.display) {
        renderTechLocationsSheet();
        sheet.style.display = 'block';
        if (btn) btn.textContent = 'Ocultar paradas';
    } else {
        sheet.style.display = 'none';
        if (btn) btn.textContent = 'Ver paradas';
    }
}

function refreshTechnicianDayMap() {
    notify('Actualizando mapa y coordenadas...');
    if (typeof renderTechnicianDayMap === 'function') {
        renderTechnicianDayMap();
    }
    const sheet = document.getElementById('tech-locations-sheet');
    if (sheet && sheet.style.display !== 'none') {
        renderTechLocationsSheet();
    }
}

function renderTechLocationsSheet() {
    const sheet = document.getElementById('tech-locations-sheet');
    if (!sheet) return;
    const date = selectedCalendarDate || (typeof localDateKey === 'function' ? localDateKey() : new Date().toISOString().slice(0, 10));
    const allStops = typeof getPlanStopsForView === 'function' ? getPlanStopsForView('general') : [];
    const dayStops = allStops.filter(s => (s.scheduledDate || '') === date);

    if (!dayStops.length) {
        sheet.innerHTML = '<div style="color:#64748b;font-size:12px;text-align:center;padding:12px;">No hay paradas programadas para este día.</div>';
        return;
    }

    sheet.innerHTML = dayStops.map((stop, idx) => {
        const details = getStopDetails(stop);
        const name = stop.type === 'equipment' ? (stop.nodeName || stop.name) : stop.name;
        const coords = getStopCoordinates(stop);
        const hasCoords = coords && coords.lat && coords.lng;
        return `
            <div class="tech-location-item" style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-bottom:1px solid #e2e8f0;font-size:12px;">
                <div>
                    <strong>${idx + 1}. ${escapeHtml(name)}</strong>
                    <div style="font-size:11px;color:#64748b;">${details.length} detalle(s)${hasCoords ? ' · Con GPS' : ' · Sin GPS'}</div>
                </div>
                ${hasCoords ? `<button type="button" class="btn bsm bgh" onclick="technicianDayMap?.setView([${coords.lat}, ${coords.lng}], 16, { animate: true })" style="padding:4px 8px;font-size:11px;">Ver</button>` : ''}
            </div>
        `;
    }).join('');
}

function shiftTechnicianAgendaWeek(offset) {
    const date = new Date(`${selectedCalendarDate || localDateKey()}T12:00:00`);
    date.setDate(date.getDate() + (Number(offset) || 0) * 7);
    selectTechnicianAgendaDate(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`);
}

function applyTechnicianViewportLayout() {
    if (typeof document === 'undefined' || !document.body) return;
    const isTech = isTechnicianPlanView();
    const body = document.body;
    const main = document.querySelector('.main');
    const topbar = document.querySelector('.topbar');
    const bottomNav = document.getElementById('tech-bottom-nav') || document.querySelector('.tech-bottom-nav');

    if (isTech) {
        document.documentElement?.classList.add('is-technician-env');
        body.classList.add('plan-technician-view');
        body.style?.setProperty?.('padding-left', '0', 'important');
        body.style?.setProperty?.('width', '100%', 'important');
        main?.style?.setProperty?.('width', '100%', 'important');
        main?.style?.setProperty?.('margin-left', '0', 'important');
        main?.style?.setProperty?.('padding-left', '0', 'important');
        main?.style?.setProperty?.('transform', 'none', 'important');
        topbar?.style?.setProperty?.('display', 'none', 'important');
        if (bottomNav && bottomNav.style) bottomNav.style.setProperty('display', 'grid', 'important');
        const bell = document.getElementById('notification-bell');
        if (bell) bell.remove();
    } else {
        document.documentElement?.classList.remove('is-technician-env');
        document.body.classList.remove('plan-technician-view');
        if (body.dataset) delete body.dataset.techView;
        if (bottomNav && bottomNav.style) bottomNav.style.setProperty('display', 'none', 'important');
        const mobile = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
            ? window.matchMedia('(max-width: 760px)').matches
            : false;
        if (mobile) {
            body.style?.setProperty?.('padding-left', '0', 'important');
            body.style?.setProperty?.('width', '100%', 'important');
            main?.style?.setProperty?.('width', '100%', 'important');
            main?.style?.setProperty?.('margin-left', '0', 'important');
            main?.style?.setProperty?.('transform', 'none', 'important');
            topbar?.style?.setProperty?.('display', 'none', 'important');
        } else {
            body.style?.removeProperty?.('padding-left');
            body.style?.removeProperty?.('width');
            main?.style?.removeProperty?.('width');
            main?.style?.removeProperty?.('margin-left');
            main?.style?.removeProperty?.('padding-left');
            main?.style?.removeProperty?.('transform');
            topbar?.style?.removeProperty?.('display');
        }
    }
    if (!window.__techViewportLayoutBound) {
        window.__techViewportLayoutBound = true;
        window.addEventListener('resize', applyTechnicianViewportLayout, { passive: true });
        window.addEventListener('orientationchange', applyTechnicianViewportLayout, { passive: true });
    }
}

function normalizeWeekPlan() {
    if (!state.weekPlan || Array.isArray(state.weekPlan)) state.weekPlan = {};
    ensureTechPlan(SHARED_PLAN_ID);
    ensureGeneralPlanSystem();
    (state.technicians || []).filter(t => !t.deletedAt).forEach(t => ensureTechPlan(t.id));
}

function ensureTechPlan(techId) {
    if (!techId) return;
    if (!state.weekPlan[techId]) state.weekPlan[techId] = {};
    PLAN_DAYS.forEach(d => {
        if (!Array.isArray(state.weekPlan[techId][d.id])) state.weekPlan[techId][d.id] = [];
    });
}

function ensureGeneralPlanSystem() {
    if (!state.weekPlan || typeof state.weekPlan !== 'object') state.weekPlan = {};
    if (!state.weekPlan[SHARED_PLAN_ID]) state.weekPlan[SHARED_PLAN_ID] = { _generalPlans: [] };
    const shared = state.weekPlan[SHARED_PLAN_ID];
    if (!Array.isArray(shared._generalPlans)) {
        const legacyStops = Array.isArray(shared.general) ? shared.general : [];
        shared._generalPlans = [{
            id: 'general-1',
            name: 'Plan general 1',
            createdAt: new Date().toISOString(),
            stops: legacyStops
        }];
        shared.general = [];
    }
    if (!shared._generalPlans.length && Array.isArray(state.generalPlans) && state.generalPlans.length) {
        shared._generalPlans = state.generalPlans;
    }
    if (!shared._generalPlans.length) {
        shared._generalPlans.push({
            id: gid('gp'),
            name: 'Plan general 1',
            createdAt: new Date().toISOString(),
            assignedTechId: '',
            materialSummary: '',
            stops: []
        });
    }
    const visiblePlans = shared._generalPlans.filter(plan => !plan.deletedAt);
    if (!visiblePlans.length) {
        shared._generalPlans.push({
            id: gid('gp'),
            name: 'Plan general 1',
            createdAt: new Date().toISOString(),
            assignedTechId: '',
            materialSummary: '',
            stops: []
        });
    }
    const activePlans = shared._generalPlans.filter(plan => !plan.deletedAt);
    if (!selectedGeneralPlanId || !activePlans.some(plan => plan.id === selectedGeneralPlanId)) {
        selectedGeneralPlanId = activePlans[0].id;
    }
}

function getGeneralPlans() {
    ensureGeneralPlanSystem();
    const visiblePlans = state.weekPlan[SHARED_PLAN_ID]._generalPlans.filter(plan => !plan.deletedAt);
    if (!visiblePlans.length) {
        const plan = {
            id: gid('gp'),
            name: 'Plan general 1',
            createdAt: new Date().toISOString(),
            assignedTechId: '',
            materialSummary: '',
            stops: []
        };
        state.weekPlan[SHARED_PLAN_ID]._generalPlans.push(plan);
        return [plan];
    }
    return visiblePlans;
}

function isPlanAssignedToTech(plan, techId) {
    if (!plan || !techId) return false;
    const targetId = String(techId || '').trim();
    if (String(plan.assignedTechId || '').trim() === targetId) return true;
    if (Array.isArray(plan.assignedTechIds) && plan.assignedTechIds.map(String).includes(targetId)) return true;

    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    const isLoggedTech = isTechnicianPlanView();
    const targetNorm = normalizeName(targetId);
    const userIdStr = isLoggedTech && user?.id ? String(user.id).trim() : '';
    const userNameNorm = isLoggedTech ? normalizeName(user?.name || '') : '';
    const userUsernameNorm = isLoggedTech ? normalizeName(user?.username || '') : '';
    const userFirstNorm = userNameNorm.split(' ')[0] || '';

    const matchingTechs = (state.technicians || []).filter(t => {
        if (!t || t.deletedAt) return false;
        const tId = String(t.id || '').trim();
        const tUid = String(t.userId || '').trim();
        const tUser = normalizeName(t.usuario || '');
        const tName = normalizeName(t.nombre || t.name || '');
        if (tId === targetId || (tUid && tUid === targetId)) return true;
        if (targetNorm && (tUser === targetNorm || tName === targetNorm)) return true;
        if (isLoggedTech) {
            if (userIdStr && (tId === userIdStr || tUid === userIdStr)) return true;
            if (userUsernameNorm && (tUser === userUsernameNorm || tName === userUsernameNorm)) return true;
            if (userNameNorm && tName && (tName === userNameNorm || (userNameNorm.length >= 3 && (tName.includes(userNameNorm) || userNameNorm.includes(tName))))) return true;
            if (userFirstNorm && userFirstNorm.length >= 3 && tName && (tName === userFirstNorm || tName.startsWith(`${userFirstNorm} `))) return true;
        }
        return false;
    });
    const tech = matchingTechs[0] || null;

    const techNames = [...new Set([
        ...matchingTechs.flatMap(t => [t?.nombre, t?.name, t?.usuario]),
        isLoggedTech ? user?.name : null,
        isLoggedTech ? user?.username : null
    ].filter(Boolean).map(normalizeName))];

    const techIds = [...new Set([
        targetId,
        ...matchingTechs.flatMap(t => [t?.id ? String(t.id) : null, t?.userId ? String(t.userId) : null]),
        isLoggedTech && user?.id ? String(user.id) : null,
        isLoggedTech && user?.username ? String(user.username) : null
    ].filter(Boolean))];

    const namesMatchPerson = (candidateName) => {
        const c = normalizeName(candidateName || '');
        if (!c) return false;
        return techNames.some(tName =>
            tName === c ||
            (tName.length >= 3 && c.length >= 3 && (c.includes(tName) || tName.includes(c)))
        );
    };

    const explicitIds = [...new Set([plan.assignedTechId, ...(Array.isArray(plan.assignedTechIds) ? plan.assignedTechIds : [])].filter(Boolean).map(String))];
    if (explicitIds.length > 0) {
        if (explicitIds.some(id => techIds.includes(id))) return true;
        // También resolver si alguno de los IDs asignados pertenece a otro registro del mismo técnico/usuario
        const resolvedByPerson = explicitIds.some(assignedId => {
            const assignedTech = (state.technicians || []).find(t => t && (String(t.id || '') === assignedId || String(t.userId || '') === assignedId));
            if (assignedTech) {
                if (assignedTech.userId && techIds.includes(String(assignedTech.userId))) return true;
                if (namesMatchPerson(assignedTech.nombre || assignedTech.name) || namesMatchPerson(assignedTech.usuario)) return true;
            }
            const assignedUser = (state.users || []).find(u => u && String(u.id || '') === assignedId);
            if (assignedUser) {
                if (techIds.includes(String(assignedUser.id))) return true;
                if (namesMatchPerson(assignedUser.name) || namesMatchPerson(assignedUser.username)) return true;
            }
            return false;
        });
        return resolvedByPerson;
    }

    if (plan.explicitlyUnassigned === true) {
        return false;
    }

    const planAssignedNames = [
        plan.assignedTechName,
        plan.assignedTo,
        plan.technician,
        plan.techName
    ].filter(Boolean).map(normalizeName);

    if (planAssignedNames.some(pName => techNames.some(tName => pName === tName || pName.includes(tName) || tName.includes(pName)))) {
        return true;
    }

    const planName = normalizeName(plan.name || '');
    const techName = normalizeName(tech?.nombre || tech?.name || '');
    if (techName && planName && (planName.includes(techName) || techName.includes(planName))) return true;
    if (planName && techNames.some(tName => tName && tName.length >= 3 && (planName.includes(tName) || tName.includes(planName)))) {
        return true;
    }

    return false;
}

function getVisibleGeneralPlansForRole() {
    const plans = getGeneralPlans();
    if (!isPlanReadOnly()) return plans;
    if (isTechnicianPlanView()) {
        const technicianId = getLoggedTechnicianId();
        const assigned = technicianId
            ? plans.filter(plan => !plan.deletedAt && isPlanAssignedToTech(plan, technicianId))
            : [];
        if (assigned.length > 0) return assigned;
        // Si quien abre en celular es administrador/soporte/atención (no rol técnico) y no tiene plan propio,
        // permitirle ver los planes activos con paradas en lugar de bloquear con "No tienes planes asignados".
        const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
        const role = typeof normalizeRole === 'function' ? normalizeRole(user?.role) : String(user?.role || '').toLowerCase().trim();
        const isActualTech = role === 'tecnico' || (typeof userHasRole === 'function' && userHasRole('tecnico'));
        if (!isActualTech) {
            const activeWithStops = plans.filter(plan => !plan.deletedAt && Array.isArray(plan.stops) && plan.stops.some(s => !s.deletedAt));
            if (activeWithStops.length) return activeWithStops;
            return plans.filter(plan => !plan.deletedAt);
        }
        return [];
    }
    return plans.filter(plan => !plan.deletedAt && (plan.assignedTechId || (Array.isArray(plan.assignedTechIds) && plan.assignedTechIds.length)));
}

function getPlanStopsRef(techId = selectedTechId, day = selectedDay) {
    ensureTechPlan(techId);
    if (day === 'general') {
        const activePlan = getSelectedGeneralPlan();
        const plan = (activePlan && (techId === SHARED_PLAN_ID || isPlanAssignedToTech(activePlan, techId)))
            ? activePlan
            : (techId === SHARED_PLAN_ID
                ? activePlan
                : (getGeneralPlans().find(item => !item.deletedAt && isPlanAssignedToTech(item, techId)) || activePlan));
        if (plan) {
            if (!Array.isArray(plan.stops)) plan.stops = [];
            if (plan.stops.length > 0) {
                const firstStop = plan.stops[0];
                const firstStopLabel = String(firstStop?.name || firstStop?.town || '').toLowerCase();
                if (!isWiFiMexStop(firstStop) && firstStopLabel.includes('palmar')) {
                    plan.stops[0] = buildWiFiMexOriginStop(firstStop.id || '');
                }
            }
            return plan.stops;
        }
        if (techId === SHARED_PLAN_ID) return [];
    }
    if (!state.weekPlan[techId]) state.weekPlan[techId] = {};
    if (!Array.isArray(state.weekPlan[techId][day])) state.weekPlan[techId][day] = [];
    return state.weekPlan[techId][day];
}

function visibleStops(stops) {
    return (Array.isArray(stops) ? stops : []).filter(stop => !stop.deletedAt);
}

function isEntityInAnyPlan(type, entityId) {
    if (!entityId) return false;
    const field = type === 'equipment' ? 'equipmentId' : 'nodeId';
    return Object.values(state.weekPlan || {}).some(scope => {
        if (!scope || typeof scope !== 'object') return false;
        const regularStops = PLAN_DAYS.some(day =>
            visibleStops(scope[day.id]).some(stop => stop[field] === entityId)
        );
        if (regularStops) return true;
        return (Array.isArray(scope._generalPlans) ? scope._generalPlans : [])
            .filter(plan => plan && !plan.deletedAt)
            .some(plan => visibleStops(plan.stops).some(stop => stop[field] === entityId));
    });
}

function getPlanningMapStatus(type, entityId) {
    const collection = type === 'node' ? state.nodes : state.equipment;
    const entity = (collection || []).find(item => item && item.id === entityId);
    if (!entity || !Number.isFinite(Number(entity.mapVeryHigh))) return getEntityPriorityStatus(type, entityId);
    const counts = {
        muy_alta: Number(entity.mapVeryHigh) || 0,
        alta: Number(entity.mapHigh) || 0,
        media: Number(entity.mapMedium) || 0,
        baja: Number(entity.mapLow) || 0
    };
    const count = counts.muy_alta + counts.alta + counts.media + counts.baja;
    if (counts.muy_alta > 0 || counts.alta >= 3) return { key: 'critico', label: 'Crítico', color: '#ef4444', count, counts };
    if (counts.alta > 0 || counts.media >= 2 || counts.baja >= 4) return { key: 'atencion', label: 'Atención', color: '#f59e0b', count, counts };
    if ((counts.media > 0 || counts.baja > 0) && Number(entity.mapPlannedOpen) > 0) return { key: 'pendiente', label: 'Pendiente', color: '#3b82f6', count, counts };
    return { key: 'despejado', label: 'Despejado', color: '#22c55e', count: 0, counts };
}

function getPlanFullscreenActivityKind(order) {
    const detailKind = order?.detailKind || order?.detail_kind || '';
    const category = String(order?.category || '').toLowerCase();
    const status = String(order?.status || '').toLowerCase();
    if (detailKind === 'residential') {
        if (category && category !== 'instalacion_residencial') return 'residential_physical';
        return ['completada', 'done'].includes(status) ? 'residential_installed' : 'residential_new';
    }
    const text = typeof normalizeName === 'function'
        ? normalizeName([category, order?.title, order?.description, order?.visitType].filter(Boolean).join(' '))
        : `${category} ${order?.title || ''} ${order?.description || ''}`.toLowerCase();
    if (/(residencial|residencia|vivienda|hogar)/.test(text)) return 'residential_physical';
    return detailKind === 'physical' || !detailKind ? 'antenna_physical' : '';
}

function getPlanFullscreenActivityPendingCounts(activity) {
    const counts = { equipment: new Map(), node: new Map() };
    if (!activity || activity === 'none') return counts;
    (state.workOrders || []).forEach(order => {
        if (!order || order.deletedAt || getPlanFullscreenActivityKind(order) !== activity) return;
        const status = String(order.status || '').toLowerCase();
        if (['completada', 'done', 'no_realizado', 'cancelada', 'cancelado'].includes(status)) return;
        [['equipment', order.equipmentId], ['node', order.nodeId]].forEach(([type, id]) => {
            if (!id) return;
            const key = String(id);
            counts[type].set(key, (counts[type].get(key) || 0) + 1);
        });
    });
    return counts;
}

function getPlanFullscreenResidentialEntityIds() {
    const ids = { equipment: new Set(), node: new Set() };
    (state.workOrders || []).forEach(order => {
        if (!order || order.deletedAt || !getPlanFullscreenActivityKind(order).startsWith('residential_')) return;
        if (order.equipmentId) ids.equipment.add(String(order.equipmentId));
        if (order.nodeId) ids.node.add(String(order.nodeId));
    });
    return ids;
}

function applyPlanFullscreenActivityFilter() {
    const activity = document.getElementById('plan-fullscreen-activity-filter')?.value || 'none';
    const counts = getPlanFullscreenActivityPendingCounts(activity);
    planFullscreenEntityMarkers.forEach(entry => {
        if (!entry?.marker || !entry.entity) return;
        const count = counts[entry.type]?.get(String(entry.entity.id || '')) || 0;
        const color = activity === 'none'
            ? entry.normalColor
            : (count ? '#ef4444' : '#2563eb');
        const shape = entry.type === 'equipment' ? 'tower' : 'town';
        entry.marker.setIcon(makePlanFullscreenFastEntityIcon(color, shape, entry.marker._planFastLabel || '', entry.hasResidential));
    });
}

function getSelectedGeneralPlan() {
    const plans = getVisibleGeneralPlansForRole();
    if (!plans.length) return null;
    if (!isTechnicianPlanView()) {
        const found = plans.find(plan => plan.id === selectedGeneralPlanId);
        const selected = found || plans[0];
        selectedGeneralPlanId = selected?.id || '';
        return selected;
    }
    const myTechId = getLoggedTechnicianId();
    let candidates = myTechId ? plans.filter(plan => isPlanAssignedToTech(plan, myTechId)) : [];
    if (!candidates.length) {
        candidates = plans;
    }
    const selected = candidates.find(plan => plan.id === selectedGeneralPlanId) || candidates[0];
    selectedGeneralPlanId = selected?.id || '';
    return selected;
}

function formatShortDate(value) {
    if (!value) return 'sin fecha';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'sin fecha';
    return date.toLocaleDateString('es-MX', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    });
}

function initPlanSelectors() {
    const techSelect = document.getElementById('plan-tech');
    const generalPlanSelect = document.getElementById('general-plan-select');
    const generalTools = document.getElementById('general-plan-tools');
    const activeTechs = (state.technicians || []).filter(t => !t.deletedAt && t.estado !== 'inactivo');
    const visibleGeneralPlans = getVisibleGeneralPlansForRole();

    if (isTechnicianPlanView()) {
        ensureLoggedTechnicianRecord();
        const myTechId = getLoggedTechnicianId();
        selectedTechId = myTechId;
        selectedDay = 'general';

        const myTech = (state.technicians || []).find(t => !t.deletedAt && (String(t.id) === myTechId || String(t.userId || '') === myTechId)) || {
            id: myTechId,
            nombre: getCurrentUser()?.name || getCurrentUser()?.username || 'Técnico'
        };

        const isActualTech = typeof userHasRole === 'function' && userHasRole('tecnico');
        let techPlans = visibleGeneralPlans.filter(plan => !plan.deletedAt && isPlanAssignedToTech(plan, myTechId));
        if (!techPlans.length && !isActualTech) {
            techPlans = getGeneralPlans().filter(plan => !plan.deletedAt && isPlanAssignedToTech(plan, myTechId));
        }
        if (!techPlans.length && !isActualTech && getGeneralPlans().length > 0) {
            techPlans = getGeneralPlans().filter(plan => !plan.deletedAt);
        }

        const savedPlanId = sessionStorage.getItem('plan_selected_general_plan_id');
        if (savedPlanId && techPlans.some(plan => plan.id === savedPlanId)) {
            selectedGeneralPlanId = savedPlanId;
        } else {
            selectedGeneralPlanId = techPlans.some(plan => plan.id === selectedGeneralPlanId)
                ? selectedGeneralPlanId
                : (techPlans[0]?.id || '');
        }
        if (selectedGeneralPlanId) {
            sessionStorage.setItem('plan_selected_general_plan_id', selectedGeneralPlanId);
        }

        const savedDate = sessionStorage.getItem('plan_selected_calendar_date');
        if (savedDate && !selectedCalendarDate) {
            selectedCalendarDate = savedDate;
        }

        techSelect.innerHTML = `<option value="${escapeAttr(myTech.id)}" selected>${escapeHtml(myTech.nombre)}</option>`;
        techSelect.value = myTech.id;
        techSelect.disabled = true;

        const daySel = document.getElementById('plan-day');
        if (daySel) daySel.value = 'general';

        generalPlanSelect.innerHTML = techPlans.length
            ? techPlans.map(plan => `<option value="${plan.id}" ${plan.id === selectedGeneralPlanId ? 'selected' : ''}>${escapeHtml(plan.name)}</option>`).join('')
            : '<option value="">Sin planes asignados</option>';
        generalPlanSelect.value = selectedGeneralPlanId;
        renderGeneralPlanAssigneeSelect();
        generalTools.style.display = 'none';
        return;
    }

    if (isPlanReadOnly()) {
        const assignedPlans = visibleGeneralPlans.filter(plan => plan.assignedTechId || (Array.isArray(plan.assignedTechIds) && plan.assignedTechIds.length));
        const assignedTechIds = [...new Set(assignedPlans.flatMap(plan => [plan.assignedTechId, ...(Array.isArray(plan.assignedTechIds) ? plan.assignedTechIds : [])].filter(Boolean)))];
        const assignedTechs = activeTechs.filter(tech => assignedTechIds.includes(tech.id));
        if (!assignedTechs.some(tech => tech.id === selectedTechId)) {
            selectedTechId = assignedTechs[0]?.id || '';
        }
        selectedDay = 'general';
        const techPlans = assignedPlans.filter(plan => isPlanAssignedToTech(plan, selectedTechId));
        const savedPlanId = sessionStorage.getItem('plan_selected_general_plan_id');
        if (savedPlanId && techPlans.some(plan => plan.id === savedPlanId)) {
            selectedGeneralPlanId = savedPlanId;
        } else {
            selectedGeneralPlanId = techPlans.some(plan => plan.id === selectedGeneralPlanId)
                ? selectedGeneralPlanId
                : (techPlans[0]?.id || '');
        }
        if (selectedGeneralPlanId) {
            sessionStorage.setItem('plan_selected_general_plan_id', selectedGeneralPlanId);
        }

        const savedDate = sessionStorage.getItem('plan_selected_calendar_date');
        if (savedDate && !selectedCalendarDate) {
            selectedCalendarDate = savedDate;
        }
        techSelect.innerHTML = assignedTechs.length
            ? assignedTechs.map(tech => `<option value="${escapeAttr(tech.id)}" ${tech.id === selectedTechId ? 'selected' : ''}>${escapeHtml(tech.nombre)}</option>`).join('')
            : '<option value="">Sin técnicos con plan asignado</option>';
        techSelect.value = selectedTechId;
        techSelect.disabled = true;
        document.getElementById('plan-day').value = 'general';
        generalPlanSelect.innerHTML = techPlans.length
            ? techPlans.map(plan => `<option value="${plan.id}" ${plan.id === selectedGeneralPlanId ? 'selected' : ''}>${escapeHtml(plan.name)}</option>`).join('')
            : '<option value="">Sin planes asignados</option>';
        generalPlanSelect.value = selectedGeneralPlanId;
        renderGeneralPlanAssigneeSelect();
        generalTools.style.display = 'none';
        return;
    }

    techSelect.disabled = false;

    const techLabel = document.getElementById('plan-tech-label');
    const techField = document.getElementById('plan-tech-field');
    if (techLabel) techLabel.style.display = 'none';
    if (techField) techField.style.display = 'none';

    if (!selectedTechId) {
        selectedTechId = SHARED_PLAN_ID;
        selectedDay = 'general';
    }

    const options = [`<option value="${SHARED_PLAN_ID}" ${selectedTechId === SHARED_PLAN_ID ? 'selected' : ''}>Plan general compartido</option>`];
    options.push(...activeTechs.map(t => `<option value="${t.id}" ${t.id === selectedTechId ? 'selected' : ''}>${escapeHtml(t.nombre)}</option>`));
    techSelect.innerHTML = options.join('');
    document.getElementById('plan-day').value = selectedDay;
    ensureTechPlan(selectedTechId);
    ensureGeneralPlanSystem();
    const selectedGeneralPlan = getSelectedGeneralPlan();
    const selectablePlans = getGeneralPlans().filter(plan => !plan.deletedAt);
    generalPlanSelect.innerHTML = selectablePlans.length
        ? selectablePlans.map(plan => `<option value="${plan.id}" ${plan.id === selectedGeneralPlanId ? 'selected' : ''}>${escapeHtml(plan.name)} · ${formatShortDate(plan.createdAt)}</option>`).join('')
        : '<option value="">Sin plan asignado</option>';
    generalPlanSelect.value = selectedGeneralPlan?.id || '';
    renderGeneralPlanAssigneeSelect();
    if (generalTools) generalTools.style.display = 'block';
}

function selectPlanTech(id) {
    selectedTechId = id;
    selectedCalendarDate = '';
    const calBox = document.getElementById('plan-calendar');
    if (calBox) calBox.dataset.unscheduledFilter = '0';
    activePlanCardIndex = 0;
    ensureTechPlan(id);
    selectedDay = id === SHARED_PLAN_ID ? 'general' : getInitialDayForTech(id);
    document.getElementById('plan-day').value = selectedDay;
    renderPlan();
}

function selectGeneralPlan(id) {
    if (isPlanReadOnly() && !getVisibleGeneralPlansForRole().some(plan => plan.id === id)) return;
    selectedGeneralPlanId = id;
    if (id) {
        sessionStorage.setItem('plan_selected_general_plan_id', id);
    }
    selectedCalendarDate = '';
    const calBox = document.getElementById('plan-calendar');
    if (calBox) calBox.dataset.unscheduledFilter = '0';
    activePlanCardIndex = 0;
    selectedDay = 'general';
    if (!isTechnicianPlanView()) {
        selectedTechId = SHARED_PLAN_ID;
        const techInput = document.getElementById('plan-tech');
        if (techInput) techInput.value = SHARED_PLAN_ID;
    }
    const dayInput = document.getElementById('plan-day');
    if (dayInput) dayInput.value = 'general';
    const genSelect = document.getElementById('general-plan-select');
    if (genSelect) genSelect.value = id;
    renderPlan();
}

function createGeneralPlan() {
    if (isPlanReadOnly()) return;
    const input = document.getElementById('plan-create-name');
    const date = document.getElementById('plan-create-date');
    if (input) input.value = '';
    if (date) date.textContent = new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (typeof renderCreatePlanQuickChips === 'function') {
        renderCreatePlanQuickChips();
    }
    OM('plan-create-mo');
    setTimeout(() => input?.focus(), 80);
}

function closeCreateGeneralPlanModal() {
    CM('plan-create-mo');
}

async function saveNewGeneralPlan() {
    if (isPlanReadOnly()) return;
    const input = document.getElementById('plan-create-name');
    const planName = String(input?.value || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!planName) {
        notify('Debes escribir un nombre para crear el plan', 'err');
        input?.focus();
        return;
    }
    const plan = {
        id: gid('gp'),
        name: planName,
        createdAt: new Date().toISOString(),
        assignedTechId: '',
        assignedTechIds: [],
        materialSummary: '',
        stops: [buildWiFiMexOriginStop()]
    };
    state.weekPlan[SHARED_PLAN_ID]._generalPlans.push(plan);
    selectedGeneralPlanId = plan.id;
    selectedTechId = SHARED_PLAN_ID;
    selectedDay = 'general';
    const techSelect = document.getElementById('plan-tech');
    const daySelect = document.getElementById('plan-day');
    const generalSelect = document.getElementById('general-plan-select');
    if (techSelect) techSelect.value = SHARED_PLAN_ID;
    if (daySelect) daySelect.value = 'general';
    if (generalSelect) generalSelect.value = plan.id;
    closeCreateGeneralPlanModal();
    savePlanificarOfflineSnapshot();
    await saveDB();
    savePlanificarOfflineSnapshot();
    selectedGeneralPlanId = plan.id;
    renderPlan();
    const refreshedSelect = document.getElementById('general-plan-select');
    if (refreshedSelect) refreshedSelect.value = plan.id;
    notify(`Plan “${planName}” creado`);
}

async function deleteGeneralPlan() {
    if (!canManagePlanStops()) return notify('Solo Administrador o Soporte puede eliminar planes', 'err');
    const plans = getGeneralPlans();
    if (plans.length <= 1) {
        notify('Debes conservar al menos un plan general', 'err');
        return;
    }
    const current = getSelectedGeneralPlan();
    if (!current) return;
    const ok = await askConfirmation({ title: 'Eliminar plan', message: `Se quitará “${current.name}” y sus paradas de la planificación. Las órdenes no se borrarán.`, confirmText: 'Eliminar plan', cancelText: 'Conservar', tone: 'danger' });
    if (!ok) return;
    try {
        await deletePlansFromCloud([current.id]);
        const sharedPlans = state.weekPlan[SHARED_PLAN_ID]._generalPlans;
        state.weekPlan[SHARED_PLAN_ID]._generalPlans = sharedPlans.filter(plan => plan.id !== current.id);
        selectedGeneralPlanId = getGeneralPlans()[0]?.id || '';
        renderPlan();
        notify('Plan general eliminado definitivamente');
    } catch (error) {
        console.error('No se pudo eliminar el plan', error);
        notify(`No se eliminó el plan: ${error?.message || 'error de conexión'}`, 'err');
    }
}

async function deletePastGeneralPlans() {
    if (!canManagePlanStops()) return notify('Solo Administrador o Soporte puede eliminar planes', 'err');
    const plans = getGeneralPlans();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const pastPlans = plans.filter(plan => {
        if (plan.id === selectedGeneralPlanId) return false;
        const created = new Date(plan.createdAt || 0);
        if (Number.isNaN(created.getTime())) return false;
        created.setHours(0, 0, 0, 0);
        return created < today;
    });

    if (!pastPlans.length) {
        notify('No hay planes generales pasados para eliminar');
        return;
    }
    const ok = await askConfirmation({ title: 'Eliminar planes anteriores', message: `Se quitarán ${pastPlans.length} plan(es) anteriores. El plan actual se conserva y las órdenes no se borran.`, confirmText: 'Eliminar anteriores', cancelText: 'Cancelar', tone: 'danger' });
    if (!ok) return;

    try {
        await deletePlansFromCloud(pastPlans.map(plan => plan.id));
        const removedIds = new Set(pastPlans.map(plan => plan.id));
        const sharedPlans = state.weekPlan[SHARED_PLAN_ID]._generalPlans;
        state.weekPlan[SHARED_PLAN_ID]._generalPlans = sharedPlans.filter(plan => !removedIds.has(plan.id));
        selectedGeneralPlanId = getGeneralPlans().some(plan => plan.id === selectedGeneralPlanId)
            ? selectedGeneralPlanId
            : (getGeneralPlans()[0]?.id || '');
        renderPlan();
        notify(`${pastPlans.length} plan(es) eliminado(s) definitivamente`);
    } catch (error) {
        console.error('No se pudieron eliminar los planes', error);
        notify(`No se eliminaron los planes: ${error?.message || 'error de conexión'}`, 'err');
    }
}

function selectPlanDay(day) {
    selectedDay = 'general';
    renderPlan();
    renderPlanMap();
}

function getSelectedTech() {
    if (selectedTechId === SHARED_PLAN_ID) {
        return { id: SHARED_PLAN_ID, nombre: 'Plan general compartido', telefono: '', regiones: [] };
    }
    return (state.technicians || []).find(t => t.id === selectedTechId && !t.deletedAt);
}

function getPlanStops(day = selectedDay) {
    return selectedTechId ? visibleStops(getPlanStopsRef(selectedTechId, day)) : [];
}

function getPlanStopsForView(day = 'general') {
    return getPlanStops(day).slice().sort((a, b) => {
        if (!!a.startedAt !== !!b.startedAt) return a.startedAt ? -1 : 1;
        if (a.startedAt && b.startedAt) return new Date(b.startedAt) - new Date(a.startedAt);
        return 0;
    });
}

function renderPlan() {
    try { initPlanSelectors(); } catch (err) { console.warn('initPlanSelectors warning:', err); }
    renderEquipmentDatalist();
    renderMaterialDatalist();
    renderPlanMaterialSummary();
    renderPlanSummary();
    renderGeneralPlanAssigneeSelect();
    renderPlanKpis();
    renderPlanCalendar();
    try { renderPlanDays(); } catch (err) { console.warn('renderPlanDays warning:', err); }
    try { renderPlanMap(); } catch (err) { console.warn('renderPlanMap warning:', err); }
    applyPlanReadOnlyMode();
    configureTechnicianDashboard();
    renderTechnicianPlanBanner();
    if (isTechnicianPlanView()) {
        setTimeout(renderTechnicianDayMap, 60);
    }
    if (typeof checkPlanContinuityRecommendations === 'function') {
        const canSeeContinuity = !isTechnicianPlanView() && canManagePlanStops();
        if (canSeeContinuity) {
            checkPlanContinuityRecommendations();
        } else {
            const banner = document.getElementById('plan-continuity-recommendations-banner');
            if (banner) {
                banner.style.display = 'none';
                banner.innerHTML = '';
            }
        }
    }
}

function ensurePlanReadyAfterSync() {
    _planInitialCloudLoading = false;
    _planCloudSyncing = false;
    if (isTechnicianPlanView()) {
        ensureLoggedTechnicianRecord();
        if (!selectedTechId) selectedTechId = getLoggedTechnicianId();
    }
    try { normalizeWeekPlan(); } catch (err) { console.warn('normalizeWeekPlan warning:', err); }
    if (!getSelectedGeneralPlan() || (isTechnicianPlanView() && !isPlanAssignedToTech(getSelectedGeneralPlan(), getLoggedTechnicianId()))) {
        initPlanSelectors();
    }
    savePlanificarOfflineSnapshot();
    updatePlanOfflineIndicator(typeof window !== 'undefined' && window.netopsCloudLoadOk === false);
}

function refreshPlanAfterSync() {
    const scrollY = window.scrollY;
    ensurePlanReadyAfterSync();
    renderPlanMaterialSummary();
    renderPlanSummary();
    renderPlanKpis();
    renderPlanCalendar();
    renderPlanDays();
    applyPlanReadOnlyMode();
    configureTechnicianDashboard();
    renderTechnicianPlanBanner();
    updateTechnicianProgressCard();
    if (isTechnicianPlanView()) {
        setTimeout(renderTechnicianDayMap, 60);
        notifyNewTechnicianDetailsIfAny();
    }
    requestAnimationFrame(() => window.scrollTo({ top: scrollY, behavior: 'auto' }));
}

function getTechnicianAssignedDetailsCount() {
    if (!isTechnicianPlanView()) return 0;
    const todayKey = selectedCalendarDate || localDateKey();
    const allStops = getPlanStopsForView('general');
    let targetStops = allStops.filter(s => (s.scheduledDate || '') === todayKey);
    if (!targetStops.length) {
        targetStops = allStops;
    }
    const detailsMap = new Map();
    targetStops.forEach(s => {
        getStopDetails(s).forEach(d => {
            if (d && d.id && !['completada', 'no_realizado'].includes(d.status || '')) {
                detailsMap.set(d.id, d);
            }
        });
    });
    const techId = getLoggedTechnicianId();
    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    const username = normalizeName(user?.username || '');
    const userDisplayName = normalizeName(user?.name || '');
    (state.workOrders || []).forEach(w => {
        if (!w || w.deletedAt || ['completada', 'no_realizado'].includes(w.status || '')) return;
        const matchesTech = (techId && (w.technicianId === techId || w.assignedTechId === techId)) ||
            (username && (normalizeName(w.technician || '') === username || normalizeName(w.assignedTechName || '') === username)) ||
            (userDisplayName && (normalizeName(w.technician || '') === userDisplayName || normalizeName(w.assignedTechName || '') === userDisplayName));
        if (matchesTech) {
            detailsMap.set(w.id, w);
        }
    });
    return detailsMap.size;
}

function updateTechnicianMobileBellBadge() {
    const bell = document.querySelector('.tech-header-bell');
    if (bell) bell.remove();
    const badge = document.getElementById('tech-mobile-bell-count');
    if (badge) badge.remove();
}

function getTechnicianDayProgressStats(dateKey = '') {
    const targetDate = dateKey || selectedCalendarDate || localDateKey();
    const todayKey = localDateKey();
    const allStops = getPlanStopsForView('general');
    let dayStops = allStops.filter(s => (s.scheduledDate || '') === targetDate);
    if (!dayStops.length && (!selectedCalendarDate || targetDate === todayKey)) {
        const unscheduled = allStops.filter(s => !s.scheduledDate);
        if (unscheduled.length) dayStops = unscheduled;
        else if (allStops.length) dayStops = allStops;
    }
    const uniqueDetailsMap = new Map();
    dayStops.forEach(s => {
        getStopDetails(s).forEach(d => { if (d?.id) uniqueDetailsMap.set(d.id, { detail: d, stop: s }); });
        getStopResolvedHistory(s).forEach(d => { if (d?.id && !uniqueDetailsMap.has(d.id)) uniqueDetailsMap.set(d.id, { detail: d, stop: s }); });
    });
    const entries = Array.from(uniqueDetailsMap.values());

    let completed = 0;
    let noRealizadoToday = 0;
    let pending = 0;

    entries.forEach(({ detail, stop }) => {
        if (detail.status === 'completada') {
            completed++;
        } else if (detail.status === 'no_realizado' && (wasNoRealizadoInCurrentStop(detail, stop) || wasDetailNoRealizadoOnDate(detail, targetDate))) {
            noRealizadoToday++;
        } else {
            pending++;
        }
    });

    const totalDetails = entries.length;
    const completedStops = dayStops.filter(s => {
        const prog = getStopProgress(s);
        return prog.complete || s.adminReleasedAt;
    }).length;
    const totalStops = dayStops.length;

    let pct = 0;
    if (totalDetails > 0) {
        pct = Math.round((completed / totalDetails) * 100);
    } else if (totalStops > 0) {
        pct = completedStops === totalStops ? 100 : Math.round((completedStops / totalStops) * 100);
    }

    return {
        date: targetDate,
        totalDetails,
        completed,
        pending,
        noRealizadoToday,
        totalStops,
        completedStops,
        pct
    };
}

function updateTechnicianProgressCard() {
    if (!isTechnicianPlanView()) return;
    const stats = getTechnicianDayProgressStats();
    const card = document.getElementById('tech-progress-card');
    const pctBadge = document.getElementById('tech-progress-percent-badge');
    const barFill = document.getElementById('tech-progress-bar-fill');
    const pueblosEl = document.getElementById('tech-stat-pueblos');
    const detallesEl = document.getElementById('tech-stat-detalles');

    const isLoadingEmpty = _planInitialCloudLoading && stats.totalStops === 0 && stats.totalDetails === 0;
    if (card) {
        card.classList.toggle('is-loading', isLoadingEmpty);
        card.classList.toggle('is-loading-hidden', isLoadingEmpty);
        card.style.display = isLoadingEmpty ? 'none' : '';
    }
    if (barFill) barFill.classList.toggle('is-loading', isLoadingEmpty);

    if (isLoadingEmpty) {
        return;
    }

    if (pctBadge) {
        pctBadge.textContent = `${stats.pct}%`;
        pctBadge.classList.toggle('complete', stats.pct === 100 && (stats.totalDetails > 0 || stats.totalStops > 0));
    }

    if (barFill) {
        barFill.style.width = `${stats.pct}%`;
        barFill.classList.toggle('complete', stats.pct === 100 && (stats.totalDetails > 0 || stats.totalStops > 0));
    }

    if (pueblosEl) pueblosEl.textContent = `${stats.completedStops}/${stats.totalStops}`;

    if (detallesEl) detallesEl.textContent = `${stats.completed} de ${stats.totalDetails}`;

    const doneEl = document.getElementById('tech-stat-done-count');
    if (doneEl) doneEl.textContent = String(stats.completed);

    const pendEl = document.getElementById('tech-stat-pending-count');
    if (pendEl) pendEl.textContent = String(stats.pending);

    const noDoneEl = document.getElementById('tech-stat-nodone-count');
    if (noDoneEl) noDoneEl.textContent = String(stats.noRealizadoToday);

    const noDonePill = document.getElementById('tech-stat-nodone-pill');
    if (noDonePill) noDonePill.classList.toggle('has-items', stats.noRealizadoToday > 0);
}

function openTechnicianProductivitySummary() {
    if (!isTechnicianPlanView()) return;
    const date = selectedCalendarDate || localDateKey();
    const stats = getTechnicianDayProgressStats(date);
    const user = getCurrentUser();
    const techName = user?.name || user?.username || 'Técnico';
    const dateFormatted = typeof formatCalendarDate === 'function' ? formatCalendarDate(date) : date;

    let modal = document.getElementById('tech-productivity-summary-mo');
    if (!modal) {
        document.body.insertAdjacentHTML('beforeend', `
            <div class="mo" id="tech-productivity-summary-mo">
                <div class="md tech-productivity-modal" role="dialog" aria-modal="true" style="max-width:460px;">
                    <div id="tech-productivity-modal-body"></div>
                </div>
            </div>
        `);
        modal = document.getElementById('tech-productivity-summary-mo');
        modal.addEventListener('click', e => { if (e.target === modal) CM('tech-productivity-summary-mo'); });
    }

    const body = document.getElementById('tech-productivity-modal-body');
    body.innerHTML = `
        <div class="modal-head" style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;border-bottom:1px solid #e2e8f0;padding-bottom:10px;">
            <div>
                <span style="font-size:11px;font-weight:800;color:#0284c7;text-transform:uppercase;letter-spacing:0.04em;">Mi avance</span>
                <h2 style="margin:2px 0 0;font-size:19px;color:#0f172a;">Resumen del día</h2>
                <small style="color:#64748b;">${escapeHtml(techName)} · ${escapeHtml(dateFormatted)}</small>
            </div>
            <button class="btn bgh" type="button" onclick="CM('tech-productivity-summary-mo')" style="padding:6px 12px;font-size:12px;font-weight:700;">Cerrar</button>
        </div>

        <div style="background:linear-gradient(135deg, #0284c7 0%, #0369a1 100%);color:#fff;border-radius:16px;padding:18px 20px;text-align:center;margin-bottom:14px;box-shadow:0 8px 20px rgba(2,132,199,0.16);">
            <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;opacity:0.9;">Avance completado</div>
            <div style="font-size:42px;font-weight:900;line-height:1.1;margin:4px 0;">${stats.pct}%</div>
            <div style="font-size:13px;opacity:0.95;">${stats.completed} de ${stats.totalDetails} trabajos completados</div>
            <div style="margin-top:12px;background:rgba(255,255,255,0.22);height:9px;border-radius:999px;overflow:hidden;">
                <div style="width:${stats.pct}%;background:#22c55e;height:100%;border-radius:999px;transition:width 0.35s ease;"></div>
            </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:8px;margin-bottom:16px;">
            <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:12px 10px;text-align:center;">
                <div style="font-size:10px;font-weight:800;color:#15803d;text-transform:uppercase;">Completados</div>
                <div style="font-size:24px;font-weight:900;color:#16a34a;margin-top:4px;">${stats.completed}</div>
            </div>
            <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:12px 10px;text-align:center;">
                <div style="font-size:10px;font-weight:800;color:#1d4ed8;text-transform:uppercase;">Pendientes</div>
                <div style="font-size:24px;font-weight:900;color:#2563eb;margin-top:4px;">${stats.pending}</div>
            </div>
            <div style="background:${stats.noRealizadoToday > 0 ? '#fef2f2' : '#f8fafc'};border:1px solid ${stats.noRealizadoToday > 0 ? '#fecaca' : '#e2e8f0'};border-radius:12px;padding:12px 10px;text-align:center;">
                <div style="font-size:10px;font-weight:800;color:${stats.noRealizadoToday > 0 ? '#b91c1c' : '#64748b'};text-transform:uppercase;">No realizados</div>
                <div style="font-size:24px;font-weight:900;color:${stats.noRealizadoToday > 0 ? '#dc2626' : '#475569'};margin-top:4px;">${stats.noRealizadoToday}</div>
            </div>
        </div>

        <div style="display:flex;justify-content:flex-end;">
            <button type="button" class="btn bgh" onclick="CM('tech-productivity-summary-mo')">Cerrar</button>
        </div>
    `;
    OM('tech-productivity-summary-mo');
}

function checkAndTriggerTechnicianProductivityBriefings() {
    return;
}

function renderPlanKpis() {
    const today = typeof localDateKey === 'function' ? localDateKey() : new Date().toISOString().slice(0, 10);
    const allStops = getPlanStops('general');
    const stops = isTechnicianPlanView()
        ? allStops.filter(stop => stop.scheduledDate === (selectedCalendarDate || today))
        : allStops;
    const collectDetails = sourceStops => {
        const detailsById = new Map();
        sourceStops.forEach(stop => {
            getStopDetails(stop).forEach(detail => detailsById.set(detail.id, detail));
            getStopResolvedHistory(stop).forEach(detail => detailsById.set(detail.id, detail));
        });
        return Array.from(detailsById.values());
    };
    const setTechKpi = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };

    if (isTechnicianPlanView()) {
        updateTechnicianProgressCard();
        renderTechnicianRouteOverview();
        checkAndTriggerTechnicianProductivityBriefings();
        updateTechnicianMobileBellBadge();
        return;
    }
    const uniqueById = new Map();

    stops.forEach(stop => {
        // El resumen pertenece al plan seleccionado. Los resueltos anteriores
        // a la fecha en que se agregó la parada no forman parte de este plan.
        getStopDetails(stop).forEach(detail => uniqueById.set(detail.id, detail));
        getStopResolvedHistory(stop).forEach(detail => uniqueById.set(detail.id, detail));
    });

    const unique = Array.from(uniqueById.values());
    const done = unique.filter(detail => ['completada', 'no_realizado'].includes(detail.status || '')).length;
    const pending = Math.max(0, unique.length - done);
    const percent = unique.length ? Math.round((done / unique.length) * 100) : 0;
    const set = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
    set('plan-kpi-stops', stops.length);
    set('plan-kpi-total', unique.length);
    set('plan-kpi-done', done);
    set('plan-kpi-pending', pending);
    set('plan-kpi-percent', `${percent}%`);
    set('plan-kpi-ring', `${percent}%`);
    set('plan-kpi-progress-label', `${done} de ${unique.length} completados`);
    const ring = document.getElementById('plan-kpi-ring');
    if (ring) ring.style.setProperty('--plan-progress', `${percent * 3.6}deg`);
}

function applyPlanReadOnlyMode() {
    const readOnly = isPlanReadOnly();
    const canAssign = canAssignPlanTechnicians();
    document.body.classList.toggle('plan-readonly', readOnly);
    document.body.classList.toggle('plan-technician-view', isTechnicianPlanView());
    document.querySelectorAll('.btn-assign-techs').forEach(btn => {
        btn.style.display = canAssign ? '' : 'none';
    });
    const assignee = document.getElementById('general-plan-assignee');
    const assigneeBox = assignee?.closest('.fi');
    const assigneeLabel = assigneeBox?.previousElementSibling;
    if (assigneeBox) assigneeBox.style.display = readOnly ? 'none' : '';
    if (assigneeLabel?.classList?.contains('sbt')) assigneeLabel.style.display = readOnly ? 'none' : '';
}

function renderPlanSummaryLegacy() {
    const tech = getSelectedTech();
    const box = document.getElementById('plan-summary');
    if (!tech) {
        if (box) box.innerHTML = '<div class="plan-empty">No hay tecnicos registrados. Agrega uno en la ventana Tecnicos.</div>';
        document.getElementById('plan-title').textContent = 'Plan semanal';
        return;
    }

    const generalPlan = getSelectedGeneralPlan();
    document.getElementById('plan-title').textContent = selectedTechId === SHARED_PLAN_ID
        ? `Plan semanal de ${tech.nombre} · ${generalPlan.name}`
        : `Plan semanal de ${tech.nombre}`;

    const total = PLAN_DAYS.reduce((sum, d) => sum + getPlanStops(d.id).length, 0);
    const pending = PLAN_DAYS.reduce((sum, day) => sum + getPlanStops(day.id).reduce((acc, stop) => acc + getStopProgress(stop).pending, 0), 0);
    const generalCount = getPlanStops('general').length;

    if (box) box.innerHTML = `
        <div class="card" style="margin:0;cursor:default">
            <div class="ct2">${escapeHtml(tech.nombre)}</div>
            <div class="cs">${tech.id === SHARED_PLAN_ID ? 'Sin tecnico asignado' : (tech.telefono ? escapeHtml(tech.telefono) : 'Sin telefono')} · ${total} paradas semanales${selectedTechId === SHARED_PLAN_ID ? ` · creado ${formatShortDate(generalPlan.createdAt)}` : ''}</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
                <span class="badge" style="background:var(--cy);color:#fff">${getPlanStops().length} en ${dayLabel(selectedDay)}</span>
                <span class="badge" style="background:var(--am);color:#fff">${generalCount} en general</span>
                <span class="badge bty">${pending} detalles ligados</span>
            </div>
        </div>`;
}

function renderPlanSummary() {
    const tech = getSelectedTech();
    const box = document.getElementById('plan-summary');
    if (!tech) {
        if (box) box.innerHTML = '<div class="plan-empty">No hay tecnicos registrados. Agrega uno en la ventana Tecnicos.</div>';
        document.getElementById('plan-title').textContent = 'Plan general';
        return;
    }

    const generalPlan = getSelectedGeneralPlan();
    if (isPlanReadOnly() && !generalPlan) {
        if (box) box.innerHTML = '<div class="plan-empty">No hay planes asignados a tecnicos todavia.</div>';
        document.getElementById('plan-title').textContent = 'Planes asignados';
        return;
    }
    const assignedTech = generalPlan ? getGeneralPlanAssignedTech(generalPlan) : null;
    document.getElementById('plan-title').textContent = isTechnicianPlanView()
        ? 'Detalles del día'
        : (selectedTechId === SHARED_PLAN_ID
            ? `Plan asignado a ${assignedTech?.nombre || tech.nombre} - ${generalPlan?.name || 'Plan general'}`
            : `Plan general de ${tech.nombre}`);

    const stops = getPlanStops('general');
    const pending = stops.reduce((acc, stop) => acc + getStopProgress(stop).pending, 0);

    if (box) box.innerHTML = `
        <div class="card" style="margin:0;cursor:default">
            <div class="ct2">${escapeHtml(assignedTech?.nombre || tech.nombre)}</div>
            <div class="cs">${assignedTech?.telefono ? escapeHtml(assignedTech.telefono) : (tech.id === SHARED_PLAN_ID ? 'Tecnico asignado por administrador' : 'Sin telefono')} - ${stops.length} paradas en general${selectedTechId === SHARED_PLAN_ID ? ` - creado ${formatShortDate(generalPlan?.createdAt)}` : ''}</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
                <span class="badge" style="background:var(--cy);color:#fff">${stops.length} en General</span>
                <span class="badge bty">${pending} detalles ligados</span>
            </div>
        </div>`;

    if (typeof renderPlanBoardCrew === 'function') {
        renderPlanBoardCrew(generalPlan);
    }
}

function renderPlanBoardCrew(plan) {
    const crewContainer = document.getElementById('plan-board-crew-container');
    if (!crewContainer) return;

    if (isTechnicianPlanView()) {
        crewContainer.innerHTML = '';
        return;
    }

    const assignedTechs = plan ? getGeneralPlanAssignedTechs(plan) : [];
    if (assignedTechs.length > 0) {
        crewContainer.innerHTML = `
            <div class="plan-header-crew-box">
                <div class="plan-header-crew-meta">
                    <span class="crew-card-label">Técnico(s) asignado(s) (${assignedTechs.length})</span>
                </div>
                <div class="plan-header-chips-row">
                    ${assignedTechs.map(t => {
                        const name = (t.nombre || t.usuario || 'Técnico').trim();
                        const initials = name.split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'T';
                        return `
                            <div class="plan-header-tech-chip" title="Asignado: ${escapeAttr(name)}">
                                <span class="header-chip-avatar">${escapeHtml(initials)}</span>
                                <span class="header-chip-name">${escapeHtml(name)}</span>
                                ${(typeof isPlanReadOnly === 'function' && isPlanReadOnly()) ? '' : `<button type="button" class="header-chip-remove" onclick="unassignTechFromHeader('${escapeAttr(t.id)}', event)" title="Desasignar a ${escapeAttr(name)} de este plan" aria-label="Desasignar de este plan">✕</button>`}
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    } else {
        crewContainer.innerHTML = `
            <div class="plan-header-crew-card unassigned" title="Este plan no tiene técnicos asignados">
                <span class="crew-card-icon">⚠️</span>
                <div class="crew-card-info">
                    <span class="crew-card-label">Estado de asignación</span>
                    <strong class="crew-card-names">Sin técnico asignado a esta ruta</strong>
                </div>
            </div>
        `;
    }
}
window.renderPlanBoardCrew = renderPlanBoardCrew;

async function unassignTechFromHeader(techId, event) {
    if (event) {
        event.stopPropagation();
        event.preventDefault();
    }
    return unassignTechFromCurrentPlan(techId);
}
window.unassignTechFromHeader = unassignTechFromHeader;

let _planTechAssignBusy = false;

async function toggleTechInCurrentPlan(techId) {
    if (!canAssignPlanTechnicians() || _planTechAssignBusy) return;
    const plan = getSelectedGeneralPlan();
    if (!plan || !techId) return;
    _planTechAssignBusy = true;
    try {
        const targetTechId = String(techId);
        const targetTech = (state.technicians || []).find(t => !t.deletedAt && (String(t.id) === targetTechId || (t.userId && String(t.userId) === targetTechId)));
        const canonicalId = targetTech?.id ? String(targetTech.id) : targetTechId;
        const targetAliasSet = new Set([targetTechId, canonicalId, targetTech?.userId ? String(targetTech.userId) : ''].filter(Boolean));
        const currentIds = getPlanRawAssignedTechIds(plan);
        const alreadyIn = currentIds.some(id => targetAliasSet.has(id));
        let nextIds;
        if (alreadyIn) {
            nextIds = currentIds.filter(id => !targetAliasSet.has(id));
        } else {
            unassignTechFromOtherPlans(canonicalId, plan.id);
            nextIds = [...currentIds, canonicalId];
        }
        syncPlanAssignedMetadata(plan, nextIds);
        savePlanificarOfflineSnapshot();
        renderPlan();
        const saved = await saveDB();
        if (saved === false) return;
        savePlanificarOfflineSnapshot();
        const assigned = getGeneralPlanAssignedTechs(plan);
        notify(assigned.length ? `Plan asignado a: ${assigned.map(t => t.nombre || t.usuario).join(', ')}` : 'Plan sin técnico asignado');
    } finally {
        _planTechAssignBusy = false;
    }
}
window.toggleTechInCurrentPlan = toggleTechInCurrentPlan;

async function assignTechToCurrentPlan(techId) {
    if (!canAssignPlanTechnicians()) {
        notify('Solo administrador o soporte puede asignar técnicos.', 'err');
        return;
    }
    if (_planTechAssignBusy) return;
    const plan = getSelectedGeneralPlan();
    if (!plan || !techId) return;
    const targetTechId = String(techId);
    const targetTech = (state.technicians || []).find(t => !t.deletedAt && (String(t.id) === targetTechId || (t.userId && String(t.userId) === targetTechId)));
    if (!targetTech) return;
    const canonicalTechId = String(targetTech.id);

    const existingIdsBefore = getPlanRawAssignedTechIds(plan);
    if (existingIdsBefore.includes(canonicalTechId)) {
        notify(`${targetTech.nombre || targetTech.usuario} ya está asignado a este plan.`);
        return;
    }

    const occupiedPlan = getGeneralPlanAssignedToTech(canonicalTechId, plan.id);
    const confirmed = await requestPlanAssignmentConfirmation({
        plan,
        tech: targetTech,
        occupiedPlan,
        unassign: false
    });

    if (!confirmed) return;

    _planTechAssignBusy = true;
    try {
        // Re-leer el plan y su lista ACTUAL de técnicos después del diálogo para jamás perder
        // otros técnicos que ya estén asignados al mismo plan.
        const freshPlan = getGeneralPlans().find(p => String(p.id) === String(plan.id)) || plan;
        const freshIds = getPlanRawAssignedTechIds(freshPlan);
        if (freshIds.includes(canonicalTechId)) {
            notify(`${targetTech.nombre || targetTech.usuario} ya está asignado a este plan.`);
            return;
        }

        unassignTechFromOtherPlans(canonicalTechId, freshPlan.id);

        const newIds = [...freshIds, canonicalTechId];
        syncPlanAssignedMetadata(freshPlan, newIds);
        savePlanificarOfflineSnapshot();
        renderPlan();

        const saved = await saveDB();
        if (saved === false) return;
        savePlanificarOfflineSnapshot();
        renderPlan();
        notify(`Técnico ${targetTech.nombre || targetTech.usuario} asignado a ${freshPlan.name}`);
    } finally {
        _planTechAssignBusy = false;
    }
}
window.assignTechToCurrentPlan = assignTechToCurrentPlan;

async function unassignTechFromCurrentPlan(techId) {
    if (!canAssignPlanTechnicians()) {
        notify('Solo administrador o soporte puede desasignar técnicos.', 'err');
        return;
    }
    if (_planTechAssignBusy) return;
    const plan = getSelectedGeneralPlan();
    if (!plan || !techId) return;
    const targetTechId = String(techId);
    const targetTech = (state.technicians || []).find(t => String(t.id) === targetTechId || (t.userId && String(t.userId) === targetTechId));

    const confirmed = await requestPlanAssignmentConfirmation({
        plan,
        tech: targetTech,
        unassign: true
    });

    if (!confirmed) return;

    _planTechAssignBusy = true;
    try {
        // Re-leer el equipo actual tras confirmar y quitar ÚNICAMENTE al técnico elegido,
        // preservando intactos a los demás técnicos asignados a este plan.
        const freshPlan = getGeneralPlans().find(p => String(p.id) === String(plan.id)) || plan;
        const targetAliasSet = new Set([
            targetTechId,
            targetTech?.id ? String(targetTech.id) : '',
            targetTech?.userId ? String(targetTech.userId) : ''
        ].filter(Boolean));
        const newIds = getPlanRawAssignedTechIds(freshPlan).filter(id => !targetAliasSet.has(id));
        syncPlanAssignedMetadata(freshPlan, newIds);
        savePlanificarOfflineSnapshot();
        renderPlan();

        const saved = await saveDB();
        if (saved === false) return;
        savePlanificarOfflineSnapshot();
        renderPlan();
        const techName = targetTech ? (targetTech.nombre || targetTech.usuario) : 'Técnico';
        notify(`Técnico ${techName} desasignado de ${freshPlan.name}`);
    } finally {
        _planTechAssignBusy = false;
    }
}
window.unassignTechFromCurrentPlan = unassignTechFromCurrentPlan;

function switchPlanAssignTab(tabId) {
    const tabs = ['plans', 'team', 'search'];
    if (!tabs.includes(tabId)) tabId = 'plans';

    tabs.forEach(t => {
        const btn = document.getElementById(`plan-tab-btn-${t}`);
        const panel = document.getElementById(`plan-assign-tab-${t}`);
        if (btn) {
            btn.classList.toggle('is-active', t === tabId);
            btn.setAttribute('aria-selected', t === tabId ? 'true' : 'false');
        }
        if (panel) {
            panel.classList.toggle('is-active', t === tabId);
            panel.style.display = (t === tabId) ? 'block' : 'none';
        }
    });

    if (tabId === 'plans') {
        renderPlanCatalogManagementView();
    } else if (tabId === 'team') {
        renderPlanTeamManagementView();
    } else if (tabId === 'search') {
        renderTechPlanSearchList();
    }
}
window.switchPlanAssignTab = switchPlanAssignTab;

function renderPlanTeamManagementView() {
    const container = document.getElementById('plan-team-management-view');
    if (!container) return;

    const plan = getSelectedGeneralPlan();
    const allTechs = (state.technicians || []).filter(t => !t.deletedAt && t.estado !== 'inactivo');
    const badgeTeam = document.getElementById('plan-tab-badge-team');
    const badgeTotal = document.getElementById('plan-tab-badge-total');

    if (!plan) {
        container.innerHTML = '<div class="plan-team-empty-hint">Selecciona o crea un plan general arriba para gestionar su cuadrilla.</div>';
        if (badgeTeam) badgeTeam.textContent = '0';
        if (badgeTotal) badgeTotal.textContent = String(allTechs.length);
        return;
    }

    const assignedTechs = getGeneralPlanAssignedTechs(plan);
    const assignedIdsSet = new Set(assignedTechs.map(t => String(t.id)));
    if (badgeTeam) badgeTeam.textContent = String(assignedTechs.length);
    if (badgeTotal) badgeTotal.textContent = String(allTechs.length);

    const availableTechs = [];
    const otherPlanTechs = [];

    allTechs.forEach(t => {
        if (assignedIdsSet.has(String(t.id))) return;
        const occupied = getGeneralPlanAssignedToTech(t.id, plan.id);
        if (occupied) {
            otherPlanTechs.push({ tech: t, occupiedPlan: occupied });
        } else {
            availableTechs.push(t);
        }
    });

    let assignedHtml = '';
    if (assignedTechs.length === 0) {
        assignedHtml = `<div class="plan-team-empty-hint">Sin técnicos en este plan. Elige uno disponible abajo para agregarlo.</div>`;
    } else {
        assignedHtml = `
            <div class="plan-team-list">
                ${assignedTechs.map(t => {
                    const name = (t.nombre || t.usuario || 'Técnico').trim();
                    const role = (t.rol || t.telefono || 'Técnico de campo').trim();
                    const initials = name.split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'T';
                    return `
                        <div class="plan-team-card is-assigned">
                            <div class="plan-team-card-left">
                                <span class="plan-team-avatar">${escapeHtml(initials)}</span>
                                <div class="plan-team-info">
                                    <strong class="plan-team-name" title="${escapeAttr(name)}">${escapeHtml(name)}</strong>
                                    <small class="plan-team-sub">${escapeHtml(role)}</small>
                                </div>
                            </div>
                            <button type="button" class="btn-team-unassign" onclick="unassignTechFromCurrentPlan('${escapeAttr(t.id)}')" title="Quitar a ${escapeAttr(name)} de este plan">✕ Desasignar</button>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    let availableHtml = '';
    if (availableTechs.length === 0 && otherPlanTechs.length === 0) {
        availableHtml = `<div class="plan-team-empty-hint">Todos los técnicos registrados están en este plan.</div>`;
    } else {
        let availList = '';
        if (availableTechs.length > 0) {
            availList += `
                <div class="plan-team-section-title">Disponibles (${availableTechs.length})</div>
                <div class="plan-team-list">
                    ${availableTechs.map(t => {
                        const name = (t.nombre || t.usuario || 'Técnico').trim();
                        const role = (t.rol || t.telefono || 'Técnico de campo').trim();
                        const initials = name.split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'T';
                        return `
                            <div class="plan-team-card is-available">
                                <div class="plan-team-card-left">
                                    <span class="plan-team-avatar">${escapeHtml(initials)}</span>
                                    <div class="plan-team-info">
                                        <strong class="plan-team-name" title="${escapeAttr(name)}">${escapeHtml(name)}</strong>
                                        <small class="plan-team-sub">${escapeHtml(role)}</small>
                                    </div>
                                </div>
                                <button type="button" class="btn-team-add" onclick="assignTechToCurrentPlan('${escapeAttr(t.id)}')" title="Asignar a ${escapeAttr(plan.name)}">+ Asignar</button>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
        }
        if (otherPlanTechs.length > 0) {
            availList += `
                <div class="plan-team-section-title" style="margin-top:10px;">En otro plan (${otherPlanTechs.length})</div>
                <div class="plan-team-list">
                    ${otherPlanTechs.map(({ tech: t, occupiedPlan }) => {
                        const name = (t.nombre || t.usuario || 'Técnico').trim();
                        const role = (t.rol || t.telefono || 'Técnico de campo').trim();
                        const initials = name.split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'T';
                        return `
                            <div class="plan-team-card is-other">
                                <div class="plan-team-card-left">
                                    <span class="plan-team-avatar" style="background:#fef3c7;color:#b45309;">${escapeHtml(initials)}</span>
                                    <div class="plan-team-info">
                                        <strong class="plan-team-name" title="${escapeAttr(name)}">${escapeHtml(name)}</strong>
                                        <small class="plan-team-sub" title="En “${escapeAttr(occupiedPlan.name)}”">En: “${escapeHtml(occupiedPlan.name)}”</small>
                                    </div>
                                </div>
                                <button type="button" class="btn-team-transfer" onclick="assignTechToCurrentPlan('${escapeAttr(t.id)}')" title="Mover desde “${escapeAttr(occupiedPlan.name)}” a este plan">Mover</button>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
        }
        availableHtml = availList;
    }

    container.innerHTML = `
        <div class="plan-team-view-header">
            <div class="plan-team-header-info">
                <span class="plan-team-subtitle">Equipo asignado al plan:</span>
                <strong class="plan-team-title">${escapeHtml(plan.name)}</strong>
            </div>
            <span class="plan-team-count-badge">${assignedTechs.length} técnico(s)</span>
        </div>
        <div class="plan-team-section-title">En este plan (${assignedTechs.length})</div>
        ${assignedHtml}
        ${availableHtml}
    `;
}
window.renderPlanTeamManagementView = renderPlanTeamManagementView;

function renderPlanCatalogManagementView() {
    const container = document.getElementById('plan-catalog-management-view');
    if (!container) return;

    const plans = getGeneralPlans().filter(p => !p.deletedAt);
    const currentPlan = getSelectedGeneralPlan();
    const badgePlans = document.getElementById('plan-tab-badge-plans');
    if (badgePlans) badgePlans.textContent = String(plans.length);

    if (!plans.length) {
        container.innerHTML = '<div class="plan-team-empty-hint">No hay planes registrados. Presiona "+ Nuevo" para crear uno.</div>';
        return;
    }

    container.innerHTML = `
        <div class="plan-catalog-list">
            ${plans.map(p => {
                const isCurrent = currentPlan && String(p.id) === String(currentPlan.id);
                const assigned = getGeneralPlanAssignedTechs(p);
                const stopCount = (p.stops || []).length;
                const crewNames = assigned.length ? assigned.map(t => t.nombre || t.usuario).join(', ') : 'Sin técnico';
                return `
                    <div class="plan-catalog-item ${isCurrent ? 'is-active' : ''}" onclick="selectGeneralPlan('${escapeAttr(p.id)}')" title="Abrir plan “${escapeAttr(p.name)}”">
                        <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
                            <span style="font-size:14px;line-height:1;">🗺️</span>
                            <div style="display:flex;flex-direction:column;min-width:0;flex:1;">
                                <strong style="font-size:11px;color:${isCurrent ? '#1d4ed8' : '#0f172a'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(p.name)}</strong>
                                <small style="font-size:9px;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${stopCount} parada(s) · ${escapeHtml(crewNames)}</small>
                            </div>
                        </div>
                        <span class="plan-catalog-badge ${isCurrent ? 'current' : ''}">${isCurrent ? 'Activo' : 'Abrir'}</span>
                    </div>
                `;
            }).join('')}
        </div>
    `;
}
window.renderPlanCatalogManagementView = renderPlanCatalogManagementView;

// --- Inteligencia de Ruta, Clima y Viabilidad para Vista de Escritorio ---

function calculateHaversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function estimateRouteTravel(lat1, lon1, lat2, lon2) {
    const directKm = calculateHaversineKm(lat1, lon1, lat2, lon2);
    if (isNaN(directKm) || directKm <= 0.05) return { km: 0.1, minutes: 2, formatted: '~2 min (mismo poblado)' };
    const roadKm = Math.round(directKm * 1.32 * 10) / 10;
    const minutes = Math.max(3, Math.round((roadKm / 38) * 60) + 2);
    const timeFormatted = minutes >= 60
        ? `${Math.floor(minutes / 60)}h ${minutes % 60 ? (minutes % 60) + 'm' : ''}`.trim()
        : `${minutes} min`;
    return {
        km: roadKm,
        minutes,
        formatted: `~${timeFormatted} (${roadKm} km)`
    };
}

function calculateDayRouteFeasibility(stops, activeIndex = 0) {
    const validStops = (stops || []).filter(s => !s.deletedAt);
    let totalKm = 0;
    let totalTravelMinutes = 0;
    const legs = [];

    for (let i = 0; i < validStops.length - 1; i++) {
        const s1 = validStops[i];
        const s2 = validStops[i + 1];
        const pos1 = getStopCurrentPosition(s1);
        const pos2 = getStopCurrentPosition(s2);
        if (!isNaN(pos1.lat) && !isNaN(pos1.lng) && !isNaN(pos2.lat) && !isNaN(pos2.lng)) {
            const leg = estimateRouteTravel(pos1.lat, pos1.lng, pos2.lat, pos2.lng);
            totalKm += leg.km;
            totalTravelMinutes += leg.minutes;
            legs.push({ from: s1, to: s2, ...leg });
        } else {
            legs.push({ from: s1, to: s2, km: 0, minutes: 0, formatted: 'Sin coordenadas' });
        }
    }

    const travelHours = Math.floor(totalTravelMinutes / 60);
    const travelRemMinutes = totalTravelMinutes % 60;
    const travelFormatted = travelHours > 0
        ? `${travelHours}h ${travelRemMinutes > 0 ? travelRemMinutes + 'm' : ''}`.trim()
        : `${totalTravelMinutes} min`;

    // Active leg metrics (site to site)
    const idx = Math.max(0, Math.min(validStops.length - 1, activeIndex));
    const currStop = validStops[idx] || null;
    let legNext = null;
    let legPrev = null;

    if (currStop && idx < validStops.length - 1) {
        const sNext = validStops[idx + 1];
        const p1 = getStopCurrentPosition(currStop);
        const p2 = getStopCurrentPosition(sNext);
        if (!isNaN(p1.lat) && !isNaN(p1.lng) && !isNaN(p2.lat) && !isNaN(p2.lng)) {
            legNext = { toName: sNext.name || 'Siguiente parada', ...estimateRouteTravel(p1.lat, p1.lng, p2.lat, p2.lng) };
        } else {
            legNext = { toName: sNext.name || 'Siguiente parada', km: 0, minutes: 0, formatted: 'Sin coordenadas' };
        }
    }

    if (currStop && idx > 0) {
        const sPrev = validStops[idx - 1];
        const p1 = getStopCurrentPosition(sPrev);
        const p2 = getStopCurrentPosition(currStop);
        if (!isNaN(p1.lat) && !isNaN(p1.lng) && !isNaN(p2.lat) && !isNaN(p2.lng)) {
            legPrev = { fromName: sPrev.name || 'Parada anterior', ...estimateRouteTravel(p1.lat, p1.lng, p2.lat, p2.lng) };
        } else {
            legPrev = { fromName: sPrev.name || 'Parada anterior', km: 0, minutes: 0, formatted: 'Sin coordenadas' };
        }
    }

    let status = 'optima';
    let statusLabel = validStops.length > 0 ? `Sitio ${idx + 1} de ${validStops.length}` : 'Sin paradas';
    let statusDesc = legNext ? `Hacia ${legNext.toName} (~${legNext.minutes} min)` : (validStops.length > 0 ? 'Último sitio del plan' : 'No hay paradas');
    let statusClass = 'bgn';

    // Keep backwards compatibility for serviceMinutes, workdayFormatted if any other code references them
    const serviceMinutes = validStops.length * 45;
    const totalWorkdayMinutes = totalTravelMinutes + serviceMinutes;
    const workdayHours = Math.floor(totalWorkdayMinutes / 60);
    const workdayRemMinutes = totalWorkdayMinutes % 60;
    const workdayFormatted = workdayHours > 0 ? `${workdayHours}h ${workdayRemMinutes > 0 ? workdayRemMinutes + 'm' : ''}`.trim() : `${workdayRemMinutes}m`;

    return {
        stopsCount: validStops.length,
        activeIndex: idx,
        activeStop: currStop,
        totalKm: Math.round(totalKm * 10) / 10,
        totalTravelMinutes,
        travelFormatted,
        serviceMinutes,
        totalWorkdayMinutes,
        workdayFormatted,
        status,
        statusLabel,
        statusDesc,
        statusClass,
        legs,
        legNext,
        legPrev
    };
}

let lastWeatherFetchCoords = null;

function getWmoWeatherInfo(code) {
    if (code === 0) return { label: 'Soleado / Despejado', icon: '', condition: 'good' };
    if (code === 1 || code === 2) return { label: 'Mayormente despejado', icon: '', condition: 'good' };
    if (code === 3) return { label: 'Nublado', icon: '', condition: 'fair' };
    if (code === 45 || code === 48) return { label: 'Niebla / Neblina', icon: '', condition: 'caution' };
    if (code >= 51 && code <= 55) return { label: 'Llovizna ligera', icon: '', condition: 'caution' };
    if (code >= 61 && code <= 65) return { label: 'Lluvia constante', icon: '', condition: 'warning' };
    if (code >= 80 && code <= 82) return { label: 'Chubascos', icon: '', condition: 'warning' };
    if (code >= 95) return { label: 'Tormenta eléctrica', icon: '', condition: 'alert' };
    return { label: 'Tiempo templado', icon: '', condition: 'good' };
}

let lastWeatherWidgetData = null;
const weatherMemoryCache = new Map();

async function fetchTownWeather(lat, lng, townName) {
    const latNum = safeFloat(lat);
    const lngNum = safeFloat(lng);
    if (isNaN(latNum) || isNaN(lngNum)) {
        renderWeatherFallback(townName);
        return;
    }

    const coordKey = `${latNum.toFixed(2)}_${lngNum.toFixed(2)}`;
    const cacheKey = `wm_wx_${coordKey}`;
    if (weatherMemoryCache.has(coordKey)) {
        const memoryData = weatherMemoryCache.get(coordKey);
        lastWeatherWidgetData = memoryData;
        renderWeatherWidget(memoryData, townName);
        return memoryData;
    }
    try {
        const cachedStr = sessionStorage.getItem(cacheKey);
        if (cachedStr) {
            const cached = JSON.parse(cachedStr);
            if (Date.now() - cached.timestamp < 3600000) {
                weatherMemoryCache.set(coordKey, cached.data);
                lastWeatherWidgetData = cached.data;
                renderWeatherWidget(cached.data, townName);
                return cached.data;
            }
        }
    } catch (e) { }

    lastWeatherFetchCoords = coordKey;

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4500);
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${latNum.toFixed(4)}&longitude=${lngNum.toFixed(4)}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,precipitation&daily=precipitation_probability_max,temperature_2m_max,temperature_2m_min&timezone=auto`;
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutId);
        if (!res.ok) throw new Error('Weather fetch failed');
        const data = await res.json();

        const temp = Math.round(data.current?.temperature_2m ?? 24);
        const code = data.current?.weather_code ?? 1;
        const wind = Math.round(data.current?.wind_speed_10m ?? 8);
        const rainProb = data.daily?.precipitation_probability_max?.[0] ?? Math.round(data.current?.precipitation ? 60 : 10);
        const weatherInfo = getWmoWeatherInfo(code);

        const weatherObj = {
            temp,
            wind,
            rainProb,
            icon: weatherInfo.icon,
            label: weatherInfo.label,
            condition: weatherInfo.condition
        };

        try {
            weatherMemoryCache.set(coordKey, weatherObj);
            sessionStorage.setItem(cacheKey, JSON.stringify({ timestamp: Date.now(), data: weatherObj }));
        } catch (e) { }

        lastWeatherWidgetData = weatherObj;
        renderWeatherWidget(weatherObj, townName);
        return weatherObj;
    } catch (err) {
        renderWeatherFallback(townName);
    }
}


function updateStopsWeatherBadges(stops) {
    if (!stops || !stops.length) return;
    stops.forEach(stop => {
        const p = getStopCurrentPosition(stop);
        if (isNaN(p.lat) || isNaN(p.lng)) return;
        const els = [
            document.getElementById(`tech-stop-weather-${stop.id}`),
            document.getElementById(`tech-overview-weather-${stop.id}`)
        ].filter(Boolean);
        if (!els.length) return;
        const coordKey = `${safeFloat(p.lat).toFixed(2)}_${safeFloat(p.lng).toFixed(2)}`;
        if (weatherMemoryCache.has(coordKey)) {
            const w = weatherMemoryCache.get(coordKey);
            const label = w.temp !== undefined ? `${w.temp}°C ${w.label || ''}` : (w.label || '');
            els.forEach(el => {
                el.textContent = label;
                el.style.display = 'inline-flex';
            });
            return;
        }
        fetchTownWeather(p.lat, p.lng, stop.name).then(w => {
            if (w) {
                const label = w.temp !== undefined ? `${w.temp}°C ${w.label || ''}` : (w.label || '');
                els.forEach(el => {
                    el.textContent = label;
                    el.style.display = 'inline-flex';
                });
            }
        }).catch(() => { });
    });
}

function renderWeatherWidget(wx, townName) {
    const tempEl = document.getElementById('weather-temp');
    const townEl = document.getElementById('weather-town');
    const iconEl = document.getElementById('weather-icon');
    const descEl = document.getElementById('weather-desc');
    const rainEl = document.getElementById('weather-rain');
    const windEl = document.getElementById('weather-wind');
    const alertEl = document.getElementById('weather-road-alert');
    if (!tempEl || !townEl) return;

    tempEl.textContent = `${wx.temp}°C`;
    townEl.textContent = townName ? `Zona ${townName}` : 'Clima en zona';
    if (iconEl) iconEl.textContent = wx.icon || '';
    if (descEl) descEl.textContent = wx.label || 'Tiempo favorable';
    if (rainEl) rainEl.textContent = `${wx.rainProb}% lluvia`;
    if (windEl) windEl.textContent = `${wx.wind} km/h`;

    if (alertEl) {
        if (wx.rainProb >= 60 || wx.condition === 'warning' || wx.condition === 'alert') {
            alertEl.className = 'weather-road-alert alert-warning';
            alertEl.textContent = 'Alerta de lluvia: precaución en terracerías';
        } else if (wx.wind >= 35) {
            alertEl.className = 'weather-road-alert alert-warning';
            alertEl.textContent = 'Viento fuerte: precaución al subir torres';
        } else {
            alertEl.className = 'weather-road-alert';
            alertEl.textContent = 'Condiciones favorables para ruta de campo';
        }
    }
}


