// ==================== PLANES, RUTAS PREESTABLECIDAS Y COBERTURA DE PUEBLOS ====================
let techRealtimeWeatherCoords = null;
let techRealtimeWeatherActive = false;

function hideTechnicianWeather() {
    techRealtimeWeatherActive = false;
    const card = document.getElementById('tech-weather-card');
    if (card) {
        card.style.display = 'none';
        card.classList.remove('has-weather');
        card.innerHTML = '';
    }
}

function getTechnicianWeatherIconSvg(condition) {
    if (condition === 'alert') {
        return '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#dc2626" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 16.9A5 5 0 0 0 18 7h-1.26a8 8 0 1 0-11.62 9"/><polyline points="13 11 9 17 15 17 11 23"/></svg>';
    }
    if (condition === 'warning') {
        return '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#2563eb" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="16" y1="13" x2="16" y2="21"/><line x1="8" y1="13" x2="8" y2="21"/><line x1="12" y1="15" x2="12" y2="23"/><path d="M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25"/></svg>';
    }
    if (condition === 'caution') {
        return '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#0284c7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 19v1"/><path d="M8 14v1"/><path d="M12 21v1"/><path d="M12 16v1"/><path d="M16 19v1"/><path d="M16 14v1"/></svg>';
    }
    if (condition === 'fair') {
        return '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 0 1 2.5 8.242"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#eab308" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';
}

async function requestTechnicianRealtimeWeather(forceRefresh = false) {
    if (!isTechnicianPlanView()) {
        hideTechnicianWeather();
        return;
    }

    if (!('geolocation' in navigator) || !navigator.geolocation || typeof navigator.geolocation.getCurrentPosition !== 'function') {
        hideTechnicianWeather();
        return;
    }

    if (techRealtimeWeatherCoords && !forceRefresh) {
        await fetchAndRenderTechnicianWeather(techRealtimeWeatherCoords.lat, techRealtimeWeatherCoords.lng);
        return;
    }

    try {
        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                const lat = safeFloat(pos.coords?.latitude);
                const lng = safeFloat(pos.coords?.longitude);
                if (isNaN(lat) || isNaN(lng)) {
                    hideTechnicianWeather();
                    return;
                }
                techRealtimeWeatherCoords = { lat, lng };
                await fetchAndRenderTechnicianWeather(lat, lng);
            },
            (err) => {
                techRealtimeWeatherCoords = null;
                hideTechnicianWeather();
            },
            {
                enableHighAccuracy: false,
                timeout: 8000,
                maximumAge: 300000
            }
        );
    } catch (e) {
        techRealtimeWeatherCoords = null;
        hideTechnicianWeather();
    }
}

async function fetchAndRenderTechnicianWeather(lat, lng) {
    if (!isTechnicianPlanView()) {
        hideTechnicianWeather();
        return;
    }
    const card = document.getElementById('tech-weather-card');
    if (!card) return;

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4500);
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,precipitation&daily=precipitation_probability_max,temperature_2m_max,temperature_2m_min&timezone=auto`;
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutId);
        if (!res.ok) {
            hideTechnicianWeather();
            return;
        }
        const data = await res.json();
        const temp = Math.round(data.current?.temperature_2m ?? 24);
        const code = data.current?.weather_code ?? 1;
        const wind = Math.round(data.current?.wind_speed_10m ?? 8);
        const rainProb = data.daily?.precipitation_probability_max?.[0] ?? Math.round(data.current?.precipitation ? 60 : 10);
        const info = getWmoWeatherInfo(code);
        const weatherSvg = getTechnicianWeatherIconSvg(info.condition);

        card.innerHTML = `
            <div class="tech-weather-card-inner">
                <div class="tech-weather-left">
                    <div class="tech-weather-icon-wrap" aria-hidden="true">${weatherSvg}</div>
                    <div class="tech-weather-main">
                        <div class="tech-weather-temp">${temp}&#176;C</div>
                        <div class="tech-weather-title">
                            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/><circle cx="12" cy="10" r="3"/></svg>
                            <span>Clima en tu ubicaci&oacute;n actual</span>
                        </div>
                    </div>
                </div>
                <div class="tech-weather-right">
                    <div class="tech-weather-desc">${escapeHtml(info.label || 'Tiempo favorable')}</div>
                    <div class="tech-weather-metrics">
                        <span class="tech-wx-metric" title="Probabilidad de lluvia">
                            <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>
                            ${rainProb}% lluvia
                        </span>
                        <span class="tech-wx-metric" title="Velocidad del viento">
                            <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.7 7.7A2.5 2.5 0 1 1 19 12H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/></svg>
                            ${wind} km/h
                        </span>
                    </div>
                    <div class="tech-wx-road ${info.condition === 'warning' || info.condition === 'alert' ? 'caution' : ''}">
                        ${info.condition === 'warning' || info.condition === 'alert' ? 'Precauci&oacute;n en terracer&iacute;a' : 'Caminos transitables'}
                    </div>
                </div>
            </div>
        `;
        card.style.display = 'block';
        card.classList.add('has-weather');
        techRealtimeWeatherActive = true;
    } catch (e) {
        hideTechnicianWeather();
    }
}

function renderWeatherFallback(townName) {
    const tempEl = document.getElementById('weather-temp');
    const townEl = document.getElementById('weather-town');
    const descEl = document.getElementById('weather-desc');
    const alertEl = document.getElementById('weather-road-alert');
    if (tempEl) tempEl.textContent = 'Guerrero';
    if (townEl) townEl.textContent = townName ? `Zona ${townName}` : 'Clima en zona';
    if (descEl) descEl.textContent = 'Pronóstico local listo para ruta';
    if (alertEl) {
        alertEl.className = 'weather-road-alert';
        alertEl.textContent = 'Caminos transitables';
    }
}

function getVisiblePlanStops() {
    const query = normalizeName(document.getElementById('plan-stop-search')?.value || '');
    const today = localDateKey();
    const allStops = getPlanStopsForView('general').filter(stop => {
        if (!query) return true;
        const details = getStopDetails(stop);
        return normalizeName([stop.name, ...details.flatMap(detail => [detail.clientName, detail.title, detail.description])].filter(Boolean).join(' ')).includes(query);
    });
    if (isTechnicianPlanView()) {
        if (technicianSummaryMode === 'general') return allStops;
        const targetDate = selectedCalendarDate || today;
        const forDay = allStops.filter(stop => stop.scheduledDate === targetDate);
        if (forDay.length > 0) return forDay;
        // Si no hay paradas fechadas específicamente para hoy:
        // 1. Mostrar las paradas sin fecha asignada de su plan
        // 2. Si todas las paradas tienen otra fecha, mostrarlas para que el técnico no quede bloqueado
        if (!selectedCalendarDate || selectedCalendarDate === today) {
            const unscheduled = allStops.filter(stop => !stop.scheduledDate);
            if (unscheduled.length > 0) return unscheduled;
            if (allStops.length > 0) return allStops;
        }
        return [];
    }
    return (selectedCalendarDate
        ? allStops.filter(stop => (stop.scheduledDate || '') === selectedCalendarDate)
        : (document.getElementById('plan-calendar')?.dataset.unscheduledFilter === '1'
            ? allStops.filter(stop => !stop.scheduledDate)
            : allStops));
}

function advancePlanCard(offset) {
    const visible = getVisiblePlanStops();
    if (!visible.length) return;
    activePlanCardIndex = Math.max(0, Math.min(visible.length - 1, activePlanCardIndex + offset));
    renderPlanDays();
}

function selectPlanCardIndex(idx) {
    const visible = getVisiblePlanStops();
    if (idx >= 0 && idx < visible.length) {
        activePlanCardIndex = idx;
        renderPlanDays();
    }
}

function togglePlanDisplayMode() {
    planCardDisplayMode = planCardDisplayMode === 'card' ? 'all' : 'card';
    const isCard = planCardDisplayMode === 'card';
    const weatherBox = document.getElementById('plan-weather-box');
    if (weatherBox) {
        weatherBox.classList.toggle('is-hidden', !isCard);
        weatherBox.style.setProperty('display', isCard ? 'block' : 'none', 'important');
    }
    renderPlanDays();
}

function panPlanMapToActiveStop(stop) {
    if (!planMap) return;
    try {
        planMap.invalidateSize();
    } catch (e) { }
    if (!stop) return;
    const pos = getStopCurrentPosition(stop);
    if (!isNaN(pos.lat) && !isNaN(pos.lng)) {
        try {
            planMap.panTo([pos.lat, pos.lng], { animate: true, duration: 0.5 });
        } catch (e) { }
    }
}

function renderActiveStopExtraDetails(stop) {
    if (!stop) return '';
    const eq = stop.equipmentId ? (state.equipment || []).find(e => e.id === stop.equipmentId && !e.deletedAt) : null;
    const node = stop.nodeId ? (state.nodes || []).find(n => n.id === stop.nodeId && !n.deletedAt) : null;
    const pos = getStopCurrentPosition(stop);
    const hasCoords = !isNaN(pos.lat) && !isNaN(pos.lng);
    const mapsUrl = hasCoords ? `https://www.google.com/maps/dir/?api=1&destination=${pos.lat},${pos.lng}` : '';
    const details = getStopDetails(stop);

    let siteSpecs = [];
    if (eq?.ip || node?.ip) siteSpecs.push(`<span><b>IP:</b> ${escapeHtml(eq?.ip || node?.ip)}</span>`);
    if (eq?.model) siteSpecs.push(`<span><b>Modelo:</b> ${escapeHtml(eq.model)}</span>`);
    if (node?.town || stop.town) siteSpecs.push(`<span><b>Comunidad:</b> ${escapeHtml(node?.town || stop.town)}</span>`);
    if (hasCoords) siteSpecs.push(`<span><b>Coordenadas:</b> ${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}</span>`);

    const plannedMat = (stop.materialPlanned || '').trim();

    return `
        <div class="plan-site-extra-details">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                <h4 style="margin:0;font-size:11px;font-weight:800;color:#183a61;">Información del sitio activo</h4>
                ${mapsUrl ? `<a href="${escapeAttr(mapsUrl)}" target="_blank" rel="noopener" style="font-size:10px;font-weight:800;color:#0874e8;text-decoration:none;display:inline-flex;align-items:center;gap:4px;">📍 Navegar en Maps</a>` : ''}
            </div>
            ${siteSpecs.length ? `<div style="display:flex;flex-wrap:wrap;gap:10px;font-size:11px;color:#284360;margin-bottom:10px;padding:6px 10px;background:#ffffff;border:1px solid #e2ecf5;border-radius:6px;">${siteSpecs.join(' · ')}</div>` : ''}
            ${stop.notes ? `<div style="font-size:11px;color:#475e77;margin-bottom:8px;padding:6px 9px;background:#ffffff;border:1px solid #e4edf5;border-radius:6px;"><strong>Nota del sitio:</strong> ${escapeHtml(stop.notes)}</div>` : ''}
            <div style="padding:8px 10px;background:#f6f9fc;border:1px solid #dce7f2;border-radius:6px;">
                <strong style="font-size:11px;color:#183a61;">Material de la parada:</strong>
                <span style="font-size:11px;color:#45607d;">${plannedMat ? escapeHtml(plannedMat) : 'Sin material específico registrado.'}</span>
            </div>
        </div>
    `;
}

function renderActiveSiteInformation(stop) {
    if (!stop) return '';
    const eq = stop.equipmentId ? (state.equipment || []).find(e => e.id === stop.equipmentId && !e.deletedAt) : null;
    const node = stop.nodeId ? (state.nodes || []).find(n => n.id === stop.nodeId && !n.deletedAt) : null;
    const pos = getStopCurrentPosition(stop);
    const hasCoords = !isNaN(pos.lat) && !isNaN(pos.lng);
    const mapsUrl = hasCoords ? `https://www.google.com/maps/dir/?api=1&destination=${pos.lat},${pos.lng}` : '';
    const details = getStopDetails(stop);
    const pendingDetails = details.filter(d => !['completada', 'no_realizado'].includes(d.status || ''));

    const plan = getSelectedGeneralPlan();
    const assignedTechs = getGeneralPlanAssignedTechs(plan);
    const assignedNames = assignedTechs.map(t => t.nombre || t.usuario).join(', ');

    let tags = [];
    if (eq?.ip || node?.ip) tags.push(`<span><b>IP:</b> ${escapeHtml(eq?.ip || node?.ip)}</span>`);
    if (eq?.model || node?.modelo) tags.push(`<span><b>Modelo:</b> ${escapeHtml(eq?.model || node?.modelo)}</span>`);
    if (node?.town || stop.town) tags.push(`<span><b>Pueblo:</b> ${escapeHtml(node?.town || stop.town)}</span>`);
    if (hasCoords) tags.push(`<span><b>GPS:</b> ${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}</span>`);
    if (assignedNames) tags.push(`<span><b>Equipo:</b> ${escapeHtml(assignedNames)}</span>`);

    const noteText = stop.notes || node?.notas || eq?.notas || '';

    // Material en la torre (solo para antenas)
    let towerHtml = '';
    if (eq && !stop.nodeId) {
        const specs = [];
        if (eq.towerSections) specs.push(`<span class="site-spec-chip"><b>Tramos:</b> ${escapeHtml(eq.towerSections)}</span>`);
        if (eq.altura_torre) specs.push(`<span class="site-spec-chip"><b>Altura:</b> ${escapeHtml(eq.altura_torre)} m</span>`);
        if (eq.towerRadios) specs.push(`<span class="site-spec-chip"><b>Radios:</b> ${escapeHtml(eq.towerRadios)}</span>`);
        if (eq.towerBatteries) specs.push(`<span class="site-spec-chip"><b>Baterías:</b> ${escapeHtml(eq.towerBatteries)}</span>`);
        if (eq.towerPanels) specs.push(`<span class="site-spec-chip"><b>Paneles:</b> ${escapeHtml(eq.towerPanels)}</span>`);
        if (eq.frecuencia) specs.push(`<span class="site-spec-chip"><b>Frecuencia:</b> ${escapeHtml(eq.frecuencia)} MHz</span>`);
        if (eq.canal) specs.push(`<span class="site-spec-chip"><b>Canal:</b> ${escapeHtml(eq.canal)}</span>`);
        if (eq.ssid) specs.push(`<span class="site-spec-chip"><b>Red/SSID:</b> ${escapeHtml(eq.ssid)}</span>`);
        if (eq.mac) specs.push(`<span class="site-spec-chip"><b>MAC:</b> ${escapeHtml(eq.mac)}</span>`);
        const extraMat = (eq.towerMaterialNotes || eq.towerExtraNotes || '').trim();
        const photos = Array.isArray(eq.towerMaterialPhotos) ? eq.towerMaterialPhotos.filter(Boolean) : [];

        towerHtml = `
            <div class="site-tower-section" style="margin-top:10px;padding:10px 12px;background:#f8fbff;border:1px solid #d4e4f7;border-radius:9px;">
                <div style="margin-bottom:6px;">
                    <strong style="font-size:11px;font-weight:800;color:#0874e8;display:flex;align-items:center;gap:6px;">
                        Material en torre
                    </strong>
                </div>
                ${specs.length ? `<div class="site-spec-grid" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px;">${specs.join('')}</div>` : '<div style="font-size:10px;color:#71829a;">Sin material registrado.</div>'}
                ${extraMat ? `<div style="font-size:10.5px;color:#355171;background:#ffffff;padding:6px 9px;border-radius:6px;border:1px solid #e2edf8;margin-top:6px;"><b>Notas:</b> ${escapeHtml(extraMat)}</div>` : ''}
                ${photos.length ? `
                    <div style="margin-top:6px;">
                        <small style="font-size:9.5px;font-weight:700;color:#547192;display:block;margin-bottom:4px;">Fotos de equipo (${photos.length}):</small>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            ${photos.map((p, i) => {
            const slotNames = { batteries: 'Pilas', panels: 'Paneles', controller: 'Controlador', tower: 'Torre', cabinet: 'Gabinete', lightning: 'Pararrayos', mikrotik: 'MikroTik', poe: 'PoE' };
            const slotKey = (eq.towerMaterialSlots && typeof eq.towerMaterialSlots === 'object') ? Object.keys(eq.towerMaterialSlots).find(k => eq.towerMaterialSlots[k] === p) : null;
            const slotLabel = slotKey && slotNames[slotKey] ? slotNames[slotKey] : `Foto ${i + 1}`;
            return `<a href="${escapeAttr(p)}" target="_blank" rel="noopener" style="display:inline-block;position:relative;border-radius:6px;overflow:hidden;border:1px solid #ccdff2;" title="${escapeAttr(slotLabel)}"><img src="${escapeAttr(p)}" style="width:44px;height:44px;object-fit:cover;display:block;" alt="${escapeAttr(slotLabel)}">${slotKey ? `<span style="position:absolute;bottom:0;left:0;right:0;background:rgba(15,23,42,0.7);color:#fff;font-size:8px;font-weight:700;text-align:center;padding:1px 0;line-height:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(slotNames[slotKey] || '')}</span>` : ''}</a>`;
        }).join('')}
                        </div>
                    </div>` : ''}
            </div>
        `;
    }

    // Datos del nodo
    let nodeHtml = '';
    if (node) {
        const nodeSpecs = [];
        if (node.nodeCode || node.code) nodeSpecs.push(`<span class="site-spec-chip"><b>Código:</b> ${escapeHtml(node.nodeCode || node.code)}</span>`);
        if (node.segmento_red) nodeSpecs.push(`<span class="site-spec-chip"><b>Red:</b> ${escapeHtml(node.segmento_red)}</span>`);
        if (node.tipo_enlace) nodeSpecs.push(`<span class="site-spec-chip"><b>Enlace:</b> ${escapeHtml(node.tipo_enlace)}</span>`);
        if (node.routerOS) nodeSpecs.push(`<span class="site-spec-chip"><b>Router:</b> ${escapeHtml(node.routerOS)}</span>`);
        if (node.modelo) nodeSpecs.push(`<span class="site-spec-chip"><b>Modelo:</b> ${escapeHtml(node.modelo)}</span>`);
        if (node.cobertura) nodeSpecs.push(`<span class="site-spec-chip"><b>Cobertura:</b> ${escapeHtml(node.cobertura)}</span>`);

        nodeHtml = `
            <div class="site-node-section" style="margin-top:10px;padding:10px 12px;background:#f6fbf9;border:1px solid #c9ecdc;border-radius:9px;">
                <div style="margin-bottom:6px;">
                    <strong style="font-size:11px;font-weight:800;color:#0e8354;">Equipo del nodo</strong>
                </div>
                ${nodeSpecs.length ? `<div class="site-spec-grid" style="display:flex;flex-wrap:wrap;gap:6px;">${nodeSpecs.join('')}</div>` : '<div style="font-size:10px;color:#71829a;">Sin datos adicionales.</div>'}
            </div>
        `;
    }

    return `
        <div class="site-extra-info-panel">
            <div class="site-info-header">
                <div class="site-info-title-group">
                    <span class="site-info-icon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/><circle cx="12" cy="10" r="3"/></svg></span>
                    <div>
                        <h3>Datos del sitio</h3>
                        <small>${escapeHtml(stop.name || eq?.name || node?.name || 'Sitio seleccionado')}</small>
                    </div>
                </div>
                ${mapsUrl ? `
                    <a class="btn bc site-maps-btn" href="${escapeAttr(mapsUrl)}" target="_blank" rel="noopener" title="Abrir en Google Maps">
                        <span>Abrir Maps</span>
                    </a>
                ` : ''}
            </div>
            ${tags.length ? `<div class="site-tags-row">${tags.join('')}</div>` : ''}
            ${towerHtml}
            ${nodeHtml}
            ${noteText ? `<div class="site-notes-strip" style="margin-top:8px;"><strong>Nota:</strong> ${escapeHtml(noteText)}</div>` : ''}
        </div>
    `;
}

function renderSidebarPlanSummary(stops) {
    const container = document.getElementById('plan-sidebar-summary');
    if (!container) return;
    const validStops = (stops || []).filter(s => !s.deletedAt);
    if (!validStops.length) {
        container.innerHTML = '';
        return;
    }
    const plan = getSelectedGeneralPlan();
    const assignedTechs = getGeneralPlanAssignedTechs(plan);
    const techCount = assignedTechs.length || (plan?.assignedTechId ? 1 : 0);
    const crewLabel = techCount > 1 ? `Equipo: ${techCount} técnicos` : (assignedTechs[0]?.nombre || '1 técnico');

    let totalDetails = 0;
    let completedDetails = 0;
    let completedStops = 0;
    let antennasCount = 0;
    let nodesCount = 0;
    let manualCount = 0;
    let withMaterialCount = 0;
    const coveredTownsSet = new Set();

    validStops.forEach(s => {
        const details = getStopDetails(s);
        const prog = typeof getStopProgress === 'function' ? getStopProgress(s) : null;
        if (prog) {
            totalDetails += prog.total;
            completedDetails += prog.done;
            if (s.completedAt || prog.complete) completedStops++;
        } else {
            const countable = details.filter(d => typeof isNonRealDetailCategory !== 'function' || !isNonRealDetailCategory(d?.category));
            totalDetails += countable.length;
            const resolved = countable.filter(d => ['completada', 'no_realizado'].includes(d.status || ''));
            completedDetails += resolved.length;
            if (s.completedAt || (details.length > 0 && details.every(d => ['completada', 'no_realizado'].includes(d.status || '')))) {
                completedStops++;
            }
        }

        const eq = s.equipmentId ? (state.equipment || []).find(e => e.id === s.equipmentId && !e.deletedAt) : null;
        const node = s.nodeId ? (state.nodes || []).find(n => n.id === s.nodeId && !n.deletedAt) : null;

        if (s.nodeId || node) {
            nodesCount++;
        } else if (s.equipmentId || eq) {
            antennasCount++;
        } else {
            manualCount++;
        }

        const town = s.town || node?.town || eq?.town || '';
        if (town) coveredTownsSet.add(town.trim().toUpperCase());

        const hasTowerMat = eq && (eq.towerSections || eq.towerRadios || eq.towerBatteries || eq.towerPanels || eq.towerMaterialNotes || eq.towerExtraNotes || (Array.isArray(eq.towerMaterialPhotos) && eq.towerMaterialPhotos.length));
        if (hasTowerMat) withMaterialCount++;
    });

    const percent = totalDetails > 0 ? Math.round((completedDetails / totalDetails) * 100) : (validStops.length > 0 ? Math.round((completedStops / validStops.length) * 100) : 0);
    const metrics = calculateDayRouteFeasibility(validStops, 0);
    const avgLegKm = validStops.length > 1 ? (metrics.totalKm / (validStops.length - 1)).toFixed(1) : '0.0';
    const coveredTownsCount = coveredTownsSet.size;

    container.innerHTML = `
        <div class="sidebar-summary-card">
            <div class="sidebar-summary-row">
                <strong style="font-size:11px;font-weight:800;color:#102b50;">Resumen del Plan</strong>
                <span style="font-size:10px;font-weight:700;color:#0874e8;">${escapeHtml(crewLabel)}</span>
            </div>
            <div style="background:#e5edf6;border-radius:999px;height:6px;overflow:hidden;margin:2px 0;">
                <div style="background:linear-gradient(90deg,#0874e8,#10b981);height:100%;width:${percent}%;transition:width .3s;"></div>
            </div>
            <div class="sidebar-summary-stats">
                <div>
                    <small>Avance</small>
                    <b>${percent}%</b>
                </div>
                <div>
                    <small>Detalles</small>
                    <b>${completedDetails}/${totalDetails}</b>
                </div>
                <div>
                    <small>Carretera</small>
                    <b>~${metrics.totalKm}km</b>
                </div>
            </div>

            <!-- Resumen de ruta simplificado -->
            <div class="sidebar-plan-stats-box" style="margin-top:8px;border-top:1px solid #e1ecf6;padding-top:7px;">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
                    <span style="font-size:9.5px;font-weight:800;color:#203c5c;text-transform:uppercase;letter-spacing:.02em;">Resumen de ruta</span>
                    <span style="font-size:8.5px;color:#0874e8;font-weight:700;">${validStops.length} lugar(es)</span>
                </div>
                <div style="display:flex;flex-direction:column;gap:5px;">
                    <div class="sidebar-stat-row" style="display:flex;align-items:center;justify-content:space-between;padding:4px 7px;background:#ffffff;border:1px solid #e6eef6;border-radius:6px;font-size:10.5px;">
                        <span style="color:#50647c;display:flex;align-items:center;gap:5px;">Antenas</span>
                        <b style="color:#102b50;">${antennasCount}</b>
                    </div>
                    <div class="sidebar-stat-row" style="display:flex;align-items:center;justify-content:space-between;padding:4px 7px;background:#ffffff;border:1px solid #e6eef6;border-radius:6px;font-size:10.5px;">
                        <span style="color:#50647c;display:flex;align-items:center;gap:5px;">Nodos</span>
                        <b style="color:#102b50;">${nodesCount}</b>
                    </div>
                    ${manualCount > 0 ? `
                    <div class="sidebar-stat-row" style="display:flex;align-items:center;justify-content:space-between;padding:4px 7px;background:#ffffff;border:1px solid #e6eef6;border-radius:6px;font-size:10.5px;">
                        <span style="color:#50647c;display:flex;align-items:center;gap:5px;">Otros puntos</span>
                        <b style="color:#102b50;">${manualCount}</b>
                    </div>` : ''}
                    <div class="sidebar-stat-row" style="display:flex;align-items:center;justify-content:space-between;padding:4px 7px;background:#ffffff;border:1px solid #e6eef6;border-radius:6px;font-size:10.5px;">
                        <span style="color:#50647c;display:flex;align-items:center;gap:5px;">Tiempo de viaje</span>
                        <b style="color:#102b50;">~${metrics.travelFormatted}</b>
                    </div>
                    <div class="sidebar-stat-row" style="display:flex;align-items:center;justify-content:space-between;padding:4px 7px;background:#ffffff;border:1px solid #e6eef6;border-radius:6px;font-size:10.5px;">
                        <span style="color:#50647c;display:flex;align-items:center;gap:5px;">Distancia promedio</span>
                        <b style="color:#102b50;">~${avgLegKm} km</b>
                    </div>
                    ${antennasCount > 0 ? `
                    <div class="sidebar-stat-row" style="display:flex;align-items:center;justify-content:space-between;padding:4px 7px;background:#ffffff;border:1px solid #e6eef6;border-radius:6px;font-size:10.5px;">
                        <span style="color:#50647c;display:flex;align-items:center;gap:5px;">Torres con material</span>
                        <b style="color:#102b50;">${withMaterialCount} / ${antennasCount}</b>
                    </div>` : ''}
                    ${coveredTownsCount > 0 ? `
                    <div class="sidebar-stat-row" style="display:flex;align-items:center;justify-content:space-between;padding:4px 7px;background:#ffffff;border:1px solid #e6eef6;border-radius:6px;font-size:10.5px;">
                        <span style="color:#50647c;display:flex;align-items:center;gap:5px;">Pueblos en ruta</span>
                        <b style="color:#102b50;">${coveredTownsCount}</b>
                    </div>` : ''}
                </div>
            </div>
        </div>
    `;
}

function renderPlanPlacesIntelligence(stops) {
    const valid = (stops || []).filter(s => !s.deletedAt);
    if (!valid.length) return '';

    const cards = valid.map((stop, idx) => {
        const eq = stop.equipmentId ? (state.equipment || []).find(e => e.id === stop.equipmentId && !e.deletedAt) : null;
        const node = stop.nodeId ? (state.nodes || []).find(n => n.id === stop.nodeId && !n.deletedAt) : null;
        const pos = getStopCurrentPosition(stop);
        const hasCoords = !isNaN(pos.lat) && !isNaN(pos.lng);
        const details = getStopDetails(stop);
        const pending = details.filter(d => !['completada', 'no_realizado'].includes(d.status || ''));
        const mapsUrl = hasCoords ? `https://www.google.com/maps/dir/?api=1&destination=${pos.lat},${pos.lng}` : '';

        let legText = '';
        if (idx > 0) {
            const prev = valid[idx - 1];
            const p1 = getStopCurrentPosition(prev);
            if (hasCoords && !isNaN(p1.lat) && !isNaN(p1.lng)) {
                const leg = estimateRouteTravel(p1.lat, p1.lng, pos.lat, pos.lng);
                legText = `~${leg.minutes} min (${leg.km} km) desde parada ${idx}`;
            }
        } else {
            legText = 'Punto inicial de ruta';
        }

        const chips = [];
        if (eq?.ip || node?.ip) chips.push(`IP: <b>${escapeHtml(eq?.ip || node?.ip)}</b>`);
        if (eq?.model || node?.modelo) chips.push(`Mod: <b>${escapeHtml(eq?.model || node?.modelo)}</b>`);
        if (eq?.towerSections) chips.push(`Torre: <b>${escapeHtml(eq.towerSections)}</b>`);
        if (node?.segmento_red) chips.push(`Red: <b>${escapeHtml(node.segmento_red)}</b>`);

        return `
            <div class="place-intel-card" onclick="panPlanMapToActiveStop({lat:${pos.lat},lng:${pos.lng}})" title="Clic para centrar en mapa">
                <div class="place-intel-head">
                    <span class="place-seq-badge">${idx + 1}</span>
                    <div style="min-width:0;flex:1;">
                        <strong class="place-name">${escapeHtml(stop.name || eq?.name || node?.name || 'Parada')}</strong>
                        <small class="place-town">${escapeHtml(stop.town || node?.town || (eq ? 'Antena' : 'Sitio'))}</small>
                    </div>
                    ${mapsUrl ? `<a href="${escapeAttr(mapsUrl)}" target="_blank" rel="noopener" class="place-maps-link" onclick="event.stopPropagation()" title="Ver en Google Maps">Maps</a>` : ''}
                </div>
                ${chips.length ? `<div class="place-chips-row">${chips.map(c => `<span>${c}</span>`).join('')}</div>` : ''}
                <div class="place-intel-foot">
                    <span class="place-leg-info">${escapeHtml(legText)}</span>
                    <span class="place-orders-badge ${pending.length ? 'has-pending' : 'all-done'}">${pending.length ? `${pending.length} pend.` : 'Al corriente'}</span>
                </div>
            </div>
        `;
    }).join('');

    return `
        <div class="day-col plan-route-places-intel" style="margin-top:14px;background:#ffffff;border:1px solid #d5e3ef;border-radius:12px;overflow:hidden;">
            <div class="day-head" style="background:#eef4fb;color:#102b50;font-weight:800;display:flex;align-items:center;justify-content:space-between;padding:11px 14px;border-bottom:1px solid #d0e0f0;">
                <span style="display:inline-flex;align-items:center;gap:6px;"><b>Infraestructura y Lugares en la Ruta (${valid.length})</b></span>
                <span style="font-size:10px;color:#556d88;font-weight:700;">Información técnica y geográfica de campo</span>
            </div>
            <div class="places-summary-grid" style="display:grid;grid-template-columns:repeat(auto-fill, minmax(260px, 1fr));gap:10px;padding:12px;background:#f7fafe;">
                ${cards}
            </div>
        </div>
    `;
}

function renderRouteIntelligenceWidget(stops, activeIndex = 0) {
    const box = document.getElementById('plan-route-intel-box');
    if (!box) return;
    const metrics = calculateDayRouteFeasibility(stops, activeIndex);

    const nextDistEl = document.getElementById('intel-next-dist');
    const nextTimeEl = document.getElementById('intel-next-time');
    const prevDistEl = document.getElementById('intel-prev-dist');
    const totalDistEl = document.getElementById('intel-total-dist');
    const badgeEl = document.getElementById('intel-feasibility-badge');
    const statusEl = document.getElementById('intel-route-status');
    const stripEl = document.getElementById('plan-day-intel-strip');

    if (nextDistEl) {
        nextDistEl.textContent = metrics.legNext ? `${metrics.legNext.km} km` : (metrics.stopsCount > 1 ? 'Fin de ruta' : '-');
    }
    if (nextTimeEl) {
        nextTimeEl.textContent = metrics.legNext ? `~${metrics.legNext.minutes} min` : '-';
    }
    if (prevDistEl) {
        prevDistEl.textContent = metrics.legPrev ? `${metrics.legPrev.km} km` : (metrics.stopsCount > 0 ? 'Punto de partida' : '-');
    }
    if (totalDistEl) {
        totalDistEl.textContent = `${metrics.totalKm} km`;
    }

    // Backwards-compatibility for older elements if still present
    const kmEl = document.getElementById('intel-km');
    const travelEl = document.getElementById('intel-travel-time');
    const stopsTimeEl = document.getElementById('intel-stops-time');
    const workdayEl = document.getElementById('intel-workday');
    if (kmEl) kmEl.textContent = `${metrics.totalKm} km`;
    if (travelEl) travelEl.textContent = metrics.travelFormatted;
    if (stopsTimeEl) stopsTimeEl.textContent = `${metrics.serviceMinutes} min`;
    if (workdayEl) workdayEl.textContent = metrics.workdayFormatted;

    if (badgeEl) {
        badgeEl.className = `badge ${metrics.statusClass}`;
        badgeEl.textContent = metrics.statusLabel;
    }
    if (statusEl) {
        statusEl.textContent = metrics.statusDesc;
    }

    if (stripEl) {
        stripEl.style.display = 'none';
        stripEl.innerHTML = '';
    }

    // Weather widget update: ALWAYS matches active stop in card mode, or first stop
    const targetStop = metrics.activeStop || stops[0];
    if (targetStop) {
        const p = getStopCurrentPosition(targetStop);
        if (!isNaN(p.lat) && !isNaN(p.lng)) {
            fetchTownWeather(p.lat, p.lng, targetStop.name);
        } else {
            renderWeatherFallback(targetStop.name);
        }
    } else {
        renderWeatherFallback();
    }
}

