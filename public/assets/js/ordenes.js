
function getTimelineStepClass(action = '', label = '') {
  const text = (action + ' ' + label).toLowerCase();
  if (text.includes('cread') || text.includes('nuev') || action === 'created') return 'step-kind-created';
  if (text.includes('revis') || text.includes('aten') || action === 'en_revision' || action === 'attending') return 'step-kind-attending';
  if (text.includes('retom') || text.includes('reasign') || action === 'retaken') return 'step-kind-retaken';
  if (text.includes('resuelt') || text.includes('soluc') || text.includes('respond') || action === 'resuelto_soporte' || action === 'resolved') return 'step-kind-resolved';
  if (text.includes('devuelt') || action === 'devuelto_soporte' || action === 'returned') return 'step-kind-returned';
  if (text.includes('concl') || text.includes('finaliz') || text.includes('conform') || action === 'completada' || action === 'done') return 'step-kind-completed';
  if (text.includes('reab') || action === 'reopened') return 'step-kind-reopened';
  return 'step-kind-created';
}

function renderOrderFollowUpTimeline(followUps = []) {
  if (!Array.isArray(followUps) || !followUps.length) return '';
  return `
    <section class="order-report-block">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <small style="font-weight:900;text-transform:uppercase;letter-spacing:.05em;color:#475569;font-size:11px;">Historial de seguimiento cronológico (${followUps.length} ${followUps.length === 1 ? 'paso' : 'pasos'})</small>
      </div>
      <div class="order-follow-up-timeline">
        ${followUps.slice().reverse().map(step => {
    const stepClass = getTimelineStepClass(step.action || '', step.label || '');
    const stepTime = step.at ? new Date(step.at).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : 'Fecha no registrada';
    const actorChip = step.byName ? renderUserColorChip(step.byName, step.byId || step.byUserId) : '';
    return `
            <div class="timeline-step-card ${stepClass}">
              <div class="timeline-step-head">
                <div class="timeline-step-left">
                  <span class="timeline-action-badge">${orderEscape(step.label || step.action || 'Actualización')}</span>
                  ${actorChip}
                </div>
                <span class="timeline-step-time">${orderEscape(stepTime)}</span>
              </div>
              ${step.note ? `<div class="timeline-step-note">${orderEscape(step.note)}</div>` : ''}
            </div>
          `;
  }).join('')}
      </div>
    </section>
  `;
}

// scripts/test-network-order-action-requirements.cjs: ${w.detailKind === 'network' ? `<button class="btn order-workflow-action"` : ''}
function orderEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function orderActionIcon(type) {
  const icons = {
    view: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.8"/></svg>',
    edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16-.8 4 4-.8L18.5 7.9l-3.2-3.2L4 16ZM13.8 6.2l3.2 3.2"/></svg>',
    complete: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 2.6 2.6L16.5 8.5"/></svg>',
    reopen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 1-2.3-5.7"/><path d="M20 4v7h-7"/></svg>',
    actions: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>',
    delete: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 10v7M14 10v7"/></svg>'
  };
  return icons[type] || '';
}

function orderReportIcon(type) {
  const icons = {
    clipboard: '<svg viewBox="0 0 24 24"><path d="M9 5V3h6v2M7 5h10v16H7z"/><path d="M10 10h4M10 14h4M10 18h4"/></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3"/><path d="M5 20c0-4 2.5-7 7-7s7 3 7 7"/></svg>',
    phone: '<svg viewBox="0 0 24 24"><path d="M7 3l3 4-2 2c1.5 3 3.5 5 6.5 6.5l2-2 4 3c-1 3-3 4-5 3-6-2-10-6-12-12-1-2 0-4 3.5-4.5Z"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M12 21s7-6 7-12a7 7 0 1 0-14 0c0 6 7 12 7 12Z"/><circle cx="12" cy="9" r="2"/></svg>',
    target: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
    check: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="m8 12 3 3 5-6"/></svg>',
    calendar: '<svg viewBox="0 0 24 24"><path d="M5 5h14v15H5zM8 3v4M16 3v4M5 9h14"/></svg>',
    work: '<svg viewBox="0 0 24 24"><path d="M4 8h16v11H4zM9 8V5h6v3M4 12h16"/></svg>',
    flag: '<svg viewBox="0 0 24 24"><path d="M6 21V4M6 5h11l-2 4 2 4H6"/></svg>',
    tag: '<svg viewBox="0 0 24 24"><path d="m3 12 9-9h7v7l-9 9z"/><circle cx="16" cy="6" r="1"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><polyline points="12 6 12 12 16 14"/></svg>',
    unresolvable: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>'
  };
  return icons[type] || icons.clipboard;
}

function orderReportField(icon, label, value, options = {}) {
  const content = options.raw ? value : orderEscape(value);
  return `<article class="order-report-field ${options.className || ''}"><span class="order-report-field-icon">${orderReportIcon(icon)}</span><div><small>${orderEscape(label)}</small><strong>${content}</strong></div></article>`;
}

function getResidentialAdditionalNotes(order, resInfo = null) {
  const source = String(order?.description || '').trim();
  if (!source) return '';
  const info = resInfo || order?.technicianReport?.residentialInstallation || {};
  const knownPhone = String(info.phone || order?.clientPhone || '').trim();
  const knownSerial = String(info.serialNumber || '').trim();
  const segments = source
    .split(/\n|(?:\s*[—-]\s*(?=(?:Tel[eé]fono|Serie\s+m[oó]dem)\s*:))/i)
    .map(part => part.trim())
    .filter(Boolean)
    .filter(part => {
      if (/^(?:Nueva\s+instalaci[oó]n(?:\s+de\s+m[oó]dem)?|Instalaci[oó]n\s+de\s+m[oó]dem\s+completada|Nueva\s+instalaci[oó]n\s+completada)$/i.test(part)) return false;
      const phoneMatch = part.match(/^Tel[eé]fono:\s*(.+)$/i);
      if (phoneMatch && (!knownPhone || phoneMatch[1].trim() === knownPhone)) return false;
      const serialMatch = part.match(/^Serie\s*(?:del\s*)?m[oó]dem:\s*(.+)$/i);
      if (serialMatch && (!knownSerial || serialMatch[1].trim().toUpperCase() === knownSerial.toUpperCase())) return false;
      return true;
    });
  return segments.join('\n').trim();
}

function canEditOrder(order) {
  if (!order) return false;
  // En detalles físicos cualquier usuario autenticado puede editar
  const kind = (typeof getOrderDetailKind === 'function' ? getOrderDetailKind(order) : order.detailKind) || activeOrderDetailKind;
  if (kind === 'physical') return true;

  if (typeof userHasRole === 'function' && userHasRole('administrador', 'admin')) return true;
  const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
  if (!user) return false;
  const uid = String(user.id || '').trim();
  const uname = normalizeName(user.username || '');
  const uFullName = normalizeName(user.name || '');

  const orderCreatedById = String(order.createdById || '').trim();
  const orderCreatedByUsername = normalizeName(order.createdByUsername || '');
  const orderCreatedByName = normalizeName(order.createdByName || '');

  if (uid && orderCreatedById && uid === orderCreatedById) return true;
  if (uname && orderCreatedByUsername && uname === orderCreatedByUsername) return true;
  if (uFullName && orderCreatedByName && uFullName === orderCreatedByName) return true;

  if (!orderCreatedById && !orderCreatedByUsername && !orderCreatedByName) {
    return true;
  }
  return false;
}

function isCreatedByAttention(order) {
  if (!order) return false;
  if (order.originRole === 'atencion_clientes' || order.originRole === 'atencion') return true;
  if (order.createdByRole === 'atencion_clientes' || order.createdByRole === 'atencion') return true;
  const user = (state.users || []).find(u =>
    (order.createdById && String(u.id) === String(order.createdById)) ||
    (order.createdByUsername && normalizeName(u.username) === normalizeName(order.createdByUsername))
  );
  if (user && (user.role === 'atencion_clientes' || user.role === 'atencion')) return true;
  return false;
}

function isOrderCreator(order, user) {
  if (!order || !user) return false;
  const uid = user.id ? String(user.id).trim() : '';
  const uname = user.username ? String(user.username).trim().toLowerCase() : '';
  const name = user.name ? String(user.name).trim().toLowerCase() : '';

  if (uid && order.createdById && String(order.createdById).trim() === uid) return true;
  if (uname && order.createdByUsername && String(order.createdByUsername).trim().toLowerCase() === uname) return true;
  if (name && order.createdByName && String(order.createdByName).trim().toLowerCase() === name) return true;
  return false;
}

let editingWOId = '';
let copyingWOFromId = '';
let activeOrderDetailKind = new URLSearchParams(window.location.search).get('detailKind') === 'network' ? 'network' : new URLSearchParams(window.location.search).get('detailKind') === 'residential' ? 'residential' : 'physical';
if (typeof window !== 'undefined') window.activeOrderDetailKind = activeOrderDetailKind;

if (typeof window !== 'undefined' && typeof window.getZoneLabel !== 'function') {
  window.getZoneLabel = function (id) {
    const regList = (typeof window !== 'undefined' && window.REGS) || (typeof REGS !== 'undefined' && REGS) || [];
    const found = regList.find(r => id && r.id === id);
    return found?.n || id || 'General';
  };
}

if (typeof window !== 'undefined' && typeof window.isOpenOrder !== 'function') {
  window.isOpenOrder = function (order) {
    return !!order && !order.deletedAt && order.status !== 'completada' && order.status !== 'done';
  };
}

function getOrderDetailKind(order) {
  if (['network', 'physical', 'residential'].includes(order?.detailKind)) return order.detailKind;
  return /_red$|^red_/.test(String(order?.category || '')) ? 'network' : 'physical';
}
const ORDER_CATEGORIES_BY_KIND = {
  physical: [
    ['instalacion', 'Nueva instalación'],
    ['alineacion_antena', 'Alineación de antena'],
    ['antena_desconectada', 'Antena desconectada'],
    ['antena_quemada', 'Equipo quemado'],
    ['antena_inalambrica', 'Antena inalámbrica'],
    ['reubicacion_antena', 'Reubicación de antena'],
    ['resurtir_antena', 'Resurtir antena'],
    ['solicitud_respaldo', 'Solicitud de respaldo'],
    ['otro', 'Otro']
  ],
  residential: [
    ['instalacion_residencial', 'Instalación nueva'],
    ['detalle_modem_residencial', 'Detalle de módem'],
    ['cambio_contrasena_residencial', 'Cambio de contraseña'],
    ['reconfiguracion_residencial', 'Reconfiguración']
  ],
  network: [
    ['sin_internet', 'Sin servicio de internet'],
    ['bajo_rendimiento', 'Lentitud de la red'],
    ['intermitencia', 'Intermitencia'],
    ['fallo_fichas', 'Aislado'],
    ['portal_cautivo', 'No abre portal'],
    ['cobertura_reducida', 'No tiene el mismo alcance'],
    ['detalle_modem_red', 'Detalle de módem'],
    ['otro_red', 'Otro de red']
  ],
  support_to_attention: [
    ['preguntar_luz', 'Preguntar si hay luz en comunidad'],
    ['verificar_cliente', 'Contactar cliente por falla general'],
    ['confirmar_servicio', 'Validar calidad con clientes clave'],
    ['reporte_zona', 'Aviso de afectación o mantenimiento'],
    ['otro_soporte', 'Otro requerimiento para Atención']
  ]
};
const ORDER_CATEGORIES = [...ORDER_CATEGORIES_BY_KIND.physical, ...ORDER_CATEGORIES_BY_KIND.residential, ...ORDER_CATEGORIES_BY_KIND.network, ...ORDER_CATEGORIES_BY_KIND.support_to_attention];
const NETWORK_MODEM_DETAIL_CATEGORY = 'detalle_modem_red';
const PHYSICAL_STATS_EXCLUDED_CATEGORIES = new Set([
  'instalacion', 'nueva_instalacion', 'instalacion_nueva', 'nueva instalacion', 'instalacion nueva',
  'reubicacion_antena', 'reubicacion', 'reubicacion de antena',
  'resurtir_antena', 'surtir_antena', 'resurtir antena',
  'solicitud_respaldo', 'solicitud_de_respaldo', 'solicitud de respaldo',
  'antena_inalambrica_proposito', 'inalambrica a proposito', 'antena inalambrica a proposito',
  'otro'
]);

function isNetworkModemDetailCategory(category) {
  return String(category || '').trim().toLowerCase() === NETWORK_MODEM_DETAIL_CATEGORY;
}

function isMirroredNetworkModemOrder(order) {
  return Boolean(order && getOrderDetailKind(order) === 'network' && isNetworkModemDetailCategory(getOrderCategory(order)));
}
let woEvidencePhotos = [];

const activeOrderFilters = {
  status: new Set(),
  type: new Set(),
  date: new Set(),
  assignee: new Set(),
  zone: new Set(),
  priority: new Set(),
  category: new Set(),
  creator: new Set()
};
let filterOnlyMyAssignments = false;
let filterOnlyPendingCounterparty = false;
let orderCurrentPage = 1;
let orderRowsPerPage = 15;
let orderLoadSequence = 0;
let orderNodeLookupSequence = 0;
let orderEquipmentLookupSequence = 0;
const ORDER_REVIEW_DECISION_KEY = 'netops_pending_order_review_decision';
let pendingOrderReviewDecisionId = '';
let currentOrderReportId = '';
let pendingOrderReviewReload = false;
let pendingOrderReviewDestination = '';
let requestedOrderCopyId = new URLSearchParams(window.location.search).get('copyOrderId') || '';
let _currentlyLoadedNotificationOrder = null;

function orderPageCacheKey(kind = activeOrderDetailKind) {
  return 'netops_cached_work_orders_' + kind + (kind === 'residential' ? '_' + residentialView : '');
}

function orderRemoteParams(page = orderCurrentPage) {
  const filters = orderFilters();
  const isRemoteAll = orderRowsPerPage === 'all';
  const useWideRoleWindow = Boolean(filterOnlyMyAssignments && activeOrderDetailKind === 'network');
  const params = {
    windowed: '1',
    offset: (useWideRoleWindow || isRemoteAll) ? 0 : Math.max(0, (page - 1) * orderRowsPerPage),
    limit: isRemoteAll ? 5000 : (useWideRoleWindow ? 100 : orderRowsPerPage),
    showAll: isRemoteAll ? '1' : '',
    q: document.getElementById('wo-search')?.value.trim() || '',
    sort: filters.sort,
    detailKind: activeOrderDetailKind,
    residentialView: activeOrderDetailKind === 'residential' ? residentialView : '',
    includeMapCatalog: (!(state.nodes || []).length || !(state.nodes || []).some(n => Object.prototype.hasOwnProperty.call(n || {}, 'equipmentId'))) ? '1' : ''
  };
  if (requestedOrderCopyId) params.id = requestedOrderCopyId;
  ['status', 'type', 'zone', 'priority', 'category', 'creator', 'date', 'assignee'].forEach(key => {
    if (filters[key]?.size) params[key] = [...filters[key]].join(',');
  });
  if (filterOnlyMyAssignments && activeOrderDetailKind === 'network') {
    const actor = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    params.onlyMyAssignments = actor.id || actor.username || '1';
  }
  return params;
}

window.netopsGetDataPartParams = part => part === 'operations' ? orderRemoteParams() : null;

async function loadOrderPage({ scroll = false, silent = false } = {}) {
  const sequence = ++orderLoadSequence;
  const preLoadScroll = scroll ? null : captureOrderScrollState();
  const previousTableScrollLeft = document.querySelector('.orders-table-card .table-wrap')?.scrollLeft || 0;
  const hasVisibleRows = Array.isArray(state.workOrders) && state.workOrders.length > 0;
  const loadingOperation = (!silent && !hasVisibleRows) ? beginLoadingOperation('Cargando ordenes', 'Consultando solo los registros visibles.', 600) : 0;
  try {
    const params = orderRemoteParams();
    const data = await fetchDataPage('operations', params);
    if (sequence !== orderLoadSequence) return false;
    const remoteTotal = Number(data.total) || 0;
    if (orderRowsPerPage !== 'all' && remoteTotal > 0 && Number(params.offset) >= remoteTotal) {
      orderCurrentPage = Math.max(1, Math.ceil(remoteTotal / (Number(orderRowsPerPage) || 15)));
      return loadOrderPage({ scroll, silent });
    }
    state.workOrders = Array.isArray(data.workOrders) ? data.workOrders : [];
    if (_currentlyLoadedNotificationOrder && getOrderDetailKind(_currentlyLoadedNotificationOrder) === activeOrderDetailKind && !state.workOrders.some(w => w.id === _currentlyLoadedNotificationOrder.id)) {
      state.workOrders.unshift(_currentlyLoadedNotificationOrder);
    }
    if (Array.isArray(data.nodes)) state.nodes = data.nodes;
    if (Array.isArray(data.supportUsers)) {
      window.netopsSupportUsers = data.supportUsers;
      try { localStorage.setItem('netops_cached_support_users', JSON.stringify(data.supportUsers)); } catch (e) { }
    }
    if (Array.isArray(data.attentionUsers)) {
      window.netopsAttentionUsers = data.attentionUsers;
      try { localStorage.setItem('netops_cached_attention_users', JSON.stringify(data.attentionUsers)); } catch (e) { }
    }
    if (typeof _previousStateSaved !== 'undefined' && _previousStateSaved) {
      _previousStateSaved.workOrders = cloneData(state.workOrders);
    }
    window.netopsPageMeta = window.netopsPageMeta || {};
    window.netopsPageMeta.operations = {
      total: Number(data.total) || 0,
      offset: Number(params.offset) || 0,
      limit: orderRowsPerPage === 'all' ? (Number(data.total) || state.workOrders.length || 5000) : (Number(params.limit) || Number(orderRowsPerPage) || 15),
      stats: data.stats || {},
      networkStats: data.networkStats || window.netopsPageMeta.operations?.networkStats || null,
      creators: Array.isArray(data.creators) ? data.creators : []
    };
    try {
      localStorage.setItem(orderPageCacheKey(), JSON.stringify({
        workOrders: state.workOrders,
        nodes: state.nodes,
        pageMeta: window.netopsPageMeta.operations,
        savedAt: new Date().toISOString()
      }));
    } catch (e) { }
    renderOrderFilterMenus();
    if (preLoadScroll) window._orderPendingScrollSnap = preLoadScroll;
    renderWOs();
    const currentTableWrap = document.querySelector('.orders-table-card .table-wrap');
    if (currentTableWrap && previousTableScrollLeft > 0) currentTableWrap.scrollLeft = previousTableScrollLeft;
    if (scroll && currentTableWrap) currentTableWrap.scrollTop = 0;
    else if (preLoadScroll) restoreOrderScrollState(preLoadScroll);
    return true;
  } catch (error) {
    const isOfflineError = typeof isOfflineOrNetworkFailure === 'function'
      ? isOfflineOrNetworkFailure(error)
      : (typeof navigator !== 'undefined' && navigator.onLine === false);
    let restoredFromCache = false;
    if (isOfflineError) {
      try {
        const rawCached = localStorage.getItem(orderPageCacheKey());
        if (rawCached) {
          const cached = JSON.parse(rawCached);
          if (cached && Array.isArray(cached.workOrders) && cached.workOrders.length > 0) {
            state.workOrders = cached.workOrders;
            if (Array.isArray(cached.nodes) && cached.nodes.length) state.nodes = cached.nodes;
            if (cached.pageMeta) {
              window.netopsPageMeta = window.netopsPageMeta || {};
              window.netopsPageMeta.operations = cached.pageMeta;
            }
            if (typeof _previousStateSaved !== 'undefined' && _previousStateSaved) {
              _previousStateSaved.workOrders = cloneData(state.workOrders);
            }
            renderOrderFilterMenus();
            renderWOs();
            restoredFromCache = true;
          }
        }
      } catch (e) { }
    }

    if (sequence === orderLoadSequence) {
      if (isOfflineError && restoredFromCache) {
        notify('Sin conexión a internet. Mostrando los últimos datos confirmados.', 'warn');
      } else {
        notify(describeSyncError(error), 'err');
        if (!restoredFromCache) {
          state.workOrders = state.workOrders || [];
          renderOrderFilterMenus();
          renderWOs();
        }
      }
    }
    return restoredFromCache;
  } finally {
    endLoadingOperation(loadingOperation);
  }
}

function mergeOrderLookupRecords(key, records) {
  const current = Array.isArray(state[key]) ? state[key] : [];
  const merged = new Map(current.filter(item => item?.id).map(item => [item.id, item]));
  (Array.isArray(records) ? records : []).forEach(item => { if (item?.id) merged.set(item.id, item); });
  state[key] = [...merged.values()];
  if (typeof _previousStateSaved !== 'undefined' && _previousStateSaved) {
    _previousStateSaved[key] = cloneData(state[key]);
  }
}

const ORDER_FILTER_META = {
  status: { label: 'Estado', options: [['pendiente', 'Pendiente'], ['en_revision', 'En atención'], ['resuelto_soporte', 'Resuelto'], ['devuelto_soporte', 'Devuelto'], ['no_realizable', 'No realizable'], ['completada', 'Concluido']] },
  type: { label: 'Tipo', options: [['comunidad', 'Comunidad'], ['torre', 'Torre'], ['troncal', 'Troncal'], ['punto_venta', 'Punto de venta']] },
  date: { label: 'Fecha', options: [['today', 'Hoy'], ['yesterday', 'Ayer'], ['last7', 'Últimos 7 días'], ['last30', 'Últimos 30 días'], ['this_month', 'Este mes']] },
  assignee: { label: 'Asignación', options: [] },
  priority: { label: 'Prioridad', options: [['muy_alta', 'Muy alta'], ['alta', 'Alta'], ['media', 'Media'], ['baja', 'Baja']] },
  category: { label: 'Categoría', options: ORDER_CATEGORIES }
};

function orderCategoryLabel(value) {
  if (value === 'antena_inalambrica_proposito') return 'Inalámbrica a propósito';
  return ORDER_CATEGORIES.find(([id]) => id === value)?.[1] || value || 'Sin categoría';
}

function orderCategoriesForKind(kind) {
  if (kind === 'residential') return ORDER_CATEGORIES_BY_KIND.residential;
  if (kind === 'network') {
    // Se muestran todas las categorías de red y soporte sin filtrar por área
    return [...ORDER_CATEGORIES_BY_KIND.network, ...ORDER_CATEGORIES_BY_KIND.support_to_attention];
  }
  return ORDER_CATEGORIES_BY_KIND.physical;
}

function renderWOCategoryOptions(kind, selected = '') {
  const select = document.getElementById('wo-category');
  if (!select) return;
  const options = orderCategoriesForKind(kind);
  select.innerHTML = `<option value="">-- Selecciona una categoría --</option>${options.map(([id, label]) => `<option value="${id}">${orderEscape(label)}</option>`).join('')}`;
  if (typeof ensureWirelessCategoryHiddenOption === 'function') ensureWirelessCategoryHiddenOption(select);
  select.value = (selected === 'antena_inalambrica_proposito' || options.some(([id]) => id === selected)) ? selected : '';
  if (typeof syncWirelessCategorySelector === 'function') {
    if (selected === 'antena_inalambrica_proposito') {
      syncWirelessCategorySelector(select, 'antena_inalambrica_proposito');
    } else if (selected === 'antena_inalambrica') {
      syncWirelessCategorySelector(select);
    } else {
      syncWirelessCategorySelector(select, '');
    }
  }
}

function updateResidentialCategoryFields() {
  const category = document.getElementById('wo-category')?.value || '';
  const isNewInstallation = category === 'instalacion_residencial';
  const typeFi = document.getElementById('wo-type')?.closest('.fi') || document.getElementById('wo-type-field');
  const detailFi = document.getElementById('wo-detail')?.closest('.fi') || document.getElementById('wo-detail-field');
  const detailLabel = document.getElementById('wo-detail-label');
  const detailTextarea = document.getElementById('wo-detail');
  if (typeFi) typeFi.style.display = isNewInstallation ? '' : 'none';
  if (detailFi) detailFi.style.display = '';
  if (detailLabel) detailLabel.textContent = isNewInstallation ? 'DETALLE ADICIONAL (OPCIONAL)' : 'DETALLE DEL SERVICIO *';
  if (detailTextarea) detailTextarea.placeholder = isNewInstallation
    ? 'Notas adicionales de la instalacion (opcional)'
    : 'Describe el detalle para el tecnico: equipo, usuario o configuracion';
}

function syncWODetailKindField(kind) {
  const resolved = ['network', 'residential'].includes(kind) ? kind : 'physical';
  const input = document.getElementById('wo-detail-kind');
  const label = document.getElementById('wo-detail-kind-label');
  if (input) input.value = resolved;
  if (label) label.textContent = resolved === 'network' ? 'Detalle de red' : 'Detalle físico';
  const modal = document.getElementById('wo-mo');
  if (modal) {
    modal.dataset.kind = resolved;
    modal.dataset.detailKind = resolved;
  }
  const assignField = document.getElementById('wo-assign-field');
  if (assignField) {
    assignField.style.display = resolved === 'network' ? '' : 'none';
  }
  const eqField = document.getElementById('wo-equipment-field') || document.getElementById('wo-equipment')?.closest('.fi');
  const zoneField = document.getElementById('wo-zone-field') || document.getElementById('wo-zone')?.closest('.fi');
  const relInfo = document.getElementById('wo-relation-info');
  const nodeEquipGrid = document.getElementById('wo-node-equipment-grid');
  if (resolved !== 'network') {
    if (eqField) eqField.style.display = 'none';
    if (zoneField) zoneField.style.display = 'none';
    if (relInfo) {
      relInfo.style.display = 'none';
      relInfo.textContent = '';
    }
    if (nodeEquipGrid) nodeEquipGrid.style.gridTemplateColumns = '1fr';
  }
  renderWOCategoryOptions(resolved, document.getElementById('wo-category')?.value || '');
}

let currentWOCandidates = [];
let currentWOSelectedUserIds = new Set();

let adminNetworkTargetRole = 'soporte'; // 'soporte' | 'atencion_clientes'

function getActiveNetworkTargetRole() {
  if (typeof userHasRole === 'function') {
    if (userHasRole('soporte')) return 'atencion_clientes';
    if (userHasRole('atencion_clientes')) return 'soporte';
  }
  return adminNetworkTargetRole || 'soporte';
}

function switchAdminNetworkTarget(target) {
  adminNetworkTargetRole = target === 'atencion_clientes' ? 'atencion_clientes' : 'soporte';
  applyRoleFormVisibility();
  renderWOAssignedUserOptions();
}

function getAvailableSupportUsers() {
  if (Array.isArray(state?.users) && state.users.length) {
    const fromState = state.users.filter(u => !u.deletedAt && ['administrador', 'admin', 'soporte'].includes(normalizeRole(u.role)) && u.active !== false);
    if (fromState.length) return fromState;
  }
  if (Array.isArray(window.netopsSupportUsers) && window.netopsSupportUsers.length) {
    return window.netopsSupportUsers;
  }
  try {
    const cached = JSON.parse(localStorage.getItem('netops_cached_support_users') || '[]');
    if (Array.isArray(cached) && cached.length) {
      window.netopsSupportUsers = cached;
      return cached;
    }
  } catch (e) { }
  if (Array.isArray(state.users)) {
    const fromState = state.users.filter(u => ['administrador', 'admin', 'soporte'].includes(String(u.role).toLowerCase()) && u.active !== false);
    if (fromState.length) return fromState;
  }
  return [];
}

function getAvailableAttentionUsers() {
  if (Array.isArray(state?.users) && state.users.length) {
    const fromState = state.users.filter(u => !u.deletedAt && ['administrador', 'admin', 'atencion_clientes', 'atencion'].includes(normalizeRole(u.role)) && u.active !== false);
    if (fromState.length) return fromState;
  }
  if (Array.isArray(window.netopsAttentionUsers) && window.netopsAttentionUsers.length) {
    return window.netopsAttentionUsers;
  }
  try {
    const cached = JSON.parse(localStorage.getItem('netops_cached_attention_users') || '[]');
    if (Array.isArray(cached) && cached.length) {
      window.netopsAttentionUsers = cached;
      return cached;
    }
  } catch (e) { }
  if (Array.isArray(state.users)) {
    const fromState = state.users.filter(u => ['administrador', 'admin', 'atencion_clientes', 'atencion'].includes(String(u.role).toLowerCase()) && u.active !== false);
    if (fromState.length) return fromState;
  }
  return [];
}

async function renderWOAssignedUserOptions(selectedIds = '') {
  const container = document.getElementById('wo-assign-users-grid');
  const allBtn = document.getElementById('wo-assign-all-btn');
  const allBtnText = document.getElementById('wo-assign-all-text');
  const assignLabel = document.getElementById('wo-assign-label');
  const hiddenIdInput = document.getElementById('wo-assigned-user');
  const hiddenNamesInput = document.getElementById('wo-assigned-names');
  if (!container) return;

  const targetRole = getActiveNetworkTargetRole();
  const targetIsAttention = targetRole === 'atencion_clientes';

  let candidates = targetIsAttention ? getAvailableAttentionUsers() : getAvailableSupportUsers();
  if (!candidates.length && typeof fetchDataPage === 'function') {
    try {
      const res = await fetchDataPage('operations', { windowed: '1', limit: 1 });
      if (Array.isArray(res?.supportUsers)) {
        window.netopsSupportUsers = res.supportUsers;
        try { localStorage.setItem('netops_cached_support_users', JSON.stringify(res.supportUsers)); } catch (e) { }
      }
      if (Array.isArray(res?.attentionUsers)) {
        window.netopsAttentionUsers = res.attentionUsers;
        try { localStorage.setItem('netops_cached_attention_users', JSON.stringify(res.attentionUsers)); } catch (e) { }
      }
      candidates = targetIsAttention ? getAvailableAttentionUsers() : getAvailableSupportUsers();
    } catch (e) { }
  }

  currentWOCandidates = candidates;

  if (assignLabel) {
    assignLabel.textContent = targetIsAttention ? 'Asignación a Atención a clientes' : 'Asignación a Soporte técnico';
  }
  if (allBtnText) {
    allBtnText.textContent = targetIsAttention ? 'Todo el equipo de Atención a clientes' : 'Todo el equipo de Soporte técnico';
  }

  currentWOSelectedUserIds.clear();
  if (selectedIds) {
    const list = Array.isArray(selectedIds)
      ? selectedIds
      : String(selectedIds).split(',').map(s => s.trim()).filter(Boolean);
    list.forEach(id => {
      const cand = candidates.find(c => String(c.id).toLowerCase() === id.toLowerCase() || String(c.username || '').toLowerCase() === id.toLowerCase());
      if (cand) currentWOSelectedUserIds.add(cand.id);
      else if (id) currentWOSelectedUserIds.add(id);
    });
  }

  updateWOAssignUI();
}

function updateWOAssignUI() {
  const container = document.getElementById('wo-assign-users-grid');
  const allBtn = document.getElementById('wo-assign-all-btn');
  const hiddenIdInput = document.getElementById('wo-assigned-user');
  const hiddenNamesInput = document.getElementById('wo-assigned-names');
  if (!container) return;

  const isAll = currentWOSelectedUserIds.size === 0;
  if (allBtn) {
    allBtn.classList.toggle('is-active', isAll);
  }

  let html = '';
  currentWOCandidates.forEach(u => {
    const uid = String(u.id || '').trim();
    const uname = String(u.name || u.username || 'Usuario').trim();
    const isCandAdmin = ['administrador', 'admin'].includes(typeof normalizeRole === 'function' ? normalizeRole(u.role) : String(u.role || '').toLowerCase());
    const isSel = currentWOSelectedUserIds.has(uid);
    html += `
      <button type="button" class="wo-assign-user-pill ${isSel ? 'is-selected' : ''}" data-uid="${orderEscape(uid)}" onclick="toggleWOAssignUser('${orderEscape(uid)}')">
        <svg class="wo-assign-check" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>
        <span class="wo-assign-avatar" aria-hidden="true">👤</span>
        <span class="wo-assign-name">${orderEscape(uname)}${isCandAdmin ? ' <small style="opacity:.72;font-weight:800;font-size:10px;">(Admin)</small>' : ''}</span>
      </button>
    `;
  });

  if (!currentWOCandidates.length) {
    html = '<div style="font-size:12px;color:#94a3b8;font-style:italic;padding:4px;">No hay miembros registrados para este rol.</div>';
  }

  container.innerHTML = html;

  if (isAll) {
    if (hiddenIdInput) hiddenIdInput.value = '';
    if (hiddenNamesInput) hiddenNamesInput.value = '';
  } else {
    const selIds = Array.from(currentWOSelectedUserIds);
    const selNames = selIds.map(id => {
      const u = currentWOCandidates.find(c => c.id === id);
      return u ? (u.name || u.username) : id;
    });
    if (hiddenIdInput) hiddenIdInput.value = selIds.join(', ');
    if (hiddenNamesInput) hiddenNamesInput.value = selNames.join(', ');
  }
}

function toggleWOAssignAll() {
  currentWOSelectedUserIds.clear();
  updateWOAssignUI();
}

function toggleWOAssignUser(uid) {
  if (currentWOSelectedUserIds.has(uid)) {
    currentWOSelectedUserIds.delete(uid);
  } else {
    currentWOSelectedUserIds.add(uid);
  }
  updateWOAssignUI();
}

function getOrderCategory(order) {
  if (order?.category) return order.category;
  const text = normalizeName([order?.title, order?.description].filter(Boolean).join(' '));
  if (/nueva instalacion|instalacion nueva/.test(text)) return 'instalacion';
  if (/alinear|alineacion/.test(text)) return 'alineacion_antena';
  if (/desconect/.test(text)) return 'antena_desconectada';
  if (/quemad/.test(text)) return 'antena_quemada';
  if (/inalambr.*proposito|proposito.*inalambr/.test(text)) return 'antena_inalambrica_proposito';
  if (/inalambr/.test(text)) return 'antena_inalambrica';
  if (/reubica|cambio de lugar/.test(text)) return 'reubicacion_antena';
  return 'otro';
}

