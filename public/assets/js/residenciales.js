// El módulo usa las mismas órdenes y reportes que Planificar.
let residentialView = ['new', 'details', 'installed'].includes(new URLSearchParams(location.search).get('residentialView'))
  ? new URLSearchParams(location.search).get('residentialView') : 'new';
let residentialCompletionId = '';
let residentialSaving = false;
let residentialUploads = 0;
let residentialPhotos = {};
const RESIDENTIAL_EVIDENCE = { serial: 'Foto trasera del módem (serial)', installation: 'Fotos de la instalación (mín. 2)', contract: 'Foto del contrato (1 imagen)' };
const RESIDENTIAL_FIELDS = [
  ['number', 'No.', 'text'], ['zone', 'ZONA', 'text'], ['town', 'PUEBLO', 'text'],
  ['customerName', 'CLIENTE', 'text'], ['ip', 'IP (Opcional)', 'text'], ['serialNumber', 'SERIE MÓDEM (AUTO / EDITABLE)', 'text'],
  ['serviceType', 'TIPO', 'text'], ['cutoff', 'CORTE', 'text'], ['phone', 'TELÉFONO', 'tel'],
  ['location', 'UBICACIÓN', 'text'], ['password', 'CONTRASEÑA', 'text'], ['technician', 'TÉCNICO', 'text'],
  ['installationDate', 'FECHA DE INSTALACIÓN', 'date'], ['equipmentCount', 'No. EQUIPOS', 'number'],
  ['installationCost', 'COSTO DE INSTALACIÓN', 'text']
];
const RESIDENTIAL_OPTIONS = {
  serviceType: ['PAGO', 'CONTRATO'], cutoff: ['1 AL 5', '15 AL 20', 'N/A']
};
let residentialDirectInstalledMode = false;

function canRegisterDirectResidentialInstalled() {
  return typeof userHasRole === 'function' && userHasRole('administrador', 'admin', 'soporte');
}

function findResidentialTechnicianRecord(selectedName) {
  const target = typeof normalizeName === 'function' ? normalizeName(selectedName || '') : String(selectedName || '').trim().toLowerCase();
  if (!target) return null;
  const users = (typeof state !== 'undefined' && Array.isArray(state.users) ? state.users : []).filter(u => !u.deletedAt && u.active !== false);
  const techs = (typeof state !== 'undefined' && Array.isArray(state.technicians) ? state.technicians : []).filter(t => !t.deletedAt && t.estado !== 'inactivo');
  const norm = v => (typeof normalizeName === 'function' ? normalizeName(v || '') : String(v || '').trim().toLowerCase());
  const matchedUser = users.find(u => norm(u.name || u.username) === target || norm(u.username) === target);
  const matchedTech = techs.find(t => norm(t.nombre || t.name) === target || (matchedUser && (t.userId === matchedUser.id || t.id === matchedUser.id)));
  return {
    techId: matchedTech?.id || matchedUser?.id || '',
    userId: matchedUser?.id || matchedTech?.userId || matchedTech?.id || '',
    name: matchedUser?.name || matchedTech?.nombre || matchedTech?.name || selectedName
  };
}

function residentialFieldOptions(key) {
  if (key === 'zone') return (typeof REGS !== 'undefined' ? REGS : []).map(zone => [zone.id, zone.n]);
  if (key === 'technician') {
    const users = (typeof state !== 'undefined' && Array.isArray(state.users) ? state.users : []).filter(user => {
      if (user.deletedAt || user.active === false) return false;
      const r = typeof normalizeRole === 'function' ? normalizeRole(user.role) : String(user.role || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      return r === 'tecnico' || r === 'tecnica';
    });
    const technicians = (typeof state !== 'undefined' && Array.isArray(state.technicians) ? state.technicians : []).filter(tech => !tech.deletedAt && tech.estado !== 'inactivo');
    const names = [...users.map(user => user.name || user.username), ...technicians.map(tech => tech.nombre || tech.name)].filter(Boolean);
    return [...new Set(names)].map(name => [name, name]);
  }
  return (RESIDENTIAL_OPTIONS[key] || []).map(value => [value, key === 'installationCost' && value !== 'N/A' ? `$${Number(value).toLocaleString('es-MX')}` : value]);
}

function setResidentialNoPhone() {
  const input = document.getElementById('residential-phone');
  if (input) {
    input.value = 'No tiene número';
    input.focus();
  }
}

function useCurrentResidentialCoordinates() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    if (typeof notify === 'function') notify('Este dispositivo no permite obtener la ubicación por GPS.', 'warn');
    return;
  }
  const btn = document.getElementById('residential-use-gps-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Obteniendo GPS...'; }
  navigator.geolocation.getCurrentPosition(pos => {
    const field = document.getElementById('residential-location');
    if (field) field.value = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;
    if (btn) { btn.disabled = false; btn.textContent = 'Ubicación agregada'; }
  }, () => {
    if (btn) { btn.disabled = false; btn.textContent = 'Mi ubicación actual'; }
    if (typeof notify === 'function') notify('No se pudo obtener GPS en este momento.', 'warn');
  }, { enableHighAccuracy: false, timeout: 7000, maximumAge: 60000 });
}