function renderPlanDays() {
    try {
        const board = document.getElementById('plan-days');
        if (!board) return;
        if (_planInitialCloudLoading) {
            const hasVisibleAssignedStops = Boolean(getSelectedGeneralPlan() && getVisiblePlanStops().length > 0);
            if (!hasVisibleAssignedStops) {
                board.innerHTML = isTechnicianPlanView() ? renderTechnicianMobileLoadingHtml() : renderDesktopPlanLoadingHtml();
                return;
            }
        }
        if (isTechnicianPlanView()) {
            if (!selectedTechId) {
                selectedTechId = getLoggedTechnicianId();
            }
            if (!selectedTechId) {
                if (typeof window !== 'undefined' && window.netopsCloudLoadOk === false && getPlanStopsForView('general').length === 0) {
                    board.innerHTML = renderTechnicianConnectionErrorHtml();
                    return;
                }
                board.innerHTML = `<div class="plan-empty"><p>No tienes trabajos asignados para hoy.</p></div>`;
                return;
            }
        }
        if (!selectedTechId) {
            board.innerHTML = `<div class="plan-empty">${isTechnicianPlanView() ? '<p>No tienes trabajos asignados para hoy.</p>' : 'Selecciona o crea un tecnico para empezar a planificar.'}</div>`;
            return;
        }
        const isActualTech = typeof userHasRole === 'function' && userHasRole('tecnico');
        if (isPlanReadOnly() && !getSelectedGeneralPlan()) {
            const myTechId = isTechnicianPlanView() ? getLoggedTechnicianId() : selectedTechId;
            const candidatePlans = getGeneralPlans().filter(plan => !plan.deletedAt && isPlanAssignedToTech(plan, myTechId));
            if (candidatePlans.length) {
                selectedGeneralPlanId = candidatePlans[0].id;
                sessionStorage.setItem('plan_selected_general_plan_id', selectedGeneralPlanId);
            } else if (!isActualTech && getGeneralPlans().filter(p => !p.deletedAt).length) {
                selectedGeneralPlanId = getGeneralPlans().filter(p => !p.deletedAt)[0].id;
                sessionStorage.setItem('plan_selected_general_plan_id', selectedGeneralPlanId);
            }
        }
        if (isPlanReadOnly() && !getSelectedGeneralPlan()) {
            board.innerHTML = (isTechnicianPlanView() && typeof window !== 'undefined' && window.netopsCloudLoadOk === false && getPlanStopsForView('general').length === 0)
                ? renderTechnicianConnectionErrorHtml()
                : `<div class="plan-empty">${isTechnicianPlanView() ? '<p>No tienes planes de trabajo asignados actualmente.</p>' : 'No hay planes asignados a tecnicos todavia.'}${isTechnicianPlanView() ? '<button type="button" class="btn bsm bc" onclick="retryTechnicianPlanLoad()" style="margin-top:12px;font-weight:700;">Actualizar ruta</button>' : ''}</div>`;
            return;
        }
        selectedDay = 'general';
        const daySelect = document.getElementById('plan-day');
        if (daySelect) daySelect.value = 'general';
        const today = localDateKey();
        const visible = getVisiblePlanStops();

        if (visible.length === 0) {
            if (isTechnicianPlanView() && typeof window !== 'undefined' && window.netopsCloudLoadOk === false && getPlanStopsForView('general').length === 0) {
                board.innerHTML = renderTechnicianConnectionErrorHtml();
                return;
            }
            const isFiltered = Boolean(selectedCalendarDate || document.getElementById('plan-calendar')?.dataset.unscheduledFilter === '1');
            board.innerHTML = `<div class="plan-empty">
                <p>${isTechnicianPlanView() ? `No tienes paradas asignadas para ${formatCalendarDate(selectedCalendarDate || today)}.` : 'No hay paradas que coincidan con la búsqueda o filtro de fecha.'}</p>
                ${isTechnicianPlanView() && technicianSummaryMode !== 'general' ? `<button type="button" class="btn bsm bg2" onclick="toggleTechnicianSummaryMode()" style="margin-top:12px;font-weight:700;">Ver todos los detalles del plan</button>` : ''}
                ${isFiltered && !isTechnicianPlanView() ? `<button type="button" class="btn bsm bgh" onclick="clearPlanCalendarFilter()" style="margin-top:10px;">Mostrar todas las paradas del plan</button>` : ''}
            </div>`;
            if (!isTechnicianPlanView()) {
                renderRouteIntelligenceWidget([], 0);
                renderSidebarPlanSummary([]);
            }
            return;
        }

        // Desktop view and Card-by-Card mode:
        if (!isTechnicianPlanView() && planCardDisplayMode === 'card') {
            if (activePlanCardIndex >= visible.length) activePlanCardIndex = Math.max(0, visible.length - 1);
            if (activePlanCardIndex < 0) activePlanCardIndex = 0;

            const activeStop = visible[activePlanCardIndex];
            const isFirst = activePlanCardIndex === 0;
            const isLast = activePlanCardIndex === visible.length - 1;
            const key = activeStop.scheduledDate || '';
            const groupLabel = !key ? 'Sin fecha asignada' : (key < today ? `Pendientes anteriores · ${formatCalendarDate(key)}` : (key === today ? `Trabajo de hoy · ${formatCalendarDate(key)}` : formatCalendarDate(key)));

            const metrics = calculateDayRouteFeasibility(visible, activePlanCardIndex);

            // 1. Navigation controls (Anterior / Siguiente / Counter + Metrics + Ver todo el plan)
            const navigatorHtml = `
            <div class="plan-card-navigator">
                <div class="plan-card-nav-controls">
                    <button type="button" class="plan-card-nav-btn" onclick="advancePlanCard(-1)" ${isFirst ? 'disabled' : ''} title="Ver parada anterior">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m15 18-6-6 6-6"/></svg>
                        <span>Anterior</span>
                    </button>
                    <span class="plan-card-step-badge">
                        Sitio <strong>${activePlanCardIndex + 1}</strong> de <strong>${visible.length}</strong>
                    </span>
                    <button type="button" class="plan-card-nav-btn" onclick="advancePlanCard(1)" ${isLast ? 'disabled' : ''} title="Ver siguiente parada">
                        <span>Siguiente</span>
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m9 18 6-6-6-6"/></svg>
                    </button>
                </div>
                <div class="plan-card-nav-metrics">
                    <span><b>${visible.length}</b> sitio${visible.length === 1 ? '' : 's'} en el plan</span>
                    <span><b>~${metrics.totalKm} km</b> carretera total</span>
                    <span><b>~${metrics.travelFormatted}</b> traslado acumulado</span>
                </div>
                <button type="button" class="plan-view-toggle-btn" onclick="togglePlanDisplayMode()" title="Ver la lista completa de paradas">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
                    <span>Ver todo el plan</span>
                </button>
            </div>
        `;

            // 2. Horizontal pills strip to jump to any site directly
            const pillsHtml = `
            <div class="plan-site-pills-row" title="Selecciona directamente cualquier sitio del plan">
                ${visible.map((s, idx) => {
                const isActive = idx === activePlanCardIndex ? 'active' : '';
                const label = escapeHtml(s.name || `Sitio ${idx + 1}`);
                return `<button type="button" class="plan-site-pill ${isActive}" onclick="selectPlanCardIndex(${idx})"><small>${idx + 1}.</small> <span>${label}</span></button>`;
            }).join('')}
            </div>
        `;

            // 3. Card HTML
            const cardHtml = renderStopCard(activeStop, 'general', activePlanCardIndex);

            // 4. Conector de traslado hacia el siguiente sitio
            let transitConnectorHtml = '';
            if (!isLast) {
                const nextStop = visible[activePlanCardIndex + 1];
                const p1 = getStopCurrentPosition(activeStop);
                const p2 = getStopCurrentPosition(nextStop);
                let transitText = 'Próximo sitio';
                if (!isNaN(p1.lat) && !isNaN(p1.lng) && !isNaN(p2.lat) && !isNaN(p2.lng)) {
                    const leg = estimateRouteTravel(p1.lat, p1.lng, p2.lat, p2.lng);
                    transitText = `~${leg.minutes} min (${leg.km} km) de ${escapeHtml(activeStop.name || 'Sitio actual')} a ${escapeHtml(nextStop.name || 'Siguiente sitio')}`;
                } else {
                    transitText = `Siguiente: ${escapeHtml(nextStop.name || 'Próximo sitio')}`;
                }
                transitConnectorHtml = `
                <div class="plan-card-transit-box" title="Estimación de recorrido hacia ${escapeAttr(nextStop.name || 'siguiente sitio')}">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1 .4-1 1v7c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>
                    <span>${transitText}</span>
                </div>
            `;
            }

            // 5. Rich site details
            const extraDetailsHtml = renderActiveStopExtraDetails(activeStop);
            const siteInfoHtml = renderActiveSiteInformation(activeStop);

            board.innerHTML = `
            ${navigatorHtml}
            ${pillsHtml}
            <div class="day-col ${key && key < today ? 'plan-overdue-group' : ''}">
                <div class="day-head"><span>${escapeHtml(groupLabel)}</span></div>
                <div class="day-body">
                    ${cardHtml}
                    ${transitConnectorHtml}
                    ${siteInfoHtml}
                </div>
            </div>
        `;

            renderRouteIntelligenceWidget(visible, activePlanCardIndex);
            renderSidebarPlanSummary(visible);
            panPlanMapToActiveStop(activeStop);
            updateStopsWeatherBadges([activeStop]);
            return;
        }

        // Default Full List / Technician View
        const groups = new Map();
        visible.forEach(stop => {
            const key = stop.scheduledDate || '';
            const list = groups.get(key) || [];
            list.push(stop);
            groups.set(key, list);
        });
        const keys = [...groups.keys()].sort((a, b) => String(a || '9999').localeCompare(String(b || '9999')));
        const allMetrics = calculateDayRouteFeasibility(visible, 0);
        const listModeBanner = !isTechnicianPlanView() ? `
        <div class="plan-card-navigator plan-list-mode-banner" style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;padding:8px 12px;background:#ffffff;border:1px solid #dce7f2;border-radius:10px;flex-shrink:0;">
            <div class="plan-card-nav-metrics" style="justify-content:flex-start;">
                <span><b>${visible.length}</b> sitio${visible.length === 1 ? '' : 's'} en el plan</span>
                <span><b>~${allMetrics.totalKm} km</b> carretera total</span>
                <span><b>~${allMetrics.travelFormatted}</b> traslado acumulado</span>
            </div>
            <button type="button" class="plan-view-toggle-btn" onclick="togglePlanDisplayMode()" title="Ver las paradas en tarjetas individuales">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>
                <span>Ver por cartas</span>
            </button>
        </div>` : '';

        const daysHtml = keys.map(key => {
            const stops = groups.get(key) || [];
            const label = !key ? 'Sin fecha asignada' : (key < today ? `Pendientes anteriores · ${formatCalendarDate(key)}` : (key === today ? `Trabajo de hoy · ${formatCalendarDate(key)}` : formatCalendarDate(key)));
            const dayMetrics = calculateDayRouteFeasibility(stops);
            const dayTravelBadge = isTechnicianPlanView() && stops.length > 1 && dayMetrics.totalKm > 0
                ? `<span class="tech-day-travel-badge" title="Distancia total por carretera para este día"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1 .4-1 1v7c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>~${dayMetrics.totalKm} km (${dayMetrics.travelFormatted})</span>`
                : '';
            const stopsHtml = stops.map((stop, index) => {
                let transitHtml = '';
                if (index > 0) {
                    const prevStop = stops[index - 1];
                    const p1 = getStopCurrentPosition(prevStop);
                    const p2 = getStopCurrentPosition(stop);
                    if (!isNaN(p1.lat) && !isNaN(p1.lng) && !isNaN(p2.lat) && !isNaN(p2.lng)) {
                        const leg = estimateRouteTravel(p1.lat, p1.lng, p2.lat, p2.lng);
                        const prevEq = prevStop.equipmentId ? (state.equipment || []).find(item => item.id === prevStop.equipmentId && !item.deletedAt) : null;
                        const prevNode = prevStop.nodeId ? (state.nodes || []).find(item => item.id === prevStop.nodeId && !item.deletedAt) : null;
                        const currEq = stop.equipmentId ? (state.equipment || []).find(item => item.id === stop.equipmentId && !item.deletedAt) : null;
                        const currNode = stop.nodeId ? (state.nodes || []).find(item => item.id === stop.nodeId && !item.deletedAt) : null;
                        const prevName = isTechnicianPlanView() ? getTechnicianStopName(prevStop, prevEq, prevNode) : (prevStop.name || 'Parada anterior');
                        const currName = isTechnicianPlanView() ? getTechnicianStopName(stop, currEq, currNode) : (stop.name || 'Siguiente parada');
                        transitHtml = `
                        <div class="plan-inter-stop-transit">
                            <div class="transit-line"></div>
                            <div class="transit-badge" title="Tiempo estimado en carretera (38 km/h)">
                                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1 .4-1 1v7c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>
                                <span><b>~${leg.minutes} min</b> (${leg.km} km)${isTechnicianPlanView() ? '' : ` de <b>${escapeHtml(prevName)}</b> a <b>${escapeHtml(currName)}</b>`}</span>
                            </div>
                        </div>`;
                    }
                }
                return transitHtml + renderStopCard(stop, 'general', index);
            }).join('');
            return `<div class="day-col ${key && key < today ? 'plan-overdue-group' : ''}"><div class="day-head"><span>${escapeHtml(label)}</span>${dayTravelBadge}</div><div class="day-body">${stopsHtml}</div></div>`;
        }).join('');
        const placesIntelligenceHtml = !isTechnicianPlanView() ? renderPlanPlacesIntelligence(visible) : '';
        const techSyncStripHtml = (isTechnicianPlanView() && _planCloudSyncing) ? renderTechnicianMobileSyncingStripHtml() : '';
        board.innerHTML = techSyncStripHtml + listModeBanner + (daysHtml ? (daysHtml + placesIntelligenceHtml) : `<div class="plan-empty">${isTechnicianPlanView() ? `No tienes paradas asignadas para ${formatCalendarDate(selectedCalendarDate || today)}.` : 'No hay paradas en esta fecha.'}</div>`);
        updateStopsWeatherBadges(visible);

        if (!isTechnicianPlanView()) {
            renderRouteIntelligenceWidget(visible, 0);
            renderSidebarPlanSummary(visible);
        }
    } catch (err) {
        console.error('Error rendering plan days:', err);
        const board = document.getElementById('plan-days');
        if (board) {
            board.innerHTML = `
                <div class="plan-empty" style="padding:24px 16px;text-align:center;">
                    <p style="font-weight:700;color:#0f172a;margin-bottom:8px;">Hubo un inconveniente al mostrar los detalles.</p>
                    <p style="font-size:13px;color:#64748b;margin-bottom:14px;">Tus datos están a salvo en la nube. Pulsa el botón para recargar la vista.</p>
                    <button type="button" class="btn bsm bg2" onclick="renderPlan()" style="padding:8px 18px;font-weight:700;">Reintentar carga</button>
                </div>`;
        }
    }
}

function stopActionIcon(type) {
    const icons = {
        edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16-.8 4 4-.8L18.5 7.9l-3.2-3.2L4 16ZM13.8 6.2l3.2 3.2"/></svg>',
        delete: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 10v7M14 10v7"/></svg>',
        completed: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="m8 12 2.6 2.6L16.5 9"/></svg>',
        pending: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/></svg>'
    };
    return icons[type] || '';
}

function renderStopCard(stop, day, index) {
    let eq = stop.equipmentId ? (state.equipment || []).find(e => e.id === stop.equipmentId && !e.deletedAt) : null;
    let node = stop.nodeId ? (state.nodes || []).find(n => n.id === stop.nodeId && !n.deletedAt) : null;
    const details = getStopDetails(stop);
    const pendingDetails = sortPendingPlanDetails(details.filter(detail => isDetailPendingInStop(detail, stop)));
    const progress = getStopProgress(stop);
    const adminStatus = getStopAdminStatus(stop, progress);
    const visibleNotes = getVisibleStopNotes(stop, details);
    const materialText = stop.materialPlanned || details.map(d => d.materialPlanned || d.technicianReport?.materialUsed || '').filter(Boolean).join(', ');
    const position = getStopCurrentPosition(stop);
    const lat = !isNaN(position.lat) ? position.lat.toFixed(5) : '';
    const lng = !isNaN(position.lng) ? position.lng.toFixed(5) : '';

    // Auto-resolución de paradas por proximidad GPS si dicen "Parada", no tienen nodo/antena o son manuales
    if (!node && !eq && !isNaN(position.lat) && !isNaN(position.lng)) {
        let closestNode = null;
        let minNodeDist = 0.6; // 600 metros
        (state.nodes || []).forEach(n => {
            if (n.deletedAt || isNaN(n.lat) || isNaN(n.lng)) return;
            const dist = calculateHaversineKm(position.lat, position.lng, Number(n.lat), Number(n.lng));
            if (dist < minNodeDist) {
                minNodeDist = dist;
                closestNode = n;
            }
        });
        if (closestNode) {
            node = closestNode;
            stop.nodeId = closestNode.id;
            stop.type = 'node';
            if (!stop.name || stop.name === 'Parada' || stop.name.toLowerCase().startsWith('parada')) {
                stop.name = closestNode.town || closestNode.name;
            }
        } else {
            let closestEq = null;
            let minEqDist = 0.6;
            (state.equipment || []).forEach(e => {
                if (e.deletedAt || isNaN(e.lat) || isNaN(e.lng)) return;
                const dist = calculateHaversineKm(position.lat, position.lng, Number(e.lat), Number(e.lng));
                if (dist < minEqDist) {
                    minEqDist = dist;
                    closestEq = e;
                }
            });
            if (closestEq) {
                eq = closestEq;
                stop.equipmentId = closestEq.id;
                stop.type = 'equipment';
                if (!stop.name || stop.name === 'Parada' || stop.name.toLowerCase().startsWith('parada')) {
                    stop.name = closestEq.name;
                }
            }
        }
    }

    const doneClass = progress.complete || stop.adminReleasedAt ? 'done' : '';
    const countablePendingCount = Number.isFinite(Number(progress?.pending)) ? progress.pending : pendingDetails.filter(d => typeof isNonRealDetailCategory !== 'function' || !isNonRealDetailCategory(d?.category)).length;
    const resolved = getStopResolvedHistory(stop);
    const countableResolvedCount = resolved.filter(d => typeof isNonRealDetailCategory !== 'function' || !isNonRealDetailCategory(d?.category)).length;
    const resolvedOpen = expandedResolvedStops.has(stop.id);
    const compactStop = !isTechnicianPlanView();
    const isTech = isTechnicianPlanView();
    const isCollapsed = collapsedTechnicianStopIds.has(stop.id);
    const pendingOpen = isTech ? !isCollapsed : (expandedPendingStopId === stop.id);
    const stopExpanded = isTech ? (pendingOpen || expandedCompletedStopId === stop.id) : (expandedPendingStopId === stop.id || resolvedOpen || expandedCompletedStopId === stop.id);
    const history = getStopHistorySummary(stop);
    const isCorruptText = text => !text || /^Ver\s+(detalles|pendientes|completados)/i.test(String(text).trim());
    const validEqName = eq && !isCorruptText(eq.name) ? eq.name : '';
    const validNodeName = node && !isCorruptText(node.town || node.name) ? (node.nodeCode ? `${node.nodeCode} · ${node.town || node.name}` : (node.town || node.name)) : '';
    const validStopName = !isCorruptText(stop?.name) && String(stop?.name).trim().toLowerCase() !== 'parada' ? stop.name : '';
    const technicianStopName = getTechnicianStopName(stop, eq, node);
    const cleanStopTitle = isTechnicianPlanView()
        ? technicianStopName
        : (validNodeName || validEqName || validStopName || (stop?.type === 'equipment' ? 'Torre o antena' : (stop?.type === 'node' ? 'Pueblo' : 'Parada')));
    const antennaLocationUrl = eq && !isNaN(safeFloat(eq.lat)) && !isNaN(safeFloat(eq.lng)) ? `https://www.google.com/maps?q=${safeFloat(eq.lat)},${safeFloat(eq.lng)}` : '';
    const puebloNavUrl = (lat && lng) ? `https://www.google.com/maps?q=${lat},${lng}` : '';
    const towerAnt = (eq && !stop.nodeId) ? eq : null;
    const hasTowerMat = towerAnt ? !!(towerAnt.towerSections || towerAnt.towerRadios || towerAnt.towerBatteries || towerAnt.towerPanels || towerAnt.towerExtraNotes || towerAnt.towerMaterialNotes || (Array.isArray(towerAnt.towerMaterialPhotos) && towerAnt.towerMaterialPhotos.length)) : false;
    const towerHeaderBtn = towerAnt ? `<button type="button" class="btn bsm btn-tower-callout btn-tower-header ${hasTowerMat ? 'is-registered' : 'is-pending'}" onclick="event.stopPropagation(); openTowerMaterialModal(\'${escapeAttr(towerAnt.id)}\')" title="Torre ${escapeAttr(towerAnt.name)}"><span class="tower-btn-label">Torre</span><span class="tower-btn-tag">${hasTowerMat ? '✓' : 'Registrar'}</span></button>` : '';

    const canRegisterAsNodeBtn = (!node && !eq && canManagePlanStops())
        ? `<button type="button" class="btn-register-pueblo-chip" onclick="event.stopPropagation(); openRegisterStopAsNodeModal('${escapeAttr(stop.id)}')" title="Registrar este sitio como nuevo pueblo en el catálogo">+ Pueblo</button>`
        : '';

    const removeBtnHtml = canManagePlanStops()
        ? `<button type="button" class="btn-stop-remove-action" title="Eliminar parada de la ruta" aria-label="Eliminar ${escapeAttr(cleanStopTitle)} de la ruta" onclick="event.stopPropagation(); deleteStop('${escapeAttr(day)}', '${escapeAttr(stop.id)}')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6"/></svg></button>`
        : '';

    return `
        <div class="stop-card ${compactStop ? 'plan-stop-compact' : ''} ${stopExpanded ? 'is-expanded' : ''} ${stop.type === 'manual' ? 'manual' : ''} ${doneClass}" data-stop-id="${escapeAttr(stop.id)}" data-stop-day="${escapeAttr(day)}" ondragover="allowPlanStopDrop(event)" ondragleave="clearPlanStopDrop(event)" ondrop="dropPlanStop(event,'${escapeAttr(day)}','${escapeAttr(stop.id)}')">
            <div class="stop-card-heading">
                <div class="stop-heading-copy">
                    <div class="stop-title clickable-stop-title" role="button" tabindex="0" aria-controls="plan-stop-details-${escapeAttr(stop.id)}" aria-expanded="${pendingOpen}" onkeydown="if(event.key === 'Enter' || event.key === ' '){event.preventDefault();this.click()}" title="${escapeAttr(cleanStopTitle)}" onclick="togglePlanStopDetails('${escapeAttr(stop.id)}')">
                        <span class="stop-title-text">${escapeHtml(cleanStopTitle)}</span>
                        <span class="tech-stop-weather-chip" id="tech-stop-weather-${escapeAttr(stop.id)}"></span>
                        ${towerHeaderBtn}
                    </div>
                    <div class="stop-meta">
                        ${isTechnicianPlanView() ? (stop.type === 'equipment' ? 'Antena' : 'Pueblo') : (stop.type === 'manual' ? 'Comunidad / punto manual' : (stop.type === 'node' ? 'Nodo vinculado' : 'Antena registrada'))}${lat && lng ? ` · ${lat}, ${lng}` : ''}
                        ${canRegisterAsNodeBtn}
                    </div>
                </div>
                <div class="stop-card-head-actions">
                    ${removeBtnHtml}
                </div>
            </div>
            ${isTechnicianPlanView() && (puebloNavUrl || antennaLocationUrl) ? `
                <div class="tech-stop-actions-row">
                    <a class="tech-nav-direction-btn" href="${escapeAttr(antennaLocationUrl || puebloNavUrl)}" target="_blank" rel="noopener" onclick="event.stopPropagation()"><svg class="tech-btn-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/><circle cx="12" cy="10" r="3"/></svg> Navegar</a>
                </div>` : ''}
            <div class="stop-state-row">
                <span class="badge ${adminStatus.cls}">${adminStatus.text}</span>
                <span class="badge bty">${isTechnicianPlanView() ? `${progress.done}/${progress.total} listos` : `${progress.done}/${progress.total} detalles hechos`}</span>
            </div>
            <!-- El bloque superior de stop-detail-switches se omite para evitar duplicar pendientes y completados con el bloque inferior -->
            ${isPlanReadOnly() ? (!isTechnicianPlanView() && stop.scheduledDate ? `<div class="plan-stop-date">Programada: <strong>${escapeHtml(formatCalendarDate(stop.scheduledDate))}</strong></div>` : '') : `<label class="plan-stop-date-editor"><span>Día asignado<strong>${escapeHtml(formatCalendarDate(stop.scheduledDate))}</strong></span><input type="date" value="${escapeAttr(stop.scheduledDate || '')}" onchange="assignStopCalendarDate('${escapeAttr(stop.id)}',this.value)"></label>`}
            ${!isTechnicianPlanView() && history ? `<div class="stop-history-insight"><strong>${history.count} incidencias resueltas</strong><span>Ultima: ${escapeHtml(history.lastDate)}</span></div>` : ''}
            ${(stop.startedAt || stop.adminReleasedAt) ? `
                <div class="stop-timeline">
                    ${stop.startedAt ? `<span>Inicio tecnico: <strong>${formatPlanDateTime(stop.startedAt)}</strong></span>` : ''}
                    ${stop.adminReleasedAt ? `<span>Salida admin: <strong>${formatPlanDateTime(stop.adminReleasedAt)}</strong></span>` : ''}
                </div>` : ''}
            ${materialText ? `<div class="plan-material-chip">Material: ${escapeHtml(materialText)}</div>` : ''}
            ${visibleNotes ? `<div class="stop-notes">${escapeHtml(visibleNotes)}</div>` : ''}
            <div class="stop-details plan-stop-details-panel" id="plan-stop-details-${escapeAttr(stop.id)}" style="display:${pendingOpen ? 'flex' : 'none'}">${renderPlanDetailsGrouped(details, stop, day, 'pending')}</div>
            ${isTechnicianPlanView() && resolved.length ? `<div class="stop-details plan-stop-details-panel completed-only" id="plan-stop-completed-${escapeAttr(stop.id)}" style="display:${expandedCompletedStopId === stop.id ? 'flex' : 'none'}">${renderPlanDetailsGrouped(resolved, stop, day, 'completed')}</div>` : ''}
            ${!isTechnicianPlanView() && resolved.length ? `<div class="stop-resolved-panel" id="plan-stop-resolved-${escapeAttr(stop.id)}" ${resolvedOpen ? '' : 'hidden'}>${resolved.map(detail => renderPlanDetailRow(detail, stop, day, true)).join('')}</div>` : ''}
            <div class="stop-actions">
                ${isTechnicianPlanView() ? `
                <button type="button" class="btn bsm bgh stop-action-pending" title="${pendingOpen ? 'Ocultar' : `Pendientes (${countablePendingCount})`}" aria-label="${pendingOpen ? 'Ocultar' : `Pendientes (${countablePendingCount})`}" aria-controls="plan-stop-details-${escapeAttr(stop.id)}" aria-expanded="${pendingOpen ? 'true' : 'false'}" data-pending-count="${countablePendingCount}" onclick="togglePlanStopDetails('${escapeAttr(stop.id)}')">${pendingOpen ? 'Ocultar' : `Pendientes (${countablePendingCount})`}</button>
                ${resolved.length ? `<button type="button" class="btn bsm plan-resolved-toggle stop-action-completed ${expandedCompletedStopId === stop.id ? 'active' : ''}" title="${expandedCompletedStopId === stop.id ? 'Ocultar' : `Completados (${countableResolvedCount})`}" aria-label="${expandedCompletedStopId === stop.id ? 'Ocultar' : `Completados (${countableResolvedCount})`}" aria-controls="plan-stop-completed-${escapeAttr(stop.id)}" aria-expanded="${expandedCompletedStopId === stop.id ? 'true' : 'false'}" data-completed-count="${countableResolvedCount}" onclick="toggleTechnicianCompleted('${escapeAttr(stop.id)}')">${expandedCompletedStopId === stop.id ? 'Ocultar' : `Completados (${countableResolvedCount})`}</button>` : `<button type="button" class="btn bsm plan-resolved-toggle stop-action-completed" title="0 completados" aria-label="0 completados" disabled data-completed-count="0">0 completados</button>`}
                ` : `
                <button type="button" class="btn bsm bgh stop-action-pending" title="${pendingOpen ? 'Ocultar detalles pendientes' : `Ver detalles pendientes (${countablePendingCount})`}" aria-label="${pendingOpen ? 'Ocultar pendientes' : `Pendientes (${countablePendingCount})`}" aria-controls="plan-stop-details-${escapeAttr(stop.id)}" aria-expanded="${pendingOpen ? 'true' : 'false'}" data-pending-count="${countablePendingCount}" onclick="togglePlanStopDetails('${escapeAttr(stop.id)}')"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span>${pendingOpen ? 'Ocultar' : 'Pendientes'}</span><span class="stop-action-count">${countablePendingCount}</span></button>
                ${resolved.length ? `<button type="button" class="btn bsm plan-resolved-toggle stop-action-completed ${resolvedOpen ? 'active' : ''}" title="${resolvedOpen ? 'Ocultar detalles completados' : `Ver detalles completados (${countableResolvedCount})`}" aria-label="${resolvedOpen ? 'Ocultar completados' : `Completados (${countableResolvedCount})`}" aria-controls="plan-stop-resolved-${escapeAttr(stop.id)}" aria-expanded="${resolvedOpen ? 'true' : 'false'}" data-completed-count="${countableResolvedCount}" onclick="toggleResolvedStop('${escapeAttr(stop.id)}')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span>${resolvedOpen ? 'Ocultar' : 'Completados'}</span><span class="stop-action-count">${countableResolvedCount}</span></button>` : `<button type="button" class="btn bsm plan-resolved-toggle stop-action-completed" title="0 detalles completados" aria-label="0 completados" disabled data-completed-count="0"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span>Completados</span><span class="stop-action-count">0</span></button>`}
                ${canManagePlanStops() ? `<button class="btn bsm stop-action-delete" title="Eliminar parada" aria-label="Eliminar parada" onclick="deleteStop('${day}','${stop.id}')">${stopActionIcon('delete')}</button>` : ''}
                `}
            </div>
        </div>`;
}

let draggedPlanStop = null;

function startPlanStopDrag(event, day, stopId) {
    if (isPlanReadOnly()) return event.preventDefault();
    draggedPlanStop = { day, stopId };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', stopId);
    event.currentTarget.closest('.stop-card')?.classList.add('dragging');
}

function allowPlanStopDrop(event) {
    if (!draggedPlanStop) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const card = event.currentTarget;
    card.classList.remove('drop-before', 'drop-after');
    card.classList.add(event.clientY > card.getBoundingClientRect().top + card.offsetHeight / 2 ? 'drop-after' : 'drop-before');
}

function clearPlanStopDrop(event) {
    event.currentTarget.classList.remove('drop-before', 'drop-after');
}

function endPlanStopDrag() {
    document.querySelectorAll('.stop-card.dragging,.stop-card.drop-before,.stop-card.drop-after').forEach(card => card.classList.remove('dragging', 'drop-before', 'drop-after'));
    draggedPlanStop = null;
}

async function dropPlanStop(event, day, targetId) {
    event.preventDefault();
    const drag = draggedPlanStop;
    const targetCard = event.currentTarget;
    const insertAfter = targetCard.classList.contains('drop-after');
    endPlanStopDrag();
    if (!drag || drag.day !== day || drag.stopId === targetId) return;
    const ref = getPlanStopsRef(selectedTechId, day);
    const sourceIndex = ref.findIndex(item => item.id === drag.stopId);
    const originalTargetIndex = ref.findIndex(item => item.id === targetId);
    if (sourceIndex < 0 || originalTargetIndex < 0) return;
    const source = ref[sourceIndex];
    const target = ref[originalTargetIndex];
    if ((source.scheduledDate || '') !== (target.scheduledDate || '')) {
        return notify('Para cambiar de dia usa el selector de fecha de la parada.', 'warn');
    }
    const snapshot = ref.slice();
    ref.splice(sourceIndex, 1);
    const targetIndex = ref.findIndex(item => item.id === targetId);
    ref.splice(targetIndex + (insertAfter ? 1 : 0), 0, source);
    const saved = await saveDB();
    if (!saved) {
        ref.splice(0, ref.length, ...snapshot);
        notify('No se pudo guardar el nuevo orden. No se aplicaron cambios.', 'err');
    }
    renderPlan();
}

function getTechnicianStopName(stop, equipment, node) {
    const isCorrupt = name => !name || /^Ver\s+(detalles|pendientes|completados)/i.test(String(name).trim());
    const validEq = equipment && !isCorrupt(equipment.name) ? equipment.name : '';
    const validNode = node && !isCorrupt(node.town || node.name) ? (node.town || node.name) : '';
    const validStopName = !isCorrupt(stop?.name) ? stop.name : '';
    if (equipment || stop?.type === 'equipment' || stop?.equipmentId) {
        return validEq || validStopName || 'Antena';
    }
    if (node || stop?.type === 'node' || stop?.nodeId) {
        const raw = validNode || stop?.town || validStopName || 'Pueblo';
        const clean = String(raw).replace(/^\s*R\s*\d+\s*[·:._-]*\s*/i, '').trim() || String(raw).trim();
        return clean || 'Pueblo';
    }
    return validStopName || 'Parada';
}

function toggleResolvedStop(stopId) {
    const closing = expandedResolvedStops.has(stopId);
    expandedResolvedStops.clear();
    expandedPendingStopId = '';
    if (!closing) expandedResolvedStops.add(stopId);
    renderPlanDays();
}

function togglePlanStopDetails(stopId) {
    if (isTechnicianPlanView()) {
        if (collapsedTechnicianStopIds.has(stopId)) {
            collapsedTechnicianStopIds.delete(stopId);
        } else {
            collapsedTechnicianStopIds.add(stopId);
        }
        renderPlanDays();
        return;
    }
    expandedPendingStopId = expandedPendingStopId === stopId ? '' : stopId;
    expandedCompletedStopId = '';
    expandedResolvedStops.clear();
    renderPlanDays();
}