function initOrdenesPage() {
  if (!checkAuth()) return;
  initCommon();
  clearPendingOrderReviewDecision();
  if (!document.body.dataset.orderReviewUnloadBound) {
    document.body.dataset.orderReviewUnloadBound = '1';
    window.addEventListener('pagehide', recordUnconfirmedOrderReviewExit);
    document.addEventListener('keydown', event => {
      const reloadShortcut = event.key === 'F5' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r');
      if (reloadShortcut && pendingOrderReviewDecisionId) {
        event.preventDefault();
        pendingOrderReviewReload = true;
        showOrderReviewDecision(pendingOrderReviewDecisionId);
        return;
      }
      if (event.key === 'Escape' && !event.defaultPrevented) {
        const decisionModal = document.getElementById('order-chat-close-decision-mo');
        const reportModal = document.getElementById('order-tech-report-mo');
        const isDecisionOpen = decisionModal?.classList.contains('open');
        const isReportOpen = reportModal?.classList.contains('open');

        if (isDecisionOpen || isReportOpen) {
          const hasOtherOpenModal = Array.from(document.querySelectorAll('.mo.open')).some(el => el !== reportModal);
          const hasHigherModal = Array.from(document.querySelectorAll('.mo.open')).some(el => el !== reportModal && el !== decisionModal);
          if (hasHigherModal || (hasOtherOpenModal && !isDecisionOpen)) return; // Permitir que ventanas modales superiores cierren primero
          event.preventDefault();
          event.stopImmediatePropagation();
          closeOrderReportModalDirectly();
          return;
        }
      }
    });
    document.addEventListener('click', interceptOrderReviewNavigation, true);
  }
  const puebloField = document.getElementById('wo-node');
  const puebloLabel = puebloField?.closest('.fi')?.querySelector('label');
  if (puebloLabel) puebloLabel.textContent = 'Pueblo';
  const orderModalCopy = document.querySelector('#wo-mo .modal-head p');
  if (orderModalCopy) orderModalCopy.textContent = 'Orden: cliente, categoría, detalle específico, pueblo, zona, tipo y prioridad.';
  setupOrderControls();
  updateOrderDetailTabs();
  bindOrderConnectivityEvents();
  try {
    const rawCached = localStorage.getItem(orderPageCacheKey());
    if (rawCached) {
      const cached = JSON.parse(rawCached);
      if (cached && Array.isArray(cached.workOrders) && cached.workOrders.length > 0) {
        state.workOrders = cached.workOrders;
        if (Array.isArray(cached.nodes) && cached.nodes.length) state.nodes = cached.nodes;
        if (cached.pageMeta) {
          window.netopsPageMeta = window.netopsPageMeta || {};
          window.netopsPageMeta.operations = cached.pageMeta;
        }
      }
    }
  } catch (_) { }
  renderOrderFilterMenus();
  if (Array.isArray(state.workOrders) && state.workOrders.length > 0) {
    renderWOs();
  }
  if (typeof idbGetOfflineCache === 'function') {
    idbGetOfflineCache('__netops_chat_read_compact_v1').then(entry => {
      const data = entry?.data;
      if (!data || typeof data !== 'object') return;
      const mem = window._netOrderChatReadMem = window._netOrderChatReadMem || new Map();
      let updated = false;
      for (const [oid, val] of Object.entries(data)) {
        const rMs = Number(val?.r) || 0;
        const prev = mem.get(oid);
        if (!prev || rMs > (prev.readAtMs || 0)) {
          mem.set(oid, { readAtMs: rMs, seenIds: Array.isArray(val?.s) ? val.s : [] });
          updated = true;
        }
      }
      if (updated && Array.isArray(state.workOrders) && state.workOrders.length) renderWOs();
    }).catch(() => {});
  }
  loadDB({ showOverlay: false, preferCache: !requestedOrderCopyId }).then(() => {
    fillOrderSelects();
    renderOrderFilterMenus();
    renderWOs();
    const needsMeta = !window.netopsPageMeta?.operations || !Number.isFinite(Number(window.netopsPageMeta.operations.total));
    if (!Array.isArray(state.workOrders) || !state.workOrders.length || needsMeta) {
      return loadOrderPage({ silent: true });
    }
  }).catch(() => {
    return loadOrderPage({ silent: true });
  }).then(() => {
    const isReload = (() => {
      try {
        const navEntries = typeof performance !== 'undefined' && performance.getEntriesByType && performance.getEntriesByType('navigation');
        if (navEntries && navEntries[0]) return navEntries[0].type === 'reload';
        if (typeof performance !== 'undefined' && performance.navigation) return performance.navigation.type === 1;
      } catch (e) { }
      return false;
    })();

    const urlParams = new URLSearchParams(window.location.search);
    const notificationOrderId = urlParams.get('orderId') || urlParams.get('id');
    if (notificationOrderId) {
      try {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('orderId');
        cleanUrl.searchParams.delete('id');
        window.history.replaceState({}, '', cleanUrl);
      } catch (e) { }
      if (!isReload) {
        void openOrderTechnicianReport(notificationOrderId);
      }
    }
    if (requestedOrderCopyId) {
      const copyId = requestedOrderCopyId;
      requestedOrderCopyId = '';
      const url = new URL(window.location.href);
      url.searchParams.delete('copyOrderId');
      window.history.replaceState({}, '', url);
      void openWOCopy(copyId);
    }
  });
}

function bindOrderConnectivityEvents() {
  if (document.body.dataset.orderConnectivityBound) return;
  document.body.dataset.orderConnectivityBound = '1';

  window.addEventListener('online', () => {
    notify('Conexión a internet restablecida. Actualizando detalles...', 'ok');
    loadOrderPage();
  });

  const handleOrderWakeRefresh = () => {
    if (navigator.onLine && ((state.workOrders || []).length === 0 || !window.netopsCloudLoadOk)) {
      loadOrderPage();
    }
  };

  window.addEventListener('focus', handleOrderWakeRefresh);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) handleOrderWakeRefresh();
  });
}

function setupOrderControls() {
  renderActiveOrderFilters();
  renderOrderFilterMenus();
  if (!document.body.dataset.orderFilterCloseBound) {
    document.body.dataset.orderFilterCloseBound = '1';
    document.addEventListener('click', event => {
      if (!event.target.closest('.order-filter-menu-wrap')) closeOrderFilterMenus();
    });
  }
  const duplicateTownField = document.getElementById('wo-town')?.closest('.fi');
  if (duplicateTownField) duplicateTownField.remove();
  document.getElementById('wo-zone')?.closest('.fi')?.classList.add('wo-zone-field');
  const equipmentInput = document.getElementById('wo-equipment');
  if (equipmentInput) {
    equipmentInput.readOnly = true;
    equipmentInput.placeholder = 'Se asigna automáticamente al elegir un pueblo';
    equipmentInput.removeAttribute('oninput');
    equipmentInput.removeAttribute('onfocus');
    equipmentInput.removeAttribute('onblur');
  }
  const equipmentField = document.getElementById('wo-equipment-field') || document.getElementById('wo-equipment')?.closest('.fi');
  if (equipmentField) equipmentField.classList.add('wo-equipment-readonly');
  bindWOEvidenceEvents();
  syncWODetailKindField(document.getElementById('wo-detail-kind')?.value || activeOrderDetailKind);
  if (typeof applyRoleFormVisibility === 'function') applyRoleFormVisibility();
}