function onResidentialTownChange() {
  const townEl = document.getElementById('residential-town');
  const zoneEl = document.getElementById('residential-zone');
  const typed = String(townEl?.value || '').trim();
  if (!typed || typeof state === 'undefined' || !Array.isArray(state.nodes)) return;
  const norm = v => (typeof normalizeName === 'function' ? normalizeName(v || '') : String(v || '').trim().toLowerCase());
  const match = state.nodes.find(n => !n.deletedAt && (norm(n.town || n.name) === norm(typed) || norm(`${n.nodeCode || ''} · ${n.town || n.name}`) === norm(typed)));
  if (match) {
    if (match.town && townEl) townEl.value = match.town;
    if (match.zone && zoneEl && !zoneEl.value) zoneEl.value = match.zone;
  }
}

function renderResidentialField(key, label, type, value) {
  const selected = String(value ?? '');
  if (['zone', 'serviceType', 'cutoff', 'technician'].includes(key)) {
    const options = residentialFieldOptions(key);
    // Conservar valores anteriores al consultar o retomar un registro.
    if (selected && !options.some(([id]) => String(id) === selected)) options.push([selected, selected]);
    const displayLabel = (key === 'technician' && residentialDirectInstalledMode) ? 'TÉCNICO QUE INSTALÓ' : label;
    return `<div class="fi"><label for="residential-${key}">${displayLabel} *</label><select class="input" id="residential-${key}" required><option value="">Selecciona</option>${options.map(([id, name]) => `<option value="${orderEscape(id)}" ${String(id) === selected ? 'selected' : ''}>${orderEscape(name)}</option>`).join('')}</select></div>`;
  }
  const isOptional = key === 'ip' || key === 'serialNumber';
  const canEditIp = typeof userHasRole === 'function' && userHasRole('administrador', 'admin', 'soporte');
  if (key === 'ip' && !canEditIp) {
    return `<label class="fi">${label} <span class="optional-label">Solo Soporte / Admin</span><input class="input" id="residential-${key}" type="${type}" value="${orderEscape(selected)}" readonly placeholder="La asigna Soporte o Administrador" style="background:#f8fafc;color:#64748b;"></label>`;
  }
  if (key === 'phone') {
    return `<div class="fi"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><label for="residential-phone" style="margin:0;">${label} *</label><button type="button" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;min-height:24px;" onclick="setResidentialNoPhone()">No tiene número</button></div><input class="input" id="residential-phone" type="tel" value="${orderEscape(selected)}" required inputmode="tel" placeholder="10 dígitos (o 'No tiene número')"></div>`;
  }
  if (key === 'location') {
    return `<div class="fi"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><label for="residential-location" style="margin:0;">${label} *</label><button type="button" id="residential-use-gps-btn" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;min-height:24px;" onclick="useCurrentResidentialCoordinates()">Mi ubicación actual</button></div><input class="input" id="residential-location" type="text" value="${orderEscape(selected)}" required placeholder="Coordenadas, enlace de Maps o dirección"></div>`;
  }
  if (key === 'town') {
    const nodes = typeof state !== 'undefined' && Array.isArray(state.nodes) ? state.nodes.filter(n => !n.deletedAt) : [];
    const townOpts = [...new Set(nodes.map(n => n.town || n.name).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    return `<div class="fi"><label for="residential-town">${label} *</label><input class="input" id="residential-town" type="text" list="residential-town-options" autocomplete="off" value="${orderEscape(selected)}" required placeholder="Escribe o elige la comunidad" onchange="onResidentialTownChange()"><datalist id="residential-town-options">${townOpts.map(t => `<option value="${orderEscape(t)}"></option>`).join('')}</datalist></div>`;
  }
  if (key === 'equipmentCount' && residentialDirectInstalledMode) {
    return `<div class="fi"><label for="residential-equipmentCount">${label} *</label><input class="input" id="residential-equipmentCount" type="number" value="${orderEscape(selected)}" required min="1" step="1" placeholder="Ej. 2 (Normal) o 4 (Mesh/Switch)"><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;"><button type="button" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;min-height:24px;" onclick="document.getElementById('residential-equipmentCount').value='2'">2 equipos (Normal)</button><button type="button" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;min-height:24px;" onclick="document.getElementById('residential-equipmentCount').value='4'">4 equipos (Mesh + Switch)</button></div></div>`;
  }
  if (key === 'installationCost' && residentialDirectInstalledMode) {
    return `<div class="fi"><label for="residential-installationCost">${label} *</label><input class="input" id="residential-installationCost" type="text" value="${orderEscape(selected)}" required placeholder="Ej. 1500, 2500 o N/A"><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;"><button type="button" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;min-height:24px;" onclick="document.getElementById('residential-installationCost').value='1500'">$1,500 Préstamo</button><button type="button" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;min-height:24px;" onclick="document.getElementById('residential-installationCost').value='2500'">$2,500 Propiedad</button><button type="button" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;min-height:24px;" onclick="document.getElementById('residential-installationCost').value='N/A'">N/A</button></div></div>`;
  }
  const placeholder = key === 'ip'
    ? 'Ej. 192.168.1.20 (opcional, no repetir)'
    : (key === 'serialNumber'
      ? 'Se extrae de la foto o puedes escribirlo'
      : (key === 'equipmentCount' ? 'Ej. 1, 2, 3, 4...' : (key === 'installationCost' ? 'Ej. 1500 o N/A' : '')));
  const extraAttrs = key === 'equipmentCount' ? 'min="1" step="1"' : '';
  return `<label class="fi">${label}${isOptional ? '' : ' *'}<input class="input" id="residential-${key}" type="${type}" value="${orderEscape(selected)}" ${isOptional ? '' : 'required'} ${extraAttrs} ${placeholder ? `placeholder="${orderEscape(placeholder)}"` : ''} ${key === 'number' ? 'readonly' : ''} ${key === 'phone' ? 'inputmode="tel"' : ''}></label>`;
}

function matchesResidentialView(order, view) {
  if (!order || order.deletedAt) return false;
  const isMirroredModem = (typeof isMirroredNetworkModemOrder === 'function')
    ? isMirroredNetworkModemOrder(order)
    : (order.detailKind === 'network' && String(order.category || '').trim().toLowerCase() === 'detalle_modem_red');
  if (view === 'details') {
    if (isMirroredModem) return true;
    return order.detailKind === 'residential' && order.category !== 'instalacion_residencial';
  }
  if (order.detailKind !== 'residential') return false;
  return order.category === 'instalacion_residencial'
    && (view === 'installed' ? order.status === 'completada' : order.status !== 'completada');
}

function updateResidentialWorkspace() {
  let workspace = document.getElementById('residential-workspace');
  if (!workspace) {
    workspace = document.createElement('section');
    workspace.id = 'residential-workspace';
    workspace.className = 'content-card residential-workspace';
    workspace.innerHTML = `<div class="residential-workspace-tabs-row"><div class="residential-tabs" role="tablist" aria-label="Servicios residenciales">
      ${[['new', 'Nuevas instalaciones'], ['details', 'Detalles'], ['installed', 'Instalados']].map(([key, label]) => `<button type="button" role="tab" class="btn bgh" data-residential-view="${key}" onclick="selectResidentialView('${key}')">${label}</button>`).join('')}</div>
      <div class="residential-workspace-actions"><a id="residential-tech-back" class="btn bgh" href="planificar.html">Volver a mi ruta</a></div></div>
      <p id="residential-section-description" hidden></p>`;
    document.querySelector('.orders-hero')?.insertAdjacentElement('afterend', workspace);
  }
  const active = activeOrderDetailKind === 'residential';
  const techBackBtn = document.getElementById('residential-tech-back');
  const isTechUser = typeof userHasRole === 'function' && userHasRole('tecnico');
  if (techBackBtn) techBackBtn.hidden = !isTechUser;
  const actionsWrap = workspace.querySelector('.residential-workspace-actions');
  if (actionsWrap) actionsWrap.hidden = !isTechUser;
  workspace.hidden = !active;
  workspace.querySelectorAll('[data-residential-view]').forEach(button => {
    const selected = button.dataset.residentialView === residentialView;
    button.classList.toggle('is-active', selected);
    button.setAttribute('aria-selected', String(selected));
  });
  const descEl = document.getElementById('residential-section-description');
  if (descEl) descEl.hidden = true;
  const newButton = document.querySelector('.order-new-button');
  if (active && newButton) newButton.textContent = residentialView === 'details' ? '+ Nuevo detalle residencial' : '+ Nueva instalación';
}

async function selectResidentialView(view) {
  if (!['new', 'details', 'installed'].includes(view)) return;
  residentialView = view;
  orderCurrentPage = 1;
  Object.values(activeOrderFilters).forEach(values => values.clear());
  const search = document.getElementById('wo-search');
  if (search) search.value = '';
  const url = new URL(location.href);
  url.searchParams.set('residentialView', view);
  history.replaceState({}, '', url);
  updateResidentialWorkspace();
  if (typeof renderOrderFilterMenus === 'function') renderOrderFilterMenus();
  renderActiveOrderFilters();
  renderWOs();
  await loadOrderPage();
}

function canCompleteResidentialInstallation(order) {
  return Boolean(order && !order.deletedAt && order.detailKind === 'residential'
    && order.category === 'instalacion_residencial' && order.status !== 'completada'
    && userHasRole('administrador', 'admin', 'tecnico'));
}

function openDirectResidentialInstalledModal() {
  if (!canRegisterDirectResidentialInstalled()) {
    return notify('Solo Administrador o Soporte pueden registrar instalaciones completadas directamente.', 'warn');
  }
  return openResidentialCompletion('__NEW_DIRECT__', { directInstalled: true });
}

function openResidentialCompletion(id, options = {}) {
  const isDirectInstalled = Boolean(options?.directInstalled || id === '__NEW_DIRECT__');
  if (isDirectInstalled) {
    if (!canRegisterDirectResidentialInstalled()) return notify('Solo Administrador o Soporte pueden registrar instalaciones en Instalados.', 'warn');
  }
  const order = isDirectInstalled ? {} : state.workOrders.find(item => item.id === id);
  if (!isDirectInstalled && !canCompleteResidentialInstallation(order)) return notify('Este registro debe completarlo un administrador o técnico.', 'warn');
  if (residentialSaving || residentialUploads) return;
  residentialDirectInstalledMode = isDirectInstalled;
  residentialCompletionId = isDirectInstalled ? '__NEW_DIRECT__' : id;
  const previous = order.technicianReport?.residentialInstallation || {};
  const defaultInstallDate = previous.installationDate || new Date().toLocaleDateString('en-CA');
  const autoCutoff = (!previous.cutoff && typeof computeResidentialBillingSchedule === 'function')
    ? computeResidentialBillingSchedule(defaultInstallDate).cutoff
    : '';
  const defaults = {
    number: isDirectInstalled ? 'Automático (NEWR)' : (typeof getOrderFolio === 'function' ? getOrderFolio(order) : (order.folio || order.id)),
    zone: order.region || '',
    town: order.town || '', customerName: order.clientName || '', phone: order.clientPhone || '',
    location: order.detailLocation || '', technician: order.assignedUserName || '',
    installationDate: defaultInstallDate, cutoff: autoCutoff, installationCost: order.visitType === 'instalacion_2500' ? '2500' : order.visitType === 'instalacion_1500' ? '1500' : '', ...previous
  };
  defaults.number = isDirectInstalled ? 'Automático (NEWR)' : (order.folio || defaults.number);
  defaults.zone = previous.zoneId || defaults.zone;
  const existingSerialPhoto = previous.serialPhoto || previous.modemPhoto || '';
  residentialPhotos = {
    serial: existingSerialPhoto ? [existingSerialPhoto] : [],
    contract: [...(previous.contractPhotos || (previous.contractPhoto ? [previous.contractPhoto] : []))].slice(0, 1),
    installation: [...(previous.installationPhotos || [])]
  };
  let modal = document.getElementById('residential-completion-mo');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'residential-completion-mo';
    modal.className = 'mo';
    document.body.appendChild(modal);
    modal.addEventListener('netops:before-modal-close', event => {
      if (residentialSaving || residentialUploads) event.preventDefault();
    });
  }
  const modalTitleText = isDirectInstalled ? 'Registrar instalación completada' : 'Completar instalación residencial';
  const modalSubtitleText = isDirectInstalled
    ? 'Llena todos los datos de campo, elige al técnico que realizó la instalación y adjunta las evidencias para registrarla directo en Instalados.'
    : 'Registra el servicio y adjunta las evidencias para pasarlo a Instalados.';
  const paymentFieldHtml = isDirectInstalled
    ? `<div class="fi"><label for="residential-paymentMethod">MÉTODO DE PAGO <span class="optional-label">Opcional</span></label><select class="input" id="residential-paymentMethod"><option value="">Selecciona</option><option value="efectivo">Efectivo</option><option value="transferencia">Transferencia</option></select></div>`
    : '';
  modal.innerHTML = `<div class="md residential-completion-modal" role="dialog" aria-modal="true" aria-labelledby="residential-completion-title">
    <form id="residential-completion-form" onsubmit="event.preventDefault();saveResidentialCompletion()">
    <div class="modal-head"><div><h2 id="residential-completion-title">${modalTitleText}</h2><p>${modalSubtitleText}</p></div><button type="button" class="btn bgh" onclick="closeResidentialCompletion()" aria-label="Cerrar">×</button></div>
    <div id="residential-completion-error" role="alert" hidden></div>
    <div class="residential-form-grid">
    ${RESIDENTIAL_FIELDS.map(([key, label, type]) => renderResidentialField(key, label, type, defaults[key])).join('')}${paymentFieldHtml}</div>
    <p>Adjunta foto trasera del módem (código de barras y S/N para leer la serie), contrato e instalación.</p>
    <div class="residential-evidence-grid">${Object.entries(RESIDENTIAL_EVIDENCE).map(([key, label]) => `<section class="residential-evidence"><label for="residential-file-${key}">${label} *</label><input id="residential-file-${key}" type="file" accept="image/*" ${(key === 'serial' || key === 'contract') ? '' : 'multiple'} onchange="addResidentialCompletionPhotos('${key}',this)"><div id="residential-preview-${key}" class="residential-photo-preview"></div>${key === 'serial' ? '<div id="residential-serial-ocr-status" style="display:none;margin-top:6px;font-size:11.5px;font-weight:700;padding:5px 8px;border-radius:7px;background:#eff6ff;color:#1d4ed8;"></div>' : ''}${key === 'contract' ? '<div id="residential-contract-ocr-status" style="display:none;margin-top:6px;font-size:11.5px;font-weight:700;padding:5px 8px;border-radius:7px;background:#eff6ff;color:#1d4ed8;"></div>' : ''}</section>`).join('')}</div>
    <label class="fi">Observaciones<textarea class="input" id="residential-notes" rows="3">${orderEscape(order.technicianReport?.observations || '')}</textarea></label>
    <div class="card-actions"><button type="button" class="btn bgh" onclick="closeResidentialCompletion()">Cancelar</button><button id="residential-save" class="btn bc" type="submit">${isDirectInstalled ? 'Registrar en Instalados' : 'Guardar e instalar'}</button></div>
    </form></div>`;
  const dateField = document.getElementById('residential-installationDate');
  const cutoffField = document.getElementById('residential-cutoff');
  if (dateField && cutoffField && typeof computeResidentialBillingSchedule === 'function' && typeof dateField.addEventListener === 'function') {
    dateField.addEventListener('change', () => {
      if (cutoffField.value === 'N/A') return;
      cutoffField.value = computeResidentialBillingSchedule(dateField.value).cutoff;
    });
  }
  renderResidentialCompletionPhotos();
  OM(modal.id);
}

function closeResidentialCompletion() {
  if (residentialSaving || residentialUploads) return notify('Espera a que termine el proceso.', 'warn');
  residentialDirectInstalledMode = false;
  CM('residential-completion-mo');
}

async function addResidentialCompletionPhotos(kind, input) {
  if (residentialSaving || !Object.hasOwn(RESIDENTIAL_EVIDENCE, kind)) return;
  const files = Array.from(input.files || []);
  residentialUploads++;
  document.getElementById('residential-save').disabled = true;
  try {
    for (const file of files) {
      if (!file.type.startsWith('image/')) throw new Error('Selecciona archivos de imagen.');
      const photo = await compressWOEvidenceImage(file);
      if (kind === 'serial' || kind === 'contract') {
        residentialPhotos[kind] = [photo];
      } else {
        residentialPhotos[kind].push(photo);
      }
      if (kind === 'serial' && typeof extractModemSerialFromImage === 'function') {
        const statusEl = document.getElementById('residential-serial-ocr-status');
        if (statusEl) {
          statusEl.style.display = 'block';
          statusEl.style.background = '#eff6ff';
          statusEl.style.color = '#1d4ed8';
          statusEl.textContent = 'Leyendo número de serie de la imagen...';
        }
        const ocr = await extractModemSerialFromImage(file).catch(() => ({ serial: '' }));
        const serialInput = document.getElementById('residential-serialNumber');
        if (ocr?.serial) {
          if (serialInput) serialInput.value = ocr.serial;
          if (statusEl) {
            statusEl.style.background = '#ecfdf5';
            statusEl.style.color = '#047857';
            statusEl.textContent = `Serie detectada: ${ocr.serial}`;
          }
        } else if (statusEl) {
          statusEl.style.background = '#fffbeb';
          statusEl.style.color = '#b45309';
          statusEl.textContent = 'Imagen cargada. Si lo necesitas, escribe la serie arriba.';
        }
      }
      if (kind === 'contract' && typeof extractContractDataFromImage === 'function') {
        const statusEl = document.getElementById('residential-contract-ocr-status');
        if (statusEl) {
          statusEl.style.display = 'block';
          statusEl.style.background = '#eff6ff';
          statusEl.style.color = '#1d4ed8';
          statusEl.textContent = 'Leyendo datos del contrato...';
        }
        const ocr = await extractContractDataFromImage(file).catch(() => ({ fields: {}, summaryParts: [] }));
        const fields = ocr?.fields || {};
        const setIfEmpty = (elId, val) => {
          const el = document.getElementById(elId);
          if (el && !String(el.value || '').trim() && val != null && String(val).trim() !== '') el.value = String(val);
        };
        setIfEmpty('residential-installationCost', fields.installationCost);
        setIfEmpty('residential-equipmentCount', fields.equipmentCount);
        setIfEmpty('residential-serialNumber', fields.serialNumber);
        setIfEmpty('residential-serviceType', fields.serviceType);
        setIfEmpty('residential-cutoff', fields.cutoff);
        if (statusEl) {
          if (ocr?.summaryParts?.length) {
            statusEl.style.background = '#ecfdf5';
            statusEl.style.color = '#047857';
            statusEl.textContent = `Detectado: ${ocr.summaryParts.join(' · ')}`;
          } else {
            statusEl.style.background = '#f8fafc';
            statusEl.style.color = '#475569';
            statusEl.textContent = 'Contrato adjuntado. Revisa o completa los campos manualmente.';
          }
        }
      }
    }
  } catch (error) { notify(error.message || 'No se pudo leer la imagen.', 'err'); }
  finally {
    renderResidentialCompletionPhotos();
    input.value = '';
    residentialUploads--;
    document.getElementById('residential-save').disabled = residentialUploads > 0;
  }
}

function removeResidentialCompletionPhoto(kind, index) {
  if (residentialSaving || residentialUploads) return;
  if (!Object.hasOwn(RESIDENTIAL_EVIDENCE, kind)) return;
  residentialPhotos[kind].splice(index, 1);
  renderResidentialCompletionPhotos();
}

function renderResidentialCompletionPhotos() {
  Object.keys(RESIDENTIAL_EVIDENCE).forEach(kind => {
    const photos = residentialPhotos[kind];
    document.getElementById(`residential-preview-${kind}`).innerHTML = photos.map((photo, index) => `<div><img src="${orderEscape(photo)}" alt="${RESIDENTIAL_EVIDENCE[kind]}"><button type="button" class="btn bgh" aria-label="Quitar foto" onclick="removeResidentialCompletionPhoto('${kind}',${index})">Quitar</button></div>`).join('');
  });
}

function validateResidentialCompletion(data, photos) {
  for (const [key, label] of RESIDENTIAL_FIELDS) {
    if (key === 'ip' || key === 'serialNumber') continue;
    if (data[key] == null || !String(data[key]).trim()) return `Completa ${label}.`;
  }
  const phoneTrim = String(data.phone || '').trim();
  const isNoPhone = /^no tiene n[uú]mero$/i.test(phoneTrim);
  const digits = phoneTrim.replace(/\D/g, '');
  if (!isNoPhone && (digits.length < 10 || digits.length > 15 || /^0+$/.test(digits))) return 'Escribe un teléfono válido de 10 a 15 dígitos o usa "No tiene número".';
  for (const key of ['serviceType', 'cutoff']) {
    if (!RESIDENTIAL_OPTIONS[key].includes(data[key])) return `Selecciona una opción válida de ${RESIDENTIAL_FIELDS.find(([field]) => field === key)[1]}.`;
  }
  const eqNum = Number(data.equipmentCount);
  if (!Number.isInteger(eqNum) || eqNum < 1) return 'Escribe un número de equipos válido (entero mayor o igual a 1).';
  const costText = String(data.installationCost || '').trim();
  if (!/^n\/?a$/i.test(costText)) {
    const costNum = Number(costText.replace(/[$,\s]/g, ''));
    if (!Number.isFinite(costNum) || costNum < 0) return 'Escribe un costo numérico válido o N/A.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.installationDate) || !Number.isFinite(Date.parse(data.installationDate))) return 'Escribe una fecha de instalación válida.';
  if (!Array.isArray(photos.serial) || !photos.serial.length) return 'Adjunta la foto del número de serie del módem.';
  if (!Array.isArray(photos.contract) || photos.contract.length !== 1) return 'Adjunta exactamente 1 foto del contrato.';
  if (!Array.isArray(photos.installation) || photos.installation.length < 2) return 'Adjunta al menos 2 fotos de la instalación.';
  if (typeof findDuplicateResidentialModemOrIp === 'function') {
    const dup = findDuplicateResidentialModemOrIp({
      orderId: residentialCompletionId === '__NEW_DIRECT__' ? '' : residentialCompletionId,
      ip: data.ip,
      serialNumber: data.serialNumber
    });
    if (dup) return dup.message;
  }
  return '';
}

async function saveResidentialCompletion() {
  if (residentialSaving || residentialUploads) return;
  const isDirectInstalled = residentialCompletionId === '__NEW_DIRECT__' || residentialDirectInstalledMode;
  const original = isDirectInstalled ? null : state.workOrders.find(item => item.id === residentialCompletionId);
  if (isDirectInstalled) {
    if (!canRegisterDirectResidentialInstalled()) return notify('No puedes registrar instalaciones en Instalados.', 'warn');
  } else if (!canCompleteResidentialInstallation(original)) {
    return notify('No puedes completar este registro.', 'warn');
  }
  const value = id => document.getElementById(`residential-${id}`)?.value.trim() || '';
  const data = Object.fromEntries(RESIDENTIAL_FIELDS.map(([key]) => [key, value(key)]));
  const canEditIp = typeof userHasRole === 'function' && userHasRole('administrador', 'admin', 'soporte');
  if (!canEditIp && original) {
    data.ip = original.technicianReport?.residentialInstallation?.ip || '';
  }
  data.serialNumber = String(data.serialNumber || '').trim().toUpperCase();
  const error = document.getElementById('residential-completion-error');
  const validation = validateResidentialCompletion(data, residentialPhotos);
  error.hidden = !validation;
  error.textContent = validation;
  if (validation) return;
  const now = new Date().toISOString();
  const actor = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
  const matchedTech = findResidentialTechnicianRecord(data.technician);
  const parsedCoords = typeof parseOptionalLocation === 'function' ? parseOptionalLocation(data.location) : { lat: '', lng: '' };
  const costNormalized = /^n\/?a$/i.test(data.installationCost) ? 'N/A' : Number(String(data.installationCost).replace(/[$,\s]/g, ''));
  const paymentMethodVal = value('paymentMethod');
  const norm = v => (typeof normalizeName === 'function' ? normalizeName(v || '') : String(v || '').trim().toLowerCase());
  const matchedNode = (typeof state !== 'undefined' && Array.isArray(state.nodes))
    ? state.nodes.find(n => !n.deletedAt && norm(n.town || n.name) === norm(data.town))
    : null;
  const combinedPhotos = [...new Set([...(residentialPhotos.serial || []), ...(residentialPhotos.contract || []), ...(residentialPhotos.installation || [])].filter(Boolean))];
  const notesText = value('notes');
  let order;
  if (isDirectInstalled) {
    const newId = typeof gid === 'function' ? gid('wo') : `wo-${Date.now()}`;
    const visitType = costNormalized === 2500 ? 'instalacion_2500' : (costNormalized === 1500 ? 'instalacion_1500' : 'presencial');
    order = {
      id: newId,
      clientName: data.customerName,
      clientPhone: data.phone,
      region: data.zone,
      town: data.town,
      nodeId: matchedNode?.id || '',
      nodeCode: matchedNode?.nodeCode || matchedNode?.code || '',
      nodeName: matchedNode ? (typeof getNodeLabel === 'function' ? getNodeLabel(matchedNode) : (matchedNode.town || data.town)) : data.town,
      detailLocation: data.location,
      lat: parsedCoords.lat || matchedNode?.lat || '',
      lng: parsedCoords.lng || matchedNode?.lng || '',
      detailKind: 'residential',
      category: 'instalacion_residencial',
      visitType,
      priority: 'media',
      title: 'Nueva instalación de módem',
      description: `${data.phone ? `Teléfono: ${data.phone}` : ''}${data.serialNumber ? `\nSerie módem: ${data.serialNumber}` : ''}${notesText ? `\n${notesText}` : ''}`.trim(),
      status: 'completada',
      technicianId: matchedTech?.techId || '',
      assignedUserId: matchedTech?.userId || '',
      assignedUserName: data.technician,
      createdAt: now,
      completedAt: now,
      updatedAt: now,
      createdById: actor?.id || '',
      createdByName: actor?.name || actor?.username || '',
      createdByRole: actor?.role || ''
    };
  } else {
    order = JSON.parse(JSON.stringify(original));
    Object.assign(order, {
      clientName: data.customerName,
      clientPhone: data.phone,
      region: data.zone,
      town: data.town,
      detailLocation: data.location,
      ...(matchedNode ? { nodeId: matchedNode.id, nodeCode: matchedNode.nodeCode || order.nodeCode || '', nodeName: matchedNode.town || order.nodeName || data.town } : {}),
      ...(matchedTech?.techId ? { technicianId: matchedTech.techId } : {}),
      status: 'completada',
      completedAt: now,
      updatedAt: now,
      lastResentAt: ''
    });
  }
  order.technicianReport = {
    ...(order.technicianReport || {}), result: 'terminado', solution: 'Instalación residencial completada',
    phone: data.phone, location: data.location, observations: notesText, completedAt: now,
    completedBy: matchedTech?.userId || actor.id || '', completedByName: data.technician || actor.name || actor.username || '',
    ...(combinedPhotos.length ? { evidencePhotos: combinedPhotos } : {}),
    residentialInstallation: {
      ...data,
      zoneId: data.zone,
      zone: typeof getZoneLabel === 'function' ? getZoneLabel(data.zone) : data.zone,
      installationCost: costNormalized,
      equipmentCount: Number(data.equipmentCount),
      ...(paymentMethodVal ? { paymentMethod: paymentMethodVal } : {}),
      serialPhoto: (residentialPhotos.serial || [])[0] || '',
      modemPhoto: (residentialPhotos.serial || [])[0] || '',
      contractPhoto: (residentialPhotos.contract || [])[0] || '',
      contractPhotos: [...residentialPhotos.contract],
      installationPhotos: [...residentialPhotos.installation]
    }
  };
  if (isDirectInstalled) data.number = '';
  const auditStart = state.auditLog?.length || 0;
  const button = document.getElementById('residential-save');
  residentialSaving = true;
  button.disabled = true;
  button.textContent = 'Guardando…';
  try {
    if (typeof appendOrderFollowUp === 'function') appendOrderFollowUp(order, 'solved', 'Instalación residencial completada');
    if (isDirectInstalled) {
      if (typeof setCreatedAudit === 'function') setCreatedAudit(order, `registró instalación completada en Instalados (técnico: ${data.technician})`);
    } else if (typeof setUpdatedAudit === 'function') {
      setUpdatedAudit(order, 'completó instalación residencial con evidencias');
    }
    const saved = await saveRecordWithAudit('workOrders', order, auditStart);
    if (!saved) throw new Error('No se confirmó el guardado. Conservamos el formulario para que puedas reintentar.');
    if (isDirectInstalled && Array.isArray(state.workOrders) && !state.workOrders.some(w => w?.id === order.id)) {
      state.workOrders.unshift(order);
    }
    residentialDirectInstalledMode = false;
    CM('residential-completion-mo');
    await selectResidentialView('installed');
    notify('Instalación registrada. Ya aparece en Instalados.');
    openResidentialCompletionSummaryModal(order);
  } catch (failure) {
    error.hidden = false;
    error.textContent = failure.message || 'No se pudo guardar. Intenta de nuevo.';
  } finally {
    residentialSaving = false;
    button.disabled = false;
    button.textContent = isDirectInstalled ? 'Registrar en Instalados' : 'Guardar e instalar';
  }
}

let lastCompletedResidentialOrder = null;

function openResidentialCompletionSummaryModal(order) {
  if (!order) return;
  lastCompletedResidentialOrder = order;
  const res = order.technicianReport?.residentialInstallation || {};
  const photos = [...(res.serialPhoto ? [res.serialPhoto] : []), ...(res.contractPhotos || []), ...(res.installationPhotos || [])].filter(Boolean);
  let modal = document.getElementById('residential-summary-mo');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'residential-summary-mo';
    modal.className = 'mo';
    document.body.appendChild(modal);
  }
  const folio = typeof getOrderFolio === 'function' ? getOrderFolio(order) : (order.folio || order.id);
  modal.innerHTML = `<div class="md residential-completion-modal" role="dialog" aria-modal="true" style="max-width:540px;">
    <div class="modal-head">
      <div>
        <span style="display:inline-block;padding:2px 8px;border-radius:999px;background:#dcfce7;color:#166534;font-size:11px;font-weight:800;margin-bottom:4px;">INSTALADO Y COMPLETADO</span>
        <h2 style="margin:0;font-size:18px;">Instalación residencial completada</h2>
        <p style="margin:2px 0 0;font-size:12px;color:#64748b;">Folio ${orderEscape(folio)} · Ya visible en Instalados</p>
      </div>
      <button type="button" class="btn bgh" onclick="CM('residential-summary-mo')" aria-label="Cerrar">×</button>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin:12px 0;font-size:12.5px;">
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;"><small style="display:block;color:#64748b;font-size:10.5px;font-weight:700;">CLIENTE</small><strong>${orderEscape(res.customerName || order.clientName || '--')}</strong></div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;"><small style="display:block;color:#64748b;font-size:10.5px;font-weight:700;">PUEBLO / ZONA</small><strong>${orderEscape(res.town || order.town || '--')} (${orderEscape(res.zone || '--')})</strong></div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;"><small style="display:block;color:#64748b;font-size:10.5px;font-weight:700;">SERIE / IP</small><strong>${orderEscape(res.serialNumber || '--')} · ${orderEscape(res.ip || 'Sin IP')}</strong></div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;"><small style="display:block;color:#64748b;font-size:10.5px;font-weight:700;">TÉCNICO</small><strong>${orderEscape(res.technician || order.technicianReport?.completedByName || '--')}</strong></div>
    </div>
    ${photos.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(90px,1fr));gap:8px;margin:10px 0;">${photos.slice(0, 6).map((p, i) => `<img src="${orderEscape(p)}" alt="Evidencia ${i + 1}" style="width:100%;height:78px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;">`).join('')}</div>` : ''}
    <div class="card-actions" style="justify-content:flex-end;margin-top:12px;">
      <button type="button" class="btn bg2" id="residential-share-photo-btn" onclick="shareResidentialSummaryPhoto()">Enviar por WhatsApp (Foto)</button>
      <button type="button" class="btn bgh" onclick="CM('residential-summary-mo')">Cerrar</button>
    </div>
  </div>`;
  OM('residential-summary-mo');
}

async function shareResidentialSummaryPhoto() {
  const order = lastCompletedResidentialOrder;
  if (!order) return;
  const btn = document.getElementById('residential-share-photo-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Generando foto...'; }
  try {
    const res = order.technicianReport?.residentialInstallation || {};
    const folio = typeof getOrderFolio === 'function' ? getOrderFolio(order) : (order.folio || order.id);
    const photos = [...(res.serialPhoto ? [res.serialPhoto] : []), ...(res.contractPhotos || []), ...(res.installationPhotos || [])].filter(Boolean).slice(0, 4);
    const loadImg = src => new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    const imgs = (await Promise.all(photos.map(loadImg))).filter(Boolean);
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    const rowsH = imgs.length ? 260 : 0;
    canvas.height = 380 + rowsH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 0, canvas.width, 84);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`WiFiMex · Instalación Residencial (${folio})`, 28, 40);
    ctx.font = '16px sans-serif';
    ctx.fillText(`Completada · ${new Date(order.completedAt || Date.now()).toLocaleString('es-MX')}`, 28, 66);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px sans-serif';
    const lines = [
      `Cliente: ${res.customerName || order.clientName || '--'}   |   Tel: ${res.phone || order.clientPhone || '--'}`,
      `Zona / Pueblo: ${res.zone || '--'} - ${res.town || order.town || '--'}`,
      `IP: ${res.ip || 'Sin asignar'}   |   Serie: ${res.serialNumber || '--'}   |   Equipos: ${res.equipmentCount || '--'}`,
      `Técnico: ${res.technician || order.technicianReport?.completedByName || '--'}   |   Pago: ${res.serviceType || '--'} (${res.installationCost === 'N/A' ? 'N/A' : '$' + (res.installationCost || '0')})`,
      `Ubicación: ${res.location || order.detailLocation || '--'}`
    ];
    lines.forEach((line, idx) => ctx.fillText(line.slice(0, 74), 28, 130 + idx * 42));
    if (imgs.length) {
      const colW = Math.floor((canvas.width - 56 - (imgs.length - 1) * 12) / imgs.length);
      imgs.forEach((img, idx) => {
        const x = 28 + idx * (colW + 12);
        ctx.drawImage(img, x, 355, colW, 230);
      });
    }
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('No se pudo crear la imagen.');
    const file = new File([blob], `instalacion-${folio}.png`, { type: 'image/png' });
    if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
      await navigator.share({ files: [file] });
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `instalacion-${folio}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    notify('Imagen del reporte descargada para compartir.');
  } catch (err) {
    if (err?.name !== 'AbortError') notify(err?.message || 'No se pudo compartir la imagen.', 'err');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Enviar por WhatsApp (Foto)'; }
  }
}