function toggleTechnicianCompleted(stopId) {
    const panelId = `plan-stop-completed-${stopId}`;
    const panel = document.getElementById(panelId);
    const pendingPanel = document.getElementById(`plan-stop-details-${stopId}`);
    const stopCard = document.querySelector(`.stop-card[data-stop-id="${stopId}"]`);
    const pendingButton = stopCard?.querySelector('.stop-action-pending');
    const button = stopCard?.querySelector('.stop-action-completed');
    const opening = expandedCompletedStopId !== stopId || panel?.style.display === 'none';
    document.querySelectorAll('.plan-stop-details-panel.completed-only').forEach(item => { item.style.display = 'none'; });
    document.querySelectorAll('.stop-actions .stop-action-completed').forEach(item => {
        item.classList.remove('active');
        item.setAttribute('aria-expanded', 'false');
        if (Number(item.dataset.completedCount || '0') > 0) {
            item.textContent = `Ver completados (${item.dataset.completedCount || '0'})`;
        }
    });
    expandedCompletedStopId = opening ? stopId : '';
    expandedPendingStopId = '';
    expandedResolvedStops.clear();
    if (pendingPanel) pendingPanel.style.display = 'none';
    if (pendingButton) {
        pendingButton.setAttribute('aria-expanded', 'false');
        pendingButton.textContent = `Ver pendientes (${pendingButton.dataset.pendingCount || '0'})`;
    }
    if (panel) panel.style.display = opening ? 'flex' : 'none';
    if (button) {
        button.classList.toggle('active', opening);
        button.setAttribute('aria-expanded', opening ? 'true' : 'false');
        button.textContent = opening ? 'Ocultar' : `Ver completados (${button.dataset.completedCount || '0'})`;
    }
}

function renderEquipmentDatalist() {
    const list = document.getElementById('equipment-list');
    if (!list) return;
    list.innerHTML = (state.equipment || []).map(eq => `<option value="${escapeAttr(eq.name)}">${escapeAttr(eq.ip || '')}</option>`).join('');
}

function renderMaterialDatalist() {
    const list = document.getElementById('material-list');
    if (!list) return;
    const names = new Set();
    (state.materials || []).forEach(m => {
        const name = m.name || m.nombre || m.title || m.descripcion || '';
        if (name) names.add(name);
    });
    (state.workOrders || []).forEach(w => {
        const mat = w.materialPlanned || w.materialUsed || w.technicianReport?.materialUsed || '';
        if (mat) String(mat).split(/[,\n]/).map(x => x.trim()).filter(Boolean).forEach(x => names.add(x));
    });
    list.innerHTML = Array.from(names).slice(0, 80).map(name => `<option value="${escapeAttr(name)}"></option>`).join('');
}

function getCurrentPlanMaterialContainer() {
    if (selectedTechId === SHARED_PLAN_ID && selectedDay === 'general') return getSelectedGeneralPlan() || {};
    ensureTechPlan(selectedTechId);
    return state.weekPlan[selectedTechId] || {};
}

function renderPlanMaterialSummary() {
    const input = document.getElementById('plan-material-summary');
    const preview = document.getElementById('plan-material-preview');
    const container = getCurrentPlanMaterialContainer();
    const material = container.materialSummary || '';
    if (input && input.dataset.dirty !== '1') {
        input.value = material;
        input.dataset.dirty = '0';
    }
    if (preview) {
        preview.innerHTML = material
            ? `<strong>Material capturado:</strong><br>${escapeHtml(material).replace(/\n/g, '<br>')}`
            : 'Sin material capturado.';
    }
}

function openPlanMaterialModal() {
    const input = document.getElementById('plan-material-summary');
    const sub = document.getElementById('plan-material-modal-sub');
    const container = getCurrentPlanMaterialContainer();
    if (input) {
        input.value = container.materialSummary || '';
        input.dataset.dirty = '0';
    }
    if (sub) {
        const plan = getSelectedGeneralPlan();
        const assignee = getGeneralPlanAssignedTech(plan);
        sub.textContent = selectedTechId === SHARED_PLAN_ID
            ? `${plan?.name || 'Plan general'}${assignee ? ` · Asignado a ${assignee.nombre}` : ' · Sin técnico asignado'}`
            : `${getSelectedTech()?.nombre || 'Técnico'} · Material del plan`;
    }
    OM('plan-material-mo');
    setTimeout(() => input?.focus(), 80);
}

function markPlanMaterialDirty() {
    const input = document.getElementById('plan-material-summary');
    if (input) input.dataset.dirty = '1';
}

async function savePlanMaterialSummary() {
    const input = document.getElementById('plan-material-summary');
    if (!input) return;
    const container = getCurrentPlanMaterialContainer();
    container.materialSummary = input.value.trim();
    input.dataset.dirty = '0';
    renderPlanMaterialSummary();
    await saveDB();
    CM('plan-material-mo');
    notify('Material del plan guardado');
}

function getGeneralPlanAssignedTech(plan = getSelectedGeneralPlan()) {
    if (!plan) return null;
    const techId = plan.assignedTechId || (Array.isArray(plan.assignedTechIds) && plan.assignedTechIds[0]);
    if (!techId) return null;
    return (state.technicians || []).find(t => t.id === techId && !t.deletedAt) || null;
}

function getGeneralPlanAssignedTechs(plan = getSelectedGeneralPlan()) {
    if (!plan) return [];
    const ids = [...new Set([plan.assignedTechId, ...(Array.isArray(plan.assignedTechIds) ? plan.assignedTechIds : [])].filter(Boolean).map(String))];
    return (state.technicians || []).filter(t => !t.deletedAt && (ids.includes(String(t.id)) || (t.userId && ids.includes(String(t.userId)))));
}

function getGeneralPlanAssignedToTech(techId, ignorePlanId = '') {
    if (!techId) return null;
    return getGeneralPlans().find(plan =>
        !plan.deletedAt &&
        plan.id !== ignorePlanId &&
        isPlanAssignedToTech(plan, techId)
    ) || null;
}

function getPlanRawAssignedTechIds(plan = getSelectedGeneralPlan()) {
    if (!plan) return [];
    const baseList = Array.isArray(plan.assignedTechIds)
        ? [...plan.assignedTechIds, ...(plan.assignedTechIds.length === 0 && !plan.explicitlyUnassigned && plan.assignedTechId ? [plan.assignedTechId] : [])]
        : [plan.assignedTechId];
    const seen = new Set();
    const out = [];
    baseList.filter(Boolean).map(String).forEach(rawId => {
        const tech = (state.technicians || []).find(t => !t.deletedAt && (String(t.id) === rawId || (t.userId && String(t.userId) === rawId)));
        const canonId = tech?.id ? String(tech.id) : rawId;
        if (canonId && !seen.has(canonId)) {
            seen.add(canonId);
            out.push(canonId);
        }
    });
    return out;
}

function syncPlanAssignedMetadata(plan, selectedIds) {
    if (!plan) return;
    const rawIds = [...new Set((Array.isArray(selectedIds) ? selectedIds : []).filter(Boolean).map(String))];
    const resolvedTechs = [];
    const canonicalIds = [];
    const seen = new Set();
    rawIds.forEach(rawId => {
        const tech = (state.technicians || []).find(t => !t.deletedAt && (String(t.id) === rawId || (t.userId && String(t.userId) === rawId)));
        const canonId = tech?.id ? String(tech.id) : rawId;
        if (canonId && !seen.has(canonId)) {
            seen.add(canonId);
            canonicalIds.push(canonId);
            if (tech) resolvedTechs.push(tech);
        }
    });
    const nowIso = new Date().toISOString();
    plan.assignedTechIds = canonicalIds;
    plan.assignedTechId = canonicalIds[0] || '';
    plan.assignedTechName = resolvedTechs.map(t => t.nombre || t.usuario).filter(Boolean).join(', ');
    plan.assignedAt = canonicalIds.length ? nowIso : '';
    plan.explicitlyUnassigned = canonicalIds.length === 0;
    plan.updatedAt = nowIso;
}

function unassignTechFromOtherPlans(techId, keepInPlanId = '') {
    if (!techId) return false;
    const targetTechId = String(techId);
    const techObj = (state.technicians || []).find(t => String(t.id) === targetTechId || (t.userId && String(t.userId) === targetTechId));
    const targetIds = new Set([targetTechId]);
    if (techObj?.id) targetIds.add(String(techObj.id));
    if (techObj?.userId) targetIds.add(String(techObj.userId));

    const allPlans = getGeneralPlans();
    let anyChanged = false;
    allPlans.forEach(otherPlan => {
        if (!otherPlan || otherPlan.deletedAt || (keepInPlanId && String(otherPlan.id) === String(keepInPlanId))) return;
        const otherTechs = getPlanRawAssignedTechIds(otherPlan);

        const filtered = otherTechs.filter(id => !targetIds.has(id));
        if (filtered.length !== otherTechs.length) {
            syncPlanAssignedMetadata(otherPlan, filtered);
            anyChanged = true;
        }
    });
    return anyChanged;
}

function enforceSinglePlanPerTechInvariant() {
    const plans = getGeneralPlans();
    if (!Array.isArray(plans) || !plans.length) return false;
    const claimedTechs = new Map();
    let anyChanged = false;

    plans.forEach(plan => {
        if (!plan || plan.deletedAt) return;
        const currentIds = [...new Set([
            plan.assignedTechId,
            ...(Array.isArray(plan.assignedTechIds) ? plan.assignedTechIds : [])
        ].filter(Boolean).map(String))];

        const validIds = [];
        for (const tid of currentIds) {
            const tObj = (state.technicians || []).find(t => String(t.id) === tid || (t.userId && String(t.userId) === tid));
            const idKey = tObj?.id ? String(tObj.id) : tid;
            const userKey = tObj?.userId ? String(tObj.userId) : null;

            if (claimedTechs.has(idKey) || (userKey && claimedTechs.has(userKey))) {
                anyChanged = true;
                continue;
            }
            claimedTechs.set(idKey, plan.id);
            if (userKey) claimedTechs.set(userKey, plan.id);
            validIds.push(tid);
        }

        if (validIds.length !== currentIds.length || plan.assignedTechId !== (validIds[0] || '')) {
            syncPlanAssignedMetadata(plan, validIds);
            anyChanged = true;
        }
    });
    return anyChanged;
}

function renderGeneralPlanAssigneeSelect() {
    const sel = document.getElementById('general-plan-assignee');
    const badgesContainer = document.getElementById('general-plan-team-badges');
    const plan = getSelectedGeneralPlan();
    const assignedTechs = getGeneralPlanAssignedTechs(plan);
    const assignedIdsSet = new Set(assignedTechs.map(t => String(t.id)));
    const currentAssigned = assignedTechs[0]?.id || plan?.assignedTechId || '';
    const techs = (state.technicians || []).filter(t => !t.deletedAt && t.estado !== 'inactivo');

    if (sel) {
        const options = [];
        if (assignedTechs.length === 0) {
            options.push('<option value="" selected>👤 Sin técnico asignado (elegir para asignar)</option>');
        } else if (assignedTechs.length === 1) {
            options.push('<option value="__unassign__" class="opt-unassign" style="color:#b91c1c;background:#fff1f2;font-weight:800;">✕ Quitar técnico asignado</option>');
        } else {
            options.push(`<option value="__team__" selected>👥 Equipo asignado (${assignedTechs.length} técnicos)</option>`);
            options.push('<option value="__unassign__" class="opt-unassign" style="color:#b91c1c;background:#fff1f2;font-weight:800;">✕ Desasignar todos los técnicos</option>');
        }

        options.push(...techs.map(t => {
            const inTeam = assignedIdsSet.has(String(t.id));
            const otherPlan = getGeneralPlanAssignedToTech(t.id, plan?.id || '');
            const marker = inTeam
                ? '  ✓ (Asignado a este plan)'
                : (otherPlan ? `  ⚠️ (en "${otherPlan.name || 'otro plan'}")` : '');
            const isSel = assignedTechs.length === 1 && String(t.id) === String(currentAssigned);
            return `<option value="${escapeAttr(t.id)}" ${isSel ? 'selected' : ''}>👤 ${escapeHtml(t.nombre || t.usuario || 'Técnico')}${escapeHtml(marker)}</option>`;
        }));
        options.push('<option value="__team__">👥 Asignar varios técnicos...</option>');
        sel.innerHTML = options.join('');

        if (assignedTechs.length > 1) {
            sel.value = '__team__';
        } else if (assignedTechs.length === 1) {
            sel.value = String(assignedTechs[0].id);
        } else {
            sel.value = '';
        }
    }

    if (badgesContainer) {
        if (assignedTechs.length > 0) {
            badgesContainer.innerHTML = assignedTechs.map(t => `
                <span class="plan-team-badge" title="Técnico asignado a este plan">
                    <span>${escapeHtml(t.nombre || t.usuario)}</span>
                    <button type="button" class="plan-team-badge-remove" onclick="unassignTechFromCurrentPlan('${escapeAttr(t.id)}')" title="Quitar del plan">&times;</button>
                </span>
            `).join('');
        } else {
            badgesContainer.innerHTML = '';
        }
    }

    // Actualizar tarjeta resumen en la barra lateral
    const summaryCard = document.getElementById('plan-selected-summary-card');
    if (summaryCard) {
        if (plan) {
            const stopCount = (plan.stops || []).length;
            const techHtml = assignedTechs.length
                ? `<div class="plan-summary-crew-chips">${assignedTechs.map(t => `<span class="plan-sidebar-tech-badge"><span>●</span><strong>${escapeHtml(t.nombre || t.usuario)}</strong></span>`).join('')}</div>`
                : `<span class="plan-sidebar-tech-badge unassigned"><span>!</span><strong>Sin técnico asignado</strong></span>`;
            summaryCard.innerHTML = `
                <div class="plan-summary-top-meta">
                    <span class="plan-summary-status-pill">Ruta activa</span>
                    <span class="plan-summary-stops-counter">${stopCount} parada${stopCount === 1 ? '' : 's'}</span>
                </div>
                <strong class="plan-summary-title-text" title="${escapeAttr(plan.name)}">${escapeHtml(plan.name)}</strong>
                <div class="plan-summary-crew-row">
                    <span class="plan-summary-crew-tag-label">Equipo asignado (${assignedTechs.length}):</span>
                    ${techHtml}
                </div>
            `;
            summaryCard.style.display = 'block';
        } else {
            summaryCard.style.display = 'none';
        }
    }

    const hintId = 'general-plan-assignee-hint';
    let hint = document.getElementById(hintId);
    if (hint) {
        hint.textContent = assignedTechs.length > 0
            ? `Asignado a: ${assignedTechs.map(t => t.nombre || t.usuario).join(', ')}.`
            : 'Elige un técnico arriba para asignarlo a este plan.';
    }

    if (typeof renderPlanTeamManagementView === 'function') renderPlanTeamManagementView();
    if (typeof renderTechPlanSearchList === 'function') renderTechPlanSearchList();
    if (typeof renderPlanCatalogManagementView === 'function') renderPlanCatalogManagementView();
}

function renderTechPlanSearchList() {
    const listEl = document.getElementById('tech-plan-search-results');
    const inputEl = document.getElementById('tech-plan-search-input');
    const clearBtn = document.getElementById('tech-plan-search-clear');
    const countEl = document.getElementById('tech-assignment-count');
    if (!listEl) return;

    const query = (inputEl?.value || '').trim().toLowerCase();
    if (clearBtn) {
        clearBtn.style.display = query ? 'block' : 'none';
    }

    const currentPlan = getSelectedGeneralPlan();
    const currentPlanId = currentPlan?.id || '';
    const allTechs = (state.technicians || []).filter(t => !t.deletedAt && t.estado !== 'inactivo');

    let assignedCount = 0;
    const techDataList = allTechs.map(t => {
        const assignedPlan = getGeneralPlanAssignedToTech(t.id);
        if (assignedPlan) assignedCount++;
        const name = (t.nombre || t.usuario || 'Técnico').trim();
        const role = (t.rol || t.telefono || 'Técnico de campo').trim();
        const initials = name.split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'T';
        return {
            tech: t,
            name,
            role,
            initials,
            assignedPlan
        };
    });

    if (countEl) {
        countEl.textContent = `${assignedCount}/${allTechs.length}`;
    }

    const filtered = techDataList.filter(item => {
        if (!query) return true;
        const matchName = item.name.toLowerCase().includes(query);
        const matchRole = item.role.toLowerCase().includes(query);
        const matchPlan = item.assignedPlan ? (item.assignedPlan.name || '').toLowerCase().includes(query) : false;
        return matchName || matchRole || matchPlan;
    });

    if (!filtered.length) {
        listEl.innerHTML = query
            ? `<div class="tech-plan-search-empty">Sin resultados para "${escapeHtml(query)}"</div>`
            : '<div class="tech-plan-search-empty">No hay técnicos registrados</div>';
        return;
    }

    listEl.innerHTML = filtered.map(item => {
        const { tech, name, role, initials, assignedPlan } = item;
        const isCurrentPlan = assignedPlan && String(assignedPlan.id) === String(currentPlanId);
        const isJumpable = !!assignedPlan && !isCurrentPlan;
        const canQuickAssign = !assignedPlan && canAssignPlanTechnicians() && Boolean(currentPlanId);

        let statusHtml = '';
        if (isCurrentPlan) {
            statusHtml = `
                <span class="tech-plan-badge-current" title="Mostrando la ruta asignada de este técnico">
                    ✓ Ruta activa
                </span>
            `;
        } else if (isJumpable) {
            statusHtml = `
                <span class="tech-route-open-pill" title="Clic para desplegar la ruta asignada de ${escapeAttr(name)}">Ver ruta →</span>
            `;
        } else if (canQuickAssign) {
            statusHtml = `
                <button type="button" class="btn-team-add" onclick="event.stopPropagation(); assignTechToCurrentPlan('${escapeAttr(tech.id)}')" title="Asignar a la ruta actual">+ Asignar</button>
            `;
        } else {
            statusHtml = `
                <span class="tech-plan-badge-unassigned" title="Técnico sin ruta asignada">Sin ruta</span>
            `;
        }

        const clickAttr = assignedPlan
            ? `onclick="jumpToGeneralPlan('${escapeAttr(assignedPlan.id)}')" style="cursor:pointer;" title="Clic para desplegar la ruta “${escapeAttr(assignedPlan.name)}”"`
            : '';

        return `
            <div class="tech-plan-search-item ${isCurrentPlan ? 'is-current-plan' : ''} ${isJumpable ? 'is-jumpable' : ''}" ${clickAttr}>
                <div class="tech-plan-item-left">
                    <span class="tech-avatar-mini-circle">${escapeHtml(initials)}</span>
                    <div class="tech-plan-name-wrap">
                        <strong class="${assignedPlan ? 'tech-name-clickable' : ''}" title="${assignedPlan ? `Desplegar ruta “${escapeAttr(assignedPlan.name)}”` : escapeAttr(name)}">${escapeHtml(name)}</strong>
                        <small title="${assignedPlan ? `Ruta: ${escapeAttr(assignedPlan.name)}` : escapeAttr(role)}">${assignedPlan ? `<span class="tech-plan-assigned-tag">Ruta: <b>${escapeHtml(assignedPlan.name)}</b></span>` : escapeHtml(role)}</small>
                    </div>
                </div>
                ${statusHtml ? `
                <div class="tech-plan-item-right">
                    ${statusHtml}
                </div>` : ''}
            </div>
        `;
    }).join('');
}
window.renderTechPlanSearchList = renderTechPlanSearchList;

function jumpToGeneralPlan(planId) {
    if (!planId) return;
    const plan = getGeneralPlans().find(p => p.id === planId && !p.deletedAt);
    if (!plan) {
        notify('El plan no existe o fue eliminado.', 'err');
        return;
    }
    selectGeneralPlan(planId);
    notify(`Plan abierto: ${plan.name}`);
    const sel = document.getElementById('general-plan-select');
    if (sel) {
        sel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}
window.jumpToGeneralPlan = jumpToGeneralPlan;

function clearTechPlanSearch() {
    const input = document.getElementById('tech-plan-search-input');
    if (input) {
        input.value = '';
        input.focus();
    }
    renderTechPlanSearchList();
}
window.clearTechPlanSearch = clearTechPlanSearch;

function openTeamAssignmentModal() {
    const plan = getSelectedGeneralPlan();
    if (!plan) {
        notify('Selecciona o crea un plan primero.', 'err');
        return;
    }
    const currentTechIds = new Set([plan.assignedTechId, ...(Array.isArray(plan.assignedTechIds) ? plan.assignedTechIds : [])].filter(Boolean));
    const listEl = document.getElementById('plan-team-tech-list');
    const techs = (state.technicians || []).filter(t => !t.deletedAt && t.estado !== 'inactivo');
    if (!listEl) return;
    if (!techs.length) {
        listEl.innerHTML = '<div style="padding:10px;color:#64758e;font-size:12px;">No hay técnicos activos registrados.</div>';
    } else {
        listEl.innerHTML = techs.map(t => {
            const checked = currentTechIds.has(t.id) ? 'checked' : '';
            const initials = (t.nombre || t.usuario || 'T').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
            const otherPlan = getGeneralPlanAssignedToTech(t.id, plan.id);
            const otherPlanTag = otherPlan
                ? `<small style="display:block;color:#b45309;font-size:11px;font-weight:800;margin-top:2px;">Actualmente asignado a: “${escapeHtml(otherPlan.name || 'otro plan')}”</small>`
                : '';
            return `
                <label class="plan-team-tech-option">
                    <input type="checkbox" name="plan-team-member" value="${escapeAttr(t.id)}" ${checked}>
                    <span class="tech-avatar-mini">${escapeHtml(initials)}</span>
                    <span class="tech-info-mini">
                        <strong>${escapeHtml(t.nombre || t.usuario)}</strong>
                        <small>${escapeHtml(t.telefono || t.rol || 'Técnico de campo')}</small>
                        ${otherPlanTag}
                    </span>
                </label>
            `;
        }).join('');
    }
    OM('plan-team-mo');
}

async function confirmTeamAssignment() {
    const plan = getSelectedGeneralPlan();
    if (!plan) return;
    const checkboxes = Array.from(document.querySelectorAll('#plan-team-tech-list input[name="plan-team-member"]:checked'));
    const selectedIds = checkboxes.map(cb => cb.value);

    // Verificar si alguno de los técnicos seleccionados ya tiene otro plan asignado antes de moverlo
    const conflicts = selectedIds
        .map(id => ({
            tech: (state.technicians || []).find(t => t.id === id && !t.deletedAt),
            otherPlan: getGeneralPlanAssignedToTech(id, plan.id)
        }))
        .filter(item => item.otherPlan);

    if (conflicts.length === 1) {
        const { tech, otherPlan } = conflicts[0];
        const confirmed = await requestPlanAssignmentConfirmation({
            plan,
            tech,
            occupiedPlan: otherPlan,
            unassign: false
        });
        if (!confirmed) return;
    } else if (conflicts.length > 1) {
        const detailLines = conflicts
            .map(item => `• ${item.tech?.nombre || item.tech?.usuario || 'Técnico'}: asignado al plan “${item.otherPlan.name || 'otro plan'}”`)
            .join('\n');
        const confirmed = await askConfirmation({
            title: 'Técnicos ya asignados a otro plan',
            message: `Los siguientes técnicos ya tienen otro plan asignado:\n${detailLines}\n\n¿Deseas pasarlos al plan “${plan.name || 'actual'}”?`,
            confirmText: 'Sí, pasarlos a este plan',
            cancelText: 'Cancelar',
            tone: 'ok'
        });
        if (!confirmed) return;
    }

    // Un técnico solo puede pertenecer a un plan: remover de otros planes
    selectedIds.forEach(id => unassignTechFromOtherPlans(id, plan.id));
    syncPlanAssignedMetadata(plan, selectedIds);
    savePlanificarOfflineSnapshot();

    const saved = await saveDB();
    if (!saved) {
        notify('No se pudo guardar la asignación del equipo.', 'err');
        return;
    }
    savePlanificarOfflineSnapshot();
    CM('plan-team-mo');
    renderPlan();
    if (selectedIds.length === 0) {
        notify('Plan sin equipo asignado');
    } else if (selectedIds.length === 1) {
        const t = (state.technicians || []).find(x => String(x.id) === String(selectedIds[0]));
        notify(`Plan asignado a ${t?.nombre || 'técnico'}`);
    } else {
        notify(`Equipo de ${selectedIds.length} técnicos asignado al plan`);
    }
}

async function removeTechFromPlanTeam(techId) {
    const plan = getSelectedGeneralPlan();
    if (!plan || !techId) return;
    const current = new Set([plan.assignedTechId, ...(Array.isArray(plan.assignedTechIds) ? plan.assignedTechIds : [])].filter(Boolean).map(String));
    current.delete(String(techId));
    syncPlanAssignedMetadata(plan, Array.from(current));
    savePlanificarOfflineSnapshot();
    const saved = await saveDB();
    if (!saved) {
        notify('Error al actualizar el equipo del plan.', 'err');
        return;
    }
    savePlanificarOfflineSnapshot();
    renderPlan();
    notify('Técnico removido del equipo del plan');
}

let techAssignPanelSelectedPlanId = '';
let techAssignPanelPlanFilter = '';
let techAssignPanelTechFilter = '';

function openTechAssignPanelModal(planId = '') {
    if (!canAssignPlanTechnicians()) {
        notify('Solo administrador o soporte puede asignar técnicos.', 'err');
        return;
    }
    if (planId) {
        selectGeneralPlan(planId);
    }
    switchPlanAssignTab('team');
    const menuBox = document.getElementById('plan-assign-menu-box');
    if (menuBox && typeof menuBox.scrollIntoView === 'function') {
        menuBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
}

function closeTechAssignPanelModal() {
    CM('plan-tech-assign-panel-mo');
}

function selectTechAssignPanelPlan(planId) {
    techAssignPanelSelectedPlanId = String(planId || '');
    renderTechAssignPanelModal();
}

function updateTechAssignPanelPlanFilter(val) {
    techAssignPanelPlanFilter = String(val || '');
    renderTechAssignPanelModal();
}

function updateTechAssignPanelTechFilter(val) {
    techAssignPanelTechFilter = String(val || '');
    renderTechAssignPanelModal();
}

function openPlanFromAssignPanel(planId) {
    if (!planId) return;
    selectGeneralPlan(planId);
    closeTechAssignPanelModal();
}

async function assignTechInPanel(planId, techId) {
    if (!canAssignPlanTechnicians() || !planId || !techId) return;
    const plan = getGeneralPlans().find(p => !p.deletedAt && String(p.id) === String(planId));
    if (!plan) return;
    const targetTechId = String(techId);
    const targetTech = (state.technicians || []).find(t => !t.deletedAt && (String(t.id) === targetTechId || String(t.userId || '') === targetTechId));
    if (!targetTech) return;
    const canonicalTechId = String(targetTech.id);

    const currentIds = getGeneralPlanAssignedTechs(plan).map(t => String(t.id));
    if (currentIds.includes(canonicalTechId)) {
        notify(`${targetTech.nombre || targetTech.usuario} ya está asignado a ${plan.name}.`);
        return;
    }

    unassignTechFromOtherPlans(canonicalTechId, plan.id);
    syncPlanAssignedMetadata(plan, [...currentIds, canonicalTechId]);
    savePlanificarOfflineSnapshot();
    renderTechAssignPanelModal();
    renderPlan();

    const saved = await saveDB();
    if (saved === false) return;
    savePlanificarOfflineSnapshot();
    renderTechAssignPanelModal();
    renderPlan();
    notify(`${targetTech.nombre || targetTech.usuario} asignado a "${plan.name}" ✓`);
}

async function unassignTechInPanel(planId, techId) {
    if (!canAssignPlanTechnicians() || !planId || !techId) return;
    const plan = getGeneralPlans().find(p => !p.deletedAt && String(p.id) === String(planId));
    if (!plan) return;
    const targetTechId = String(techId);
    const targetTech = (state.technicians || []).find(t => !t.deletedAt && (String(t.id) === targetTechId || String(t.userId || '') === targetTechId));
    const currentIds = getGeneralPlanAssignedTechs(plan).map(t => String(t.id));
    const nextIds = currentIds.filter(id => id !== targetTechId && (!targetTech || id !== String(targetTech.id)));

    syncPlanAssignedMetadata(plan, nextIds);
    savePlanificarOfflineSnapshot();
    renderTechAssignPanelModal();
    renderPlan();

    const saved = await saveDB();
    if (saved === false) return;
    savePlanificarOfflineSnapshot();
    renderTechAssignPanelModal();
    renderPlan();
    notify(`${targetTech?.nombre || targetTech?.usuario || 'Técnico'} quitado de "${plan.name}"`);
}

function renderTechAssignPanelModal() {
    const body = document.getElementById('tech-assign-panel-body');
    if (!body) return;
    const prevPlansScroll = body.querySelector('.tap-col-plans .tap-list')?.scrollTop || 0;
    const prevTechsScroll = body.querySelector('.tap-col-techs .tap-list')?.scrollTop || 0;
    const activeEl = document.activeElement;
    const activeSearchId = (activeEl && body.contains(activeEl) && activeEl.dataset?.tapSearch) ? activeEl.dataset.tapSearch : '';
    const activeSelStart = activeSearchId && typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null;
    const activeSelEnd = activeSearchId && typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null;
    const plans = getGeneralPlans().filter(p => !p.deletedAt);
    const allTechs = (state.technicians || []).filter(t => !t.deletedAt && t.estado !== 'inactivo');

    if (!plans.length) {
        body.innerHTML = '<div class="plan-team-empty-hint" style="padding:20px;text-align:center;">No hay planes creados todavía. Crea un plan primero para asignar técnicos.</div>';
        return;
    }

    let selectedPlan = plans.find(p => String(p.id) === String(techAssignPanelSelectedPlanId)) || getSelectedGeneralPlan() || plans[0];
    techAssignPanelSelectedPlanId = selectedPlan?.id || '';

    const planQuery = techAssignPanelPlanFilter.trim().toLowerCase();
    const filteredPlans = plans.filter(p => {
        if (!planQuery) return true;
        const crew = getGeneralPlanAssignedTechs(p).map(t => t.nombre || t.usuario || '').join(' ').toLowerCase();
        return String(p.name || '').toLowerCase().includes(planQuery) || crew.includes(planQuery);
    });

    const assignedTechs = selectedPlan ? getGeneralPlanAssignedTechs(selectedPlan) : [];
    const assignedSet = new Set(assignedTechs.map(t => String(t.id)));
    const techQuery = techAssignPanelTechFilter.trim().toLowerCase();

    const availableTechs = [];
    const otherPlanTechs = [];
    allTechs.forEach(t => {
        if (assignedSet.has(String(t.id))) return;
        const label = `${t.nombre || ''} ${t.usuario || ''} ${t.rol || ''}`.toLowerCase();
        if (techQuery && !label.includes(techQuery)) return;
        const occupied = selectedPlan ? getGeneralPlanAssignedToTech(t.id, selectedPlan.id) : null;
        if (occupied) otherPlanTechs.push({ tech: t, occupiedPlan: occupied });
        else availableTechs.push(t);
    });

    const filteredAssigned = assignedTechs.filter(t => {
        if (!techQuery) return true;
        return `${t.nombre || ''} ${t.usuario || ''} ${t.rol || ''}`.toLowerCase().includes(techQuery);
    });

    const plansListHtml = filteredPlans.length ? filteredPlans.map(p => {
        const isSel = selectedPlan && String(p.id) === String(selectedPlan.id);
        const crew = getGeneralPlanAssignedTechs(p);
        const stopsCount = (p.stops || []).filter(s => !s.deletedAt).length;
        return `
            <button type="button" class="tap-plan-item ${isSel ? 'is-selected' : ''}" onclick="selectTechAssignPanelPlan('${escapeAttr(p.id)}')">
                <div class="tap-plan-item-top">
                    <strong class="tap-plan-name">${escapeHtml(p.name || 'Plan general')}</strong>
                    <span class="tap-plan-stops">${stopsCount} parada${stopsCount === 1 ? '' : 's'}</span>
                </div>
                <div class="tap-plan-crew">
                    ${crew.length
                        ? crew.map(t => `<span class="tap-crew-chip">${escapeHtml(t.nombre || t.usuario)}</span>`).join('')
                        : '<span class="tap-crew-empty">Sin técnico asignado</span>'}
                </div>
            </button>
        `;
    }).join('') : '<div class="tap-empty">Sin planes que coincidan.</div>';

    const renderTechCard = (t, actionHtml, subtitleExtra = '') => {
        const name = (t.nombre || t.usuario || 'Técnico').trim();
        const initials = name.split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'T';
        return `
            <div class="tap-tech-row">
                <div class="tap-tech-info">
                    <span class="tap-tech-avatar">${escapeHtml(initials)}</span>
                    <div class="tap-tech-meta">
                        <strong>${escapeHtml(name)}</strong>
                        <small>${escapeHtml(t.usuario ? `@${t.usuario}` : (t.rol || 'Técnico'))}${subtitleExtra}</small>
                    </div>
                </div>
                ${actionHtml}
            </div>
        `;
    };

    const assignedHtml = filteredAssigned.length
        ? filteredAssigned.map(t => renderTechCard(
            t,
            `<button type="button" class="btn-team-unassign" onclick="unassignTechInPanel('${escapeAttr(selectedPlan.id)}','${escapeAttr(t.id)}')">✕ Quitar</button>`
        )).join('')
        : '<div class="tap-empty">Aún no hay técnicos asignados a este plan.</div>';

    const availableHtml = availableTechs.length
        ? availableTechs.map(t => renderTechCard(
            t,
            `<button type="button" class="btn-team-add" onclick="assignTechInPanel('${escapeAttr(selectedPlan.id)}','${escapeAttr(t.id)}')">+ Asignar</button>`
        )).join('')
        : '<div class="tap-empty">No hay técnicos libres disponibles.</div>';

    const otherHtml = otherPlanTechs.length
        ? otherPlanTechs.map(({ tech: t, occupiedPlan }) => renderTechCard(
            t,
            `<button type="button" class="btn-team-transfer" onclick="assignTechInPanel('${escapeAttr(selectedPlan.id)}','${escapeAttr(t.id)}')">Mover aquí</button>`,
            ` · En: ${escapeHtml(occupiedPlan.name || 'otro plan')}`
        )).join('')
        : '';

    body.innerHTML = `
        <div class="tap-grid">
            <div class="tap-col tap-col-plans">
                <div class="tap-col-head">
                    <strong>Planes (${plans.length})</strong>
                    <input type="text" class="tap-search" data-tap-search="plans" placeholder="Filtrar plan o técnico..." value="${escapeAttr(techAssignPanelPlanFilter)}" oninput="updateTechAssignPanelPlanFilter(this.value)">
                </div>
                <div class="tap-list">${plansListHtml}</div>
            </div>
            <div class="tap-col tap-col-techs">
                <div class="tap-col-head">
                    <div class="tap-selected-plan-bar">
                        <div>
                            <small>Plan seleccionado</small>
                            <strong>${escapeHtml(selectedPlan?.name || '')}</strong>
                        </div>
                        <button type="button" class="btn bsm bgh" onclick="openPlanFromAssignPanel('${escapeAttr(selectedPlan?.id || '')}')">Ver en tablero</button>
                    </div>
                    <input type="text" class="tap-search" data-tap-search="techs" placeholder="Buscar técnico..." value="${escapeAttr(techAssignPanelTechFilter)}" oninput="updateTechAssignPanelTechFilter(this.value)">
                </div>
                <div class="tap-list">
                    <div class="tap-section-label">Asignados a este plan (${assignedTechs.length})</div>
                    ${assignedHtml}
                    <div class="tap-section-label" style="margin-top:12px;">Disponibles (${availableTechs.length})</div>
                    ${availableHtml}
                    ${otherHtml ? `<div class="tap-section-label" style="margin-top:12px;">Asignados en otro plan (${otherPlanTechs.length})</div>${otherHtml}` : ''}
                </div>
            </div>
        </div>
    `;

    const nextPlansList = body.querySelector('.tap-col-plans .tap-list');
    const nextTechsList = body.querySelector('.tap-col-techs .tap-list');
    if (nextPlansList) nextPlansList.scrollTop = prevPlansScroll;
    if (nextTechsList) nextTechsList.scrollTop = prevTechsScroll;
    if (activeSearchId) {
        const nextInput = body.querySelector(`[data-tap-search="${activeSearchId}"]`);
        if (nextInput) {
            nextInput.focus();
            if (activeSelStart !== null && activeSelEnd !== null) {
                try { nextInput.setSelectionRange(activeSelStart, activeSelEnd); } catch (_) {}
            }
        }
    }
}

if (typeof window !== 'undefined') {
    window.canAssignPlanTechnicians = canAssignPlanTechnicians;
    window.openTechAssignPanelModal = openTechAssignPanelModal;
    window.closeTechAssignPanelModal = closeTechAssignPanelModal;
    window.selectTechAssignPanelPlan = selectTechAssignPanelPlan;
    window.updateTechAssignPanelPlanFilter = updateTechAssignPanelPlanFilter;
    window.updateTechAssignPanelTechFilter = updateTechAssignPanelTechFilter;
    window.openPlanFromAssignPanel = openPlanFromAssignPanel;
    window.assignTechInPanel = assignTechInPanel;
    window.unassignTechInPanel = unassignTechInPanel;
    window.renderTechAssignPanelModal = renderTechAssignPanelModal;
}

function openDuplicateGeneralPlanModal() {
    const plan = getSelectedGeneralPlan();
    if (!plan) {
        notify('Selecciona o crea un plan general antes de duplicar.', 'err');
        return;
    }
    const nameInput = document.getElementById('plan-duplicate-name');
    const techSelect = document.getElementById('plan-duplicate-tech');
    const subTitle = document.getElementById('plan-duplicate-subtitle');
    if (nameInput) {
        nameInput.value = `${plan.name} (Copia)`;
    }
    if (subTitle) {
        subTitle.textContent = `Copia de "${plan.name}" (${(plan.stops || []).length} paradas) para asignación independiente.`;
    }
    if (techSelect) {
        const techs = (state.technicians || []).filter(t => !t.deletedAt && t.estado !== 'inactivo');
        techSelect.innerHTML = ['<option value="" selected>Sin técnico asignado (asignar después)</option>']
            .concat(techs.map(t => {
                const otherPlan = getGeneralPlanAssignedToTech(t.id, '');
                const label = `${t.nombre || t.usuario || 'Técnico'}${otherPlan ? ` · asignado a "${otherPlan.name || 'otro plan'}"` : ''}`;
                return `<option value="${escapeAttr(t.id)}">${escapeHtml(label)}</option>`;
            }))
            .join('');
    }
    OM('plan-duplicate-mo');
}

async function confirmDuplicateGeneralPlan() {
    const origPlan = getSelectedGeneralPlan();
    if (!origPlan) {
        notify('No se encontró el plan de origen.', 'err');
        return;
    }
    const nameInput = document.getElementById('plan-duplicate-name');
    const techSelect = document.getElementById('plan-duplicate-tech');
    const newName = (nameInput?.value || '').trim() || `${origPlan.name} (Copia)`;
    const targetTechId = techSelect?.value || '';
    const targetTech = targetTechId ? (state.technicians || []).find(t => !t.deletedAt && (String(t.id) === String(targetTechId) || (t.userId && String(t.userId) === String(targetTechId)))) : null;
    const canonicalTechId = targetTech?.id ? String(targetTech.id) : targetTechId;
    const occupiedPlan = canonicalTechId ? getGeneralPlanAssignedToTech(canonicalTechId, '') : null;

    if (occupiedPlan) {
        const confirmed = await requestPlanAssignmentConfirmation({
            plan: { name: newName },
            tech: targetTech,
            occupiedPlan,
            unassign: false
        });
        if (!confirmed) return;
    }

    if (canonicalTechId) {
        unassignTechFromOtherPlans(canonicalTechId);
    }

    // Create deep clone of stops with fresh unique IDs
    const clonedStops = (origPlan.stops || []).map(s => {
        const newStopId = gid('st');
        const cloned = deepClone(s);
        cloned.id = newStopId;
        cloned.createdAt = new Date().toISOString();
        cloned.startedAt = '';
        cloned.adminReleasedAt = '';
        cloned.completedAt = '';
        cloned.details = Array.isArray(s.details) ? s.details.map(d => {
            const clonedDetail = deepClone(d);
            clonedDetail.id = gid('dt');
            clonedDetail.stopId = newStopId;
            clonedDetail.status = 'pendiente';
            clonedDetail.completedAt = '';
            clonedDetail.technicianReport = null;
            return clonedDetail;
        }) : [];
        return cloned;
    });

    const newPlan = {
        id: gid('gp'),
        name: newName,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        assignedTechId: '',
        assignedTechIds: [],
        assignedAt: '',
        materialSummary: origPlan.materialSummary || '',
        stops: clonedStops
    };
    syncPlanAssignedMetadata(newPlan, canonicalTechId ? [canonicalTechId] : []);

    if (!Array.isArray(state.weekPlan[SHARED_PLAN_ID]._generalPlans)) {
        state.weekPlan[SHARED_PLAN_ID]._generalPlans = [];
    }
    state.weekPlan[SHARED_PLAN_ID]._generalPlans.push(newPlan);
    enforceSinglePlanPerTechInvariant();
    selectedGeneralPlanId = newPlan.id;
    savePlanificarOfflineSnapshot();

    const saved = await saveDB();
    if (saved === false) {
        notify('No se pudo guardar el plan duplicado.', 'err');
        return;
    }
    savePlanificarOfflineSnapshot();
    CM('plan-duplicate-mo');
    renderPlan();
    const assignedTech = canonicalTechId ? (state.technicians || []).find(t => String(t.id) === canonicalTechId) : null;
    notify(`Plan duplicado: "${newName}" con ${clonedStops.length} paradas${assignedTech ? ` asignado a ${assignedTech.nombre}` : ''}`);
}

function localDateKey(offset = 0) {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + offset);
    return date.toISOString().slice(0, 10);
}

function formatCalendarDate(value) {
    if (!value) return 'Sin fecha';
    const date = new Date(`${value}T12:00:00`);
    return Number.isNaN(date.getTime()) ? 'Sin fecha' : date.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });
}