function bindWOEvidenceEvents() {
  const modal = document.getElementById('wo-mo');
  const zone = document.getElementById('wo-evidence-zone');
  if (modal && !modal.dataset.woPasteBound) {
    modal.dataset.woPasteBound = '1';
    modal.addEventListener('paste', event => {
      const files = Array.from(event.clipboardData?.items || [])
        .filter(item => item.kind === 'file' && /^image\//i.test(item.type))
        .map(item => item.getAsFile()).filter(Boolean);
      if (!files.length) return;
      event.preventDefault();
      void addWOEvidenceFiles(files);
    });
  }
  if (zone && !zone.dataset.dropBound) {
    zone.dataset.dropBound = '1';
    zone.addEventListener('dragover', event => { event.preventDefault(); zone.classList.add('is-dragging'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('is-dragging'));
    zone.addEventListener('drop', event => {
      event.preventDefault();
      zone.classList.remove('is-dragging');
      void addWOEvidenceFiles(event.dataTransfer?.files || []);
    });
  }
}

function compressWOEvidenceImage(file) {
  if (typeof optimizeImageForUpload === 'function') return optimizeImageForUpload(file);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const image = new Image();
      image.onerror = reject;
      image.onload = () => {
        const maxSize = 1600;
        const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', .78));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function addWOEvidenceFiles(fileList) {
  const files = Array.from(fileList || []).filter(file => /^image\//i.test(file.type));
  const available = Math.max(0, 6 - woEvidencePhotos.length);
  if (!available) return notify('Puedes agregar máximo 6 evidencias.', 'err');
  for (const file of files.slice(0, available)) {
    try { woEvidencePhotos.push(await compressWOEvidenceImage(file)); }
    catch { notify('No se pudo leer una de las evidencias.', 'err'); }
  }
  if (files.length > available) notify('Sólo se conservaron las primeras 6 evidencias.', 'warn');
  renderWOEvidencePhotos();
}

function renderWOEvidencePhotos() {
  const preview = document.getElementById('wo-evidence-preview');
  if (!preview) return;
  preview.innerHTML = woEvidencePhotos.length
    ? woEvidencePhotos.map((photo, index) => `<div><img src="${orderEscape(photo)}" alt="Evidencia ${index + 1}"><button type="button" onclick="removeWOEvidencePhoto(${index})" aria-label="Quitar evidencia">×</button></div>`).join('')
    : '<p>Sin evidencias adjuntas.</p>';
}

function removeWOEvidencePhoto(index) {
  woEvidencePhotos.splice(index, 1);
  renderWOEvidencePhotos();
}

function updateOrderDetailTabs() {
  if (typeof updateResidentialWorkspace === 'function') updateResidentialWorkspace();
  if (typeof window !== 'undefined') {
    window.activeOrderDetailKind = activeOrderDetailKind;
  }
  if (document.body) {
    document.body.dataset.detailKind = activeOrderDetailKind;
  }
  const labels = { network: 'Detalles de red', physical: 'Detalles físicos de antena', residential: 'Residenciales' };
  ['network', 'physical', 'residential'].forEach(kind => {
    const tab = document.getElementById(`order-tab-${kind}`);
    const active = kind === activeOrderDetailKind;
    tab?.classList.toggle('is-active', active);
    tab?.setAttribute('aria-selected', String(active));
  });
  const heroTitle = document.getElementById('orders-hero-title');
  const heroSub = document.getElementById('orders-hero-subtitle');
  if (activeOrderDetailKind === 'residential') {
    document.title = 'WiFiMex · Instalaciones residenciales';
    if (heroTitle) heroTitle.textContent = 'Residenciales';
    if (heroSub) heroSub.textContent = 'Nuevas instalaciones, atención de detalles y servicios instalados.';
  } else if (activeOrderDetailKind === 'physical') {
    document.title = 'WiFiMex · Detalles físicos';
    if (heroTitle) heroTitle.textContent = 'Detalles físicos';
    if (heroSub) heroSub.textContent = 'Consulta y seguimiento de detalles físicos en campo.';
  } else {
    document.title = 'WiFiMex · Detalles de red';
    if (heroTitle) heroTitle.textContent = 'Detalles de red';
    if (heroSub) heroSub.textContent = 'Administra, prioriza y atiende los reportes y requerimientos de red.';
  }
  const newButton = document.querySelector('.order-new-button');
  if (newButton && activeOrderDetailKind !== 'residential') newButton.textContent = '+ Nuevo detalle';
  if (newButton) newButton.setAttribute('aria-label', `Nuevo ${labels[activeOrderDetailKind].toLowerCase().replace(/s$/, '')}`);
  if (typeof updateOrderFiltersForDetailKind === 'function') updateOrderFiltersForDetailKind();
  if (typeof updateActiveNavLink === 'function') updateActiveNavLink();
}

function selectOrderDetailKind(kind, force = false) {
  const next = ['physical', 'residential'].includes(kind) ? kind : 'network';
  const hasOrders = Array.isArray(state.workOrders) && state.workOrders.length > 0;
  if (!force && hasOrders && next === activeOrderDetailKind) return;
  if (force && currentOrderReportId && typeof closeOrderReportModalDirectly === 'function') {
    closeOrderReportModalDirectly();
  }
  activeOrderDetailKind = next;
  if (typeof window !== 'undefined') {
    window.activeOrderDetailKind = activeOrderDetailKind;
  }
  if (_currentlyLoadedNotificationOrder && getOrderDetailKind(_currentlyLoadedNotificationOrder) !== next) {
    _currentlyLoadedNotificationOrder = null;
  }
  if (next !== 'network') {
    filterOnlyMyAssignments = false;
  }
  orderCurrentPage = 1;
  activeOrderFilters.category.clear();
  activeOrderFilters.status.clear();
  const sortReset = document.getElementById('wo-sort');
  if (sortReset) sortReset.value = 'priority';
  closeOrderFilterMenus();
  updateOrderDetailTabs();
  updateOrderFiltersForDetailKind();
  renderActiveOrderFilters();
  renderOrderFilterMenus();
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('detailKind', next);
    if (next !== 'residential') url.searchParams.delete('residentialView');
    window.history.replaceState({}, '', url);
  } catch (e) { }
  try {
    const rawCached = typeof localStorage !== 'undefined' ? localStorage.getItem(orderPageCacheKey(next)) : null;
    if (rawCached) {
      const cached = JSON.parse(rawCached);
      if (cached && Array.isArray(cached.workOrders)) {
        state.workOrders = cached.workOrders;
        if (cached.pageMeta) {
          window.netopsPageMeta = window.netopsPageMeta || {};
          window.netopsPageMeta.operations = cached.pageMeta;
        }
      }
    }
  } catch (e) { }
  if (typeof renderWOs === 'function') renderWOs();
  void loadOrderPage({ scroll: true });
}

function clearOrderFilters() {
  const search = document.getElementById('wo-search');
  if (search) search.value = '';
  Object.values(activeOrderFilters).forEach(values => values.clear());
  filterOnlyMyAssignments = false;
  filterOnlyPendingCounterparty = false;
  const btnMy = document.getElementById('wo-filter-my-assignments');
  if (btnMy) btnMy.classList.remove('is-active');
  const sort = document.getElementById('wo-sort');
  if (sort) sort.value = 'priority';
  orderCurrentPage = 1;
  renderActiveOrderFilters();
  renderOrderFilterMenus();
  void loadOrderPage();
}

function toggleOnlyMyAssignments(forceVal) {
  if (activeOrderDetailKind !== 'network') {
    filterOnlyMyAssignments = false;
    return;
  }
  filterOnlyMyAssignments = typeof forceVal === 'boolean' ? forceVal : !filterOnlyMyAssignments;
  const btn = document.getElementById('wo-filter-my-assignments');
  if (btn) btn.classList.toggle('is-active', filterOnlyMyAssignments);
  orderCurrentPage = 1;
  renderActiveOrderFilters();
  void loadOrderPage();
}

function toggleOnlyPendingCounterparty(forceVal) {
  filterOnlyPendingCounterparty = false;
}

function updateOrderFiltersForDetailKind() {
  const isNetwork = activeOrderDetailKind === 'network';
  if (!isNetwork) {
    filterOnlyMyAssignments = false;
  }
  const wrapStatus = document.getElementById('order-filter-wrap-status');
  const wrapType = document.getElementById('order-filter-wrap-type');
  const wrapDate = document.getElementById('order-filter-wrap-date');
  const wrapAssignee = document.getElementById('order-filter-wrap-assignee');
  const btnMyAssignments = document.getElementById('wo-filter-my-assignments');
  const btnAdminStats = document.getElementById('wo-admin-stats-btn');
  const isAdmin = typeof userHasRole === 'function' && userHasRole('administrador', 'admin');
  const isSupportOrAttention = typeof userHasRole === 'function' && (userHasRole('soporte') || userHasRole('atencion_clientes') || isAdmin);

  if (wrapStatus) wrapStatus.style.display = '';
  if (wrapType) wrapType.style.display = isNetwork ? 'none' : '';
  if (wrapDate) wrapDate.style.display = isNetwork ? '' : 'none';
  if (wrapAssignee) wrapAssignee.style.display = isNetwork ? '' : 'none';
  if (btnMyAssignments) {
    btnMyAssignments.style.display = isNetwork ? '' : 'none';
    btnMyAssignments.classList.toggle('is-active', isNetwork && filterOnlyMyAssignments);
  }
  if (btnAdminStats) btnAdminStats.style.display = (isAdmin && isNetwork) ? 'inline-flex' : 'none';

  const myPendingCard = document.getElementById('wo-stat-my-pending-card');
  const myDoneCard = document.getElementById('wo-stat-my-done-card');
  if (myPendingCard) myPendingCard.style.display = (isNetwork && isSupportOrAttention) ? '' : 'none';
  if (myDoneCard) myDoneCard.style.display = (isNetwork && isSupportOrAttention) ? '' : 'none';

  // Ocultar guías de flujo y colores en detalles físicos (son exclusivas de la coordinación de red)
  const guidesGroup = document.querySelector('.order-subtle-guides-group');
  if (guidesGroup) guidesGroup.style.display = isNetwork ? '' : 'none';
}

function getOrderFilterOptions(kind) {
  if (kind === 'type' && activeOrderDetailKind === 'residential') {
    return [
      ['instalacion_1500', 'Instalación $1,500'],
      ['instalacion_2500', 'Instalación $2,500'],
      ['instalacion_otro', 'Otro monto / N/A']
    ];
  }
  if (kind === 'category') {
    if (activeOrderDetailKind === 'residential' && typeof residentialView !== 'undefined' && residentialView === 'details') {
      return [...ORDER_CATEGORIES_BY_KIND.residential, ['detalle_modem_red', 'Detalle de módem (Red)']];
    }
    return orderCategoriesForKind(activeOrderDetailKind);
  }
  if (kind === 'date') {
    return [
      ['today', 'Hoy'],
      ['yesterday', 'Ayer'],
      ['last7', 'Últimos 7 días'],
      ['last30', 'Últimos 30 días'],
      ['this_month', 'Este mes']
    ];
  }
  if (kind === 'assignee') {
    const opts = [['unassigned', 'Sin asignar (Todo el equipo)']];
    const allowedRoles = new Set(['administrador', 'admin', 'soporte', 'atencion_clientes', 'atencion']);
    const isAllowedUserRole = r => allowedRoles.has(typeof normalizeRole === 'function' ? normalizeRole(r) : String(r || '').toLowerCase());
    const pool = [...getAvailableSupportUsers(), ...getAvailableAttentionUsers()];
    const seen = new Set(['unassigned']);
    pool.forEach(user => {
      const id = String(user.id || '').trim();
      if (id && !seen.has(id)) {
        seen.add(id);
        opts.push([id, user.name || user.username || 'Usuario']);
      }
    });
    (state.workOrders || []).forEach(order => {
      if (order.assignedUserId && !seen.has(order.assignedUserId)) {
        const matchingUser = (state.users || []).find(u => String(u.id || '').trim() === String(order.assignedUserId).trim());
        if (!matchingUser || isAllowedUserRole(matchingUser.role)) {
          seen.add(order.assignedUserId);
          opts.push([order.assignedUserId, order.assignedUserName || order.assignedUserId]);
        }
      }
    });
    return opts;
  }
  if (kind === 'status') {
    if (activeOrderDetailKind === 'network') {
      return [
        ['pendiente', 'Pendiente'],
        ['en_revision', 'En atención'],
        ['resuelto_soporte', 'Resuelto'],
        ['devuelto_soporte', 'Devuelto'],
        ['no_realizable', 'No realizable'],
        ['completada', 'Concluido']
      ];
    }
    if (activeOrderDetailKind === 'residential' && typeof residentialView !== 'undefined' && residentialView === 'details') {
      return [
        ['pendiente', 'Pendiente'],
        ['en_revision', 'En atención'],
        ['resuelto_soporte', 'Resuelto'],
        ['devuelto_soporte', 'Devuelto'],
        ['no_realizable', 'No realizable'],
        ['completada', 'Completado / Concluido']
      ];
    }
    return [
      ['pendiente', 'Registro activo'],
      ['completada', 'Completado']
    ];
  }
  if (kind === 'zone') return (REGS || []).map(region => [region.id, region.n]);
  if (kind === 'creator') {
    const allowedRoles = new Set(['administrador', 'admin', 'soporte', 'atencion_clientes', 'atencion']);
    const isAllowedUserRole = r => allowedRoles.has(typeof normalizeRole === 'function' ? normalizeRole(r) : String(r || '').toLowerCase());
    const remoteCreators = window.netopsPageMeta?.operations?.creators;
    if (Array.isArray(remoteCreators) && remoteCreators.length) {
      return remoteCreators
        .filter(user => {
          if (!user) return false;
          const matchingUser = (state.users || []).find(u => String(u.id || '').trim() === String(user.id || '').trim() || String(u.username || '').trim().toLowerCase() === String(user.username || '').trim().toLowerCase());
          return !matchingUser || isAllowedUserRole(matchingUser.role);
        })
        .map(user => [user.id, user.name]);
    }
    return [...new Map((state.workOrders || [])
      .filter(order => {
        const creatorId = order.createdById || order.createdBy;
        const creatorName = order.createdByName || order.createdByUsername;
        if (!creatorId && !creatorName) return false;
        const matchingUser = (state.users || []).find(u =>
          (creatorId && String(u.id || '').trim() === String(creatorId).trim()) ||
          (creatorName && (String(u.name || '').trim().toLowerCase() === String(creatorName).trim().toLowerCase() || String(u.username || '').trim().toLowerCase() === String(creatorName).trim().toLowerCase()))
        );
        return !matchingUser || isAllowedUserRole(matchingUser.role);
      })
      .map(order => [order.createdById || order.createdByName, order.createdByName || order.createdByUsername || 'Usuario']))
      .entries()].sort((a, b) => a[1].localeCompare(b[1], 'es'));
  }
  return ORDER_FILTER_META[kind]?.options || [];
}

function getStatusFilterDotClass(statusValue) {
  const s = String(statusValue || '').toLowerCase();
  if (s === 'pendiente') return 'is-pending';
  if (s === 'en_revision') return 'is-reviewing';
  if (s === 'resuelto_soporte') return 'is-resolving';
  if (s === 'devuelto_soporte') return 'is-returned';
  if (s === 'no_realizado' || s === 'no_realizable') return 'is-unresolvable';
  if (s === 'completada') return 'is-done';
  if (s === 'revisado') return 'is-reviewed';
  return 'is-pending';
}

function sortOrdersByStatusFromFilter(event) {
  event?.stopPropagation();
  const sortSelect = document.getElementById('wo-sort');
  if (sortSelect) {
    sortSelect.value = 'status';
    closeOrderFilterMenus();
    resetOrderPagination();
  }
}

function renderOrderFilterMenus() {
  const currentSort = document.getElementById('wo-sort')?.value || 'priority';
  document.querySelectorAll('[data-order-filter-menu]').forEach(menu => {
    const kind = menu.dataset.orderFilterMenu;
    const options = getOrderFilterOptions(kind);
    const statusSortHeader = kind === 'status'
      ? `<button type="button" class="order-filter-option order-filter-sort-shortcut ${currentSort === 'status' ? 'is-selected' : ''}" onclick="sortOrdersByStatusFromFilter(event)"><span class="order-filter-check">${currentSort === 'status' ? '✓' : '⇅'}</span><span>Ordenar tabla por estado</span></button><div class="order-filter-menu-divider"></div>`
      : '';
    let customDateFooter = '';
    if (kind === 'date') {
      let currentFrom = '';
      let currentTo = '';
      const rangeEntry = [...(activeOrderFilters.date || [])].find(v => v.startsWith('range:') || v.includes('_'));
      if (rangeEntry) {
        const parts = rangeEntry.replace('range:', '').split('_');
        currentFrom = parts[0] || '';
        currentTo = parts[1] || '';
      }
      customDateFooter = `
        <div class="order-filter-menu-divider"></div>
        <div class="order-date-picker-box" onclick="event.stopPropagation()">
          <span class="order-date-picker-title"><svg style="width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:2.2;vertical-align:-1px;margin-right:4px;" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>Rango con calendario</span>
          <div class="order-date-picker-fields">
            <label class="order-date-picker-label">
              <span>Desde:</span>
              <input type="date" id="wo-date-from" class="order-date-picker-input" value="${orderEscape(currentFrom)}">
            </label>
            <label class="order-date-picker-label">
              <span>Hasta:</span>
              <input type="date" id="wo-date-to" class="order-date-picker-input" value="${orderEscape(currentTo)}">
            </label>
          </div>
          <div class="order-date-picker-actions">
            <button type="button" class="btn bc order-date-picker-apply" onclick="applyCustomDateRange(event)">Aplicar rango</button>
            ${rangeEntry ? `<button type="button" class="btn bgh order-date-picker-clear" onclick="clearCustomDateRange(event)">Limpiar</button>` : ''}
          </div>
        </div>
      `;
    }
    menu.innerHTML = options.length ? statusSortHeader + options.map(([value, label]) => {
      const selected = activeOrderFilters[kind]?.has(String(value));
      const safeValue = encodeURIComponent(value).replace(/'/g, '%27');
      const dotHtml = kind === 'status'
        ? `<span class="order-filter-status-dot ${getStatusFilterDotClass(value)}" aria-hidden="true"></span>`
        : '';
      return `<button type="button" class="order-filter-option ${selected ? 'is-selected' : ''}" onclick="toggleOrderFilterOption('${kind}','${safeValue}',event)"><span class="order-filter-check">${selected ? '✓' : ''}</span>${dotHtml}<span>${orderEscape(label)}</span></button>`;
    }).join('') + customDateFooter : '<span class="order-filter-menu-empty">Sin opciones disponibles</span>' + customDateFooter;
  });
  updateOrderFilterButtons();
}

function applyCustomDateRange(event) {
  event?.stopPropagation();
  const fromEl = document.getElementById('wo-date-from');
  const toEl = document.getElementById('wo-date-to');
  const fromVal = fromEl?.value || '';
  const toVal = toEl?.value || '';
  if (!fromVal && !toVal) {
    if (typeof notify === 'function') notify('Selecciona al menos una fecha para el rango.', 'warn');
    return;
  }
  if (!activeOrderFilters.date) activeOrderFilters.date = new Set();
  activeOrderFilters.date.clear();
  activeOrderFilters.date.add(`range:${fromVal}_${toVal}`);
  orderCurrentPage = 1;
  renderActiveOrderFilters();
  renderOrderFilterMenus();
  closeOrderFilterMenus();
  void loadOrderPage();
}

function clearCustomDateRange(event) {
  event?.stopPropagation();
  if (activeOrderFilters.date) {
    [...activeOrderFilters.date].forEach(val => {
      if (val.startsWith('range:') || val.includes('_')) {
        activeOrderFilters.date.delete(val);
      }
    });
  }
  orderCurrentPage = 1;
  renderActiveOrderFilters();
  renderOrderFilterMenus();
  closeOrderFilterMenus();
  void loadOrderPage();
}

function toggleOrderFilterMenu(kind, button, event) {
  event?.stopPropagation();
  const menu = button?.parentElement?.querySelector(`[data-order-filter-menu="${kind}"]`);
  if (!menu) return;
  const willOpen = !menu.classList.contains('is-open');
  closeOrderFilterMenus();
  if (willOpen) {
    renderOrderFilterMenus();
    menu.classList.add('is-open');
    button.setAttribute('aria-expanded', 'true');
  }
}

function closeOrderFilterMenus() {
  document.querySelectorAll('.order-filter-menu.is-open').forEach(menu => menu.classList.remove('is-open'));
  document.querySelectorAll('[data-order-filter-kind]').forEach(button => button.setAttribute('aria-expanded', 'false'));
}

function toggleOrderFilterOption(kind, encodedValue, event) {
  event?.stopPropagation();
  const value = decodeURIComponent(encodedValue);
  const values = activeOrderFilters[kind];
  if (!values) return;
  values.has(value) ? values.delete(value) : values.add(value);
  orderCurrentPage = 1;
  renderActiveOrderFilters();
  renderOrderFilterMenus();
  document.querySelector(`[data-order-filter-menu="${kind}"]`)?.classList.add('is-open');
  document.querySelector(`[data-order-filter-kind="${kind}"]`)?.setAttribute('aria-expanded', 'true');
  void loadOrderPage();
}

function updateOrderFilterButtons() {
  document.querySelectorAll('[data-order-filter-kind]').forEach(button => {
    const kind = button.dataset.orderFilterKind;
    const count = activeOrderFilters[kind]?.size || 0;
    const baseLabel = ORDER_FILTER_META[kind]?.label || (kind === 'zone' ? 'Zona' : (kind === 'assignee' ? 'Asignación' : (kind === 'date' ? 'Fecha' : 'Creado por')));
    const label = button.querySelector('span');
    if (label) label.textContent = count ? `${baseLabel} · ${count}` : baseLabel;
    button.classList.toggle('is-active', count > 0);
  });
}

function removeOrderFilter(kind, encodedValue) {
  const value = decodeURIComponent(encodedValue);
  activeOrderFilters[kind]?.delete(value);
  orderCurrentPage = 1;
  renderActiveOrderFilters();
  renderOrderFilterMenus();
  void loadOrderPage();
}

function getOrderFilterOptionLabel(kind, value) {
  if (kind === 'date') {
    if (value.startsWith('range:') || value.includes('_')) {
      const parts = value.replace('range:', '').split('_');
      if (parts[0] && parts[1]) return `${parts[0]} al ${parts[1]}`;
      if (parts[0]) return `Desde ${parts[0]}`;
      if (parts[1]) return `Hasta ${parts[1]}`;
    }
  }
  return getOrderFilterOptions(kind).find(([id]) => String(id) === String(value))?.[1] || value;
}

function resetOrderPagination() {
  orderCurrentPage = 1;
  void loadOrderPage();
}

function changeOrderPage(nextPage) {
  const page = Number(nextPage);
  if (!Number.isFinite(page) || page < 1) return;
  orderCurrentPage = page;
  window._orderForceScrollTop = true;
  if (typeof loadOrderPage === 'function' && !filterOnlyMyAssignments) {
    void loadOrderPage({ scroll: true });
  } else {
    renderWOs();
    const currentTableWrap = document.querySelector('.orders-table-card .table-wrap');
    if (currentTableWrap) currentTableWrap.scrollTop = 0;
  }
}

function changeOrderPageSize(value) {
  if (value === 'all') {
    orderRowsPerPage = 'all';
  } else {
    const size = Number(value);
    orderRowsPerPage = [5, 10, 15, 20, 25, 50, 100].includes(size) ? size : 15;
  }
  orderCurrentPage = 1;
  if (typeof loadOrderPage === 'function') {
    void loadOrderPage();
  } else {
    renderWOs();
  }
}

function renderActiveOrderFilters() {
  const wrap = document.getElementById('wo-active-filters');
  if (!wrap) return;
  const row = document.getElementById('wo-active-filter-row');
  const chips = Object.entries(activeOrderFilters).flatMap(([kind, values]) => [...values].map(value => {
    const groupLabel = ORDER_FILTER_META[kind]?.label || (kind === 'zone' ? 'Zona' : (kind === 'assignee' ? 'Asignación' : (kind === 'date' ? 'Fecha' : 'Creado por')));
    const valueLabel = getOrderFilterOptionLabel(kind, value);
    const safeValue = encodeURIComponent(value).replace(/'/g, '%27');
    return `<button type="button" class="order-filter-chip" onclick="removeOrderFilter('${kind}','${safeValue}')"><span>${orderEscape(groupLabel)}: <strong>${orderEscape(valueLabel)}</strong></span><b aria-hidden="true">×</b></button>`;
  }));
  if (filterOnlyMyAssignments && activeOrderDetailKind === 'network') {
    chips.unshift(`<button type="button" class="order-filter-chip is-my-assignment-chip" onclick="toggleOnlyMyAssignments(false)"><span><strong>★ Mis detalles</strong></span><b aria-hidden="true">×</b></button>`);
  }
  wrap.innerHTML = chips.join('');
  row?.classList.toggle('is-empty', !chips.length);
  updateOrderFilterButtons();
}

function fillOrderSelects() {
  const zone = document.getElementById('wo-zone');
  if (zone) zone.innerHTML = '<option value="">-- Selecciona zona --</option>' + REGS.map(r => `<option value="${r.id}">${r.n}</option>`).join('');
  renderOrderFilterMenus();
  renderNodeOptions();
}


function renderNodeOptions() {
  // Ahora usamos un autocomplete propio para que el usuario pueda escribir libremente.
  const menu = document.getElementById('wo-node-suggestions');
  if (menu) menu.innerHTML = '';
  const eqMenu = document.getElementById('wo-equipment-suggestions');
  if (eqMenu) eqMenu.innerHTML = '';
}

function getMatchingNodesForInput(limit = 8) {
  const q = normalizeName(document.getElementById('wo-node')?.value || '');
  if (!q) return [];
  return (state.nodes || [])
    .filter(n => !n.deletedAt)
    .filter(n => [getNodeLabel(n), n.nodeCode, n.town, getZoneLabel(n.zone), n.notes]
      .some(val => normalizeName(val).includes(q)))
    .slice(0, limit);
}

function getSelectedNodeByHiddenId() {
  const id = document.getElementById('wo-node-id')?.value || '';
  if (!id) return null;
  return (state.nodes || []).find(n => !n.deletedAt && n.id === id) || null;
}

function findNodeFromInput() {
  const selected = getSelectedNodeByHiddenId();
  if (selected) return selected;
  const q = normalizeName(document.getElementById('wo-node')?.value || '');
  if (!q) return null;
  // Solo tomar coincidencia exacta. Ya no auto-asignamos por texto parcial.
  return (state.nodes || []).find(n => !n.deletedAt && (
    normalizeName(getNodeLabel(n)) === q ||
    normalizeName(n.nodeCode) === q ||
    normalizeName(n.town) === q
  )) || null;
}

async function renderWONodeSuggestions() {
  const input = document.getElementById('wo-node');
  const hidden = document.getElementById('wo-node-id');
  const menu = document.getElementById('wo-node-suggestions');
  if (!input || !menu) return;

  const selected = getSelectedNodeByHiddenId();
  if (selected && normalizeName(input.value) !== normalizeName(getNodeLabel(selected))) {
    hidden.value = '';
  }
  if (input.dataset.newNodeName && normalizeName(input.dataset.newNodeName) !== normalizeName(input.value)) {
    delete input.dataset.newNodeName;
    input.classList.remove('wo-new-node-selected');
    const saveButton = document.querySelector('#wo-mo .card-actions .bc');
    if (saveButton) saveButton.textContent = 'Guardar detalle';
  }

  const rawQuery = input.value.trim();
  if (!rawQuery) {
    menu.classList.remove('open');
    menu.innerHTML = '';
    return;
  }

  const sequence = ++orderNodeLookupSequence;
  await new Promise(resolve => setTimeout(resolve, 150));
  if (sequence !== orderNodeLookupSequence) return;
  try {
    const data = await fetchDataPage('nodes', { q: rawQuery, limit: 8, offset: 0 });
    if (sequence !== orderNodeLookupSequence) return;
    mergeOrderLookupRecords('nodes', data.nodes);
  } catch (error) {
    if (sequence === orderNodeLookupSequence) console.warn('No se pudo buscar pueblos', error);
  }
  const matches = getMatchingNodesForInput();
  const exactMatch = matches.some(node => [getNodeLabel(node), node.nodeCode, node.town].some(value => normalizeName(value) === normalizeName(rawQuery)));
  menu.innerHTML = matches.map(n => `
    <button type="button" onmousedown="chooseWONode('${n.id}')">
      <strong>${orderEscape(getNodeLabel(n))}</strong>
      <small>${orderEscape(getZoneLabel(n.zone))}${n.town ? ' · ' + orderEscape(n.town) : ''}</small>
    </button>`).join('') + (!exactMatch ? `<button type="button" class="wo-add-node-option" onmousedown="chooseNewWONode()"><strong>＋ Agregar pueblo “${orderEscape(rawQuery)}”</strong><small>Abrir formulario completo de pueblo</small></button>` : '');
  menu.classList.add('open');
}

function hideWONodeSuggestionsSoon() {
  setTimeout(() => {
    const menu = document.getElementById('wo-node-suggestions');
    if (menu) menu.classList.remove('open');
  }, 180);
}

async function chooseWONode(id) {
  const n = (state.nodes || []).find(node => !node.deletedAt && node.id === id);
  if (!n) return;
  document.getElementById('wo-node-id').value = n.id;
  document.getElementById('wo-node').value = getNodeLabel(n);
  delete document.getElementById('wo-node').dataset.newNodeName;
  document.getElementById('wo-node').classList.remove('wo-new-node-selected');
  const saveButton = document.querySelector('#wo-mo .card-actions .bc');
  if (saveButton && (!document.getElementById('wo-detail-kind') || document.getElementById('wo-detail-kind').value !== 'network')) {
    saveButton.textContent = 'Guardar detalle';
  }
  if (document.getElementById('wo-zone')) document.getElementById('wo-zone').value = n.zone || '';
  // Importante: en órdenes por nodo NO se autollenan coordenadas del nodo.
  // La ubicación de la tabla debe ser solo la que el usuario capture en "Ubicación".
  const isNetwork = (document.getElementById('wo-detail-kind')?.value || activeOrderDetailKind) === 'network';
  if (!isNetwork) {
    if (document.getElementById('wo-equipment-id')) document.getElementById('wo-equipment-id').value = '';
    if (document.getElementById('wo-equipment')) document.getElementById('wo-equipment').value = 'Consultando antenas vinculadas...';
    try {
      const data = await fetchDataPage('equipment', { nodeIds: n.id, paged: '1', windowed: '1', limit: 100, offset: 0 });
      mergeOrderLookupRecords('equipment', data.equipment);
    } catch (error) {
      console.warn('No se pudieron consultar las antenas del pueblo', error);
    }
    const linked = getNodeLinkedEquipment(n.id);
    if (document.getElementById('wo-equipment')) {
      document.getElementById('wo-equipment').value = linked.length
        ? linked.map(item => item.name || item.ip || 'Antena').join(', ')
        : 'Sin antena vinculada';
    }
    if (linked.length === 1 && document.getElementById('wo-equipment-id')) {
      document.getElementById('wo-equipment-id').value = linked[0].id;
    }
  } else {
    if (document.getElementById('wo-equipment-id')) document.getElementById('wo-equipment-id').value = '';
    if (document.getElementById('wo-equipment')) document.getElementById('wo-equipment').value = '';
  }
  const menu = document.getElementById('wo-node-suggestions');
  if (menu) menu.classList.remove('open');
  updateWORelationInfo();
}

function chooseNewWONode() {
  const input = document.getElementById('wo-node');
  const name = input?.value.trim() || '';
  if (!input || !name) return;
  document.getElementById('wo-node-suggestions')?.classList.remove('open');
  openWOQuickNodeModal(name);
}

function ensureWOQuickNodeModal() {
  if (document.getElementById('wo-quick-node-mo')) return;
  const modal = document.createElement('div');
  modal.className = 'mo';
  modal.id = 'wo-quick-node-mo';
  modal.innerHTML = `
    <div class="md town-create-modal">
      <div class="modal-head"><div><h2>Agregar pueblo</h2><p>Registra el pueblo y su ubicación igual que en la sección Pueblos.</p></div><button class="btn bgh" type="button" onclick="CM('wo-quick-node-mo')">Cerrar</button></div>
      <div class="modal-grid"><div class="fi"><label>Clave del pueblo</label><input id="wo-qnode-code" placeholder="R114" style="text-transform:uppercase" oninput="this.value=this.value.toLocaleUpperCase('es-MX');renderWOQuickNodeWarnings()"></div><div class="fi"><label>Pueblo / colonia</label><input id="wo-qnode-town" placeholder="BARRIO GUADALUPE" style="text-transform:uppercase" oninput="this.value=this.value.toLocaleUpperCase('es-MX');renderWOQuickNodeWarnings()"></div></div>
      <div id="wo-qnode-warnings" class="node-warnings"></div>
      <div class="modal-grid"><div class="fi"><label>Zona</label><select id="wo-qnode-zone"></select></div><div class="fi"><label>Estado</label><select id="wo-qnode-status"><option value="activo">Activo</option><option value="inactivo">Inactivo</option></select></div></div>
      <div class="fi town-location-field"><label>Ubicación</label><input id="wo-qnode-location" class="mono" placeholder="17.000000, -99.000000 o pega un enlace de Google Maps"><small>Pega latitud y longitud juntas; también se acepta un enlace de Maps.</small></div>
      <div class="fi"><label>Notas / observaciones</label><textarea id="wo-qnode-notes" placeholder="Observaciones, pueblos que atiende, referencia..."></textarea></div>
      <div class="card-actions"><button class="btn bgh" type="button" onclick="CM('wo-quick-node-mo')">Cancelar</button><button class="btn bc" type="button" onclick="saveWOQuickNode()">Guardar pueblo</button></div>
      <div class="town-create-note">El pueblo se guardará ahora y quedará seleccionado en el nuevo detalle.</div>
    </div>`;
  document.body.appendChild(modal);
}

function openWOQuickNodeModal(name = '') {
  ensureWOQuickNodeModal();
  document.getElementById('wo-qnode-zone').innerHTML = `<option value="">Selecciona zona</option>${REGS.map(region => `<option value="${region.id}">${orderEscape(region.n)}</option>`).join('')}`;
  document.getElementById('wo-qnode-code').value = '';
  document.getElementById('wo-qnode-town').value = String(name || '').trim().toLocaleUpperCase('es-MX');
  document.getElementById('wo-qnode-zone').value = document.getElementById('wo-zone')?.value || '';
  document.getElementById('wo-qnode-status').value = 'activo';
  document.getElementById('wo-qnode-location').value = '';
  document.getElementById('wo-qnode-notes').value = '';
  renderWOQuickNodeWarnings();
  OM('wo-quick-node-mo');
  setTimeout(() => document.getElementById('wo-qnode-code')?.focus(), 0);
}

function renderWOQuickNodeWarnings() {
  const box = document.getElementById('wo-qnode-warnings');
  if (!box) return;
  const code = normalizeName(document.getElementById('wo-qnode-code')?.value || '');
  const town = normalizeName(document.getElementById('wo-qnode-town')?.value || '');
  const nodes = (state.nodes || []).filter(node => !node.deletedAt);
  const warnings = [];
  if (code) {
    const matches = nodes.filter(node => normalizeName(node.nodeCode) === code);
    if (matches.length) warnings.push(`<div class="node-warning"><strong>Esta clave ya existe.</strong><span class="muted">Pueblos registrados: ${orderEscape(matches.map(node => node.town).filter(Boolean).slice(0, 6).join(', ') || 'sin nombre')}</span></div>`);
  }
  if (town) {
    const matches = nodes.filter(node => normalizeName(node.town) === town);
    if (matches.length) warnings.push(`<div class="node-warning"><strong>Ese pueblo/colonia ya está registrado.</strong><span class="muted">Clave(s): ${orderEscape(matches.map(node => node.nodeCode).filter(Boolean).slice(0, 6).join(', ') || 'sin clave')}</span></div>`);
  }
  box.innerHTML = warnings.join('');
}

async function saveWOQuickNode() {
  const location = parseLocationCoordinates(document.getElementById('wo-qnode-location').value);
  const toUpperTown = v => String(v || '').trim().toLocaleUpperCase('es-MX');
  const payload = {
    nodeCode: toUpperTown(document.getElementById('wo-qnode-code').value),
    town: toUpperTown(document.getElementById('wo-qnode-town').value),
    zone: document.getElementById('wo-qnode-zone').value,
    lat: location?.lat ?? NaN,
    lng: location?.lng ?? NaN,
    status: document.getElementById('wo-qnode-status').value,
    notes: document.getElementById('wo-qnode-notes').value.trim()
  };
  if (!payload.nodeCode) return showWOQuickNodeError('wo-qnode-code', 'Escribe la clave del pueblo.');
  if (!payload.town) return showWOQuickNodeError('wo-qnode-town', 'Escribe el pueblo o colonia.');
  if (!payload.zone) return showWOQuickNodeError('wo-qnode-zone', 'Selecciona la zona.');
  if (isNaN(payload.lat) || isNaN(payload.lng)) return showWOQuickNodeError('wo-qnode-location', 'Escribe coordenadas válidas o pega un enlace de Google Maps.');
  const duplicate = (state.nodes || []).find(node => !node.deletedAt && normalizeName(node.nodeCode) === normalizeName(payload.nodeCode) && normalizeName(node.town) === normalizeName(payload.town));
  if (duplicate) return showWOQuickNodeError('wo-qnode-town', 'Ya existe esa misma clave con ese mismo pueblo/colonia.');
  const auditStart = Array.isArray(state.auditLog) ? state.auditLog.length : 0;
  const node = { id: gid('nd'), createdAt: new Date().toISOString(), ...payload };
  setCreatedAudit(node, 'agregó pueblo desde orden');
  state.nodes.push(node);
  const saved = await saveRecord('nodes', node);
  if (!saved) return;
  for (const audit of (state.auditLog || []).slice(auditStart)) await saveRecord('auditLog', audit);
  CM('wo-quick-node-mo');
  await chooseWONode(node.id);
  notify('Pueblo registrado y seleccionado.');
}

function showWOQuickNodeError(fieldId, message) {
  const field = document.getElementById(fieldId);
  notify(message, 'err');
  field?.classList.add('wo-field-invalid');
  field?.focus({ preventScroll: true });
  field?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  setTimeout(() => field?.classList.remove('wo-field-invalid'), 2400);
}

function getSelectedEquipmentByHiddenId() {
  const id = document.getElementById('wo-equipment-id')?.value || '';
  if (!id) return null;
  return (state.equipment || []).find(eq => !eq.deletedAt && eq.id === id) || null;
}

function getMatchingEquipmentForInput(limit = 8) {
  const q = normalizeName(document.getElementById('wo-equipment')?.value || '');
  if (!q) return [];
  return (state.equipment || [])
    .filter(eq => !eq.deletedAt)
    .filter(eq => [eq.name, eq.ip, eq.ssid, getZoneLabel(eq.region), eq.notes]
      .some(val => normalizeName(val).includes(q)))
    .slice(0, limit);
}

async function renderWOEquipmentSuggestions() {
  const input = document.getElementById('wo-equipment');
  const hidden = document.getElementById('wo-equipment-id');
  const menu = document.getElementById('wo-equipment-suggestions');
  if (!input || !menu) return;
  const selected = getSelectedEquipmentByHiddenId();
  if (selected && normalizeName(input.value) !== normalizeName(selected.name || selected.ip)) hidden.value = '';
  const rawQuery = input.value.trim();
  if (!rawQuery) {
    menu.classList.remove('open');
    menu.innerHTML = '';
    return;
  }
  const sequence = ++orderEquipmentLookupSequence;
  await new Promise(resolve => setTimeout(resolve, 150));
  if (sequence !== orderEquipmentLookupSequence) return;
  try {
    const data = await fetchDataPage('equipment', { q: rawQuery, limit: 8, offset: 0 });
    if (sequence !== orderEquipmentLookupSequence) return;
    mergeOrderLookupRecords('equipment', data.equipment);
  } catch (error) {
    if (sequence === orderEquipmentLookupSequence) console.warn('No se pudo buscar antenas', error);
  }
  const matches = getMatchingEquipmentForInput();
  if (!matches.length) {
    menu.classList.remove('open');
    menu.innerHTML = '';
    return;
  }
  menu.innerHTML = matches.map(eq => `
    <button type="button" onmousedown="chooseWOEquipment('${eq.id}')">
      <strong>${orderEscape(eq.name || 'Antena')}</strong>
      <small>${orderEscape([eq.ip, getZoneLabel(eq.region)].filter(Boolean).join(' - '))}</small>
    </button>`).join('');
  menu.classList.add('open');
}

function hideWOEquipmentSuggestionsSoon() {
  setTimeout(() => {
    const menu = document.getElementById('wo-equipment-suggestions');
    if (menu) menu.classList.remove('open');
  }, 180);
}

function chooseWOEquipment(id, fillZone = true) {
  const eq = (state.equipment || []).find(item => !item.deletedAt && item.id === id);
  if (!eq) return;
  document.getElementById('wo-equipment-id').value = eq.id;
  document.getElementById('wo-equipment').value = eq.name || eq.ip || 'Antena';
  if (fillZone && eq.region) document.getElementById('wo-zone').value = eq.region;
  const menu = document.getElementById('wo-equipment-suggestions');
  if (menu) menu.classList.remove('open');
  updateWORelationInfo();
}

function updateWORelationInfo() {
  const box = document.getElementById('wo-relation-info');
  if (!box) return;
  const isNetwork = (document.getElementById('wo-detail-kind')?.value || activeOrderDetailKind) === 'network';
  if (!isNetwork || isNetwork) {
    // Tanto en detalle físico (solo pueblo, sin solicitar antena ni zona) como en red se mantiene oculta la caja
    box.style.display = 'none';
    box.textContent = '';
    return;
  }
}

function syncWOFromNode() {
  // Compatibilidad por si algún HTML viejo llama esta función.
  const exact = findNodeFromInput();
  if (exact) chooseWONode(exact.id);
}


function getOrderEquipment(order) {
  if (!order?.equipmentId) return null;
  return (state.equipment || []).find(eq => eq.id === order.equipmentId) || null;
}

function getOrderNode(order) {
  if (order?.nodeId) {
    const byId = (state.nodes || []).find(node => node.id === order.nodeId);
    if (byId) return byId;
  }

  const cleanCode = normalizeName(order?.nodeCode || order?.nodeName || '');
  const cleanTown = normalizeName(order?.town || '');
  if (!cleanCode && !cleanTown) return null;

  const nodes = (state.nodes || []).filter(node => !node.deletedAt);

  // Si hay varios R iguales, preferimos el que coincide con el pueblo/colonia de la orden.
  if (cleanTown) {
    const byCodeAndTown = nodes.find(node => (
      normalizeName(node.nodeCode) === cleanCode ||
      normalizeName(getNodeLabel(node)) === cleanCode ||
      normalizeName(node.nodeCode) === normalizeName(String(order?.nodeCode || ''))
    ) && normalizeName(node.town) === cleanTown);
    if (byCodeAndTown) return byCodeAndTown;

    const byTown = nodes.find(node => normalizeName(node.town) === cleanTown);
    if (byTown) return byTown;
  }

  if (cleanCode) {
    return nodes.find(node =>
      normalizeName(node.nodeCode) === cleanCode ||
      normalizeName(getNodeLabel(node)) === cleanCode
    ) || null;
  }
  return null;
}

function buildOrderNodeLabel(order, node = null) {
  if (node) return getNodeLabel(node);
  const code = String(order?.nodeCode || '').trim();
  const name = String(order?.nodeName || '').trim();
  const town = String(order?.town || '').trim();

  if (name && town && normalizeName(name) !== normalizeName(town)) return name;
  if (code && town && !normalizeName(code).includes(normalizeName(town))) return `${code} · ${town}`;
  return name || code || town || '';
}

function getOrderTarget(order) {
  const eq = getOrderEquipment(order);
  const node = getOrderNode(order);
  const nodeLabel = buildOrderNodeLabel(order, node);
  const nodeZone = node?.zone || order.region;

  if (eq) {
    return {
      kind: 'Antena',
      name: eq.name || order.equipmentName || 'Antena sin nombre',
      sub: [eq.ip, getZoneLabel(eq.region || order.region)].filter(Boolean).join(' - '),
      zone: eq.region || order.region,
      nodeLabel,
      nodeZone
    };
  }

  if (node) {
    const linkedEquipment = getNodeLinkedEquipment(node.id);
    return {
      kind: 'Pueblo',
      name: nodeLabel || order.nodeName || order.nodeCode || 'Pueblo sin nombre',
      sub: [node.town, getZoneLabel(node.zone || order.region)].filter(Boolean).join(' - '),
      zone: node.zone || order.region,
      nodeLabel,
      nodeZone,
      linkedEquipment
    };
  }

  return {
    kind: order.equipmentName ? 'Antena' : 'Pueblo',
    name: order.equipmentName || nodeLabel || order.nodeName || order.nodeCode || 'Sin antena/nodo',
    sub: [order.town, getZoneLabel(order.region)].filter(Boolean).join(' - '),
    zone: order.region,
    nodeLabel,
    nodeZone: order.region
  };
}

function getOrderSearchText(order) {
  const target = getOrderTarget(order);
  return [
    order.clientName,
    target.kind,
    target.name,
    target.sub,
    order.nodeName,
    order.nodeCode,
    order.equipmentName,
    order.town,
    orderCategoryLabel(getOrderCategory(order)),
    order.description,
    order.title,
    getZoneLabel(order.region),
    getOrderFolio(order)
  ].join(' ');
}

function getOrderFolio(order) {
  const isNetwork = order?.detailKind === 'network' || /_red$|^red_/.test(String(order?.category || ''));
  const isResidentialInstallation = order?.detailKind === 'residential' && order?.category === 'instalacion_residencial';
  const prefix = isNetwork ? 'RED' : (isResidentialInstallation ? 'NEWR' : (order?.category === 'instalacion' ? 'NEW' : 'DET'));
  if (order?.folio) return String(order.folio).replace(/^(DET|NEW|NEWR|RED)-/i, `${prefix}-`);
  const source = String(order?.id || order?.createdAt || 'detalle');
  let hash = 0;
  for (let index = 0; index < source.length; index += 1) hash = ((hash * 31) + source.charCodeAt(index)) >>> 0;
  return `${prefix}-${String(hash % 1000000).padStart(6, '0')}`;
}

function getOrderDisplayType(order) {
  if (isMirroredNetworkModemOrder(order)) return 'Detalle de red';
  if (order?.category === 'instalacion_residencial') return order.visitType === 'instalacion_2500' ? 'Instalación $2,500' : order.visitType === 'instalacion_1500' ? 'Instalación $1,500' : 'Instalación residencial';
  if (order?.detailKind === 'residential') return 'Servicio residencial';
  if (order?.category === 'instalacion') return 'Instalación nueva';
  if (order?.visitType === 'detalle') return 'Detalle agregado';
  return vl(order?.visitType || 'comunidad');
}

async function ensureOrderRelationRecords(order) {
  const tasks = [];
  if (order?.nodeId && !(state.nodes || []).some(item => item.id === order.nodeId)) {
    tasks.push(fetchDataPage('nodes', { id: order.nodeId, limit: 1 }).then(data => mergeOrderLookupRecords('nodes', data.nodes)));
  }
  if (order?.equipmentId && !(state.equipment || []).some(item => item.id === order.equipmentId)) {
    tasks.push(fetchDataPage('equipment', { id: order.equipmentId, limit: 1 }).then(data => mergeOrderLookupRecords('equipment', data.equipment)));
  }
  if (tasks.length) await Promise.all(tasks);
}

function applyRoleFormVisibility() {
  const isSoporte = typeof userHasRole === 'function' && userHasRole('administrador', 'admin', 'soporte');
  const isAtencion = typeof userHasRole === 'function' && userHasRole('atencion_clientes');
  const kindVal = document.getElementById('wo-detail-kind')?.value || activeOrderDetailKind;
  const isNetworkOrder = kindVal === 'network';
  const isResidentialOrder = kindVal === 'residential';

  const clientInput = document.getElementById('wo-client');
  const clientFi = clientInput?.closest('.fi') || document.getElementById('wo-client-field');
  const clientGrid = clientFi?.closest('.modal-grid') || document.getElementById('wo-client-grid');
  const phoneFi = document.getElementById('wo-phone')?.closest('.fi') || document.getElementById('wo-phone-field');
  const locationFi = document.getElementById('wo-location')?.closest('.fi') || document.getElementById('wo-location-field');
  const nodeInput = document.getElementById('wo-node');
  const nodeFi = nodeInput?.closest('.fi') || document.getElementById('wo-node-field');
  const nodeGrid = nodeFi?.closest('.modal-grid') || document.getElementById('wo-node-equipment-grid');
  const equipmentFi = document.getElementById('wo-equipment')?.closest('.fi') || document.getElementById('wo-equipment-field');
  const relationInfo = document.getElementById('wo-relation-info');
  const zoneInput = document.getElementById('wo-zone');
  const zoneFi = zoneInput?.closest('.fi') || document.getElementById('wo-zone-field');
  const assignFi = document.getElementById('wo-assign-field');
  const typeFi = document.getElementById('wo-type')?.closest('.fi') || document.getElementById('wo-type-field');
  const priorityFi = document.getElementById('wo-priority')?.closest('.fi') || document.getElementById('wo-priority-field');
  const priorityIntervalBox = document.getElementById('wo-priority-interval-box');
  const priorityLabel = priorityFi?.querySelector('label') || document.getElementById('wo-priority-label');
  const evidenceZone = document.getElementById('wo-evidence-zone');
  const detailKindFi = document.querySelector('#wo-mo .wo-detail-kind-field') || document.getElementById('wo-detail-kind-container');

  const categoryFi = document.getElementById('wo-category')?.closest('.fi') || document.getElementById('wo-category-field');
  const categoryLabel = categoryFi?.querySelector('label') || document.getElementById('wo-category-label');
  const detailFi = document.getElementById('wo-detail')?.closest('.fi') || document.getElementById('wo-detail-field');
  const detailLabel = detailFi?.querySelector('label') || document.getElementById('wo-detail-label');
  const detailTextarea = document.getElementById('wo-detail');
  const modalTitle = document.getElementById('wo-modal-title');
  const modalSub = document.querySelector('#wo-mo .modal-head p') || document.getElementById('wo-modal-subtitle');
  const saveBtn = document.querySelector('#wo-mo .card-actions .bc');

  if (isResidentialOrder) {
    if (detailKindFi) detailKindFi.style.display = 'none';
    if (modalTitle) modalTitle.textContent = editingWOId ? 'Editar servicio residencial' : 'Nuevo servicio residencial';
    if (modalSub) modalSub.textContent = 'Registra la comunidad, los datos del cliente y su ubicación.';
    if (saveBtn) saveBtn.textContent = 'Guardar servicio';
    if (clientGrid) clientGrid.style.display = '';
    if (clientFi) { clientFi.style.display = ''; const label = clientFi.querySelector('label'); if (label) label.textContent = 'NOMBRE DEL CLIENTE *'; }
    if (clientInput) clientInput.placeholder = 'Nombre completo';
    if (phoneFi) { phoneFi.style.display = ''; const label = phoneFi.querySelector('label'); if (label) label.textContent = 'TELÉFONO *'; }
    if (locationFi) { locationFi.style.display = ''; const label = locationFi.querySelector('label'); if (label) label.textContent = 'UBICACIÓN *'; }
    if (document.getElementById('wo-location')) document.getElementById('wo-location').placeholder = 'Coordenadas, enlace de Maps o dirección';
    if (categoryFi) categoryFi.style.display = '';
    if (categoryLabel) categoryLabel.textContent = 'TIPO DE SERVICIO *';
    const categorySelect = document.getElementById('wo-category');
    if (categorySelect) {
      const selectedCategory = categorySelect.value || (residentialView === 'details' ? 'detalle_modem_residencial' : 'instalacion_residencial');
      renderWOCategoryOptions('residential', selectedCategory);
      categorySelect.value = selectedCategory;
      categorySelect.onchange = () => {
        updateResidentialCategoryFields();
        syncWOPriorityConstraintsForCategory();
      };
    }
    if (detailFi) detailFi.style.display = '';
    if (nodeGrid) { nodeGrid.style.display = 'grid'; nodeGrid.style.gridTemplateColumns = '1fr'; }
    if (nodeFi) { nodeFi.style.display = ''; nodeFi.style.gridColumn = '1 / -1'; const label = nodeFi.querySelector('label'); if (label) label.innerHTML = 'COMUNIDAD *'; }
    if (nodeInput) nodeInput.placeholder = 'Busca la comunidad del cliente';
    if (equipmentFi) equipmentFi.style.display = 'none';
    if (relationInfo) relationInfo.style.display = 'none';
    if (zoneFi) zoneFi.style.display = 'none';
    if (assignFi) assignFi.style.display = 'none';
    if (document.getElementById('wo-target-team-field')) document.getElementById('wo-target-team-field').style.display = 'none';
    if (typeFi) {
      const label = typeFi.querySelector('label'); if (label) label.textContent = 'TIPO DE INSTALACIÓN *';
      const typeSelect = document.getElementById('wo-type');
      if (typeSelect) {
        typeSelect.innerHTML = '<option value="instalacion_1500">Instalación 1500</option><option value="instalacion_2500">Instalación 2500</option>';
        const existingResidential = editingWOId && (state.workOrders || []).find(order => order.id === editingWOId);
        typeSelect.value = existingResidential?.visitType || 'instalacion_1500';
      }
    }
    updateResidentialCategoryFields();
    if (priorityFi) priorityFi.style.display = 'none';
    if (priorityIntervalBox) priorityIntervalBox.style.display = 'none';
    if (evidenceZone) evidenceZone.style.display = 'none';
    syncWOPriorityConstraintsForCategory();
    return;
  }
  const categorySelect = document.getElementById('wo-category');
  if (categorySelect) categorySelect.onchange = syncWOPriorityConstraintsForCategory;
  const typeSelect = document.getElementById('wo-type');
  if (typeSelect && typeSelect.options.length < 3) typeSelect.innerHTML = '<option value="comunidad">Comunidad</option><option value="torre">Torre</option><option value="troncal">Troncal</option><option value="punto_venta">Punto de venta</option>';

  if (!isNetworkOrder) {
    // ==========================================
    // DETALLE FÍSICO (Comunidad, antenas, campo)
    // ==========================================
    if (detailKindFi) detailKindFi.style.display = '';
    const detailKindLabel = document.getElementById('wo-detail-kind-label');
    if (detailKindLabel) detailKindLabel.textContent = 'Detalle físico';

    if (modalTitle) modalTitle.textContent = editingWOId ? 'Editar registro de detalle físico' : 'Registrar detalle físico';
    if (modalSub) modalSub.textContent = 'Registro de infraestructura física para consulta y resolución posterior en ruta.';
    if (saveBtn) saveBtn.textContent = 'Guardar registro';

    const stepNetworkTitle = document.querySelector('#wo-step-network-card .modal-section-card-title span:last-child');
    if (stepNetworkTitle) stepNetworkTitle.textContent = 'Pueblo'; // Anteriormente 'Ubicación de infraestructura (Pueblo y Antena)', ahora solo pueblo

    const targetTeamFi = document.getElementById('wo-target-team-field');
    if (targetTeamFi) targetTeamFi.style.display = 'none';

    // Cliente y teléfono (2 columnas en modal-grid)
    if (clientGrid) clientGrid.style.display = '';
    if (clientFi) {
      clientFi.style.display = '';
      const cLabel = clientFi.querySelector('label');
      if (cLabel) cLabel.textContent = 'Nombre del cliente';
    }
    if (clientInput) clientInput.placeholder = 'Nombre del cliente';

    if (phoneFi) {
      phoneFi.style.display = '';
      const pLabel = phoneFi.querySelector('label');
      if (pLabel) pLabel.textContent = 'Teléfono (opcional)';
      const pInput = document.getElementById('wo-phone');
      if (pInput) pInput.placeholder = 'Número telefónico (opcional)';
    }

    // Ubicación opcional (1 columna)
    if (locationFi) {
      locationFi.style.display = '';
      const lLabel = locationFi.querySelector('label');
      if (lLabel) lLabel.textContent = 'Ubicación GPS (opcional)';
      const lInput = document.getElementById('wo-location');
      if (lInput) lInput.placeholder = 'Solo si el cliente o detalle tiene ubicación propia';
    }

    // Categoría
    if (categoryFi) categoryFi.style.display = '';
    if (categoryLabel) categoryLabel.innerHTML = 'Categoría <b class="req-star">* Obligatorio</b>';

    // Detalle específico
    if (detailFi) detailFi.style.display = '';
    if (detailLabel) detailLabel.innerHTML = 'Detalle específico <b class="req-star">* Obligatorio</b>';
    if (detailTextarea) detailTextarea.placeholder = 'Describe exactamente lo que sucede, horario, alcance, equipo o referencia...';

    // Pueblo (1 sola columna a ancho completo; en detalle físico NO se solicita antena ni zona)
    if (nodeGrid) {
      nodeGrid.style.display = 'grid';
      nodeGrid.style.gridTemplateColumns = '1fr';
    }
    if (nodeFi) {
      nodeFi.style.display = '';
      nodeFi.style.gridColumn = '1 / -1';
      const nLabel = nodeFi.querySelector('label');
      if (nLabel) nLabel.innerHTML = 'Pueblo vinculado <b class="req-star" style="color:#ef4444;font-size:11px;margin-left:4px;">* Obligatorio</b>';
    }
    if (nodeInput) nodeInput.placeholder = 'Busca un pueblo o escribe uno nuevo...';

    // Antena asignada: OCULTA (no se solicita antena en detalle físico)
    if (equipmentFi) equipmentFi.style.display = 'none';

    // Relation info box: OCULTO en detalle físico
    if (relationInfo) {
      relationInfo.style.display = 'none';
      relationInfo.textContent = '';
    }

    // Zona: OCULTA (no se solicita zona en detalle físico, solo pueblo)
    if (zoneFi) zoneFi.style.display = 'none';

    // Asignación (OCULTO en detalles físicos)
    if (assignFi) assignFi.style.display = 'none';

    // Tipo de trabajo y Prioridad
    if (typeFi) {
      typeFi.style.display = '';
      const tLabel = typeFi.querySelector('label');
      if (tLabel) tLabel.textContent = 'TIPO DE TRABAJO';
    }
    if (priorityFi) {
      priorityFi.style.display = '';
      if (priorityLabel) priorityLabel.textContent = 'PRIORIDAD';
    }
    // Ocultar caja de intervalo/recordatorio en físicos
    if (priorityIntervalBox) priorityIntervalBox.style.display = 'none';

    // Evidencias (OPCIONAL en detalles físicos)
    if (evidenceZone) {
      evidenceZone.style.display = '';
      const evidenceCopy = document.querySelector('#wo-evidence-zone .wo-evidence-copy strong');
      if (evidenceCopy) {
        evidenceCopy.innerHTML = 'Adjuntar evidencias <span class="optional-label" style="font-weight:normal;color:#64748b;margin-left:4px;">Opcional</span>';
      }
    }
    syncWOPriorityConstraintsForCategory();
    return;
  }

  // ==========================================
  // DETALLES DE RED
  // ==========================================
  const stepNetworkTitle = document.querySelector('#wo-step-network-card .modal-section-card-title span:last-child');
  if (stepNetworkTitle) stepNetworkTitle.textContent = 'Pueblo y Asignación de Atención';

  if (detailKindFi) detailKindFi.style.display = 'none';
  if (equipmentFi) equipmentFi.style.display = 'none';
  if (relationInfo) relationInfo.style.display = 'none';
  if (zoneFi) zoneFi.style.display = 'none';
  if (priorityIntervalBox) priorityIntervalBox.style.display = 'none';

  const targetRole = getActiveNetworkTargetRole();
  const targetIsAttention = targetRole === 'atencion_clientes';
  const isAdmin = userHasRole('administrador', 'admin');

  const adminTargetFi = document.getElementById('wo-target-team-field');
  if (adminTargetFi) {
    adminTargetFi.style.display = isAdmin ? '' : 'none';
    const btnSoporte = document.getElementById('wo-target-btn-soporte');
    const btnAtencion = document.getElementById('wo-target-btn-atencion');
    if (btnSoporte) {
      btnSoporte.className = `btn bsm ${targetIsAttention ? 'bgh' : 'bc'}`;
    }
    if (btnAtencion) {
      btnAtencion.className = `btn bsm ${targetIsAttention ? 'bc' : 'bgh'}`;
    }
  }

  if (targetIsAttention) {
    // ------------------------------------------
    // DIRIGIDO A ATENCIÓN A CLIENTES (Requerimiento)
    // ------------------------------------------
    if (clientGrid) clientGrid.style.display = '';
    if (clientFi) {
      clientFi.style.display = '';
      const cLabel = clientFi.querySelector('label');
      if (cLabel) cLabel.textContent = 'Nombre del cliente (opcional)';
    }
    if (clientInput) clientInput.placeholder = 'Nombre del cliente (opcional si es consulta general)';
    if (phoneFi) {
      phoneFi.style.display = '';
      const pLabel = phoneFi.querySelector('label');
      if (pLabel) pLabel.textContent = 'Teléfono (opcional)';
    }
    if (locationFi) {
      locationFi.style.display = '';
      const lLabel = locationFi.querySelector('label');
      if (lLabel) lLabel.textContent = 'Ubicación GPS (opcional)';
      const lInput = document.getElementById('wo-location');
      if (lInput) lInput.placeholder = 'Coordenadas o referencia de ubicación';
    }
    if (nodeGrid) {
      nodeGrid.style.display = '';
      nodeGrid.style.gridTemplateColumns = '1fr';
    }
    if (nodeFi) {
      nodeFi.style.display = '';
      nodeFi.style.gridColumn = '1 / -1';
      const nLabel = nodeFi.querySelector('label');
      if (nLabel) nLabel.innerHTML = 'Pueblo vinculado <b class="req-star">* Obligatorio</b>';
    }
    if (nodeInput) nodeInput.placeholder = 'Busca un pueblo o escribe uno nuevo...';
    if (typeFi) typeFi.style.display = 'none';
    if (evidenceZone) evidenceZone.style.display = 'none';

    if (assignFi) {
      assignFi.style.display = '';
      assignFi.style.gridColumn = '1 / -1';
    }
    const assignLabel = document.getElementById('wo-assign-label');
    if (assignLabel) assignLabel.textContent = 'Asignación a Atención a clientes';

    if (categoryLabel) categoryLabel.textContent = 'Categoría del requerimiento';
    if (detailLabel) detailLabel.textContent = 'Mensaje / Requerimiento para Atención a clientes';
    if (detailTextarea) detailTextarea.placeholder = 'Describe lo que necesitas consultar o solicitar a Atención a clientes...';
    if (priorityLabel) priorityLabel.textContent = 'Prioridad';

    if (modalTitle) modalTitle.textContent = editingWOId ? 'Editar requerimiento para Atención a clientes' : 'Nuevo requerimiento para Atención a clientes';
    if (modalSub) modalSub.textContent = 'Envía un requerimiento a Atención a clientes (el nombre del cliente es opcional).';
    if (saveBtn) saveBtn.textContent = editingWOId ? 'Actualizar requerimiento' : 'Enviar a Atención a clientes';
  } else {
    // ------------------------------------------
    // DIRIGIDO A SOPORTE TÉCNICO
    // ------------------------------------------
    if (clientGrid) clientGrid.style.display = '';
    if (clientFi) {
      clientFi.style.display = '';
      const cLabel = clientFi.querySelector('label');
      if (cLabel) cLabel.textContent = 'Nombre del cliente (opcional)';
    }
    if (clientInput) clientInput.placeholder = 'Nombre del cliente (opcional si es falla general)';

    if (phoneFi) {
      phoneFi.style.display = '';
      const pLabel = phoneFi.querySelector('label');
      if (pLabel) pLabel.textContent = 'Teléfono (opcional)';
      const pInput = document.getElementById('wo-phone');
      if (pInput) pInput.placeholder = 'Número telefónico (opcional)';
    }

    if (locationFi) {
      locationFi.style.display = '';
      const lLabel = locationFi.querySelector('label');
      if (lLabel) lLabel.textContent = 'Ubicación (opcional)';
      const lInput = document.getElementById('wo-location');
      if (lInput) lInput.placeholder = 'Coordenadas o referencia de ubicación';
    }

    if (categoryLabel) categoryLabel.textContent = 'Categoría';
    if (detailLabel) detailLabel.textContent = 'Detalle específico';
    if (detailTextarea) detailTextarea.placeholder = 'Describe exactamente lo que reportó el cliente...';

    // En red para soporte, pueblo va a ancho completo, sin antena
    if (nodeGrid) {
      nodeGrid.style.display = '';
      nodeGrid.style.gridTemplateColumns = '1fr';
    }
    if (nodeFi) {
      nodeFi.style.display = '';
      nodeFi.style.gridColumn = '1 / -1';
      const nLabel = nodeFi.querySelector('label');
      if (nLabel) nLabel.textContent = 'Pueblo';
    }
    if (nodeInput) nodeInput.placeholder = 'Busca un pueblo o escribe uno nuevo...';

    if (assignFi) {
      assignFi.style.display = '';
      assignFi.style.gridColumn = '1 / -1';
    }
    const assignLabel = document.getElementById('wo-assign-label');
    if (assignLabel) assignLabel.textContent = 'Asignación a Soporte técnico';

    if (typeFi) {
      typeFi.style.display = '';
      const tLabel = typeFi.querySelector('label');
      if (tLabel) tLabel.textContent = 'Tipo de trabajo';
    }
    if (priorityLabel) priorityLabel.textContent = 'Prioridad';

    if (evidenceZone) {
      evidenceZone.style.display = '';
      const evidenceCopy = document.querySelector('#wo-evidence-zone .wo-evidence-copy strong');
      if (evidenceCopy) {
        const isAdmin = typeof userHasRole === 'function' && userHasRole('administrador', 'admin');
        const isAttention = typeof userHasRole === 'function' && userHasRole('atencion_clientes');
        if (isAdmin || !isAttention || editingWOId) {
          evidenceCopy.innerHTML = 'Adjuntar evidencias <span class="optional-label" id="wo-evidence-req-label" style="font-weight:normal;color:#64748b;margin-left:4px;">Opcional</span>';
        } else {
          evidenceCopy.innerHTML = 'Adjuntar evidencias <span class="required-indicator" id="wo-evidence-req-label" style="color:#ef4444;font-weight:700;margin-left:4px;">* Obligatorio para Atención</span>';
        }
      }
    }

    if (modalTitle) modalTitle.textContent = editingWOId ? 'Editar reporte para Soporte' : 'Nuevo reporte de red para Soporte';
    if (modalSub) modalSub.textContent = 'Reporte: cliente, categoría, detalle específico y pueblo vinculado.';
    if (saveBtn) saveBtn.textContent = editingWOId ? 'Guardar detalle' : 'Enviar reporte a Soporte';
  }
  syncWOPriorityConstraintsForCategory();
}

function syncWOPriorityConstraintsForCategory() {
  const category = document.getElementById('wo-category')?.value || '';
  const prioSelect = document.getElementById('wo-priority');
  const prioLabel = document.getElementById('wo-priority-label');
  const bajaOption = prioSelect?.querySelector('option[value="baja"]');
  const kindVal = document.getElementById('wo-detail-kind')?.value || activeOrderDetailKind;
  const mustBeAtLeastMedium = isNetworkModemDetailCategory(category);
  if (bajaOption) {
    bajaOption.disabled = mustBeAtLeastMedium;
    bajaOption.hidden = mustBeAtLeastMedium;
  }
  if (prioSelect && mustBeAtLeastMedium && (!prioSelect.value || prioSelect.value === 'baja')) {
    prioSelect.value = 'media';
    if (typeof updateWOPriorityReminderHint === 'function') updateWOPriorityReminderHint();
  }
  if (prioLabel) {
    const baseText = kindVal === 'physical' ? 'PRIORIDAD' : 'Prioridad';
    prioLabel.innerHTML = mustBeAtLeastMedium
      ? `${baseText} <span style="font-size:11px;font-weight:700;color:#b45309;margin-left:4px;">(mínimo Media)</span>`
      : baseText;
  }
}

async function openWO(id = '') {
  if (!id && activeOrderDetailKind === 'residential' && typeof residentialView !== 'undefined' && residentialView === 'installed' && typeof canRegisterDirectResidentialInstalled === 'function' && canRegisterDirectResidentialInstalled() && typeof openDirectResidentialInstalledModal === 'function') {
    return openDirectResidentialInstalledModal();
  }
  if (id) {
    const existing = (state.workOrders || []).find(x => x.id === id && !x.deletedAt);
    if (existing && (existing.status === 'completada' || existing.status === 'no_realizado')) {
      notify('Los detalles completados no pueden ser editados. Puedes reabrirlo con el botón de reabrir.', 'warn');
      return;
    }
    if (existing && !canEditOrder(existing)) {
      notify('Acción restringida: Solo el usuario que creó este detalle puede editarlo.', 'warn');
      return;
    }
  }
  editingWOId = id;
  copyingWOFromId = '';
  clearWOForm();
  if (!id) adminNetworkTargetRole = 'soporte';
  if (!document.getElementById('wo-phone')) document.getElementById('wo-client')?.closest('.fi')?.insertAdjacentHTML('afterend', '<div class="fi"><label>Número telefónico <span class="optional-label">Opcional</span></label><input id="wo-phone" type="tel" placeholder="Número telefónico (opcional)"></div>');
  let selectedAssignee = '';
  if (id) {
    const w = (state.workOrders || []).find(x => x.id === id);
    if (w) {
      try { await ensureOrderRelationRecords(w); } catch (error) { console.warn('No se pudieron cargar las relaciones de la orden', error); }
      const target = getOrderTarget(w);
      if (w.detailKind === 'network') {
        adminNetworkTargetRole = isNetworkSupportToAttention(w) ? 'atencion_clientes' : 'soporte';
      }
      selectedAssignee = w.assignedUserId || '';
      document.getElementById('wo-modal-title').textContent = 'Editar detalle';
      document.getElementById('wo-id').value = w.id;
      document.getElementById('wo-client').value = w.clientName || '';
      document.getElementById('wo-phone').value = w.clientPhone || w.phone || '';
      document.getElementById('wo-location').value = w.detailLocation || w.location || '';
      document.getElementById('wo-detail').value = w.description || w.title || '';
      syncWODetailKindField(['network','residential'].includes(w.detailKind) ? w.detailKind : 'physical');
      const resolvedWOCat = getOrderCategory(w);
      document.getElementById('wo-category').value = resolvedWOCat;
      if (typeof syncWirelessCategorySelector === 'function') syncWirelessCategorySelector('wo-category', resolvedWOCat);
      const wNode = getOrderNode(w);
      document.getElementById('wo-node-id').value = w.nodeId || wNode?.id || '';
      document.getElementById('wo-node').value = wNode ? getNodeLabel(wNode) : (w.nodeName || w.nodeCode || w.town || '');
      if (document.getElementById('wo-equipment-id')) document.getElementById('wo-equipment-id').value = w.equipmentId || '';
      if (document.getElementById('wo-equipment')) document.getElementById('wo-equipment').value = w.equipmentName || getOrderEquipment(w)?.name || '';
      document.getElementById('wo-zone').value = w.region || target.zone || '';
      document.getElementById('wo-type').value = w.visitType || 'comunidad';
      document.getElementById('wo-priority').value = w.priority || 'media';
      updateWOPriorityReminderHint(w.reminderIntervalMin);
      const report = w.technicianReport || {};
      woEvidencePhotos = [...new Set([...(Array.isArray(w.evidencePhotos) ? w.evidencePhotos : []), (Array.isArray(report.evidencePhotos) ? report.evidencePhotos : []), report.evidencePhoto].flat().filter(Boolean))].slice(0, 6);
    }
  }
  if (!id && typeof syncWirelessCategorySelector === 'function') {
    syncWirelessCategorySelector('wo-category', '');
  }
  renderWOAssignedUserOptions(selectedAssignee);
  updateWORelationInfo();
  setupOrderControls();
  renderWOEvidencePhotos();
  const reqLabel = document.getElementById('wo-evidence-req-label');
  const isAdminUser = typeof userHasRole === 'function' && userHasRole('administrador', 'admin');
  const isAttentionUser = typeof userHasRole === 'function' && userHasRole('atencion_clientes');
  const isNetworkKind = (document.getElementById('wo-detail-kind')?.value || activeOrderDetailKind) === 'network';
  if (reqLabel) {
    if (!isAdminUser && isAttentionUser && isNetworkKind && !editingWOId) {
      reqLabel.innerHTML = '<b class="req-star" style="color:#dc2626;font-weight:800;">* Obligatorio para Atención</b>';
    } else {
      reqLabel.innerHTML = '<span class="optional-label" style="font-weight:normal;color:#64748b;">Opcional</span>';
    }
  }
  applyRoleFormVisibility();
  OM('wo-mo');
}

function onWOPriorityChange(explicitMins) {
  const prioSelect = document.getElementById('wo-priority');
  const minutesInput = document.getElementById('wo-priority-minutes');
  if (!prioSelect) return;
  const category = document.getElementById('wo-category')?.value || '';
  if (isNetworkModemDetailCategory(category) && prioSelect.value === 'baja') {
    prioSelect.value = 'media';
    if (typeof notify === 'function') notify('Los detalles de módem en Detalles de red deben tener prioridad Media o superior.', 'warn');
  }
  if (!minutesInput) return;
  const prio = prioSelect.value || 'media';
  if (explicitMins && Number(explicitMins) > 0) {
    minutesInput.value = Number(explicitMins);
    return;
  }
  const intervals = typeof getPriorityReminderMinutes === 'function' ? getPriorityReminderMinutes() : { baja: 45, media: 30, alta: 20, muy_alta: 10 };
  const mins = intervals[prio] || (prio === 'baja' ? 45 : prio === 'media' ? 30 : prio === 'alta' ? 20 : 10);
  minutesInput.value = mins;
}

function onWOPriorityMinutesInput() {
  const prioSelect = document.getElementById('wo-priority');
  const minutesInput = document.getElementById('wo-priority-minutes');
  if (!prioSelect || !minutesInput) return;
  const prio = prioSelect.value || 'media';
  const val = parseInt(minutesInput.value, 10);
  if (!isNaN(val) && val > 0 && typeof setPriorityReminderMinutes === 'function') {
    setPriorityReminderMinutes({ [prio]: val });
  }
}

function onWOPriorityMinutesChange() {
  onWOPriorityMinutesInput();
}

function updateWOPriorityReminderHint(explicitMins) {
  onWOPriorityChange(explicitMins);
}

function clearWOForm() {
  document.getElementById('wo-modal-title').textContent = 'Agregar detalle manual';
  ['wo-id', 'wo-node-id', 'wo-equipment-id', 'wo-client', 'wo-phone', 'wo-location', 'wo-detail', 'wo-node', 'wo-equipment', 'wo-assigned-user'].forEach(id => { const field = document.getElementById(id); if (field) field.value = ''; });
  const nodeInput = document.getElementById('wo-node');
  if (nodeInput) {
    delete nodeInput.dataset.newNodeName;
    nodeInput.classList.remove('wo-new-node-selected');
  }
  document.querySelectorAll('#wo-mo .wo-field-invalid').forEach(field => field.classList.remove('wo-field-invalid'));
  const saveButton = document.querySelector('#wo-mo .card-actions .bc');
  if (saveButton) saveButton.textContent = 'Guardar detalle';
  document.getElementById('wo-zone').value = '';
  document.getElementById('wo-type').value = 'comunidad';
  document.getElementById('wo-priority').value = 'baja';
  updateWOPriorityReminderHint();
  syncWODetailKindField(activeOrderDetailKind);
  renderWOAssignedUserOptions('');
  document.getElementById('wo-category').value = '';
  syncWOPriorityConstraintsForCategory();
  woEvidencePhotos = [];
  renderWOEvidencePhotos();
  const menu = document.getElementById('wo-node-suggestions');
  if (menu) menu.classList.remove('open');
  const eqMenu = document.getElementById('wo-equipment-suggestions');
  if (eqMenu) eqMenu.classList.remove('open');
  updateWORelationInfo();
  const reqLabel = document.getElementById('wo-evidence-req-label');
  const isAdminUser = typeof userHasRole === 'function' && userHasRole('administrador', 'admin');
  const isAttentionUser = typeof userHasRole === 'function' && userHasRole('atencion_clientes');
  const isNetworkKind = (document.getElementById('wo-detail-kind')?.value || activeOrderDetailKind) === 'network';
  if (reqLabel) {
    if (!isAdminUser && isAttentionUser && isNetworkKind && !editingWOId) {
      reqLabel.innerHTML = '<b class="req-star" style="color:#dc2626;font-weight:800;">* Obligatorio para Atención</b>';
    } else {
      reqLabel.innerHTML = '<span class="optional-label" style="font-weight:normal;color:#64748b;">Opcional</span>';
    }
  }
  applyRoleFormVisibility();
}

function showWOFieldError(fieldId, message) {
  const field = document.getElementById(fieldId);
  notify(message, 'err');
  if (!field) return;
  document.querySelectorAll('#wo-mo .wo-field-invalid').forEach(item => item.classList.remove('wo-field-invalid'));
  field.classList.add('wo-field-invalid');
  field.focus({ preventScroll: true });
  field.scrollIntoView({ behavior: 'smooth', block: 'center' });
  setTimeout(() => field.classList.remove('wo-field-invalid'), 2400);
}


async function saveWO() {
  const isSoporte = typeof userHasRole === 'function' && userHasRole('administrador', 'admin', 'soporte');
  const isAtencion = typeof userHasRole === 'function' && userHasRole('atencion_clientes');
  const kindVal = document.getElementById('wo-detail-kind')?.value || activeOrderDetailKind;
  const isNetwork = kindVal === 'network';
  const isResidential = kindVal === 'residential';
  const targetRole = isNetwork ? getActiveNetworkTargetRole() : '';
  const targetIsAttention = targetRole === 'atencion_clientes';
  const originRole = isNetwork ? (targetIsAttention ? 'soporte' : 'atencion_clientes') : '';

  let node = findNodeFromInput();
  const equipment = getSelectedEquipmentByHiddenId();
  const typedNode = document.getElementById('wo-node')?.value.trim() || '';
  const existingWO = editingWOId ? (state.workOrders || []).find(x => x.id === editingWOId) : null;
  const parsed = parseOptionalLocation(document.getElementById('wo-location')?.value || '');
  const category = document.getElementById('wo-category')?.value || '';
  const specificDetail = document.getElementById('wo-detail')?.value.trim() || '';
  const region = document.getElementById('wo-zone')?.value || node?.zone || equipment?.region || '';

  if (isResidential) {
    if (!document.getElementById('wo-client')?.value.trim()) return showWOFieldError('wo-client', 'Escribe el nombre del cliente.');
    if (!document.getElementById('wo-phone')?.value.trim()) return showWOFieldError('wo-phone', 'Escribe el teléfono del cliente.');
    if (!document.getElementById('wo-location')?.value.trim()) return showWOFieldError('wo-location', 'Escribe la ubicación del cliente.');
    if (!category) return showWOFieldError('wo-category', 'Selecciona el tipo de servicio.');
    if (category === 'instalacion_residencial' && !['instalacion_1500','instalacion_2500'].includes(document.getElementById('wo-type')?.value)) return showWOFieldError('wo-type', 'Selecciona el tipo de instalacion.');
    if (category !== 'instalacion_residencial' && !specificDetail) return showWOFieldError('wo-detail', 'Describe el detalle del servicio.');
    if (!typedNode) return showWOFieldError('wo-node', 'Selecciona la comunidad del cliente.');
    if (!node) return showWOFieldError('wo-node', 'Selecciona una comunidad registrada.');
  } else if (!isNetwork) {
    if (!document.getElementById('wo-client')?.value.trim()) return showWOFieldError('wo-client', 'Escribe el nombre del cliente.');
    if (!category) return showWOFieldError('wo-category', 'Selecciona la categoría del detalle.');
    if (typeof validateWirelessCategorySelector === 'function' && !validateWirelessCategorySelector('wo-category')) {
      return showWOFieldError('wo-category', 'Elige si la antena inalámbrica debe ser completa o es inalámbrica a propósito.');
    }
    if (!specificDetail || (typeof isPlaceholderDetailText === 'function' && isPlaceholderDetailText(specificDetail))) {
      return showWOFieldError('wo-detail', 'Describe el detalle específico (no escribas solo "Detalle").');
    }
    if (!typedNode) return showWOFieldError('wo-node', 'Busca un pueblo o escribe uno nuevo.');
    if (!node) return showWOFieldError('wo-node', 'Selecciona un pueblo registrado o pulsa “Agregar pueblo” para crearlo.');
    // En detalles físicos las evidencias son opcionales
  } else if (targetIsAttention) {
    if (!category) return showWOFieldError('wo-category', 'Selecciona la categoría del requerimiento.');
    if (!specificDetail) return showWOFieldError('wo-detail', 'Escribe el texto o mensaje del requerimiento para Atención a clientes.');
    if (!typedNode) return showWOFieldError('wo-node', 'Busca un pueblo o escribe uno nuevo.');
    if (!node) return showWOFieldError('wo-node', 'Selecciona un pueblo registrado o pulsa “Agregar pueblo” para crearlo.');
  } else {
    // Para reportes dirigidos a Soporte
    if (!category) return showWOFieldError('wo-category', 'Selecciona la categoría del detalle.');
    if (typeof validateWirelessCategorySelector === 'function' && !validateWirelessCategorySelector('wo-category')) {
      return showWOFieldError('wo-category', 'Elige si la antena inalámbrica debe ser completa o es inalámbrica a propósito.');
    }
    if (!specificDetail || (typeof isPlaceholderDetailText === 'function' && isPlaceholderDetailText(specificDetail))) {
      return showWOFieldError('wo-detail', 'Describe el detalle específico (no escribas solo "Detalle").');
    }
    if (!typedNode) return showWOFieldError('wo-node', 'Busca un pueblo o escribe uno nuevo.');
    if (!node) return showWOFieldError('wo-node', 'Selecciona un pueblo registrado o pulsa “Agregar pueblo” para crearlo.');

    // Evidencia obligatoria al subir reporte de red desde Atención a clientes (Opcional para Administrador)
    const existingEvidences = (existingWO?.technicianReport?.evidencePhotos || []).filter(Boolean);
    const isAdminUser = typeof userHasRole === 'function' && userHasRole('administrador', 'admin');
    if (!isAdminUser && !woEvidencePhotos.length && !existingEvidences.length && userHasRole('atencion_clientes')) {
      notify('Como Atención a clientes es obligatorio adjuntar al menos una evidencia fotográfica o captura.', 'err');
      const evZone = document.getElementById('wo-evidence-zone');
      if (evZone) {
        evZone.classList.add('wo-field-invalid');
        evZone.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => evZone.classList.remove('wo-field-invalid'), 2400);
      }
      return;
    }
  }

  const residentialType = document.getElementById('wo-type')?.value || '';
  const isResidentialInstallation = isResidential && category === 'instalacion_residencial';
  const categoryLabel = orderCategoriesForKind('residential').find(([id]) => id === category)?.[1] || orderCategoryLabel(category);
  const effectiveDetail = isResidentialInstallation
    ? `Instalacion residencial - ${residentialType === 'instalacion_2500' ? '2500' : '1500'}`
    : (isResidential ? `${categoryLabel}: ${specificDetail}` : (specificDetail || orderCategoryLabel(category)));
  const assignedUserId = isNetwork ? (document.getElementById('wo-assigned-user')?.value.trim() || '') : '';
  const assignedUserName = isNetwork ? (document.getElementById('wo-assigned-names')?.value.trim() || '') : '';

  const prioSelect = document.getElementById('wo-priority');
  const selectedPriority = prioSelect?.value || 'media';
  if (isNetwork && isNetworkModemDetailCategory(category) && !['media', 'alta', 'muy_alta'].includes(selectedPriority)) {
    if (prioSelect) {
      prioSelect.value = 'media';
      updateWOPriorityReminderHint();
    }
    return showWOFieldError('wo-priority', 'Los detalles de módem en Detalles de red deben tener prioridad Media o superior.');
  }
  const customReminderMins = isNetwork ? parseInt(document.getElementById('wo-priority-minutes')?.value, 10) : undefined;
  if (isNetwork && !isNaN(customReminderMins) && customReminderMins > 0 && typeof setPriorityReminderMinutes === 'function') {
    setPriorityReminderMinutes({ [selectedPriority]: customReminderMins });
  }

  // Antena asignada vinculada para órdenes físicas
  let linkedEquipmentId = '';
  let linkedEquipmentName = '';
  if (!isNetwork && !isResidential) {
    if (equipment?.id) {
      linkedEquipmentId = equipment.id;
      linkedEquipmentName = equipment.name || '';
    } else if (node?.id) {
      const linked = getNodeLinkedEquipment(node.id);
      if (linked.length) {
        linkedEquipmentId = linked.map(e => e.id).join(',');
        linkedEquipmentName = linked.map(e => e.name || e.ip || 'Antena').join(', ');
      }
    }
    if (!linkedEquipmentId && document.getElementById('wo-equipment-id')?.value) {
      linkedEquipmentId = document.getElementById('wo-equipment-id').value;
    }
    if (!linkedEquipmentName && document.getElementById('wo-equipment')?.value) {
      linkedEquipmentName = document.getElementById('wo-equipment').value;
    }
  }

  const payload = {
    clientName: (targetIsAttention && isNetwork)
      ? (document.getElementById('wo-client')?.value.trim() || 'Atención a clientes')
      : document.getElementById('wo-client').value.trim(),
    clientPhone: document.getElementById('wo-phone')?.value.trim() || '',
    detailLocation: document.getElementById('wo-location')?.value.trim() || '',
    category,
    detailKind: isNetwork ? 'network' : (kindVal === 'residential' ? 'residential' : 'physical'),
    targetRole,
    originRole,
    assignedUserId,
    assignedUserName,
    assignedUserRole: isNetwork ? (targetIsAttention ? 'atencion_clientes' : 'soporte') : '',
    title: effectiveDetail,
    description: isResidential ? (specificDetail || effectiveDetail) : specificDetail,
    nodeId: node?.id || '',
    nodeCode: node?.nodeCode || typedNode || '',
    nodeName: node ? getNodeLabel(node) : typedNode,
    town: node?.town || typedNode || '',
    region: region || node?.zone || 'General',
    visitType: isResidential ? (isResidentialInstallation ? residentialType : category) : ((!isNetwork && document.getElementById('wo-type')?.value) ? document.getElementById('wo-type').value : (isNetwork && !targetIsAttention && document.getElementById('wo-type')?.value ? document.getElementById('wo-type').value : 'comunidad')),
    priority: selectedPriority,
    reminderIntervalMin: (!isNaN(customReminderMins) && customReminderMins > 0) ? customReminderMins : undefined,
    // Para órdenes de NODO solo guardamos lat/lng cuando el usuario capturó ubicación válida.
    // No usamos la ubicación del nodo porque la orden puede ser de un cliente o referencia distinta.
    lat: parsed.lat || '',
    lng: parsed.lng || '',
    status: existingWO?.status || 'pendiente',
    equipmentId: linkedEquipmentId,
    equipmentName: linkedEquipmentName
  };
  const existingReport = existingWO?.technicianReport;
  if (woEvidencePhotos.length || existingReport) {
    payload.evidencePhotos = woEvidencePhotos.slice();
    payload.technicianReport = {
      ...(existingReport || {}),
      result: existingReport?.result || 'pendiente',
      evidencePhotos: woEvidencePhotos.slice(),
      evidencePhoto: woEvidencePhotos[0] || ''
    };
  }

  let savedOrder;
  if (editingWOId) {
    const w = (state.workOrders || []).find(x => x.id === editingWOId);
    if (!w) return;
    if (!canEditOrder(w)) {
      notify('Acción no permitida: Solo el usuario que creó este detalle puede editarlo.', 'err');
      return;
    }
    const oldAssigneeId = w.assignedUserId || '';
    const oldAssigneeName = w.assignedUserName || '';
    const newAssigneeId = payload.assignedUserId || '';
    const newAssigneeName = payload.assignedUserName || '';

    // Reasignación de quién contestará/atenderá el detalle
    if (isNetwork && (oldAssigneeId !== newAssigneeId || oldAssigneeName !== newAssigneeName)) {
      w.reviewOpenedById = '';
      w.reviewOpenedByName = '';
      w.reviewOpenedByUsername = '';
      w.reviewOpenedAt = '';
      const reassignLabel = newAssigneeName ? `Reasignado a ${newAssigneeName}` : 'Reasignado al equipo general';
      appendSharedNetworkFollowUp(w, 'reasignado', 'Reasignación de atención', reassignLabel);
    }

    Object.assign(w, payload, { updatedAt: new Date().toISOString() });
    savedOrder = w;
    setUpdatedAudit(w, 'modificó orden');
  } else {
    const newOrder = { id: gid('wo'), createdAt: new Date().toISOString(), ...payload };
    if (copyingWOFromId) newOrder.sourceOrderId = copyingWOFromId;
    newOrder.folio = getOrderFolio(newOrder);
    setCreatedAudit(newOrder, 'agregó orden');
    state.workOrders.push(newOrder);
    savedOrder = newOrder;
  }

  const ok = await saveRecord('workOrders', savedOrder);
  if (!ok) return;

  CM('wo-mo');

  try {
    if (typeof broadcastNetworkOrderChange === 'function') {
      broadcastNetworkOrderChange(savedOrder, editingWOId ? 'updated' : 'new_order');
    }
  } catch (e) {
    console.warn('broadcastNetworkOrderChange error:', e);
  }

  if (!editingWOId) {
    const search = document.getElementById('wo-search');
    if (search) search.value = '';
    Object.values(activeOrderFilters).forEach(values => values.clear());
    const sort = document.getElementById('wo-sort');
    if (sort) sort.value = activeOrderDetailKind === 'physical' ? 'priority' : 'newest';
    orderCurrentPage = 1;
    renderActiveOrderFilters();
    renderOrderFilterMenus();
  }
  notify(editingWOId ? 'Detalle actualizado y sincronizado.' : 'Detalle creado y visible en la lista.');
  await loadOrderPage({ scroll: !editingWOId });
}

function orderFilters() {
  return {
    q: normalizeName(document.getElementById('wo-search')?.value || ''),
    status: activeOrderFilters.status,
    type: activeOrderFilters.type,
    date: activeOrderFilters.date,
    assignee: activeOrderFilters.assignee,
    zone: activeOrderFilters.zone,
    priority: activeOrderFilters.priority,
    category: activeOrderFilters.category,
    creator: activeOrderFilters.creator,
    onlyMyAssignments: filterOnlyMyAssignments,
    sort: document.getElementById('wo-sort')?.value || 'priority'
  };
}

function getNetworkOrderTurnGroup(order) {
  const status = String(order?.status || 'pendiente').toLowerCase();
  if (status === 'completada' || status === 'concluido' || status === 'done') {
    return { group: 'done', rank: 2, label: 'Concluidos' };
  }
  const kind = typeof getOrderDetailKind === 'function' ? getOrderDetailKind(order) : (order?.detailKind || 'physical');
  if (kind !== 'network') {
    return { group: 'my_action', rank: 0, label: 'Activos' };
  }

  const pendingAction = typeof getOrderPendingUserAction === 'function'
    ? getOrderPendingUserAction(order)
    : (typeof getNetworkPendingActionMeta === 'function' ? getNetworkPendingActionMeta(order) : null);

  if (pendingAction?.requiresMyAction) {
    return { group: 'my_action', rank: 0, label: 'Pendientes de tu acción' };
  }
  if (pendingAction?.waitingOther) {
    return { group: 'other_area', rank: 1, label: 'Corresponde a otra área' };
  }

  const isSoporte = typeof userHasRole === 'function' && userHasRole('soporte');
  const isAtencion = typeof userHasRole === 'function' && userHasRole('atencion_clientes');
  const isAdmin = typeof userHasRole === 'function' && userHasRole('administrador', 'admin');
  const isSentToAttention = typeof isNetworkSupportToAttention === 'function' ? isNetworkSupportToAttention(order) : false;
  const belongsToAttention = isSentToAttention;

  if (isAtencion && !isSoporte && !isAdmin) {
    return belongsToAttention
      ? { group: 'my_action', rank: 0, label: 'Pendientes de tu acción' }
      : { group: 'other_area', rank: 1, label: 'Corresponde a otra área (Soporte técnico)' };
  }
  if (isSoporte && !isAtencion && !isAdmin) {
    return !belongsToAttention
      ? { group: 'my_action', rank: 0, label: 'Pendientes de tu acción' }
      : { group: 'other_area', rank: 1, label: 'Corresponde a otra área (Atención a clientes)' };
  }

  // Administrador ve los activos que requieren atención arriba y en espera abajo
  if (status === 'resuelto_soporte' || status === 'no_realizado' || status === 'revisado') {
    return { group: 'other_area', rank: 1, label: 'En espera de confirmación' };
  }
  return { group: 'my_action', rank: 0, label: 'Pendientes de atención' };
}

function getOrderLifecycleRank(order) {
  const status = String(order?.status || 'pendiente').toLowerCase();
  // 3° Al final de todo: Concluidos
  if (status === 'completada' || status === 'concluido' || status === 'done') return 3;

  const pendingAction = typeof getOrderPendingUserAction === 'function'
    ? getOrderPendingUserAction(order)
    : (typeof getNetworkPendingActionMeta === 'function' ? getNetworkPendingActionMeta(order) : null);

  const kind = typeof getOrderDetailKind === 'function' ? getOrderDetailKind(order) : (order?.detailKind || 'physical');
  if (kind === 'network') {
    const turn = getNetworkOrderTurnGroup(order);
    if (turn.group === 'my_action') {
      return pendingAction?.requiresMyAction ? 0 : 1;
    }
    if (turn.group === 'other_area') {
      return 2;
    }
    return 3;
  }

  // 2° En medio: los que faltan por responder/confirmar de la otra parte
  if (pendingAction?.waitingOther || status === 'resuelto_soporte' || status === 'no_realizado' || status === 'revisado') {
    return 2;
  }

  // 1° Al inicio: los que faltan por resolver (acción requerida por mí, pendientes, en revisión o devueltos)
  if (pendingAction?.requiresMyAction) return 0;
  return 1;
}

function getOrderStatusSortRank(order) {
  const status = String(order?.status || 'pendiente').toLowerCase();
  if (status === 'completada' || status === 'concluido' || status === 'done') return 5;

  const pendingAction = typeof getOrderPendingUserAction === 'function'
    ? getOrderPendingUserAction(order)
    : (typeof getNetworkPendingActionMeta === 'function' ? getNetworkPendingActionMeta(order) : null);

  const kind = typeof getOrderDetailKind === 'function' ? getOrderDetailKind(order) : (order?.detailKind || 'physical');
  if (kind === 'network') {
    const turn = getNetworkOrderTurnGroup(order);
    if (turn.group === 'other_area') return 3;
    if (pendingAction?.requiresMyAction) return 0;
    if (status === 'devuelto_soporte') return 1;
    return 2;
  }

  if (pendingAction?.waitingOther || status === 'resuelto_soporte' || status === 'no_realizado' || status === 'revisado') {
    return 3;
  }
  if (pendingAction?.requiresMyAction) return 0;
  if (status === 'devuelto_soporte') return 1;
  return 2;
}

function getOrderPriorityRank(order) {
  const prio = String(order?.priority || 'media').toLowerCase();
  if (prio === 'muy_alta') return 0;
  if (prio === 'alta') return 1;
  if (prio === 'media') return 2;
  return 3;
}

function getOrderConcludedTimestamp(order) {
  return new Date(order?.completedAt || order?.updatedAt || order?.createdAt || 0).getTime();
}

function comparePhysicalOrders(a, b, sort = 'priority') {
  const date = order => new Date(order.createdAt || order.updatedAt || 0).getTime() || 0;
  const text = value => String(value || '').toLowerCase();
  const compareText = (left, right) => left < right ? -1 : left > right ? 1 : 0;
  const dateDifference = date(b) - date(a);
  if (sort === 'newest' && dateDifference) return dateDifference;
  if (sort === 'oldest' && dateDifference) return -dateDifference;
  if (sort === 'priority_desc' || sort === 'priority_asc') {
    const pDiff = getOrderPriorityRank(a) - getOrderPriorityRank(b);
    if (pDiff) return sort === 'priority_asc' ? -pDiff : pDiff;
    return dateDifference || compareText(String(a.id), String(b.id));
  }
  if (sort === 'status' || sort === 'status_desc') {
    const statusRank = order => ['completada', 'concluido', 'done'].includes(order.status) ? 5 : ['resuelto_soporte', 'no_realizado', 'revisado'].includes(order.status) ? 3 : order.status === 'devuelto_soporte' ? 1 : 2;
    const statusDifference = statusRank(a) - statusRank(b);
    if (statusDifference) return sort === 'status_desc' ? -statusDifference : statusDifference;
  }
  if (sort === 'zone' || sort === 'zone_asc' || sort === 'zone_desc') {
    const zKey = order => text((typeof getOrderTarget === 'function' ? getOrderTarget(order)?.zone : '') || order.region || '');
    const zDiff = compareText(zKey(a), zKey(b));
    if (zDiff) return sort === 'zone_desc' ? -zDiff : zDiff;
  }
  if (sort === 'town' || sort === 'town_desc' || sort === 'client' || sort === 'client_desc') {
    const isClient = sort === 'client' || sort === 'client_desc';
    const isDesc = sort === 'town_desc' || sort === 'client_desc';
    const key = order => text(isClient ? order.clientName : order.town || order.nodeName || order.nodeCode);
    const difference = compareText(key(a), key(b));
    if (difference) return isDesc ? -difference : difference;
  }
  const priorityDifference = getOrderPriorityRank(a) - getOrderPriorityRank(b);
  if (priorityDifference) return priorityDifference;
  const antennaRank = order => !order.nodeId && (order.equipmentId || order.equipmentName) ? 0 : 1;
  const antennaDifference = antennaRank(a) - antennaRank(b);
  if (antennaDifference) return antennaDifference;
  const place = order => text(order.equipmentName || order.nodeName || order.town || '');
  const placeDifference = compareText(place(a), place(b));
  if (placeDifference) return placeDifference;
  const groupDifference = compareText(String(a.equipmentId || a.nodeId || ''), String(b.equipmentId || b.nodeId || ''));
  return groupDifference || dateDifference || compareText(String(a.id), String(b.id));
}

function getOrderColumnSortState(col, sortValue) {
  const sort = String(sortValue || 'priority');
  if (col === 'zone') return sort === 'zone' || sort === 'zone_asc' ? 'asc' : (sort === 'zone_desc' ? 'desc' : 'none');
  if (col === 'place') return sort === 'town' ? 'asc' : (sort === 'town_desc' ? 'desc' : 'none');
  if (col === 'client') return sort === 'client' ? 'asc' : (sort === 'client_desc' ? 'desc' : 'none');
  if (col === 'date') return sort === 'oldest' ? 'asc' : (sort === 'newest' ? 'desc' : 'none');
  if (col === 'priority') return sort === 'priority_asc' ? 'asc' : (sort === 'priority_desc' ? 'desc' : 'none');
  if (col === 'status') return sort === 'status' ? 'asc' : (sort === 'status_desc' ? 'desc' : 'none');
  return 'none';
}

function toggleOrderColumnSort(col) {
  const sortSelect = document.getElementById('wo-sort');
  if (!sortSelect) return;
  const current = sortSelect.value || 'priority';
  let next = current;
  if (col === 'zone') {
    next = (current === 'zone' || current === 'zone_asc') ? 'zone_desc' : 'zone';
  } else if (col === 'place') {
    next = current === 'town' ? 'town_desc' : 'town';
  } else if (col === 'client') {
    next = current === 'client' ? 'client_desc' : 'client';
  } else if (col === 'date') {
    next = current === 'newest' ? 'oldest' : 'newest';
  } else if (col === 'priority') {
    next = current === 'priority_desc' ? 'priority_asc' : 'priority_desc';
  } else if (col === 'status') {
    next = current === 'status' ? 'status_desc' : 'status';
  } else {
    return;
  }
  sortSelect.value = next;
  orderCurrentPage = 1;
  if (typeof renderWOs === 'function') renderWOs();
  void loadOrderPage();
}

function renderPhysicalOrderDates(order) {
  const dateLine = (label, value) => value ? `<div><span>${label}:</span> <time datetime="${orderEscape(value)}">${orderEscape(formatOrderDate(value))}</time></div>` : '';
  return `<div class="order-physical-dates">${dateLine('Registro', order.createdAt)}${order.updatedAt && order.updatedAt !== order.createdAt ? dateLine('Edición', order.updatedAt) : ''}${order.status === 'completada' ? dateLine('Solución', order.completedAt || order.technicianReport?.completedAt) : ''}</div>`;
}

function filteredOrders() {
  const currentActor = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
  const actorId = String(currentActor?.id || '').toLowerCase();
  const actorName = normalizeName(currentActor?.name || currentActor?.username || '');

  const rawList = (state.workOrders || []).filter(w => {
    if (w.deletedAt) return false;
    const matchesMirroredRes = activeOrderDetailKind === 'residential'
      && typeof matchesResidentialView === 'function'
      && matchesResidentialView(w, residentialView);
    if (!matchesMirroredRes && getOrderDetailKind(w) !== activeOrderDetailKind) return false;
    if (activeOrderDetailKind === 'residential' && !matchesMirroredRes) return false;

    // Filtro "Mis detalles"
    // Solo los que faltan por resolver (sin envíos) o los que faltan por confirmar de este lado (solo en red)
    if (filterOnlyMyAssignments && activeOrderDetailKind === 'network') {
      const st = String(w.status || 'pendiente').toLowerCase();
      const isCompleted = st === 'completada' || st === 'concluido' || st === 'done';
      if (isCompleted) return false;

      if (typeof isOrderPendingForUser === 'function') {
        if (!isOrderPendingForUser(w, currentActor)) return false;
      } else {
        const isMine = (typeof isOrderAssignedToUser === 'function' && isOrderAssignedToUser(w, currentActor)) ||
          (w.assignedUserId && String(w.assignedUserId).toLowerCase().includes(actorId)) ||
          (w.assignedUserName && normalizeName(w.assignedUserName).includes(actorName)) ||
          (w.reviewOpenedById && String(w.reviewOpenedById).toLowerCase() === actorId);
        if (!isMine) return false;
      }
    }

    // Filtro por estado
    if (activeOrderFilters.status && activeOrderFilters.status.size > 0) {
      const st = String(w.status || 'pendiente').toLowerCase();
      const isCompletedSt = st === 'completada' || st === 'concluido' || st === 'done';
      const isUnresolvable = typeof isConfirmedUnresolvableOrder === 'function' && isConfirmedUnresolvableOrder(w);
      const matchesStatus = [...activeOrderFilters.status].some(s => {
        const sel = String(s).toLowerCase();
        if (sel === 'no_realizable' || sel === 'no_realizado') return st === 'no_realizado' || (isCompletedSt && isUnresolvable);
        if (sel === 'completada') return isCompletedSt && !isUnresolvable;
        if (sel === st) return true;
        if (sel === 'resuelto_soporte' && (st === 'resuelto' || st === 'por_confirmar')) return true;
        return false;
      });
      if (!matchesStatus) return false;
    }

    // Filtro por tipo de instalación (residenciales)
    if (activeOrderFilters.type && activeOrderFilters.type.size > 0) {
      const vt = String(w.visitType || w.type || '').toLowerCase();
      const costRaw = String(w.technicianReport?.residentialInstallation?.installationCost ?? '').trim().toUpperCase();
      const matchesType = [...activeOrderFilters.type].some(sel => {
        if (sel === 'instalacion_otro') {
          return (vt !== 'instalacion_1500' && vt !== 'instalacion_2500') || (costRaw !== '' && costRaw !== '1500' && costRaw !== '2500');
        }
        return vt === String(sel).toLowerCase();
      });
      if (!matchesType) return false;
    }

    // Filtro por asignación
    if (activeOrderFilters.assignee && activeOrderFilters.assignee.size > 0) {
      const hasAssigneeMatch = [...activeOrderFilters.assignee].some(selId => {
        if (selId === 'unassigned') {
          return !w.assignedUserId && !w.assignedUserName;
        }
        return (w.assignedUserId && String(w.assignedUserId).includes(selId)) ||
          (w.assignedUserName && normalizeName(w.assignedUserName).includes(normalizeName(selId)));
      });
      if (!hasAssigneeMatch) return false;
    }

    // Filtro por fecha
    if (activeOrderFilters.date && activeOrderFilters.date.size > 0) {
      const orderDate = new Date(w.createdAt || w.updatedAt || 0);
      const matchesDate = [...activeOrderFilters.date].some(dOpt => {
        const now = new Date();
        if (dOpt === 'today') {
          return orderDate.toDateString() === now.toDateString();
        }
        if (dOpt === 'yesterday') {
          const y = new Date();
          y.setDate(y.getDate() - 1);
          return orderDate.toDateString() === y.toDateString();
        }
        if (dOpt === 'last7') {
          return (now.getTime() - orderDate.getTime()) <= 7 * 86400000;
        }
        if (dOpt === 'last30') {
          return (now.getTime() - orderDate.getTime()) <= 30 * 86400000;
        }
        if (dOpt === 'this_month') {
          return orderDate.getFullYear() === now.getFullYear() && orderDate.getMonth() === now.getMonth();
        }
        if (dOpt.startsWith('range:') || dOpt.includes('_')) {
          const parts = dOpt.replace('range:', '').split('_');
          const dFrom = parts[0] ? new Date(parts[0] + 'T00:00:00') : null;
          const dTo = parts[1] ? new Date(parts[1] + 'T23:59:59.999') : null;
          const t = orderDate.getTime();
          if (dFrom && dTo) return t >= dFrom.getTime() && t <= dTo.getTime();
          if (dFrom) return t >= dFrom.getTime();
          if (dTo) return t <= dTo.getTime();
          return false;
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(dOpt)) {
          const dt = new Date(dOpt + 'T00:00:00');
          return orderDate.toDateString() === dt.toDateString();
        }
        return false;
      });
      if (!matchesDate) return false;
    }

    return true;
  });

  const activeSort = document.getElementById('wo-sort')?.value || 'priority';
  const orderTimestamp = o => new Date(o?.createdAt || o?.updatedAt || 0).getTime() || 0;
  const zoneKey = o => String((typeof getOrderTarget === 'function' ? getOrderTarget(o)?.zone : '') || o?.region || '').toLowerCase();

  return rawList.slice().sort((a, b) => {
    if (activeOrderDetailKind === 'physical') return comparePhysicalOrders(a, b, activeSort);

    // 1° Mantener siempre la agrupación lógica de flujo (Pendientes de tu acción -> Corresponde a otra área -> Concluidos),
    // salvo al invertir explícitamente por Estado (Concluidos primero).
    // Para ordenamientos explícitos de columna dentro de cada bloque se agrupa por sección visual (turnGroup).
    const rankA = activeSort === 'status' || activeSort === 'status_desc'
      ? getOrderStatusSortRank(a)
      : (activeSort === 'priority' ? getOrderLifecycleRank(a) : getNetworkOrderTurnGroup(a).rank);
    const rankB = activeSort === 'status' || activeSort === 'status_desc'
      ? getOrderStatusSortRank(b)
      : (activeSort === 'priority' ? getOrderLifecycleRank(b) : getNetworkOrderTurnGroup(b).rank);
    if (rankA !== rankB) return activeSort === 'status_desc' ? (rankB - rankA) : (rankA - rankB);

    // 2° Dentro de cada grupo, aplicar el orden seleccionado por columna (Fecha, Prioridad, Estado, Zona, Lugar o Cliente)
    if (activeSort === 'newest') return orderTimestamp(b) - orderTimestamp(a);
    if (activeSort === 'oldest') return orderTimestamp(a) - orderTimestamp(b);
    if (activeSort === 'priority_desc' || activeSort === 'priority_asc') {
      const pDiff = getOrderPriorityRank(a) - getOrderPriorityRank(b);
      if (pDiff !== 0) return activeSort === 'priority_asc' ? -pDiff : pDiff;
      return orderTimestamp(b) - orderTimestamp(a);
    }
    if (activeSort === 'status' || activeSort === 'status_desc') {
      const statusCmp = getOrderStatusSortRank(a) - getOrderStatusSortRank(b);
      if (statusCmp !== 0) return activeSort === 'status_desc' ? -statusCmp : statusCmp;
      const pDiff = getOrderPriorityRank(a) - getOrderPriorityRank(b);
      if (pDiff !== 0) return pDiff;
      return orderTimestamp(b) - orderTimestamp(a);
    }
    if (activeSort === 'zone' || activeSort === 'zone_asc' || activeSort === 'zone_desc') {
      const zDiff = zoneKey(a).localeCompare(zoneKey(b), 'es');
      if (zDiff !== 0) return activeSort === 'zone_desc' ? -zDiff : zDiff;
      return (getOrderPriorityRank(a) - getOrderPriorityRank(b)) || (orderTimestamp(b) - orderTimestamp(a));
    }
    if (activeSort === 'town' || activeSort === 'town_desc') {
      const tDiff = (getOrderTown(a) || '').localeCompare(getOrderTown(b) || '', 'es');
      if (tDiff !== 0) return activeSort === 'town_desc' ? -tDiff : tDiff;
      return orderTimestamp(b) - orderTimestamp(a);
    }
    if (activeSort === 'client' || activeSort === 'client_desc') {
      const cDiff = (a.clientName || '').localeCompare(b.clientName || '', 'es');
      if (cDiff !== 0) return activeSort === 'client_desc' ? -cDiff : cDiff;
      return orderTimestamp(b) - orderTimestamp(a);
    }

    const isDoneA = String(a?.status || '').toLowerCase() === 'completada';
    const isDoneB = String(b?.status || '').toLowerCase() === 'completada';
    if (isDoneA && isDoneB) {
      return getOrderConcludedTimestamp(b) - getOrderConcludedTimestamp(a);
    }

    const resentA = (a.status === 'pendiente' && a.lastResentAt) ? 0 : 1;
    const resentB = (b.status === 'pendiente' && b.lastResentAt) ? 0 : 1;
    if (resentA !== resentB) return resentA - resentB;

    const prioA = getOrderPriorityRank(a);
    const prioB = getOrderPriorityRank(b);
    if (prioA !== prioB) return prioA - prioB;

    return orderTimestamp(b) - orderTimestamp(a);
  });
}

function getOrderTown(order) {
  return getOrderNode(order)?.town || order.town || order.nodeName || order.nodeCode || '';
}

function renderOrderStats() {
  const all = (state.workOrders || []).filter(w => !w.deletedAt);
  const isPhysicalExcluded = w => typeof isNonRealDetailCategory === 'function'
    ? isNonRealDetailCategory(w?.category)
    : PHYSICAL_STATS_EXCLUDED_CATEGORIES.has(String(w?.category || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  const counted = activeOrderDetailKind === 'physical'
    ? all.filter(w => !isPhysicalExcluded(w))
    : all;
  const remote = window.netopsPageMeta?.operations?.stats || {};
  const set = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };
  const pendingValue = Number.isFinite(Number(remote.pending))
    ? Number(remote.pending)
    : counted.filter(w => isOpenOrder(w) && !['no_realizado', 'concluido', 'cancelada', 'eliminada'].includes(String(w.status || '').toLowerCase())).length;
  const excludedPendingValue = Number.isFinite(Number(remote.excludedPending))
    ? Number(remote.excludedPending)
    : (activeOrderDetailKind === 'physical'
      ? all.filter(w => isPhysicalExcluded(w) && isOpenOrder(w) && !['no_realizado', 'concluido', 'cancelada', 'eliminada'].includes(String(w.status || '').toLowerCase())).length
      : 0);
  set('wo-total', Number.isFinite(Number(remote.total)) ? Number(remote.total) : counted.length);
  set('wo-pending', pendingValue);
  const pendingCard = document.getElementById('wo-stat-pending-card');
  if (pendingCard) {
    pendingCard.title = (activeOrderDetailKind === 'physical' && excludedPendingValue > 0)
      ? `Pendientes reales contabilizados: ${pendingValue} (ya se restaron ${excludedPendingValue} registro${excludedPendingValue === 1 ? '' : 's'} de categorías que no cuentan como detalle).`
      : 'Detalles pendientes actuales';
  }
  set('wo-critical', Number.isFinite(Number(remote.critical)) ? Number(remote.critical) : counted.filter(w => isOpenOrder(w) && !['no_realizado', 'concluido', 'cancelada', 'eliminada'].includes(String(w.status || '').toLowerCase()) && (w.priority === 'muy_alta' || w.priority === 'alta')).length);
  set('wo-done', Number.isFinite(Number(remote.done)) ? Number(remote.done) : counted.filter(w => w.status === 'completada').length);

  // En Detalles físicos mostrar el contador de Detalles de red (sin mezclarlos en la tabla)
  const networkRefCard = document.getElementById('wo-stat-network-ref-card');
  const networkRefEl = document.getElementById('wo-network-ref');
  const networkOrders = all.filter(w => w.detailKind === 'network');
  if (networkRefCard && networkRefEl) {
    const showNetRef = activeOrderDetailKind === 'physical';
    networkRefCard.hidden = !showNetRef;
    networkRefCard.style.display = showNetRef ? '' : 'none';
    if (showNetRef) {
      const remoteNet = window.netopsPageMeta?.operations?.networkStats;
      const netPending = Number.isFinite(Number(remoteNet?.pending))
        ? Number(remoteNet.pending)
        : networkOrders.filter(w => isOpenOrder(w) && w.status !== 'resuelto_soporte').length;
      networkRefEl.textContent = String(netPending);
      networkRefCard.title = `Detalles de red pendientes: ${netPending} (solo referencia; no se listan en esta tabla). Haz clic para abrir Detalles de red.`;
    }
  }

  // En Residenciales mostrar: instalaciones pendientes, instalados y total de detalles residenciales
  const resPendingCard = document.getElementById('wo-stat-res-pending-card');
  const resInstalledCard = document.getElementById('wo-stat-res-installed-card');
  const resDetailsCard = document.getElementById('wo-stat-res-details-card');
  const showResStats = activeOrderDetailKind === 'residential';
  [resPendingCard, resInstalledCard, resDetailsCard].forEach(card => {
    if (card) {
      card.hidden = !showResStats;
      card.style.display = showResStats ? '' : 'none';
    }
  });
  if (showResStats) {
    const resOrders = all.filter(w => getOrderDetailKind(w) === 'residential');
    const resDetailsOrders = all.filter(w =>
      (getOrderDetailKind(w) === 'residential' && w.category !== 'instalacion_residencial')
      || isMirroredNetworkModemOrder(w)
    );
    const pendingInstallCount = Number.isFinite(Number(remote.pendingInstallations))
      ? Number(remote.pendingInstallations)
      : resOrders.filter(w => w.category === 'instalacion_residencial' && w.status !== 'completada').length;
    const installedTotalCount = Number.isFinite(Number(remote.installedTotal))
      ? Number(remote.installedTotal)
      : resOrders.filter(w => w.category === 'instalacion_residencial' && w.status === 'completada').length;
    const detailsTotalCount = Number.isFinite(Number(remote.detailsTotal))
      ? Number(remote.detailsTotal)
      : resDetailsOrders.length;
    const detailsPendingCount = Number.isFinite(Number(remote.detailsPending))
      ? Number(remote.detailsPending)
      : resDetailsOrders.filter(w => isOpenOrder(w)).length;
    set('wo-res-pending', pendingInstallCount);
    set('wo-res-installed', installedTotalCount);
    set('wo-res-details', detailsTotalCount);
    if (resDetailsCard) {
      resDetailsCard.title = `Detalles residenciales: ${detailsTotalCount} totales (${detailsPendingCount} pendientes). Haz clic para ver Detalles.`;
    }
    if (!Number.isFinite(Number(remote.total))) {
      set('wo-total', pendingInstallCount + installedTotalCount + detailsTotalCount);
    }
  }

  // Contadores personales para Soporte y Atención
  const currentActor = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
  const actorId = String(currentActor.id || '').toLowerCase();
  const actorName = normalizeName(currentActor.name || currentActor.username || '');

  const myPending = all.filter(w => !w.deletedAt && (typeof isOrderPendingForUser === 'function' ? isOrderPendingForUser(w, currentActor) : false)).length;

  const myDone = networkOrders.filter(w => {
    if (w.status !== 'completada' && w.status !== 'resuelto_soporte') return false;
    const rep = w.technicianReport || {};
    const repId = String(rep.completedById || rep.completedBy || '').toLowerCase();
    const repName = normalizeName(rep.completedByName || w.completedByName || '');
    if (actorId && repId && repId === actorId) return true;
    if (actorName && repName && repName === actorName) return true;
    const followUps = Array.isArray(w.followUps) ? w.followUps : [];
    return followUps.some(f => (f.action === 'solved' || f.action === 'concluded') && ((f.byId && String(f.byId).toLowerCase() === actorId) || (normalizeName(f.byName || '') === actorName)));
  }).length;

  set('wo-my-pending', myPending);
  set('wo-my-done', myDone);
  const myPendingCard = document.getElementById('wo-stat-my-pending-card');
  const myDoneCard = document.getElementById('wo-stat-my-done-card');
  const isNetwork = activeOrderDetailKind === 'network';
  const isAdmin = typeof userHasRole === 'function' && userHasRole('administrador', 'admin');
  const isSupportOrAttention = typeof userHasRole === 'function' && (userHasRole('soporte') || userHasRole('atencion_clientes') || isAdmin);
  if (myPendingCard) myPendingCard.style.display = (isNetwork && isSupportOrAttention) ? '' : 'none';
  if (myDoneCard) myDoneCard.style.display = (isNetwork && isSupportOrAttention) ? '' : 'none';
  const myDetailsBadge = document.getElementById('wo-my-details-count');
  if (myDetailsBadge) {
    myDetailsBadge.textContent = String(myPending);
    myDetailsBadge.style.display = myPending > 0 ? 'inline-flex' : 'none';
  }
  const counterpartyPending = networkOrders.filter(w => !w.deletedAt && (typeof isOrderWaitingCounterparty === 'function' ? isOrderWaitingCounterparty(w, currentActor) : false)).length;
  const counterpartyBadge = document.getElementById('wo-pending-counterparty-count');
  if (counterpartyBadge) {
    counterpartyBadge.textContent = String(counterpartyPending);
    counterpartyBadge.style.display = counterpartyPending > 0 ? 'inline-flex' : 'none';
  }
  if (typeof updateOrderFiltersForDetailKind === 'function') {
    updateOrderFiltersForDetailKind();
  }
}

async function markWODone(id) {
  const w = (state.workOrders || []).find(x => x.id === id);
  if (!w) return;
  if (w.detailKind === 'residential' && w.category === 'instalacion_residencial') {
    return openResidentialCompletion(id);
  }
  const auditStart = Array.isArray(state.auditLog) ? state.auditLog.length : 0;
  if (w.status !== 'completada' && (w.detailKind === 'network' || userHasRole('administrador', 'admin', 'atencion_clientes'))) {
    openAdminDetailCompletion(w, async completion => {
      if (completion.withInformation) {
        w.clientName = completion.clientName;
        w.clientPhone = completion.clientPhone;
        w.detailLocation = completion.detailLocation;
      }
      if (completion.technicianReport) w.technicianReport = { ...(w.technicianReport || {}), ...completion.technicianReport };
      w.status = 'completada';
      w.completedAt = completion.completedAt || new Date().toISOString();
      w.lastResentAt = '';
      appendOrderFollowUp(w, 'solved', 'Solucionado', completion.note || '');
      setUpdatedAudit(w, completion.withInformation ? 'completó orden con información' : 'marcó lista orden');
      const saved = await saveRecordWithAudit('workOrders', w, auditStart);
      if (!saved) { notify('No se pudo guardar en la nube. Intenta de nuevo.', 'err'); return false; }
      try {
        if (typeof broadcastNetworkOrderChange === 'function') {
          broadcastNetworkOrderChange(w, 'confirmed');
        }
      } catch (e) { }
      await loadOrderPage();
      notify(completion.withInformation ? 'Información guardada y orden completada' : 'Orden completada');
      return true;
    }, w.detailKind === 'network' ? {
      forceInformation: true,
      freshEvidence: true,
      requireEvidence: true,
      hideSolution: true,
      subtitle: 'Adjunta una captura donde el cliente confirme que el servicio mejoró antes de solucionar.',
      evidenceTitle: 'Captura de confirmación del cliente <span>Obligatoria</span>',
      evidenceHelp: 'Sube o pega una captura del mensaje donde el cliente confirme que mejoró. Esta evidencia es obligatoria.',
      evidenceError: 'Adjunta la captura donde el cliente confirma que el servicio mejoró.'
    } : {});
    return;
  }
  w.status = 'completada';
  w.completedAt = new Date().toISOString();
  w.lastResentAt = '';
  appendOrderFollowUp(w, 'solved', 'Solucionado');
  setUpdatedAudit(w, 'marcó lista orden');
  await saveRecordWithAudit('workOrders', w, auditStart);
  try {
    if (typeof broadcastNetworkOrderChange === 'function') {
      broadcastNetworkOrderChange(w, 'confirmed');
    }
  } catch (e) { }
  await loadOrderPage();
}

async function reopenCompletedWO(id) {
  const w = (state.workOrders || []).find(x => x.id === id && !x.deletedAt);
  if (!w) return notify('No se encontró el detalle solicitado.', 'err');
  if (w.status !== 'completada' && w.status !== 'no_realizado') {
    return notify('El detalle no se encuentra en estado concluido.', 'warn');
  }

  const isSentToAttention = isNetworkSupportToAttention(w);
  const currentUser = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
  const isCreator = typeof isOrderCreator === 'function' ? isOrderCreator(w, currentUser) : (
    Boolean(currentUser && (
      (w.createdById && String(w.createdById).trim() === String(currentUser.id).trim()) ||
      (w.createdByUsername && String(w.createdByUsername).toLowerCase().trim() === String(currentUser.username || '').toLowerCase().trim()) ||
      (w.createdByName && String(w.createdByName).toLowerCase().trim() === String(currentUser.name || '').toLowerCase().trim())
    ))
  );
  const isAdmin = userHasRole('administrador', 'admin');
  const isSoporte = userHasRole('administrador', 'admin', 'soporte');
  const isAtencion = userHasRole('atencion_clientes');

  // Regla institucional:
  // Quien creó el reporte SIEMPRE puede reabrirlo (al igual que el Administrador).
  // Si no es el creador ni administrador, solo el área solicitante puede reabrir lo que envió a la contraparte.
  if (!isAdmin && !isCreator) {
    if (w.detailKind === 'network') {
      if (isSentToAttention && !isSoporte) {
        return notify('Acción restringida: Únicamente el creador del reporte o personal autorizado de Soporte puede reabrirlo.', 'warn');
      }
      if (!isSentToAttention && !isAtencion) {
        return notify('Acción restringida: Únicamente el creador del reporte o personal autorizado de Atención a clientes puede reabrirlo.', 'warn');
      }
    } else {
      if (!isSoporte && !(isAtencion && isCreatedByAttention(w))) {
        return notify('Acción restringida: Únicamente el creador del reporte o personal autorizado puede reabrirlo.', 'warn');
      }
    }
  }

  const folio = getOrderFolio(w);
  const confirmed = await askConfirmation({
    title: '¿Reabrir detalle?',
    message: 'El detalle volverá a estar pendiente para nueva atención.',
    confirmText: 'Sí, reabrir',
    cancelText: 'Cancelar',
    tone: 'warn'
  });
  if (!confirmed) return;

  const userName = currentUser.name || currentUser.username || (isSoporte ? 'Soporte técnico' : 'Atención a clientes');
  const now = new Date().toISOString();

  w.status = 'pendiente';
  w.completedAt = '';
  w.closedReason = '';
  if (w.technicianReport && w.technicianReport.result === 'completada') {
    w.technicianReport.result = 'pendiente';
  }
  w.updatedAt = now;
  w.updatedById = currentUser.id || '';
  w.isReopened = true;
  w.reopenedAt = now;
  const currentReopenCount = (typeof getOrderReopenCount === 'function' ? getOrderReopenCount(w) : (Number(w.reopenCount) || 0)) + 1;
  w.reopenCount = currentReopenCount;
  w.reviewOpenedById = '';
  w.reviewOpenedByName = '';
  w.reviewOpenedByUsername = '';
  w.reviewOpenedAt = '';

  const reOpenLabel = isCreator ? 'Detalle reabierto por el creador' : (isSentToAttention ? 'Requerimiento reabierto por Soporte técnico' : 'Reporte reabierto por Atención a clientes');
  appendSharedNetworkFollowUp(w, 'reabierto', reOpenLabel, `Reabierto formalmente por ${userName} para nueva revisión y atención (reapertura #${currentReopenCount}).`);
  setUpdatedAudit(w, 'reabrió detalle concluido');

  const auditStart = Array.isArray(state.auditLog) ? state.auditLog.length : 0;
  const saved = await saveRecordWithAudit('workOrders', w, auditStart);
  if (!saved) return notify('No se pudo reabrir el detalle. Por favor intente nuevamente.', 'err');

  if (typeof broadcastNetworkOrderChange === 'function') {
    broadcastNetworkOrderChange(w, 'reopened');
  }

  notify('Detalle reabierto.', 'ok');
  if (typeof updateOrderChatLive === 'function') {
    updateOrderChatLive(w);
  }
  await loadOrderPage();
}

function isConfirmedUnresolvableOrder(order) {
  if (!order) return false;
  const rep = order.technicianReport || {};
  return Boolean(
    order.unresolvable === true
    || rep.unresolvable === true
    || rep.unresolvableConfirmed === true
    || rep.confirmedUnresolvable === true
    || rep.result === 'no_realizable'
    || rep.result === 'no_realizado'
    || order.status === 'no_realizado'
  );
}

function getOrderStatusMeta(order) {
  const isPhysical = (typeof getOrderDetailKind === 'function' ? getOrderDetailKind(order) : order?.detailKind) === 'physical';
  if (order?.status === 'completada') {
    if (isConfirmedUnresolvableOrder(order)) {
      return {
        label: 'No realizable',
        className: 'is-unresolvable',
        title: 'Caso cerrado como no realizable por ambas partes'
      };
    }
    return {
      label: isPhysical ? 'Completado' : (getOrderCategory(order) === 'instalacion' ? 'Completado' : 'Concluido'),
      className: 'is-done',
      title: isPhysical ? 'Detalle físico resuelto y concluido' : 'Detalle concluido satisfactoriamente'
    };
  }
  if (isPhysical) {
    return {
      label: 'Registro activo',
      className: 'is-pending',
      title: 'Registro de detalle físico pendiente de atención'
    };
  }
  if (order?.status === 'resuelto_soporte') {
    return {
      label: 'Resuelto',
      title: 'Reporte resuelto',
      className: 'is-resolving'
    };
  }
  if (order?.status === 'devuelto_soporte') {
    return {
      label: 'Devuelto',
      title: 'Reporte devuelto para revisión',
      className: 'is-returned'
    };
  }
  if (order?.status === 'no_realizado') {
    return {
      label: 'No realizado',
      className: 'is-unresolvable',
      title: 'No fue posible solucionar la incidencia'
    };
  }
  if (order?.status === 'revisado') return { label: 'Revisado', className: 'is-reviewed', title: 'Revisado' };
  if (order?.status === 'en_revision') {
    return {
      label: 'En atención',
      title: 'En proceso de atención',
      className: 'is-reviewing'
    };
  }
  return { label: 'Pendiente', className: 'is-pending', title: 'Pendiente de atención' };
}

function orderReviewOpenedSummary(order) {
  if (!order?.reviewOpenedAt) return '';
  const openedAt = new Date(order.reviewOpenedAt);
  const dateLabel = Number.isNaN(openedAt.getTime()) ? order.reviewOpenedAt : openedAt.toLocaleString('es-MX');
  const actor = order.reviewOpenedByName || order.reviewOpenedByUsername || '';
  return actor ? `${dateLabel} · ${actor}` : dateLabel;
}

function orderViewedSummary(order) {
  const viewed = (Array.isArray(order?.followUps) ? order.followUps : []).slice().reverse().find(item => item.action === 'viewed');
  if (!viewed) return '';
  const viewedAt = new Date(viewed.at || '');
  const dateLabel = Number.isNaN(viewedAt.getTime()) ? String(viewed.at || '') : viewedAt.toLocaleString('es-MX');
  return viewed.byName ? `${dateLabel} · ${viewed.byName}` : dateLabel;
}

function orderNeedsReviewDecision(order) {
  // Desactivado: no se solicita confirmación de inicio de atención al abrir/cerrar detalles (userHasRole('administrador','admin'))
  return false;
}

function rememberPendingOrderReviewDecision(orderId) {
  pendingOrderReviewDecisionId = String(orderId || '');
  if (pendingOrderReviewDecisionId) sessionStorage.setItem(ORDER_REVIEW_DECISION_KEY, pendingOrderReviewDecisionId);
}

function clearPendingOrderReviewDecision() {
  pendingOrderReviewDecisionId = '';
  sessionStorage.removeItem(ORDER_REVIEW_DECISION_KEY);
}

function interceptOrderReviewNavigation(event) {
  if (!pendingOrderReviewDecisionId || currentOrderReportId !== pendingOrderReviewDecisionId) return;
  if (!document.getElementById('order-tech-report-mo')?.classList.contains('open')) return;
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href]');
  if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
  const href = link.getAttribute('href') || '';
  if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  pendingOrderReviewReload = false;
  pendingOrderReviewDestination = new URL(link.href, window.location.href).href;
  showOrderReviewDecision(pendingOrderReviewDecisionId);
}

function recordUnconfirmedOrderReviewExit() {
  if (!pendingOrderReviewDecisionId || !userHasRole('administrador', 'admin', 'soporte')) return;
  const endpoint = `${typeof API === 'string' ? API : ''}/api/work-orders/review-exit`;
  const payload = new Blob([JSON.stringify({ orderId: pendingOrderReviewDecisionId })], { type: 'application/json' });
  const sent = typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(endpoint, payload);
  if (!sent) {
    void fetch(endpoint, { method: 'POST', body: payload, credentials: 'include', keepalive: true }).catch(() => { });
  }
}

function hasUserViewedOrderInCurrentCycle(order, actor = getCurrentUser()) {
  const followUps = Array.isArray(order?.followUps) ? order.followUps : [];
  let start = 0;
  for (let i = followUps.length - 1; i >= 0; i--) {
    const act = String(followUps[i]?.action || '').trim().toLowerCase();
    if (act === 'reabierto' || act === 'reopened' || act === 'resent') { start = i + 1; break; }
  }
  const actorId = String(actor?.id || '').trim().toLowerCase();
  const actorNames = [actor?.name, actor?.username].map(v => normalizeName(v || '')).filter(Boolean);
  if (!actorId && !actorNames.length) return false;
  return followUps.slice(start).some(item => {
    if (String(item?.action || '').trim().toLowerCase() !== 'viewed') return false;
    const itemId = String(item?.byId || item?.byUserId || '').trim().toLowerCase();
    if (actorId && itemId) return actorId === itemId;
    const itemName = normalizeName(item?.byName || item?.byUsername || '');
    return !!itemName && actorNames.includes(itemName);
  });
}

async function markWOViewedOnOpen(order) {
  if (!order || order.deletedAt || !userHasRole('administrador', 'admin', 'soporte', 'atencion_clientes')) return false;
  if (order.detailKind !== 'network') return false;
  if (order.status === 'completada' || order.status === 'no_realizado') return false;
  const actor = getCurrentUser();
  const actorId = String(actor?.id || '').trim().toLowerCase();
  const actorNames = [actor?.name, actor?.username].map(v => normalizeName(v || '')).filter(Boolean);
  let latestMsgMs = Date.now();
  if (Array.isArray(order.followUps)) {
    for (const f of order.followUps) {
      if (f && f.action === 'chat_message' && f.at) {
        const t = new Date(f.at).getTime();
        if (Number.isFinite(t) && t > latestMsgMs) latestMsgMs = t;
      }
    }
  }
  // Si ya había registro de visto en este ciclo, actualizar su marca si llegaron mensajes más recientes
  if (hasUserViewedOrderInCurrentCycle(order, actor)) {
    if (orderNeedsReviewDecision(order)) rememberPendingOrderReviewDecision(order.id);
    const viewedItem = (Array.isArray(order.followUps) ? order.followUps : []).slice().reverse().find(item => {
      if (String(item?.action || '').trim().toLowerCase() !== 'viewed') return false;
      const itemId = String(item?.byId || item?.byUserId || '').trim().toLowerCase();
      if (actorId && itemId) return actorId === itemId;
      const itemName = normalizeName(item?.byName || item?.byUsername || '');
      return !!itemName && actorNames.includes(itemName);
    });
    const lastViewMs = viewedItem?.at ? new Date(viewedItem.at).getTime() : 0;
    const hasNewerMsg = (order.followUps || []).some(f => f && f.action === 'chat_message' && f.at && new Date(f.at).getTime() > lastViewMs);
    if (!hasNewerMsg || !viewedItem) return false;
    viewedItem.at = new Date(latestMsgMs).toISOString();
    const auditStart = Array.isArray(state.auditLog) ? state.auditLog.length : 0;
    return await saveRecordWithAudit('workOrders', order, auditStart);
  }
  const auditStart = Array.isArray(state.auditLog) ? state.auditLog.length : 0;
  appendOrderFollowUp(order, 'viewed', 'Visto');
  setUpdatedAudit(order, 'vio detalle de orden');
  const saved = await saveRecordWithAudit('workOrders', order, auditStart);
  if (saved && orderNeedsReviewDecision(order)) rememberPendingOrderReviewDecision(order.id);
  return saved;
}

function showOrderReviewDecision(orderId) {
  clearPendingOrderReviewDecision();
  CM('order-tech-report-mo');
}

function closeOrderReportModalDirectly() {
  if (currentOrderReportId && typeof markOrderChatAsRead === 'function') {
    markOrderChatAsRead(currentOrderReportId, typeof getCurrentUser === 'function' ? getCurrentUser() : {});
  }
  clearPendingOrderReviewDecision();
  currentOrderReportId = '';
  CM('order-tech-report-mo');
  CM('order-chat-close-decision-mo');
  try {
    const curUrl = new URL(window.location.href);
    if (curUrl.searchParams.has('orderId') || curUrl.searchParams.has('id')) {
      curUrl.searchParams.delete('orderId');
      curUrl.searchParams.delete('id');
      window.history.replaceState({}, '', curUrl);
    }
  } catch (e) { }
}

function getOrderCurrentUserClosureAction(order) {
  if (!order || order.detailKind !== 'network') return null;
  if (order.status === 'completada' || order.status === 'no_realizado') return null;
  const currentUser = getCurrentUser();
  const isSoporte = userHasRole('soporte');
  const isAtencion = userHasRole('atencion_clientes');
  const isAdmin = userHasRole('administrador', 'admin');
  const isSentToAttention = isNetworkSupportToAttention(order);
  const closureStatus = typeof getOrderClosureStatus === 'function' ? getOrderClosureStatus(order) : {};

  if (isSentToAttention) {
    if (closureStatus.attentionConfirmed || order.status === 'resuelto_soporte') {
      if (isSoporte || isAdmin) return 'confirm';
      return null;
    } else {
      if (isAtencion || isAdmin) return 'propose';
      return null;
    }
  } else {
    if (closureStatus.supportConfirmed || order.status === 'resuelto_soporte') {
      if (isAtencion || isAdmin) return 'confirm';
      return null;
    } else {
      if (isSoporte || isAdmin) return 'propose';
      return null;
    }
  }
}

let _closingChatAfterResolution = false;

function promptCloseOrderChatDecision(order, actionType) {
  let modal = document.getElementById('order-chat-close-decision-mo');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'order-chat-close-decision-mo';
    modal.className = 'mo';
    document.body.appendChild(modal);
  }
  if (!modal.dataset.backdropBound) {
    modal.dataset.backdropBound = '1';
    modal.addEventListener('click', event => {
      if (event.target === modal) dismissCloseOrderChatDecision();
    });
  }
  modal.style.setProperty('z-index', '16000', 'important');
  // Asegurar siempre que esté después de order-tech-report-mo en el DOM para nunca quedar detrás
  if (modal.parentElement === document.body) {
    document.body.appendChild(modal);
  }

  const isPropose = actionType === 'propose';
  const folio = getOrderFolio(order);
  const title = isPropose ? '¿Mandar a concluir este caso?' : '¿Confirmar conclusión del caso?';
  const message = isPropose
    ? 'Puedes mandar a concluir este caso para su validación, o simplemente cerrar la conversación.'
    : 'La contraparte ya envió a concluir este caso. Puedes confirmar la conformidad y cerrarlo definitivamente, devolverlo con observaciones, o simplemente cerrar la ventana.';
  const actionBtnText = isPropose ? 'Mandar a concluir' : 'Confirmar y cerrar';
  const actionBtnIcon = isPropose
    ? '<svg viewBox="0 0 24 24" style="width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:2.2;margin-right:6px;"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>'
    : '<svg viewBox="0 0 24 24" style="width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:2.5;margin-right:6px;"><polyline points="20 6 9 17 4 12"/></svg>';

  modal.innerHTML = `
    <div class="md modal-modern" style="max-width:440px;padding:22px 24px;border-radius:18px;background:#ffffff;box-shadow:0 24px 50px rgba(15,23,42,0.24);text-align:left;">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:12px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="width:38px;height:38px;border-radius:10px;background:#eff6ff;color:#0874e8;display:grid;place-items:center;flex-shrink:0;">
            <svg style="width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;" viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          </span>
          <div>
            <h3 style="margin:0;font-size:15.5px;font-weight:800;color:#0f172a;">${orderEscape(title)}</h3>
            <p style="margin:2px 0 0;font-size:11.5px;color:#64748b;font-weight:700;">${orderEscape(folio)} · ${orderEscape(getOrderPlace(order))}</p>
          </div>
        </div>
        <button type="button" class="btn bgh" style="width:28px;height:28px;padding:0;display:grid;place-items:center;border-radius:8px;color:#64748b;" onclick="dismissCloseOrderChatDecision()" title="Volver al chat">
          <svg viewBox="0 0 24 24" style="width:15px;height:15px;stroke:currentColor;stroke-width:2.2;fill:none;"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>

      <p style="margin:0 0 18px;font-size:13px;line-height:1.5;color:#334155;">${orderEscape(message)}</p>

      <div style="display:flex;flex-direction:column;gap:8px;">
        <button type="button" class="btn ${isPropose ? 'bc' : 'btn-ok-success'}" style="width:100%;justify-content:center;min-height:38px;font-size:13px;font-weight:800;border-radius:10px;padding:8px 16px;" onclick="executeChatCloseAction('${order.id}', '${actionType}')">
          ${actionBtnIcon}${orderEscape(actionBtnText)}
        </button>
        ${!isPropose ? `
        <button type="button" class="btn net-btn-return" style="width:100%;justify-content:center;min-height:36px;font-size:12.5px;font-weight:700;border-radius:10px;background:#fff7ed;color:#c2410c;border:1px solid #fed7aa;" onclick="executeChatCloseAction('${order.id}', 'return')">
          <svg viewBox="0 0 24 24" style="width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2.2;margin-right:6px;"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>Devolver con observaciones
        </button>
        ` : ''}
        <button type="button" class="btn bgh" style="width:100%;justify-content:center;min-height:36px;font-size:12.5px;font-weight:700;border-radius:10px;color:#475569;" onclick="confirmJustCloseOrderReport()">
          Simplemente cerrar chat
        </button>
      </div>
    </div>
  `;

  OM('order-chat-close-decision-mo');
}

function dismissCloseOrderChatDecision() {
  _closingChatAfterResolution = false;
  CM('order-chat-close-decision-mo');
}

function confirmJustCloseOrderReport() {
  _closingChatAfterResolution = false;
  CM('order-chat-close-decision-mo');
  closeOrderReportModalDirectly();
}

async function executeChatCloseAction(orderId, actionType) {
  CM('order-chat-close-decision-mo');
  _closingChatAfterResolution = true;
  if (actionType === 'propose') {
    await proposeTwoPartyClosure(orderId);
  } else if (actionType === 'confirm') {
    await confirmTwoPartyClosure(orderId);
  } else if (actionType === 'return') {
    openReturnNetworkModal(orderId);
  }
}

function requestCloseOrderReport(forceClose = false) {
  if (!forceClose && currentOrderReportId) {
    const order = (state.workOrders || []).find(x => x.id === currentOrderReportId && !x.deletedAt);
    if (order && order.detailKind === 'network' && order.status !== 'completada' && order.status !== 'no_realizado') {
      const actionType = getOrderCurrentUserClosureAction(order);
      if (actionType) {
        return promptCloseOrderChatDecision(order, actionType);
      }
    }
  }
  closeOrderReportModalDirectly();
}

async function saveOrderReviewDecision(attendNow) {
  const order = (state.workOrders || []).find(item => item.id === pendingOrderReviewDecisionId && !item.deletedAt);
  if (!order) {
    pendingOrderReviewDestination = '';
    clearPendingOrderReviewDecision();
    CM('order-review-decision-mo');
    return notify('No se encontró el detalle solicitado.', 'err');
  }
  const reason = document.getElementById('order-review-reason')?.value.trim() || '';
  if (!attendNow && !reason) {
    notify('Escribe el motivo por el que no se revisará en este momento.', 'err');
    document.getElementById('order-review-reason')?.focus();
    return;
  }
  const buttons = document.querySelectorAll('#order-review-decision-mo button');
  buttons.forEach(button => { button.disabled = true; });
  const actor = getCurrentUser();
  const auditStart = Array.isArray(state.auditLog) ? state.auditLog.length : 0;
  if (attendNow && order.detailKind === 'network' && typeof userCanActOnNetworkTarget === 'function' && !userCanActOnNetworkTarget(order, actor)) {
    buttons.forEach(button => { button.disabled = false; });
    pendingOrderReviewDestination = '';
    clearPendingOrderReviewDecision();
    CM('order-review-decision-mo');
    return notify('Este detalle corresponde a la otra área; solo puedes darle seguimiento.', 'warn');
  }
  if (attendNow) {
    order.status = 'en_revision';
    order.reviewOpenedAt = new Date().toISOString();
    order.reviewOpenedById = actor.id || '';
    order.reviewOpenedByName = actor.name || actor.username || 'Administrador';
    order.reviewOpenedByUsername = actor.username || '';
    appendOrderFollowUp(order, 'review_opened', 'En revisión');
    setUpdatedAudit(order, 'confirmó que atenderá el detalle');
  } else {
    setUpdatedAudit(order, 'pospuso la revisión del detalle');
  }
  const saved = await saveRecordWithAudit('workOrders', order, auditStart);
  buttons.forEach(button => { button.disabled = false; });
  if (!saved) return;
  if (!attendNow && typeof broadcastNetworkOrderChange === 'function') {
    try { broadcastNetworkOrderChange(order, 'review_deferred', { reason }); } catch (e) { }
  }
  const shouldReload = pendingOrderReviewReload;
  const destination = pendingOrderReviewDestination;
  pendingOrderReviewReload = false;
  pendingOrderReviewDestination = '';
  clearPendingOrderReviewDecision();
  currentOrderReportId = '';
  CM('order-review-decision-mo');
  CM('order-tech-report-mo');
  if (destination) {
    window.location.href = destination;
    return;
  }
  if (shouldReload) {
    window.location.reload();
    return;
  }
  await loadOrderPage();
  notify(attendNow ? 'El detalle quedó En revisión.' : 'El motivo quedó guardado y el detalle sigue pendiente.');
}

function getOrderActionNote() {
  return document.getElementById('order-action-note')?.value.trim() || '';
}

function appendOrderFollowUp(order, action, label, note = '') {
  const actor = getCurrentUser();
  const event = {
    id: gid('ofu'),
    action,
    label,
    note: String(note || '').trim(),
    at: new Date().toISOString(),
    byId: actor.id || '',
    byName: actor.name || actor.username || 'Usuario'
  };
  order.followUps = [...(Array.isArray(order.followUps) ? order.followUps : []), event].slice(-50);
  return event;
}

function resetOrderReportForResend(order) {
  const report = order.technicianReport;
  if (!report || typeof report !== 'object') return;
  const hadResult = report.result && report.result !== 'pendiente';
  if (hadResult || report.completedAt) {
    report.history = [...(Array.isArray(report.history) ? report.history : []), {
      result: report.result || '',
      solution: report.solution || '',
      reason: report.reason || '',
      observations: report.observations || '',
      completedAt: report.completedAt || '',
      completedByName: report.completedByName || ''
    }].slice(-20);
  }
  report.result = 'pendiente';
  report.completedAt = '';
  report.completedBy = '';
  report.completedByName = '';
  report.solution = '';
  report.reason = '';
}

async function saveOrderWorkflow(order, auditAction, message, { firstPage = false } = {}) {
  const auditStart = Array.isArray(state.auditLog) ? state.auditLog.length : 0;
  order.updatedAt = new Date().toISOString();
  setUpdatedAudit(order, auditAction);
  const saved = await saveRecordWithAudit('workOrders', order, auditStart);
  if (!saved) return false;
  try {
    if (typeof broadcastNetworkOrderChange === 'function') {
      const trans = order.detailKind === 'physical' ? 'sent_to_physical' : (order.status === 'pendiente' ? 'resent' : 'updated');
      broadcastNetworkOrderChange(order, trans);
    }
  } catch (e) { }
  CM('order-actions-mo');
  if (firstPage) orderCurrentPage = 1;
  await loadOrderPage();
  notify(message);
  return true;
}

async function markWOReviewed(id) {
  const order = (state.workOrders || []).find(item => item.id === id && !item.deletedAt);
  if (!order || order.status === 'completada') return;
  const note = getOrderActionNote();
  if (!note) {
    notify('Describe qué se hizo para intentar solucionarlo.', 'err');
    document.getElementById('order-action-note')?.focus();
    return;
  }
  order.status = 'revisado';
  order.reviewedAt = new Date().toISOString();
  order.lastResentAt = '';
  appendOrderFollowUp(order, 'reviewed', 'Revisado', note);
  await saveOrderWorkflow(order, 'revisó detalle', 'Detalle marcado como revisado.');
}

async function markWOSameIssue(id) {
  const order = (state.workOrders || []).find(item => item.id === id && !item.deletedAt);
  if (!order || order.status === 'completada') return;
  const note = getOrderActionNote();
  const now = new Date().toISOString();
  order.status = 'no_realizado';
  order.completedAt = now;
  order.lastResentAt = '';
  order.technicianReport = {
    ...(order.technicianReport || {}),
    result: 'no_realizado',
    reason: note || 'El problema continúa sin solución.',
    completedAt: now
  };
  appendOrderFollowUp(order, 'same_issue', 'Sigue el mismo tema', note);
  await saveOrderWorkflow(order, 'marcó que sigue el mismo tema', 'Detalle marcado como no solucionado.');
}

async function resendWO(id) {
  const order = (state.workOrders || []).find(item => item.id === id && !item.deletedAt);
  if (!order) return;
  if (order.status === 'completada') return notify('Un detalle solucionado debe copiarse como uno nuevo.', 'warn');
  const note = getOrderActionNote();
  order.status = 'pendiente';
  order.completedAt = '';
  order.reviewOpenedAt = '';
  order.reviewOpenedById = '';
  order.reviewOpenedByName = '';
  order.reviewOpenedByUsername = '';
  order.reviewedAt = '';
  order.lastResentAt = new Date().toISOString();
  resetOrderReportForResend(order);
  appendOrderFollowUp(order, 'resent', 'Volver a enviar', note);
  await saveOrderWorkflow(order, 'volvió a enviar detalle', note ? 'Detalle reenviado con información nueva.' : 'Detalle reenviado sin crear otro folio.', { firstPage: true });
}

function resolveOrderRegisteredNode(order) {
  if (typeof window !== 'undefined' && typeof window.resolveOrderRegisteredNode === 'function' && window.resolveOrderRegisteredNode !== resolveOrderRegisteredNode) {
    return window.resolveOrderRegisteredNode(order);
  }
  if (!order) return { nodeId: '', nodeName: 'Pueblo registrado' };
  let nodeId = order.nodeId ? String(order.nodeId) : '';
  let nodeName = order.nodeName ? String(order.nodeName).trim() : '';

  if (nodeId) {
    const nd = (state.nodes || []).find(n => !n.deletedAt && String(n.id) === nodeId)
      || (state.nodes || []).find(n => String(n.id) === nodeId);
    if (nd) {
      const label = typeof getNodeLabel === 'function' ? getNodeLabel(nd) : (nd.name || nd.id);
      return { nodeId: String(nd.id), nodeName: label };
    }
    if (nodeName) return { nodeId, nodeName };
  }

  const candidateName = (nodeName || order.town || order.detailLocation || '').trim().toLowerCase();
  if (candidateName) {
    const nd = (state.nodes || []).find(n => !n.deletedAt && (
      (n.name || '').trim().toLowerCase() === candidateName ||
      (n.town || '').trim().toLowerCase() === candidateName ||
      candidateName.includes((n.name || '').trim().toLowerCase())
    ));
    if (nd) {
      const label = typeof getNodeLabel === 'function' ? getNodeLabel(nd) : (nd.name || nd.id);
      return { nodeId: String(nd.id), nodeName: label };
    }
  }

  if (order.equipmentId && typeof getEquipmentLinkedNodeIds === 'function') {
    const linkedNodeIds = getEquipmentLinkedNodeIds(order.equipmentId);
    if (linkedNodeIds && linkedNodeIds.length > 0) {
      const nd = (state.nodes || []).find(n => !n.deletedAt && String(n.id) === String(linkedNodeIds[0]))
        || (state.nodes || []).find(n => String(n.id) === String(linkedNodeIds[0]));
      if (nd) {
        const label = typeof getNodeLabel === 'function' ? getNodeLabel(nd) : (nd.name || nd.id);
        return { nodeId: String(nd.id), nodeName: label };
      }
      return { nodeId: String(linkedNodeIds[0]), nodeName: nodeName || 'Pueblo vinculado' };
    }
  }

  return {
    nodeId: nodeId || '',
    nodeName: nodeName || order.detailLocation || order.town || 'Pueblo registrado'
  };
}
if (typeof window !== 'undefined') {
  window.resolveOrderRegisteredNode = resolveOrderRegisteredNode;
}

async function sendWOToPhysical(id) {
  const order = (state.workOrders || []).find(item => item.id === id && !item.deletedAt);
  if (!order || order.detailKind !== 'network') return;
  const note = getOrderActionNote();
  if (!note) {
    notify('Describe el detalle físico que se presentó.', 'err');
    document.getElementById('order-action-note')?.focus();
    return;
  }
  const now = new Date().toISOString();
  const currentUser = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
  const orderFolio = typeof getWorkOrderFolio === 'function' ? getWorkOrderFolio(order) : (order.folio || order.id);
  const registeredNode = resolveOrderRegisteredNode(order);
  const nodeId = registeredNode.nodeId || order.nodeId || '';
  const nodeName = registeredNode.nodeName || order.nodeName || 'Pueblo registrado';
  const targetPlace = nodeName;

  const newPhysical = {
    id: typeof generateId === 'function' ? generateId() : ('ph_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
    detailKind: 'physical',
    category: 'otro',
    title: note.length > 80 ? (note.slice(0, 77) + '...') : note,
    description: note,
    priority: order.priority || 'media',
    visitType: 'comunidad',
    equipmentId: '',
    equipmentName: '',
    nodeId: nodeId,
    nodeName: nodeName,
    region: order.region || '',
    detailLocation: order.detailLocation || nodeName,
    clientName: '',
    clientPhone: '',
    assignedUserId: '', // No se asigna a nadie para resolver
    assignedUserName: '',
    status: 'pendiente',
    createdById: currentUser.id || '',
    createdByName: currentUser.name || currentUser.username || 'Personal',
    createdAt: now,
    updatedAt: now,
    sourceOrderId: order.id,
    originNetworkOrderId: order.id,
    originNetworkFolio: orderFolio,
    followUps: [
      {
        action: 'physical_record_created',
        user: currentUser.name || currentUser.username || 'Sistema',
        at: now,
        note: `Registro físico creado en pueblo ${nodeName} desde el detalle de red ${orderFolio}`
      }
    ]
  };
  const physicalFolio = typeof getOrderFolio === 'function' ? getOrderFolio(newPhysical) : '';

  state.workOrders = state.workOrders || [];
  state.workOrders.push(newPhysical);
  await saveRecord('workOrders', newPhysical);

  hideOrderActionForm();
  const physEvent = appendOrderFollowUp(order, 'physical', 'Detalle físico registrado', `${note} · Vinculado a pueblo: ${targetPlace}`);
  if (physEvent) {
    physEvent.physicalOrderId = newPhysical.id;
    physEvent.physicalOrderFolio = physicalFolio;
    physEvent.physicalTargetType = 'pueblo';
    physEvent.physicalTargetName = targetPlace;
    physEvent.sentToPhysicalAt = now;
  }
  await saveOrderWorkflow(order, 'registró detalle físico en pueblo', `Se creó registro físico en ${targetPlace}.`);
  notify(`Detalle físico registrado exitosamente en ${targetPlace}. El caso de red permanece activo.`, 'ok');
}

function getPhysicalDerivationStatus(order) {
  const followUps = Array.isArray(order?.followUps) ? order.followUps : [];
  let resetIdx = -1;
  for (let i = followUps.length - 1; i >= 0; i--) {
    const act = String(followUps[i]?.action || '').toLowerCase();
    if (act === 'reopened' || act === 'reabierto' || act === 'physical_rejected' || act === 'physical') {
      resetIdx = i;
      break;
    }
  }
  const relevant = resetIdx >= 0 ? followUps.slice(resetIdx + 1) : followUps;
  let latestProp = null;
  for (let i = relevant.length - 1; i >= 0; i--) {
    const act = String(relevant[i]?.action || '').toLowerCase();
    if (act === 'physical_proposed_soporte' || act === 'physical_proposed_atencion') {
      latestProp = relevant[i];
      break;
    }
  }
  if (!latestProp || order?.detailKind === 'physical' || order?.status === 'completada') {
    return { pending: false, proposedBy: '', proposedByName: '', note: '', at: '', proposal: null, targetType: '', targetName: '' };
  }
  const savedProposal = (latestProp.proposal && typeof latestProp.proposal === 'object')
    ? latestProp.proposal
    : ((order?.physicalProposal && typeof order.physicalProposal === 'object') ? order.physicalProposal : null);
  const targetType = (savedProposal?.targetType === 'torre' || (!savedProposal?.targetType && savedProposal?.equipmentId) || /^Torre:/i.test(String(latestProp.note || '').trim()))
    ? 'torre'
    : 'pueblo';
  const targetName = targetType === 'torre'
    ? (savedProposal?.equipmentName || '')
    : (savedProposal?.nodeName || '');
  return {
    pending: true,
    proposedBy: latestProp.action === 'physical_proposed_soporte' ? 'soporte' : 'atencion',
    proposedByName: latestProp.byName || latestProp.user || '',
    note: latestProp.note || 'Requiere visita presencial para revisión física en sitio.',
    at: latestProp.at || '',
    proposal: savedProposal,
    targetType,
    targetName
  };
}
if (typeof window !== 'undefined') {
  window.getPhysicalDerivationStatus = getPhysicalDerivationStatus;
}

function getOrderSentToPhysicalInfo(order) {
  const empty = {
    sent: false,
    at: '',
    formattedDate: '',
    targetType: '',
    targetName: '',
    physicalOrderId: '',
    physicalOrderFolio: ''
  };
  if (!order) return empty;
  const kind = typeof getOrderDetailKind === 'function' ? getOrderDetailKind(order) : (order.detailKind || 'physical');
  if (kind !== 'network') return empty;

  const followUps = Array.isArray(order.followUps) ? order.followUps : [];
  let physFu = null;
  for (let i = followUps.length - 1; i >= 0; i--) {
    const act = String(followUps[i]?.action || '').toLowerCase();
    if (act === 'physical') {
      physFu = followUps[i];
      break;
    }
  }

  const linkedPhys = (typeof state !== 'undefined' && Array.isArray(state.workOrders))
    ? state.workOrders.find(item => (
      item && !item.deletedAt && item.detailKind === 'physical' && (
        (item.sourceOrderId && String(item.sourceOrderId) === String(order.id)) ||
        (item.originNetworkOrderId && String(item.originNetworkOrderId) === String(order.id))
      )
    ))
    : null;

  const reportSolution = String(order.technicianReport?.solution || '');
  const hasReportPhysicalMark = /pase a detalle f[ií]sico|derivado a detalle f[ií]sico/i.test(reportSolution);
  const hasClosedReasonMark = order.closedReason === 'physical_registered';

  if (!physFu && !linkedPhys && !hasClosedReasonMark && !hasReportPhysicalMark) {
    return empty;
  }

  const at = physFu?.sentToPhysicalAt || physFu?.at || linkedPhys?.createdAt || order.technicianReport?.completedAt || order.completedAt || '';
  let formattedDate = '';
  if (at) {
    const d = new Date(at);
    if (!Number.isNaN(d.getTime())) {
      formattedDate = d.toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    }
  }

  const combinedText = `${physFu?.note || ''} ${reportSolution}`;
  const targetType = physFu?.physicalTargetType
    || (linkedPhys ? (linkedPhys.equipmentId ? 'torre' : 'pueblo') : '')
    || (/(?:en\s+torre|vinculado\s+a\s+torre|torre:)/i.test(combinedText) ? 'torre' : (/(?:en\s+pueblo|vinculado\s+a\s+pueblo|pueblo:)/i.test(combinedText) ? 'pueblo' : ''));

  let targetName = physFu?.physicalTargetName
    || (linkedPhys ? (linkedPhys.equipmentName || linkedPhys.nodeName || '') : '');
  if (!targetName && combinedText) {
    const matchTarget = combinedText.match(/(?:en\s+(?:torre|pueblo)|vinculado\s+a\s+(?:torre|pueblo))\s+([^:"·\n.]+)/i);
    if (matchTarget && matchTarget[1]) targetName = matchTarget[1].trim();
  }

  const physicalOrderId = physFu?.physicalOrderId || linkedPhys?.id || '';
  const physicalOrderFolio = physFu?.physicalOrderFolio
    || (linkedPhys ? (typeof getOrderFolio === 'function' ? getOrderFolio(linkedPhys) : (linkedPhys.folio || '')) : '');

  return {
    sent: true,
    at,
    formattedDate,
    targetType,
    targetName,
    physicalOrderId,
    physicalOrderFolio
  };
}

function renderSentToPhysicalBadge(order, options = {}) {
  const info = getOrderSentToPhysicalInfo(order);
  if (!info.sent) return '';
  const targetKindLabel = info.targetType === 'torre' ? 'Torre' : (info.targetType === 'pueblo' ? 'Pueblo' : '');
  const targetSummary = [targetKindLabel, info.targetName].filter(Boolean).join(': ');
  const tooltipParts = ['Enviado a detalles físicos'];
  if (targetSummary) tooltipParts.push(targetSummary);
  if (info.physicalOrderFolio) tooltipParts.push(`Folio ${info.physicalOrderFolio}`);
  if (info.formattedDate) tooltipParts.push(info.formattedDate);
  const titleAttr = orderEscape(tooltipParts.join(' · '));

  const showTarget = Boolean(options.showTarget && targetSummary);
  const showDate = options.showDate !== false && Boolean(info.formattedDate);

  return `<span class="order-sent-physical-badge${showDate ? ' has-date' : ''}" title="${titleAttr}" data-sent-physical="1">`
    + `<span class="order-sent-physical-main">`
    + `<svg class="order-sent-physical-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`
    + `<span>Enviado a físicos</span>`
    + (showTarget ? `<span class="order-sent-physical-target">· ${orderEscape(targetSummary)}</span>` : '')
    + `</span>`
    + (showDate ? `<span class="order-sent-physical-date">${orderEscape(info.formattedDate)}</span>` : '')
    + `</span>`;
}

if (typeof window !== 'undefined') {
  window.getOrderSentToPhysicalInfo = getOrderSentToPhysicalInfo;
  window.renderSentToPhysicalBadge = renderSentToPhysicalBadge;
}

let ordenesPhysModalOrderId = '';
let ordenesPhysModalRefreshCb = null;
let ordenesPhysModalTargetType = 'pueblo';
let ordenesPhysModalLookupSeq = 0;

function resolveOrderAssociatedEquipment(order) {
  if (!order) return { equipmentId: '', equipmentName: '', eq: null, linkedList: [] };
  const activeEq = (state.equipment || []).filter(e => e && !e.deletedAt);
  const allEq = (state.equipment || []).filter(Boolean);
  const findEqById = id => activeEq.find(e => String(e.id) === String(id)) || allEq.find(e => String(e.id) === String(id)) || null;

  const explicitId = String(order.equipmentId || '').trim();
  if (explicitId) {
    const eq = findEqById(explicitId);
    const name = (eq?.name || order.equipmentName || '').trim();
    const entry = eq || { id: explicitId, name: name || 'Torre del reporte' };
    return {
      equipmentId: explicitId,
      equipmentName: name || entry.name,
      eq: eq || null,
      linkedList: [entry]
    };
  }

  const registeredNode = resolveOrderRegisteredNode(order);
  const linkedMap = new Map();
  const pushLinkedEq = (eqObj) => {
    if (!eqObj || eqObj.deletedAt || !eqObj.id) return;
    linkedMap.set(String(eqObj.id), eqObj);
  };

  // Juntar IDs de nodo candidatos (el nodo resuelto + otros nodos que coincidan con el mismo pueblo)
  const normTxt = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  const nodeIdsToCheck = new Set();
  if (registeredNode.nodeId) nodeIdsToCheck.add(String(registeredNode.nodeId));
  const targetTownNorm = normTxt(order.town || (String(order.nodeName || '').split('·').pop()) || '');
  (state.nodes || []).forEach(n => {
    if (!n || n.deletedAt) return;
    if ((registeredNode.nodeId && String(n.id) === String(registeredNode.nodeId)) || (targetTownNorm && normTxt(n.town || n.name) === targetTownNorm)) {
      nodeIdsToCheck.add(String(n.id));
    }
  });

  nodeIdsToCheck.forEach(nid => {
    if (typeof getNodeLinkedEquipment === 'function') {
      (getNodeLinkedEquipment(nid) || []).forEach(pushLinkedEq);
    }
    const nd = (state.nodes || []).find(n => n && !n.deletedAt && String(n.id) === nid)
      || (state.nodes || []).find(n => n && String(n.id) === nid);
    if (nd?.equipmentId) {
      const directEq = findEqById(nd.equipmentId);
      if (directEq) {
        pushLinkedEq(directEq);
      } else {
        pushLinkedEq({
          id: String(nd.equipmentId),
          name: nd.equipmentName || 'Torre asignada al pueblo',
          ip: nd.equipmentIp || '',
          region: nd.equipmentRegion || ''
        });
      }
    }
    activeEq.forEach(eq => {
      if (Array.isArray(eq.linkedNodeIds) && eq.linkedNodeIds.map(String).includes(nid)) {
        pushLinkedEq(eq);
      }
    });
  });

  const linkedList = Array.from(linkedMap.values())
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es'));
  if (linkedList.length) {
    const primary = linkedList[0];
    return {
      equipmentId: String(primary.id),
      equipmentName: String(primary.name || primary.ip || 'Torre asociada').trim(),
      eq: primary,
      linkedList
    };
  }

  return { equipmentId: '', equipmentName: '', eq: null, linkedList: [] };
}

function ensureInsertPhysicalRecordModal() {
  let modal = document.getElementById('insert-physical-record-mo');
  if (modal && modal.dataset.enhancedTargetSelector !== '2') {
    modal.remove();
    modal = null;
  }
  if (!modal) {
    document.body.insertAdjacentHTML('beforeend', `
      <div class="mo insert-physical-record-mo" id="insert-physical-record-mo" data-enhanced-target-selector="2" style="z-index:15000 !important;">
        <div class="md insert-physical-record-card" style="max-width:560px;width:95%;">
          <div class="modal-head" style="padding:12px 18px 10px;">
            <div>
              <h2 id="insert-phys-title" style="font-size:16px;margin:0 0 2px;">Proponer detalle físico</h2>
              <p id="insert-phys-subtitle" style="font-size:12px;color:#64748b;margin:0;">Elige si se registrará en el pueblo o en la torre asociada del reporte</p>
            </div>
            <button type="button" class="wo-modal-close" aria-label="Cerrar" onclick="CM('insert-physical-record-mo')">
              <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>
            </button>
          </div>

          <div class="insert-phys-body" style="padding:12px 18px;display:flex;flex-direction:column;gap:10px;">
            <div id="insert-phys-origin-info" style="display:flex;align-items:center;gap:6px;padding:6px 10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;font-size:11.5px;color:#1e40af;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
              <span>Detalle de red: <strong id="insert-phys-origin-folio"></strong> · <span id="insert-phys-origin-client"></span></span>
            </div>

            <div id="insert-phys-agreement-notice" style="padding:8px 12px;background:#f5f3ff;border:1px solid #ddd6fe;border-left:3px solid #7c3aed;border-radius:6px;font-size:11.5px;color:#5b21b6;line-height:1.4;">
              <strong>ℹ️ Acuerdo mutuo:</strong> Ambas partes deben estar de acuerdo. Elige si el detalle físico se registrará en el <strong>pueblo</strong> o en la <strong>torre asociada</strong> de este reporte.
            </div>

            <div class="fi" style="margin-bottom:0;">
              <label style="font-weight:700;font-size:11.5px;color:#334155;margin-bottom:5px;display:block;">
                ¿Dónde se registrará el detalle físico? <span style="color:#ef4444;">*</span>
              </label>
              <div class="insert-phys-target-toggle" role="group" aria-label="Destino del detalle físico">
                <button type="button" id="insert-phys-target-btn-pueblo" class="insert-phys-target-btn is-active" data-target-type="pueblo" aria-pressed="true" onclick="setInsertPhysTargetType('pueblo')">
                  <span class="insert-phys-target-btn-icon" aria-hidden="true">🏘️</span>
                  <span class="insert-phys-target-btn-copy">
                    <strong>Pueblo</strong>
                    <small>Pueblo del reporte</small>
                  </span>
                </button>
                <button type="button" id="insert-phys-target-btn-torre" class="insert-phys-target-btn" data-target-type="torre" aria-pressed="false" onclick="setInsertPhysTargetType('torre')">
                  <span class="insert-phys-target-btn-icon" aria-hidden="true">🗼</span>
                  <span class="insert-phys-target-btn-copy">
                    <strong>Torre</strong>
                    <small>Torre asociada al reporte</small>
                  </span>
                </button>
              </div>
              <input type="hidden" id="insert-phys-target-type" value="pueblo">
              <input type="hidden" id="insert-phys-node" value="">
              <input type="hidden" id="insert-phys-equipment" value="">
            </div>

            <div id="insert-phys-pueblo-group" class="insert-phys-selector-box">
              <div class="insert-phys-selector-head">
                <label>Pueblo de destino</label>
                <span class="insert-phys-target-pill">Asociado al reporte</span>
              </div>
              <div id="insert-phys-pueblo-locked" class="insert-phys-locked-value">
                <span aria-hidden="true">🏘️</span>
                <strong id="insert-phys-pueblo-locked-name">Pueblo del reporte</strong>
              </div>
              <select id="insert-phys-node-select" class="fi-select" style="display:none;" disabled aria-hidden="true" tabindex="-1"></select>
              <div id="insert-phys-pueblo-hint" class="insert-phys-target-hint">Pueblo asignado al reporte de origen.</div>
            </div>

            <div id="insert-phys-torre-group" class="insert-phys-selector-box" style="display:none;">
              <div class="insert-phys-selector-head">
                <label>Torre / Antena asociada</label>
                <span class="insert-phys-target-pill is-tower">Asociada al reporte</span>
              </div>
              <div id="insert-phys-torre-locked" class="insert-phys-locked-value">
                <span aria-hidden="true">🗼</span>
                <strong id="insert-phys-torre-locked-name">Torre asociada al reporte</strong>
              </div>
              <select id="insert-phys-equipment-select" class="fi-select" style="display:none;width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:12.5px;" onchange="onInsertPhysEquipmentChange()" disabled></select>
              <div id="insert-phys-torre-hint" class="insert-phys-target-hint">Torre vinculada al reporte de origen.</div>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;" class="insert-phys-grid">
              <div class="fi">
                <label style="font-weight:700;font-size:11.5px;color:#334155;margin-bottom:4px;display:block;">Categoría física</label>
                <select id="insert-phys-category" class="fi-select" style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:12.5px;">
                </select>
              </div>

              <div class="fi">
                <label style="font-weight:700;font-size:11.5px;color:#334155;margin-bottom:4px;display:block;">Prioridad</label>
                <select id="insert-phys-priority" class="fi-select" style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:12.5px;">
                  <option value="baja">Baja</option>
                  <option value="media" selected>Media</option>
                  <option value="alta">Alta</option>
                  <option value="muy_alta">Muy alta</option>
                </select>
              </div>
            </div>

            <div class="fi" style="margin-bottom:0;">
              <label style="font-weight:700;font-size:11.5px;color:#334155;margin-bottom:4px;display:block;">
                Falla física en sitio <span style="color:#ef4444;">*</span>
              </label>
              <textarea id="insert-phys-description" rows="2" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:12.5px;resize:vertical;font-family:inherit;box-sizing:border-box;" placeholder="Describe la falla física..."></textarea>
            </div>
          </div>

          <div class="card-actions" style="display:flex;justify-content:flex-end;gap:8px;padding:10px 18px;border-top:1px solid #e2e8f0;background:#f8fafc;">
            <button type="button" class="btn bgh bsm" onclick="CM('insert-physical-record-mo')">Cancelar</button>
            <button type="button" class="btn net-btn-unresolvable bsm" id="insert-phys-reject-btn" style="display:none;" onclick="rejectPhysicalRecordProposalFromModal()">Rechazar</button>
            <button type="button" class="btn bc bsm" id="insert-phys-save-btn" style="background:#7c3aed;border-color:#6d28d9;color:#fff;" onclick="saveInsertedPhysicalRecord()">
              <span id="insert-phys-save-label">📨 Proponer detalle físico</span>
            </button>
          </div>
        </div>
      </div>
    `);
    modal = document.getElementById('insert-physical-record-mo');
    if (modal && typeof modal.addEventListener === 'function') {
      modal.addEventListener('click', event => {
        if (event.target === modal) CM('insert-physical-record-mo');
      });
    }
  }
  if (modal) {
    if (modal.style && typeof modal.style.setProperty === 'function') {
      modal.style.setProperty('z-index', '18000', 'important');
    }
    if (modal.parentElement && typeof document !== 'undefined' && modal.parentElement === document.body && typeof document.body.appendChild === 'function') {
      document.body.appendChild(modal);
    }
  }
}

function getInsertPhysSelectedTargetInfo(order) {
  const targetType = (document.getElementById('insert-phys-target-type')?.value || ordenesPhysModalTargetType) === 'torre' ? 'torre' : 'pueblo';
  if (targetType === 'torre') {
    const associated = resolveOrderAssociatedEquipment(order);
    return {
      targetType: 'torre',
      targetLabel: 'Torre',
      equipmentId: associated.equipmentId,
      equipmentName: associated.equipmentName,
      eq: associated.eq,
      nodeId: '',
      nodeName: '',
      nd: null,
      targetPlace: associated.equipmentName || 'Sin torre asociada'
    };
  }

  // El pueblo siempre es estrictamente el mismo del reporte (no modificable).
  const registeredNode = resolveOrderRegisteredNode(order);
  const nodeId = String(registeredNode.nodeId || '').trim();
  const nd = nodeId
    ? ((state.nodes || []).find(n => !n.deletedAt && String(n.id) === nodeId)
      || (state.nodes || []).find(n => String(n.id) === nodeId)
      || null)
    : null;
  const nodeName = (nd
    ? (typeof getNodeLabel === 'function' ? getNodeLabel(nd) : (nd.name || nd.town || nd.nodeCode || ''))
    : (registeredNode.nodeName || order?.nodeName || 'Pueblo registrado')).trim();
  return {
    targetType: 'pueblo',
    targetLabel: 'Pueblo',
    equipmentId: '',
    equipmentName: '',
    eq: null,
    nodeId,
    nodeName,
    nd,
    targetPlace: nodeName || 'Pueblo registrado'
  };
}

function updateInsertPhysDynamicNotice() {
  const order = (state.workOrders || []).find(item => item.id === ordenesPhysModalOrderId && !item.deletedAt);
  const physStatus = order ? getPhysicalDerivationStatus(order) : { pending: false };
  const target = getInsertPhysSelectedTargetInfo(order);
  const noticeEl = document.getElementById('insert-phys-agreement-notice');
  const subtitleEl = document.getElementById('insert-phys-subtitle');
  const isSoporte = userHasRole('soporte');
  const isAtencion = userHasRole('atencion_clientes');
  const isAdmin = userHasRole('administrador', 'admin');
  const placeLabel = target.targetType === 'torre'
    ? (target.equipmentName ? `la torre ${target.equipmentName}` : 'la torre seleccionada')
    : `el pueblo ${target.nodeName || 'seleccionado'}`;

  if (physStatus.pending) {
    const canConfirm = physStatus.proposedBy === 'soporte' ? (isAtencion || isAdmin) : (isSoporte || isAdmin);
    if (noticeEl) {
      if (canConfirm) {
        noticeEl.innerHTML = `<strong>🤝 Acuerdo mutuo:</strong> ${orderEscape(physStatus.proposedByName || 'La contraparte')} propuso registrar este detalle físico en <strong>${orderEscape(placeLabel)}</strong> y cerrar este reporte de red.`;
      } else {
        noticeEl.innerHTML = `<strong>⏳ Esperando acuerdo:</strong> Propuesta enviada a la contraparte para registrar en <strong>${orderEscape(placeLabel)}</strong>.`;
      }
    }
    return;
  }

  if (subtitleEl) {
    subtitleEl.textContent = target.targetType === 'torre'
      ? (isAdmin ? 'Registro directo en torre / antena' : 'Registro en torre · Requiere acuerdo mutuo')
      : (isAdmin ? 'Registro directo en pueblo / comunidad' : 'Registro en pueblo · Requiere acuerdo mutuo');
  }
  if (noticeEl) {
    noticeEl.innerHTML = isAdmin
      ? `<strong>🔧 Registro directo:</strong> Se registrará el detalle físico en <strong>${orderEscape(placeLabel)}</strong> y se cerrará este reporte de red.`
      : `<strong>ℹ️ Acuerdo mutuo:</strong> Ambas partes deben estar de acuerdo. Al confirmarse, se guardará en <strong>${orderEscape(placeLabel)}</strong> y se cerrará el reporte de red.`;
  }
}

function setInsertPhysTargetType(targetType, options = {}) {
  const normalized = targetType === 'torre' ? 'torre' : 'pueblo';
  ordenesPhysModalTargetType = normalized;

  const hiddenType = document.getElementById('insert-phys-target-type');
  if (hiddenType) hiddenType.value = normalized;

  const btnPueblo = document.getElementById('insert-phys-target-btn-pueblo');
  const btnTorre = document.getElementById('insert-phys-target-btn-torre');
  if (btnPueblo) {
    btnPueblo.classList.toggle('is-active', normalized === 'pueblo');
    btnPueblo.setAttribute('aria-pressed', normalized === 'pueblo' ? 'true' : 'false');
  }
  if (btnTorre) {
    btnTorre.classList.toggle('is-active', normalized === 'torre');
    btnTorre.setAttribute('aria-pressed', normalized === 'torre' ? 'true' : 'false');
  }

  const puebloGroup = document.getElementById('insert-phys-pueblo-group');
  const torreGroup = document.getElementById('insert-phys-torre-group');
  if (puebloGroup) puebloGroup.style.display = normalized === 'pueblo' ? 'flex' : 'none';
  if (torreGroup) torreGroup.style.display = normalized === 'torre' ? 'flex' : 'none';

  const nodeHidden = document.getElementById('insert-phys-node');
  const eqHidden = document.getElementById('insert-phys-equipment');
  const nodeSelect = document.getElementById('insert-phys-node-select');
  const eqSelect = document.getElementById('insert-phys-equipment-select');
  if (normalized === 'torre') {
    if (eqHidden) eqHidden.value = eqSelect?.value || '';
    if (nodeHidden) nodeHidden.value = '';
  } else {
    if (nodeHidden) nodeHidden.value = nodeSelect?.value || '';
    if (eqHidden) eqHidden.value = '';
  }

  if (!options.silent) {
    updateInsertPhysDynamicNotice();
  }
}

function populateInsertPhysNodeSelect(order) {
  const select = document.getElementById('insert-phys-node-select');
  const lockedBox = document.getElementById('insert-phys-pueblo-locked');
  const lockedName = document.getElementById('insert-phys-pueblo-locked-name');
  const registeredNode = resolveOrderRegisteredNode(order);
  const associated = resolveOrderAssociatedEquipment(order);
  const regId = String(registeredNode.nodeId || '').trim();
  const regNodeObj = regId
    ? ((state.nodes || []).find(n => !n.deletedAt && String(n.id) === regId)
      || (state.nodes || []).find(n => String(n.id) === regId)
      || null)
    : null;
  const label = regNodeObj
    ? (typeof getNodeLabel === 'function' ? getNodeLabel(regNodeObj) : (regNodeObj.name || regNodeObj.town || regNodeObj.id))
    : (registeredNode.nodeName || order?.nodeName || 'Sin pueblo registrado');
  const zoneTxt = regNodeObj?.zone ? ` (${getZoneLabel(regNodeObj.zone)})` : '';
  const hasNode = Boolean(regId || (registeredNode.nodeName && registeredNode.nodeName !== 'Pueblo registrado'));

  if (select) {
    select.innerHTML = `<option value="${orderEscape(regId)}" data-label="${orderEscape(label)}">${orderEscape(label)}${orderEscape(zoneTxt)}</option>`;
    select.value = regId;
    select.disabled = true;
    if (select.style) select.style.display = 'none';
  }
  if (lockedName) {
    lockedName.textContent = `${label}${zoneTxt}`;
  }
  if (lockedBox && lockedBox.classList) {
    lockedBox.classList.toggle('is-missing', !hasNode);
  }

  const nodeHidden = document.getElementById('insert-phys-node');
  if (nodeHidden && ordenesPhysModalTargetType === 'pueblo') {
    nodeHidden.value = regId;
  }

  const hintEl = document.getElementById('insert-phys-pueblo-hint');
  if (hintEl) {
    const towerSuffix = associated.equipmentName ? ` · Torre asociada: ${associated.equipmentName}` : '';
    hintEl.textContent = hasNode
      ? `Pueblo asignado al reporte de origen${towerSuffix}.`
      : 'Este reporte no cuenta con un pueblo registrado.';
  }
}

function populateInsertPhysEquipmentSelect(order, _preferredEquipmentId = '', _filterText = '', options = {}) {
  const select = document.getElementById('insert-phys-equipment-select');
  const lockedBox = document.getElementById('insert-phys-torre-locked');
  const lockedName = document.getElementById('insert-phys-torre-locked-name');
  const associated = resolveOrderAssociatedEquipment(order);
  const isLoading = Boolean(options.loading);

  const selectedEq = associated.eq || (associated.linkedList || [])[0] || null;
  const selectedId = selectedEq ? String(selectedEq.id) : associated.equipmentId;
  const selectedLabel = selectedEq
    ? String(selectedEq.name || selectedEq.ip || 'Torre asociada').trim()
    : (associated.equipmentName || '');
  const selectedMeta = selectedEq
    ? [selectedEq.ip, getZoneLabel(selectedEq.region)].filter(Boolean).join(' · ')
    : '';

  if (select) {
    if (selectedId) {
      select.innerHTML = `<option value="${orderEscape(selectedId)}" data-label="${orderEscape(selectedLabel)}">${orderEscape(selectedLabel)}${selectedMeta ? ' — ' + orderEscape(selectedMeta) : ''}</option>`;
      select.value = selectedId;
    } else {
      select.innerHTML = '<option value="">Sin torre asociada</option>';
      select.value = '';
    }
    select.disabled = true;
    if (select.style) select.style.display = 'none';
  }

  if (lockedBox) {
    if (lockedBox.style) lockedBox.style.display = 'flex';
    if (lockedBox.classList) lockedBox.classList.toggle('is-missing', !selectedId && !isLoading);
  }
  if (lockedName) {
    if (selectedId) {
      lockedName.textContent = selectedMeta ? `${selectedLabel} (${selectedMeta})` : selectedLabel;
    } else {
      lockedName.textContent = isLoading ? 'Buscando torre asociada al reporte...' : 'Sin torre asociada a este reporte';
    }
  }

  const eqHidden = document.getElementById('insert-phys-equipment');
  if (eqHidden && ordenesPhysModalTargetType === 'torre') {
    eqHidden.value = selectedId || '';
  }

  const hintEl = document.getElementById('insert-phys-torre-hint');
  if (hintEl) {
    if (selectedId) {
      hintEl.textContent = 'Torre vinculada al reporte de origen.';
    } else if (isLoading) {
      hintEl.textContent = 'Consultando torre vinculada al reporte...';
    } else {
      hintEl.textContent = 'Este reporte no tiene una torre vinculada; regístrelo en el pueblo del reporte.';
    }
  }
}

async function loadInsertPhysRemoteTargets(order, _preferredNodeId = '', preferredEquipmentId = '') {
  if (typeof fetchDataPage !== 'function') return;
  const seq = ++ordenesPhysModalLookupSeq;
  const initialAssociated = resolveOrderAssociatedEquipment(order);
  if (!initialAssociated.equipmentId) {
    populateInsertPhysEquipmentSelect(order, preferredEquipmentId, '', { loading: true });
  }
  let registeredNode = resolveOrderRegisteredNode(order);
  if (!registeredNode.nodeId) {
    const rawTokens = [
      order?.town,
      ...String(order?.nodeName || '').split(/[·|]/).reverse(),
      order?.nodeCode,
      order?.detailLocation
    ].map(s => String(s || '').trim()).filter(s => s && !/^pueblo/i.test(s));
    const uniqueQueries = [...new Set(rawTokens)].slice(0, 3);
    for (const q of uniqueQueries) {
      await fetchDataPage('nodes', { q, paged: '1', limit: 25, offset: 0 })
        .then(data => mergeOrderLookupRecords('nodes', data?.nodes))
        .catch(() => { });
      registeredNode = resolveOrderRegisteredNode(order);
      if (registeredNode.nodeId) break;
    }
  }
  const tasks = [];

  if (registeredNode.nodeId) {
    tasks.push(
      fetchDataPage('equipment', { nodeIds: registeredNode.nodeId, paged: '1', windowed: '1', limit: 50, offset: 0 })
        .then(data => mergeOrderLookupRecords('equipment', data?.equipment))
        .catch(() => { })
    );
    if (!(state.nodes || []).some(n => String(n.id) === String(registeredNode.nodeId))) {
      tasks.push(
        fetchDataPage('nodes', { id: registeredNode.nodeId, limit: 1 })
          .then(data => mergeOrderLookupRecords('nodes', data?.nodes))
          .catch(() => { })
      );
    }
  } else if (!(state.equipment || []).length) {
    tasks.push(
      fetchDataPage('equipment', { paged: '1', windowed: '1', limit: 100, offset: 0 })
        .then(data => mergeOrderLookupRecords('equipment', data?.equipment))
        .catch(() => { })
    );
  }
  const explicitEqId = String(order?.equipmentId || preferredEquipmentId || '').trim();
  if (explicitEqId && !(state.equipment || []).some(e => String(e.id) === explicitEqId)) {
    tasks.push(
      fetchDataPage('equipment', { id: explicitEqId, limit: 1 })
        .then(data => mergeOrderLookupRecords('equipment', data?.equipment))
        .catch(() => { })
    );
  }

  if (!tasks.length) {
    populateInsertPhysNodeSelect(order);
    populateInsertPhysEquipmentSelect(order, preferredEquipmentId, '', { loading: false });
    return;
  }
  await Promise.all(tasks);
  if (seq !== ordenesPhysModalLookupSeq || ordenesPhysModalOrderId !== order?.id) return;

  populateInsertPhysNodeSelect(order);
  populateInsertPhysEquipmentSelect(order, preferredEquipmentId, '', { loading: false });
  setInsertPhysTargetType(ordenesPhysModalTargetType, { silent: true });
  updateInsertPhysDynamicNotice();
}

async function filterInsertPhysTargetOptions() {
  // Pueblo y torre están fijos al reporte de origen; no se permite filtrar otros destinos.
}

function onInsertPhysEquipmentChange() {
  const select = document.getElementById('insert-phys-equipment-select');
  const eqHidden = document.getElementById('insert-phys-equipment');
  if (eqHidden && select) eqHidden.value = select.value || '';
  updateInsertPhysDynamicNotice();
}

function onInsertPhysNodeChange() {
  const select = document.getElementById('insert-phys-node-select');
  const nodeHidden = document.getElementById('insert-phys-node');
  if (nodeHidden && select) nodeHidden.value = select.value || '';
  updateInsertPhysDynamicNotice();
}

async function rejectPhysicalRecordProposalFromModal() {
  const orderId = ordenesPhysModalOrderId;
  CM('insert-physical-record-mo');
  if (typeof rejectSendNetworkToPhysical === 'function') {
    return rejectSendNetworkToPhysical(orderId);
  }
}

function openInsertPhysicalRecordModal(orderId, refreshCallback) {
  const order = (state.workOrders || []).find(item => item.id === orderId && !item.deletedAt);
  if (!order) return notify('No se encontró el detalle de red.', 'err');

  ordenesPhysModalOrderId = orderId;
  ordenesPhysModalRefreshCb = typeof refreshCallback === 'function' ? refreshCallback : null;

  ensureInsertPhysicalRecordModal();

  const folio = typeof getOrderFolio === 'function' ? getOrderFolio(order) : (order.folio || order.id);
  const folioEl = document.getElementById('insert-phys-origin-folio');
  if (folioEl) folioEl.textContent = folio;

  const clientEl = document.getElementById('insert-phys-origin-client');
  if (clientEl) clientEl.textContent = order.clientName || order.title || 'Reporte de red';

  const catSelect = document.getElementById('insert-phys-category');
  const categories = (typeof orderCategoriesForKind === 'function' ? orderCategoriesForKind('physical') : null)
    || (typeof detailCategoriesForKind === 'function' ? detailCategoriesForKind('physical') : null)
    || [
      ['alineacion_antena', 'Alineación de antena'],
      ['antena_desconectada', 'Antena desconectada'],
      ['antena_quemada', 'Equipo quemado'],
      ['antena_inalambrica', 'Antena inalámbrica'],
      ['reubicacion_antena', 'Reubicación de antena'],
      ['resurtir_antena', 'Resurtir antena'],
      ['solicitud_respaldo', 'Solicitud de respaldo'],
      ['instalacion', 'Nueva instalación'],
      ['otro', 'Otro']
    ];
  if (catSelect) {
    catSelect.innerHTML = categories.map(([catId, catLabel]) => `<option value="${orderEscape(catId)}">${orderEscape(catLabel)}</option>`).join('');
    if (typeof syncWirelessCategorySelector === 'function') syncWirelessCategorySelector(catSelect, '');
  }

  const physStatus = getPhysicalDerivationStatus(order);
  const isSoporte = userHasRole('soporte');
  const isAtencion = userHasRole('atencion_clientes');
  const isAdmin = userHasRole('administrador', 'admin');

  const titleEl = document.getElementById('insert-phys-title');
  const subtitleEl = document.getElementById('insert-phys-subtitle');
  const noticeEl = document.getElementById('insert-phys-agreement-notice');
  const saveBtn = document.getElementById('insert-phys-save-btn');
  const saveLabel = document.getElementById('insert-phys-save-label');
  const rejectBtn = document.getElementById('insert-phys-reject-btn');
  const prioritySelect = document.getElementById('insert-phys-priority');
  const descText = document.getElementById('insert-phys-description');
  const registeredNode = resolveOrderRegisteredNode(order);

  const prop = physStatus.proposal || order.physicalProposal || {};
  const initialTargetType = physStatus.pending
    ? ((prop.targetType === 'torre' || (!prop.targetType && prop.equipmentId) || physStatus.targetType === 'torre') ? 'torre' : 'pueblo')
    : ((order.equipmentId && !registeredNode.nodeId) ? 'torre' : 'pueblo');
  const preferredNodeId = physStatus.pending ? (prop.nodeId || registeredNode.nodeId || '') : (registeredNode.nodeId || '');
  const preferredEquipmentId = physStatus.pending ? (prop.equipmentId || '') : (order.equipmentId || '');

  populateInsertPhysNodeSelect(order, preferredNodeId, '');
  populateInsertPhysEquipmentSelect(order, preferredEquipmentId, '');
  setInsertPhysTargetType(initialTargetType, { silent: true });

  const canEditFields = !physStatus.pending || (physStatus.proposedBy === 'soporte' ? (isAtencion || isAdmin) : (isSoporte || isAdmin));
  ['insert-phys-target-btn-pueblo', 'insert-phys-target-btn-torre', 'insert-phys-category', 'insert-phys-category-wireless-mode', 'insert-phys-priority', 'insert-phys-description'].forEach(elId => {
    const el = document.getElementById(elId);
    if (el) el.disabled = !canEditFields;
  });
  const lockedNodeSel = document.getElementById('insert-phys-node-select');
  if (lockedNodeSel) lockedNodeSel.disabled = true;
  const lockedEqSel = document.getElementById('insert-phys-equipment-select');
  if (lockedEqSel) lockedEqSel.disabled = true;

  if (physStatus.pending) {
    const canConfirm = physStatus.proposedBy === 'soporte' ? (isAtencion || isAdmin) : (isSoporte || isAdmin);
    if (catSelect) {
      catSelect.value = prop.category || 'otro';
      if (typeof syncWirelessCategorySelector === 'function') syncWirelessCategorySelector(catSelect, prop.category || 'otro');
    }
    if (prioritySelect) prioritySelect.value = prop.priority || order.priority || 'media';
    const rawDesc = prop.description || physStatus.note || '';
    const cleanDesc = typeof extractCleanPhysicalDescription === 'function' ? extractCleanPhysicalDescription(rawDesc) : rawDesc;
    if (descText) descText.value = cleanDesc;

    if (canConfirm) {
      if (titleEl) titleEl.textContent = 'Confirmar acuerdo: Detalle físico';
      if (subtitleEl) subtitleEl.textContent = `Propuesta de ${physStatus.proposedByName || (physStatus.proposedBy === 'soporte' ? 'Soporte técnico' : 'Atención a clientes')}`;
      if (noticeEl) {
        noticeEl.style.display = 'block';
        noticeEl.style.background = '#fef3c7';
        noticeEl.style.borderColor = '#fde68a';
        noticeEl.style.borderLeftColor = '#f59e0b';
        noticeEl.style.color = '#92400e';
      }
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.style.display = 'inline-flex';
        saveBtn.style.background = '#059669';
        saveBtn.style.borderColor = '#047857';
      }
      if (saveLabel) saveLabel.textContent = '✅ Confirmar y cerrar reporte';
      if (rejectBtn) rejectBtn.style.display = 'inline-flex';
    } else {
      if (titleEl) titleEl.textContent = 'Propuesta enviada (Espera de acuerdo)';
      if (subtitleEl) subtitleEl.textContent = `Esperando confirmación de ${physStatus.proposedBy === 'soporte' ? 'Atención a clientes' : 'Soporte técnico'}`;
      if (noticeEl) {
        noticeEl.style.display = 'block';
        noticeEl.style.background = '#eff6ff';
        noticeEl.style.borderColor = '#bfdbfe';
        noticeEl.style.borderLeftColor = '#3b82f6';
        noticeEl.style.color = '#1e40af';
      }
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.style.display = 'inline-flex';
        saveBtn.style.background = '#94a3b8';
        saveBtn.style.borderColor = '#64748b';
      }
      if (saveLabel) saveLabel.textContent = '⏳ Esperando acuerdo';
      if (rejectBtn) rejectBtn.style.display = 'none';
    }
  } else {
    if (prioritySelect) prioritySelect.value = order.priority || 'media';
    if (descText) descText.value = '';
    if (titleEl) titleEl.textContent = isAdmin ? 'Registrar detalle físico' : 'Proponer detalle físico';
    if (noticeEl) {
      noticeEl.style.display = 'block';
      noticeEl.style.background = '#f5f3ff';
      noticeEl.style.borderColor = '#ddd6fe';
      noticeEl.style.borderLeftColor = '#7c3aed';
      noticeEl.style.color = '#5b21b6';
    }
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.style.display = 'inline-flex';
      saveBtn.style.background = '#7c3aed';
      saveBtn.style.borderColor = '#6d28d9';
    }
    if (saveLabel) saveLabel.textContent = isAdmin ? '🔧 Confirmar y registrar' : '📨 Proponer detalle físico';
    if (rejectBtn) rejectBtn.style.display = 'none';
  }

  updateInsertPhysDynamicNotice();
  OM('insert-physical-record-mo');
  void loadInsertPhysRemoteTargets(order, preferredNodeId, preferredEquipmentId);
  setTimeout(() => descText?.focus(), 80);
}

async function saveInsertedPhysicalRecord() {
  const orderId = ordenesPhysModalOrderId;
  const order = (state.workOrders || []).find(item => item.id === orderId && !item.deletedAt);

  const target = getInsertPhysSelectedTargetInfo(order);
  const isTower = target.targetType === 'torre';

  if (isTower && !target.equipmentId) {
    notify('Este reporte no tiene una torre asociada para registrar el detalle físico.', 'warn');
    return;
  }
  if (!isTower && !target.nodeId && !target.nodeName) {
    notify('Este reporte no tiene un pueblo registrado para el detalle físico.', 'warn');
    return;
  }

  const category = document.getElementById('insert-phys-category')?.value || 'otro';
  if (typeof validateWirelessCategorySelector === 'function' && !validateWirelessCategorySelector('insert-phys-category')) {
    notify('Indica si la antena inalámbrica debe ser completa o es inalámbrica a propósito.', 'warn');
    return;
  }
  const priority = document.getElementById('insert-phys-priority')?.value || 'media';
  const rawDescription = document.getElementById('insert-phys-description')?.value.trim() || '';
  const description = typeof extractCleanPhysicalDescription === 'function' ? extractCleanPhysicalDescription(rawDescription) : rawDescription;

  if (!description || (typeof isPlaceholderDetailText === 'function' && isPlaceholderDetailText(description))) {
    notify('Describe la falla física real (no escribas solo "Detalle").', 'warn');
    document.getElementById('insert-phys-description')?.focus();
    return;
  }

  const categoryLabel = typeof orderCategoryLabel === 'function' ? orderCategoryLabel(category) : category;
  const physStatus = order ? getPhysicalDerivationStatus(order) : { pending: false };
  const currentUser = getCurrentUser();
  const isSoporte = userHasRole('soporte');
  const isAtencion = userHasRole('atencion_clientes');
  const isAdmin = userHasRole('administrador', 'admin');
  const now = new Date().toISOString();
  const orderFolio = order ? (typeof getOrderFolio === 'function' ? getOrderFolio(order) : (order.folio || order.id)) : '';

  const isAgreementConfirmation = physStatus.pending && (physStatus.proposedBy === 'soporte' ? (isAtencion || isAdmin) : (isSoporte || isAdmin));
  const isDirectAdminRegistration = !physStatus.pending && isAdmin;

  const destinationLine = isTower ? `• Destino (Torre): ${target.equipmentName}` : `• Destino (Pueblo): ${target.nodeName}`;
  const destinationPhrase = isTower ? `torre ${target.equipmentName}` : `pueblo ${target.nodeName}`;

  if (isAgreementConfirmation || isDirectAdminRegistration) {
    if (typeof askConfirmation === 'function') {
      const propBy = physStatus.proposedByName ? `\n• Propuesto por: ${physStatus.proposedByName}` : '';
      const confirmed = await askConfirmation({
        title: isDirectAdminRegistration ? '¿Registrar detalle físico y cerrar reporte?' : '¿Confirmar acuerdo y registrar detalle físico?',
        message: `${destinationLine}\n• Categoría: ${categoryLabel}\n• Falla: ${description}${propBy}\n\nSe registrará en ${isTower ? 'la torre elegida' : 'el pueblo elegido'} y se cerrará este reporte de red.`,
        confirmText: 'Confirmar y cerrar reporte',
        cancelText: 'Cancelar',
        tone: 'ok'
      });
      if (!confirmed) return;
    }

    const eq = target.eq;
    const nd = target.nd;
    const newPhysical = {
      id: typeof generateId === 'function' ? generateId() : ('ph_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
      detailKind: 'physical',
      category,
      title: [categoryLabel, description].filter(Boolean).join(' — '),
      description,
      priority,
      visitType: isTower ? 'torre' : 'comunidad',
      equipmentId: isTower ? target.equipmentId : '',
      equipmentName: isTower ? target.equipmentName : '',
      nodeId: isTower ? '' : (target.nodeId || ''),
      nodeCode: isTower ? '' : (nd?.nodeCode || order?.nodeCode || ''),
      nodeName: isTower ? '' : target.nodeName,
      town: isTower ? '' : (nd?.town || order?.town || target.nodeName || ''),
      region: isTower
        ? (eq?.region || eq?.zone || order?.region || '')
        : (nd?.zone || nd?.region || order?.region || ''),
      detailLocation: isTower
        ? (eq?.location || eq?.name || target.equipmentName)
        : (nd?.location || order?.detailLocation || target.nodeName),
      lat: isTower
        ? (eq?.lat ?? '')
        : (nd?.lat ?? order?.lat ?? ''),
      lng: isTower
        ? (eq?.lng ?? '')
        : (nd?.lng ?? order?.lng ?? ''),
      clientName: order?.clientName || '',
      clientPhone: order?.clientPhone || '',
      assignedUserId: '', // No se asigna a nadie para resolver
      assignedUserName: '',
      status: 'pendiente',
      createdById: currentUser.id || '',
      createdByName: currentUser.name || currentUser.username || 'Personal',
      createdAt: now,
      updatedAt: now,
      sourceOrderId: order ? order.id : '',
      originNetworkOrderId: order ? order.id : '',
      originNetworkFolio: orderFolio,
      followUps: [
        {
          action: 'physical_record_created',
          user: currentUser.name || currentUser.username || 'Sistema',
          at: now,
          note: orderFolio
            ? `Registro físico creado en ${destinationPhrase} desde reporte de red ${orderFolio}`
            : `Registro físico creado en ${destinationPhrase}`
        }
      ]
    };
    const physicalFolio = typeof getOrderFolio === 'function' ? getOrderFolio(newPhysical) : '';

    state.workOrders = state.workOrders || [];
    state.workOrders.push(newPhysical);
    const physSaved = await saveRecord('workOrders', newPhysical);
    if (physSaved === false) {
      state.workOrders = state.workOrders.filter(item => item.id !== newPhysical.id);
      notify('No se pudo guardar el detalle físico. Intente nuevamente.', 'err');
      return;
    }

    if (order) {
      order.status = 'completada';
      order.completedAt = now;
      order.closedReason = 'physical_registered';
      order.reviewOpenedAt = '';
      order.reviewOpenedById = '';
      order.reviewOpenedByName = '';
      order.reviewOpenedByUsername = '';
      order.technicianReport = {
        ...(order.technicianReport || {}),
        result: 'completada',
        solution: `Concluido por pase a detalle físico en ${destinationPhrase}: ${description}`,
        completedAt: now
      };
      if (typeof appendSharedNetworkFollowUp === 'function') {
        appendSharedNetworkFollowUp(
          order,
          'physical',
          `Enviado a Detalle Físico (${target.targetLabel})`,
          `Registrado en ${destinationPhrase}: "${description}". Reporte de red cerrado.`
        );
        const lastFu = Array.isArray(order.followUps) && order.followUps.length ? order.followUps[order.followUps.length - 1] : null;
        if (lastFu) {
          lastFu.physicalOrderId = newPhysical.id;
          lastFu.physicalOrderFolio = physicalFolio;
          lastFu.physicalTargetType = target.targetType;
          lastFu.physicalTargetName = target.targetPlace;
          lastFu.sentToPhysicalAt = now;
        }
      }
      delete order.physicalProposal;
      order.updatedAt = now;
      order.updatedById = currentUser.id || '';
      setUpdatedAudit(order, `registró detalle físico en ${destinationPhrase} y cerró reporte de red`);
      await saveRecord('workOrders', order);
      try {
        if (typeof broadcastNetworkOrderChange === 'function') {
          broadcastNetworkOrderChange(order, 'sent_to_physical');
        }
      } catch (e) { }
      updateOrderChatLive(order);
    }

    CM('insert-physical-record-mo');
    renderWOs();
    if (typeof renderAntennaDetailList === 'function') renderAntennaDetailList();
    if (typeof renderNodeDetailList === 'function') renderNodeDetailList();
    if (typeof ordenesPhysModalRefreshCb === 'function') {
      try { ordenesPhysModalRefreshCb(); } catch (e) { }
    }

    notify(`Detalle físico registrado en ${destinationPhrase} y reporte de red cerrado.`, 'ok');
  } else {
    if (typeof askConfirmation === 'function') {
      const confirmed = await askConfirmation({
        title: '¿Enviar propuesta de detalle físico?',
        message: `${destinationLine}\n• Categoría: ${categoryLabel}\n• Falla: ${description}\n\nSe enviará a la contraparte para su acuerdo mutuo.`,
        confirmText: 'Enviar propuesta',
        cancelText: 'Cancelar',
        tone: 'primary'
      });
      if (!confirmed) return;
    }

    if (order) {
      const proposedBy = (isSoporte && !isAtencion) ? 'soporte' : (isAtencion ? 'atencion' : (isNetworkSupportToAttention(order) ? 'soporte' : 'atencion'));
      const roleLabel = proposedBy === 'soporte' ? 'Soporte técnico' : 'Atención a clientes';

      const proposalPayload = {
        targetType: target.targetType,
        equipmentId: isTower ? target.equipmentId : '',
        equipmentName: isTower ? target.equipmentName : '',
        nodeId: isTower ? '' : target.nodeId,
        nodeName: isTower ? '' : target.nodeName,
        category,
        priority,
        description,
        proposedBy,
        proposedByName: currentUser.name || currentUser.username || roleLabel,
        at: now
      };
      order.physicalProposal = proposalPayload;
      if (typeof appendSharedNetworkFollowUp === 'function') {
        appendSharedNetworkFollowUp(
          order,
          `physical_proposed_${proposedBy}`,
          `Pase a Detalles Físicos (${target.targetLabel}) propuesto por ${roleLabel}`,
          `${target.targetLabel}: ${target.targetPlace} · Categoría: ${categoryLabel} · Falla: ${description}`
        );
        const lastFu = Array.isArray(order.followUps) && order.followUps.length ? order.followUps[order.followUps.length - 1] : null;
        if (lastFu) {
          lastFu.proposal = { ...proposalPayload };
        }
      }
      order.updatedAt = now;
      order.updatedById = currentUser.id || '';
      setUpdatedAudit(order, `propuso derivar detalle de red a físico en ${destinationPhrase}`);
      await saveRecord('workOrders', order);
      try {
        if (typeof broadcastNetworkOrderChange === 'function') {
          broadcastNetworkOrderChange(order, 'physical_proposed', { proposedBy });
        }
      } catch (e) { }
      updateOrderChatLive(order);
    }

    CM('insert-physical-record-mo');
    renderWOs();
    if (typeof ordenesPhysModalRefreshCb === 'function') {
      try { ordenesPhysModalRefreshCb(); } catch (e) { }
    }

    notify(`Propuesta enviada al chat (${target.targetLabel}: ${target.targetPlace}). Se requiere acuerdo de la contraparte.`, 'ok');
  }
}

if (typeof window !== 'undefined') {
  window.ensureInsertPhysicalRecordModal = ensureInsertPhysicalRecordModal;
  window.setInsertPhysTargetType = setInsertPhysTargetType;
  window.filterInsertPhysTargetOptions = filterInsertPhysTargetOptions;
  window.onInsertPhysEquipmentChange = onInsertPhysEquipmentChange;
  window.onInsertPhysNodeChange = onInsertPhysNodeChange;
  window.rejectPhysicalRecordProposalFromModal = rejectPhysicalRecordProposalFromModal;
  window.openInsertPhysicalRecordModal = openInsertPhysicalRecordModal;
  window.saveInsertedPhysicalRecord = saveInsertedPhysicalRecord;
}

async function promptSendNetworkToPhysical(id) {
  if (typeof openInsertPhysicalRecordModal === 'function') {
    return openInsertPhysicalRecordModal(id);
  }
  const order = (state.workOrders || []).find(item => item.id === id && !item.deletedAt);
  if (!order) return notify('No se encontró el detalle solicitado.', 'err');
  if (order.status === 'completada') {
    return notify('El caso ya está concluido. Reábrelo primero si requiere visita física.', 'warn');
  }

  const physStatus = getPhysicalDerivationStatus(order);
  const isSoporte = userHasRole('soporte');
  const isAtencion = userHasRole('atencion_clientes');
  const isAdmin = userHasRole('administrador', 'admin');

  // Si la contraparte ya propuso enviarlo a físicos, permitir confirmar directamente
  if (physStatus.pending) {
    const canConfirm = physStatus.proposedBy === 'soporte' ? (isAtencion || isAdmin) : (isSoporte || isAdmin);
    if (canConfirm) {
      return confirmSendNetworkToPhysical(id);
    }
    return notify('Ya enviaste la propuesta para pasar a Detalles Físicos. En espera de confirmación de la otra parte.', 'warn');
  }

  const note = await askReasonPrompt({
    title: 'Proponer envío a Detalles Físicos',
    message: 'Para enviar a Detalles Físicos ambas partes deben estar de acuerdo. Indica el motivo o instrucción para visita en campo:',
    placeholder: 'Describe por qué requiere revisión física en sitio...',
    initialValue: 'Requiere visita presencial para revisión física en sitio.',
    confirmText: 'Enviar propuesta',
    cancelText: 'Cancelar',
    tone: 'primary',
    emptyWarning: 'Por favor indica el motivo para enviar a Detalles Físicos.'
  });
  if (!note || !note.trim()) return;

  const currentUser = getCurrentUser();
  const userName = currentUser.name || currentUser.username || (isSoporte ? 'Soporte técnico' : 'Atención a clientes');
  const proposedBy = (isSoporte && !isAtencion) ? 'soporte' : (isAtencion ? 'atencion' : (isNetworkSupportToAttention(order) ? 'soporte' : 'atencion'));
  const roleLabel = proposedBy === 'soporte' ? 'Soporte técnico' : 'Atención a clientes';
  const now = new Date().toISOString();

  order.updatedAt = now;
  order.updatedById = currentUser.id || '';

  appendSharedNetworkFollowUp(
    order,
    `physical_proposed_${proposedBy}`,
    `Pase a Detalles Físicos propuesto por ${roleLabel}`,
    note.trim()
  );
  setUpdatedAudit(order, 'propuso derivar detalle de red a detalles físicos');

  updateOrderChatLive(order);
  renderWOs();

  const saved = await saveRecord('workOrders', order);
  if (!saved) {
    notify('No se pudo registrar la propuesta. Intente nuevamente.', 'err');
    return;
  }

  try {
    if (typeof broadcastNetworkOrderChange === 'function') {
      broadcastNetworkOrderChange(order, 'physical_proposed', { proposedBy });
    }
  } catch (e) {
    console.warn('broadcastNetworkOrderChange error:', e);
  }

  updateOrderChatLive(order);
  renderWOs();
  notify('Propuesta enviada al chat. La otra parte debe confirmar para transferir a Detalles Físicos.', 'ok');
}

async function confirmSendNetworkToPhysical(id) {
  const order = (state.workOrders || []).find(item => item.id === id && !item.deletedAt);
  if (!order) return notify('No se encontró el detalle solicitado.', 'err');

  const physStatus = getPhysicalDerivationStatus(order);
  if (!physStatus.pending) {
    return promptSendNetworkToPhysical(id);
  }

  const isSoporte = userHasRole('soporte');
  const isAtencion = userHasRole('atencion_clientes');
  const isAdmin = userHasRole('administrador', 'admin');
  const canConfirm = physStatus.proposedBy === 'soporte' ? (isAtencion || isAdmin) : (isSoporte || isAdmin);
  if (!canConfirm) {
    return notify('La otra parte involucrada debe confirmar el acuerdo para enviar a Detalles Físicos.', 'warn');
  }

  const prop = physStatus.proposal || order.physicalProposal || {};
  const isTower = prop.targetType === 'torre' || (!prop.targetType && Boolean(prop.equipmentId)) || physStatus.targetType === 'torre';
  const registeredNode = typeof resolveOrderRegisteredNode === 'function'
    ? resolveOrderRegisteredNode(order)
    : { nodeId: order.nodeId || '', nodeName: order.nodeName || 'Pueblo registrado' };

  const associatedEq = typeof resolveOrderAssociatedEquipment === 'function'
    ? resolveOrderAssociatedEquipment(order)
    : { equipmentId: String(order.equipmentId || '').trim(), equipmentName: order.equipmentName || '', eq: null, linkedList: [] };

  let equipmentId = '';
  let eq = null;
  if (isTower) {
    const propEqId = String(prop.equipmentId || '').trim();
    const allowedFromLinked = (associatedEq.linkedList || []).find(item => String(item.id) === propEqId);
    if (allowedFromLinked) {
      equipmentId = String(allowedFromLinked.id);
      eq = allowedFromLinked;
    } else {
      equipmentId = associatedEq.equipmentId || propEqId;
      eq = associatedEq.eq || (equipmentId
        ? ((state.equipment || []).find(e => !e.deletedAt && String(e.id) === equipmentId)
          || (state.equipment || []).find(e => String(e.id) === equipmentId)
          || null)
        : null);
    }
    if (equipmentId && !eq && typeof fetchDataPage === 'function') {
      try {
        const eqData = await fetchDataPage('equipment', { id: equipmentId, limit: 1 });
        mergeOrderLookupRecords('equipment', eqData?.equipment);
        eq = (state.equipment || []).find(e => String(e.id) === equipmentId) || null;
      } catch (e) { }
    }
  }
  const equipmentName = isTower ? (eq?.name || associatedEq.equipmentName || prop.equipmentName || 'Torre asociada') : '';

  const nodeId = isTower ? '' : String(registeredNode.nodeId || order.nodeId || '').trim();
  const nd = (!isTower && nodeId)
    ? ((state.nodes || []).find(n => !n.deletedAt && String(n.id) === nodeId)
      || (state.nodes || []).find(n => String(n.id) === nodeId)
      || null)
    : null;
  const nodeName = isTower
    ? ''
    : ((nd && typeof getNodeLabel === 'function' ? getNodeLabel(nd) : '') || registeredNode.nodeName || order.nodeName || 'Pueblo registrado');

  const targetType = isTower ? 'torre' : 'pueblo';
  const targetLabel = isTower ? 'Torre' : 'Pueblo';
  const targetPlace = isTower ? equipmentName : nodeName;
  const destinationPhrase = isTower ? `torre ${equipmentName}` : `pueblo ${nodeName}`;
  const category = prop.category || 'otro';
  const priority = prop.priority || order.priority || 'media';
  const rawDescription = prop.description || physStatus.note || order.description || order.title || 'Revisión física en sitio';
  const description = typeof extractCleanPhysicalDescription === 'function' ? extractCleanPhysicalDescription(rawDescription) : rawDescription;
  const categoryLabel = typeof orderCategoryLabel === 'function' ? orderCategoryLabel(category) : category;

  const folio = getOrderFolio(order);
  const propBy = physStatus.proposedByName ? `\n• Propuesto por: ${physStatus.proposedByName}` : '';
  const confirmed = await askConfirmation({
    title: '¿Confirmar acuerdo y registrar detalle físico?',
    message: `• Destino (${targetLabel}): ${targetPlace}\n• Categoría: ${categoryLabel}\n• Falla: ${description}${propBy}\n\nSe registrará en ${isTower ? 'la torre elegida' : 'el pueblo elegido'} y se cerrará este reporte de red.`,
    confirmText: 'Confirmar y cerrar reporte',
    cancelText: 'Cancelar',
    tone: 'ok'
  });
  if (!confirmed) return;

  const currentUser = getCurrentUser();
  const userName = currentUser.name || currentUser.username || (isSoporte ? 'Soporte técnico' : 'Atención a clientes');
  const now = new Date().toISOString();

  const newPhysical = {
    id: typeof generateId === 'function' ? generateId() : ('ph_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
    detailKind: 'physical',
    category: category,
    title: description.length > 80 ? (description.slice(0, 77) + '...') : description,
    description: description,
    priority: priority,
    visitType: isTower ? 'torre' : 'comunidad',
    equipmentId: isTower ? equipmentId : '',
    equipmentName: isTower ? equipmentName : '',
    nodeId: isTower ? '' : nodeId,
    nodeCode: isTower ? '' : (nd?.nodeCode || order.nodeCode || ''),
    nodeName: isTower ? '' : nodeName,
    town: isTower ? '' : (nd?.town || order.town || ''),
    region: isTower
      ? (eq?.region || eq?.zone || order.region || '')
      : (nd?.zone || nd?.region || order.region || ''),
    detailLocation: isTower
      ? (eq?.location || eq?.name || equipmentName)
      : (nd?.location || order.detailLocation || nodeName),
    lat: isTower ? (eq?.lat ?? '') : (nd?.lat ?? order.lat ?? ''),
    lng: isTower ? (eq?.lng ?? '') : (nd?.lng ?? order.lng ?? ''),
    clientName: '',
    clientPhone: '',
    assignedUserId: '', // No se asigna a nadie para resolver
    assignedUserName: '',
    status: 'pendiente',
    createdById: currentUser.id || '',
    createdByName: userName,
    createdAt: now,
    updatedAt: now,
    sourceOrderId: order.id,
    originNetworkOrderId: order.id,
    originNetworkFolio: folio,
    followUps: [
      {
        action: 'physical_record_created',
        user: userName,
        at: now,
        note: `Registro físico creado por acuerdo mutuo en ${destinationPhrase} desde reporte de red ${folio}`
      }
    ]
  };
  const physicalFolio = typeof getOrderFolio === 'function' ? getOrderFolio(newPhysical) : '';

  state.workOrders = state.workOrders || [];
  state.workOrders.push(newPhysical);
  const physSaved = await saveRecord('workOrders', newPhysical);
  if (physSaved === false) {
    state.workOrders = state.workOrders.filter(item => item.id !== newPhysical.id);
    notify('No se pudo guardar el detalle físico. Intente nuevamente.', 'err');
    return;
  }

  // Cerrar el reporte de red original
  order.status = 'completada';
  order.completedAt = now;
  order.closedReason = 'physical_registered';
  order.reviewOpenedAt = '';
  order.reviewOpenedById = '';
  order.reviewOpenedByName = '';
  order.reviewOpenedByUsername = '';
  order.updatedAt = now;
  order.updatedById = currentUser.id || '';
  order.technicianReport = {
    ...(order.technicianReport || {}),
    result: 'completada',
    solution: `Concluido por pase a detalle físico acordado por ambas partes en ${destinationPhrase}: ${description}`,
    completedAt: now
  };

  appendSharedNetworkFollowUp(
    order,
    'physical',
    `Enviado a Detalle Físico (${targetLabel}) por acuerdo mutuo`,
    `Acuerdo mutuo completado. Registrado en ${destinationPhrase}: "${description}". Reporte de red cerrado.`
  );
  const lastFu = Array.isArray(order.followUps) && order.followUps.length ? order.followUps[order.followUps.length - 1] : null;
  if (lastFu) {
    lastFu.physicalOrderId = newPhysical.id;
    lastFu.physicalOrderFolio = physicalFolio;
    lastFu.physicalTargetType = targetType;
    lastFu.physicalTargetName = targetPlace;
    lastFu.sentToPhysicalAt = now;
  }
  delete order.physicalProposal;
  setUpdatedAudit(order, `confirmó acuerdo mutuo y cerró detalle de red con registro físico en ${destinationPhrase}`);

  const saved = await saveRecord('workOrders', order);
  if (!saved) {
    notify('No se pudo guardar la actualización del reporte. Intente nuevamente.', 'err');
    return;
  }

  try {
    if (typeof broadcastNetworkOrderChange === 'function') {
      broadcastNetworkOrderChange(order, 'sent_to_physical');
    }
  } catch (e) {
    console.warn('broadcastNetworkOrderChange error:', e);
  }

  if (currentOrderReportId === order.id) {
    currentOrderReportId = '';
    CM('order-tech-report-mo');
  }

  notify(`Acuerdo completado: Detalle físico registrado en ${destinationPhrase} y reporte de red ${folio} cerrado.`, 'ok');
  await loadOrderPage();
}

async function rejectSendNetworkToPhysical(id) {
  const order = (state.workOrders || []).find(item => item.id === id && !item.deletedAt);
  if (!order) return notify('No se encontró el detalle solicitado.', 'err');
  const physStatus = getPhysicalDerivationStatus(order);
  if (!physStatus.pending) return;

  const reason = await askReasonPrompt({
    title: 'Rechazar pase a Detalles Físicos',
    message: 'Indica brevemente por qué este caso debe continuar atendiéndose en Detalles de Red:',
    placeholder: 'Ej. Aún podemos validar configuración remota con el cliente...',
    confirmText: 'Mantener en Red',
    cancelText: 'Cancelar',
    tone: 'danger',
    emptyWarning: 'Por favor indica el motivo para mantener el caso en Detalles de Red.'
  });
  if (!reason || !reason.trim()) return;

  const currentUser = getCurrentUser();
  const userName = currentUser.name || currentUser.username || 'Usuario';
  const now = new Date().toISOString();
  order.updatedAt = now;
  order.updatedById = currentUser.id || '';

  appendSharedNetworkFollowUp(
    order,
    'physical_rejected',
    'Pase a Detalles Físicos descartado',
    `${userName}: ${reason.trim()}`
  );
  setUpdatedAudit(order, 'descartó propuesta de envío a detalles físicos');

  updateOrderChatLive(order);
  renderWOs();

  const saved = await saveRecord('workOrders', order);
  if (!saved) return notify('No se pudo guardar la respuesta.', 'err');

  try {
    if (typeof broadcastNetworkOrderChange === 'function') {
      broadcastNetworkOrderChange(order, 'updated');
    }
  } catch (e) { }

  updateOrderChatLive(order);
  renderWOs();
  notify('El caso permanece en Detalles de Red.', 'ok');
}

async function openWOCopy(id) {
  const source = (state.workOrders || []).find(item => item.id === id && !item.deletedAt);
  if (!source) return;
  if (source.status !== 'completada') return notify('Solo puedes copiar un detalle que ya esté solucionado. Para uno abierto usa Volver a enviar.', 'warn');
  CM('order-actions-mo');
  await openWO(id);
  editingWOId = '';
  copyingWOFromId = id;
  document.getElementById('wo-id').value = '';
  document.getElementById('wo-modal-title').textContent = 'Copiar como nuevo detalle';
  const saveButton = document.querySelector('#wo-mo .card-actions .bc');
  if (saveButton) saveButton.textContent = 'Crear nuevo detalle';
  woEvidencePhotos = [];
  renderWOEvidencePhotos();
}

function solveWOFromActions(id) {
  CM('order-actions-mo');
  void markWODone(id);
}

function hideOrderActionForm() {
  const form = document.getElementById('order-action-form');
  if (form) form.hidden = true;
}

function showOrderActionForm(id, mode) {
  const settings = {
    reviewed: { label: '¿Qué se hizo para intentar solucionarlo?', hint: 'Obligatorio', placeholder: 'Describe la revisión, ajuste o prueba realizada...', button: 'Guardar como revisado', handler: 'markWOReviewed' },
    physical: { label: '¿Qué detalle físico se presentó?', hint: 'Obligatorio', placeholder: 'Describe la falla física detectada y lo que debe atenderse...', button: 'Enviar a detalles físicos', handler: 'sendWOToPhysical' },
    same: { label: 'Información nueva', hint: 'Opcional', placeholder: 'Agrega únicamente lo nuevo que reportó el cliente, si existe...', button: 'Guardar: sigue el mismo tema', handler: 'markWOSameIssue' }
  };
  const setting = settings[mode];
  const form = document.getElementById('order-action-form');
  if (!setting || !form) return;
  document.getElementById('order-action-note-label').textContent = setting.label;
  const hint = document.getElementById('order-action-note-hint');
  hint.textContent = setting.hint;
  hint.classList.toggle('is-required', mode !== 'same');
  const textarea = document.getElementById('order-action-note');
  textarea.value = '';
  textarea.placeholder = setting.placeholder;
  const confirm = document.getElementById('order-action-confirm');
  confirm.textContent = setting.button;
  confirm.setAttribute('onclick', `${setting.handler}('${id}')`);
  form.hidden = false;
  setTimeout(() => textarea.focus(), 50);
}

function openOrderActions(id) {
  const order = (state.workOrders || []).find(item => item.id === id && !item.deletedAt);
  if (!order) return notify('No se encontró el detalle solicitado.', 'err');
  if (order.detailKind !== 'network') return notify('Estas acciones solo están disponibles para detalles de red.', 'warn');
  const status = getOrderStatusMeta(order);
  const solved = order.status === 'completada';
  let modal = document.getElementById('order-actions-mo');
  if (!modal) {
    document.body.insertAdjacentHTML('beforeend', '<div class="mo order-actions-mo" id="order-actions-mo"><div class="md order-actions-card" id="order-actions-card"></div></div>');
    modal = document.getElementById('order-actions-mo');
  }
  document.getElementById('order-actions-card').innerHTML = `
    <div class="modal-head"><div><h2>Acciones del detalle</h2><p>${orderEscape(getOrderFolio(order))} · Creado ${orderEscape(formatOrderDate(order.createdAt))}</p></div><button type="button" class="wo-modal-close" aria-label="Cerrar" onclick="CM('order-actions-mo')"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <div class="order-action-current"><span>Estado actual</span><strong class="order-status-badge ${status.className}">${status.label}</strong></div>
    ${order.reviewOpenedAt ? `<p class="order-action-review-meta">Abierta para revisión: <strong>${orderEscape(orderReviewOpenedSummary(order))}</strong></p>` : ''}
    <div class="order-workflow-actions">
      ${!solved ? `<button type="button" class="btn action-reviewed" onclick="showOrderActionForm('${orderEscape(id)}','reviewed')">Revisado</button><button type="button" class="btn action-solved" onclick="solveWOFromActions('${orderEscape(id)}')">Solucionado</button>` : ''}
      ${!solved && order.detailKind === 'network' ? `<button type="button" class="btn action-physical" onclick="openInsertPhysicalRecordModal('${orderEscape(id)}')">Registrar detalle físico</button>` : ''}
      ${!solved ? `<button type="button" class="btn action-same" onclick="showOrderActionForm('${orderEscape(id)}','same')">Sigue el mismo tema</button><button type="button" class="btn action-resend" onclick="resendWO('${orderEscape(id)}')">Volver a enviar</button>` : ''}
      <button type="button" class="btn action-copy" ${solved ? `onclick="openWOCopy('${orderEscape(id)}')"` : 'disabled title="Disponible cuando esté solucionado"'}>Copiar como nuevo</button>
    </div>
    <div id="order-action-form" class="order-action-form" hidden>
      <label class="fi order-action-note"><span><b id="order-action-note-label"></b> <em id="order-action-note-hint"></em></span><textarea id="order-action-note" rows="3"></textarea></label>
      <div><button type="button" class="btn bgh" onclick="hideOrderActionForm()">Cancelar</button><button type="button" class="btn bc" id="order-action-confirm">Guardar</button></div>
    </div>
    <p class="order-action-help">Volver a enviar conserva el folio y la fecha de creación. Copiar genera un folio nuevo y solo está disponible al estar solucionado.</p>`;
  OM('order-actions-mo');
}

async function deleteWO(id) {
  const w = (state.workOrders || []).find(x => x.id === id && !x.deletedAt);
  if (!w) return;
  await handleProtectedDelete({
    targetType: 'detail',
    targetId: id,
    targetName: w.clientName || w.title || w.description || 'detalle',
    applyDelete: () => {
      setDeletedAudit(w, 'elimino orden');
      try {
        if (typeof broadcastNetworkOrderChange === 'function') {
          broadcastNetworkOrderChange(w, 'deleted');
        }
      } catch (e) { }
    },
    refresh: () => { void loadOrderPage(); }
  });
}

function getOrderLocationInfo(order) {
  const raw = String(order.detailLocation || order.location || '').trim();

  // En la tabla de Órdenes solo se muestra la ubicación capturada en la orden.
  // No usamos coordenadas del nodo ni de la antena, porque esa columna es del cliente/detalle.
  const parsed = getLocationDisplay(raw);
  const lat = safeFloat(parsed.lat);
  const lng = safeFloat(parsed.lng);
  const hasCoords = !isNaN(lat) && !isNaN(lng);
  return {
    raw,
    source: raw ? 'manual' : 'none',
    lat,
    lng,
    hasCoords,
    hasLocation: parsed.hasLocation,
    label: parsed.label,
    url: parsed.url
  };
}

function renderOrderLocationCell(order) {
  const loc = getOrderLocationInfo(order);
  if (!loc.url) {
    return `<span class="order-location-muted ${loc.hasLocation ? '' : 'no-location'}">${orderEscape(loc.label || 'Sin ubicación')}</span>`;
  }
  return `
    <a class="order-location-link" href="${loc.url}" target="_blank" rel="noopener">Abrir Maps</a>
    <div class="order-location-muted">${orderEscape(loc.label)}</div>`;
}

function getOrderPlace(order) {
  const node = getOrderNode(order);
  const code = String(node?.nodeCode || order.nodeCode || '').trim();
  const name = String(node?.town || order.town || order.nodeName || '').trim();
  if (code && name && !normalizeName(name).includes(normalizeName(code))) return `${code} · ${name}`;
  if (name || code) return name || code;
  const equipment = order.equipmentId ? (state.equipment || []).find(item => item.id === order.equipmentId && !item.deletedAt) : null;
  return equipment?.name || order.equipmentName || 'Sin lugar ligado';
}

function getOrderReportPhotos(order) {
  if (!order) return [];
  const list = [];
  const seen = new Set();
  const add = (url) => {
    if (url && typeof url === 'string' && !seen.has(url)) {
      seen.add(url);
      list.push(url);
    }
  };

  // 1. Fotos adjuntas al registrar la orden
  if (Array.isArray(order.evidencePhotos)) order.evidencePhotos.forEach(add);
  if (order.evidencePhoto) add(order.evidencePhoto);

  // 2. Fotos del reporte técnico
  const report = order.technicianReport || {};
  if (Array.isArray(report.evidencePhotos)) report.evidencePhotos.forEach(add);
  if (Array.isArray(report.photos)) report.photos.forEach(add);
  if (report.evidencePhoto) add(report.evidencePhoto);
  const residential = report.residentialInstallation || {};
  [residential.passwordPhoto, residential.contractPhoto, ...(Array.isArray(residential.contractPhotos) ? residential.contractPhotos : []), residential.paymentProofPhoto, residential.serialPhoto, residential.modemPhoto, ...(Array.isArray(residential.installationPhotos) ? residential.installationPhotos : [])].forEach(add);

  // 3. Fotos en seguimientos de devolución, resolución o no realizable
  if (Array.isArray(order.followUps)) {
    for (const f of order.followUps) {
      if (Array.isArray(f.photos)) f.photos.forEach(add);
      if (Array.isArray(f.evidencePhotos)) f.evidencePhotos.forEach(add);
      if (f.photo) add(f.photo);
    }
  }

  return list;
}

function orderHasViewableReport(order) {
  const report = order?.technicianReport || {};
  const hasDetails = !!(report.solution || report.reason || report.observations || report.materialUsed);
  return hasDetails && getOrderReportPhotos(order).length > 0;
}