function renderPlanCalendar() {
    const box = document.getElementById('plan-calendar');
    if (!box) return;
    const plan = getSelectedGeneralPlan();
    const stops = (plan?.stops || []).filter(stop => !stop.deletedAt);
    const today = localDateKey();
    if (!isTechnicianPlanView()) {
        if (!planCalendarExpanded) {
            box.classList.add('is-collapsed');
            const hasFilter = Boolean(selectedCalendarDate || box.dataset.unscheduledFilter === '1');
            const filterLabel = selectedCalendarDate ? formatCalendarDate(selectedCalendarDate) : (box.dataset.unscheduledFilter === '1' ? 'Sin fecha asignada' : '');
            box.innerHTML = `
                <div class="plan-calendar-collapsed-bar" style="display:flex;align-items:center;justify-content:space-between;width:100%;gap:10px;">
                    <div style="display:flex;align-items:center;gap:10px;cursor:pointer;" onclick="togglePlanCalendar(true)">
                        <span style="font-size:12px;font-weight:800;color:#18385c;">Agenda del plan</span>
                        ${hasFilter ? `<span class="badge by" style="font-size:10px;padding:3px 8px;">Filtrado: ${escapeHtml(filterLabel)}</span>` : '<span style="font-size:11px;color:#71879d;">(Todas las paradas visibles)</span>'}
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                        ${hasFilter ? `<button type="button" class="btn bsm bgh" onclick="clearPlanCalendarFilter()" style="font-size:10px;padding:4px 9px;">Mostrar todo</button>` : ''}
                        <button type="button" class="btn bsm bgh" onclick="togglePlanCalendar(true)" style="font-size:10px;padding:4px 9px;">Ver semana</button>
                    </div>
                </div>`;
            return;
        }
        box.classList.remove('is-collapsed');
        const mondayKey = getAdminPlannerMonday(today);
        const monday = new Date(`${mondayKey}T12:00:00`);
        const weekDates = Array.from({ length: 7 }, (_, index) => {
            const date = new Date(monday);
            date.setDate(monday.getDate() + index);
            return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        });
        const dayCards = weekDates.map(date => {
            const dayStops = stops.filter(stop => stop.scheduledDate === date);
            const summary = dayStops.reduce((totals, stop) => {
                const progress = getStopProgress(stop);
                totals.total += progress.total;
                totals.done += progress.done;
                totals.pending += progress.pending;
                return totals;
            }, { total: 0, done: 0, pending: 0 });
            const dateClass = date === today ? 'today' : (date < today ? 'past' : 'future');
            return `<button type="button" class="plan-calendar-item plan-calendar-dashboard-card ${dateClass} ${selectedCalendarDate === date ? 'active' : ''}" onclick="setPlanCalendarFilter('${date}')" aria-pressed="${selectedCalendarDate === date}">
                <span class="plan-calendar-date">${escapeHtml(formatCalendarDate(date))}</span>
                <strong>${dayStops.length} parada${dayStops.length === 1 ? '' : 's'}</strong>
                <div class="plan-calendar-detail-count"><b>${summary.total}</b><span>detalles</span></div>
                <div class="plan-calendar-status"><span class="done">${summary.done} resueltos</span><span class="pending">${summary.pending} pendientes</span></div>
            </button>`;
        }).join('');
        const unscheduledStops = stops.filter(stop => !stop.scheduledDate);
        const unscheduledDetails = unscheduledStops.reduce((sum, stop) => sum + getStopProgress(stop).total, 0);
        const range = `${formatCalendarDate(weekDates[0])} — ${formatCalendarDate(weekDates[6])}`;
        const unscheduledActive = box.dataset.unscheduledFilter === '1';
        box.innerHTML = `<div class="plan-calendar-head"><div><span class="section-chip">Agenda del plan</span><h2>Resumen semanal: ${escapeHtml(plan?.name || 'Plan')}</h2><small class="plan-calendar-week-range">${escapeHtml(range)}</small></div><div class="plan-calendar-head-actions"><span class="plan-calendar-total">${stops.length} paradas totales</span>${selectedCalendarDate || unscheduledActive ? `<button type="button" class="btn bsm bgh" onclick="clearPlanCalendarFilter()">Borrar filtro</button>` : '<span class="plan-calendar-help">Selecciona un día para filtrar.</span>'}<button type="button" class="btn bsm bgh" onclick="togglePlanCalendar(false)">Ocultar</button></div></div><div class="plan-calendar-grid plan-calendar-dashboard">${dayCards}</div>${unscheduledStops.length ? `<button type="button" class="plan-calendar-unscheduled ${unscheduledActive ? 'active' : ''}" onclick="setUnscheduledPlanFilter()"><strong>${unscheduledStops.length} paradas sin fecha</strong><span>${unscheduledDetails} detalles todavía por asignar a un día</span></button>` : ''}`;
        return;
    }
    const counts = new Map();
    stops.forEach(stop => counts.set(stop.scheduledDate || '', (counts.get(stop.scheduledDate || '') || 0) + 1));
    const dates = [...counts.keys()]
        .filter(date => !isTechnicianPlanView() || (!!date && date <= today))
        .sort((a, b) => String(a || '9999').localeCompare(String(b || '9999')));
    const title = isTechnicianPlanView() ? 'Mi calendario de trabajo' : `Calendario del plan: ${plan?.name || 'Plan'}`;
    const items = dates.map(date => {
        const dateClass = !date ? 'unscheduled' : (date < today ? 'past' : (date === today ? 'today' : 'future'));
        return `<button type="button" class="plan-calendar-item ${dateClass} ${selectedCalendarDate === date ? 'active' : ''}" onclick="setPlanCalendarFilter('${escapeAttr(date)}')">
            <span class="plan-calendar-date">${escapeHtml(formatCalendarDate(date))}</span>
            <strong>${counts.get(date)} parada${counts.get(date) === 1 ? '' : 's'}</strong>
            <small>${date === today ? 'Trabajo de hoy' : (date && date < today ? 'Pendientes anteriores' : 'Dentro de este plan')}</small>
        </button>`;
    }).join('');
    box.innerHTML = `<div class="plan-calendar-head"><div><span class="section-chip">Agenda del plan</span><h2>${title}</h2></div>${isTechnicianPlanView() ? '<span class="badge bg2">Hoy y pendientes</span>' : '<span class="plan-calendar-help">Asigna una fecha distinta a cada parada del plan.</span>'}</div><div class="plan-calendar-grid">${items || '<div class="plan-empty">Este plan todavía no tiene paradas.</div>'}</div>`;
}

function togglePlanCalendar(expanded) {
    planCalendarExpanded = expanded !== false;
    renderPlanCalendar();
}

function setPlanCalendarFilter(value) {
    const box = document.getElementById('plan-calendar');
    if (box) box.dataset.unscheduledFilter = '0';
    selectedCalendarDate = selectedCalendarDate === value ? '' : value;
    activePlanCardIndex = 0;
    renderPlanCalendar();
    renderPlanDays();
}

function clearPlanCalendarFilter() {
    selectedCalendarDate = '';
    const box = document.getElementById('plan-calendar');
    if (box) box.dataset.unscheduledFilter = '0';
    activePlanCardIndex = 0;
    renderPlanCalendar();
    renderPlanDays();
}

function setUnscheduledPlanFilter() {
    selectedCalendarDate = '';
    const box = document.getElementById('plan-calendar');
    if (box) box.dataset.unscheduledFilter = '1';
    activePlanCardIndex = 0;
    renderPlanCalendar();
    renderPlanDays();
}

function getAdminPlannerMonday(value = localDateKey()) {
    const date = new Date(`${value}T12:00:00`);
    const offset = (date.getDay() + 6) % 7;
    date.setDate(date.getDate() - offset);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getAdminPlannerWeekDates() {
    const monday = new Date(`${adminPlannerWeekStart || getAdminPlannerMonday()}T12:00:00`);
    return Array.from({ length: 7 }, (_, index) => {
        const date = new Date(monday);
        date.setDate(monday.getDate() + index);
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    });
}

function openAdminWeekPlanner() {
    if (!canManagePlanStops()) return notify('Solo Administrador o Soporte puede organizar el plan por semana', 'err');
    adminPlannerWeekStart = getAdminPlannerMonday(selectedCalendarDate || localDateKey());
    renderAdminWeekPlanner();
    document.body.classList.add('plan-week-planner-open');
    OM('plan-week-planner-mo');
    setTimeout(() => {
        initAdminWeekRouteMap();
        renderAdminWeekRouteMap();
    }, 120);
}

function closeAdminWeekPlanner() {
    CM('plan-week-planner-mo');
    document.body.classList.remove('plan-week-planner-open');
}

function shiftAdminPlannerWeek(offset) {
    const monday = new Date(`${adminPlannerWeekStart || getAdminPlannerMonday()}T12:00:00`);
    monday.setDate(monday.getDate() + (Number(offset) || 0) * 7);
    adminPlannerWeekStart = getAdminPlannerMonday(`${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`);
    renderAdminWeekPlanner();
}

function renderAdminWeekPlanner() {
    const board = document.getElementById('plan-week-board');
    if (!board) return;
    const plan = getSelectedGeneralPlan();
    const stops = (plan?.stops || []).filter(stop => !stop.deletedAt);
    const dates = getAdminPlannerWeekDates();
    const dayNamesShort = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

    const renderCard = (stop, instanceKey) => {
        const details = getStopDetails(stop);
        const progress = getStopProgress(stop);
        const detailPanelId = `plan-week-details-${instanceKey}`;
        const detailRows = details.map(detail => {
            const resolved = detail.status === 'completada' || detail.status === 'no_realizado';
            return `<div class="plan-week-detail ${resolved ? 'resolved' : ''}"><span>${escapeHtml(detail.title || 'Detalle')}</span><b>${resolved ? 'Resuelto' : 'Pendiente'}</b></div>`;
        }).join('') || '<div class="plan-week-empty-detail">Esta parada no tiene detalles.</div>';

        const quickMoveOptions = [
            '<option value="" disabled selected>Mover a día...</option>',
            '<option value="">Sin fecha (disponibles)</option>',
            ...dates.map((d, idx) => `<option value="${d}" ${stop.scheduledDate === d ? 'disabled' : ''}>${dayNamesShort[idx]} · ${formatCalendarDate(d)}</option>`)
        ].join('');

        return `<article class="plan-week-stop" draggable="true" ondragstart="startAdminWeekDrag(event,'${escapeAttr(stop.id)}')" ondragover="allowAdminWeekCardDrop(event)" ondragleave="event.currentTarget.classList.remove('drop-after')" ondrop="dropAdminWeekStopOnCard(event,'${escapeAttr(stop.scheduledDate || '')}','${escapeAttr(stop.id)}')">
        <strong>${escapeHtml(stop.name || 'Parada')}</strong>
        <small>${escapeHtml(stop.type === 'manual' ? 'Punto manual' : (stop.type === 'node' ? 'Nodo' : 'Antena'))}</small>
        <div class="plan-week-progress"><span>${progress.total} detalles</span><span class="resolved">${progress.done} resueltos</span><span>${progress.pending} pendientes</span></div>
        <div class="plan-week-quick-move-wrap">
            <select class="plan-week-quick-move" onchange="moveAdminWeekStopToDay('${escapeAttr(stop.id)}', this.value)" onclick="event.stopPropagation()">
                ${quickMoveOptions}
            </select>
        </div>
        <button class="plan-week-details-toggle" type="button" onclick="toggleAdminWeekStopDetails(event,'${detailPanelId}')">Ver detalles</button>
        <div id="${detailPanelId}" class="plan-week-details" hidden>${detailRows}</div>
    </article>`;
    };

    const columns = [{ date: '', label: 'Paradas disponibles', source: true }, ...dates.map(date => ({ date, label: formatCalendarDate(date), source: false }))];
    board.innerHTML = columns.map((column, columnIndex) => {
        const columnStops = column.source
            ? stops.filter(stop => !dates.includes(stop.scheduledDate))
            : stops.filter(stop => stop.scheduledDate === column.date);
        const dropEvents = `ondragover="allowAdminWeekDrop(event)" ondrop="dropAdminWeekStop(event,'${column.date}')"`;
        const feasibility = column.source ? null : calculateDayRouteFeasibility(columnStops);
        const workloadBadge = feasibility && columnStops.length > 0
            ? `<span class="plan-week-workload-badge" title="Jornada estimada: traslado + servicio">~${feasibility.workdayFormatted}</span>`
            : '';

        return `<section class="plan-week-column ${column.source ? 'plan-week-source' : ''}" ${dropEvents}>
            <header onclick="${column.source ? '' : `setAdminWeekMapScope('${column.date}')`}" style="${column.source ? '' : 'cursor:pointer'}" title="${column.source ? '' : 'Clic para enfocar ruta en el mapa'}">
                <span>${escapeHtml(column.label)}</span>
                <div class="plan-week-column-header-info">
                    ${workloadBadge}
                    <b>${columnStops.length}</b>
                </div>
            </header>
            <div class="plan-week-dropzone">${columnStops.map((stop, index) => renderCard(stop, `${columnIndex}-${index}`)).join('') || `<div class="plan-week-empty">${column.source ? 'No hay paradas disponibles' : 'Suelta una parada aquí'}</div>`}</div>
        </section>`;
    }).join('');

    const range = document.getElementById('plan-week-range');
    if (range) range.textContent = `${formatCalendarDate(dates[0])} — ${formatCalendarDate(dates[6])}`;
    const sub = document.getElementById('plan-week-planner-sub');
    if (sub) sub.textContent = `${plan?.name || 'Plan general'} · ${stops.length} paradas`;
    renderAdminWeekMapOptions(dates, stops);
    if (adminWeekRouteMap) renderAdminWeekRouteMap();
    setupWeekBoardWheelScroll();
}

function scrollWeekBoard(offset) {
    const board = document.getElementById('plan-week-board');
    if (board) {
        board.scrollBy({ left: offset, behavior: 'smooth' });
    }
}

function setupWeekBoardWheelScroll() {
    const board = document.getElementById('plan-week-board');
    if (!board || board.dataset.wheelListenerAttached) return;
    board.dataset.wheelListenerAttached = 'true';

    board.addEventListener('wheel', (e) => {
        // Si el cursor está sobre una zona de tarjetas que tiene scroll vertical interno, permitirlo
        const dropzone = e.target.closest('.plan-week-dropzone');
        if (dropzone && dropzone.scrollHeight > dropzone.clientHeight + 4) {
            const atTop = dropzone.scrollTop <= 1 && e.deltaY < 0;
            const atBottom = dropzone.scrollTop + dropzone.clientHeight >= dropzone.scrollHeight - 2 && e.deltaY > 0;
            if (!atTop && !atBottom) {
                return; // Scroll vertical natural dentro de la columna
            }
        }

        // De lo contrario, traducir inmediatamente el scroll de la rueda en desplazamiento horizontal fluido
        if (e.deltaY !== 0 || e.deltaX !== 0) {
            e.preventDefault();
            const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
            board.scrollBy({
                left: delta * 1.6,
                behavior: 'auto'
            });
        }
    }, { passive: false });
}

async function moveAdminWeekStopToDay(stopId, targetDate) {
    const plan = getSelectedGeneralPlan();
    if (!plan) return;
    const stop = (plan.stops || []).find(s => s.id === stopId && !s.deletedAt);
    if (!stop) return;
    const saved = typeof savePlanStopSchedule === 'function'
        ? await savePlanStopSchedule(plan.id, stop.id, targetDate || '')
        : false;
    if (!saved) return;
    renderAdminWeekPlanner();
    renderPlan();
    notify(targetDate ? `Parada asignada al ${formatCalendarDate(targetDate)}` : 'Parada desasignada a disponibles');
}

function renderAdminWeekMapOptions(dates = getAdminPlannerWeekDates(), stops = visibleStops(getSelectedGeneralPlan()?.stops)) {
    const calendar = document.getElementById('plan-week-map-scope');
    if (!calendar) return;
    if (adminWeekMapScope !== 'general' && !dates.includes(adminWeekMapScope)) adminWeekMapScope = 'general';
    const assigned = stops.filter(stop => dates.includes(stop.scheduledDate)).length;
    const dayNames = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
    const general = `<button type="button" class="plan-week-map-general ${adminWeekMapScope === 'general' ? 'active' : ''}" onclick="setAdminWeekMapScope('general')"><span>Semana</span><strong>${assigned}</strong><small>paradas</small></button>`;
    const days = dates.map((date, index) => {
        const dayNumber = new Date(`${date}T12:00:00`).getDate();
        const count = stops.filter(stop => stop.scheduledDate === date).length;
        return `<button type="button" class="plan-week-map-day ${adminWeekMapScope === date ? 'active' : ''}" onclick="setAdminWeekMapScope('${escapeAttr(date)}')" aria-label="${escapeAttr(formatCalendarDate(date))}, ${count} paradas"><span>${dayNames[index]}</span><strong>${dayNumber}</strong><small>${count}</small></button>`;
    }).join('');
    calendar.innerHTML = `${general}<div class="plan-week-map-days">${days}</div>`;
}

function setAdminWeekMapScope(value) {
    adminWeekMapScope = value || 'general';
    renderAdminWeekMapOptions();
    renderAdminWeekRouteMap();
}

function initAdminWeekRouteMap() {
    const element = document.getElementById('plan-week-route-map');
    if (!element || typeof L === 'undefined') return;
    if (!adminWeekRouteMap) {
        adminWeekRouteMap = L.map(element, { scrollWheelZoom: true }).setView([17.55, -99.50], 8);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap',
            maxZoom: 19
        }).addTo(adminWeekRouteMap);
    }
    setTimeout(() => adminWeekRouteMap?.invalidateSize(), 80);
}

function getAdminWeekMapStops() {
    const dates = getAdminPlannerWeekDates();
    const stops = visibleStops(getSelectedGeneralPlan()?.stops)
        .map((stop, index) => ({ ...stop, _planIndex: index, lat: safeFloat(stop.lat), lng: safeFloat(stop.lng) }))
        .filter(stop => !isNaN(stop.lat) && !isNaN(stop.lng));
    const selected = adminWeekMapScope === 'general'
        ? stops.filter(stop => dates.includes(stop.scheduledDate)).sort((a, b) => String(a.scheduledDate).localeCompare(String(b.scheduledDate)) || a._planIndex - b._planIndex)
        : stops.filter(stop => stop.scheduledDate === adminWeekMapScope);
    return selected.map((stop, index) => ({ ...stop, order: index + 1 }));
}

async function renderAdminWeekRouteMap() {
    initAdminWeekRouteMap();
    if (!adminWeekRouteMap) return;
    const renderId = ++adminWeekRouteRenderId;
    if (adminWeekRouteLayer) adminWeekRouteMap.removeLayer(adminWeekRouteLayer);
    adminWeekRouteLayer = L.layerGroup().addTo(adminWeekRouteMap);
    const rawStops = getAdminWeekMapStops();
    const stops = ensureRoutePointsStartAtWiFiMex(rawStops).map((s, idx) => ({ ...s, order: idx + 1 }));
    const info = document.getElementById('plan-week-map-info');
    const label = adminWeekMapScope === 'general' ? 'General de la semana' : formatCalendarDate(adminWeekMapScope);
    if (info) info.textContent = `${label} · ${rawStops.length} parada${rawStops.length === 1 ? '' : 's'}`;
    if (!stops.length) {
        adminWeekRouteMap.setView([17.55, -99.50], 8);
        return;
    }
    const latLngs = stops.map(stop => [stop.lat, stop.lng]);
    if (latLngs.length > 1) {
        L.polyline(latLngs, { color: '#fff', weight: 8, opacity: .96, interactive: false }).addTo(adminWeekRouteLayer);
        L.polyline(latLngs, { color: '#f59e0b', weight: 4, opacity: .95, dashArray: '8 6', interactive: false }).addTo(adminWeekRouteLayer);
    }
    stops.forEach(stop => {
        const progress = getStopProgress(stop);
        const stopLabel = getPlanMapStopDisplayName(stop);
        const marker = L.marker([stop.lat, stop.lng], {
            icon: makePlanStopMarkerIcon(stop, stop.order)
        }).addTo(adminWeekRouteLayer);
        marker.bindTooltip(`${stop.isOrigin ? 'Base · ' : `${stop.order}. `}${escapeHtml(stopLabel)}`, { direction: 'top', offset: [0, -14] });
        marker.bindPopup(`<div style="min-width:190px"><strong>${stop.isOrigin ? 'Base · ' : `${stop.order}. `}${escapeHtml(stopLabel)}</strong><div class="map-detail-stats"><strong>${progress.total}<small>detalles</small></strong><span class="pending">${progress.pending} pendientes</span><span class="resolved">${progress.done} resueltos</span></div></div>`);
    });
    adminWeekRouteMap.fitBounds(latLngs, { padding: [28, 28], maxZoom: 15 });
    setTimeout(() => adminWeekRouteMap?.invalidateSize(), 80);
    if (stops.length < 2) return;
    try {
        const route = await fetchRoadRouteChunked(stops, 24);
        if (renderId !== adminWeekRouteRenderId || !adminWeekRouteLayer) return;
        adminWeekRouteLayer.eachLayer(layer => {
            if (layer instanceof L.Polyline && !(layer instanceof L.Polygon)) adminWeekRouteLayer.removeLayer(layer);
        });
        L.geoJSON(route.geometry, { style: { color: '#fff', weight: 9, opacity: .98, interactive: false } }).addTo(adminWeekRouteLayer);
        L.geoJSON(route.geometry, { style: { color: '#0b63ce', weight: 5, opacity: .97, interactive: false } }).addTo(adminWeekRouteLayer);
        if (info) info.textContent = `${label} · ${stops.length} paradas · ${(Number(route.distance || 0) / 1000).toFixed(1)} km`;
    } catch (error) {
        if (renderId === adminWeekRouteRenderId && info) info.textContent = `${label} · ruta directa · ${stops.length} paradas`;
    }
}

function startAdminWeekDrag(event, stopId) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', stopId);
    event.currentTarget.classList.add('dragging');
    event.currentTarget.addEventListener('dragend', () => event.currentTarget.classList.remove('dragging'), { once: true });
}

function toggleAdminWeekStopDetails(event, panelId) {
    event.preventDefault();
    event.stopPropagation();
    const panel = document.getElementById(panelId);
    if (!panel) return;
    panel.hidden = !panel.hidden;
    event.currentTarget.textContent = panel.hidden ? 'Ver detalles' : 'Ocultar detalles';
}

function allowAdminWeekDrop(event) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
}

function allowAdminWeekCardDrop(event) {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    const card = event.currentTarget;
    card.classList.toggle('drop-after', event.clientY > card.getBoundingClientRect().top + card.offsetHeight / 2);
}

function dropAdminWeekStop(event, date) {
    event.preventDefault();
    event.stopPropagation();
    const stopId = event.dataTransfer.getData('text/plain');
    if (stopId) moveStopToWeekPosition(stopId, date);
}

function dropAdminWeekStopOnCard(event, date, targetId) {
    event.preventDefault();
    event.stopPropagation();
    const stopId = event.dataTransfer.getData('text/plain');
    const after = event.clientY > event.currentTarget.getBoundingClientRect().top + event.currentTarget.offsetHeight / 2;
    event.currentTarget.classList.remove('drop-after');
    if (stopId && stopId !== targetId) moveStopToWeekPosition(stopId, date, targetId, after);
}

async function moveStopToWeekPosition(stopId, date, targetId = '', after = true) {
    const plan = getSelectedGeneralPlan();
    const ref = plan?.stops;
    if (!Array.isArray(ref)) return;
    const sourceIndex = ref.findIndex(stop => stop.id === stopId && !stop.deletedAt);
    if (sourceIndex < 0) return;
    const [stop] = ref.splice(sourceIndex, 1);
    stop.scheduledDate = date || '';
    stop.updatedAt = new Date().toISOString();
    let insertAt = ref.length;
    if (targetId) {
        const targetIndex = ref.findIndex(item => item.id === targetId);
        if (targetIndex >= 0) insertAt = targetIndex + (after ? 1 : 0);
    }
    ref.splice(insertAt, 0, stop);
    const saved = typeof savePlanStopSchedule === 'function'
        ? await savePlanStopSchedule(plan.id, stop.id, date || '', insertAt)
        : false;
    if (!saved) return;
    renderPlan();
    renderAdminWeekPlanner();
    notify(date ? `Parada movida a ${formatCalendarDate(date)}` : 'Parada devuelta a disponibles');
}

async function assignStopCalendarDate(stopId, value) {
    if (isPlanReadOnly()) return;
    const plan = getSelectedGeneralPlan();
    const stop = (plan?.stops || []).find(item => item.id === stopId);
    if (!stop) return;
    const saved = typeof savePlanStopSchedule === 'function'
        ? await savePlanStopSchedule(plan.id, stop.id, value || '')
        : false;
    if (!saved) return notify('No se pudo guardar el día de la parada.', 'err');
    renderPlan();
    notify(value ? `Parada asignada a ${formatCalendarDate(value)}` : 'Parada sin fecha');
}

function getIncompleteReason(message) {
    return new Promise(resolve => {
        let modal = document.getElementById('tech-incomplete-reason-mo');
        if (!modal) {
            document.body.insertAdjacentHTML('beforeend', `<div class="mo tech-incomplete-reason-mo" id="tech-incomplete-reason-mo"><div class="md tech-incomplete-reason-card"><div class="tech-incomplete-icon">!</div><h2>¿Por qué no se terminó?</h2><p id="tech-incomplete-reason-copy"></p><textarea id="tech-incomplete-reason-input" maxlength="500" rows="4" placeholder="Describe brevemente qué pasó..."></textarea><small id="tech-incomplete-reason-error"></small><div class="tech-incomplete-actions"><button type="button" class="btn bgh" id="tech-incomplete-cancel">Cancelar</button><button type="button" class="btn ba" id="tech-incomplete-save">Guardar reporte</button></div></div></div>`);
            modal = document.getElementById('tech-incomplete-reason-mo');
        }
        const input = document.getElementById('tech-incomplete-reason-input');
        const error = document.getElementById('tech-incomplete-reason-error');
        document.getElementById('tech-incomplete-reason-copy').textContent = message;
        input.value = '';
        error.textContent = '';
        const finish = value => { CM('tech-incomplete-reason-mo'); resolve(value); };
        document.getElementById('tech-incomplete-cancel').onclick = () => finish(null);
        document.getElementById('tech-incomplete-save').onclick = () => {
            const clean = input.value.trim().replace(/\s+/g, ' ').slice(0, 500);
            if (!clean) { error.textContent = 'Escribe qué pasó para continuar.'; input.focus(); return; }
            finish(clean);
        };
        OM('tech-incomplete-reason-mo');
        setTimeout(() => input.focus(), 80);
    });
}

async function reportPlanDetailIncomplete(detailId, stopId) {
    if (!isTechnicianPlanView()) return;
    const reason = await getIncompleteReason('¿Por qué motivo no se pudo terminar este trabajo?:');
    if (!reason) return;
    const ok = await askConfirmation({
        title: 'No se pudo realizar',
        message: '¿Confirmas marcar este trabajo como no realizado el día de hoy?',
        confirmText: 'Confirmar no realizado',
        cancelText: 'Cancelar',
        tone: 'danger'
    });
    if (!ok) return;
    let detail = (state.workOrders || []).find(item => item.id === detailId && !item.deletedAt);
    if (!detail && window._currentTechnicianCompletionDetail && window._currentTechnicianCompletionDetail.id === detailId) {
        detail = window._currentTechnicianCompletionDetail;
    }
    if (!detail && typeof getGlobalWorkOrdersCache === 'function') {
        detail = getGlobalWorkOrdersCache()[detailId] || null;
    }
    if (!detail && typeof findOrFetchWorkOrder === 'function') {
        detail = await findOrFetchWorkOrder(detailId);
    }
    if (!detail) {
        const allStops = getPlanStopsForView('general');
        for (const s of allStops) {
            const found = (s.details || []).find(d => d.id === detailId);
            if (found) { detail = found; break; }
        }
    }
    if (!detail) return notify('No se encontró el detalle.', 'err');
    const allPlanStops = typeof getPlanMapStops === 'function' ? getPlanMapStops() : getPlanStopsForView('general');
    const stop = (stopId ? allPlanStops.find(item => item.id === stopId) : null)
        || allPlanStops.find(item => (item.detailIds || []).includes(detail.id))
        || null;
    const activePlan = typeof getSelectedGeneralPlan === 'function' ? getSelectedGeneralPlan() : null;
    const now = new Date().toISOString();
    const actor = getCurrentUser();
    const attempt = { type: 'detalle', reason, at: now, stopId: stop?.id || stopId || '', planId: activePlan?.id || '', byId: actor.id || '', byName: actor.name || actor.username || '' };
    // Se considera atendido en estadisticas, registrado formalmente en detalles fisicos
    // y disponible para envio de reporte por WhatsApp.
    detail.status = 'no_realizado';
    detail.detailKind = detail.detailKind === 'residential' ? 'residential' : 'physical';
    detail.completedAt = now;
    detail.updatedAt = now;
    detail.technicianReport = { ...(detail.technicianReport || {}), result: 'no_realizado', reason, stopId: stop?.id || stopId || '', planId: activePlan?.id || '', completedAt: now, completedBy: actor.id || '', completedByName: actor.name || actor.username || '' };
    detail.incompleteHistory = [...(detail.incompleteHistory || []), attempt];
    setUpdatedAudit(detail, 'reportó detalle no terminado');
    if (typeof prepareTechnicianSummaryFile === 'function') {
        prepareTechnicianSummaryFile({ ...detail, technicianReport: { ...(detail.technicianReport || {}) } }).catch(() => { });
    }
    if (stop) {
        try { syncStopCompletion(stop); } catch (syncErr) { console.warn('syncStopCompletion failed:', syncErr); }
        stop.updatedAt = now;
    }
    savePlanificarOfflineSnapshot();
    let saved = false;
    try {
        saved = await saveDB();
    } catch (saveErr) {
        console.warn('saveDB error:', saveErr);
    }
    if (saved === false) return;
    window._currentTechnicianCompletionDetail = detail;
    window._lastReportedDetail = detail;
    try { renderPlan(); } catch (renderErr) { console.warn('renderPlan after incomplete failed:', renderErr); }
    openTechnicianCompletionSummary(detail);
}

async function reportWholeStopIncomplete(stopId) {
    if (!isTechnicianPlanView()) return;
    const reason = await getIncompleteReason('¿Por qué motivo no se pudo terminar esta parada?:');
    if (!reason) return;
    const ok = await askConfirmation({
        title: 'Posponer parada completa',
        message: '¿Confirmas pasar esta parada completa para el día de mañana?',
        confirmText: 'Pasar para mañana',
        cancelText: 'Cancelar',
        tone: 'warning'
    });
    if (!ok) return;
    const stop = getPlanStops('general').find(item => item.id === stopId && !item.deletedAt);
    if (!stop) return;
    const now = new Date().toISOString();
    const actor = getCurrentUser();
    const attempt = { type: 'parada', reason, at: now, byId: actor.id || '', byName: actor.name || actor.username || '' };
    stop.incompleteHistory = [...(stop.incompleteHistory || []), attempt];
    stop.lastIncompleteReason = reason;
    stop.scheduledDate = localDateKey(1);
    stop.siteStatus = 'pendiente';
    stop.updatedAt = now;
    getStopDetails(stop).filter(detail => !['completada', 'no_realizado'].includes(detail.status || '')).forEach(detail => {
        detail.incompleteHistory = [...(detail.incompleteHistory || []), attempt];
        detail.updatedAt = now;
    });
    let saved = false;
    try {
        saved = await saveDB();
    } catch (saveErr) {
        console.warn('saveDB error:', saveErr);
    }
    if (saved === false) return;
    renderPlan();
    notify('La parada completa se pasó para el día de mañana.', 'ok');
}

async function assignGeneralPlanDate(value) {
    if (isPlanReadOnly()) return;
    const plan = getSelectedGeneralPlan();
    if (!plan) return;
    plan.scheduledDate = value || '';
    plan.updatedAt = new Date().toISOString();
    const saved = await saveDB();
    if (!saved) return notify('No se pudo guardar la fecha.', 'err');
    renderPlan();
    notify(value ? `Plan programado para ${formatCalendarDate(value)}` : 'Fecha retirada del plan');
}

function requestPlanAssignmentConfirmation({ plan, tech, occupiedPlan = null, unassign = false }) {
    if (pendingPlanAssignmentResolver) pendingPlanAssignmentResolver(false);
    const title = document.getElementById('plan-assignment-title');
    const message = document.getElementById('plan-assignment-message');
    const planName = document.getElementById('plan-assignment-plan');
    const techName = document.getElementById('plan-assignment-tech');
    const warning = document.getElementById('plan-assignment-warning');
    const confirm = document.getElementById('plan-assignment-confirm')?.querySelector('span:last-child');
    const techDisplayName = tech?.nombre || tech?.usuario || 'este técnico';
    const currentPlanName = plan?.name || 'Plan general';
    const occupiedPlanName = occupiedPlan?.name || 'otro plan';

    if (title) {
        title.textContent = unassign
            ? 'Dejar plan sin técnico'
            : (occupiedPlan ? 'Técnico ya asignado a otro plan' : 'Asignar técnico a la ruta');
    }
    if (message) {
        message.textContent = unassign
            ? 'La ruta volverá al plan general compartido.'
            : (occupiedPlan
                ? `El técnico ${techDisplayName} ya tiene asignado el plan “${occupiedPlanName}”. ¿Deseas pasarlo al plan “${currentPlanName}”?`
                : 'El técnico podrá consultar y trabajar esta ruta desde su agenda.');
    }
    if (planName) planName.textContent = currentPlanName;
    if (techName) techName.textContent = unassign ? 'Sin técnico asignado' : techDisplayName;
    if (warning) {
        warning.hidden = !occupiedPlan;
        warning.textContent = occupiedPlan
            ? `Actualmente tiene asignado el plan “${occupiedPlanName}”. Si confirmas, dejará “${occupiedPlanName}” y pasará al plan “${currentPlanName}”.`
            : '';
    }
    if (confirm) confirm.textContent = unassign ? 'Quitar asignación' : (occupiedPlan ? 'Sí, pasar a este plan' : 'Confirmar asignación');
    OM('plan-assignment-mo');
    return new Promise(resolve => { pendingPlanAssignmentResolver = resolve; });
}

function resolvePlanAssignment(confirmed) {
    CM('plan-assignment-mo');
    const resolve = pendingPlanAssignmentResolver;
    pendingPlanAssignmentResolver = null;
    if (resolve) resolve(!!confirmed);
}

async function assignGeneralPlanToTech(techId) {
    if (techId === '__team__') {
        openTeamAssignmentModal();
        return;
    }
    const plan = getSelectedGeneralPlan();
    if (!plan) return;
    const targetTechId = (!techId || techId === '__unassign__') ? '' : String(techId);
    const currentAssignedIds = getGeneralPlanAssignedTechs(plan).map(t => String(t.id));
    if (targetTechId && currentAssignedIds.length === 1 && currentAssignedIds[0] === targetTechId) return;
    if (!targetTechId && currentAssignedIds.length === 0) return;
    const targetTech = targetTechId ? (state.technicians || []).find(item => !item.deletedAt && (String(item.id) === targetTechId || String(item.userId || '') === targetTechId)) : null;
    const occupied = targetTechId ? getGeneralPlanAssignedToTech(targetTechId, plan.id) : null;
    const confirmed = await requestPlanAssignmentConfirmation({ plan, tech: targetTech, occupiedPlan: occupied, unassign: !targetTechId });
    if (!confirmed) {
        renderGeneralPlanAssigneeSelect();
        return;
    }
    if (targetTechId) {
        const canonicalId = String(targetTech?.id || targetTechId);
        unassignTechFromOtherPlans(canonicalId, plan.id);
        const freshIds = getPlanRawAssignedTechIds(plan);
        const nextIds = freshIds.includes(canonicalId) ? freshIds : [...freshIds, canonicalId];
        syncPlanAssignedMetadata(plan, nextIds);
    } else {
        syncPlanAssignedMetadata(plan, []);
    }
    savePlanificarOfflineSnapshot();
    const saved = await saveDB();
    if (!saved) {
        notify('No se pudo guardar la asignación del plan en D1.', 'err');
        return;
    }
    savePlanificarOfflineSnapshot();
    renderPlan();
    const tech = getGeneralPlanAssignedTech(plan);
    notify(tech ? `Plan asignado a ${tech.nombre}` : 'Plan sin técnico asignado');
}

function renderPlanTechTargetSelect(selected = selectedTechId) {
    const sel = document.getElementById('stop-tech-target');
    if (!sel) return;
    const techs = (state.technicians || []).filter(t => !t.deletedAt && t.estado !== 'inactivo');
    sel.innerHTML = [`<option value="${SHARED_PLAN_ID}">Plan general compartido</option>`]
        .concat(techs.map(t => `<option value="${escapeAttr(t.id)}">${escapeHtml(t.nombre)}</option>`)).join('');
    sel.value = selected || SHARED_PLAN_ID;
}

function getStopCurrentPosition(stop) {
    const eq = stop?.equipmentId ? (state.equipment || []).find(e => e.id === stop.equipmentId && !e.deletedAt) : null;
    const node = stop?.nodeId ? (state.nodes || []).find(n => n.id === stop.nodeId && !n.deletedAt) : null;
    return {
        lat: safeFloat(eq?.lat ?? node?.lat ?? stop?.lat),
        lng: safeFloat(eq?.lng ?? node?.lng ?? stop?.lng)
    };
}

function renderPlanDetailMeta(detail) {
    const rows = [];
    if (detail.desc) rows.push(`<small>${escapeHtml(detail.desc)}</small>`);
    rows.push(renderDetailLocation(detail.detailLocation));
    return rows.join('');
}

function renderPlanDetailsGrouped(details, stop, day, mode = 'all') {
    const list = Array.isArray(details) ? details : [];
    const pending = list.filter(detail => isDetailPendingInStop(detail, stop));
    const completed = list.filter(detail => isDetailCompletedInStop(detail, stop));
    const pendingHtml = pending.map(detail => renderPlanDetailRow(detail, stop, day)).join('');
    const completedHtml = completed.map(detail => renderPlanDetailRow(detail, stop, day, true)).join('');
    if (mode === 'pending') return `<div class="plan-detail-group"><strong>Pendientes</strong>${pendingHtml || '<div class="plan-empty compact">No hay detalles pendientes.</div>'}</div>`;
    if (mode === 'completed') return `<div class="plan-detail-group completed"><strong>Completados</strong>${completedHtml || '<div class="plan-empty compact">No hay detalles completados.</div>'}</div>`;
    return `<div class="plan-detail-group"><strong>Pendientes</strong>${pendingHtml || '<div class="plan-empty compact">No hay detalles pendientes.</div>'}</div>${completed.length ? `<div class="plan-detail-group completed"><strong>Completados</strong>${completedHtml}</div>` : ''}`;
}

function renderPlanDetailRow(detail, stop, day, historical = false) {
    const done = detail.status === 'completada';
    const noDone = detail.status === 'no_realizado';
    const noDoneBadgeLabel = noDone ? formatNoRealizadoBadgeLabel(detail) : '';
    const noDoneReason = noDone ? String(detail.technicianReport?.reason || '').trim() : '';
    const reattendableNoDone = noDone && isDetailPendingInStop(detail, stop);
    const category = getPlanDetailCategory(detail);
    const technicianDetailText = getWorkOrderRequestedText(detail, 'Sin detalle registrado');
    const technicianDescription = '';
    const hasClient = !!(detail.clientName && String(detail.clientName).trim());
    const visibleClientName = hasClient ? detail.clientName.trim() : '';
    const technicianLocation = detail.detailLocation
        || detail.technicianReport?.location
        || ((!isNaN(safeFloat(detail.lat)) && !isNaN(safeFloat(detail.lng))) ? `${detail.lat}, ${detail.lng}` : '');
    const rawPhoneStr = String(detail.clientPhone || detail.phone || detail.technicianReport?.phone || '').trim();
    const rawPhone = rawPhoneStr.replace(/\D/g, '');
    const hasValidPhone = rawPhone.length >= 7 && !/^0+$/.test(rawPhone);
    const whatsappPhone = rawPhone.length === 10 ? `52${rawPhone}` : rawPhone;
    const clientPhoneHtml = (rawPhoneStr && rawPhoneStr !== '0000000000')
        ? `<div class="detail-client-phone-line"><b>Teléfono:</b> ${hasValidPhone ? `<a href="tel:${escapeAttr(rawPhone)}">${escapeHtml(rawPhoneStr)}</a>` : `<span>${escapeHtml(rawPhoneStr)}</span>`}</div>`
        : '';
    const phoneCallBtn = (isTechnicianPlanView() && hasValidPhone)
        ? `<a href="tel:${escapeAttr(rawPhone)}" class="tech-call-btn" title="Llamar al cliente"><svg class="tech-btn-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg> Llamar</a>`
        : '';
    const whatsappBtn = (isTechnicianPlanView() && hasValidPhone)
        ? `<a href="https://wa.me/${escapeAttr(whatsappPhone)}" class="tech-whatsapp-btn" target="_blank" rel="noopener" title="Escribir por WhatsApp"><svg class="tech-btn-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.8a8.5 8.5 0 0 1-12.6 7.4L3 20l.9-4.7a8.5 8.5 0 1 1 16.6-3.5Z"/><path d="M8.3 8.2c.2-.5.5-.5.8-.5h.5c.2 0 .4.1.5.4l.7 1.6c.1.2.1.4-.1.6l-.5.6c-.2.2-.2.4 0 .6.5.8 1.2 1.4 2 1.8.2.1.4.1.6-.1l.7-.8c.2-.2.4-.2.6-.1l1.5.7c.2.1.4.3.4.5 0 .4-.2 1-.6 1.3-.4.4-1.1.7-1.9.5-1-.2-2.2-.8-3.4-1.8-1-.9-1.7-2-1.9-2.9-.2-1 .1-1.8.5-2.4Z"/></svg> WhatsApp</a>`
        : '';
    const contactActions = phoneCallBtn || whatsappBtn ? `<div class="tech-contact-actions">${phoneCallBtn}${whatsappBtn}</div>` : '';
    const technicianActions = isTechnicianPlanView()
        ? (done
            ? `${contactActions}<button type="button" class="btn bsm tech-detail-edit" onclick="openTechnicianCompletionForm('${escapeAttr(detail.id)}')">Editar</button>`
            : (noDone && !reattendableNoDone
                ? `${contactActions}<button type="button" class="btn bsm bg2 tech-detail-finish tech-detail-finish-later" onclick="openTechnicianCompletionForm('${escapeAttr(detail.id)}')">Terminar</button>`
                : `${contactActions}<button type="button" class="btn bsm bg2 tech-detail-finish" onclick="openTechnicianCompletionForm('${escapeAttr(detail.id)}')">Terminar</button><button type="button" class="btn bsm ba tech-detail-incomplete" onclick="reportPlanDetailIncomplete('${escapeAttr(detail.id)}','${escapeAttr(stop.id)}')">No realizado</button>`))
        : '';
    const nonRealBadge = (!isTechnicianPlanView() && (typeof isInformationalNonDetailCategory === 'function' ? isInformationalNonDetailCategory(category) : category === 'antena_inalambrica_proposito'))
        ? '<span class="badge plan-nonreal-badge" title="Registro informativo: no cuenta en métricas ni prioridad">No cuenta</span>'
        : '';
    const statusLine = done
        ? `<div class="detail-status-line"><span class="detail-folio">${escapeHtml(getDetailFolio(detail))}</span><span class="plan-category-badge category-${escapeAttr(category)}">${escapeHtml(planCategoryLabel(category))}</span>${nonRealBadge}</div>`
        : `<div class="detail-status-line">${noDone ? `<span class="badge ba tech-no-realizado-badge">${escapeHtml(noDoneBadgeLabel)}</span>` : `<span class="priority-badge priority-${escapeAttr(detail.priority || 'media')}"><span class="priority-dot"></span>${escapeHtml(pl(detail.priority || 'media'))}</span>`}<span class="detail-folio">${escapeHtml(getDetailFolio(detail))}</span><span class="plan-category-badge category-${escapeAttr(category)}">${escapeHtml(planCategoryLabel(category))}</span>${nonRealBadge}</div>`;
    const completedSummary = done ? `
                ${hasClient ? `<div class="detail-client-line"><b>Cliente:</b> ${escapeHtml(visibleClientName)}</div>` : ''}
                ${clientPhoneHtml}
                <strong class="detail-title-line">${isTechnicianPlanView() ? '' : '<b>Detalle:</b> '}${escapeHtml(technicianDetailText)}</strong>
                ${technicianDescription ? `<small class="detail-description-line"><b>Información:</b> ${escapeHtml(technicianDescription)}</small>` : ''}
                ${renderDetailLocation(detail.detailLocation || detail.technicianReport?.location)}
                ${detail.technicianReport?.modifiedAt || detail.modifiedAt ? `<small class="detail-modified-line"><b>Modificado:</b> ${escapeHtml(formatPlanDateTime(detail.technicianReport?.modifiedAt || detail.modifiedAt))}</small>` : ''}` : `
                ${hasClient ? `<div class="detail-client-line"><b>Cliente:</b> ${escapeHtml(visibleClientName)}</div>` : (!isTechnicianPlanView() ? '<div class="detail-client-line is-empty"><b>Cliente:</b> Sin nombre registrado</div>' : '')}
                ${clientPhoneHtml}
                ${isTechnicianPlanView() ? `
                    <strong class="detail-title-line">${escapeHtml(technicianDetailText)}</strong>
                    ${technicianDescription ? `<small class="detail-description-line"><b>Información:</b> ${escapeHtml(technicianDescription)}</small>` : ''}
                    ${noDoneReason ? `<div class="tech-no-realizado-reason-chip"><strong>Motivo anterior:</strong> ${escapeHtml(noDoneReason)}</div>` : ''}
                    ${technicianLocation ? renderDetailLocation(technicianLocation) : ''}
                ` : `
                    <strong class="detail-title-line"><b>Detalle:</b> ${escapeHtml(technicianDetailText)}</strong>
                    ${technicianDescription ? `<small class="detail-description-line"><b>Información:</b> ${escapeHtml(technicianDescription)}</small>` : ''}
                    ${renderPlanDetailMeta(detail)}
                `}
                ${noDone && !isTechnicianPlanView() ? renderAdminTechReport(detail) : ''}`;
    return `
        <div class="plan-detail-row ${done ? 'done completed-summary' : ''} ${noDone ? 'not-done' : 'pending-summary'}" style="border-left-color:${pc(detail.priority)}">
            <div class="plan-detail-main">
                ${statusLine}
                ${completedSummary}
            </div>
            <div class="plan-detail-actions">
                <button class="btn bsm bgh plan-detail-open" title="Ver detalle completo" aria-label="Ver detalle completo" onclick="openPlanDetailReport('${escapeAttr(detail.id)}','${escapeAttr(stop.id)}','${escapeAttr(day)}')"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2.3 12s3.5-6 9.7-6 9.7 6 9.7 6-3.5 6-9.7 6-9.7-6-9.7-6Z"/><circle cx="12" cy="12" r="2.8"/></svg><span>${isTechnicianPlanView() ? 'Detalle' : 'Ver detalle'}</span></button>
                ${technicianActions}
                ${!historical && !isTechnicianPlanView() && canManagePlanStops() ? `<button class="btn bsm br plan-detail-delete" title="Eliminar detalle" aria-label="Eliminar detalle" onclick="deletePlanDetailFromStop('${escapeAttr(stop.id)}','${escapeAttr(day)}','${escapeAttr(detail.id)}')">${stopActionIcon('delete')}</button>` : ''}
            </div>
        </div>`;
}

async function openPlanDetailReport(detailId, stopId = '', day = selectedDay) {
    let detail = (state.workOrders || []).find(item => item.id === detailId && !item.deletedAt);
    if (!detail && typeof findOrFetchWorkOrder === 'function') {
        detail = await findOrFetchWorkOrder(detailId);
    }
    if (!detail) return notify('No se encontró el detalle solicitado.', 'err');
    const candidateStops = visibleStops(getPlanStopsRef(selectedTechId, day));
    const stop = candidateStops.find(item => item.id === stopId)
        || candidateStops.find(item => Array.isArray(item.detailIds) && item.detailIds.includes(detail.id))
        || candidateStops.find(item => (detail.equipmentId && item.equipmentId === detail.equipmentId) || (detail.nodeId && item.nodeId === detail.nodeId));
    const report = detail.technicianReport || {};
    const resolved = ['completada', 'no_realizado'].includes(detail.status || '') || !!report.completedAt;
    const noDone = detail.status === 'no_realizado' || report.result === 'no_realizado';
    const photos = getAdminTechReportPhotos(report);
    const galleryKey = `detail-report-${detail.id}`;
    planEvidenceGalleries.set(galleryKey, photos.slice());
    const requested = getWorkOrderRequestedText(detail, 'Sin descripcion capturada');
    const completedWork = getTechnicianReportCompletedWork(detail, requested);
    const location = detail.detailLocation || report.location || ((!isNaN(safeFloat(detail.lat)) && !isNaN(safeFloat(detail.lng))) ? `${detail.lat}, ${detail.lng}` : 'Sin ubicacion capturada');
    const typeLabels = { comunidad: 'Comunidad', torre: 'Torre', troncal: 'Troncal', punto_venta: 'Punto de venta' };
    const statusText = resolved ? (noDone ? 'No realizado' : 'Completada') : 'Pendiente';
    const dateValue = resolved ? (report.completedAt || detail.completedAt || detail.updatedAt) : (detail.createdAt || detail.updatedAt);
    let modal = document.getElementById('plan-detail-report-mo');
    if (!modal) {
        document.body.insertAdjacentHTML('beforeend', '<div class="mo plan-detail-report-mo" id="plan-detail-report-mo"><div class="plan-detail-report-card" id="plan-detail-report-card"></div></div>');
        modal = document.getElementById('plan-detail-report-mo');
        modal.addEventListener('click', event => { if (event.target === modal) CM('plan-detail-report-mo'); });
    }
    const field = (icon, label, value, tone = '') => `<div class="plan-report-field ${tone}"><span class="plan-report-field-icon">${icon}</span><div><small>${escapeHtml(label)}</small><strong>${escapeHtml(value || 'Sin registro')}</strong></div></div>`;
    const isTechView = isTechnicianPlanView();
    const editButton = isTechView && resolved
        ? `<button type="button" class="btn plan-detail-report-edit" onclick="CM('plan-detail-report-mo');openTechnicianCompletionForm('${escapeAttr(detail.id)}')">${noDone ? 'Atender / Terminar' : 'Editar reporte'}</button>`
        : (!resolved && stop ? `<button type="button" class="btn plan-detail-report-edit" title="Editar detalle" aria-label="Editar detalle" onclick="editPlanDetailFromReport('${escapeAttr(stop.id)}','${escapeAttr(day)}','${escapeAttr(detail.id)}')">${stopActionIcon('edit')}</button>` : '');
    const footerActions = (isTechView && !resolved)
        ? `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;"><button type="button" class="btn bg2" onclick="CM('plan-detail-report-mo');openTechnicianCompletionForm('${escapeAttr(detail.id)}')">Terminar</button><button type="button" class="btn ba" onclick="CM('plan-detail-report-mo');reportPlanDetailIncomplete('${escapeAttr(detail.id)}','${escapeAttr(stop?.id || '')}')">No realizado</button><button type="button" class="btn bgh" onclick="CM('plan-detail-report-mo')">Cerrar</button></div>`
        : `<button type="button" class="btn bgh" onclick="CM('plan-detail-report-mo')">Cerrar</button>`;
    const card = document.getElementById('plan-detail-report-card');
    card.innerHTML = `
        <header class="plan-detail-report-head">
            <span class="plan-detail-report-icon"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg></span>
            <div><h2>${resolved ? 'Reporte del trabajo' : 'Trabajo pendiente'}</h2><p>${escapeHtml(stop?.name || detail.town || 'Detalle del plan')}</p></div>
            <div class="plan-detail-report-head-actions">${editButton}<button type="button" class="btn bgh" onclick="CM('plan-detail-report-mo')">Cerrar</button></div>
        </header>
        <div class="plan-detail-report-grid">
            ${field('•', 'Cliente', detail.clientName || 'Sin nombre')}
            ${field('•', 'Teléfono', report.phone || detail.clientPhone || detail.phone || 'Sin teléfono')}
            ${field('•', 'Lugar', detail.nodeName || detail.equipmentName || detail.town || stop?.name || 'Sin lugar')}
            ${field('•', 'Ubicación', location)}
            ${field(resolved && !noDone ? '✓' : '•', 'Estado', statusText, resolved && !noDone ? 'success' : (noDone ? 'warning' : 'pending'))}
            ${field('•', resolved ? 'Técnico' : 'Capturado por', resolved ? (report.completedByName || detail.completedByName || 'Sin técnico') : (detail.createdByName || detail.createdByUsername || 'Sin registro'))}
            ${field('•', resolved ? 'Fecha de atención' : 'Fecha programada', dateValue ? formatPlanDateTime(dateValue) : 'Sin fecha')}
            ${report.modifiedAt || detail.modifiedAt ? field('•', 'Última modificación', formatPlanDateTime(report.modifiedAt || detail.modifiedAt)) : ''}
            ${field('•', 'Tipo de trabajo', typeLabels[detail.visitType] || detail.visitType || 'Sin tipo')}
            ${field('•', 'Prioridad', pl(detail.priority || 'media'))}
            ${field('•', 'Categoría', planCategoryLabel(getPlanDetailCategory(detail)))}
        </div>
        <section class="plan-detail-report-wide"><span>•</span><div><small>Trabajo solicitado</small><strong>${escapeHtml(requested)}</strong></div></section>
        ${resolved && (noDone || completedWork || report.observations || report.materialUsed) ? `<section class="plan-detail-report-wide ${noDone ? 'warning' : 'success'}"><span>${noDone ? '•' : '✓'}</span><div>${noDone || completedWork ? `<small>${noDone ? 'Motivo reportado' : 'Trabajo realizado'}</small><strong>${escapeHtml(noDone ? (report.reason || 'No se capturó un motivo') : completedWork)}</strong>` : ''}${report.observations ? `<p><b>Notas:</b> ${escapeHtml(report.observations)}</p>` : ''}${report.materialUsed ? `<p><b>Material usado:</b> ${escapeHtml(report.materialUsed)}</p>` : ''}</div></section>` : (!resolved ? '<div class="plan-detail-report-pending-note">Este trabajo sigue pendiente con los datos registrados.</div>' : '')}
        ${photos.length ? `<section class="plan-detail-report-evidence"><small>Fotos del trabajo</small><div>${photos.map((photo, index) => `<button type="button" onclick="openPlanEvidenceGallery('${escapeAttr(galleryKey)}',${index})"><img src="${escapeAttr(photo)}" alt="Evidencia ${index + 1}"><span>${index + 1}</span></button>`).join('')}</div></section>` : (resolved ? '<div class="plan-detail-report-no-evidence">Sin fotografías de evidencia.</div>' : '')}
        <footer class="plan-detail-report-footer"><span>Folio: <b>${escapeHtml(getDetailFolio(detail))}</b></span>${footerActions}</footer>`;
    OM('plan-detail-report-mo');
}

function editPlanDetailFromReport(stopId, day, detailId) {
    const detail = (state.workOrders || []).find(item => item.id === detailId && !item.deletedAt);
    const isTechActor = isTechnicianPlanView() || (typeof userHasRole === 'function' && userHasRole('tecnico'));
    if (detail && ['completada', 'no_realizado'].includes(detail.status) && !canManagePlanStops()) {
        if (isTechActor) {
            CM('plan-detail-report-mo');
            return openTechnicianCompletionForm(detailId);
        }
        return notify('No tienes permiso para editar este detalle finalizado.', 'warn');
    }
    CM('plan-detail-report-mo');
    openPlanDetailEditor(detailId, stopId, day);
}

function planDetailEditorOptions(items, selected, label) {
    return items.map(item => `<option value="${escapeAttr(item.id)}" ${item.id === selected ? 'selected' : ''}>${escapeHtml(label(item))}</option>`).join('');
}

function openPlanDetailEditor(detailId, stopId = '', day = selectedDay) {
    const detail = (state.workOrders || []).find(item => item.id === detailId && !item.deletedAt);
    if (!detail) return notify('No se encontro el detalle solicitado.', 'err');
    const equipment = (state.equipment || []).filter(item => !item.deletedAt);
    const nodes = (state.nodes || []).filter(item => !item.deletedAt);
    const zones = [...new Set([...(state.regions || []).map(item => item.n || item.code || item.id || item), ...(state.equipment || []).map(item => item.region), ...(state.nodes || []).map(item => item.zone), detail.region].filter(Boolean))].sort();
    let modal = document.getElementById('plan-detail-editor-mo');
    if (!modal) {
        document.body.insertAdjacentHTML('beforeend', '<div class="mo plan-detail-editor-mo" id="plan-detail-editor-mo"><form class="plan-detail-editor-card" id="plan-detail-editor-card"></form></div>');
        modal = document.getElementById('plan-detail-editor-mo');
        modal.addEventListener('click', event => { if (event.target === modal) CM('plan-detail-editor-mo'); });
    }
    const selectedNode = detail.nodeId ? nodes.find(item => item.id === detail.nodeId) : null;
    const selectedTargetLabel = selectedNode ? getNodeLabel(selectedNode) : (detail.nodeName || detail.equipmentName || equipment.find(item => item.id === detail.equipmentId)?.name || detail.town || '');
    const targetOptions = equipment.map(item => `<option value="${escapeAttr(item.name || item.ip || 'Antena')}" data-type="equipment" data-id="${escapeAttr(item.id)}">Antena</option>`).concat(nodes.map(item => `<option value="${escapeAttr(getNodeLabel(item))}" data-type="node" data-id="${escapeAttr(item.id)}">Pueblo</option>`)).join('');
    const field = (icon, label, control, wide = false) => `<label class="plan-detail-editor-field ${wide ? 'wide' : ''}"><span class="plan-report-field-icon">${icon}</span><span><small>${label}</small>${control}</span></label>`;
    const card = document.getElementById('plan-detail-editor-card');
    card.innerHTML = `
        <header class="plan-detail-report-head"><span class="plan-detail-report-icon">&#128203;</span><div><h2>Editar detalle pendiente</h2><p>${escapeHtml(getDetailFolio(detail))} &middot; ${escapeHtml(detail.nodeName || detail.equipmentName || detail.town || 'Sin lugar')}</p></div><button type="button" class="btn bgh" onclick="CM('plan-detail-editor-mo')">Cerrar &nbsp; &times;</button></header>
        <div class="plan-detail-editor-grid">
            ${field('&#128100;', 'Nombre del cliente', `<input id="pde-client" value="${escapeAttr(detail.clientName || '')}" placeholder="Nombre del cliente">`)}
            ${field('&#9742;', 'Número telefónico (opcional)', `<input id="pde-phone" type="tel" value="${escapeAttr(detail.clientPhone || detail.phone || '')}" placeholder="Número telefónico (opcional)">`)}
            ${field('&#128205;', 'Pueblo o antena', `<input id="pde-target" list="pde-target-options" value="${escapeAttr(selectedTargetLabel)}" placeholder="Escribe para buscar o agregar"><datalist id="pde-target-options">${targetOptions}</datalist>`)}
            ${field('&#8982;', 'Ubicación / coordenadas', `<input id="pde-location" value="${escapeAttr(detail.detailLocation || '')}" placeholder="17.273400, -98.788000 o enlace de Maps">`)}
            ${field('&#128506;', 'Zona', `<select id="pde-zone"><option value="">Sin zona</option>${zones.map(zone => `<option value="${escapeAttr(zone)}" ${zone === detail.region ? 'selected' : ''}>${escapeHtml(zone)}</option>`).join('')}</select>`)}
            ${field('&#9881;', 'Tipo de trabajo', `<select id="pde-type">${[['comunidad', 'Comunidad'], ['torre', 'Torre'], ['troncal', 'Troncal'], ['punto_venta', 'Punto de venta']].map(([value, label]) => `<option value="${value}" ${value === detail.visitType ? 'selected' : ''}>${label}</option>`).join('')}</select>`)}
            ${field('&#9670;', 'Categoría', `<select id="pde-category">${['otro', 'instalacion', 'alineacion_antena', 'antena_desconectada', 'antena_quemada', 'antena_inalambrica', 'reubicacion_antena', 'resurtir_antena', 'solicitud_respaldo'].map(value => `<option value="${value}" ${value === getPlanDetailCategory(detail) ? 'selected' : ''}>${escapeHtml(planCategoryLabel(value))}</option>`).join('')}<option value="antena_inalambrica_proposito" hidden ${getPlanDetailCategory(detail) === 'antena_inalambrica_proposito' ? 'selected' : ''}>${escapeHtml(planCategoryLabel('antena_inalambrica_proposito'))}</option></select>`)}
            ${field('&#9873;', 'Prioridad', `<select id="pde-priority">${['baja', 'media', 'alta', 'muy_alta'].map(value => `<option value="${value}" ${value === (detail.priority || 'media') ? 'selected' : ''}>${escapeHtml(pl(value))}</option>`).join('')}</select>`)}
            ${field('&#128203;', 'Detalle solicitado', `<textarea id="pde-title" rows="3">${escapeHtml(detail.title || '')}</textarea>`, true)}
            ${field('&#128221;', 'Notas / observaciones', `<textarea id="pde-description" rows="2" placeholder="Notas opcionales">${escapeHtml(detail.description || detail.desc || '')}</textarea>`, true)}
        </div>
        <div class="plan-detail-editor-dates"><span><small>Fecha de registro</small><b>${escapeHtml(formatPlanDateTime(detail.createdAt) || 'Sin fecha')}</b></span><span><small>Última edición</small><b>${escapeHtml(formatPlanDateTime(detail.updatedAt) || 'Sin ediciones')}</b></span></div>
        <footer class="plan-detail-report-footer"><span>ID de orden: <b>${escapeHtml(getDetailFolio(detail))}</b></span><div><button type="button" class="btn bgh" onclick="CM('plan-detail-editor-mo')">Cancelar</button><button type="submit" class="btn bc">&#128190; Guardar cambios</button></div></footer>`;
    card.onsubmit = event => { event.preventDefault(); savePlanDetailEditor(detailId, stopId, day); };
    if (typeof syncWirelessCategorySelector === 'function') {
        syncWirelessCategorySelector('pde-category', getPlanDetailCategory(detail));
    }
    OM('plan-detail-editor-mo');
}

async function savePlanDetailEditor(detailId, stopId, day) {
    const detail = (state.workOrders || []).find(item => item.id === detailId && !item.deletedAt);
    if (!detail) return;
    const title = document.getElementById('pde-title').value.trim();
    const parsedLocation = parseOptionalLocation(document.getElementById('pde-location').value);
    if (!title || (typeof isPlaceholderDetailText === 'function' && isPlaceholderDetailText(title))) {
        return notify('Describe el detalle solicitado (no escribas solo "Detalle").', 'err');
    }
    if (!parsedLocation.valid) return notify('La ubicacion no es valida.', 'err');
    const targetInput = document.getElementById('pde-target');
    const typedTarget = targetInput.value.trim();
    const selectedTarget = Array.from(document.getElementById('pde-target-options')?.options || []).find(option => option.value === typedTarget);
    const targetType = selectedTarget?.dataset.type || '';
    const targetId = selectedTarget?.dataset.id || '';
    const eq = targetType === 'equipment' ? (state.equipment || []).find(item => item.id === targetId) : null;
    const node = targetType === 'node' ? (state.nodes || []).find(item => item.id === targetId) : null;
    detail.title = title;
    detail.description = document.getElementById('pde-description').value.trim();
    detail.desc = detail.description;
    detail.clientName = document.getElementById('pde-client').value.trim();
    detail.clientPhone = document.getElementById('pde-phone').value.trim();
    if (typeof validateWirelessCategorySelector === 'function' && !validateWirelessCategorySelector('pde-category')) {
        notify('Indica si la antena inalámbrica debe ser completa o es inalámbrica a propósito.', 'warn');
        return;
    }
    detail.category = document.getElementById('pde-category').value;
    detail.priority = document.getElementById('pde-priority').value;
    detail.visitType = document.getElementById('pde-type').value;
    detail.region = document.getElementById('pde-zone').value || eq?.region || node?.zone || '';
    detail.detailLocation = parsedLocation.location;
    detail.lat = parsedLocation.lat;
    detail.lng = parsedLocation.lng;
    detail.equipmentId = eq?.id || '';
    detail.equipmentName = eq?.name || '';
    detail.nodeId = node?.id || '';
    detail.nodeCode = node?.nodeCode || '';
    detail.nodeName = node ? getNodeLabel(node) : '';
    detail.town = node?.town || (!eq ? typedTarget : '');
    const nowIso = new Date().toISOString();
    detail.modifiedAt = nowIso;
    detail.updatedAt = nowIso;
    const actorUser = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    detail.modifiedByName = actorUser?.name || actorUser?.username || 'Usuario';
    setUpdatedAudit(detail, 'edito detalle pendiente');
    const saved = await saveDB();
    if (!saved) return notify('No se pudo guardar el detalle.', 'err');
    CM('plan-detail-editor-mo');
    renderPlan();
    notify('Detalle actualizado');
    openPlanDetailReport(detailId, stopId, day);
}

function getPlanDetailCategory(detail) {
    if (detail?.category) return detail.category;
    const text = normalizeName([detail?.title, detail?.description].filter(Boolean).join(' '));
    if (/nueva instalacion|instalacion nueva/.test(text)) return 'instalacion';
    if (/alinear|alineacion/.test(text)) return 'alineacion_antena';
    if (/desconect/.test(text)) return 'antena_desconectada';
    if (/quemad/.test(text)) return 'antena_quemada';
    if (/reubica|cambio de lugar/.test(text)) return 'reubicacion_antena';
    if (/resurt|surtir|reabastec/.test(text)) return 'resurtir_antena';
    if (/respaldo/.test(text)) return 'solicitud_respaldo';
    return 'otro';
}

function sortPendingPlanDetails(details = []) {
    const priority = detail => {
        const folio = String(detail?.folio || (typeof getDetailFolio === 'function' ? getDetailFolio(detail) : '')).toUpperCase();
        if (folio.startsWith('NEWR-') || (detail?.detailKind === 'residential' && detail?.category === 'instalacion_residencial')) return 0;
        if (getPlanDetailCategory(detail) === 'antena_desconectada') return 1;
        return 2;
    };
    return details.map((detail, index) => ({ detail, index, priority: priority(detail) }))
        .sort((left, right) => left.priority - right.priority || left.index - right.index)
        .map(item => item.detail);
}

function planCategoryLabel(value) {
    return ({
        instalacion: 'Nueva instalación',
        alineacion_antena: 'Alineación de antena',
        antena_desconectada: 'Antena desconectada',
        antena_quemada: 'Equipo quemado',
        antena_inalambrica: 'Antena inalámbrica',
        antena_inalambrica_proposito: 'Inalámbrica a propósito',
        reubicacion_antena: 'Reubicación de antena',
        resurtir_antena: 'Resurtir antena',
        solicitud_respaldo: 'Solicitud de respaldo',
        otro: 'Otro'
    })[value] || 'Otro';
}

function renderAdminTechReport(detail) {
    const report = detail.technicianReport || {};
    if (!report || (!report.solution && !report.reason && !report.materialUsed && !report.completedAt)) return '';
    const photos = getAdminTechReportPhotos(report);
    const photo = photos.length ? renderEvidenceThumbnails(photos, detail.id) : '<span class="no-evidence">Sin foto</span>';
    return `<div class="admin-tech-report"><div class="admin-tech-report-copy"><b>Reporte técnico:</b> ${report.result === 'no_realizado' ? 'No realizado' : 'Terminado'}${report.solution ? ` · Trabajo realizado: ${escapeHtml(report.solution)}` : ''}${report.observations ? ` · Observaciones: ${escapeHtml(report.observations)}` : ''}${report.phone ? ` · Teléfono: ${escapeHtml(report.phone)}` : ''}${report.reason ? ` · Motivo: ${escapeHtml(report.reason)}` : ''}${report.materialUsed ? ` · Material: ${escapeHtml(report.materialUsed)}` : ''}</div>${photo}</div>`;
}

function renderEvidenceThumbnails(photos, detailId) {
    const key = String(detailId || `gallery-${planEvidenceGalleries.size}`);
    planEvidenceGalleries.set(key, photos.slice());
    return `<div class="evidence-thumbnails">${photos.map((photo, index) => `
        <button type="button" class="evidence-thumb" onclick="openPlanEvidenceGallery('${escapeAttr(key)}',${index})" title="Abrir evidencia ${index + 1}">
            <img src="${escapeAttr(photo)}" alt="Evidencia ${index + 1}" loading="lazy">
            <span>${index + 1}</span>
        </button>`).join('')}</div>`;
}

function openPlanEvidenceGallery(key, index = 0) {
    openEvidenceGallery(planEvidenceGalleries.get(String(key)) || [], index);
}

function getStopHistorySummary(stop) {
    const history = getStopResolvedHistory(stop);
    if (!history.length) return null;
    const last = history[0];
    return {
        count: history.length,
        lastDate: formatPlanDateTime(last.completedAt || last.updatedAt || last.createdAt) || 'Sin fecha'
    };
}

function getPlanDetailCompletionTime(detail) {
    const value = detail?.completedAt || detail?.technicianReport?.completedAt || '';
    const time = value ? new Date(value).getTime() : NaN;
    return Number.isFinite(time) ? time : NaN;
}

function wasDetailResolvedDuringStop(detail, stop) {
    if (!detail || !stop || !['completada', 'no_realizado'].includes(detail.status || '')) return false;
    const joinedAt = new Date(stop.planJoinedAt || stop.createdAt || '').getTime();
    const completedAt = getPlanDetailCompletionTime(detail);

    // Los planes nuevos nunca heredan trabajos terminados antes de agregar
    // la antena o el pueblo. Para datos antiguos sin fechas se conserva el
    // vínculo explícito únicamente cuando tampoco existe fecha de ingreso.
    if (Number.isFinite(joinedAt)) return Number.isFinite(completedAt) && completedAt >= joinedAt;
    return (stop.detailIds || []).includes(detail.id);
}

function getStopResolvedHistory(stop) {
    const explicitIds = new Set(stop?.detailIds || []);
    const isResolvedForThisStop = detail => {
        if (!detail || detail.deletedAt) return false;
        if (isResidentialNewInstallation(detail) && !explicitIds.has(detail.id)) return false;
        if (detail.status === 'completada') return explicitIds.has(detail.id) || wasDetailResolvedDuringStop(detail, stop);
        if (detail.status === 'no_realizado') return wasNoRealizadoInCurrentStop(detail, stop);
        return false;
    };
    const resolved = (state.workOrders || []).filter(detail => {
        if (!isResolvedForThisStop(detail)) return false;
        if (explicitIds.has(detail.id)) return true;
        if (stop.equipmentId && !detail.nodeId && detail.equipmentId === stop.equipmentId) return true;
        return !!(stop.nodeId && detail.nodeId === stop.nodeId);
    });

    if (explicitIds.size > 0 && typeof getGlobalWorkOrdersCache === 'function') {
        const globalCache = getGlobalWorkOrdersCache();
        explicitIds.forEach(id => {
            if (!resolved.some(r => r.id === id) && globalCache[id] && isResolvedForThisStop(globalCache[id])) {
                resolved.push(globalCache[id]);
            }
        });
    }

    return resolved.sort((a, b) => new Date(b.completedAt || b.updatedAt || b.createdAt || 0) - new Date(a.completedAt || a.updatedAt || a.createdAt || 0));
}

function getAdminTechReportPhotos(report = {}) {
    const photos = [];
    if (Array.isArray(report.evidencePhotos)) photos.push(...report.evidencePhotos.filter(Boolean));
    if (report.evidencePhoto && !photos.includes(report.evidencePhoto)) photos.push(report.evidencePhoto);
    const residential = report.residentialInstallation || {};
    [residential.passwordPhoto, residential.contractPhoto, residential.paymentProofPhoto, residential.modemPhoto, residential.serialPhoto, ...(Array.isArray(residential.installationPhotos) ? residential.installationPhotos : [])]
        .filter(Boolean).forEach(photo => { if (!photos.includes(photo)) photos.push(photo); });
    return photos;
}

function renderStopTechReportSummary(details = []) {
    const reported = details.filter(detail => {
        const report = detail.technicianReport || {};
        return detail.status === 'completada' || detail.status === 'no_realizado' || !!report.completedAt;
    });
    if (!reported.length) return '';
    return `
        <div class="plan-stop-report-summary">
            ${reported.slice(0, 4).map(detail => {
        const report = detail.technicianReport || {};
        const isNoDone = detail.status === 'no_realizado' || report.result === 'no_realizado';
        const photos = getAdminTechReportPhotos(report);
        return `
                    <div class="plan-stop-report-item ${isNoDone ? 'not-done' : 'done'}">
                        <span class="badge ${isNoDone ? 'ba' : 'bg2'}">${isNoDone ? 'No realizado' : 'Terminado'}</span>
                        <strong>${escapeHtml(detail.title || 'Detalle')}</strong>
                        ${detail.clientName ? `<small>Cliente: ${escapeHtml(detail.clientName)}</small>` : ''}
                        ${report.solution ? `<small>Solución: ${escapeHtml(report.solution)}</small>` : ''}
                        ${report.reason ? `<small>Motivo: ${escapeHtml(report.reason)}</small>` : ''}
                        ${report.materialUsed ? `<small>Material: ${escapeHtml(report.materialUsed)}</small>` : ''}
                        ${photos.length ? renderEvidenceThumbnails(photos, `${detail.id}-summary`) : '<small>Sin evidencia</small>'}
                    </div>`;
    }).join('')}
            ${reported.length > 4 ? `<small class="plan-stop-report-more">+ ${reported.length - 4} reportes más en Ver detalles</small>` : ''}
        </div>`;
}

function focusNewestStartedStop(stops) {
    const started = (stops || []).find(stop => stop.startedAt && !stop.adminReleasedAt) ||
        (stops || []).find(stop => stop.startedAt);
    const startedId = started?.id || '';
    if (!startedId) {
        lastFocusedStartedStopId = '';
        return;
    }
    if (lastFocusedStartedStopId === startedId) return;
    lastFocusedStartedStopId = startedId;
    setTimeout(() => {
        const card = Array.from(document.querySelectorAll('.stop-card'))
            .find(node => node.dataset.stopId === startedId);
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
}

async function openPlanStopModal(day = selectedDay) {
    if (!canManagePlanStops()) return notify('Solo Administrador o Soporte puede agregar paradas', 'err');
    if (!selectedTechId) {
        notify('Primero agrega o selecciona un tecnico', 'err');
        return;
    }

    await loadDB({ showOverlay: false, preferCache: true });
    if (isTechnicianPlanView()) {
        ensureLoggedTechnicianRecord();
    }
    normalizeWeekPlan();
    selectedDay = selectedTechId === SHARED_PLAN_ID ? 'general' : day;
    renderPlanStopPicker();
    OM('plan-stop-mo');
    return;
}

let planStopPickerType = 'equipment';
let planStopPickerSelected = null;

function renderPlanStopPicker() {
    const card = document.querySelector('#plan-stop-mo>.md');
    if (!card) return;
    card.className = 'md plan-stop-picker-card';
    card.innerHTML = `
      <header class="plan-stop-picker-head"><div><h2>Buscar antena o pueblo</h2><p>Selecciona una antena, torre o pueblo para agregar la parada</p></div><button type="button" class="plan-stop-picker-close" onclick="CM('plan-stop-mo')" aria-label="Cerrar">&times;</button></header>
      <div class="plan-stop-picker-tabs"><button type="button" class="${planStopPickerType === 'equipment' ? 'active' : ''}" onclick="setPlanStopPickerType('equipment')">&#128225; Antena / Torre</button><button type="button" class="${planStopPickerType === 'node' ? 'active' : ''}" onclick="setPlanStopPickerType('node')">&#8962; Pueblo</button></div>
      <label class="plan-stop-picker-search"><span>&#128269;</span><input id="plan-stop-picker-query" placeholder="Escribe nombre, clave o IP..." oninput="renderPlanStopPickerResults()"></label>
      <div class="plan-stop-picker-filters"><button type="button" class="active">&#10148; Todos</button></div>
      <div class="plan-stop-picker-divider"></div><strong class="plan-stop-picker-label">Resultados</strong>
      <div id="plan-stop-picker-results" class="plan-stop-picker-results"></div>
      <div id="plan-stop-picker-selected" class="plan-stop-picker-selected-wrap"></div>`;
    renderPlanStopPickerResults();
    requestAnimationFrame(() => document.getElementById('plan-stop-picker-query')?.focus());
}

function setPlanStopPickerType(type) {
    planStopPickerType = type === 'node' ? 'node' : 'equipment';
    planStopPickerSelected = null;
    renderPlanStopPicker();
}

function getPlanStopPickerItems() {
    if (planStopPickerType === 'node') return (state.nodes || []).filter(item => !item.deletedAt).map(item => ({ id: item.id, type: 'node', title: getNodeLabel(item), subtitle: `Comunidad · ${getNodePlanDetails(item.id).length} detalles`, search: [getNodeLabel(item), item.nodeCode, item.town, item.zone].join(' ') }));
    return (state.equipment || []).filter(item => !item.deletedAt).map(item => {
        const linkedNodes = typeof getAllLinkedNodesForEquipment === 'function' ? getAllLinkedNodesForEquipment(item.id) : [];
        const linkedCount = linkedNodes.length;
        const linkedText = linkedCount ? ` · ${linkedCount} nodo(s) vinculado(s)` : '';
        return {
            id: item.id,
            type: 'equipment',
            title: item.name || 'Antena',
            subtitle: `Antena / Torre${item.ip ? ` · IP ${item.ip}` : (item.region ? ` · Zona ${getZoneLabel(item.region)}` : '')}${linkedText}`,
            search: [item.name, item.ip, item.region, item.ssid, ...linkedNodes.map(n => getNodeLabel(n))].join(' ')
        };
    });
}

function getNodePlanDetails(nodeId) {
    return (state.workOrders || []).filter(item => !item.deletedAt && item.nodeId === nodeId);
}

function renderPlanStopPickerResults() {
    const query = normalizeName(document.getElementById('plan-stop-picker-query')?.value || '');
    const items = getPlanStopPickerItems().filter(item => !query || normalizeName(item.search).includes(query)).slice(0, 60);
    const box = document.getElementById('plan-stop-picker-results');
    if (!box) return;
    box.innerHTML = items.length ? items.map(item => `<div class="plan-stop-picker-result"><span class="${item.type}">${item.type === 'node' ? '&#8962;' : '&#128225;'}</span><div><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.subtitle)}</small></div><button type="button" onclick="selectPlanStopPickerItem('${escapeAttr(item.type)}','${escapeAttr(item.id)}')" aria-label="Seleccionar ${escapeAttr(item.title)}">+</button></div>`).join('') : '<div class="empty-state">No se encontraron resultados.</div>';
    renderPlanStopPickerSelected();
}

function selectPlanStopPickerItem(type, id) {
    planStopPickerSelected = getPlanStopPickerItems().find(item => item.type === type && item.id === id) || null;
    if (!planStopPickerSelected) {
        notify('No se pudo encontrar la parada seleccionada', 'err');
        return;
    }
    addSelectedPlanStop();
}

function renderPlanStopPickerSelected() {
    const box = document.getElementById('plan-stop-picker-selected');
    if (!box) return;
    if (!planStopPickerSelected) { box.innerHTML = ''; return; }
    const item = planStopPickerSelected;
    let linkedInfo = '';
    if (item.type === 'equipment') {
        const linked = typeof getAllLinkedNodesForEquipment === 'function' ? getAllLinkedNodesForEquipment(item.id) : [];
        if (linked.length) {
            linkedInfo = `<div style="font-size:12px;color:#0284c7;font-weight:600;margin-top:4px">&#10003; Incluye automáticamente ${linked.length} nodo(s) vinculado(s): ${escapeHtml(linked.map(getNodeLabel).join(', '))}</div>`;
        }
    }
    box.innerHTML = `<div class="plan-stop-picker-divider"></div><strong class="plan-stop-picker-label">Seleccionado:</strong><div class="plan-stop-picker-result selected"><span class="${item.type}">${item.type === 'node' ? '&#8962;' : '&#128225;'}</span><div><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.subtitle)}</small>${linkedInfo}</div><button type="button" onclick="planStopPickerSelected=null;renderPlanStopPickerSelected()" aria-label="Quitar">&times;</button></div><button type="button" class="btn bc plan-stop-picker-add" onclick="addSelectedPlanStop()">Agregar parada</button>`;
}

function addSelectedPlanStop() {
    if (!canManagePlanStops()) return notify('Solo Administrador o Soporte puede agregar paradas', 'err');
    if (!planStopPickerSelected) return;
    const item = planStopPickerSelected;
    CM('plan-stop-mo');
    if (item.type === 'node') addNodeStopFromMap(item.id);
    else addEquipmentStopFromMap(item.id);
    planStopPickerSelected = null;
}

async function openLegacyPlanStopModal(day = selectedDay) {
    await loadDB({ showOverlay: false, preferCache: true });
    if (isTechnicianPlanView()) {
        ensureLoggedTechnicianRecord();
    }
    normalizeWeekPlan();
    renderEquipmentDatalist();
    renderMaterialDatalist();
    selectedEquipmentId = '';
    document.getElementById('stop-day').value = day;
    document.getElementById('stop-type').value = 'equipment';
    document.getElementById('stop-equipment-search').value = '';
    document.getElementById('manual-name').value = '';
    document.getElementById('manual-lat').value = '';
    document.getElementById('manual-lng').value = '';
    document.getElementById('stop-notes').value = '';
    const clientInput = document.getElementById('stop-detail-client');
    if (clientInput) clientInput.value = '';
    const phoneInput = document.getElementById('stop-detail-phone');
    if (phoneInput) phoneInput.value = '';
    document.getElementById('stop-detail-location').value = '';
    const materialInput = document.getElementById('stop-material');
    if (materialInput) materialInput.value = '';
    renderPlanTechTargetSelect(selectedTechId);
    document.getElementById('equipment-preview').style.display = 'none';
    document.getElementById('equipment-details').innerHTML = '';
    document.getElementById('plan-modal-sub').textContent = `${getSelectedTech()?.nombre || ''} · ${dayLabel(day)}`;
    toggleStopType();
    OM('plan-stop-mo');
}

function toggleStopType() {
    const type = document.getElementById('stop-type').value;
    document.getElementById('equipment-fields').style.display = type === 'equipment' ? 'block' : 'none';
    document.getElementById('manual-fields').style.display = type === 'manual' ? 'block' : 'none';

    if (type === 'manual') {
        setTimeout(initCaptureMap, 150);
    }
}

function selectEquipmentFromInput() {
    const value = document.getElementById('stop-equipment-search').value.trim().toLowerCase();
    if (!value) {
        selectedEquipmentId = '';
        renderSelectedEquipment(null);
        return;
    }
    const eq = (state.equipment || []).find(e => e.name.toLowerCase() === value || (e.ip && e.ip.toLowerCase() === value))
        || (state.equipment || []).find(e => e.name.toLowerCase().includes(value) || (e.ip && e.ip.toLowerCase().includes(value)));
    selectedEquipmentId = eq ? eq.id : '';
    renderSelectedEquipment(eq);
}

function renderSelectedEquipment(eq) {
    const preview = document.getElementById('equipment-preview');
    const detailsBox = document.getElementById('equipment-details');

    if (!eq) {
        preview.style.display = 'none';
        detailsBox.innerHTML = '';
        return;
    }

    const activeDetails = getEquipmentPlanDetailGroups(eq.id).all;
    const linkedNodes = getAllLinkedNodesForEquipment(eq.id);
    preview.style.display = 'block';
    preview.innerHTML = `<strong>${escapeHtml(eq.name)}</strong><br><span class="mono">${escapeHtml(eq.ip || 'Sin IP')}</span> · ${escapeHtml(rById(eq.region).n)} · ${safeFloat(eq.lat).toFixed(5)}, ${safeFloat(eq.lng).toFixed(5)}${linkedNodes.length ? `<br><small style="color:#0284c7"><strong>&#10003; Nodos vinculados que se agregarán automáticamente:</strong> ${escapeHtml(linkedNodes.map(getNodeLabel).join(', '))}</small>` : ''}`;

    detailsBox.innerHTML = `
        <div class="sbt" style="margin-top:12px">Detalles pendientes de esta antena y nodos vinculados</div>
        ${activeDetails.length ? activeDetails.map(w => `
            <label class="detail-check">
                <input type="checkbox" class="detail-pick" value="${w.id}" checked>
                <span><strong style="color:${pc(w.priority)}">${pl(w.priority)}</strong>${w.clientName ? ` · Cliente: ${escapeHtml(w.clientName)}` : ''}<br>${escapeHtml(w.title)}${w.desc ? `<br><small>${escapeHtml(w.desc)}</small>` : ''}${w.detailLocation ? `<br><small>${escapeHtml(getLocationDisplay(w.detailLocation).label)}</small>` : ''}</span>
            </label>`).join('') : '<div class="plan-empty">Esta antena no tiene detalles pendientes. Puedes escribir uno nuevo abajo.</div>'}`;
    decoratePlanDetailOrigins(detailsBox, activeDetails);
}

function decoratePlanDetailOrigins(container, details) {
    if (!container) return;
    container.querySelectorAll('.detail-check').forEach(label => {
        const detailId = label.querySelector('.detail-pick')?.value || '';
        const detail = (details || []).find(item => item.id === detailId);
        const span = label.querySelector('span');
        if (!detail || !span || span.dataset.originAdded) return;
        span.dataset.originAdded = '1';
        span.insertAdjacentHTML('afterbegin', `<small class="detail-origin-tag">${escapeHtml(getPlanDetailOriginLabel(detail))}</small>`);
    });
}

function isPendingPlanDetail(detail) {
    return detail && !detail.deletedAt && !['completada', 'eliminada'].includes(detail.status || '');
}

function getPlanDetailOriginLabel(detail) {
    if (!detail) return 'Detalle';
    if (detail.nodeId) {
        const node = (state.nodes || []).find(item => item.id === detail.nodeId && !item.deletedAt);
        return `Pueblo: ${getNodeLabel(node) || detail.nodeName || detail.nodeCode || 'sin nombre'}`;
    }
    if (detail.equipmentId) {
        const eq = (state.equipment || []).find(item => item.id === detail.equipmentId && !item.deletedAt);
        return `Antena: ${eq?.name || detail.equipmentName || 'sin nombre'}`;
    }
    return 'Manual';
}

function getAllLinkedNodesForEquipment(equipmentId) {
    if (!equipmentId) return [];
    const eq = (state.equipment || []).find(e => e.id === equipmentId && !e.deletedAt);
    const nodeMap = new Map();

    if (typeof getEquipmentLinkedNodes === 'function') {
        try {
            const fromApi = getEquipmentLinkedNodes(equipmentId) || [];
            fromApi.forEach(n => {
                if (n && n.id && !n.deletedAt) nodeMap.set(n.id, n);
            });
        } catch (_) { }
    }

    if (eq && Array.isArray(eq.linkedNodeIds)) {
        eq.linkedNodeIds.forEach(id => {
            if (!id || nodeMap.has(id)) return;
            const node = (state.nodes || []).find(n => n && n.id === id && !n.deletedAt);
            if (node) nodeMap.set(node.id, node);
        });
    }

    (state.nodes || []).forEach(node => {
        if (node && !node.deletedAt && node.equipmentId === equipmentId) {
            nodeMap.set(node.id, node);
        }
    });

    (state.workOrders || []).forEach(wo => {
        if (wo && !wo.deletedAt && wo.equipmentId === equipmentId && wo.nodeId && !nodeMap.has(wo.nodeId)) {
            const node = (state.nodes || []).find(n => n && n.id === wo.nodeId && !n.deletedAt);
            if (node) nodeMap.set(node.id, node);
        }
    });

    return Array.from(nodeMap.values());
}

function getEquipmentPlanDetailGroups(equipmentId, onlyIds = null) {
    const selected = (Array.isArray(onlyIds) && onlyIds.length) ? new Set(onlyIds) : null;
    const linkedNodes = getAllLinkedNodesForEquipment(equipmentId);
    const linkedNodeIds = new Set(linkedNodes.map(n => n.id));
    if (typeof getEquipmentLinkedNodeIds === 'function') {
        try {
            getEquipmentLinkedNodeIds(equipmentId).forEach(id => linkedNodeIds.add(id));
        } catch (_) { }
    }
    const antenna = [];
    const byNode = new Map();
    linkedNodes.forEach(node => {
        byNode.set(node.id, []);
    });
    (state.workOrders || []).forEach(w => {
        if (!isPendingPlanDetail(w)) return;
        if (selected && !selected.has(w.id)) return;
        if (w.nodeId && linkedNodeIds.has(w.nodeId)) {
            if (!byNode.has(w.nodeId)) byNode.set(w.nodeId, []);
            byNode.get(w.nodeId).push(w);
            return;
        }
        if (w.equipmentId === equipmentId) antenna.push(w);
    });
    const sort = list => sortDetailsByPriority(list);
    const nodes = Array.from(byNode.entries()).map(([nodeId, details]) => ({ nodeId, details: sort(details) }));
    return {
        antenna: sort(antenna),
        nodes,
        all: sort([...antenna, ...nodes.flatMap(group => group.details)])
    };
}

function buildLinkedNodeStops(eq, selectedDetailIds, targetTechId, materialPlanned, day = selectedDay) {
    if (!eq) return [];
    const linkedNodes = getAllLinkedNodesForEquipment(eq.id);
    if (!linkedNodes.length) return [];

    const existingStops = getPlanStopsRef(targetTechId, day).filter(stop => !stop.deletedAt);
    const existingNodeIds = new Set(existingStops.map(stop => stop.nodeId).filter(Boolean));
    const existingNames = new Set(existingStops.map(stop => normalizeName(stop.name || '')).filter(Boolean));
    const addedNodeIds = new Set();

    const allowedDetailIds = Array.isArray(selectedDetailIds) ? new Set(selectedDetailIds) : null;

    const stops = [];
    linkedNodes.forEach(node => {
        if (!node || node.deletedAt) return;
        const nodeLabel = getNodeLabel(node);
        if (existingNodeIds.has(node.id) || existingNames.has(normalizeName(nodeLabel)) || addedNodeIds.has(node.id)) {
            return;
        }
        addedNodeIds.add(node.id);

        const nodePendingOrders = (state.workOrders || []).filter(order => {
            if (!isPendingPlanDetail(order)) return false;
            if (order.nodeId !== node.id) return false;
            if (allowedDetailIds !== null) return allowedDetailIds.has(order.id);
            return true;
        });
        const sortedOrders = sortDetailsByPriority(nodePendingOrders);

        const lat = !isNaN(safeFloat(node.lat)) ? safeFloat(node.lat) : safeFloat(eq.lat);
        const lng = !isNaN(safeFloat(node.lng)) ? safeFloat(node.lng) : safeFloat(eq.lng);

        stops.push({
            id: gid('p'),
            type: 'node',
            nodeId: node.id,
            equipmentId: '',
            parentEquipmentId: eq.id,
            name: nodeLabel,
            lat,
            lng,
            region: node.region || node.zone || eq.region || '',
            detailIds: sortedOrders.map(order => order.id),
            notes: '',
            materialPlanned: materialPlanned || '',
            assignedTechId: targetTechId === SHARED_PLAN_ID ? '' : targetTechId,
            siteStatus: 'pendiente',
            createdAt: new Date().toISOString()
        });
    });

    return stops.filter(stop => stop && !isNaN(stop.lat) && !isNaN(stop.lng));
}

function savePlanStop() {
    const type = document.getElementById('stop-type').value;
    const day = document.getElementById('stop-day').value;
    const notes = document.getElementById('stop-notes').value.trim();
    const clientName = document.getElementById('stop-detail-client')?.value.trim() || '';
    const clientPhone = document.getElementById('stop-detail-phone')?.value.trim() || '';
    const detailLocation = parseOptionalLocation(document.getElementById('stop-detail-location')?.value);
    const visitType = document.getElementById('stop-visit-type').value;
    const priority = document.getElementById('stop-priority').value;
    const detailIds = Array.from(document.querySelectorAll('.detail-pick:checked')).map(el => el.value);
    const targetTechId = document.getElementById('stop-tech-target')?.value || selectedTechId || SHARED_PLAN_ID;
    const materialPlanned = document.getElementById('stop-material')?.value.trim() || '';
    let stop;

    if (type === 'equipment') {
        const eq = (state.equipment || []).find(e => e.id === selectedEquipmentId);
        if (!eq) {
            notify('Selecciona una antena registrada', 'err');
            return;
        }

        let createdId = '';
        if (notes) {
            createdId = createWorkOrderForStop({
                title: notes,
                clientName,
                clientPhone,
                equipmentId: eq.id,
                region: eq.region || '',
                visitType,
                priority,
                materialPlanned,
                ...detailLocation
            });
        }

        const linkedNodeIds = typeof getEquipmentLinkedNodeIds === 'function' ? getEquipmentLinkedNodeIds(eq.id) : (Array.isArray(eq.linkedNodeIds) ? eq.linkedNodeIds : []);
        const selectedGroups = getEquipmentPlanDetailGroups(eq.id, detailIds);
        const antennaDetailIds = selectedGroups.antenna.map(detail => detail.id);
        const allDetailIds = Array.from(new Set(createdId ? [...antennaDetailIds, createdId] : antennaDetailIds));

        stop = {
            id: gid('p'),
            type: 'equipment',
            equipmentId: eq.id,
            linkedNodeIds,
            includeLinkedNodeDetails: false,
            name: eq.name,
            lat: safeFloat(eq.lat),
            lng: safeFloat(eq.lng),
            detailIds: allDetailIds,
            notes: createdId ? '' : notes,
            materialPlanned,
            assignedTechId: targetTechId === SHARED_PLAN_ID ? '' : targetTechId,
            siteStatus: 'pendiente',
            createdAt: new Date().toISOString()
        };
        stop._linkedNodeStops = buildLinkedNodeStops(eq, detailIds, targetTechId, materialPlanned, day);
    } else {
        const name = document.getElementById('manual-name').value.trim();
        const lat = safeFloat(document.getElementById('manual-lat').value);
        const lng = safeFloat(document.getElementById('manual-lng').value);
        if (!name || isNaN(lat) || isNaN(lng)) {
            notify('Agrega nombre y coordenadas validas', 'err');
            return;
        }

        const createdId = notes ? createWorkOrderForStop({
            title: notes,
            clientName,
            clientPhone,
            equipmentId: '',
            region: getNearestRegion(lat, lng),
            visitType,
            priority,
            materialPlanned,
            locationName: name,
            ...detailLocation
        }) : '';

        stop = {
            id: gid('p'),
            type: 'manual',
            name,
            lat,
            lng,
            region: getNearestRegion(lat, lng),
            detailIds: createdId ? [createdId] : [],
            notes: createdId ? '' : notes,
            materialPlanned,
            assignedTechId: targetTechId === SHARED_PLAN_ID ? '' : targetTechId,
            visitType,
            siteStatus: 'pendiente',
            createdAt: new Date().toISOString()
        };
    }

    setCreatedAudit(stop, 'agregó parada al plan');
    ensureTechPlan(targetTechId);
    const linkedNodeStopCount = stop._linkedNodeStops?.length || 0;
    if (targetTechId === SHARED_PLAN_ID && day === 'general') {
        getPlanStopsRef(SHARED_PLAN_ID, 'general').push(stop, ...(stop._linkedNodeStops || []));
    } else {
        getPlanStopsRef(targetTechId, day).push(stop, ...(stop._linkedNodeStops || []));
    }
    const eqName = stop.type === 'equipment' ? ((state.equipment || []).find(e => e.id === stop.equipmentId)?.name || stop.name) : stop.name;
    delete stop._linkedNodeStops;
    selectedTechId = targetTechId;
    selectedDay = day;
    document.getElementById('plan-tech').value = selectedTechId;
    document.getElementById('plan-day').value = day;
    CM('plan-stop-mo');
    if (typeof savePlanificarOfflineSnapshot === 'function') savePlanificarOfflineSnapshot();
    renderPlan();
    notify(linkedNodeStopCount ? `${eqName} y ${linkedNodeStopCount} nodo(s) vinculados agregados al plan` : 'Parada agregada al plan');
    Promise.resolve(saveDB()).then(saved => {
        if (saved === false) notify('No se pudo guardar la parada en la nube.', 'err');
        else if (typeof savePlanificarOfflineSnapshot === 'function') savePlanificarOfflineSnapshot();
    }).catch(() => {});
}

function createWorkOrderForStop({ title, clientName = '', clientPhone = '', equipmentId, nodeId = '', region, visitType, priority, locationName = '', location = '', lat = '', lng = '', materialPlanned = '' }) {
    const id = gid('w');
    const newOrder = {
        id,
        title,
        clientName,
        clientPhone,
        equipmentId: equipmentId || '',
        nodeId: nodeId || '',
        priority,
        technicianId: selectedTechId,
        desc: locationName ? `Ubicacion manual: ${locationName}${lat && lng ? ` (${lat}, ${lng})` : ''}` : '',
        detailLocation: location || '',
        lat: lat || '',
        lng: lng || '',
        visitType,
        region: region || '',
        status: 'pendiente',
        createdAt: new Date().toISOString(),
        materialPlanned,
        materials: materialPlanned ? [materialPlanned] : []
    };
    hydrateWorkOrderLocationFromLinkedEntity(newOrder);
    setCreatedAudit(newOrder, 'agregó detalle desde plan');
    state.workOrders.push(newOrder);
    return id;
}

function hydrateWorkOrderLocationFromLinkedEntity(order) {
    if (!order || (!order.equipmentId && !order.nodeId)) return order;
    if (!isNaN(safeFloat(order.lat)) && !isNaN(safeFloat(order.lng))) return order;
    const eq = order.equipmentId ? (state.equipment || []).find(item => item.id === order.equipmentId && !item.deletedAt) : null;
    const node = order.nodeId ? (state.nodes || []).find(item => item.id === order.nodeId && !item.deletedAt) : null;
    const lat = safeFloat(eq?.lat ?? node?.lat);
    const lng = safeFloat(eq?.lng ?? node?.lng);
    if (isNaN(lat) || isNaN(lng)) return order;
    order.lat = lat;
    order.lng = lng;
    if (!String(order.detailLocation || '').trim()) order.detailLocation = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    return order;
}

function addEquipmentStopFromMap(eqId) {
    if (!canManagePlanStops()) return notify('Solo Administrador o Soporte puede agregar paradas', 'err');
    if (!selectedTechId) {
        notify('Primero selecciona un tecnico o plan general', 'err');
        return;
    }
    const eq = (state.equipment || []).find(item => item.id === eqId);
    if (!eq) return;
    const day = selectedTechId === SHARED_PLAN_ID ? 'general' : selectedDay;
    const stops = getPlanStops(day);
    if (stops.some(stop => stop.equipmentId === eq.id)) {
        notify('Esa antena ya esta en este plan', 'err');
        return;
    }

    const groups = getEquipmentPlanDetailGroups(eq.id);
    const activeDetails = groups.antenna.map(w => w.id);
    const linkedNodeStops = buildLinkedNodeStops(eq, null, selectedTechId, '', day);

    getPlanStopsRef(selectedTechId, day).push({
        id: gid('p'),
        type: 'equipment',
        equipmentId: eq.id,
        linkedNodeIds: typeof getEquipmentLinkedNodeIds === 'function' ? getEquipmentLinkedNodeIds(eq.id) : (Array.isArray(eq.linkedNodeIds) ? eq.linkedNodeIds : []),
        includeLinkedNodeDetails: false,
        name: eq.name,
        lat: safeFloat(eq.lat),
        lng: safeFloat(eq.lng),
        detailIds: activeDetails,
        notes: '',
        siteStatus: 'pendiente',
        planJoinedAt: new Date().toISOString(),
        createdAt: new Date().toISOString()
    }, ...linkedNodeStops);

    selectedDay = day;
    document.getElementById('plan-day').value = day;
    if (typeof savePlanificarOfflineSnapshot === 'function') savePlanificarOfflineSnapshot();
    renderPlan();
    if (linkedNodeStops.length) {
        const nodeNames = linkedNodeStops.map(s => s.name).join(', ');
        notify(`${eq.name} y sus ${linkedNodeStops.length} nodo(s) vinculados agregados al plan (${nodeNames})`);
    } else {
        notify(`${eq.name} agregado como parada`);
    }
    Promise.resolve(saveDB()).then(saved => {
        if (saved === false) notify('No se pudo guardar la parada en la nube.', 'err');
        else if (typeof savePlanificarOfflineSnapshot === 'function') savePlanificarOfflineSnapshot();
    }).catch(() => {});
}

function addNodeStopFromMap(nodeId) {
    if (!canManagePlanStops()) return notify('Solo Administrador o Soporte puede agregar paradas', 'err');
    if (!selectedTechId) {
        notify('Primero selecciona un tecnico o plan general', 'err');
        return;
    }
    const node = (state.nodes || []).find(item => item.id === nodeId && !item.deletedAt);
    if (!node) return;
    const day = selectedTechId === SHARED_PLAN_ID ? 'general' : selectedDay;
    const stops = getPlanStops(day);
    if (stops.some(stop => stop.nodeId === node.id)) {
        notify('Ese pueblo ya esta en este plan', 'err');
        return;
    }
    const details = sortDetailsByPriority((state.workOrders || []).filter(order => isPendingPlanDetail(order) && order.nodeId === node.id));
    getPlanStopsRef(selectedTechId, day).push({
        id: gid('p'),
        type: 'node',
        nodeId: node.id,
        equipmentId: '',
        name: getNodeLabel(node),
        lat: safeFloat(node.lat),
        lng: safeFloat(node.lng),
        region: node.region || node.zone || getNearestRegion(node.lat, node.lng) || '',
        detailIds: details.map(detail => detail.id),
        notes: '',
        siteStatus: 'pendiente',
        planJoinedAt: new Date().toISOString(),
        createdAt: new Date().toISOString()
    });
    selectedDay = day;
    document.getElementById('plan-day').value = day;
    if (typeof savePlanificarOfflineSnapshot === 'function') savePlanificarOfflineSnapshot();
    renderPlan();
    notify(`${getNodeLabel(node)} agregado como parada`);
    Promise.resolve(saveDB()).then(saved => {
        if (saved === false) notify('No se pudo guardar la parada en la nube.', 'err');
        else if (typeof savePlanificarOfflineSnapshot === 'function') savePlanificarOfflineSnapshot();
    }).catch(() => {});
}

function removeStopFromFullscreen(day, stopId) {
    if (!canManagePlanStops()) return notify('Solo Administrador o Soporte puede eliminar paradas', 'err');
    const stop = getPlanStopsRef(selectedTechId, day).find(item => item.id === stopId && !item.deletedAt);
    if (!stop) return;
    setDeletedAudit(stop, 'elimino parada desde mapa');
    if (typeof savePlanificarOfflineSnapshot === 'function') savePlanificarOfflineSnapshot();
    renderPlan();
    setTimeout(() => renderPlanFullscreenMap(true), 160);
    notify('Parada quitada del plan');
    Promise.resolve(saveDB()).then(saved => {
        if (saved === false) notify('No se pudo guardar el cambio en la nube.', 'err');
        else if (typeof savePlanificarOfflineSnapshot === 'function') savePlanificarOfflineSnapshot();
    }).catch(() => {});
}

const _pendingDetailFetchIds = new Set();
let _debouncedRenderPlanDaysTimer = null;

function _scheduleDebouncedRenderPlanDays() {
    if (_debouncedRenderPlanDaysTimer) return;
    _debouncedRenderPlanDaysTimer = setTimeout(() => {
        _debouncedRenderPlanDaysTimer = null;
        if (typeof renderPlanDays === 'function') renderPlanDays();
        if (typeof updateTechnicianMobileBellBadge === 'function') updateTechnicianMobileBellBadge();
    }, 180);
}

function getStopDetails(stop) {
    if (!stop) return [];
    const ids = new Set(stop.detailIds || []);
    const details = new Map();

    // 1. Incorporar detalles embebidos directamente en la parada si existen
    if (Array.isArray(stop.details)) {
        stop.details.forEach(d => {
            if (d && d.id && !d.deletedAt) {
                details.set(d.id, d);
            }
        });
    }

    // 2. Incorporar desde state.workOrders
    const stopNameNorm = (!stop.nodeId && !stop.equipmentId) ? normalizeName(stop.name || stop.town || '') : '';
    (state.workOrders || []).forEach(w => {
        if (!w || w.deletedAt) return;
        const explicitLink = ids.has(w.id);
        if (isResidentialNewInstallation(w) && !explicitLink) return;
        const isNetworkOnly = w.detailKind === 'network';
        if (isNetworkOnly && !explicitLink) return;
        const matchesEquipment = stop.equipmentId && !w.nodeId && w.equipmentId === stop.equipmentId;
        const matchesNode = stop.nodeId && w.nodeId === stop.nodeId;
        const matchesManualTown = Boolean(
            stopNameNorm &&
            (
                (w.nodeName && normalizeName(w.nodeName) === stopNameNorm) ||
                (w.town && normalizeName(w.town) === stopNameNorm)
            )
        );

        const isResolved = ['completada', 'no_realizado'].includes(w.status || '');
        const resolvedInThisPlan = isResolved && wasDetailResolvedDuringStop(w, stop);
        const isPlanRelevant = isPendingPlanDetail(w);

        // detailIds es la asignacion persistida de esta parada. No debe
        // desaparecer si despues cambia la antena, el pueblo o la ubicacion.
        if (explicitLink || ((matchesEquipment || matchesNode || matchesManualTown) && (isPlanRelevant || resolvedInThisPlan))) {
            details.set(w.id, w);
        }
    });

    // 3. Si hay IDs explícitos faltantes, recuperar del caché persistente global de órdenes
    if (ids.size > 0 && details.size < ids.size && typeof getGlobalWorkOrdersCache === 'function') {
        const globalCache = getGlobalWorkOrdersCache();
        ids.forEach(id => {
            if (!details.has(id) && globalCache[id] && !globalCache[id].deletedAt) {
                const cachedOrder = globalCache[id];
                details.set(id, cachedOrder);
                if (Array.isArray(state.workOrders) && !state.workOrders.some(w => w.id === id)) {
                    state.workOrders.push(cachedOrder);
                }
            }
        });
    }

    // 4. Si aún faltan IDs explícitos, solicitar recuperación transparente en segundo plano
    if (ids.size > 0 && details.size < ids.size && typeof findOrFetchWorkOrder === 'function') {
        ids.forEach(id => {
            if (!details.has(id) && !_pendingDetailFetchIds.has(id)) {
                _pendingDetailFetchIds.add(id);
                findOrFetchWorkOrder(id).then(fetched => {
                    _pendingDetailFetchIds.delete(id);
                    if (fetched) {
                        if (typeof saveWorkOrdersToGlobalCache === 'function') {
                            saveWorkOrdersToGlobalCache([fetched]);
                        }
                        _scheduleDebouncedRenderPlanDays();
                    }
                }).catch(() => {
                    _pendingDetailFetchIds.delete(id);
                });
            }
        });
    }

    // Mantener la memoria global actualizada con todos los detalles confirmados
    if (details.size > 0 && typeof saveWorkOrdersToGlobalCache === 'function') {
        saveWorkOrdersToGlobalCache(Array.from(details.values()));
    }

    return typeof sortDetailsByPriority === 'function'
        ? sortDetailsByPriority(Array.from(details.values()))
        : Array.from(details.values());
}

function getStopProgress(stop) {
    const details = getStopDetails(stop);
    const countableDetails = details.filter(detail => !isNonRealDetailCategory(detail?.category));
    const total = countableDetails.length;
    const done = countableDetails.filter(detail => isDetailCompletedInStop(detail, stop)).length;
    const pending = total - done;
    const hasPendingInformational = details.some(detail => isNonRealDetailCategory(detail?.category) && isDetailPendingInStop(detail, stop));
    const complete = details.length
        ? (pending === 0 && !hasPendingInformational)
        : stop.siteStatus === 'hecho';
    return { total, done, pending, complete };
}

function getVisibleStopNotes(stop, details = getStopDetails(stop)) {
    let note = String(stop.notes || '').trim();
    if (!note) return '';
    if (/undefined/i.test(note)) {
        const fallbackName = (stop.name && stop.name.toLowerCase() !== 'parada' && stop.name.toLowerCase() !== 'undefined') ? stop.name : (stop.town || '');
        if (fallbackName) {
            note = note.replace(/:\s*undefined(\s*\(Pueblo registrado\))?/gi, `: ${fallbackName} (Pueblo registrado)`).replace(/\bundefined\b/gi, fallbackName).trim();
        } else {
            note = note.replace(/:\s*undefined(\s*\(Pueblo registrado\))?/gi, '').replace(/\bundefined\b/gi, '').trim();
        }
    }
    const duplicatedAsDetail = (details || []).some(detail => String(detail.title || '').trim().toLowerCase() === note.toLowerCase());
    return duplicatedAsDetail ? '' : note;
}

function getStopAdminStatus(stop, progress) {
    if (stop.adminReleasedAt) return { text: 'Salida dada', cls: 'bg2' };
    if (progress.complete) return { text: 'Listo para salida', cls: 'bty' };
    if (stop.startedAt) return { text: 'En proceso', cls: 'bc' };
    return { text: 'Pendiente', cls: 'bty' };
}

function formatPlanDateTime(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' });
}

function getVisibleStopIndexForAction(day, key) {
    const stops = getPlanStopsForView(day);
    if (typeof key === 'number') return key;
    const numeric = Number(key);
    if (Number.isInteger(numeric) && numeric >= 0 && !stops.some(stop => stop.id === key)) return numeric;
    return stops.findIndex(stop => stop.id === key);
}

async function moveStop(day, key, dir) {
    const ref = getPlanStopsRef(selectedTechId, day);
    const stops = getPlanStopsForView(day);
    const index = getVisibleStopIndexForAction(day, key);
    const next = index + dir;
    if (index < 0) return;
    if (next < 0 || next >= stops.length) return;
    const currentIndex = ref.findIndex(stop => stop.id === stops[index].id);
    const nextIndex = ref.findIndex(stop => stop.id === stops[next].id);
    if (currentIndex < 0 || nextIndex < 0) return;
    [ref[currentIndex], ref[nextIndex]] = [ref[nextIndex], ref[currentIndex]];
    const ok = await saveDB();
    if (!ok) notify('No se pudo guardar el nuevo orden.', 'err');
    renderPlan();
}

async function setStopOrder(day, key, value) {
    const ref = getPlanStopsRef(selectedTechId, day);
    const stops = getPlanStopsForView(day);
    const index = getVisibleStopIndexForAction(day, key);
    if (index < 0) return;
    const target = Math.max(0, Math.min(stops.length - 1, parseInt(value, 10) - 1));
    if (isNaN(target) || target === index) {
        renderPlan();
        return;
    }
    const stop = stops[index];
    const actualIndex = ref.findIndex(item => item.id === stop.id);
    if (actualIndex < 0) return;
    ref.splice(actualIndex, 1);
    const targetStop = stops[target];
    const actualTarget = ref.findIndex(item => item.id === targetStop.id);
    const insertAt = actualTarget < 0 ? ref.length : actualTarget + (target > index ? 1 : 0);
    ref.splice(insertAt, 0, stop);
    const ok = await saveDB();
    if (!ok) notify('No se pudo guardar el nuevo orden.', 'err');
    renderPlan();
}

async function setMapStopOrder(day, stopId, value) {
    const ref = getPlanStopsRef(selectedTechId, day);
    const stops = visibleStops(ref);
    const index = stops.findIndex(stop => stop.id === stopId);
    if (index < 0) return;
    const target = Math.max(0, Math.min(stops.length - 1, parseInt(value, 10) - 1));
    if (isNaN(target) || target === index) {
        renderPlanMap();
        return;
    }
    const stop = stops[index];
    const actualIndex = ref.findIndex(item => item.id === stop.id);
    if (actualIndex < 0) return;
    ref.splice(actualIndex, 1);
    const targetStop = stops[target];
    const actualTarget = ref.findIndex(item => item.id === targetStop.id);
    const insertAt = actualTarget < 0 ? ref.length : actualTarget + (target > index ? 1 : 0);
    ref.splice(insertAt, 0, stop);
    const ok = await saveDB();
    if (!ok) { notify('No se pudo guardar el nuevo orden.', 'err'); return; }
    renderPlanDays();
    renderPlanSummary();
    renderPlanMap();
    notify('Orden de paradas guardado');
}

async function deleteStop(day, id) {
    if (!canManagePlanStops()) return notify('Solo un administrador o soporte puede eliminar paradas de la ruta', 'err');
    const strId = String(id ?? '');

    const currentPlan = typeof getSelectedGeneralPlan === 'function' ? getSelectedGeneralPlan() : null;
    let stop = null;
    let parentPlan = currentPlan;

    // 1. Buscar en el plan general actualmente seleccionado
    if (currentPlan && Array.isArray(currentPlan.stops)) {
        stop = currentPlan.stops.find(s => String(s.id) === strId && !s.deletedAt);
    }
    // 2. Buscar en getPlanStopsRef
    if (!stop) {
        const ref = getPlanStopsRef(selectedTechId, day);
        if (Array.isArray(ref)) {
            stop = ref.find(s => String(s.id) === strId && !s.deletedAt);
        }
    }
    // 3. Buscar en todos los planes generales registrados
    if (!stop) {
        (typeof getGeneralPlans === 'function' ? getGeneralPlans() : []).forEach(p => {
            const found = (p.stops || []).find(s => String(s.id) === strId && !s.deletedAt);
            if (found) {
                stop = found;
                parentPlan = p;
            }
        });
    }
    if (!stop) return notify('No se encontró la parada a eliminar', 'err');

    const stopType = stop.type === 'equipment' ? 'Antena' : (stop.type === 'node' ? 'Pueblo' : 'Parada');
    const stopName = stop.name || 'esta parada';
    const planName = parentPlan?.name || currentPlan?.name || 'la ruta';

    const ok = await askConfirmation({
        title: 'Eliminar parada de la ruta',
        message: `¿Estás seguro de quitar “${stopName}” (${stopType}) de la ruta “${planName}”?\n\nLos reportes, órdenes y detalles registrados para este sitio se conservarán intactos.`,
        confirmText: 'Sí, eliminar de la ruta',
        cancelText: 'Cancelar',
        tone: 'danger'
    });
    if (!ok) return;

    setDeletedAudit(stop, `eliminó ${stopType.toLowerCase()} "${stopName}" de la ruta`);

    // Quitar del array activo de paradas del plan
    if (parentPlan && Array.isArray(parentPlan.stops)) {
        parentPlan.stops = parentPlan.stops.filter(s => String(s.id) !== strId);
    }
    const dayStops = getPlanStopsRef(selectedTechId, day);
    if (Array.isArray(dayStops)) {
        const filteredDayStops = dayStops.filter(s => String(s.id) !== strId);
        if (filteredDayStops.length !== dayStops.length) {
            dayStops.splice(0, dayStops.length, ...filteredDayStops);
        }
    }
    if (state?.weekPlan && typeof state.weekPlan === 'object') {
        Object.values(state.weekPlan).forEach(entry => {
            if (!entry || typeof entry !== 'object') return;
            if (Array.isArray(entry._generalPlans)) {
                entry._generalPlans.forEach(p => {
                    if (p && Array.isArray(p.stops)) p.stops = p.stops.filter(s => String(s.id) !== strId);
                });
            }
            if (Array.isArray(entry[day])) {
                entry[day] = entry[day].filter(s => String(s.id) !== strId);
            }
        });
    }

    const saved = await saveDB();
    if (!saved) return;
    renderPlan();
    notify(`Se quitó “${stopName}” de la ruta ✓`);
}

function openRegisterStopAsNodeModal(stopId) {
    if (!canManagePlanStops()) return notify('Solo un administrador o soporte puede registrar nuevos pueblos', 'err');

    const currentPlan = typeof getSelectedGeneralPlan === 'function' ? getSelectedGeneralPlan() : null;
    let stop = null;
    if (currentPlan && Array.isArray(currentPlan.stops)) {
        stop = currentPlan.stops.find(s => s.id === stopId && !s.deletedAt);
    }
    if (!stop) {
        (typeof getGeneralPlans === 'function' ? getGeneralPlans() : []).forEach(p => {
            const found = (p.stops || []).find(s => s.id === stopId && !s.deletedAt);
            if (found) stop = found;
        });
    }
    if (!stop) return notify('No se encontró la parada para registrar', 'err');

    const modal = document.getElementById('register-node-from-stop-mo');
    if (!modal) return;

    const stopPos = getStopCurrentPosition(stop);
    const lat = !isNaN(stopPos.lat) ? stopPos.lat.toFixed(5) : (!isNaN(stop.lat) ? Number(stop.lat).toFixed(5) : '');
    const lng = !isNaN(stopPos.lng) ? stopPos.lng.toFixed(5) : (!isNaN(stop.lng) ? Number(stop.lng).toFixed(5) : '');

    let initialTown = '';
    if (stop.name && stop.name.trim().toLowerCase() !== 'parada') {
        initialTown = stop.name.trim();
    } else if (stop.notes && !stop.notes.startsWith('Parada')) {
        initialTown = stop.notes.replace(/^[^:]+:\s*/, '').replace(/\s*\(Pueblo registrado\)/i, '').trim();
    }

    const existingCodes = (state.nodes || []).map(n => {
        const m = String(n.nodeCode || '').match(/^R(\d+)$/i);
        return m ? parseInt(m[1], 10) : 0;
    });
    const maxCode = existingCodes.length ? Math.max(...existingCodes) : 0;
    const nextCode = 'R' + (maxCode + 1);

    const stopIdInput = document.getElementById('reg-node-stop-id');
    const townInput = document.getElementById('reg-node-town');
    const codeInput = document.getElementById('reg-node-code');
    const coordsInput = document.getElementById('reg-node-coords');

    if (stopIdInput) stopIdInput.value = stop.id;
    if (townInput) townInput.value = String(initialTown || '').trim().toLocaleUpperCase('es-MX');
    if (codeInput) codeInput.value = String(nextCode || '').trim().toLocaleUpperCase('es-MX');
    if (coordsInput) coordsInput.value = (lat && lng) ? `${lat}, ${lng}` : '';

    const eqSelect = document.getElementById('reg-node-eq');
    if (eqSelect) {
        eqSelect.innerHTML = '<option value="">-- Sin antena matriz vinculada --</option>' +
            (state.equipment || []).filter(e => !e.deletedAt).map(e => `<option value="${escapeAttr(e.id)}">${escapeHtml(e.name)}</option>`).join('');
        if (stop.equipmentId) eqSelect.value = stop.equipmentId;
    }

    OM('register-node-from-stop-mo');
    setTimeout(() => document.getElementById('reg-node-town')?.focus(), 80);
}

async function saveNewNodeFromStop() {
    if (!canManagePlanStops()) return notify('Solo un administrador o soporte puede registrar nuevos pueblos', 'err');
    const stopId = document.getElementById('reg-node-stop-id')?.value;
    const town = String(document.getElementById('reg-node-town')?.value || '').trim().toLocaleUpperCase('es-MX');
    const nodeCode = String(document.getElementById('reg-node-code')?.value || '').trim().toLocaleUpperCase('es-MX');
    const zone = document.getElementById('reg-node-zone')?.value || 'general';
    const coordsRaw = document.getElementById('reg-node-coords')?.value?.trim();
    const eqId = document.getElementById('reg-node-eq')?.value || null;

    if (!town) return notify('Por favor escribe el nombre del pueblo o comunidad', 'err');
    if (!nodeCode) return notify('Por favor ingresa la clave del pueblo (ej. R225)', 'err');

    let lat = 17.55;
    let lng = -99.50;
    if (coordsRaw) {
        const parts = coordsRaw.split(/[,;\s]+/).map(Number);
        if (parts.length >= 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
            lat = parts[0];
            lng = parts[1];
        }
    }

    // Verificar si ya existe pueblo con ese nombre o clave
    const duplicate = (state.nodes || []).find(n => !n.deletedAt && (normalizeName(n.nodeCode) === normalizeName(nodeCode) || normalizeName(n.town) === normalizeName(town)));
    if (duplicate) {
        const ok = await askConfirmation({
            title: 'Pueblo ya registrado',
            message: `Ya existe el pueblo “${duplicate.town}” con clave ${duplicate.nodeCode}. ¿Deseas vincular esta parada a dicho pueblo?`,
            confirmText: 'Vincular a existente',
            cancelText: 'Corregir datos'
        });
        if (!ok) return;

        const currentPlan = typeof getSelectedGeneralPlan === 'function' ? getSelectedGeneralPlan() : null;
        let targetStop = null;
        if (currentPlan && Array.isArray(currentPlan.stops)) {
            targetStop = currentPlan.stops.find(s => s.id === stopId);
        }
        if (targetStop) {
            targetStop.nodeId = duplicate.id;
            targetStop.type = 'node';
            targetStop.name = duplicate.town || duplicate.name;
            await saveDB();
            CM('register-node-from-stop-mo');
            renderPlan();
            return notify(`Parada vinculada al pueblo existente “${duplicate.town}” ✓`);
        }
    }

    const newNode = {
        id: (typeof gid === 'function' ? gid('nd') : 'nd_' + Date.now()),
        nodeCode: nodeCode.toLocaleUpperCase('es-MX'),
        town: town.toLocaleUpperCase('es-MX'),
        name: town.toLocaleUpperCase('es-MX'),
        zone,
        lat,
        lng,
        equipmentId: eqId || '',
        status: 'activo',
        notes: 'Registrado desde la planificación de ruta',
        createdAt: new Date().toISOString()
    };

    if (!Array.isArray(state.nodes)) state.nodes = [];
    state.nodes.push(newNode);

    if (typeof setCreatedAudit === 'function') {
        setCreatedAudit(newNode, 'registró nuevo pueblo desde ruta');
    }

    if (typeof saveRecord === 'function') {
        await saveRecord('nodes', newNode).catch(() => { });
    }

    // Vincular parada
    const currentPlan = typeof getSelectedGeneralPlan === 'function' ? getSelectedGeneralPlan() : null;
    let targetStop = null;
    if (currentPlan && Array.isArray(currentPlan.stops)) {
        targetStop = currentPlan.stops.find(s => s.id === stopId);
    }
    if (!targetStop) {
        (typeof getGeneralPlans === 'function' ? getGeneralPlans() : []).forEach(p => {
            const found = (p.stops || []).find(s => s.id === stopId);
            if (found) targetStop = found;
        });
    }
    if (targetStop) {
        targetStop.nodeId = newNode.id;
        targetStop.type = 'node';
        targetStop.name = newNode.town;
        targetStop.lat = lat;
        targetStop.lng = lng;
    }

    await saveDB();
    CM('register-node-from-stop-mo');
    renderPlan();
    notify(`Pueblo “${town}” registrado con clave ${newNode.nodeCode} y vinculado a la ruta ✓`);
}

async function clearAllPlanningContext() {
    const confirmed = await askConfirmation({ title: 'Eliminar toda la planificación', message: 'Se eliminarán todos los planes semanales y generales.', confirmText: 'Eliminar todo', cancelText: 'Cancelar', tone: 'danger' });
    if (!confirmed) return;
    Object.values(state.weekPlan || {}).forEach(plan => {
        if (!plan || typeof plan !== 'object') return;
        Object.values(plan).forEach(value => {
            if (Array.isArray(value)) value.forEach(stop => stop.deletedAt = new Date().toISOString());
        });
        if (Array.isArray(plan._generalPlans)) {
            plan._generalPlans.forEach(generalPlan => {
                generalPlan.deletedAt = new Date().toISOString();
                (generalPlan.stops || []).forEach(stop => stop.deletedAt = new Date().toISOString());
            });
        }
    });
    normalizeWeekPlan();
    selectedTechId = getInitialPlanTechId((state.technicians || []).filter(t => !t.deletedAt && t.estado !== 'inactivo'));
    selectedDay = selectedTechId === SHARED_PLAN_ID ? 'general' : getInitialDayForTech(selectedTechId);
    await saveDB();
    renderPlan();
    notify('Se elimino todo el contexto de planificacion');
}

function initPlanMap() {
    if (planMap || typeof L === 'undefined' || !document.getElementById('plan-map')) return;
    planMap = L.map('plan-map').setView([17.55, -99.50], 8);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap',
        maxZoom: 19
    }).addTo(planMap);
    setTimeout(() => planMap?.invalidateSize(), 100);
    renderPlanMap();
}

async function renderPlanMap() {
    if (!planMap) return;
    planRouteRenderAt = Date.now();
    const renderId = ++planRouteRenderId;
    if (planRouteLayer) {
        planMap.removeLayer(planRouteLayer);
        planRouteLayer = null;
    }
    planMarkers.forEach(m => planMap.removeLayer(m));
    planMarkers = [];
    planAntennaMarkers.forEach(m => planMap.removeLayer(m));
    planAntennaMarkers = [];

    // En "Vista del plan" solo se muestran las antenas y pueblos/nodos pertenecientes a este plan.
    const rawPoints = getPlanMapStops()
        .filter(s => !isNaN(safeFloat(s.lat)) && !isNaN(safeFloat(s.lng)))
        .map(s => ({
            lat: safeFloat(s.lat),
            lng: safeFloat(s.lng),
            name: s.name,
            id: s.id,
            equipmentId: s.equipmentId || '',
            nodeId: s.nodeId || '',
            type: s.type || '',
            day: s.mapDay || selectedDay,
            index: s.mapIndex,
            mapLabel: s.mapLabel || s.name,
            stop: s
        }));
    const points = ensureRoutePointsStartAtWiFiMex(rawPoints);

    if (!points.length) {
        planMap.setView([17.55, -99.50], 8);
        return;
    }

    points.forEach((p, i) => {
        const stopRef = p.stop || p;
        const stopLabel = p.isOrigin ? (p.name || 'WiFi-Mex') : getPlanMapStopDisplayName(stopRef);
        const marker = L.marker([p.lat, p.lng], {
            icon: makePlanStopMarkerIcon(p.isOrigin ? p : stopRef, i + 1)
        }).addTo(planMap);
        marker._planStopId = p.id;
        marker.bindTooltip(p.isOrigin ? `Base · ${stopLabel}` : `${i + 1}. ${stopLabel}`, { direction: 'top', offset: [0, -16] });
        marker.bindPopup(p.isOrigin ? `
            <div class="plan-map-popup">
                <strong>${escapeHtml(stopLabel)}</strong>
                <div style="font-size:11px;color:#0f766e;font-weight:700;margin-top:3px">Parada principal · Base de salida</div>
                <div style="font-size:11px;color:#64748b;margin-top:2px">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</div>
            </div>
        ` : (isTechnicianPlanView() ? `
            <div class="plan-map-popup plan-map-popup-wide">
                <strong>${i + 1}. ${escapeHtml(stopLabel)}</strong>
                <div style="font-size:11px;color:#64748b;margin:5px 0 9px">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</div>
                ${renderFullscreenStopDetails(p.stop)}
            </div>
        ` : `
            <div class="plan-map-popup">
                <strong>${escapeHtml(stopLabel)}</strong>
                ${renderMapStopDetailStats(p.stop)}
                <label>Orden</label>
                <div class="plan-popup-row">
                    <input id="map-order-${escapeAttr(p.id)}" class="stop-order-input" type="number" min="1" max="${points.length}" value="${i + 1}">
                    <button class="btn bsm bc" onclick="setMapStopOrder('${escapeAttr(p.day)}','${escapeAttr(p.id)}',document.getElementById('map-order-${escapeAttr(p.id)}').value)">Reordenar</button>
                </div>
            </div>
        `), { maxWidth: 420 });
        planMarkers.push(marker);
    });

    if (points.length > 1) {
        await drawRoadRoute(points, renderId);
    } else {
        fitPlanMapView(points);
    }
    // Limpiar timestamp al finalizar para permitir re-renders normales
    if (renderId === planRouteRenderId) planRouteRenderAt = 0;
}


function getOrderedRouteStops() {
    return getPlanMapStops()
        .map((stop, index) => ({
            ...stop,
            order: index + 1,
            lat: safeFloat(stop.lat),
            lng: safeFloat(stop.lng),
            details: getStopDetails(stop),
            progress: getStopProgress(stop)
        }))
        .filter(stop => !isNaN(stop.lat) && !isNaN(stop.lng));
}

let weeklyRouteSelectedDay = 'all';
let weeklyRouteListCollapsed = false;

function toggleRouteListFullscreen() {
    weeklyRouteListCollapsed = !weeklyRouteListCollapsed;
    const modal = document.querySelector('#plan-route-mo .route-full-modal');
    const btnLabel = document.getElementById('route-toggle-list-text');
    if (modal) {
        if (weeklyRouteListCollapsed) {
            modal.classList.add('map-maximized');
            if (btnLabel) btnLabel.textContent = 'Ver lista';
        } else {
            modal.classList.remove('map-maximized');
            if (btnLabel) btnLabel.textContent = 'Maximizar mapa';
        }
    }
    setTimeout(() => {
        if (routeFullMap) routeFullMap.invalidateSize();
    }, 120);
}

function getFilteredWeeklyRouteStops() {
    const allStops = getOrderedRouteStops();
    if (weeklyRouteSelectedDay === 'all') return allStops;
    return allStops.filter(s => (s.scheduledDate || 'unscheduled') === weeklyRouteSelectedDay);
}

function renderWeeklyRouteDayFilters(allStops) {
    const filterBox = document.getElementById('plan-route-day-filters');
    if (!filterBox) return;

    const dateCounts = new Map();
    allStops.forEach(s => {
        const key = s.scheduledDate || 'unscheduled';
        dateCounts.set(key, (dateCounts.get(key) || 0) + 1);
    });

    const sortedDates = [...dateCounts.keys()].sort((a, b) => {
        if (a === 'unscheduled') return 1;
        if (b === 'unscheduled') return -1;
        return a.localeCompare(b);
    });

    const pills = [
        `<button type="button" class="route-day-pill ${weeklyRouteSelectedDay === 'all' ? 'active' : ''}" onclick="selectWeeklyRouteDay('all')"><span>Todos los días</span><small>${allStops.length}</small></button>`,
        ...sortedDates.map(dateKey => {
            const count = dateCounts.get(dateKey) || 0;
            const label = dateKey === 'unscheduled' ? 'Sin fecha' : formatCalendarDate(dateKey);
            return `<button type="button" class="route-day-pill ${weeklyRouteSelectedDay === dateKey ? 'active' : ''}" onclick="selectWeeklyRouteDay('${escapeAttr(dateKey)}')"><span>${escapeHtml(label)}</span><small>${count}</small></button>`;
        })
    ];

    filterBox.innerHTML = pills.join('');
}

function selectWeeklyRouteDay(dayKey) {
    weeklyRouteSelectedDay = dayKey;
    const allStops = getOrderedRouteStops();
    renderWeeklyRouteDayFilters(allStops);
    renderWeeklyRouteView();
    const filteredStops = getFilteredWeeklyRouteStops();
    renderRouteFullMap(filteredStops);
}

function renderWeeklyRouteView() {
    const allStops = getOrderedRouteStops();
    const stops = getFilteredWeeklyRouteStops();
    const tech = getSelectedTech();
    const generalPlan = getSelectedGeneralPlan();
    const totalDetails = stops.reduce((sum, stop) => sum + stop.progress.total, 0);
    const pendingDetails = stops.reduce((sum, stop) => sum + stop.progress.pending, 0);
    const doneDetails = totalDetails - pendingDetails;
    const feasibility = calculateDayRouteFeasibility(stops);

    const dayLabelStr = weeklyRouteSelectedDay === 'all'
        ? 'Todos los días'
        : (weeklyRouteSelectedDay === 'unscheduled' ? 'Sin fecha asignada' : formatCalendarDate(weeklyRouteSelectedDay));

    const label = selectedTechId === SHARED_PLAN_ID
        ? `${tech?.nombre || 'Plan general compartido'} - ${generalPlan?.name || 'Plan general'} (${dayLabelStr})`
        : `${tech?.nombre || 'Tecnico'} - ${dayLabelStr}`;

    const subEl = document.getElementById('plan-route-sub');
    if (subEl) {
        subEl.innerHTML = `
            <span>${escapeHtml(label)}</span>
            <span>${stops.length} paradas</span>
            <span>${totalDetails} detalles</span>
            <span>${pendingDetails} pendientes</span>
            <span>${doneDetails} hechos</span>
        `;
    }

    const statsEl = document.getElementById('plan-route-day-stats');
    if (statsEl) {
        statsEl.innerHTML = `
            <span>~${feasibility.totalKm} km</span> · 
            <span>~${feasibility.travelFormatted} traslado</span> · 
            <span>Jornada: <b>~${feasibility.workdayFormatted}</b></span> · 
            <span class="badge ${feasibility.statusClass}">${feasibility.statusLabel}</span>
        `;
    }

    renderWeeklyRouteList(stops);
}

/* ==========================================================================
   COBERTURA DE PUEBLOS: MONITOREO DE >80% COMPLETADOS Y SIN ATENCIÓN
   ========================================================================== */
let townsCoverageCurrentTab = 'covered'; // 'covered' | 'unattended'
let townsCoverageSearchQuery = '';
let townsCoverageUrgencyFilter = 'all'; // 'all' | 'nunca' | 'critica' | 'alta' | 'media' | 'baja'

function getTownUrgencyInfo(item) {
    if (!item || !item.isUnattended) return null;
    let days = 0;
    if (item.oldestPendingDate) {
        const d = new Date(item.oldestPendingDate);
        if (!isNaN(d.getTime())) {
            const diffMs = Date.now() - d.getTime();
            days = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
        }
    }

    let baseLevel = 'baja';
    let baseRank = 1;
    let icon = '🔵';
    let label = 'Urgencia Baja';
    let shortLabel = 'Baja';
    let badgeClass = 'urgency-baja';
    let color = '#2563eb';

    if (days >= 30) {
        baseLevel = 'critica';
        baseRank = 4;
        icon = '🚨';
        label = 'Urgencia Crítica';
        shortLabel = 'Crítica';
        badgeClass = 'urgency-critica';
        color = '#dc2626';
    } else if (days >= 14) {
        baseLevel = 'alta';
        baseRank = 3;
        icon = '⚠️';
        label = 'Urgencia Alta';
        shortLabel = 'Alta';
        badgeClass = 'urgency-alta';
        color = '#ea580c';
    } else if (days >= 7) {
        baseLevel = 'media';
        baseRank = 2;
        icon = '⏳';
        label = 'Urgencia Media';
        shortLabel = 'Media';
        badgeClass = 'urgency-media';
        color = '#d97706';
    }

    // Clasificación especial para los que NUNCA se han atendido (solo si tiene detalles registrados)
    const isNever = Boolean(item.isNeverAttended || (item.completed === 0 && Number(item.total) > 0));
    if (isNever) {
        return {
            level: 'nunca',
            timeLevel: baseLevel,
            isNeverAttended: true,
            rank: 5,
            days,
            icon: '⛔',
            timeIcon: icon,
            label: 'Nunca atendido',
            shortLabel: 'Nunca atendido',
            badgeClass: 'urgency-nunca',
            color: '#b91c1c'
        };
    }

    return {
        level: baseLevel,
        timeLevel: baseLevel,
        isNeverAttended: false,
        rank: baseRank,
        days,
        icon,
        timeIcon: icon,
        label,
        shortLabel,
        badgeClass,
        color
    };
}

function formatTimeAgoCustom(dateString) {
    if (!dateString) return 'Sin fecha registrada';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return 'Fecha inválida';
    const now = new Date();
    const diffMs = now - date;
    if (diffMs < 0) return 'Reciente';
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    if (diffMinutes < 60) return `Hace ${Math.max(1, diffMinutes)} min`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `Hace ${diffHours} h`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return 'Hace 1 día';
    if (diffDays < 7) return `Hace ${diffDays} días`;
    const diffWeeks = Math.floor(diffDays / 7);
    if (diffWeeks === 1) return 'Hace 1 semana';
    if (diffWeeks < 5) return `Hace ${diffWeeks} semanas`;
    const diffMonths = Math.floor(diffDays / 30);
    if (diffMonths === 1) return 'Hace 1 mes';
    if (diffMonths < 12) return `Hace ${diffMonths} meses`;
    const diffYears = Math.floor(diffDays / 365);
    return `Hace ${diffYears} año${diffYears === 1 ? '' : 's'}`;
}

function isPhysicalCoverageOrder(w) {
    if (!w || w.deletedAt) return false;
    if (w.detailKind === 'network' || w.detail_kind === 'network') return false;
    const cat = String(w.category || '').trim().toLowerCase();
    if (/_red$|^red_/.test(cat)) return false;
    if (typeof isNonRealDetailCategory === 'function' ? isNonRealDetailCategory(cat) : cat === 'antena_inalambrica_proposito') return false;
    return true;
}

function calculateTownCoverageData() {
    const nodes = (state.nodes || []).filter(n => n && !n.deletedAt);
    const workOrders = (state.workOrders || []).filter(isPhysicalCoverageOrder);

    // Mapeo por ID de nodo (solo detalles físicos, nunca de red)
    const townStats = nodes.map(node => {
        const id = node.id;
        const code = String(node.nodeCode || '').trim().toLocaleUpperCase('es-MX');
        const townName = String(node.town || node.name || code || 'PUEBLO SIN NOMBRE').trim().toLocaleUpperCase('es-MX');
        const zone = node.zone || node.region || '';

        // 1. Obtener detalles directamente asociados en memoria
        const nodeOrders = workOrders.filter(w => w.nodeId === id || (code && w.nodeCode === code));

        let total = nodeOrders.length;
        let completed = nodeOrders.filter(w => ['completada', 'no_realizado', 'done'].includes(w.status || '')).length;
        let pending = Math.max(0, total - completed);

        // Si el catálogo precargado en node tiene estadísticas del servidor más completas, utilizarlas como base
        if (Number.isFinite(Number(node.mapDetailTotal)) && Number(node.mapDetailTotal) > total) {
            total = Number(node.mapDetailTotal);
            completed = Math.max(completed, Number(node.mapDetailResolved) || 0);
            pending = Math.max(0, total - completed);
        }

        // Determinar fecha del detalle más antiguo pendiente / sin atención
        let oldestPendingDate = node.mapOldestPendingAt || null;
        let latestResolvedDate = node.mapLatestResolvedAt || null;
        nodeOrders.forEach(w => {
            const isResolved = ['completada', 'no_realizado', 'done'].includes(w.status || '');
            const dateVal = w.updatedAt || w.updated_at || w.createdAt || w.created_at;
            if (!isResolved) {
                if (dateVal) {
                    if (!oldestPendingDate || new Date(dateVal) < new Date(oldestPendingDate)) {
                        oldestPendingDate = dateVal;
                    }
                }
            } else {
                if (dateVal) {
                    if (!latestResolvedDate || new Date(dateVal) > new Date(latestResolvedDate)) {
                        latestResolvedDate = dateVal;
                    }
                }
            }
        });

        // Si no hay detalles pero el nodo tiene createdAt, usarlo como referencia secundaria
        if (!oldestPendingDate && (node.createdAt || node.created_at)) {
            oldestPendingDate = node.createdAt || node.created_at;
        }

        const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
        const hasCompleted = completed > 0;
        const isCovered80 = hasCompleted && total > 0 && (completed / total) >= 0.8;
        const effectivePending = Math.max(pending, Number(node.mapUnattendedCount) || 0);
        const hasRegisteredDetails = total > 0 || nodeOrders.length > 0 || (Number(node.mapDetailTotal) > 0);
        const isNeverAttended = hasRegisteredDetails && completed === 0 && (effectivePending > 0 || total > 0);
        const isUnattended = hasRegisteredDetails && effectivePending > 0 && !isCovered80;

        const townObj = {
            id,
            node,
            code,
            townName,
            zone,
            total,
            completed,
            pending: effectivePending,
            percentage,
            hasCompleted,
            isCovered80,
            isNeverAttended,
            isUnattended,
            oldestPendingDate,
            latestResolvedDate,
            lat: safeFloat(node.lat),
            lng: safeFloat(node.lng)
        };
        townObj.urgency = getTownUrgencyInfo(townObj);
        return townObj;
    });

    return townStats;
}

function renderTownsCoverageSection() {
    const allData = calculateTownCoverageData();
    const coveredList = allData.filter(item => item.isCovered80);
    const unattendedList = allData.filter(item => item.isUnattended);

    if (!allData.length) return '';

    // Ordenar listas
    const sortedCovered = [...coveredList].sort((a, b) => b.percentage - a.percentage || b.completed - a.completed);
    const sortedUnattended = [...unattendedList].sort((a, b) => {
        const rankA = a.urgency ? a.urgency.rank : 0;
        const rankB = b.urgency ? b.urgency.rank : 0;
        if (rankB !== rankA) return rankB - rankA;
        const timeA = a.oldestPendingDate ? new Date(a.oldestPendingDate).getTime() : 0;
        const timeB = b.oldestPendingDate ? new Date(b.oldestPendingDate).getTime() : 0;
        return timeA - timeB;
    });

    const previewCovered = sortedCovered.slice(0, 3);
    const previewUnattended = sortedUnattended.slice(0, 3);

    // Conteo por niveles de urgencia
    const nuncaCount = unattendedList.filter(i => i.isNeverAttended || i.urgency?.level === 'nunca').length;
    const criticaCount = unattendedList.filter(i => i.urgency?.level === 'critica' || i.urgency?.timeLevel === 'critica').length;
    const altaCount = unattendedList.filter(i => i.urgency?.level === 'alta' || i.urgency?.timeLevel === 'alta').length;
    const mediaCount = unattendedList.filter(i => i.urgency?.level === 'media' || i.urgency?.timeLevel === 'media').length;
    const bajaCount = unattendedList.filter(i => i.urgency?.level === 'baja' || i.urgency?.timeLevel === 'baja').length;

    const renderCard = (item, isCovered) => {
        const timeAgoText = formatTimeAgoCustom(item.oldestPendingDate);
        const resolvedAgoText = item.latestResolvedDate ? formatTimeAgoCustom(item.latestResolvedDate) : 'Sin fecha reciente';
        const hasCoords = !isNaN(item.lat) && !isNaN(item.lng);
        const isNever = !isCovered && Boolean(item.isNeverAttended || item.urgency?.level === 'nunca');
        const cardUrgencyClass = !isCovered && item.urgency ? `urgency-${item.urgency.level}` : '';
        return `
            <div class="town-coverage-card ${cardUrgencyClass}${isNever ? ' is-never-attended' : ''}">
                <div class="town-coverage-card-head">
                    <div class="town-coverage-card-title">
                        <strong title="${escapeAttr(item.townName)}">${escapeHtml(item.townName)}</strong>
                        <small>${escapeHtml(item.code ? item.code + ' · ' : '')}${escapeHtml(item.zone || 'Sin zona')}</small>
                    </div>
                    ${isCovered
                ? `<span class="town-coverage-badge badge-green">${item.percentage}% Hecho</span>`
                : (isNever
                    ? `<span class="town-coverage-badge urgency-nunca" title="Pueblo con detalles registrados que nunca ha recibido atención">⛔ Nunca atendido</span>`
                    : `<span class="town-coverage-badge ${item.urgency ? item.urgency.badgeClass : 'badge-red'}" title="${item.urgency ? item.urgency.label + ' (' + item.urgency.days + ' días sin atención)' : 'Sin atención'}">${item.urgency ? item.urgency.icon + ' ' + item.urgency.label : 'Sin atención'}</span>`)
            }
                </div>
                ${isCovered ? `
                    <div class="town-coverage-progress-wrap">
                        <div class="town-coverage-progress-fill" style="width:${item.percentage}%"></div>
                    </div>
                    <div class="town-coverage-metrics-row">
                        <span>Avance: <b>${item.completed} de ${item.total}</b></span>
                        <span>Faltan: <b>${item.pending}</b></span>
                    </div>
                    <div class="town-coverage-resolved-wait" style="margin-top:2px;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                            <polyline points="22 4 12 14.01 9 11.01"></polyline>
                        </svg>
                        <span>Último resuelto: <strong>${resolvedAgoText}</strong></span>
                    </div>
                ` : `
                    <div class="town-coverage-unattended-wait ${cardUrgencyClass}">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;color:inherit;flex-shrink:0;">
                            <circle cx="12" cy="12" r="10"></circle>
                            <polyline points="12 6 12 12 16 14"></polyline>
                        </svg>
                        <span>Sin atender: <strong>${timeAgoText}</strong> ${isNever ? `<span class="town-urgency-tag nunca">(Nunca atendido · ${item.urgency ? item.urgency.days : 0} d)</span>` : (item.urgency ? `<span class="town-urgency-tag">(${item.urgency.days} d)</span>` : '')}</span>
                    </div>
                    <div class="town-coverage-metrics-row" style="margin-top:2px;">
                        <span>Pendientes: <b>${item.pending} detalles</b> ${isNever ? '<small style="color:#b91c1c;font-weight:800;">(0 atendidos)</small>' : (item.completed > 0 ? `<small style="color:#64748b;font-weight:700;">(${item.completed} resueltos)</small>` : '')}</span>
                    </div>
                `}
                <div class="town-coverage-actions">
                    ${hasCoords ? `
                        <button type="button" class="btn bsm bgh" onclick="panPlanMapToActiveStop({lat:${item.lat},lng:${item.lng}})" title="Centrar este pueblo en el mapa">
                            📍 Mapa
                        </button>
                    ` : ''}
                    <button type="button" class="btn bsm bc" onclick="addNodeStopFromMap('${escapeAttr(item.id)}')" title="Agregar este pueblo al plan activo">
                        ＋ Plan
                    </button>
                </div>
            </div>
        `;
    };

    return `
        <div class="plan-towns-coverage-section">
            <div class="plan-towns-coverage-header">
                <div class="plan-towns-coverage-title-group">
                    <div class="plan-towns-coverage-icon">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11m16-11v11M8 14v4m4-4v4m4-4v4" />
                        </svg>
                    </div>
                    <div>
                        <div class="plan-towns-coverage-title">Cobertura y Atención de Pueblos</div>
                        <div class="plan-towns-coverage-subtitle">Pueblos con >80% de detalles físicos cubiertos y localidades esperando atención física</div>
                    </div>
                </div>
                <div class="plan-towns-coverage-header-actions">
                    <button type="button" class="plan-towns-pill-btn pill-covered" onclick="openTownsCoverageModal('covered')" title="Ver todos los pueblos con >80% completado">
                        <span class="pill-dot green"></span>
                        <span>>80% Cubierto: <b>${coveredList.length}</b></span>
                    </button>
                    <button type="button" class="plan-towns-pill-btn pill-unattended" onclick="openTownsCoverageModal('unattended', 'all')" title="Ver pueblos pendientes sin atención">
                        <span class="pill-dot red"></span>
                        <span>Sin atención: <b>${unattendedList.length}</b></span>
                    </button>
                    <button type="button" class="btn bsm bc" onclick="openTownsCoverageModal()" title="Abrir ventana completa de cobertura con búsqueda">
                        Ver todos y filtrar
                    </button>
                </div>
            </div>

            <div class="plan-towns-coverage-columns">
                <!-- Columna 1: >80% Cubierto -->
                <div class="plan-towns-col">
                    <div class="plan-towns-col-head">
                        <div class="plan-towns-col-title">
                            <span class="col-indicator green"></span>
                            <span>Más del 80% cubierto (${coveredList.length})</span>
                        </div>
                        <small style="font-size:11px;color:#15803d;font-weight:700;">Solo con detalles hechos</small>
                    </div>
                    <div class="plan-towns-cards-list">
                        ${previewCovered.length ? previewCovered.map(item => renderCard(item, true)).join('') : `
                            <div class="plan-towns-col-empty">
                                <span>No hay pueblos con >80% de avance completado aún.</span>
                            </div>
                        `}
                    </div>
                    ${coveredList.length > 3 ? `
                        <button type="button" class="plan-towns-col-more-btn" onclick="openTownsCoverageModal('covered')">
                            Ver todos los ${coveredList.length} pueblos cubiertos →
                        </button>
                    ` : ''}
                </div>

                <!-- Columna 2: Sin atención -->
                <div class="plan-towns-col">
                    <div class="plan-towns-col-head">
                        <div class="plan-towns-col-title">
                            <span class="col-indicator red"></span>
                            <span>Sin atención (${unattendedList.length})</span>
                        </div>
                        <div class="plan-towns-urgency-mini-tags">
                            ${nuncaCount > 0 ? `<button type="button" class="mini-urgency-tag tag-nunca" onclick="openTownsCoverageModal('unattended', 'nunca')" title="Pueblos con detalles registrados que nunca se han atendido">⛔ ${nuncaCount} Nunca atendidos</button>` : ''}
                            ${criticaCount > 0 ? `<button type="button" class="mini-urgency-tag tag-critica" onclick="openTownsCoverageModal('unattended', 'critica')" title="Ver pueblos con urgencia crítica (≥30 días)">🚨 ${criticaCount} Crítica</button>` : ''}
                            ${altaCount > 0 ? `<button type="button" class="mini-urgency-tag tag-alta" onclick="openTownsCoverageModal('unattended', 'alta')" title="Ver pueblos con urgencia alta (14-29 días)">⚠️ ${altaCount} Alta</button>` : ''}
                            ${mediaCount > 0 ? `<button type="button" class="mini-urgency-tag tag-media" onclick="openTownsCoverageModal('unattended', 'media')" title="Ver pueblos con urgencia media (7-13 días)">⏳ ${mediaCount} Media</button>` : ''}
                            ${bajaCount > 0 ? `<button type="button" class="mini-urgency-tag tag-baja" onclick="openTownsCoverageModal('unattended', 'baja')" title="Ver pueblos con urgencia baja (<7 días)">🔵 ${bajaCount} Baja</button>` : ''}
                        </div>
                    </div>
                    <div class="plan-towns-cards-list">
                        ${previewUnattended.length ? previewUnattended.map(item => renderCard(item, false)).join('') : `
                            <div class="plan-towns-col-empty">
                                <span>No hay pueblos con detalles pendientes sin atención.</span>
                            </div>
                        `}
                    </div>
                    ${unattendedList.length > 3 ? `
                        <button type="button" class="plan-towns-col-more-btn" onclick="openTownsCoverageModal('unattended')">
                            Ver todos los ${unattendedList.length} pueblos sin atención →
                        </button>
                    ` : ''}
                </div>
            </div>
        </div>
    `;
}

function ensureTownsCoverageModalMarkup() {
    let modal = document.getElementById('towns-coverage-mo');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'towns-coverage-mo';
        modal.className = 'mo plan-dialog-overlay';
        modal.innerHTML = `
            <div class="towns-coverage-modal">
                <header class="towns-coverage-head">
                    <div class="towns-coverage-title-group">
                        <div class="towns-coverage-icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11m16-11v11M8 14v4m4-4v4m4-4v4" />
                            </svg>
                        </div>
                        <div>
                            <h2>Cobertura de Pueblos</h2>
                            <p>Seguimiento operativo de detalles físicos por pueblo</p>
                        </div>
                    </div>
                    <button type="button" class="plan-dialog-close" onclick="CM('towns-coverage-mo')" aria-label="Cerrar ventana">✕</button>
                </header>

                <div class="towns-coverage-tabs">
                    <button type="button" class="towns-coverage-tab-btn active" id="tab-btn-covered" onclick="switchTownsCoverageTab('covered')">
                        <span>✓ Más del 80% cubierto</span>
                        <span class="towns-coverage-tab-count count-covered" id="badge-count-covered">0</span>
                    </button>
                    <button type="button" class="towns-coverage-tab-btn" id="tab-btn-unattended" onclick="switchTownsCoverageTab('unattended')">
                        <span>⚠️ Sin atención</span>
                        <span class="towns-coverage-tab-count count-unattended" id="badge-count-unattended">0</span>
                    </button>
                    <div style="margin-left:auto;padding-bottom:10px;">
                        <input id="towns-coverage-search" placeholder="Buscar pueblo o clave..." oninput="onTownsCoverageSearchInput(this.value)" style="box-sizing:border-box;height:34px;padding:0 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;width:210px;outline:none;">
                    </div>
                </div>

                <div class="towns-coverage-body" id="towns-coverage-content"></div>
            </div>
        `;
        document.body.appendChild(modal);
    }
    return modal;
}

function openTownsCoverageModal(tab = 'covered', urgencyFilter = 'all') {
    ensureTownsCoverageModalMarkup();
    townsCoverageCurrentTab = tab;
    townsCoverageUrgencyFilter = urgencyFilter || 'all';
    townsCoverageSearchQuery = '';
    const searchInput = document.getElementById('towns-coverage-search');
    if (searchInput) searchInput.value = '';
    updateTownsCoverageTabsUI();
    renderTownsCoverageContent();
    OM('towns-coverage-mo');
}

function switchTownsCoverageTab(tab) {
    townsCoverageCurrentTab = tab;
    townsCoverageUrgencyFilter = 'all';
    updateTownsCoverageTabsUI();
    renderTownsCoverageContent();
}

function setTownsCoverageUrgencyFilter(filter) {
    townsCoverageUrgencyFilter = filter || 'all';
    renderTownsCoverageContent();
}

function onTownsCoverageSearchInput(val) {
    townsCoverageSearchQuery = (val || '').toLowerCase().trim();
    renderTownsCoverageContent();
}

function updateTownsCoverageTabsUI() {
    const btnCovered = document.getElementById('tab-btn-covered');
    const btnUnattended = document.getElementById('tab-btn-unattended');
    if (btnCovered) btnCovered.classList.toggle('active', townsCoverageCurrentTab === 'covered');
    if (btnUnattended) btnUnattended.classList.toggle('active', townsCoverageCurrentTab === 'unattended');
}

function renderTownsCoverageContent() {
    const container = document.getElementById('towns-coverage-content');
    if (!container) return;

    const allData = calculateTownCoverageData();

    // 1. Pueblos con más del 80% cubierto (solo si tiene detalles completados)
    const coveredList = allData.filter(item => item.isCovered80);

    // 2. Pueblos que aún no se les ha dado atención (0 completados y con pendientes)
    const unattendedList = allData.filter(item => item.isUnattended);

    // Conteo por niveles de urgencia
    const criticaTotal = unattendedList.filter(i => i.urgency?.level === 'critica').length;
    const altaTotal = unattendedList.filter(i => i.urgency?.level === 'alta').length;
    const mediaTotal = unattendedList.filter(i => i.urgency?.level === 'media').length;
    const bajaTotal = unattendedList.filter(i => i.urgency?.level === 'baja').length;

    // Actualizar badges numéricos
    const badgeCovered = document.getElementById('badge-count-covered');
    const badgeUnattended = document.getElementById('badge-count-unattended');
    if (badgeCovered) badgeCovered.textContent = coveredList.length;
    if (badgeUnattended) badgeUnattended.textContent = unattendedList.length;

    let targetList = townsCoverageCurrentTab === 'covered' ? coveredList : unattendedList;

    // Filtrar por urgencia si estamos en pestaña sin atención
    if (townsCoverageCurrentTab === 'unattended' && townsCoverageUrgencyFilter !== 'all') {
        targetList = targetList.filter(item => item.urgency?.level === townsCoverageUrgencyFilter);
    }

    if (townsCoverageSearchQuery) {
        targetList = targetList.filter(item => {
            const q = townsCoverageSearchQuery;
            return item.townName.toLowerCase().includes(q) || item.code.toLowerCase().includes(q) || item.zone.toLowerCase().includes(q);
        });
    }

    let urgencyBarHtml = '';
    if (townsCoverageCurrentTab === 'unattended') {
        urgencyBarHtml = `
            <div class="towns-coverage-urgency-bar">
                <span class="urgency-bar-label">Nivel de urgencia:</span>
                <button type="button" class="urgency-filter-pill ${townsCoverageUrgencyFilter === 'all' ? 'active' : ''}" onclick="setTownsCoverageUrgencyFilter('all')">
                    Todas (${unattendedList.length})
                </button>
                <button type="button" class="urgency-filter-pill pill-critica ${townsCoverageUrgencyFilter === 'critica' ? 'active' : ''}" onclick="setTownsCoverageUrgencyFilter('critica')" title="≥30 días sin atención">
                    🚨 Crítica (${criticaTotal})
                </button>
                <button type="button" class="urgency-filter-pill pill-alta ${townsCoverageUrgencyFilter === 'alta' ? 'active' : ''}" onclick="setTownsCoverageUrgencyFilter('alta')" title="14 a 29 días sin atención">
                    ⚠️ Alta (${altaTotal})
                </button>
                <button type="button" class="urgency-filter-pill pill-media ${townsCoverageUrgencyFilter === 'media' ? 'active' : ''}" onclick="setTownsCoverageUrgencyFilter('media')" title="7 a 13 días sin atención">
                    ⏳ Media (${mediaTotal})
                </button>
                <button type="button" class="urgency-filter-pill pill-baja ${townsCoverageUrgencyFilter === 'baja' ? 'active' : ''}" onclick="setTownsCoverageUrgencyFilter('baja')" title="Menos de 7 días sin atención">
                    🔵 Baja (${bajaTotal})
                </button>
            </div>
        `;
    }

    if (!targetList.length) {
        container.innerHTML = `
            ${urgencyBarHtml}
            <div class="towns-coverage-empty">
                <strong>No hay pueblos en esta categoría</strong>
                <p>${townsCoverageCurrentTab === 'covered' ? 'Ningún pueblo supera actualmente el 80% de cobertura con detalles hechos.' : (townsCoverageUrgencyFilter !== 'all' ? `No se encontraron pueblos con nivel de urgencia "${townsCoverageUrgencyFilter}".` : 'Todos los pueblos con detalles ya han recibido al menos una atención.')}</p>
            </div>
        `;
        return;
    }

    // Ordenar listas
    if (townsCoverageCurrentTab === 'covered') {
        // Ordenar por porcentaje descendente y mayor total de detalles
        targetList.sort((a, b) => b.percentage - a.percentage || b.completed - a.completed);
    } else {
        // Ordenar por urgencia (mayor rango primero) y luego por fecha más antigua (mayor tiempo en espera)
        targetList.sort((a, b) => {
            const rankA = a.urgency ? a.urgency.rank : 0;
            const rankB = b.urgency ? b.urgency.rank : 0;
            if (rankB !== rankA) return rankB - rankA;
            const timeA = a.oldestPendingDate ? new Date(a.oldestPendingDate).getTime() : 0;
            const timeB = b.oldestPendingDate ? new Date(b.oldestPendingDate).getTime() : 0;
            return timeA - timeB;
        });
    }

    const cardsHtml = targetList.map(item => {
        const timeAgoText = formatTimeAgoCustom(item.oldestPendingDate);
        const resolvedAgoText = item.latestResolvedDate ? formatTimeAgoCustom(item.latestResolvedDate) : 'Sin fecha reciente';
        const hasCoords = !isNaN(item.lat) && !isNaN(item.lng);
        const cardUrgencyClass = townsCoverageCurrentTab === 'unattended' && item.urgency ? `urgency-${item.urgency.level}` : '';

        return `
            <div class="town-coverage-card ${cardUrgencyClass}">
                <div class="town-coverage-card-head">
                    <div class="town-coverage-card-title">
                        <strong title="${escapeAttr(item.townName)}">${escapeHtml(item.townName)}</strong>
                        <small>${escapeHtml(item.code ? item.code + ' · ' : '')}${escapeHtml(item.zone || 'Sin zona asignada')}</small>
                    </div>
                    ${townsCoverageCurrentTab === 'covered'
                ? `<span class="town-coverage-badge badge-green">${item.percentage}% Hecho</span>`
                : `<span class="town-coverage-badge ${item.urgency ? item.urgency.badgeClass : 'badge-red'}" title="${item.urgency ? item.urgency.label + ' (' + item.urgency.days + ' días sin atención)' : 'Sin atención'}">${item.urgency ? item.urgency.icon + ' ' + item.urgency.label : 'Sin atención'}</span>`
            }
                </div>

                ${townsCoverageCurrentTab === 'covered' ? `
                    <div class="town-coverage-progress-wrap">
                        <div class="town-coverage-progress-fill" style="width:${item.percentage}%"></div>
                    </div>
                    <div class="town-coverage-metrics-row">
                        <span>Avance: <b>${item.completed} de ${item.total}</b></span>
                        <span>Faltantes: <b>${item.pending}</b></span>
                    </div>
                    <div class="town-coverage-resolved-wait" style="margin-top:2px;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                            <polyline points="22 4 12 14.01 9 11.01"></polyline>
                        </svg>
                        <span>Último resuelto: <strong>${resolvedAgoText}</strong></span>
                    </div>
                ` : `
                    <div class="town-coverage-unattended-wait ${cardUrgencyClass}">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;color:inherit;flex-shrink:0;">
                            <circle cx="12" cy="12" r="10"></circle>
                            <polyline points="12 6 12 12 16 14"></polyline>
                        </svg>
                        <span>Sin atender: <strong>${timeAgoText}</strong> ${item.urgency ? `<span class="town-urgency-tag">(${item.urgency.days} días)</span>` : ''}</span>
                    </div>
                    <div class="town-coverage-metrics-row" style="margin-top:2px;">
                        <span>Detalles acumulados: <b>${item.total || item.pending} pendientes</b></span>
                    </div>
                `}

                <div class="town-coverage-actions">
                    ${hasCoords ? `
                        <button type="button" class="btn bsm bgh" onclick="panPlanMapToActiveStop({lat:${item.lat},lng:${item.lng}}); CM('towns-coverage-mo');" title="Centrar este pueblo en el mapa">
                            📍 Ver en mapa
                        </button>
                    ` : ''}
                    <button type="button" class="btn bsm bc" onclick="addNodeStopFromMap('${escapeAttr(item.id)}'); CM('towns-coverage-mo');" title="Agregar parada de este pueblo al plan activo">
                        ＋ Agregar al plan
                    </button>
                </div>
            </div>
        `;
    }).join('');

    container.innerHTML = `
        ${urgencyBarHtml}
        <div class="towns-coverage-grid">
            ${cardsHtml}
        </div>
    `;
}

window.openTownsCoverageModal = openTownsCoverageModal;
window.switchTownsCoverageTab = switchTownsCoverageTab;
window.setTownsCoverageUrgencyFilter = setTownsCoverageUrgencyFilter;
window.onTownsCoverageSearchInput = onTownsCoverageSearchInput;
window.renderTownsCoverageSection = renderTownsCoverageSection;
window.calculateTownCoverageData = calculateTownCoverageData;
window.getTownUrgencyInfo = getTownUrgencyInfo;

