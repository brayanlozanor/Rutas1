// ==================== MAPAS, MODALES DE PARADAS Y ACCIONES DE TÉCNICO ====================
function openWeeklyRouteModal() {
    weeklyRouteSelectedDay = 'all';
    weeklyRouteListCollapsed = false;
    const modal = document.querySelector('#plan-route-mo .route-full-modal');
    if (modal) modal.classList.remove('map-maximized');
    const btnLabel = document.getElementById('route-toggle-list-text');
    if (btnLabel) btnLabel.textContent = 'Maximizar mapa';

    const allStops = getOrderedRouteStops();
    renderWeeklyRouteDayFilters(allStops);
    renderWeeklyRouteView();
    OM('plan-route-mo');

    setTimeout(() => {
        initRouteFullMap();
        renderRouteFullMap(getFilteredWeeklyRouteStops());
    }, 100);
}

function closeWeeklyRouteModal() {
    CM('plan-route-mo');
    setTimeout(() => routeFullMap?.invalidateSize(), 80);
}

function stripExcelText(value) {
    return String(value ?? '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function excelCell(value) {
    return escapeHtml(stripExcelText(value));
}

function getWeeklyRouteExportRows(stops = getFilteredWeeklyRouteStops()) {
    const rows = [];
    stops.forEach((stop, idx) => {
        const orderNum = idx + 1;
        const region = rById(getStopRegion(stop)).n;
        if (!stop.details.length) {
            rows.push({
                order: orderNum,
                comunidad: stop.name || 'Parada',
                region,
                prioridad: '',
                tipo: '',
                detalle: stop.notes || 'Sin detalles ligados.',
                comentario: '',
                estado: stop.progress.complete ? 'Hecho' : 'Pendiente'
            });
            return;
        }

        stop.details.forEach(detail => {
            rows.push({
                order: orderNum,
                comunidad: stop.name || 'Parada',
                region,
                prioridad: stripExcelText(pl(detail.priority)),
                tipo: stripExcelText(vl(detail.visitType)),
                detalle: detail.title || '',
                comentario: detail.desc || stop.notes || '',
                estado: detail.status === 'completada' ? 'Hecho' : 'Pendiente'
            });
        });
    });
    return rows;
}

function downloadExcelHtml(filename, html) {
    const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

function exportWeeklyRouteExcel() {
    const stops = getFilteredWeeklyRouteStops ? getFilteredWeeklyRouteStops() : getOrderedRouteStops();
    if (!stops.length) {
        notify('No hay paradas para exportar en este filtro', 'err');
        return;
    }

    const tech = getSelectedTech();
    const generalPlan = getSelectedGeneralPlan();
    const dayLabelStr = weeklyRouteSelectedDay === 'all' ? 'semanal_completa' : (weeklyRouteSelectedDay === 'unscheduled' ? 'sin_fecha' : weeklyRouteSelectedDay);
    const label = selectedTechId === SHARED_PLAN_ID
        ? `${tech?.nombre || 'Plan general compartido'} - ${generalPlan?.name || 'Plan general'}`
        : `${tech?.nombre || 'Tecnico'} - ${dayLabel(selectedDay)}`;
    const rows = getWeeklyRouteExportRows(stops);
    const totalDetails = stops.reduce((sum, stop) => sum + stop.progress.total, 0);
    const pendingDetails = stops.reduce((sum, stop) => sum + stop.progress.pending, 0);
    const safeName = `${stripExcelText(label).replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_') || 'ruta'}_${dayLabelStr}`;
    const date = new Date().toISOString().slice(0, 10);

    const tableRows = rows.map(row => `
        <tr>
            <td>${excelCell(row.order)}</td>
            <td>${excelCell(row.comunidad)}</td>
            <td>${excelCell(row.region)}</td>
            <td>${excelCell(row.prioridad)}</td>
            <td>${excelCell(row.tipo)}</td>
            <td>${excelCell(row.detalle)}</td>
            <td>${excelCell(row.comentario)}</td>
            <td>${excelCell(row.estado)}</td>
        </tr>
    `).join('');

    const html = `
        <html>
        <head>
            <meta charset="UTF-8">
            <style>
                body{font-family:Arial,sans-serif}
                table{border-collapse:collapse;width:100%}
                th,td{border:1px solid #000;padding:6px;vertical-align:top}
                th{background:#f3f6fb;font-weight:bold;text-align:center}
                .title{font-size:16px;font-weight:bold;text-align:center;background:#fff}
                .summary{font-weight:bold;background:#eef5ff}
            </style>
        </head>
        <body>
            <table>
                <tr><th class="title" colspan="8">${excelCell(label)} (${excelCell(weeklyRouteSelectedDay === 'all' ? 'Todos los días' : formatCalendarDate(weeklyRouteSelectedDay))})</th></tr>
                <tr class="summary">
                    <td colspan="2">Paradas: ${stops.length}</td>
                    <td colspan="2">Detalles: ${totalDetails}</td>
                    <td colspan="2">Pendientes: ${pendingDetails}</td>
                    <td colspan="2">Hechos: ${totalDetails - pendingDetails}</td>
                </tr>
                <tr>
                    <th>ORDEN</th>
                    <th>COMUNIDAD</th>
                    <th>REGION</th>
                    <th>PRIORIDAD</th>
                    <th>TIPO</th>
                    <th>DETALLE</th>
                    <th>COMENTARIO</th>
                    <th>ESTADO</th>
                </tr>
                ${tableRows}
            </table>
        </body>
        </html>
    `;

    downloadExcelHtml(`${safeName}_${date}.xls`, html);
    notify('Excel de la ruta descargado');
}

function getDesktopRouteHeaderMeta() {
    const tech = getSelectedTech();
    const generalPlan = getSelectedGeneralPlan();
    const label = selectedTechId === SHARED_PLAN_ID
        ? `${tech?.nombre || 'Plan general'} - ${generalPlan?.name || 'Plan semanal'}`
        : `${tech?.nombre || 'Técnico'} - ${dayLabel(selectedDay)}`;
    const dayStr = weeklyRouteSelectedDay === 'all'
        ? 'Todos los días'
        : (weeklyRouteSelectedDay === 'unscheduled' ? 'Sin fecha asignada' : formatCalendarDate(weeklyRouteSelectedDay));
    return { label, dayStr };
}

function copyDesktopDayRouteWhatsApp() {
    const stops = getFilteredWeeklyRouteStops ? getFilteredWeeklyRouteStops() : getOrderedRouteStops();
    if (!stops.length) {
        notify('No hay paradas para resumir en este filtro.', 'warn');
        return;
    }
    const { label, dayStr } = getDesktopRouteHeaderMeta();
    const totalDetails = stops.reduce((sum, s) => sum + (s.progress?.total || 0), 0);
    const pendingDetails = stops.reduce((sum, s) => sum + (s.progress?.pending || 0), 0);
    const lines = [
        `*WiFi-MEX · ${label}*`,
        `Fecha: ${dayStr} | Paradas: ${stops.length} | Pendientes: ${pendingDetails}/${totalDetails}`,
        ''
    ];
    stops.forEach((stop, idx) => {
        const region = rById(getStopRegion(stop)).n;
        lines.push(`*${idx + 1}. ${stop.name || 'Parada'}* (${region}) — ${stop.progress?.done || 0}/${stop.progress?.total || 0} hechos`);
        const details = Array.isArray(stop.details) ? stop.details : [];
        if (!details.length && stop.notes) {
            lines.push(`   • ${stripExcelText(stop.notes)}`);
        }
        details.forEach(d => {
            const st = d.status === 'completada' ? '✓ Hecho' : (d.status === 'no_realizado' ? '✗ No realizado' : '• Pendiente');
            const client = d.clientName ? ` · Cliente: ${d.clientName}` : '';
            lines.push(`   ${st}: ${d.title || 'Detalle'}${client}`);
        });
    });
    const text = lines.join('\n');
    const copyFallback = () => {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        notify('Resumen de ruta copiado para WhatsApp.', 'ok');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text)
            .then(() => notify('Resumen de ruta copiado para WhatsApp.', 'ok'))
            .catch(copyFallback);
    } else {
        copyFallback();
    }
}

function printDesktopDayRoute() {
    const stops = getFilteredWeeklyRouteStops ? getFilteredWeeklyRouteStops() : getOrderedRouteStops();
    if (!stops.length) {
        notify('No hay paradas para imprimir en este filtro.', 'warn');
        return;
    }
    const { label, dayStr } = getDesktopRouteHeaderMeta();
    const totalDetails = stops.reduce((sum, s) => sum + (s.progress?.total || 0), 0);
    const pendingDetails = stops.reduce((sum, s) => sum + (s.progress?.pending || 0), 0);
    const stopsHtml = stops.map((stop, idx) => {
        const region = rById(getStopRegion(stop)).n;
        let transit = '';
        if (idx > 0 && typeof estimateRouteTravel === 'function') {
            const prev = stops[idx - 1];
            if (!isNaN(prev.lat) && !isNaN(prev.lng) && !isNaN(stop.lat) && !isNaN(stop.lng)) {
                const leg = estimateRouteTravel(prev.lat, prev.lng, stop.lat, stop.lng);
                transit = `<div class="leg">Traslado estimado desde parada anterior: ~${leg.minutes} min (${leg.km} km)</div>`;
            }
        }
        const details = Array.isArray(stop.details) ? stop.details : [];
        const detailsHtml = details.length
            ? `<ul>${details.map(d => {
                const st = d.status === 'completada' ? 'Hecho' : (d.status === 'no_realizado' ? 'No realizado' : stripExcelText(pl(d.priority || 'media')));
                const client = d.clientName ? ` · Cliente: ${escapeHtml(d.clientName)}` : '';
                const desc = d.desc ? `<div class="desc">${escapeHtml(d.desc)}</div>` : '';
                return `<li><strong>[${escapeHtml(st)}]</strong> ${escapeHtml(d.title || 'Detalle')}${client}${desc}</li>`;
            }).join('')}</ul>`
            : '<div class="empty">Sin detalles ligados</div>';
        return `
            ${transit}
            <div class="stop-box">
                <div class="stop-head">
                    <strong>${idx + 1}. ${escapeHtml(stop.name || 'Parada')}</strong>
                    <span>${escapeHtml(region)} · ${stop.progress?.done || 0}/${stop.progress?.total || 0} hechos</span>
                </div>
                ${stop.notes ? `<div class="notes">${escapeHtml(stop.notes)}</div>` : ''}
                ${detailsHtml}
            </div>
        `;
    }).join('');
    const html = `<!doctype html>
    <html lang="es"><head><meta charset="utf-8"><title>Hoja de Ruta - ${escapeHtml(label)}</title>
    <style>
      body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:20px;font-size:12.5px}
      .top{border-bottom:2px solid #0284c7;padding-bottom:10px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:flex-end}
      .top h1{margin:0;font-size:17px;color:#0284c7}
      .kpi{background:#f1f5f9;border-radius:8px;padding:8px 12px;margin-bottom:14px;font-weight:700}
      .leg{font-size:11px;color:#0369a1;margin:8px 0 4px 10px;font-weight:700}
      .stop-box{border:1px solid #cbd5e1;border-radius:8px;padding:10px 12px;margin-bottom:10px;break-inside:avoid}
      .stop-head{display:flex;justify-content:space-between;border-bottom:1px solid #e2e8f0;padding-bottom:6px;margin-bottom:6px}
      .notes{font-size:11.5px;color:#475569;margin-bottom:6px}
      .desc{font-size:11px;color:#475569;margin-top:2px}
      .empty{color:#64748b;font-style:italic;font-size:11.5px}
      ul{margin:4px 0 0 18px;padding:0}
      li{margin-bottom:5px}
    </style></head><body>
      <div class="top">
        <div><h1>WiFi-MEX · Hoja de Ruta Operativa</h1><div>${escapeHtml(label)} · ${escapeHtml(dayStr)}</div></div>
        <div style="font-size:11px;color:#64748b;">Impreso: ${escapeHtml(new Date().toLocaleString('es-MX'))}</div>
      </div>
      <div class="kpi">Paradas: ${stops.length} · Detalles totales: ${totalDetails} · Completados: ${totalDetails - pendingDetails} · Pendientes: ${pendingDetails}</div>
      ${stopsHtml}
    </body></html>`;
    let w = null;
    try { w = window.open('', '_blank', 'width=860,height=740'); } catch (_) { w = null; }
    if (w && w.document) {
        w.document.open(); w.document.write(html); w.document.close(); w.focus();
        setTimeout(() => { try { w.print(); } catch (_) {} }, 350);
        return;
    }
    const frame = document.createElement('iframe');
    frame.style.position = 'fixed'; frame.style.width = '0'; frame.style.height = '0'; frame.style.border = '0';
    document.body.appendChild(frame);
    const fd = frame.contentWindow?.document;
    if (fd) {
        fd.open(); fd.write(html); fd.close();
        setTimeout(() => {
            try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (_) {}
            setTimeout(() => frame.remove(), 2500);
        }, 350);
    }
}

function renderWeeklyRouteList(stops) {
    const box = document.getElementById('plan-route-list');
    if (!box) return;
    if (!stops.length) {
        box.innerHTML = '<div class="plan-empty">No hay paradas con coordenadas para este filtro.</div>';
        return;
    }

    box.innerHTML = stops.map((stop, index) => {
        let transitBadge = '';
        if (index > 0) {
            const prev = stops[index - 1];
            if (!isNaN(prev.lat) && !isNaN(prev.lng) && !isNaN(stop.lat) && !isNaN(stop.lng)) {
                const leg = estimateRouteTravel(prev.lat, prev.lng, stop.lat, stop.lng);
                transitBadge = `
                    <div class="plan-inter-stop-transit">
                        <div class="transit-line"></div>
                        <div class="transit-badge" title="Tiempo estimado en carretera (38 km/h)">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1 .4-1 1v7c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>
                            <span><b>~${leg.minutes} min</b> (${leg.km} km)</span>
                        </div>
                    </div>`;
            }
        }

        const region = rById(getStopRegion(stop)).n;
        const adminStatus = getStopAdminStatus(stop, stop.progress);
        const visibleNotes = getVisibleStopNotes(stop, stop.details);
        const detailRows = stop.details.length
            ? stop.details.map(detail => `
                <div class="route-detail-line ${detail.status === 'completada' ? 'done' : ''} ${detail.status === 'no_realizado' ? 'not-done' : ''}">
                    <span style="border-color:${pc(detail.priority)}">${detail.status === 'completada' ? 'Hecho' : (detail.status === 'no_realizado' ? 'No realizado' : pl(detail.priority))}</span>
                    <strong>${escapeHtml(detail.title || 'Detalle')}</strong>
                    ${detail.clientName ? `<small><b>Cliente:</b> ${escapeHtml(detail.clientName)}</small>` : ''}
                    ${detail.desc ? `<small>${escapeHtml(detail.desc)}</small>` : ''}
                    ${renderDetailLocation(detail.detailLocation)}
                    ${renderAdminTechReport(detail)}
                    <div class="route-detail-actions">
                        ${detail.status === 'completada' ? '' : `<button class="btn bsm bg2" onclick="toggleRouteDetailStatus('${escapeAttr(detail.id)}')">Hecho</button>`}
                        <button class="btn bsm br" onclick="deleteRouteDetail('${escapeAttr(detail.id)}')">Eliminar</button>
                    </div>
                </div>`).join('')
            : '<div class="ant-muted">Sin detalles ligados.</div>';

        const dayTag = stop.scheduledDate ? `<small style="font-size:9px;background:#eef5fc;color:#1d4ed8;border-radius:4px;padding:2px 5px;margin-left:6px;font-weight:700">${formatCalendarDate(stop.scheduledDate)}</small>` : '';

        return `
            ${transitBadge}
            <div class="route-stop-card" data-route-stop-id="${escapeAttr(stop.id)}">
                <div class="route-stop-top">
                    <span class="route-stop-num">${index + 1}</span>
                    <div>
                        <div class="route-stop-name">${escapeHtml(stop.name || 'Parada')} ${dayTag}</div>
                        <div class="route-stop-meta">${escapeHtml(region)} - ${stop.lat.toFixed(5)}, ${stop.lng.toFixed(5)}</div>
                    </div>
                </div>
                <div class="route-stop-status">
                    <span class="badge ${adminStatus.cls}">${adminStatus.text}</span>
                    <span class="badge bty">${stop.progress.done}/${stop.progress.total} detalles hechos</span>
                </div>
                ${(stop.startedAt || stop.adminReleasedAt) ? `
                    <div class="route-stop-timeline">
                        ${stop.startedAt ? `<span>Inicio tecnico: <strong>${formatPlanDateTime(stop.startedAt)}</strong></span>` : ''}
                        ${stop.adminReleasedAt ? `<span>Salida admin: <strong>${formatPlanDateTime(stop.adminReleasedAt)}</strong></span>` : ''}
                    </div>` : ''}
                ${visibleNotes ? `<div class="route-stop-notes">${escapeHtml(visibleNotes)}</div>` : ''}
                <div class="route-stop-details">${detailRows}</div>
                <div class="route-stop-actions">
                    ${stop.progress.complete ? '' : `<button class="btn bsm bg2" onclick="toggleRouteStopCompletion('${escapeAttr(stop.day || selectedDay)}','${escapeAttr(stop.id)}')">Marcar sitio hecho</button>`}
                    <button class="btn bsm ${stop.progress.complete && !stop.adminReleasedAt ? 'bc' : 'bgh'}" onclick="releaseRouteStopFromAdmin('${escapeAttr(stop.day || selectedDay)}','${escapeAttr(stop.id)}')" ${stop.progress.complete && !stop.adminReleasedAt ? '' : 'disabled'}>Dar salida</button>
                </div>
            </div>`;
    }).join('');
    focusNewestStartedStop(getPlanStopsForView('general'));
}

function refreshWeeklyRouteModal() {
    const modal = document.getElementById('plan-route-mo');
    if (modal?.classList.contains('open')) {
        openWeeklyRouteModal();
    } else {
        renderPlan();
    }
}

async function toggleRouteDetailStatus(detailId) {
    const detail = (state.workOrders || []).find(w => w.id === detailId && !w.deletedAt);
    if (!detail) return;
    detail.status = detail.status === 'completada' ? 'pendiente' : 'completada';
    detail.completedAt = detail.status === 'completada' ? new Date().toISOString() : '';
    setUpdatedAudit(detail, detail.status === 'completada' ? 'marcó detalle hecho' : 'restableció detalle');
    getPlanMapStops().forEach(stop => {
        if ((stop.detailIds || []).includes(detailId) || (stop.equipmentId && stop.equipmentId === detail.equipmentId)) {
            syncStopCompletion(stop);
            stop.updatedAt = new Date().toISOString();
        }
    });
    const saved = await saveDB();
    if (!saved) {
        notify('No se pudo guardar en la nube. Intenta de nuevo.', 'err');
        return;
    }
    refreshWeeklyRouteModal();
    notify(detail.status === 'completada' ? 'Detalle marcado como hecho' : 'Detalle restablecido');
}

async function deleteRouteDetail(detailId) {
    const detail = (state.workOrders || []).find(w => w.id === detailId && !w.deletedAt);
    if (!detail) return;
    const confirmed = await askConfirmation({ title: 'Eliminar detalle', message: 'Este detalle se quitará de la ruta.', confirmText: 'Eliminar', cancelText: 'Cancelar', tone: 'danger' });
    if (!confirmed) return;
    getPlanMapStops().forEach(stop => {
        stop.detailIds = (stop.detailIds || []).filter(id => id !== detailId);
        syncStopCompletion(stop);
    });
    detail.deletedAt = new Date().toISOString();
    detail.status = 'eliminada';
    await saveDB();
    refreshWeeklyRouteModal();
    notify('Detalle eliminado');
}

async function toggleRouteStopCompletion(day, stopId) {
    await toggleStopCompletion(selectedTechId, day, stopId);
    refreshWeeklyRouteModal();
}

async function releaseRouteStopFromAdmin(day, stopId) {
    await releaseStopFromAdmin(selectedTechId, day, stopId);
    refreshWeeklyRouteModal();
}

function initRouteFullMap() {
    const el = document.getElementById('plan-route-full-map');
    if (!el || typeof L === 'undefined') return;
    if (!routeFullMap) {
        routeFullMap = L.map('plan-route-full-map').setView([17.55, -99.50], 8);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap',
            maxZoom: 19
        }).addTo(routeFullMap);
    }
    setTimeout(() => routeFullMap.invalidateSize(), 120);
}

function clearRouteFullMap() {
    if (!routeFullMap) return;
    if (routeFullLayer) {
        routeFullMap.removeLayer(routeFullLayer);
        routeFullLayer = null;
    }
    routeFullMarkers.forEach(marker => routeFullMap.removeLayer(marker));
    routeFullMarkers = [];
}

function getRouteFullPopupHtml(stop) {
    const region = rById(getStopRegion(stop)).n;
    const details = Array.isArray(stop.details) ? stop.details : [];
    const detailHtml = details.length ? details.slice(0, 10).map(detail => `
        <div class="route-popup-detail ${detail.status === 'completada' ? 'done' : ''}">
            <span style="border-color:${pc(detail.priority)}">${pl(detail.priority)}</span>
            <strong>${escapeHtml(detail.title || 'Detalle')}</strong>
            <small>${detail.status === 'completada' ? 'Hecho' : 'Pendiente'} · ${escapeHtml(vl(detail.visitType))}${detail.clientName ? ` · Cliente: ${escapeHtml(detail.clientName)}` : ''}</small>
        </div>`).join('') : '<div class="ant-muted">Sin detalles ligados.</div>';
    const more = details.length > 10 ? `<div class="ant-muted">+ ${details.length - 10} detalles mas en la lista lateral.</div>` : '';
    return `
        <div class="route-popup">
            <div class="route-popup-title">${stop.order}. ${escapeHtml(stop.name || 'Parada')}</div>
            <div class="route-popup-meta">${escapeHtml(region)} · ${Number(stop.lat).toFixed(5)}, ${Number(stop.lng).toFixed(5)}</div>
            ${stop.material ? `<div class="route-popup-material"><strong>Material:</strong> ${escapeHtml(stop.material)}</div>` : ''}
            <div class="route-popup-summary">${stop.progress?.done || 0}/${stop.progress?.total || 0} detalles hechos</div>
            <div class="route-popup-details">${detailHtml}${more}</div>
            <div class="route-popup-actions">
                <button class="btn bsm bc" onclick="scrollRouteStopIntoView('${escapeAttr(stop.id)}')">Ver en lista</button>
            </div>
        </div>`;
}

function scrollRouteStopIntoView(stopId) {
    const card = document.querySelector(`[data-route-stop-id="${CSS.escape(String(stopId))}"]`);
    if (!card) return;
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    card.classList.add('route-stop-flash');
    setTimeout(() => card.classList.remove('route-stop-flash'), 1400);
}

function addRouteFullLine(latLngs, options = {}) {
    if (!routeFullLayer) routeFullLayer = L.layerGroup().addTo(routeFullMap);
    const line = L.polyline(latLngs, options).addTo(routeFullLayer);
    if (typeof line.bringToFront === 'function') line.bringToFront();
    return line;
}

async function renderRouteFullMap(stops) {
    if (!routeFullMap) return;
    clearRouteFullMap();
    const routedStops = ensureRoutePointsStartAtWiFiMex(stops);
    if (!routedStops.length) {
        routeFullMap.setView([17.55, -99.50], 8);
        return;
    }

    const latLngs = routedStops.map(stop => [stop.lat, stop.lng]);
    routeFullLayer = L.layerGroup().addTo(routeFullMap);

    // Linea de respaldo visible siempre. Asi el mapa grande nunca queda sin ruta.
    if (latLngs.length > 1) {
        addRouteFullLine(latLngs, { color: '#ffffff', weight: 9, opacity: .95, interactive: false });
        addRouteFullLine(latLngs, { color: '#f59e0b', weight: 5, opacity: .95, dashArray: '10 7', interactive: false });
    }

    routedStops.forEach((stop, index) => {
        const orderNum = index + 1;
        const dayAbbr = stop.scheduledDate ? formatCalendarDate(stop.scheduledDate).slice(0, 3) : '';
        const stopLabel = stop.isOrigin ? (stop.name || 'WiFi-Mex') : getPlanMapStopDisplayName(stop);
        const marker = L.marker([stop.lat, stop.lng], {
            icon: makePlanStopMarkerIcon(stop, orderNum, { dayAbbr: weeklyRouteSelectedDay === 'all' ? dayAbbr : '' }),
            zIndexOffset: 1000
        }).addTo(routeFullMap);
        marker.bindTooltip(`${stop.isOrigin ? 'Base · ' : `${orderNum}. `}${escapeHtml(stopLabel)}${dayAbbr ? ` (${dayAbbr})` : ''}`, { permanent: true, direction: 'right', offset: [16, 0], className: 'plan-map-stop-label' });
        marker.bindPopup(stop.isOrigin ? `<div class="plan-map-popup"><strong>${escapeHtml(stopLabel)}</strong><div style="font-size:11px;color:#0f766e;font-weight:700;">Parada principal · Base de salida</div></div>` : getRouteFullPopupHtml({ ...stop, name: stopLabel, order: orderNum }), { maxWidth: 420, className: 'route-map-popup' });
        routeFullMarkers.push(marker);
    });

    const fitStops = () => routeFullMap.fitBounds(latLngs, { padding: [46, 46] });
    fitStops();
    setTimeout(() => {
        routeFullMap.invalidateSize();
        fitStops();
        if (routeFullLayer && typeof routeFullLayer.bringToFront === 'function') routeFullLayer.bringToFront();
        routeFullMarkers.forEach(marker => marker.setZIndexOffset(1200));
    }, 140);

    if (routedStops.length === 1) return;

    try {
        const route = await fetchRoadRouteChunked(routedStops, 24);

        // Ruta guiada por carretera arriba de la linea directa.
        if (!routeFullLayer) routeFullLayer = L.layerGroup().addTo(routeFullMap);
        routeFullLayer.clearLayers();
        L.geoJSON(route.geometry, { style: { color: '#ffffff', weight: 10, opacity: .98, interactive: false } }).addTo(routeFullLayer);
        L.geoJSON(route.geometry, { style: { color: '#0b63ce', weight: 6, opacity: .96, interactive: false } }).addTo(routeFullLayer);
        L.geoJSON(route.geometry, { style: { color: '#38bdf8', weight: 2, opacity: .98, interactive: false } }).addTo(routeFullLayer);

        const km = (route.distance / 1000).toFixed(1);
        const min = Math.round(route.duration / 60);
        const sub = document.getElementById('plan-route-sub');
        if (sub && !sub.textContent.includes('Ruta guiada')) {
            sub.insertAdjacentHTML('beforeend', `<span>Ruta guiada: ${km} km · ${min} min</span>`);
        }
        if (routeFullLayer && typeof routeFullLayer.bringToFront === 'function') routeFullLayer.bringToFront();
        routeFullMarkers.forEach(marker => marker.setZIndexOffset(1400));
    } catch (e) {
        const sub = document.getElementById('plan-route-sub');
        if (sub && !sub.textContent.includes('Linea directa')) {
            sub.insertAdjacentHTML('beforeend', '<span>Linea directa visible; carretera no disponible</span>');
        }
    }
}

function renderPlanAntennaMarkers() {
    (state.equipment || []).forEach(eq => {
        const lat = safeFloat(eq.lat);
        const lng = safeFloat(eq.lng);
        if (isNaN(lat) || isNaN(lng)) return;

        const status = getPlanningMapStatus('equipment', eq.id);
        const marker = L.circleMarker([lat, lng], {
            radius: 5,
            color: '#fff',
            weight: 1.5,
            fillColor: status.color,
            fillOpacity: 0.9
        }).addTo(planMap);

        const details = sortDetailsByPriority(getEntityOpenDetails('equipment', eq.id, { includeNonReal: true }));
        marker.bindTooltip(`${eq.name}${eq.ip ? ` · ${eq.ip}` : ''}`, { direction: 'top', offset: [0, -8] });
        marker.bindPopup(`
            <div style="min-width:220px;font-family:'Manrope',sans-serif">
                <div style="font-weight:900;font-size:13px;margin-bottom:4px">${escapeHtml(eq.name)}</div>
                ${eq.ip ? `<div class="mono" style="font-size:10px;color:#64748b">${escapeHtml(eq.ip)}</div>` : ''}
                <div style="margin:8px 0"><span class="badge" style="background:${status.color};color:#fff">${status.label}</span></div>
                ${details.length
                ? details.slice(0, 4).map(d => `<div style="font-size:11px;margin-top:6px"><strong style="color:${pc(d.priority)}">${escapeHtml(d.title)}</strong>${isNonRealDetailCategory(d.category) ? ' <span style="font-size:10px;color:#64748b;">(No cuenta)</span>' : ''}</div>`).join('')
                : '<div style="font-size:11px;color:#64748b">Sin detalles pendientes</div>'}
            </div>
        `);

        planAntennaMarkers.push(marker);
    });
}

function fitPlanMapToAntennas() {
    if (planMapExpanded) return;
    const antennaPoints = (state.equipment || [])
        .filter(eq => !isNaN(safeFloat(eq.lat)) && !isNaN(safeFloat(eq.lng)))
        .map(eq => [safeFloat(eq.lat), safeFloat(eq.lng)]);
    if (!antennaPoints.length) {
        planMap.setView([17.55, -99.50], 8);
        return;
    }
    planMap.fitBounds(antennaPoints, { padding: [25, 25] });
}

function renderPlanAntennaMarkers() {
    (state.equipment || []).forEach(eq => {
        if (!eq || eq.deletedAt) return;
        const lat = safeFloat(eq.lat);
        const lng = safeFloat(eq.lng);
        if (isNaN(lat) || isNaN(lng)) return;

        const st = getPlanningMapStatus('equipment', eq.id);
        const marker = L.marker([lat, lng], {
            icon: makePlanPointIcon(st.color, '', 'tower'),
            zIndexOffset: 80
        }).addTo(planMap);

        marker.bindTooltip(`${eq.name}${eq.ip ? ` · ${eq.ip}` : ''}`, {
            direction: 'top',
            offset: [0, -12]
        });

        marker.on('click', () => {
            const details = sortDetailsByPriority(getEntityOpenDetails('equipment', eq.id, { includeNonReal: true }));
            marker.bindPopup(`
                <div style="min-width:200px;font-family:'Manrope',sans-serif">
                    <div style="font-weight:900;font-size:13px;margin-bottom:4px">${escapeHtml(eq.name)}</div>
                    <div class="mono" style="font-size:10px;color:#64748b">${escapeHtml(eq.ip || 'Sin IP')}</div>
                    <div style="margin:8px 0"><span class="badge" style="background:${st.color};color:#fff">${st.label}</span></div>
                    ${renderMapEntityDetailStats('equipment', eq.id)}
                    ${details.length ? details.slice(0, 4).map(d => `<div style="font-size:11px;margin-top:6px"><strong style="color:${pc(d.priority)}">${escapeHtml(d.title)}</strong>${isNonRealDetailCategory(d.category) ? ' <span style="font-size:10px;color:#64748b;">(No cuenta)</span>' : ''}</div>`).join('') : '<div style="font-size:11px;color:#64748b">Sin detalles pendientes</div>'}
                    ${canManagePlanStops() ? `<button class="btn bsm bc" style="margin-top:10px;width:100%" onclick="addEquipmentStopFromMap('${escapeAttr(eq.id)}')">Agregar parada</button>` : ''}
                </div>
            `).openPopup();
        });

        planAntennaMarkers.push(marker);
    });
}

function isPlausibleRegionalCoord(lat, lng) {
    const la = Number(lat);
    const lo = Number(lng);
    return Number.isFinite(la) && Number.isFinite(lo) && la >= 14 && la <= 33 && lo >= -118 && lo <= -86;
}

function fitPlanMapToAntennas() {
    if (planMapExpanded || !planMap) return;
    const points = (state.equipment || [])
        .filter(eq => !eq?.deletedAt && isPlausibleRegionalCoord(safeFloat(eq.lat), safeFloat(eq.lng)))
        .map(eq => [safeFloat(eq.lat), safeFloat(eq.lng)]);
    if (!points.length && typeof fitPlanMapView !== 'function') {
        planMap.setView([17.55, -99.50], 8);
        return;
    }
    if (typeof fitPlanMapView === 'function') {
        fitPlanMapView([]);
        return;
    }
    planMap.fitBounds(points, { padding: [25, 25], maxZoom: 12 });
}

function fitPlanMapView(routePoints) {
    if (planMapExpanded || !planMap) return;
    const rawLatLngs = (routePoints || [])
        .map(point => [safeFloat(point.lat), safeFloat(point.lng)])
        .filter(([lat, lng]) => !isNaN(lat) && !isNaN(lng));
    const regionalLatLngs = rawLatLngs.filter(([lat, lng]) => isPlausibleRegionalCoord(lat, lng));
    const routeLatLngs = regionalLatLngs.length ? regionalLatLngs : rawLatLngs;
    if (!routeLatLngs.length) {
        planMap.setView([17.55, -99.50], 8);
        return;
    }
    if (routeLatLngs.length === 1) {
        planMap.setView(routeLatLngs[0], 12);
        return;
    }
    planMap.fitBounds(routeLatLngs, { padding: [30, 30], maxZoom: 13 });
}

function getRoadRouteCacheKey(points) {
    const valid = (points || [])
        .map(point => ({ lat: safeFloat(point.lat), lng: safeFloat(point.lng) }))
        .filter(point => !isNaN(point.lat) && !isNaN(point.lng));
    if (valid.length < 2) return '';
    return valid.map(p => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join('|');
}

function cacheRoadRoute(key, route) {
    if (!key || !route || route.isDirectFallback) return;
    if (planRoadRouteCache.size >= 60) {
        const oldestKey = planRoadRouteCache.keys().next().value;
        if (oldestKey) planRoadRouteCache.delete(oldestKey);
    }
    planRoadRouteCache.set(key, route);
}

function buildDirectRouteResult(validPoints) {
    const features = [];
    for (let i = 0; i < validPoints.length - 1; i++) {
        const from = validPoints[i];
        const to = validPoints[i + 1];
        features.push({
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: [[from.lng, from.lat], [to.lng, to.lat]] },
            properties: { kind: 'direct' }
        });
    }
    return {
        geometry: { type: 'FeatureCollection', features },
        distance: 0,
        duration: 0,
        partial: true,
        directLegs: features.length,
        isDirectFallback: true
    };
}

async function fetchOsrmRoute(points) {
    const validPoints = (points || [])
        .map(point => ({ lat: safeFloat(point.lat), lng: safeFloat(point.lng) }))
        .filter(point => !isNaN(point.lat) && !isNaN(point.lng));
    if (validPoints.length < 2) throw new Error('Sin puntos suficientes');

    const coords = validPoints.map(point => `${point.lng},${point.lat}`).join(';');
    const baseUrl = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=simplified&geometries=geojson&steps=false&continue_straight=false`;
    const unlimited = validPoints.map(() => 'unlimited').join(';');
    const urls = [`${baseUrl}&radiuses=${unlimited}`, baseUrl];

    let lastError = null;
    for (const url of urls) {
        if (url.length > 8000) {
            lastError = new Error('URL demasiado larga para OSRM');
            continue;
        }
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3500);
        try {
            const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
            clearTimeout(timeoutId);
            if (!res.ok) {
                const err = new Error(`OSRM ${res.status}`);
                err.status = res.status;
                // Solo reintentar otro formato de URL si OSRM rechazó los parámetros (400).
                if (res.status !== 400) throw err;
                lastError = err;
                continue;
            }
            const data = await res.json();
            if (data.routes && data.routes[0]) return data.routes[0];
            lastError = new Error('Sin ruta por carretera');
        } catch (e) {
            clearTimeout(timeoutId);
            lastError = e;
            // Si hubo timeout, caída de red, 429 o 5xx, no insistir contra el mismo servidor.
            if (e?.name === 'AbortError' || (e?.status && e.status !== 400) || !e?.status) {
                break;
            }
        }
    }
    throw lastError || new Error('OSRM no disponible');
}


async function fetchRoadRoute(points, maxPoints = 25) {
    const validPoints = (points || [])
        .map(point => ({ lat: safeFloat(point.lat), lng: safeFloat(point.lng) }))
        .filter(point => !isNaN(point.lat) && !isNaN(point.lng));
    if (validPoints.length < 2) throw new Error('Sin puntos suficientes');

    const routedPoints = validPoints.length > maxPoints ? thinRoutePoints(validPoints, maxPoints) : validPoints;
    const cacheKey = getRoadRouteCacheKey(routedPoints);
    if (cacheKey && planRoadRouteCache.has(cacheKey)) {
        return planRoadRouteCache.get(cacheKey);
    }
    if (cacheKey && planRoadRouteInFlight.has(cacheKey)) {
        return planRoadRouteInFlight.get(cacheKey);
    }

    const work = (async () => {
        try {
            const fullRoute = await fetchOsrmRoute(routedPoints);
            const result = { ...fullRoute, partial: false, directLegs: 0, isDirectFallback: false };
            cacheRoadRoute(cacheKey, result);
            return result;
        } catch (e) {
            // Si OSRM no responde (timeout / red / 429 / 5xx), regresar trazo directo al instante sin bloquear.
            const isRoutingRejection = e?.status === 400 || String(e?.message || '').includes('Sin ruta');
            if (!isRoutingRejection || routedPoints.length <= 2) {
                return buildDirectRouteResult(routedPoints);
            }
        }

        // Solo si OSRM rechazó una parada específica, resolver tramos en paralelo (máx. 6 tramos).
        const legCount = routedPoints.length - 1;
        const maxLegAttempts = Math.min(legCount, 6);
        const legResults = await Promise.all(
            Array.from({ length: legCount }, async (_, i) => {
                const from = routedPoints[i];
                const to = routedPoints[i + 1];
                if (i < maxLegAttempts) {
                    try {
                        const leg = await fetchOsrmRoute([from, to]);
                        return {
                            feature: { type: 'Feature', geometry: leg.geometry, properties: { kind: 'road' } },
                            distance: Number(leg.distance || 0),
                            duration: Number(leg.duration || 0),
                            isRoad: true
                        };
                    } catch (err) { }
                }
                return {
                    feature: {
                        type: 'Feature',
                        geometry: { type: 'LineString', coordinates: [[from.lng, from.lat], [to.lng, to.lat]] },
                        properties: { kind: 'direct' }
                    },
                    distance: 0,
                    duration: 0,
                    isRoad: false
                };
            })
        );

        const features = legResults.map(r => r.feature);
        const distance = legResults.reduce((acc, r) => acc + r.distance, 0);
        const duration = legResults.reduce((acc, r) => acc + r.duration, 0);
        const roadLegs = legResults.filter(r => r.isRoad).length;
        const directLegs = legResults.length - roadLegs;
        const result = {
            geometry: { type: 'FeatureCollection', features },
            distance,
            duration,
            partial: directLegs > 0,
            directLegs,
            isDirectFallback: roadLegs === 0
        };
        if (roadLegs > 0) cacheRoadRoute(cacheKey, result);
        return result;
    })();

    if (cacheKey) {
        planRoadRouteInFlight.set(cacheKey, work);
        work.finally(() => planRoadRouteInFlight.delete(cacheKey));
    }
    return work;
}

async function fetchRoadRouteChunked(points, chunkSize = 24) {
    const validPoints = (points || [])
        .map(point => ({ lat: safeFloat(point.lat), lng: safeFloat(point.lng) }))
        .filter(point => !isNaN(point.lat) && !isNaN(point.lng));
    if (validPoints.length < 2) throw new Error('Sin puntos suficientes');

    const fullKey = getRoadRouteCacheKey(validPoints);
    if (fullKey && planRoadRouteCache.has(fullKey)) {
        return planRoadRouteCache.get(fullKey);
    }
    if (validPoints.length <= chunkSize) return fetchRoadRoute(validPoints, chunkSize);

    const segments = [];
    for (let start = 0; start < validPoints.length - 1; start += chunkSize - 1) {
        const segment = validPoints.slice(start, Math.min(start + chunkSize, validPoints.length));
        if (segment.length >= 2) segments.push(segment);
    }

    const routes = await Promise.all(segments.map(seg => fetchRoadRoute(seg, chunkSize)));
    const features = [];
    let distance = 0;
    let duration = 0;
    let partial = false;
    let directLegs = 0;
    let anyRoad = false;

    for (const route of routes) {
        distance += Number(route.distance || 0);
        duration += Number(route.duration || 0);
        partial = partial || !!route.partial;
        directLegs += Number(route.directLegs || 0);
        if (!route.isDirectFallback) anyRoad = true;
        if (route.geometry?.type === 'FeatureCollection') {
            features.push(...(route.geometry.features || []));
        } else if (route.geometry) {
            features.push({ type: 'Feature', geometry: route.geometry, properties: { kind: route.partial ? 'partial' : 'road' } });
        }
    }

    if (!features.length) throw new Error('Sin ruta por carretera');
    const combined = {
        geometry: { type: 'FeatureCollection', features },
        distance,
        duration,
        partial,
        directLegs,
        isDirectFallback: !anyRoad
    };
    if (anyRoad) cacheRoadRoute(fullKey, combined);
    return combined;
}

function renderPlanMapRouteLayer(route, latLngs) {
    if (!planMap) return;
    if (planRouteLayer) {
        planMap.removeLayer(planRouteLayer);
        planRouteLayer = null;
    }
    planRouteLayer = L.layerGroup().addTo(planMap);
    if (route && route.geometry && !route.isDirectFallback) {
        L.geoJSON(route.geometry, {
            style: { color: '#ffffff', weight: 9, opacity: 0.92, lineCap: 'round', lineJoin: 'round' },
            interactive: false
        }).addTo(planRouteLayer);
        L.geoJSON(route.geometry, {
            style: { color: '#0b63ce', weight: 5, opacity: 0.96, lineCap: 'round', lineJoin: 'round' },
            interactive: false
        }).addTo(planRouteLayer);
        L.geoJSON(route.geometry, {
            style: { color: '#38bdf8', weight: 2, opacity: 0.9, lineCap: 'round', lineJoin: 'round' },
            interactive: false
        }).addTo(planRouteLayer);
        return;
    }
    if (Array.isArray(latLngs) && latLngs.length >= 2) {
        L.polyline(latLngs, {
            color: '#ffffff',
            weight: 8,
            opacity: 0.9,
            lineCap: 'round',
            lineJoin: 'round',
            interactive: false
        }).addTo(planRouteLayer);
        L.polyline(latLngs, {
            color: '#0b63ce',
            weight: 4.5,
            opacity: 0.9,
            dashArray: '10 8',
            lineCap: 'round',
            lineJoin: 'round',
            interactive: false
        }).addTo(planRouteLayer);
    }
}

async function drawRoadRoute(points, renderId = planRouteRenderId) {
    if (!planMap) return;
    const latLngs = (points || [])
        .map(p => [safeFloat(p.lat), safeFloat(p.lng)])
        .filter(([lat, lng]) => !isNaN(lat) && !isNaN(lng));
    if (latLngs.length < 2) {
        fitPlanMapView(points);
        return;
    }

    const cacheKey = getRoadRouteCacheKey(points);
    const cachedRoute = cacheKey ? planRoadRouteCache.get(cacheKey) : null;
    if (cachedRoute) {
        renderPlanMapRouteLayer(cachedRoute, latLngs);
        fitPlanMapView(points);
        return;
    }

    // Trazar de inmediato el camino visible (0ms) mientras se obtiene la carretera real en segundo plano.
    renderPlanMapRouteLayer(null, latLngs);
    fitPlanMapView(points);

    try {
        const route = await fetchRoadRouteChunked(points, 24);
        if (renderId !== planRouteRenderId || !planMap) return;
        if (route && !route.isDirectFallback) {
            renderPlanMapRouteLayer(route, latLngs);
        }
    } catch (e) {
        // El trazo directo ya quedó dibujado y visible; no mostrar errores intrusivos.
    }
}

function thinRoutePoints(points, maxPoints) {
    const step = Math.ceil(points.length / maxPoints);
    const thin = points.filter((_, i) => i % step === 0);
    const last = points[points.length - 1];
    if (thin[thin.length - 1] !== last) thin.push(last);
    return thin;
}


function togglePlanMapSize() {
    openPlanFullscreenMap();
}

function ensurePlanFullscreenModal() {
    let modal = document.getElementById('plan-map-fullscreen-mo');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'plan-map-fullscreen-mo';
    modal.className = 'mo plan-map-fullscreen-modal';
    modal.innerHTML = `
        <div class="plan-fullscreen-card">
            <div class="plan-fullscreen-head">
                <div class="plan-fullscreen-title-block">
                    <h2>Mapa del plan</h2>
                    <p id="plan-fullscreen-route-info">Vista general de paradas, antenas y pueblos del plan.</p>
                    <div class="plan-fullscreen-meta-row">
                        <span id="plan-fullscreen-catalog-info" class="plan-fullscreen-catalog-info"></span>
                    </div>
                </div>
                <div class="plan-fullscreen-actions">
                    <select class="btn bgh" id="plan-fullscreen-activity-filter" aria-label="Filtrar actividad en mapa" onchange="applyPlanFullscreenActivityFilter()">
                        <option value="none">Filtrar actividad</option>
                        <option value="antenna_physical">Detalles físicos de antena</option>
                        <option value="residential_physical">Detalles físicos residenciales</option>
                        <option value="residential_new">Instalaciones residenciales nuevas</option>
                        <option value="residential_installed">Residenciales instalados</option>
                    </select>
                    <button class="btn bgh" id="plan-fullscreen-icons-btn" type="button" onclick="togglePlanFullscreenIcons()">Ver iconos</button>
                    <button class="btn bgh" id="plan-fullscreen-names-btn" type="button" onclick="togglePlanFullscreenNames()">Ver nombres</button>
                    <button class="btn bgh" id="plan-fullscreen-stop-names-btn" type="button" onclick="togglePlanFullscreenStopNames()">Ocultar nombres de paradas</button>
                    <button class="btn bo2" id="plan-fullscreen-expand-btn" type="button" onclick="togglePlanNativeFullscreen()">Pantalla completa</button>
                    <button class="btn bc" type="button" onclick="renderPlanFullscreenMap(true)">Ajustar</button>
                    <button class="btn bgh plan-fs-close-btn" type="button" onclick="closePlanFullMap()">Cerrar</button>
                </div>
            </div>
            <div id="plan-fullscreen-map" class="plan-fullscreen-map"></div>
            <div class="plan-map-legend plan-fullscreen-legend">
                <span><i style="background:#0984e3"></i> Ruta del plan</span>
                <span><i class="plan-legend-icon is-tower" aria-hidden="true">${PLAN_TOWER_ICON_SVG}</i> Antena / Torre</span>
                <span><i class="plan-legend-icon is-town" aria-hidden="true">${PLAN_TOWN_ICON_SVG}</i> Pueblo / Nodo</span>
                <span><i class="plan-legend-link"></i> Conexión vinculada</span>
                <span><i style="background:#ef4444"></i> Crítico</span>
                <span><i style="background:#f59e0b"></i> Atención</span>
                <span><i style="background:#3b82f6"></i> Pendiente</span>
                <span><i style="background:#22c55e"></i> Despejado</span>
                <span><i class="plan-fs-res-legend">R</i> Residencial</span>
            </div>
        </div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', event => {
        if (event.target === modal) closePlanFullMap();
    });
    if (!document.body.dataset.planFullscreenEscBound) {
        document.body.dataset.planFullscreenEscBound = '1';
        const onPlanNativeFsChange = () => {
            const modalNow = document.getElementById('plan-map-fullscreen-mo');
            const activeFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
            if (!activeFs && modalNow?.classList.contains('is-true-fullscreen')) {
                syncPlanTrueFullscreenState(false);
            }
        };
        document.addEventListener('fullscreenchange', onPlanNativeFsChange);
        document.addEventListener('webkitfullscreenchange', onPlanNativeFsChange);
        document.addEventListener('keydown', event => {
            const currentModal = document.getElementById('plan-map-fullscreen-mo');
            if (event.key === 'Escape' && currentModal?.classList.contains('open')) closePlanFullMap();
        });
    }
    return modal;
}

function syncPlanTrueFullscreenState(enabled) {
    const modal = document.getElementById('plan-map-fullscreen-mo');
    if (modal) modal.classList.toggle('is-true-fullscreen', Boolean(enabled));
    const btn = document.getElementById('plan-fullscreen-expand-btn');
    if (btn) {
        btn.textContent = enabled ? 'Salir pantalla completa' : 'Pantalla completa';
        btn.classList.toggle('is-active', Boolean(enabled));
    }
    if (planFullscreenMap) {
        setTimeout(() => planFullscreenMap && planFullscreenMap.invalidateSize(true), 80);
        setTimeout(() => planFullscreenMap && planFullscreenMap.invalidateSize(true), 240);
    }
}

function togglePlanNativeFullscreen(forceState) {
    const modal = document.getElementById('plan-map-fullscreen-mo');
    if (!modal || !modal.classList.contains('open')) return;
    const isNow = modal.classList.contains('is-true-fullscreen');
    const next = typeof forceState === 'boolean' ? forceState : !isNow;
    syncPlanTrueFullscreenState(next);
    if (next) {
        const rootEl = document.documentElement;
        const req = rootEl.requestFullscreen || rootEl.webkitRequestFullscreen;
        if (typeof req === 'function' && !document.fullscreenElement && !document.webkitFullscreenElement) {
            try {
                Promise.resolve(req.call(rootEl)).catch(() => {});
            } catch (_) {}
        }
    } else {
        const activeFs = document.fullscreenElement || document.webkitFullscreenElement;
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (activeFs && typeof exit === 'function') {
            try {
                Promise.resolve(exit.call(document)).catch(() => {});
            } catch (_) {}
        }
    }
}

function ensurePlanFullscreenPanes() {
    if (!planFullscreenMap) return;
    if (!planFullscreenMap.getPane('planFullscreenRouteGlowPane')) {
        const pane = planFullscreenMap.createPane('planFullscreenRouteGlowPane');
        pane.style.zIndex = 440;
        pane.style.pointerEvents = 'none';
    }
    if (!planFullscreenMap.getPane('planFullscreenRoutePane')) {
        const pane = planFullscreenMap.createPane('planFullscreenRoutePane');
        pane.style.zIndex = 450;
        pane.style.pointerEvents = 'none';
    }
    // Con preferCanvas:true, Leaflet requiere un renderer dedicado por cada pane personalizado
    // para que las rutas se pinten siempre visibles y sin desfase sobre el canvas de conexiones.
    if (!planFullscreenMap._routeGlowRenderer && typeof L !== 'undefined' && typeof L.svg === 'function') {
        planFullscreenMap._routeGlowRenderer = L.svg({ pane: 'planFullscreenRouteGlowPane', padding: 0.5 });
    }
    if (!planFullscreenMap._routeMainRenderer && typeof L !== 'undefined' && typeof L.svg === 'function') {
        planFullscreenMap._routeMainRenderer = L.svg({ pane: 'planFullscreenRoutePane', padding: 0.5 });
    }
}

function openPlanFullscreenMap() {
    const modal = ensurePlanFullscreenModal();
    // Paradas visibles por defecto al abrir; entidades generales ocultas y circulos limpios.
    planFullscreenNamesVisible = false;
    planFullscreenStopNamesVisible = true;
    planFullscreenIconsMode = false;
    updatePlanFullscreenIconsButton();
    modal.style.display = '';
    modal.style.pointerEvents = '';
    modal.classList.add('open');
    document.body.classList.add('plan-fullscreen-open');

    setTimeout(() => {
        if (!planFullscreenMap) {
            planFullscreenMap = L.map('plan-fullscreen-map', {
                zoomControl: true,
                preferCanvas: true
            }).setView([17.55, -99.50], 8);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '© OpenStreetMap',
                maxZoom: 19
            }).addTo(planFullscreenMap);
            ensurePlanFullscreenPanes();
            planFullscreenRouteLayer = L.layerGroup().addTo(planFullscreenMap);
            planFullscreenLayerGroup = planFullscreenRouteLayer;
            planFullscreenLinkLayer = L.layerGroup().addTo(planFullscreenMap);
            planFullscreenMarkerLayer = L.layerGroup().addTo(planFullscreenMap);
            if (typeof planFullscreenMap.on === 'function') {
                planFullscreenMap.on('zoomstart', () => {
                    document.getElementById('plan-fullscreen-map')?.classList.add('plan-is-zooming');
                });
                planFullscreenMap.on('zoomend moveend', () => {
                    document.getElementById('plan-fullscreen-map')?.classList.remove('plan-is-zooming');
                    if (planFullscreenNamesVisible) schedulePlanFullscreenViewportLabels();
                });
            }
        } else {
            ensurePlanFullscreenPanes();
            if (!planFullscreenRouteLayer) planFullscreenRouteLayer = L.layerGroup().addTo(planFullscreenMap);
            if (!planFullscreenLinkLayer) planFullscreenLinkLayer = L.layerGroup().addTo(planFullscreenMap);
            if (!planFullscreenMarkerLayer) planFullscreenMarkerLayer = L.layerGroup().addTo(planFullscreenMap);
            planFullscreenLayerGroup = planFullscreenRouteLayer;
        }
        planFullscreenMap.invalidateSize(true);
        renderPlanFullscreenMap(true);
    }, 80);
}

function closePlanFullMap() {
    syncPlanTrueFullscreenState(false);
    const activeFs = typeof document !== 'undefined' && (document.fullscreenElement || document.webkitFullscreenElement);
    const exit = typeof document !== 'undefined' && (document.exitFullscreen || document.webkitExitFullscreen);
    if (activeFs && typeof exit === 'function') {
        try {
            Promise.resolve(exit.call(document)).catch(() => {});
        } catch (_) {}
    }
    if (typeof document !== 'undefined' && document.body) {
        document.body.classList.remove('plan-fullscreen-open');
    }
    const modal = document.getElementById('plan-map-fullscreen-mo');
    if (modal) {
        modal.classList.remove('open');
        modal.style.display = 'none';
        modal.style.pointerEvents = 'none';
    }
    if (planFullscreenMap) {
        planFullscreenMap.off();
        planFullscreenMap.remove();
    }
    planFullscreenMap = null;
    planFullscreenLayerGroup = null;
    planFullscreenRouteLayer = null;
    planFullscreenDirectRouteLayer = null;
    planFullscreenLinkLayer = null;
    planFullscreenMarkerLayer = null;
    planFullscreenEntityMarkers = [];
    if (planFullscreenLabelRaf && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(planFullscreenLabelRaf);
        planFullscreenLabelRaf = 0;
    }
    planFullscreenRouteRenderId++;
    if (modal && modal.parentNode) modal.parentNode.removeChild(modal);
    resetPlanMapScrollLock();
    setTimeout(resetPlanMapScrollLock, 80);
    setTimeout(() => window.dispatchEvent(new Event('resize')), 120);
}


function renderFullscreenStopDetails(stop) {
    const details = getStopDetails(stop);
    if (!details.length) {
        return '<div class="plan-popup-empty">Sin detalles ligados a esta parada.</div>';
    }
    const countable = details.filter(d => !isNonRealDetailCategory(d?.category));
    const pending = countable.filter(d => d.status !== 'completada' && d.status !== 'no_realizado').length;
    const done = countable.length - pending;
    return `
        <div class="plan-popup-detail-summary">
            <span>${countable.length} detalles</span>
            <span>${pending} pendientes</span>
            <span>${done} hechos</span>
        </div>
        <div class="plan-popup-detail-list">
            ${details.slice(0, 14).map(detail => {
        const isDone = detail.status === 'completada';
        const isNoDone = detail.status === 'no_realizado';
        const report = detail.technicianReport || {};
        const photos = getAdminTechReportPhotos(report);
        return `
                    <div class="plan-popup-detail ${isDone ? 'done' : ''} ${isNoDone ? 'not-done' : ''}" style="border-left-color:${pc(detail.priority)}">
                        <div class="plan-popup-detail-title">
                            <span class="badge ${isDone ? 'bg2' : (isNoDone ? 'ba' : 'bty')}">${isDone ? 'Hecho' : (isNoDone ? 'No realizado' : pl(detail.priority))}</span>
                            ${(typeof isInformationalNonDetailCategory === 'function' ? isInformationalNonDetailCategory(detail.category) : isNonRealDetailCategory(detail.category)) ? '<span class="badge plan-nonreal-badge">No cuenta</span>' : ''}
                            <strong>${escapeHtml(detail.title || 'Detalle')}</strong>
                        </div>
                        <small>${escapeHtml(vl(detail.visitType) || '')}${detail.clientName ? ` · Cliente: ${escapeHtml(detail.clientName)}` : ''}</small>
                        ${renderDetailLocation(detail.detailLocation)}
                        ${report.reason ? `<small><b>Motivo:</b> ${escapeHtml(report.reason)}</small>` : ''}
                        ${report.solution ? `<small><b>Solución:</b> ${escapeHtml(report.solution)}</small>` : ''}
                        ${report.materialUsed ? `<small><b>Material:</b> ${escapeHtml(report.materialUsed)}</small>` : ''}
                        ${photos.length ? renderEvidenceThumbnails(photos, `${detail.id}-popup`) : ''}
                    </div>`;
    }).join('')}
            ${details.length > 14 ? `<div class="plan-popup-more">+ ${details.length - 14} detalles más</div>` : ''}
        </div>`;
}

function setFullscreenRouteInfo(message) {
    const el = document.getElementById('plan-fullscreen-route-info');
    if (el) el.textContent = message || 'Vista general de paradas, antenas y pueblos del plan.';
}

function syncPlanFullscreenViewportLabels() {
    planFullscreenLabelRaf = 0;
    if (!planFullscreenMap || !planFullscreenNamesVisible || !planFullscreenEntityMarkers.length) return;
    const hasBounds = typeof planFullscreenMap.getBounds === 'function';
    const bounds = hasBounds ? planFullscreenMap.getBounds()?.pad?.(0.12) : null;
    const zoom = typeof planFullscreenMap.getZoom === 'function' ? Number(planFullscreenMap.getZoom() || 10) : 12;
    const canProject = typeof planFullscreenMap.latLngToContainerPoint === 'function';
    // Cuando el mapa está muy alejado, evitamos encimar cientos de etiquetas en el mismo píxel
    // (ahorra >80% de tiempo de pintado y mantiene el mapa legible). Al acercar se ven todas.
    const declutter = canProject && zoom < 12;
    const cellW = zoom <= 8 ? 128 : (zoom === 9 ? 112 : (zoom === 10 ? 92 : 70));
    const cellH = zoom <= 9 ? 26 : 22;
    const occupied = declutter ? new Set() : null;

    for (let i = 0; i < planFullscreenEntityMarkers.length; i++) {
        const entry = planFullscreenEntityMarkers[i];
        const el = typeof entry.marker?.getElement === 'function' ? entry.marker.getElement() : null;
        if (!el) continue;
        let show = !bounds || (typeof bounds.contains === 'function' ? bounds.contains([entry.lat, entry.lng]) : true);
        if (show && declutter) {
            const pt = planFullscreenMap.latLngToContainerPoint([entry.lat, entry.lng]);
            const cellKey = `${Math.floor(pt.x / cellW)}:${Math.floor(pt.y / cellH)}`;
            if (occupied.has(cellKey)) {
                show = false;
            } else {
                occupied.add(cellKey);
            }
        }
        el.classList.toggle('label-in-view', show);
    }
}

function schedulePlanFullscreenViewportLabels() {
    if (planFullscreenLabelRaf) return;
    if (typeof requestAnimationFrame === 'function') {
        planFullscreenLabelRaf = requestAnimationFrame(syncPlanFullscreenViewportLabels);
    } else {
        syncPlanFullscreenViewportLabels();
    }
}

function applyPlanFullscreenNamesVisibility() {
    const mapEl = document.getElementById('plan-fullscreen-map');
    if (mapEl) {
        mapEl.classList.toggle('plan-entity-names-hidden', !planFullscreenNamesVisible);
        mapEl.classList.toggle('plan-stop-names-hidden', !planFullscreenStopNamesVisible);
        mapEl.classList.toggle('plan-icons-mode', planFullscreenIconsMode);
    }
    const btn = document.getElementById('plan-fullscreen-names-btn');
    if (btn) {
        btn.textContent = planFullscreenNamesVisible ? 'Ocultar nombres' : 'Ver nombres';
        btn.classList.toggle('is-active', planFullscreenNamesVisible);
    }
    const stopBtn = document.getElementById('plan-fullscreen-stop-names-btn');
    if (stopBtn) {
        stopBtn.textContent = planFullscreenStopNamesVisible ? 'Ocultar nombres de paradas' : 'Ver nombres de paradas';
        stopBtn.classList.toggle('is-active', planFullscreenStopNamesVisible);
    }
    if (planFullscreenNamesVisible) {
        schedulePlanFullscreenViewportLabels();
    }
}

function togglePlanFullscreenNames() {
    planFullscreenNamesVisible = !planFullscreenNamesVisible;
    applyPlanFullscreenNamesVisibility();
}

function togglePlanFullscreenStopNames() {
    planFullscreenStopNamesVisible = !planFullscreenStopNamesVisible;
    applyPlanFullscreenNamesVisibility();
}

function updatePlanFullscreenIconsButton() {
    const btn = document.getElementById('plan-fullscreen-icons-btn');
    if (btn) {
        btn.textContent = planFullscreenIconsMode ? 'Ver círculos' : 'Ver iconos';
        btn.classList.toggle('is-active', planFullscreenIconsMode);
    }
    const mapEl = document.getElementById('plan-fullscreen-map');
    if (mapEl) {
        mapEl.classList.toggle('plan-icons-mode', planFullscreenIconsMode);
    }
}

function togglePlanFullscreenIcons() {
    planFullscreenIconsMode = !planFullscreenIconsMode;
    updatePlanFullscreenIconsButton();
}

function addFullscreenRouteLine(layer) {
    if (!planFullscreenMap) return layer;
    if (!planFullscreenRouteLayer) planFullscreenRouteLayer = L.layerGroup().addTo(planFullscreenMap);
    layer.addTo(planFullscreenRouteLayer);
    if (typeof layer.bringToFront === 'function') layer.bringToFront();
    if (typeof layer.eachLayer === 'function') {
        layer.eachLayer(item => {
            if (typeof item.bringToFront === 'function') item.bringToFront();
        });
    }
    return layer;
}

function setFullscreenDirectRoute(latLngs) {
    if (!planFullscreenMap) return;
    ensurePlanFullscreenPanes();
    if (planFullscreenDirectRouteLayer) {
        planFullscreenMap.removeLayer(planFullscreenDirectRouteLayer);
        planFullscreenDirectRouteLayer = null;
    }
    if (!Array.isArray(latLngs) || latLngs.length < 2) return;
    const glowRenderer = planFullscreenMap._routeGlowRenderer || undefined;
    const mainRenderer = planFullscreenMap._routeMainRenderer || undefined;
    planFullscreenDirectRouteLayer = L.layerGroup().addTo(planFullscreenMap);
    L.polyline(latLngs, {
        pane: 'planFullscreenRouteGlowPane',
        renderer: glowRenderer,
        color: '#ffffff',
        weight: 10,
        opacity: 0.92,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false
    }).addTo(planFullscreenDirectRouteLayer);
    L.polyline(latLngs, {
        pane: 'planFullscreenRoutePane',
        renderer: mainRenderer,
        color: '#0b63ce',
        weight: 5,
        opacity: 0.95,
        dashArray: '10 8',
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false
    }).addTo(planFullscreenDirectRouteLayer);
}

function getDrivingDirectionsUrl(stops) {
    const rawPoints = (stops || [])
        .map(stop => ({ lat: safeFloat(stop.lat), lng: safeFloat(stop.lng), name: stop.name || '', equipmentId: stop.equipmentId || '' }))
        .filter(point => !isNaN(point.lat) && !isNaN(point.lng));
    const points = ensureRoutePointsStartAtWiFiMex(rawPoints);
    if (points.length < 2) return '';
    const origin = points[0];
    const destination = points[points.length - 1];
    const middle = points.slice(1, -1).slice(0, 23);
    const params = new URLSearchParams({
        api: '1',
        travelmode: 'driving',
        origin: `${origin.lat},${origin.lng}`,
        destination: `${destination.lat},${destination.lng}`
    });
    if (middle.length) params.set('waypoints', middle.map(point => `${point.lat},${point.lng}`).join('|'));
    return `https://www.google.com/maps/dir/?${params.toString()}`;
}

const PLAN_TOWER_ICON_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v16"/><path d="M7.5 21 12 7l4.5 14"/><path d="M9 15h6"/><path d="M8 19h8"/><circle cx="12" cy="5" r="1.4" fill="currentColor"/><path d="M8.5 2.8a5 5 0 0 0 0 5.4"/><path d="M15.5 2.8a5 5 0 0 1 0 5.4"/></svg>';
const PLAN_TOWN_ICON_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11 12 3l9 8"/><path d="M5 10v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V10"/><path d="M9.5 21v-6h5v6"/></svg>';
const PLAN_ORIGIN_ICON_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="m12 2 2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z"/></svg>';

function isPlanStopTower(stop) {
    if (!stop) return false;
    if (stop.isOrigin) return false;
    if (stop.isAntenna) return true;
    if (stop.type === 'equipment' || stop.type === 'tower' || stop.type === 'antenna') return true;
    return Boolean(stop.equipmentId && !stop.nodeId);
}

function formatPlanNodeMapLabel(node, fallbackName = '') {
    const toUpper = v => String(v || '').trim().toLocaleUpperCase('es-MX');
    if (!node) return toUpper(fallbackName || 'PUEBLO');
    const code = toUpper(node.nodeCode || node.code || '');
    const town = toUpper(node.town || node.name || fallbackName || '');
    if (!code) return town || 'PUEBLO';
    if (!town) return code;
    if (town === code || town.startsWith(`${code} `) || town.startsWith(`${code}·`) || town.startsWith(`${code} ·`)) {
        return town.replace(/\s*·\s*/g, ' ').replace(/\s+/g, ' ').trim();
    }
    return `${code} ${town}`;
}

function getPlanMapStopDisplayName(stop) {
    if (!stop) return 'Parada';
    if (stop.isOrigin) return stop.name || 'WiFi-Mex';
    if (isPlanStopTower(stop)) {
        const eq = stop.equipmentId ? (state.equipment || []).find(e => e && !e.deletedAt && e.id === stop.equipmentId) : null;
        return (eq?.name || stop.name || 'Antena').trim();
    }
    let node = stop.nodeId ? (state.nodes || []).find(n => n && !n.deletedAt && n.id === stop.nodeId) : null;
    if (!node && stop.name) {
        const norm = typeof normalizeName === 'function' ? normalizeName(stop.name) : String(stop.name).trim().toLowerCase();
        node = (state.nodes || []).find(n => n && !n.deletedAt && (
            (typeof normalizeName === 'function' ? normalizeName(n.town || n.name) : String(n.town || n.name || '').trim().toLowerCase()) === norm ||
            (typeof normalizeName === 'function' ? normalizeName(getNodeLabel(n)) : String(getNodeLabel(n) || '').trim().toLowerCase()) === norm
        )) || null;
    }
    if (node) return formatPlanNodeMapLabel(node, stop.name || '');
    const rawCode = String(stop.nodeCode || '').trim().toLocaleUpperCase('es-MX');
    const rawName = String(stop.name || 'PUEBLO').trim().toLocaleUpperCase('es-MX');
    if (rawCode && !rawName.startsWith(rawCode)) return `${rawCode} ${rawName}`;
    return rawName;
}

function makePlanPointIcon(color, label = '', shape = 'circle', useIcons = true) {
    const isTower = shape === 'square' || shape === 'tower' || shape === 'antenna';
    if (!useIcons) {
        return L.divIcon({
            html: `<div class="plan-fullscreen-point-marker plan-point-circle is-dot" style="--point-color:${escapeAttr(color || '#22c55e')}">${label ? `<span class="plan-point-micro-label">${escapeHtml(label)}</span>` : ''}</div>`,
            className: '',
            iconSize: [16, 16],
            iconAnchor: [8, 8]
        });
    }
    const svg = isTower ? PLAN_TOWER_ICON_SVG : PLAN_TOWN_ICON_SVG;
    const size = isTower ? 26 : 24;
    const anchor = Math.round(size / 2);
    return L.divIcon({
        html: `<div class="plan-fullscreen-point-marker plan-map-entity-icon ${isTower ? 'plan-point-square is-tower' : 'plan-point-circle is-town'}" style="--point-color:${escapeAttr(color || '#22c55e')}">${svg}${label ? `<span class="plan-point-micro-label">${escapeHtml(label)}</span>` : ''}</div>`,
        className: '',
        iconSize: [size, size],
        iconAnchor: [anchor, anchor]
    });
}

function makePlanFullscreenStopCircleIcon(orderNum) {
    return L.divIcon({
        html: `<div class="plan-fullscreen-stop-marker">${escapeHtml(String(orderNum || ''))}</div>`,
        className: '',
        iconSize: [30, 30],
        iconAnchor: [15, 15]
    });
}

function makePlanFullscreenFastEntityIcon(color, kind, labelText, hasResidential = false) {
    const isTower = kind === 'tower' || kind === 'square' || kind === 'antenna';
    const resBadge = hasResidential ? '<span class="plan-fs-res-badge" title="Tiene detalle o instalación residencial">R</span>' : '';
    return L.divIcon({
        html: `<div class="plan-fs-node ${isTower ? 'is-tower' : 'is-town'}" style="--point-color:${escapeAttr(color || '#22c55e')}">${resBadge}<span class="plan-fast-label">${escapeHtml(labelText || '')}</span></div>`,
        className: 'plan-fs-marker',
        iconSize: [24, 24],
        iconAnchor: [12, 12]
    });
}

function makePlanFullscreenFastStopIcon(stop, orderNum, labelText) {
    const isOrigin = Boolean(stop?.isOrigin);
    const isTower = !isOrigin && isPlanStopTower(stop);
    const kindClass = isOrigin ? 'is-origin' : (isTower ? 'is-tower' : 'is-town');
    const badge = isOrigin ? '★' : String(orderNum || '');
    return L.divIcon({
        html: `<div class="plan-fs-stop ${kindClass}"><span class="plan-fs-stop-glyph" aria-hidden="true"></span><span class="plan-fs-stop-num">${escapeHtml(badge)}</span><span class="plan-fast-stop-label">${escapeHtml(labelText || '')}</span></div>`,
        className: 'plan-fs-marker plan-fs-stop-wrap',
        iconSize: [32, 32],
        iconAnchor: [16, 16]
    });
}

function makePlanStopMarkerIcon(stop, orderNum, options = {}) {
    const isOrigin = Boolean(stop?.isOrigin);
    const isTower = !isOrigin && isPlanStopTower(stop);
    const dayAbbr = String(options.dayAbbr || '').trim();
    const kindClass = isOrigin ? 'is-origin' : (isTower ? 'is-tower' : 'is-town');
    const svg = isOrigin ? PLAN_ORIGIN_ICON_SVG : (isTower ? PLAN_TOWER_ICON_SVG : PLAN_TOWN_ICON_SVG);
    const badge = isOrigin ? '★' : String(orderNum || '');
    return L.divIcon({
        html: `<div class="plan-stop-icon ${kindClass}">${svg}<span class="plan-stop-icon-num">${escapeHtml(badge)}</span>${dayAbbr ? `<span class="plan-stop-icon-day">${escapeHtml(dayAbbr)}</span>` : ''}</div>`,
        className: '',
        iconSize: [34, 34],
        iconAnchor: [17, 17]
    });
}

function renderPlanFullscreenConnections(bounds = []) {
    if (!planFullscreenLinkLayer) return;
    const inferredLinks = new Map();
    (state.workOrders || []).forEach(order => {
        if (!order || order.deletedAt || !order.equipmentId || !order.nodeId) return;
        if (!inferredLinks.has(order.equipmentId)) inferredLinks.set(order.equipmentId, new Set());
        inferredLinks.get(order.equipmentId).add(order.nodeId);
    });
    (state.equipment || []).filter(eq => !eq.deletedAt).forEach(eq => {
        const eqLat = safeFloat(eq.lat);
        const eqLng = safeFloat(eq.lng);
        if (isNaN(eqLat) || isNaN(eqLng)) return;
        const linkedIds = new Set(getEquipmentLinkedNodeIds(eq.id));
        (inferredLinks.get(eq.id) || new Set()).forEach(nodeId => linkedIds.add(nodeId));
        (state.nodes || []).filter(node => node && !node.deletedAt && linkedIds.has(node.id)).forEach(node => {
            const nodeLat = safeFloat(node.lat);
            const nodeLng = safeFloat(node.lng);
            if (isNaN(nodeLat) || isNaN(nodeLng)) return;
            L.polyline([[eqLat, eqLng], [nodeLat, nodeLng]], {
                color: '#0ea5e9',
                weight: 3,
                opacity: .72,
                dashArray: '7 7'
            }).addTo(planFullscreenLinkLayer).bindPopup(
                `<strong>${escapeHtml(eq.name || 'Antena')}</strong><br>→ ${escapeHtml(getNodeLabel(node) || 'Nodo')}`
            );
            bounds.push([eqLat, eqLng], [nodeLat, nodeLng]);
        });
    });
}

function renderFullscreenRoadGeometry(route, stopsCount) {
    if (!planFullscreenMap || !route?.geometry) return null;
    planFullscreenRouteLayer.clearLayers();
    if (planFullscreenDirectRouteLayer) {
        planFullscreenMap.removeLayer(planFullscreenDirectRouteLayer);
        planFullscreenDirectRouteLayer = null;
    }

    ensurePlanFullscreenPanes();
    const glowRenderer = planFullscreenMap._routeGlowRenderer || undefined;
    const mainRenderer = planFullscreenMap._routeMainRenderer || undefined;
    const roadOutline = addFullscreenRouteLine(L.geoJSON(route.geometry, {
        pane: 'planFullscreenRouteGlowPane',
        renderer: glowRenderer,
        style: {
            pane: 'planFullscreenRouteGlowPane',
            renderer: glowRenderer,
            color: '#ffffff',
            weight: 12,
            opacity: 0.95,
            lineCap: 'round',
            lineJoin: 'round'
        },
        interactive: false
    }));
    addFullscreenRouteLine(L.geoJSON(route.geometry, {
        pane: 'planFullscreenRoutePane',
        renderer: mainRenderer,
        style: {
            pane: 'planFullscreenRoutePane',
            renderer: mainRenderer,
            color: '#075eaa',
            weight: 6.5,
            opacity: 0.98,
            lineCap: 'round',
            lineJoin: 'round'
        },
        interactive: false
    }));
    addFullscreenRouteLine(L.geoJSON(route.geometry, {
        pane: 'planFullscreenRoutePane',
        renderer: mainRenderer,
        style: {
            pane: 'planFullscreenRoutePane',
            renderer: mainRenderer,
            color: '#00a3ff',
            weight: 2.8,
            opacity: 1,
            lineCap: 'round',
            lineJoin: 'round'
        },
        interactive: false
    }));
    const km = (Number(route.distance || 0) / 1000).toFixed(1);
    const min = Math.round(Number(route.duration || 0) / 60);
    setFullscreenRouteInfo(`Ruta por carretera en orden de numeración: ${km} km · ${min} min · ${stopsCount} paradas.`);
    const roadBounds = roadOutline?.getBounds?.();
    return roadBounds?.isValid?.() ? roadBounds : null;
}

async function drawFullscreenOrderedRoute(stops, renderId) {
    if (!planFullscreenMap) return null;
    ensurePlanFullscreenPanes();
    if (!planFullscreenRouteLayer) planFullscreenRouteLayer = L.layerGroup().addTo(planFullscreenMap);
    if (!stops || stops.length < 2) {
        setFullscreenRouteInfo(stops?.length ? 'Una sola parada en el plan.' : 'Sin paradas para trazar ruta.');
        return null;
    }

    const latLngs = stops
        .map(stop => [safeFloat(stop.lat), safeFloat(stop.lng)])
        .filter(([lat, lng]) => !isNaN(lat) && !isNaN(lng));
    if (latLngs.length < 2) return null;

    const cacheKey = getRoadRouteCacheKey(stops);
    const cachedRoute = cacheKey ? planRoadRouteCache.get(cacheKey) : null;
    if (cachedRoute && !cachedRoute.isDirectFallback) {
        return renderFullscreenRoadGeometry(cachedRoute, stops.length);
    }

    setFullscreenRouteInfo(`Trazando ruta en orden de numeración: ${stops.length} paradas...`);
    planFullscreenRouteLayer.clearLayers();
    setFullscreenDirectRoute(latLngs);

    try {
        const route = await fetchRoadRouteChunked(stops, 24);
        if (renderId !== planFullscreenRouteRenderId || !planFullscreenMap) return null;
        if (route && !route.isDirectFallback) {
            return renderFullscreenRoadGeometry(route, stops.length);
        }
        setFullscreenRouteInfo(`Ruta directa en orden de numeración · ${stops.length} paradas.`);
        return L.latLngBounds(latLngs);
    } catch (e) {
        if (renderId !== planFullscreenRouteRenderId) return null;
        setFullscreenRouteInfo(`Ruta directa en orden de numeración · ${stops.length} paradas.`);
        return L.latLngBounds(latLngs);
    }
}

async function renderPlanFullscreenMap(forceFit = false) {
    if (!planFullscreenMap) return;
    const renderId = ++planFullscreenRouteRenderId;
    ensurePlanFullscreenPanes();
    if (!planFullscreenRouteLayer) planFullscreenRouteLayer = L.layerGroup().addTo(planFullscreenMap);
    if (!planFullscreenLinkLayer) planFullscreenLinkLayer = L.layerGroup().addTo(planFullscreenMap);
    if (!planFullscreenMarkerLayer) planFullscreenMarkerLayer = L.layerGroup().addTo(planFullscreenMap);
    planFullscreenLayerGroup = planFullscreenRouteLayer;
    planFullscreenRouteLayer.clearLayers();
    if (planFullscreenDirectRouteLayer) {
        planFullscreenMap.removeLayer(planFullscreenDirectRouteLayer);
        planFullscreenDirectRouteLayer = null;
    }
    planFullscreenLinkLayer.clearLayers();
    planFullscreenMarkerLayer.clearLayers();
    planFullscreenEntityMarkers = [];

    const bounds = [];
    const addBound = (lat, lng) => {
        if (!isNaN(lat) && !isNaN(lng)) bounds.push([lat, lng]);
    };
    const routeBounds = [];
    const addRouteBound = (lat, lng) => {
        if (!isNaN(lat) && !isNaN(lng)) routeBounds.push([lat, lng]);
    };

    const stops = getPlanMapStops()
        .map((stop, index) => {
            const pos = getStopCurrentPosition(stop);
            return {
                ...stop,
                ...pos,
                mapOrder: index + 1,
                lat: safeFloat(pos.lat),
                lng: safeFloat(pos.lng)
            };
        })
        .filter(stop => !isNaN(stop.lat) && !isNaN(stop.lng));
    const stopByEquipmentId = new Map(stops.filter(stop => stop.equipmentId).map(stop => [stop.equipmentId, stop]));
    const stopByNodeId = new Map(stops.filter(stop => stop.nodeId).map(stop => [stop.nodeId, stop]));
    const directionsUrl = getDrivingDirectionsUrl(stops);
    const infoEl = document.getElementById('plan-fullscreen-route-info');
    const catalogInfoEl = document.getElementById('plan-fullscreen-catalog-info');
    document.querySelectorAll('.plan-drive-link').forEach(link => link.remove());
    if (directionsUrl) {
        const linkHtml = `<a class="btn bsm bc plan-drive-link" href="${escapeAttr(directionsUrl)}" target="_blank" rel="noopener">Abrir ruta en Google Maps</a>`;
        if (catalogInfoEl) catalogInfoEl.insertAdjacentHTML('beforebegin', linkHtml);
        else if (infoEl) infoEl.insertAdjacentHTML('afterend', linkHtml);
    }

    // Dibujamos primero conexiones, catálogo (antenas + pueblos) y paradas de inmediato,
    // y en paralelo calculamos la ruta por carretera sin bloquear la aparición de marcadores.
    updatePlanFullscreenIconsButton();
    const routedStops = ensureRoutePointsStartAtWiFiMex(stops);
    const roadRoutePromise = drawFullscreenOrderedRoute(routedStops, renderId).catch(() => null);
    renderPlanFullscreenConnections(bounds);

    const mapEquipment = (state.equipment || []).filter(eq => eq && !eq.deletedAt && !isNaN(safeFloat(eq.lat)) && !isNaN(safeFloat(eq.lng)));
    const mapNodes = (state.nodes || []).filter(node => node && !node.deletedAt && !isNaN(safeFloat(node.lat)) && !isNaN(safeFloat(node.lng)));
    const residentialIds = getPlanFullscreenResidentialEntityIds();
    const activityFilter = document.getElementById('plan-fullscreen-activity-filter')?.value || 'none';
    const activityCounts = getPlanFullscreenActivityPendingCounts(activityFilter);
    const catalogInfo = document.getElementById('plan-fullscreen-catalog-info');
    if (catalogInfo) catalogInfo.textContent = `Mostrando ${mapEquipment.length} antenas y ${mapNodes.length} pueblos con ubicación`;

    mapEquipment.forEach(eq => {
        const existingStop = stopByEquipmentId.get(eq.id);
        const lat = safeFloat(eq.lat);
        const lng = safeFloat(eq.lng);
        if (isNaN(lat) || isNaN(lng)) return;
        const st = getPlanningMapStatus('equipment', eq.id);
        const hasResidential = residentialIds.equipment.has(String(eq.id || ''));
        const displayColor = activityFilter === 'none'
            ? st.color
            : ((activityCounts.equipment.get(String(eq.id || '')) || 0) ? '#ef4444' : '#2563eb');
        const eqLabel = `${eq.name || 'Antena'}${eq.ip ? ` · ${eq.ip}` : ''}`;
        const marker = L.marker([lat, lng], {
            icon: makePlanFullscreenFastEntityIcon(displayColor, 'tower', eqLabel, hasResidential),
            zIndexOffset: existingStop ? 900 : 100
        }).addTo(planFullscreenMarkerLayer);
        marker._planLabelType = 'entity';
        marker._planFastLabel = eqLabel;
        marker.bindPopup(() => `
            <div style="min-width:220px;font-family:'Manrope',sans-serif">
                <div style="font-weight:900;font-size:13px;margin-bottom:4px">${escapeHtml(eq.name || 'Antena')}</div>
                <div class="mono" style="font-size:10px;color:#64748b">${escapeHtml(eq.ip || 'Sin IP')}</div>
                <div style="margin:8px 0"><span class="badge" style="background:${st.color};color:#fff">${st.label}</span></div>
                ${renderMapEntityDetailStats('equipment', eq.id)}
                ${!canManagePlanStops() ? '' : (existingStop
                ? `<button class="btn bsm br" style="margin-top:10px;width:100%" onclick="removeStopFromFullscreen('${escapeAttr(existingStop.mapDay || selectedDay)}','${escapeAttr(existingStop.id)}')">Quitar parada</button>`
                : `<button class="btn bsm bc" style="margin-top:10px;width:100%" onclick="addEquipmentStopFromMap('${escapeAttr(eq.id)}'); setTimeout(() => renderPlanFullscreenMap(true), 180)">Agregar parada</button>`)}
            </div>
        `);
        planFullscreenEntityMarkers.push({ marker, lat, lng, entity: eq, type: 'equipment', normalColor: st.color, hasResidential });
        addBound(lat, lng);
    });

    mapNodes.forEach(node => {
        const existingStop = stopByNodeId.get(node.id);
        const lat = safeFloat(node.lat);
        const lng = safeFloat(node.lng);
        if (isNaN(lat) || isNaN(lng)) return;
        const st = getPlanningMapStatus('node', node.id);
        const hasResidential = residentialIds.node.has(String(node.id || ''));
        const normalColor = st.color || '#22c55e';
        const displayColor = activityFilter === 'none'
            ? normalColor
            : ((activityCounts.node.get(String(node.id || '')) || 0) ? '#ef4444' : '#2563eb');
        const nodeMapLabel = formatPlanNodeMapLabel(node);
        const marker = L.marker([lat, lng], {
            icon: makePlanFullscreenFastEntityIcon(displayColor, 'town', nodeMapLabel || 'NODO', hasResidential),
            zIndexOffset: existingStop ? 900 : 80
        }).addTo(planFullscreenMarkerLayer);
        marker._planLabelType = 'entity';
        marker._planFastLabel = nodeMapLabel || 'NODO';
        marker.bindPopup(() => `
            <div style="min-width:220px;font-family:'Manrope',sans-serif">
                <div style="font-weight:900;font-size:13px;margin-bottom:4px">${escapeHtml(nodeMapLabel || 'NODO')}</div>
                <div style="font-size:11px;color:#64748b">${escapeHtml(getZoneLabel(node.zone || node.region || ''))}</div>
                <div style="margin:8px 0"><span class="badge" style="background:${st.color};color:#fff">${escapeHtml(st.label || 'Nodo')}</span></div>
                ${renderMapEntityDetailStats('node', node.id)}
                ${!canManagePlanStops() ? '' : (existingStop
                ? `<button class="btn bsm br" style="margin-top:10px;width:100%" onclick="removeStopFromFullscreen('${escapeAttr(existingStop.mapDay || selectedDay)}','${escapeAttr(existingStop.id)}')">Quitar parada</button>`
                : `<button class="btn bsm bc" style="margin-top:10px;width:100%" onclick="addNodeStopFromMap('${escapeAttr(node.id)}'); setTimeout(() => renderPlanFullscreenMap(true), 180)">Agregar parada</button>`)}
            </div>
        `);
        planFullscreenEntityMarkers.push({ marker, lat, lng, entity: node, type: 'node', normalColor, hasResidential });
        addBound(lat, lng);
    });

    stops.forEach((stop, index) => {
        const stopDisplayLabel = getPlanMapStopDisplayName(stop);
        const stopFullLabel = `${index + 1}. ${stopDisplayLabel}`;
        const marker = L.marker([stop.lat, stop.lng], {
            icon: makePlanFullscreenFastStopIcon(stop, index + 1, stopFullLabel),
            zIndexOffset: 1100
        }).addTo(planFullscreenMarkerLayer);
        marker._planLabelType = 'stop';
        marker._planFastLabel = stopFullLabel;
        marker.bindPopup(() => `
            <div class="plan-map-popup plan-map-popup-wide">
                <strong>${index + 1}. ${escapeHtml(stopDisplayLabel)}</strong>
                <div style="font-size:11px;color:#64748b;margin-bottom:8px">${safeFloat(stop.lat).toFixed(5)}, ${safeFloat(stop.lng).toFixed(5)}</div>
                ${stop.materialPlanned ? `<div class="plan-popup-material"><b>Material estimado:</b> ${escapeHtml(stop.materialPlanned)}</div>` : ''}
                <label>Detalles de la parada</label>
                ${renderFullscreenStopDetails(stop)}
                <label style="margin-top:10px">Cambiar orden</label>
                <div class="plan-popup-row">
                    <input id="fs-map-order-${escapeAttr(stop.id)}" class="stop-order-input" type="number" min="1" max="${stops.length}" value="${index + 1}">
                    <button class="btn bsm bc" onclick="setMapStopOrder('${escapeAttr(stop.mapDay || selectedDay)}','${escapeAttr(stop.id)}',document.getElementById('fs-map-order-${escapeAttr(stop.id)}').value); setTimeout(() => renderPlanFullscreenMap(true), 220)">Reordenar</button>
                </div>
                ${canManagePlanStops() ? `<button class="btn bsm br" style="margin-top:10px;width:100%" onclick="removeStopFromFullscreen('${escapeAttr(stop.mapDay || selectedDay)}','${escapeAttr(stop.id)}')">Quitar parada</button>` : ''}
            </div>
        `, { maxWidth: 420 });
        addBound(stop.lat, stop.lng);
        addRouteBound(stop.lat, stop.lng);
    });

    if (forceFit || !planFullscreenMap._netopsHasFit) {
        // Priorizar las paradas de la ruta activa y excluir coordenadas atípicas fuera de región
        // (por ejemplo errores de captura en Sudamérica) para que el mapa nunca se aleje de la zona.
        const stopRegional = routeBounds.filter(([lat, lng]) => isPlausibleRegionalCoord(lat, lng));
        const activeStopPoints = stopRegional.length ? stopRegional : routeBounds;
        const catalogRegional = bounds.filter(([lat, lng]) => isPlausibleRegionalCoord(lat, lng));
        const targetPoints = activeStopPoints.length ? activeStopPoints : catalogRegional;
        const completeBounds = L.latLngBounds([]);
        targetPoints.forEach(point => completeBounds.extend(point));
        if (completeBounds.isValid()) {
            const mapSize = planFullscreenMap.getSize();
            const horizontalPadding = mapSize.x < 760 ? 28 : 54;
            const verticalPadding = mapSize.y < 520 ? 28 : 48;
            const targetMaxZoom = targetPoints.length === 1 ? 13 : 12;
            planFullscreenMap.fitBounds(completeBounds, {
                paddingTopLeft: [horizontalPadding, verticalPadding],
                paddingBottomRight: [horizontalPadding, verticalPadding],
                maxZoom: targetMaxZoom
            });
        } else {
            planFullscreenMap.setView([17.55, -99.50], 9);
        }
        planFullscreenMap._netopsHasFit = true;
    }
    if (planFullscreenLinkLayer && typeof planFullscreenLinkLayer.bringToFront === 'function') {
        planFullscreenLinkLayer.bringToFront();
    }
    if (planFullscreenRouteLayer && typeof planFullscreenRouteLayer.bringToFront === 'function') {
        planFullscreenRouteLayer.bringToFront();
    }
    if (planFullscreenDirectRouteLayer && typeof planFullscreenDirectRouteLayer.bringToFront === 'function') {
        planFullscreenDirectRouteLayer.bringToFront();
    }
    if (planFullscreenMarkerLayer && typeof planFullscreenMarkerLayer.bringToFront === 'function') {
        planFullscreenMarkerLayer.bringToFront();
    }
    applyPlanFullscreenNamesVisibility();
    setTimeout(() => planFullscreenMap?.invalidateSize?.(true), 60);

    const roadRouteBounds = await roadRoutePromise;
    if (renderId !== planFullscreenRouteRenderId || !planFullscreenMap) return;
    if (roadRouteBounds?.isValid?.() && forceFit && !bounds.length && !routeBounds.length) {
        planFullscreenMap.fitBounds(roadRouteBounds, { padding: [40, 40], maxZoom: 12 });
    }
    if (planFullscreenMarkerLayer && typeof planFullscreenMarkerLayer.bringToFront === 'function') {
        planFullscreenMarkerLayer.bringToFront();
    }
}

function initCaptureMap() {
    const el = document.getElementById('capture-map');
    if (!el) return;
    if (!captureMap) {
        captureMap = L.map('capture-map').setView([17.55, -99.50], 8);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap',
            maxZoom: 19
        }).addTo(captureMap);
        captureMap.on('click', e => {
            document.getElementById('manual-lat').value = e.latlng.lat.toFixed(6);
            document.getElementById('manual-lng').value = e.latlng.lng.toFixed(6);
            if (captureMarker) captureMap.removeLayer(captureMarker);
            captureMarker = L.marker(e.latlng).addTo(captureMap);
        });
    }
    setTimeout(() => captureMap.invalidateSize(), 80);
}

function dayLabel(id) {
    return PLAN_DAYS.find(d => d.id === id)?.label || id;
}

function autoDistributeGeneralStops() {
    if (selectedTechId !== SHARED_PLAN_ID) {
        notify('Selecciona "Plan general compartido" para repartir', 'err');
        return;
    }

    const generalPlan = getSelectedGeneralPlan();
    const generalStops = visibleStops(generalPlan?.stops);
    if (!generalStops.length) {
        notify('No hay paradas en General para repartir', 'err');
        return;
    }

    const targetDays = [GENERAL_PLAN_DAY];
    const techs = (state.technicians || []).filter(t => !t.deletedAt && t.estado !== 'inactivo');
    if (!techs.length) {
        notify('No hay tecnicos activos para asignar', 'err');
        return;
    }

    state.prepChecked = state.prepChecked || {};
    state.prepChecked.lastAutoDistribute = JSON.parse(JSON.stringify({
        weekPlan: state.weekPlan,
        selectedGeneralPlanId
    }));

    const buckets = {};
    techs.forEach(tech => {
        ensureTechPlan(tech.id);
        buckets[tech.id] = {};
        targetDays.forEach(day => {
            buckets[tech.id][day.id] = [...state.weekPlan[tech.id][day.id]];
        });
    });

    const orderedStops = orderStopsByRegionAndDistance(generalStops);
    orderedStops.forEach(stop => {
        const { techId, dayId } = pickBestAssignmentForStop(stop, buckets, techs, targetDays);
        buckets[techId][dayId].push({ ...stop, autoAssigned: true });
    });

    techs.forEach(tech => {
        targetDays.forEach(day => {
            state.weekPlan[tech.id][day.id] = buckets[tech.id][day.id];
        });
    });
    (generalPlan.stops || []).forEach(stop => {
        if (!stop.deletedAt) stop.deletedAt = new Date().toISOString();
    });
    saveDB();
    renderPlan();
    notify('Paradas generales distribuidas por tecnico y dia');
}

function undoAutoDistribute() {
    const snapshot = state.prepChecked?.lastAutoDistribute;
    if (!snapshot?.weekPlan) {
        notify('No hay una distribucion reciente para deshacer', 'err');
        return;
    }
    state.weekPlan = JSON.parse(JSON.stringify(snapshot.weekPlan));
    selectedGeneralPlanId = snapshot.selectedGeneralPlanId || selectedGeneralPlanId;
    state.prepChecked.lastAutoDistribute = null;
    saveDB();
    renderPlan();
    notify('Distribucion revertida');
}

function orderStopsByRegionAndDistance(stops) {
    const pending = [...stops].sort((a, b) => {
        const regionA = getStopRegion(a);
        const regionB = getStopRegion(b);
        if (regionA !== regionB) return regionA.localeCompare(regionB);
        return (a.name || '').localeCompare(b.name || '');
    });

    const ordered = [];
    while (pending.length) {
        if (!ordered.length) {
            ordered.push(pending.shift());
            continue;
        }
        const last = ordered[ordered.length - 1];
        let bestIndex = 0;
        let bestDistance = Infinity;
        pending.forEach((stop, index) => {
            const distance = getStopDistance(last, stop);
            if (distance < bestDistance) {
                bestDistance = distance;
                bestIndex = index;
            }
        });
        ordered.push(pending.splice(bestIndex, 1)[0]);
    }
    return ordered;
}

function pickBestAssignmentForStop(stop, buckets, techs, targetDays) {
    let bestTechId = techs[0].id;
    let bestDay = targetDays[0].id;
    let bestScore = Infinity;

    techs.forEach(tech => {
        targetDays.forEach(day => {
            const dayStops = buckets[tech.id][day.id];
            const activeDayStops = visibleStops(dayStops);
            const last = activeDayStops[activeDayStops.length - 1];
            const distance = last ? getStopDistance(last, stop) : 0;
            const regionPenalty = last && getStopRegion(last) !== getStopRegion(stop) ? 35 : 0;
            const zonePenalty = tech.regiones?.length && !tech.regiones.includes(getStopRegion(stop)) ? 50 : 0;
            const score = activeDayStops.length * 120 + distance + regionPenalty + zonePenalty;
            if (score < bestScore) {
                bestScore = score;
                bestTechId = tech.id;
                bestDay = day.id;
            }
        });
    });

    return { techId: bestTechId, dayId: bestDay };
}

function getStopRegion(stop) {
    if (stop.region) return stop.region;
    if (stop.equipmentId) {
        const eq = (state.equipment || []).find(e => e.id === stop.equipmentId);
        const pos = getStopCurrentPosition(stop);
        return eq?.region || getNearestRegion(pos.lat, pos.lng) || 'general';
    }
    const pos = getStopCurrentPosition(stop);
    return getNearestRegion(pos.lat, pos.lng) || 'general';
}

function getStopDistance(a, b) {
    const aLat = safeFloat(a.lat);
    const aLng = safeFloat(a.lng);
    const bLat = safeFloat(b.lat);
    const bLng = safeFloat(b.lng);
    if ([aLat, aLng, bLat, bLng].some(Number.isNaN)) return 9999;
    return Math.sqrt(Math.pow(aLat - bLat, 2) + Math.pow(aLng - bLng, 2));
}

function getInitialPlanTechId(activeTechs) {
    return SHARED_PLAN_ID;
}

function getInitialDayForTech(techId) {
    return 'general';
}

function hasAnyStopsForTech(techId) {
    return PLAN_DAYS.some(day => getPlanStopsForTech(techId, day.id).length > 0);
}

function getPlanStopsForTech(techId, day) {
    return visibleStops(getPlanStopsRef(techId, day));
}

function getPlanMapStopsLegacy() {
    if (selectedTechId === SHARED_PLAN_ID) {
        return getPlanStops('general').map((stop, index) => ({
            ...stop,
            mapDay: 'general',
            mapIndex: index,
            mapLabel: `General · ${index + 1}. ${stop.name || getSelectedGeneralPlan().name}`
        }));
    }

    return getPlanStops(selectedDay).map((stop, index) => ({
        ...stop,
        mapDay: selectedDay,
        mapIndex: index,
        mapLabel: `${dayLabel(selectedDay)} · ${index + 1}. ${stop.name || 'Parada'}`
    }));
}

function getPlanMapStops() {
    const day = selectedTechId === SHARED_PLAN_ID ? 'general' : selectedDay;
    const stops = getPlanStopsForView(day)
        .filter(stop => !stop.deletedAt)
        .sort((a, b) => String(a.scheduledDate || '9999').localeCompare(String(b.scheduledDate || '9999')));
    return stops.map((stop, index) => {
        const equipment = stop.equipmentId ? (state.equipment || []).find(item => item.id === stop.equipmentId && !item.deletedAt) : null;
        const node = stop.nodeId ? (state.nodes || []).find(item => item.id === stop.nodeId && !item.deletedAt) : null;
        const stopName = isTechnicianPlanView()
            ? (node ? formatPlanNodeMapLabel(node, stop.name || '') : getTechnicianStopName(stop, equipment, node))
            : getPlanMapStopDisplayName(stop);
        return { ...stop, ...getStopCurrentPosition(stop), mapDay: day, mapIndex: index, mapLabel: `${index + 1}. ${stopName}` };
    });
}


function setTechnicianNoPhone() {
    const el = document.getElementById('tech-completion-phone');
    if (el) el.value = '0000000000';
}
function setTechnicianInstallNoPhone() {
    const el = document.getElementById('tech-install-phone');
    if (el) el.value = '0000000000';
}

async function openTechnicianCompletionForm(detailId) {
    if (!isTechnicianPlanView()) return;
    let detail = (state.workOrders || []).find(item => item.id === detailId && !item.deletedAt);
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
    window._currentTechnicianCompletionDetail = detail;
    if (Array.isArray(state.workOrders) && !state.workOrders.some(w => w.id === detail.id)) {
        state.workOrders.push(detail);
    }
    if (typeof saveWorkOrdersToGlobalCache === 'function') {
        saveWorkOrdersToGlobalCache([detail]);
    }
    const editingCompleted = detail.status === 'completada';
    technicianCompletionDetailId = detail.id;
    technicianCompletionPhotos = getAdminTechReportPhotos(detail.technicianReport || {}).slice(0, 6);
    let modal = document.getElementById('tech-completion-mo');
    if (!modal) {
        document.body.insertAdjacentHTML('beforeend', `<div class="mo" id="tech-completion-mo"><div class="md tech-installation-modal tech-completion-modal"><div class="tech-installation-head"><div><div class="mt2">Terminar trabajo</div><small>Anota lo que hiciste y toma foto de evidencia.</small></div><button class="btn bsm bgh" type="button" onclick="closeTechnicianCompletionForm()">Cerrar</button></div><div class="row2"><div class="fi"><label>Cliente</label><input id="tech-completion-client" placeholder="Nombre completo"></div><div class="fi"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><label style="margin:0;">Teléfono</label><button type="button" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;height:24px;min-height:24px;cursor:pointer;" onclick="setTechnicianNoPhone()">No tiene número</button></div><input id="tech-completion-phone" type="tel" inputmode="tel" placeholder="10 dígitos (o 'No tiene número')"></div></div><div class="fi"><label>Ubicación (coordenadas)</label><div class="tech-coordinate-row"><input id="tech-completion-location" class="mono" placeholder="18.09563, -99.19604"><button class="btn bgh" type="button" onclick="useCurrentTechnicianCoordinates()">Mi ubicación actual</button></div></div><div class="fi"><label>Detalle realizado <span style="color:#ef4444;font-weight:900;">* (Obligatorio)</span></label><textarea id="tech-completion-work" rows="3" placeholder="Describe el trabajo o detalle realizado..."></textarea></div><div class="fi" id="tech-completion-material-wrap"><label>Material utilizado <span style="color:#ef4444;font-weight:900;">* (Obligatorio)</span></label><textarea id="tech-completion-material" rows="3" placeholder="Describe el material utilizado "></textarea></div><div class="fi"><label>Notas extras <span class="optional-label">Opcional</span></label><textarea id="tech-completion-notes" rows="2" placeholder="Comentarios adicionales (opcional)..."></textarea></div><div class="tech-evidence-box"><strong>Fotos del trabajo</strong><small>Toma o sube al menos 1 foto (máx. 6).</small><div class="tech-evidence-actions"><label class="btn bc">Tomar foto<input type="file" accept="image/*" capture="environment" onchange="addTechnicianCompletionPhotos(this.files);this.value=''" hidden></label><label class="btn bgh">De galería<input type="file" accept="image/*" multiple onchange="addTechnicianCompletionPhotos(this.files);this.value=''" hidden></label></div><div id="tech-completion-evidence-preview" class="tech-install-evidence-preview"></div></div><div class="tech-completion-actions-row" style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap;"><button class="btn bc bfu" type="button" style="flex:1 1 200px;" onclick="saveTechnicianCompletion()">Guardar y terminar</button><button class="btn ba tech-modal-btn-incomplete" type="button" style="background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;font-weight:800;padding:0 18px;min-height:50px;border-radius:14px;cursor:pointer;" onclick="markCurrentDetailIncompleteFromModal()">No se pudo realizar</button></div></div></div>`);
        modal = document.getElementById('tech-completion-mo');
    }
    const completionPhone = document.getElementById('tech-completion-phone');
    const completionPhoneLabel = completionPhone?.closest('.fi')?.querySelector('label');
    if (completionPhoneLabel) completionPhoneLabel.innerHTML = 'Teléfono <span class="optional-label">Opcional</span>';
    if (completionPhone) completionPhone.placeholder = '10 dígitos (o "No tiene número")';
    const modalTitle = modal.querySelector('.tech-installation-head .mt2');
    const modalSubtitle = modal.querySelector('.tech-installation-head small');
    const saveButton = modal.querySelector('.tech-completion-actions-row button.bfu') || modal.querySelector('.tech-completion-modal > button:last-child');
    const incompleteBtn = modal.querySelector('.tech-modal-btn-incomplete');
    if (incompleteBtn) incompleteBtn.style.display = editingCompleted ? 'none' : 'inline-flex';
    if (modalTitle) modalTitle.textContent = editingCompleted ? 'Editar trabajo' : 'Terminar trabajo';
    if (modalSubtitle) modalSubtitle.textContent = editingCompleted
        ? 'Modifica los datos del reporte.'
        : 'Anota lo que hiciste y toma foto de evidencia.';
    if (saveButton) saveButton.textContent = editingCompleted ? 'Guardar cambios' : 'Guardar y terminar';
    document.getElementById('tech-completion-client').value = detail.clientName || '';
    document.getElementById('tech-completion-phone').value = detail.clientPhone || detail.phone || detail.technicianReport?.phone || '';
    document.getElementById('tech-completion-location').value = detail.detailLocation || (!isNaN(safeFloat(detail.lat)) && !isNaN(safeFloat(detail.lng)) ? `${detail.lat}, ${detail.lng}` : '');
    document.getElementById('tech-completion-work').value = detail.technicianReport?.solution || '';
    document.getElementById('tech-completion-notes').value = detail.technicianReport?.observations || '';
    const compMatInput = document.getElementById('tech-completion-material');
    if (compMatInput) {
        compMatInput.value = detail.technicianReport?.materialUsed || '';
        compMatInput.classList.remove('is-invalid-input');
        compMatInput.oninput = () => compMatInput.classList.remove('is-invalid-input');
    }
    const compWorkInput = document.getElementById('tech-completion-work');
    if (compWorkInput) {
        compWorkInput.classList.remove('is-invalid-input');
        compWorkInput.oninput = () => compWorkInput.classList.remove('is-invalid-input');
        const workLabel = compWorkInput.closest('.fi')?.querySelector('label');
        if (workLabel) workLabel.innerHTML = 'Detalle realizado <span style="color:#ef4444;font-weight:900;">* (Obligatorio)</span>';
    }

    renderTechnicianCompletionPhotos();
    OM('tech-completion-mo');
}

function markCurrentDetailIncompleteFromModal() {
    const detailId = technicianCompletionDetailId;
    if (!detailId) return;
    const stop = getPlanStopsForView('general').find(s => (s.detailIds || []).includes(detailId));
    CM('tech-completion-mo');
    reportPlanDetailIncomplete(detailId, stop?.id || '');
}

async function closeTechnicianCompletionForm() {
    const work = document.getElementById('tech-completion-work')?.value.trim() || '';
    const mat = document.getElementById('tech-completion-material')?.value.trim() || '';
    const notes = document.getElementById('tech-completion-notes')?.value.trim() || '';
    const hasPhotos = technicianCompletionPhotos && technicianCompletionPhotos.length > 0;
    if (work || mat || notes || hasPhotos) {
        const ok = await askConfirmation({
            title: 'Descartar cambios',
            message: 'Tienes información o fotos sin guardar. ¿Deseas salir sin terminar?',
            confirmText: 'Salir sin guardar',
            cancelText: 'Continuar editando',
            tone: 'danger'
        });
        if (!ok) return;
    }
    technicianCompletionPhotos = [];
    technicianCompletionDetailId = '';
    CM('tech-completion-mo');
}

function useCurrentTechnicianCoordinates() {
    const input = document.getElementById('tech-completion-location');
    const detail = (state.workOrders || []).find(item => item.id === technicianCompletionDetailId && !item.deletedAt);
    const stop = (typeof getPlanMapStops === 'function' ? getPlanMapStops().find(s => (s.detailIds || []).includes(technicianCompletionDetailId) || s.id === detail?.stopId) : null);

    if (!navigator.geolocation) {
        if (input && !input.value) {
            if (stop && stop.lat && stop.lng) {
                input.value = `${Number(stop.lat).toFixed(6)}, ${Number(stop.lng).toFixed(6)}`;
                notify('Ubicación del sitio asignada.', 'ok');
                return;
            } else if (detail && detail.lat && detail.lng) {
                input.value = `${Number(detail.lat).toFixed(6)}, ${Number(detail.lng).toFixed(6)}`;
                notify('Ubicación previa asignada.', 'ok');
                return;
            }
        }
        return notify('Este dispositivo no permite GPS. Puedes escribir las coordenadas manualmente.', 'warn');
    }

    navigator.geolocation.getCurrentPosition(position => {
        if (input) input.value = `${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`;
        notify('Ubicación GPS obtenida.', 'ok');
    }, () => {
        if (input && !input.value) {
            if (stop && stop.lat && stop.lng) {
                input.value = `${Number(stop.lat).toFixed(6)}, ${Number(stop.lng).toFixed(6)}`;
                notify('GPS no disponible. Se asignó la ubicación del sitio.', 'warn');
                return;
            } else if (detail && detail.lat && detail.lng) {
                input.value = `${Number(detail.lat).toFixed(6)}, ${Number(detail.lng).toFixed(6)}`;
                notify('GPS no disponible. Se asignó la ubicación previa.', 'warn');
                return;
            }
        }
        notify('GPS no disponible en este momento.', 'warn');
    }, { enableHighAccuracy: false, timeout: 7000, maximumAge: 60000 });
}

async function addTechnicianCompletionPhotos(fileList) {
    const files = Array.from(fileList || []).filter(file => /^image\//i.test(file.type));
    const available = Math.max(0, 6 - technicianCompletionPhotos.length);
    if (!available) return notify('Puedes agregar máximo 6 fotos.', 'err');
    for (const file of files.slice(0, available)) {
        try {
            const photo = await compressTechnicianPhoto(file);
            if (photo) technicianCompletionPhotos.push(photo);
        } catch (error) {
            console.warn('Error reading photo:', error);
        }
    }
    if (files.length > available) notify('Sólo se agregaron las primeras 6 fotos.', 'err');
    renderTechnicianCompletionPhotos();
}

function renderTechnicianCompletionPhotos() {
    const box = document.getElementById('tech-completion-evidence-preview');
    if (!box) return;
    box.innerHTML = technicianCompletionPhotos.length
        ? technicianCompletionPhotos.map((photo, index) => `<div><img src="${photo}" alt="Evidencia ${index + 1}"><button type="button" onclick="removeTechnicianCompletionPhoto(${index})" aria-label="Eliminar foto">×</button></div>`).join('')
        : '<span>Agrega al menos una foto del trabajo.</span>';
}

async function removeTechnicianCompletionPhoto(index) {
    const ok = (typeof askConfirmation === 'function')
        ? await askConfirmation({
            title: 'Quitar foto',
            message: '¿Deseas quitar esta foto de evidencia?',
            confirmText: 'Quitar foto',
            cancelText: 'Cancelar',
            tone: 'danger'
        })
        : true;
    if (!ok) return;
    technicianCompletionPhotos.splice(index, 1);
    renderTechnicianCompletionPhotos();
}

async function saveTechnicianCompletion() {
    let detail = (state.workOrders || []).find(item => item.id === technicianCompletionDetailId && !item.deletedAt);
    if (!detail && window._currentTechnicianCompletionDetail && window._currentTechnicianCompletionDetail.id === technicianCompletionDetailId) {
        detail = window._currentTechnicianCompletionDetail;
        if (Array.isArray(state.workOrders) && !state.workOrders.some(w => w.id === detail.id)) {
            state.workOrders.push(detail);
        }
    }
    if (!detail && typeof getGlobalWorkOrdersCache === 'function') {
        detail = getGlobalWorkOrdersCache()[technicianCompletionDetailId] || null;
    }
    if (!detail && typeof findOrFetchWorkOrder === 'function') {
        detail = await findOrFetchWorkOrder(technicianCompletionDetailId);
    }
    if (!detail) {
        const allStops = getPlanStopsForView('general');
        for (const s of allStops) {
            const found = (s.details || []).find(d => d.id === technicianCompletionDetailId);
            if (found) { detail = found; break; }
        }
    }
    if (!detail) return notify('No se encontró el detalle.', 'err');
    const editingCompleted = detail.status === 'completada';
    const previousReport = detail.technicianReport || {};
    const originalCompletedAt = detail.completedAt || previousReport.completedAt || '';
    const rawClientName = document.getElementById('tech-completion-client')?.value.trim() || '';
    const phone = document.getElementById('tech-completion-phone')?.value.trim() || '';
    const location = document.getElementById('tech-completion-location')?.value.trim() || '';
    const workDone = document.getElementById('tech-completion-work')?.value.trim() || '';
    const observations = document.getElementById('tech-completion-notes')?.value.trim() || '';

    const clientName = rawClientName || detail.clientName || detail.title || 'Cliente';

    const rawPhoneDigits = phone.replace(/\D/g, '');
    const finalPhone = (!phone || !rawPhoneDigits || (rawPhoneDigits.length < 10 && rawPhoneDigits !== '0000000000'))
        ? (phone || 'No tiene número')
        : phone;

    const associatedStop = (typeof getPlanMapStops === 'function'
        ? getPlanMapStops().find(s => (s.detailIds || []).includes(detail.id) || s.id === detail.stopId)
        : null) || null;

    const coordinates = location.match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/);
    let finalLat = 0;
    let finalLng = 0;
    let finalLocation = location;
    if (coordinates && Math.abs(Number(coordinates[1])) <= 90 && Math.abs(Number(coordinates[2])) <= 180) {
        finalLat = Number(coordinates[1]);
        finalLng = Number(coordinates[2]);
        finalLocation = `${finalLat.toFixed(6)}, ${finalLng.toFixed(6)}`;
    } else if (!isNaN(safeFloat(detail.lat)) && !isNaN(safeFloat(detail.lng)) && (safeFloat(detail.lat) !== 0 || safeFloat(detail.lng) !== 0)) {
        finalLat = safeFloat(detail.lat);
        finalLng = safeFloat(detail.lng);
        finalLocation = `${finalLat.toFixed(6)}, ${finalLng.toFixed(6)}`;
    } else if (associatedStop && !isNaN(safeFloat(associatedStop.lat)) && !isNaN(safeFloat(associatedStop.lng))) {
        finalLat = safeFloat(associatedStop.lat);
        finalLng = safeFloat(associatedStop.lng);
        finalLocation = `${finalLat.toFixed(6)}, ${finalLng.toFixed(6)}`;
    }

    const materialUsed = document.getElementById('tech-completion-material')?.value.trim() || '';

    if (!workDone) {
        const workInput = document.getElementById('tech-completion-work');
        if (workInput) {
            workInput.classList.add('is-invalid-input');
            workInput.focus();
            workInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return notify('El detalle realizado es obligatorio. Por favor describe el trabajo que realizaste.', 'err');
    }

    if (!materialUsed) {
        const matInput = document.getElementById('tech-completion-material');
        if (matInput) {
            matInput.classList.add('is-invalid-input');
            matInput.focus();
            matInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return notify('El material utilizado es obligatorio. Por favor anota qué material usaste.', 'err');
    }

    if (!technicianCompletionPhotos.length) return notify('Agrega al menos una foto del trabajo.', 'warn');

    const confirmMsg = editingCompleted
        ? '¿Deseas guardar los cambios realizados en este reporte?'
        : '¿Confirmas que este trabajo quedó listo y deseas terminarlo?';
    const confirmed = await askConfirmation({
        title: editingCompleted ? 'Guardar cambios' : '¿Confirmar trabajo terminado?',
        message: confirmMsg,
        confirmText: editingCompleted ? 'Guardar cambios' : 'Confirmar y terminar',
        cancelText: 'Revisar',
        tone: 'ok'
    });
    if (!confirmed) return;

    const now = new Date().toISOString();
    const actor = getCurrentUser();
    detail.clientName = clientName;
    detail.clientPhone = finalPhone;
    detail.detailLocation = finalLocation || 'Sin coordenadas registradas';
    detail.lat = finalLat;
    detail.lng = finalLng;
    detail.status = 'completada';
    detail.detailKind = detail.detailKind === 'residential' ? 'residential' : 'physical';
    detail.folio = getDetailFolio(detail);
    detail.completedAt = editingCompleted && originalCompletedAt ? originalCompletedAt : now;
    detail.updatedAt = now;
    if (editingCompleted) detail.modifiedAt = now;
    detail.technicianReport = {
        ...previousReport,
        result: 'terminado',
        solution: workDone,
        materialUsed,
        observations,
        reason: '',
        phone: finalPhone,
        location: detail.detailLocation,
        evidencePhotos: technicianCompletionPhotos.slice(),
        completedAt: detail.completedAt,
        completedBy: editingCompleted ? (previousReport.completedBy || actor.id || '') : (actor.id || ''),
        completedByName: editingCompleted ? (previousReport.completedByName || actor.name || actor.username || '') : (actor.name || actor.username || ''),
        ...(editingCompleted ? { modifiedAt: now, modifiedBy: actor.id || '', modifiedByName: actor.name || actor.username || '' } : {})
    };
    savePlanificarOfflineSnapshot();
    setUpdatedAudit(detail, editingCompleted ? 'modificó detalle terminado' : 'marcó detalle hecho con evidencia');
    // Pre-generar la imagen del reporte con las fotos en memoria antes de saveDB() para que el envío por WhatsApp en celular sea instantáneo
    const _localPhotosSnapshot = technicianCompletionPhotos.slice();
    if (typeof prepareTechnicianSummaryFile === 'function') {
        prepareTechnicianSummaryFile({
            ...detail,
            technicianReport: { ...(detail.technicianReport || {}), evidencePhotos: _localPhotosSnapshot }
        }).catch(() => { });
    }
    getPlanMapStops().forEach(stop => {
        if ((stop.detailIds || []).includes(detail.id) || (stop.equipmentId && stop.equipmentId === detail.equipmentId)) {
            syncStopCompletion(stop);
            stop.updatedAt = now;
        }
    });
    let saved = false;
    try {
        saved = await saveDB();
    } catch (saveErr) {
        console.warn('saveDB failed:', saveErr);
    }
    if (saved === false) return;
    CM('tech-completion-mo');
    technicianCompletionPhotos = [];
    technicianCompletionDetailId = '';
    window._currentTechnicianCompletionDetail = detail;
    window._lastReportedDetail = detail;
    try { renderPlan(); } catch (renderErr) { console.warn('renderPlan after completion failed:', renderErr); }

    const isTech = isTechnicianPlanView() || (typeof userHasRole === 'function' && userHasRole('tecnico'));
    const towerAntenna = (isTech && typeof findAntennaForDetail === 'function') ? findAntennaForDetail(detail, associatedStop) : null;
    let promptedTowerModal = false;

    if (towerAntenna && !editingCompleted) {
        const hasMat = typeof hasTowerMaterial === 'function' ? hasTowerMaterial(towerAntenna) : false;
        const promptedRecently = typeof wasTowerMaterialPromptedRecently === 'function' && wasTowerMaterialPromptedRecently(towerAntenna.id);

        if (!hasMat) {
            // Si no tiene nada, sí o sí tiene que colocar información obligatoria
            if (typeof openTowerMaterialModal === 'function') {
                openTowerMaterialModal(towerAntenna.id, {
                    completionDetail: detail,
                    fromCompletion: true,
                    mandatory: true,
                    detailTitle: detail.title || detail.clientName || 'Trabajo en torre'
                });
                promptedTowerModal = true;
            }
        } else if (!promptedRecently) {
            // Si ya tiene algo, puede editarlo o pulsar en Continuar; no repite en al menos un día
            if (typeof openTowerMaterialModal === 'function') {
                openTowerMaterialModal(towerAntenna.id, {
                    completionDetail: detail,
                    fromCompletion: true,
                    mandatory: false,
                    canContinue: true,
                    detailTitle: detail.title || detail.clientName || 'Trabajo en torre'
                });
                promptedTowerModal = true;
            }
        }
    }

    if (!promptedTowerModal) {
        openTechnicianCompletionSummary(detail);
    }
}

function openTechnicianCompletionSummary(detail) {
    if (!detail) detail = window._currentTechnicianCompletionDetail || window._lastReportedDetail;
    if (!detail) return;
    window._currentTechnicianCompletionDetail = detail;
    window._lastReportedDetail = detail;
    if (typeof prepareTechnicianSummaryFile === 'function') {
        setTimeout(() => { prepareTechnicianSummaryFile(detail).catch(() => {}); }, 0);
    }
    const date = selectedCalendarDate || localDateKey();
    const dayStops = getPlanStopsForView('general').filter(stop => stop.scheduledDate === date);
    const detailsById = new Map();
    dayStops.forEach(stop => {
        getStopDetails(stop).forEach(item => detailsById.set(item.id, item));
        getStopResolvedHistory(stop).forEach(item => detailsById.set(item.id, item));
    });
    const dayDetails = Array.from(detailsById.values()).filter(item => typeof isNonRealDetailCategory !== 'function' || !isNonRealDetailCategory(item?.category));
    const completed = dayDetails.filter(item => ['completada', 'no_realizado'].includes(item.status || '')).length;
    const pending = Math.max(0, dayDetails.length - completed);
    const report = detail.technicianReport || {};
    const requestedDetail = getTechnicianReportRequestedText(detail);
    const completedWork = getTechnicianReportCompletedWork(detail, requestedDetail);
    const town = getTechnicianReportTown(detail);
    const photos = getAdminTechReportPhotos(report);
    const user = getCurrentUser();
    const isNoDone = detail.status === 'no_realizado' || report.result === 'no_realizado';
    const isInstallation = detail.category === 'instalacion';

    let modal = document.getElementById('tech-completion-summary-mo');
    if (!modal) {
        document.body.insertAdjacentHTML('beforeend', '<div class="mo tech-completion-summary-mo" id="tech-completion-summary-mo"><div class="tech-completion-summary-card" id="tech-completion-summary-card"></div></div>');
        modal = document.getElementById('tech-completion-summary-mo');
    }
    const card = document.getElementById('tech-completion-summary-card');
    if (!card) return;

    const checkIcon = isNoDone
        ? `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.8" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`
        : `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.8" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;

    card.innerHTML = `<div class="tech-summary-report-head"><span class="tech-summary-report-check ${isNoDone ? 'is-unsolved' : ''}">${checkIcon}</span><div><small>${isNoDone ? 'NO SE PUDO TERMINAR' : (isInstallation ? 'NUEVA INSTALACIÓN' : 'TRABAJO TERMINADO')}</small><h2>${isNoDone ? 'Trabajo no realizado' : (isInstallation ? 'Nueva instalación' : '¡Trabajo terminado!')}</h2></div></div>
        <div class="tech-summary-report-progress"><strong>${completed} de ${dayDetails.length}</strong><span>trabajos listos hoy</span><b>${pending} pendiente${pending === 1 ? '' : 's'}</b></div>
        ${(() => {
            const associatedStop = (typeof getPlanStopsForView === 'function' ? getPlanStopsForView('general') : []).find(s => (s.detailIds || []).includes(detail?.id) || s.id === detail?.stopId) || null;
            const isTownStop = !!(associatedStop && (associatedStop.nodeId || associatedStop.type === 'node'));
            const isDirectTowerStop = !!(associatedStop && (associatedStop.equipmentId || associatedStop.type === 'equipment' || associatedStop.category === 'torre') && !associatedStop.nodeId);
            const towerAnt = (!isTownStop && isDirectTowerStop && typeof findAntennaForDetail === 'function') ? findAntennaForDetail(detail, associatedStop) : null;
            if (!towerAnt) return '';
            const hasMat = !!(towerAnt.towerSections || towerAnt.towerRadios || towerAnt.towerBatteries || towerAnt.towerPanels || towerAnt.towerExtraNotes || towerAnt.towerMaterialNotes || (Array.isArray(towerAnt.towerMaterialPhotos) && towerAnt.towerMaterialPhotos.length));
            return `
                <div class="tech-summary-tower-reminder">
                    <div class="tower-reminder-head">
                        <span class="tower-reminder-icon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2 4 22h16L12 2z"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="6" y1="17" x2="18" y2="17"/><circle cx="12" cy="2" r="1"/></svg></span>
                        <div class="tower-reminder-text-wrap">
                            <span class="tower-reminder-kicker">TORRE: ${escapeHtml(towerAnt.name || 'Antena')}</span>
                            <strong>${hasMat ? '¿Se cambió material en esta torre?' : '¿Revisaste el material de la torre?'}</strong>
                            <p>${hasMat ? 'Esta torre ya tiene material anotado. Si agregaste o cambiaste tramos, radios, pilas o paneles, mantén los datos al día:' : 'Si cambiaste tramos, radios, pilas o paneles, anótalo aquí con fotos:'}</p>
                        </div>
                    </div>
                    <button type="button" class="btn btn-tower-featured" onclick="openTowerMaterialModal('${escapeAttr(towerAnt.id)}')">
                        <span class="tower-btn-icon"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2 4 22h16L12 2z"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="6" y1="17" x2="18" y2="17"/></svg></span>
                        <span>${hasMat ? 'Ver / editar material de torre' : 'Anotar material de torre'}</span>
                    </button>
                </div>
            `;
        })()}
        <div class="tech-summary-report-grid">
            <div><small>Técnico</small><strong>${escapeHtml(user.name || user.nombre || user.username || 'Técnico')}</strong></div>
            <div><small>Fecha y hora</small><strong>${escapeHtml(new Date(report.completedAt || detail.completedAt || Date.now()).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }))}</strong></div>
            ${report.modifiedAt || detail.modifiedAt ? `<div><small>Última modificación</small><strong>${escapeHtml(formatPlanDateTime(report.modifiedAt || detail.modifiedAt))}</strong></div>` : ''}
            <div><small>Cliente</small><strong>${escapeHtml(detail.clientName || 'Sin nombre')}</strong></div>
            <div><small>Pueblo</small><strong>${escapeHtml(town)}</strong></div>
            <div><small>Ubicación</small><strong>${escapeHtml(detail.detailLocation || report.location || 'Sin ubicación')}</strong></div>
        </div>
        <div class="tech-summary-report-detail tech-summary-report-attended"><small>Trabajo solicitado</small><span class="tech-summary-folio">${escapeHtml(getDetailFolio(detail))}</span><strong>${escapeHtml(requestedDetail)}</strong></div>
        ${isNoDone ? `
            <div class="tech-summary-report-detail" style="border-left:4px solid #ef4444;background:#fef2f2;padding:12px 14px;border-radius:10px;">
                <small style="color:#b91c1c;font-weight:900;">¿Por qué no se pudo terminar?</small>
                <strong style="color:#991b1b;font-size:14px;display:block;margin-top:3px;">${escapeHtml(report.reason || 'Sin motivo especificado')}</strong>
            </div>
        ` : ''}
        ${completedWork ? `<div class="tech-summary-report-detail"><small>Trabajo realizado</small><strong>${escapeHtml(completedWork)}</strong></div>` : ''}
        ${(!isNoDone && report.materialUsed) ? `<div class="tech-summary-report-detail" style="border-left:4px solid #0284c7;background:#f0f9ff;"><small style="color:#0284c7;font-weight:800;">Material utilizado</small><strong style="color:#0369a1;">${escapeHtml(report.materialUsed)}</strong></div>` : ''}
        ${report.observations ? `<div class="tech-summary-report-detail"><small>Notas extras</small><strong>${escapeHtml(report.observations)}</strong></div>` : ''}
        ${photos.length ? `<div class="tech-summary-report-photos">${photos.slice(0, 4).map((photo, index) => `<img src="${escapeAttr(photo)}" alt="Evidencia ${index + 1}">`).join('')}</div>` : ''}
        <div class="tech-summary-report-footer"><span>WiFiMex · ${isNoDone ? 'Incidencia' : 'Avance'} del ${escapeHtml(formatCalendarDate(date))}</span><div><button type="button" class="btn bgh" onclick="copyTechnicianOrderNumber('${escapeAttr(detail.id)}')">Copiar folio</button><button type="button" class="btn tech-whatsapp-share" onclick="shareTechnicianCompletion('${escapeAttr(detail.id)}')">Enviar por WhatsApp</button>${(() => {
            const associatedStop = (typeof getPlanStopsForView === 'function' ? getPlanStopsForView('general') : []).find(s => (s.detailIds || []).includes(detail?.id) || s.id === detail?.stopId) || null;
            const isTownStop = !!(associatedStop && (associatedStop.nodeId || associatedStop.type === 'node'));
            const isDirectTowerStop = !!(associatedStop && (associatedStop.equipmentId || associatedStop.type === 'equipment' || associatedStop.category === 'torre') && !associatedStop.nodeId);
            if (isTownStop || !isDirectTowerStop) return '';
            const towerAnt = typeof findAntennaForDetail === 'function' ? findAntennaForDetail(detail, associatedStop) : null;
            const antId = towerAnt?.id || detail.equipmentId;
            if (!antId) return '';
            const hasMat = towerAnt ? !!(towerAnt.towerSections || towerAnt.towerRadios || towerAnt.towerBatteries || towerAnt.towerPanels || towerAnt.towerExtraNotes || towerAnt.towerMaterialNotes || (Array.isArray(towerAnt.towerMaterialPhotos) && towerAnt.towerMaterialPhotos.length)) : false;
            return `<button type="button" class="btn btn-tower-callout ${hasMat ? 'is-registered' : 'is-pending'}" onclick="openTowerMaterialModal('${escapeAttr(antId)}')"><span class="tower-btn-icon"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2 4 22h16L12 2z"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="6" y1="17" x2="18" y2="17"/></svg></span> <span>Material torre</span></button>`;
        })()}<button type="button" class="btn bgh" onclick="CM('tech-completion-summary-mo')">Cerrar</button></div></div>`;
    OM('tech-completion-summary-mo');
}

function getTechnicianReportTown(detail) {
    const directTown = String(detail?.town || '').trim();
    if (directTown) return directTown;
    const node = detail?.nodeId
        ? (state.nodes || []).find(item => item.id === detail.nodeId && !item.deletedAt)
        : null;
    const nodeTown = String(node?.town || node?.name || detail?.nodeName || '').trim();
    if (nodeTown) return nodeTown.replace(/^\s*R\s*\d+\s*[·:._-]*\s*/i, '').trim() || nodeTown;
    const stop = getPlanStopsForView('general').find(item => {
        if ((item.detailIds || []).includes(detail?.id)) return true;
        if (detail?.nodeId && item.nodeId === detail.nodeId) return true;
        return false;
    });
    if (!stop) return 'Sin pueblo registrado';
    const stopNode = stop.nodeId
        ? (state.nodes || []).find(item => item.id === stop.nodeId && !item.deletedAt)
        : null;
    const stopTown = String(stopNode?.town || stopNode?.name || stop.town || stop.nodeName || (stop.type !== 'equipment' ? stop.name : '') || '').trim();
    return stopTown.replace(/^\s*R\s*\d+\s*[·:._-]*\s*/i, '').trim() || stopTown || 'Sin pueblo registrado';
}

function getTechnicianReportRequestedText(detail) {
    if (typeof getWorkOrderRequestedText === 'function') {
        return getWorkOrderRequestedText(detail, detail?.title || 'Detalle');
    }
    return detail?.title || detail?.description || 'Detalle';
}

function technicianReportTextsMatch(left, right) {
    const norm = typeof normalizeName === 'function' ? normalizeName : s => String(s || '').trim().toLowerCase();
    const key = value => norm(typeof repairDisplayText === 'function' ? repairDisplayText(value) : value)
        .replace(/[^a-z0-9ñ]+/g, ' ')
        .trim();
    const leftKey = key(left);
    const rightKey = key(right);
    return !!leftKey && leftKey === rightKey;
}

function getTechnicianReportCompletedWork(detail, requestedDetail = getTechnicianReportRequestedText(detail)) {
    const solution = String(detail?.technicianReport?.solution || '').trim();
    if (!solution) return '';
    if (technicianReportTextsMatch(solution, requestedDetail) || technicianReportTextsMatch(solution, detail?.title)) return '';
    return solution;
}

function isResidentialNewInstallation(detail) {
    return detail?.detailKind === 'residential' && detail?.category === 'instalacion_residencial';
}

function getDetailFolio(detail) {
    const isRes = isResidentialNewInstallation(detail);
    const prefix = isRes ? 'NEWR' : (detail?.category === 'instalacion' ? 'NEW' : 'DET');
    if (detail?.folio) return String(detail.folio).replace(/^(NEWR|DET|NEW)-/i, `${prefix}-`);
    const source = String(detail?.id || detail?.createdAt || 'detalle');
    let hash = 0;
    for (let index = 0; index < source.length; index += 1) hash = ((hash * 31) + source.charCodeAt(index)) >>> 0;
    return `${prefix}-${String(hash % 1000000).padStart(6, '0')}`;
}

function drawSummaryWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    words.forEach(word => {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
        else line = test;
    });
    if (line) lines.push(line);
    lines.slice(0, maxLines).forEach((value, index) => ctx.fillText(value, x, y + (index * lineHeight)));
    return Math.min(lines.length, maxLines) * lineHeight;
}

function loadTechnicianSummaryImage(src) {
    return new Promise(resolve => {
        if (!src) return resolve(null);
        let done = false;
        const finish = value => { if (!done) { done = true; resolve(value); } };
        const image = new Image();
        if (!/^data:|^blob:/i.test(String(src))) image.crossOrigin = 'anonymous';
        image.onload = () => finish(image);
        image.onerror = () => finish(null);
        setTimeout(() => finish(null), 6000);
        image.src = src;
    });
}

async function createTechnicianSummaryImage(detail) {
    const report = detail.technicianReport || {};
    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    const isInstallation = detail.category === 'instalacion';
    const isNoDone = detail.status === 'no_realizado' || report.result === 'no_realizado';
    const isNewPending = detail.status === 'pendiente' || !detail.status;
    const requestedDetail = typeof getTechnicianReportRequestedText === 'function'
        ? getTechnicianReportRequestedText(detail)
        : (detail.title || detail.description || 'Detalle');
    const completedWork = typeof getTechnicianReportCompletedWork === 'function'
        ? getTechnicianReportCompletedWork(detail, requestedDetail)
        : (report.solution || '');
    const town = typeof getTechnicianReportTown === 'function' ? getTechnicianReportTown(detail) : (detail.town || 'Sin pueblo');
    const materialUsed = report.materialUsed || '';
    const clientPhoneStr = String(detail.clientPhone || detail.phone || detail.telefono || report.phone || '').trim();
    const rawDate = report.completedAt || detail.completedAt || detail.createdAt || Date.now();
    const dateTimeStr = new Date(rawDate).toLocaleString('es-MX', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
    });

    const phoneDisplay = clientPhoneStr || 'Sin teléfono';
    const fields = isInstallation ? [
        ['NÚMERO DE ORDEN', getDetailFolio(detail)],
        ['TÉCNICO', report.completedByName || user.name || user.username || 'Técnico'],
        ['CLIENTE', detail.clientName || 'Sin nombre'],
        ['TELÉFONO', phoneDisplay],
        ['PUEBLO O COMUNIDAD', town],
        ['UBICACIÓN', detail.detailLocation || 'Sin ubicación'],
        ['DETALLES DE LA INSTALACIÓN', report.solution || 'Sin observaciones adicionales']
    ] : (isNoDone ? [
        ['FOLIO DEL DETALLE', getDetailFolio(detail)],
        ['TÉCNICO', report.completedByName || user.name || user.nombre || user.username || 'Técnico'],
        ['CLIENTE', detail.clientName || 'Sin nombre'],
        ['TELÉFONO', phoneDisplay],
        ['PUEBLO O COMUNIDAD', town],
        ['UBICACIÓN', detail.detailLocation || report.location || 'Sin ubicación'],
        ['DETALLE NO CONCLUIDO', requestedDetail],
        ['MOTIVO DE NO CONCLUSIÓN', report.reason || 'Sin motivo especificado']
    ] : (isNewPending ? [
        ['NUEVO DETALLE EN RUTA', getDetailFolio(detail)],
        ['TÉCNICO', detail.createdByName || user.name || user.username || 'Técnico'],
        ['CLIENTE', detail.clientName || 'Sin nombre'],
        ['TELÉFONO', phoneDisplay],
        ['PUEBLO O COMUNIDAD', town],
        ['UBICACIÓN', detail.detailLocation || 'Sin ubicación'],
        ['TRABAJO SOLICITADO', requestedDetail || detail.title || 'Detalle en ruta']
    ] : [
        ['FOLIO DEL DETALLE', getDetailFolio(detail)],
        ['TÉCNICO', report.completedByName || user.name || user.nombre || user.username || 'Técnico'],
        ['CLIENTE', detail.clientName || 'Sin nombre'],
        ['TELÉFONO', phoneDisplay],
        ['PUEBLO O COMUNIDAD', town],
        ['UBICACIÓN', detail.detailLocation || report.location || 'Sin ubicación'],
        ['DETALLE ATENDIDO', requestedDetail],
        ...(completedWork ? [['TRABAJO REALIZADO', completedWork]] : []),
        ['MATERIAL UTILIZADO', materialUsed || 'Sin material registrado']
    ]));

    const photos = getAdminTechReportPhotos(report).slice(0, 4);
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    const totalBoxesHeight = fields.reduce((sum, [label]) => {
        const isMultiLine = label === 'DETALLES DE LA INSTALACIÓN' || label === 'MOTIVO DE NO CONCLUSIÓN' || label === 'TRABAJO REALIZADO' || label === 'MATERIAL UTILIZADO';
        const boxHeight = isMultiLine ? 134 : 106;
        return sum + boxHeight + 12;
    }, 0);
    const baseHeight = 244 + totalBoxesHeight + (photos.length ? 220 : 0) + 90;
    canvas.height = Math.max(1300, baseHeight);

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = isNoDone ? '#fff1f2' : (isNewPending ? '#f0f9ff' : '#eaf4fb');
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(54, 48, 972, canvas.height - 96);

    if (isNoDone) {
        ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(126, 130, 48, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 52px sans-serif'; ctx.fillText('!', 116, 148);
        ctx.fillStyle = '#b91c1c'; ctx.font = 'bold 23px sans-serif'; ctx.fillText('REPORTE DE INCIDENCIA', 202, 107);
        ctx.fillStyle = '#10264a'; ctx.font = 'bold 48px sans-serif'; ctx.fillText('Detalle no realizado', 202, 162);
    } else if (isNewPending) {
        ctx.fillStyle = '#0284c7'; ctx.beginPath(); ctx.arc(126, 130, 48, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 52px sans-serif'; ctx.fillText('+', 111, 148);
        ctx.fillStyle = '#0369a1'; ctx.font = 'bold 23px sans-serif'; ctx.fillText('NUEVO DETALLE EN RUTA', 202, 107);
        ctx.fillStyle = '#10264a'; ctx.font = 'bold 48px sans-serif'; ctx.fillText('Trabajo registrado', 202, 162);
    } else {
        ctx.fillStyle = '#0aa35d'; ctx.beginPath(); ctx.arc(126, 130, 48, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 52px sans-serif'; ctx.fillText('✓', 106, 148);
        ctx.fillStyle = '#0874e8'; ctx.font = 'bold 23px sans-serif'; ctx.fillText(isInstallation ? 'NUEVA ORDEN REGISTRADA' : 'REPORTE DE TRABAJO TERMINADO', 202, 107);
        ctx.fillStyle = '#10264a'; ctx.font = 'bold 48px sans-serif'; ctx.fillText(isInstallation ? 'Nueva instalación' : 'Detalle terminado', 202, 162);
    }
    ctx.fillStyle = '#d8e7f2'; ctx.fillRect(84, 204, 912, 2);

    let y = 244;
    fields.forEach(([label, value], index) => {
        const isFirst = index === 0;
        const isPhone = label === 'TELÉFONO';
        const isMultiLine = label === 'DETALLES DE LA INSTALACIÓN' || label === 'MOTIVO DE NO CONCLUSIÓN' || label === 'TRABAJO REALIZADO' || label === 'MATERIAL UTILIZADO';
        const boxHeight = isMultiLine ? 134 : 106;

        ctx.fillStyle = isFirst ? (isNoDone ? '#fee2e2' : '#e9f4ff') : '#f8fbfe';
        ctx.fillRect(84, y, 912, boxHeight);

        if (isFirst) {
            // Folio a la izquierda
            ctx.textAlign = 'left';
            ctx.fillStyle = isNoDone ? '#b91c1c' : '#667b92';
            ctx.font = 'bold 20px sans-serif';
            ctx.fillText(label, 108, y + 31);

            ctx.fillStyle = isNoDone ? '#991b1b' : '#0868bd';
            ctx.font = 'bold 38px sans-serif';
            ctx.fillText(value, 108, y + 72);

            // Fecha y hora a toda la derecha
            ctx.textAlign = 'right';
            ctx.fillStyle = isNoDone ? '#b91c1c' : '#667b92';
            ctx.font = 'bold 18px sans-serif';
            ctx.fillText('FECHA Y HORA', 972, y + 31);

            ctx.fillStyle = '#10264a';
            ctx.font = 'bold 26px sans-serif';
            ctx.fillText(dateTimeStr, 972, y + 72);

            ctx.textAlign = 'left';
        } else if (isPhone) {
            ctx.textAlign = 'left';
            ctx.fillStyle = '#667b92';
            ctx.font = 'bold 20px sans-serif';
            ctx.fillText('TELÉFONO', 108, y + 31);

            ctx.fillStyle = (value && value !== 'Sin teléfono') ? '#0284c7' : '#64748b';
            ctx.font = 'bold 28px sans-serif';
            drawSummaryWrappedText(ctx, value, 108, y + 72, 852, 34, 1);
        } else if (label === 'CLIENTE') {
            ctx.textAlign = 'left';
            ctx.fillStyle = '#667b92';
            ctx.font = 'bold 20px sans-serif';
            ctx.fillText(label, 108, y + 31);
            ctx.fillStyle = '#10264a';
            ctx.font = 'bold 28px sans-serif';
            drawSummaryWrappedText(ctx, value, 108, y + 72, 852, 34, 1);
            const phoneText = phoneDisplay;
            void phoneText;
        } else {
            ctx.textAlign = 'left';
            ctx.fillStyle = isNoDone && index === 0 ? '#b91c1c' : '#667b92';
            ctx.font = 'bold 20px sans-serif';
            ctx.fillText(label, 108, y + 31);

            ctx.fillStyle = '#10264a';
            ctx.font = 'bold 28px sans-serif';
            drawSummaryWrappedText(ctx, value, 108, y + 72, 852, 34, isMultiLine ? 2 : 1);
        }

        y += boxHeight + 12;
    });

    if (photos.length) {
        const images = await Promise.all(photos.map(loadTechnicianSummaryImage));
        const gap = 12;
        const width = (912 - (gap * (photos.length - 1))) / photos.length;
        images.forEach((image, index) => {
            if (!image) return;
            const x = 84 + (index * (width + gap));
            const ratio = Math.max(width / image.width, 176 / image.height);
            const sw = width / ratio, sh = 176 / ratio;
            ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, width, 176);
        });
    }

    ctx.fillStyle = '#10264a';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('WiFiMex · Reporte de servicio', 84, canvas.height - 37);
    return canvas;
}

function getTechnicianDayProgressSummary(dateKey) {
    try {
        const date = dateKey || selectedCalendarDate || (typeof localDateKey === 'function' ? localDateKey() : new Date().toISOString().slice(0, 10));
        const allStops = typeof getPlanStopsForView === 'function' ? getPlanStopsForView('general') : [];
        const dayStops = allStops.filter(s => (s.scheduledDate || '') === date);
        const detailsMap = new Map();
        dayStops.forEach(s => {
            if (typeof getStopDetails === 'function') getStopDetails(s).forEach(d => detailsMap.set(d.id, d));
            if (typeof getStopResolvedHistory === 'function') getStopResolvedHistory(s).forEach(d => detailsMap.set(d.id, d));
        });
        const list = Array.from(detailsMap.values()).filter(d => typeof isNonRealDetailCategory !== 'function' || !isNonRealDetailCategory(d?.category));
        if (!list.length) return null;
        const completed = list.filter(d => ['completada', 'no_realizado'].includes(d.status || '')).length;
        const pending = Math.max(0, list.length - completed);
        return { completed, total: list.length, pending };
    } catch (_) {
        return null;
    }
}

function findTechnicianCompletionDetail(detailId) {
    if (detailId && typeof detailId === 'object') return detailId;
    if (window._currentTechnicianCompletionDetail && (!detailId || window._currentTechnicianCompletionDetail.id === detailId)) {
        return window._currentTechnicianCompletionDetail;
    }
    if (window._lastReportedDetail && (!detailId || window._lastReportedDetail.id === detailId)) {
        return window._lastReportedDetail;
    }
    if (detailId) {
        const found = (state.workOrders || []).find(item => item.id === detailId && !item.deletedAt);
        if (found) return found;
        if (typeof getGlobalWorkOrdersCache === 'function') {
            const cache = getGlobalWorkOrdersCache() || {};
            const cached = Array.isArray(cache)
                ? cache.find(item => item && item.id === detailId)
                : cache[detailId];
            if (cached && !cached.deletedAt) return cached;
        }
        const stops = typeof getPlanStopsForView === 'function' ? getPlanStopsForView('general') : [];
        for (const stop of stops) {
            const details = typeof getStopDetails === 'function' ? getStopDetails(stop) : (stop.details || []);
            const inStop = details.find(d => d.id === detailId);
            if (inStop) return inStop;
            const resolved = typeof getStopResolvedHistory === 'function' ? getStopResolvedHistory(stop) : [];
            const inResolved = resolved.find(d => d.id === detailId);
            if (inResolved) return inResolved;
        }
    }
    return window._currentTechnicianCompletionDetail || window._lastReportedDetail || null;
}

function buildTechnicianWhatsAppMessage(detail) {
    if (!detail) return '';
    const folio = getDetailFolio(detail);
    const report = detail.technicianReport || {};
    const isNoDone = detail.status === 'no_realizado' || report.result === 'no_realizado';
    const isInstallation = detail.category === 'instalacion';
    const requested = typeof getTechnicianReportRequestedText === 'function'
        ? getTechnicianReportRequestedText(detail)
        : (detail.title || detail.description || 'Detalle');
    const completedWork = typeof getTechnicianReportCompletedWork === 'function'
        ? getTechnicianReportCompletedWork(detail, requested)
        : (report.solution || '');
    const town = typeof getTechnicianReportTown === 'function'
        ? getTechnicianReportTown(detail)
        : (detail.town || '');
    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    const techName = report.completedByName || user?.name || user?.nombre || user?.username || 'Técnico';
    const clientName = detail.clientName || 'Sin cliente';
    const rawPhone = String(detail.clientPhone || detail.phone || report.phone || '').trim();
    const dateObj = new Date(report.completedAt || detail.completedAt || detail.createdAt || Date.now());
    const dateStr = !isNaN(dateObj.getTime())
        ? dateObj.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })
        : '';
    const locationRaw = String(detail.detailLocation || report.location || '').trim();

    let locLabel = locationRaw;
    let mapsUrl = '';
    if (locationRaw) {
        if (typeof getLocationDisplay === 'function') {
            const parsed = getLocationDisplay(locationRaw);
            locLabel = parsed.label || locationRaw;
            if (parsed.url) mapsUrl = parsed.url;
        }
        if (!mapsUrl && typeof parseOptionalLocation === 'function') {
            const parsed = parseOptionalLocation(locationRaw);
            if (parsed?.url) mapsUrl = parsed.url;
            else if (parsed?.lat && parsed?.lng) {
                mapsUrl = `https://www.google.com/maps?q=${parsed.lat},${parsed.lng}`;
            }
        }
        if (!mapsUrl) {
            const m = locationRaw.match(/([-+]?\d{1,3}(?:\.\d+)?)\s*(?:,|\s+)\s*([-+]?\d{1,3}(?:\.\d+)?)/);
            if (m) mapsUrl = `https://www.google.com/maps?q=${m[1]},${m[2]}`;
        }
    }

    const titleHeader = isNoDone
        ? '⚠️ *WiFiMex · Reporte de Incidencia*'
        : (isInstallation ? '🚀 *WiFiMex · Nueva Instalación*' : '✅ *WiFiMex · Reporte de Trabajo Terminado*');

    const lines = [titleHeader, ''];
    lines.push(`*Folio:* ${folio}`);
    lines.push(`*Técnico:* ${techName}`);
    if (dateStr) lines.push(`*Fecha y hora:* ${dateStr}`);
    lines.push(`*Cliente:* ${clientName}`);
    if (rawPhone && rawPhone !== 'Sin teléfono' && rawPhone !== 'No tiene número') {
        lines.push(`*Teléfono:* ${rawPhone}`);
    }
    if (town && town !== 'Sin pueblo' && town !== 'Sin pueblo registrado') {
        lines.push(`*Pueblo:* ${town}`);
    }
    if (locLabel && locLabel !== 'Sin ubicación') {
        lines.push(`*Ubicación:* ${locLabel}`);
    }
    if (mapsUrl) {
        lines.push(`*Google Maps:* ${mapsUrl}`);
    }

    if (isNoDone) {
        if (requested) lines.push(`*Trabajo solicitado:* ${requested}`);
        lines.push(`*Motivo no realizado:* ${report.reason || 'Sin motivo especificado'}`);
    } else if (isInstallation) {
        const installNotes = report.solution || requested || 'Nueva instalación realizada';
        lines.push(`*Equipo / Notas:* ${installNotes}`);
    } else {
        if (requested) lines.push(`*Trabajo solicitado:* ${requested}`);
        if (completedWork) lines.push(`*Trabajo realizado:* ${completedWork}`);
    }

    if (report.observations) {
        lines.push(`*Notas extras:* ${report.observations}`);
    }

    const progress = getTechnicianDayProgressSummary();
    if (progress && progress.total > 0) {
        lines.push(`*Avance de hoy:* ${progress.completed} de ${progress.total} trabajos listos (${progress.pending} pendientes)`);
    }

    return lines.join('\n');
}

async function copyTextToClipboard(text) {
    if (!text) return false;
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch (_) {}
    try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-9999px';
        textarea.style.left = '-9999px';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        textarea.remove();
        return ok;
    } catch (_) {
        return false;
    }
}

async function copyTechnicianOrderNumber(detailId, announce = true) {
    const detail = findTechnicianCompletionDetail(detailId);
    if (!detail) {
        if (announce) notify('No se encontró el detalle para copiar el folio.', 'err');
        return false;
    }
    const folio = getDetailFolio(detail);
    const copied = await copyTextToClipboard(folio);
    if (announce) {
        if (copied) notify(`Folio copiado: ${folio}`);
        else notify('No se pudo copiar el folio.', 'err');
    }
    return copied;
}


const _cachedTechnicianSummaryFiles = new Map();

function getTechnicianSummaryCacheKey(detail) {
    if (!detail) return '';
    const report = detail.technicianReport || {};
    return [
        detail.id || '',
        detail.status || '',
        detail.updatedAt || '',
        report.completedAt || '',
        report.solution || '',
        report.reason || '',
        Array.isArray(report.evidencePhotos) ? report.evidencePhotos.length : 0
    ].join('_');
}

async function prepareTechnicianSummaryFile(detail) {
    if (!detail) return null;
    const cleanFolio = getDetailFolio(detail).replace(/[^a-zA-Z0-9_-]/g, '-');
    const fileName = `reporte-${cleanFolio}.png`;
    try {
        const canvas = await createTechnicianSummaryImage(detail);
        if (!canvas) return null;
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (!blob) return null;
        let file = null;
        try {
            file = new File([blob], fileName, { type: 'image/png' });
        } catch (_) {
            file = blob;
            file.name = fileName;
        }
        const result = { blob, file, fileName };
        const key = getTechnicianSummaryCacheKey(detail);
        if (key) _cachedTechnicianSummaryFiles.set(key, result);
        return result;
    } catch (err) {
        console.warn('Error preparando imagen de reporte:', err);
        return null;
    }
}

let _technicianShareInProgress = false;

async function shareTechnicianCompletion(detailId) {
    const detail = findTechnicianCompletionDetail(detailId);
    if (!detail) {
        notify('No se encontró el detalle para compartir.', 'err');
        return;
    }
    if (_technicianShareInProgress) return;
    _technicianShareInProgress = true;
    const buttons = Array.from(document.querySelectorAll('.tech-whatsapp-share'));
    buttons.forEach(btn => { btn.disabled = true; btn.dataset.label = btn.dataset.label || btn.textContent; btn.textContent = 'Preparando imagen...'; });
    try {
        const cleanFolio = getDetailFolio(detail).replace(/[^a-zA-Z0-9_-]/g, '-');
        const fileName = `reporte-${cleanFolio}.png`;
        const key = getTechnicianSummaryCacheKey(detail);
        let prepared = _cachedTechnicianSummaryFiles.get(key) || null;
        if (!prepared) prepared = await prepareTechnicianSummaryFile(detail);
        if (!prepared || !prepared.blob) {
            notify('No se pudo generar la imagen del reporte. Intenta de nuevo.', 'err');
            return;
        }
        const { blob } = prepared;
        const file = prepared.file || new File([blob], fileName, { type: 'image/png' });
        const isMobile = typeof window !== 'undefined' && (
            /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '') ||
            (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent || '')) ||
            (window.innerWidth > 0 && window.innerWidth <= 820) ||
            (window.matchMedia && window.matchMedia('(max-width: 820px)').matches)
        );

        // 1. Compartir directamente el archivo de imagen en celular (SOLO FOTO, SIN TEXTO, NUNCA GUARDAR EN EL DISPOSITIVO)
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            let canShareFile = true;
            if (typeof navigator.canShare === 'function') {
                try { canShareFile = navigator.canShare({ files: [file] }); } catch (_) { canShareFile = true; }
            }
            if (canShareFile) {
                try {
                    await navigator.share({
                        files: [file]
                    });
                    // Compartido exitosamente mediante la hoja nativa
                    return;
                } catch (shareErr) {
                    if (shareErr && shareErr.name === 'AbortError') {
                        // El técnico canceló la ventana de compartir; no descargar ni guardar nada
                        return;
                    }
                    console.warn('navigator.share error:', shareErr);
                }
            }
        }

        // 2. Si Web Share no está disponible:
        // Intentar copiar la imagen al portapapeles (sin guardar archivo)
        let copiedImage = false;
        if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem !== 'undefined') {
            try {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                copiedImage = true;
            } catch (_) {}
        }

        if (isMobile) {
            // EN CELULAR: REGLA ESTRICTA - NUNCA GUARDAR EN EL DISPOSITIVO
            if (copiedImage) {
                notify('Imagen copiada. Abre WhatsApp para pegarla.', 'ok');
            } else {
                notify('Abre WhatsApp para compartir la imagen.', 'ok');
            }
            setTimeout(() => { try { window.location.href = 'whatsapp://send'; } catch (_) {} }, 350);
            return;
        }

        // 3. Solo en computadora (escritorio) como respaldo si no hay Web Share ni portapapeles:
        if (copiedImage) {
            notify('Imagen copiada al portapapeles (pégala en WhatsApp Web con Ctrl+V).', 'ok');
            setTimeout(() => {
                try { window.open('https://web.whatsapp.com', '_blank'); } catch (_) {}
            }, 350);
        } else {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => {
                try { document.body.removeChild(a); } catch (_) {}
                try { URL.revokeObjectURL(url); } catch (_) {}
            }, 1500);
            notify('Imagen descargada para compartir en WhatsApp Web.', 'ok');
            setTimeout(() => {
                try { window.open('https://web.whatsapp.com', '_blank'); } catch (_) {}
            }, 350);
        }
    } finally {
        _technicianShareInProgress = false;
        buttons.forEach(btn => { btn.disabled = false; btn.textContent = btn.dataset.label || 'Enviar por WhatsApp'; });
    }
}

function closeTechnicianAddModal() {
    CM('tech-add-detail-mo');
}

function setTechnicianAddNoPhone() {
    const el = document.getElementById('tech-add-phone');
    if (el) el.value = 'No tiene número';
}

function useCurrentTechnicianCoordinatesForAdd() {
    if (!navigator.geolocation) return notify('Tu dispositivo no soporta geolocalización.', 'err');
    navigator.geolocation.getCurrentPosition(pos => {
        const input = document.getElementById('tech-add-location');
        if (input) input.value = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;
        notify('Ubicación obtenida con éxito.', 'ok');
    }, err => {
        console.warn('Geolocation error:', err);
        notify('No se pudo obtener tu ubicación GPS.', 'warn');
    }, { enableHighAccuracy: true, timeout: 8000 });
}

function useCurrentTechnicianCoordinatesForEditor() {
    if (!navigator.geolocation) return notify('Tu dispositivo no soporta geolocalización.', 'err');
    navigator.geolocation.getCurrentPosition(pos => {
        const input = document.getElementById('pde-location');
        if (input) input.value = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;
        notify('Ubicación obtenida con éxito.', 'ok');
    }, err => {
        console.warn('Geolocation error:', err);
        notify('No se pudo obtener tu ubicación GPS.', 'warn');
    }, { enableHighAccuracy: true, timeout: 8000 });
}

function openTechnicianAddDetailModal(stopId) {
    return openTechnicianAddModal(stopId);
}

function openTechnicianAddModal(preselectedStopId) {
    const planStops = typeof getPlanMapStops === 'function' ? getPlanMapStops() : getPlanStopsForView('general');
    const nodes = (state.nodes || []).filter(n => !n.deletedAt);
    const equipment = (state.equipment || []).filter(e => !e.deletedAt);

    let modal = document.getElementById('tech-add-detail-mo');
    if (!modal) {
        document.body.insertAdjacentHTML('beforeend', `
            <div class="mo" id="tech-add-detail-mo">
                <div class="md tech-add-detail-dialog" style="max-width:540px;">
                    <div class="material-modal-head">
                        <div>
                            <div class="mt2">Registrar Detalle en Ruta</div>
                            <small>Agrega un nuevo servicio o cliente a la agenda de hoy.</small>
                        </div>
                        <button type="button" class="btn bsm bgh" onclick="closeTechnicianAddModal()">✕</button>
                    </div>
                    <div class="fi" style="margin-top:10px;">
                        <label>Parada / Pueblo del plan</label>
                        <select id="tech-add-stop" onchange="const cb=document.getElementById('tech-add-custom-target-box');if(cb)cb.style.display=this.value==='__custom__'?'block':'none';"></select>
                    </div>
                    <div class="fi" id="tech-add-custom-target-box" style="display:none;">
                        <label>Pueblo o Antena (búsqueda)</label>
                        <input id="tech-add-target" list="tech-add-target-options" placeholder="Escribe el pueblo o antena...">
                        <datalist id="tech-add-target-options"></datalist>
                    </div>
                    <div class="row2">
                        <div class="fi">
                            <label>Nombre del cliente</label>
                            <input id="tech-add-client" placeholder="Ej. Juan Pérez">
                        </div>
                        <div class="fi">
                            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                                <label style="margin:0;">Teléfono</label>
                                <button type="button" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;height:24px;min-height:24px;cursor:pointer;" onclick="setTechnicianAddNoPhone()">No tiene número</button>
                            </div>
                            <input id="tech-add-phone" placeholder="10 dígitos">
                        </div>
                    </div>
                    <div class="fi">
                        <label>Trabajo solicitado</label>
                        <input id="tech-add-work" placeholder="Ej. Reparación de fibra / Alineación">
                    </div>
                    <div class="fi">
                        <label>Ubicación / Coordenadas GPS (opcional)</label>
                        <div class="tech-coordinate-row" style="display:flex;gap:8px;">
                            <input id="tech-add-location" class="mono" placeholder="17.123456, -99.123456 o enlace Maps" style="flex:1;">
                            <button class="btn bgh" type="button" onclick="useCurrentTechnicianCoordinatesForAdd()">Mi ubicación actual</button>
                        </div>
                    </div>
                    <div class="row2">
                        <div class="fi">
                            <label>Tipo de visita</label>
                            <select id="tech-add-type">
                                <option value="instalacion">Instalación</option>
                                <option value="servicio">Servicio / Falla</option>
                                <option value="retiro">Retiro</option>
                                <option value="revision">Revisión</option>
                            </select>
                        </div>
                        <div class="fi">
                            <label>Prioridad</label>
                            <select id="tech-add-priority">
                                <option value="baja">Baja</option>
                                <option value="media" selected>Media</option>
                                <option value="alta">Alta</option>
                                <option value="critica">Crítica</option>
                            </select>
                        </div>
                    </div>
                    <div class="fi">
                        <label>Notas adicionales</label>
                        <textarea id="tech-add-notes" rows="2" placeholder="Detalles extra..."></textarea>
                    </div>
                    <div class="card-actions" style="margin-top:14px;">
                        <button type="button" class="btn bgh" onclick="closeTechnicianAddModal()">Cancelar</button>
                        <button type="button" class="btn bc" onclick="saveTechnicianAddDetail()">💾 Guardar detalle</button>
                    </div>
                </div>
            </div>
        `);
        modal = document.getElementById('tech-add-detail-mo');
        modal.addEventListener('click', event => { if (event.target === modal) closeTechnicianAddModal(); });
    }

    const stopSelect = document.getElementById('tech-add-stop');
    if (stopSelect) {
        let stopOptions = `<option value="">-- Selecciona una parada de la ruta --</option>`;
        planStops.forEach((s, idx) => {
            const isSel = (preselectedStopId && s.id === preselectedStopId) || (idx === 0 && !preselectedStopId);
            const eq = s.equipmentId ? equipment.find(e => e.id === s.equipmentId) : null;
            const node = s.nodeId ? nodes.find(n => n.id === s.nodeId) : null;
            const sName = isTechnicianPlanView() ? getTechnicianStopName(s, eq, node) : (s.name || 'Parada');
            stopOptions += `<option value="${escapeAttr(s.id)}" ${isSel ? 'selected' : ''}>${idx + 1}. ${escapeHtml(sName)}</option>`;
        });
        stopOptions += `<option value="__custom__">➕ Registrar en otro pueblo o antena...</option>`;
        stopSelect.innerHTML = stopOptions;
    }

    const targetDatalist = document.getElementById('tech-add-target-options');
    if (targetDatalist) {
        targetDatalist.innerHTML = equipment.map(item => `<option value="${escapeAttr(item.name || item.ip || 'Antena')}" data-type="equipment" data-id="${escapeAttr(item.id)}">Antena</option>`).concat(nodes.map(item => `<option value="${escapeAttr(getNodeLabel(item))}" data-type="node" data-id="${escapeAttr(item.id)}">Pueblo</option>`)).join('');
    }

    const clientEl = document.getElementById('tech-add-client');
    if (clientEl) clientEl.value = '';
    const phoneEl = document.getElementById('tech-add-phone');
    if (phoneEl) phoneEl.value = '';
    const locEl = document.getElementById('tech-add-location');
    if (locEl) locEl.value = '';
    const workEl = document.getElementById('tech-add-work');
    if (workEl) workEl.value = '';
    const notesEl = document.getElementById('tech-add-notes');
    if (notesEl) notesEl.value = '';
    const typeEl = document.getElementById('tech-add-type');
    if (typeEl) typeEl.value = 'instalacion';
    const prioEl = document.getElementById('tech-add-priority');
    if (prioEl) prioEl.value = 'media';
    const customBox = document.getElementById('tech-add-custom-target-box');
    if (customBox) customBox.style.display = (planStops.length === 0 || stopSelect?.value === '__custom__') ? 'block' : 'none';

    OM('tech-add-detail-mo');
}

function validateTechnicianRequiredPhone(rawPhone, inputId) {
    const value = String(rawPhone || '').trim();
    if (!value) {
        notify('Ingresa el teléfono del cliente o pulsa "No tiene número".', 'warn');
        document.getElementById(inputId)?.focus();
        return { valid: false, value: '' };
    }
    const normalized = value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (normalized === 'no tiene numero') {
        return { valid: true, value: 'No tiene número' };
    }
    const digits = value.replace(/\D/g, '');
    if (digits.length < 10 && digits !== '0000000000') {
        notify('Ingresa un teléfono válido de 10 dígitos o pulsa "No tiene número".', 'warn');
        document.getElementById(inputId)?.focus();
        return { valid: false, value: '' };
    }
    return { valid: true, value };
}

async function saveTechnicianAddDetail() {
    const client = document.getElementById('tech-add-client')?.value.trim() || '';
    const phoneCheck = validateTechnicianRequiredPhone(document.getElementById('tech-add-phone')?.value, 'tech-add-phone');
    if (!phoneCheck.valid) return;
    const phone = phoneCheck.value;
    const work = document.getElementById('tech-add-work')?.value.trim() || '';
    const notes = document.getElementById('tech-add-notes')?.value.trim() || '';
    const locVal = document.getElementById('tech-add-location')?.value.trim() || '';
    const type = document.getElementById('tech-add-type')?.value || 'instalacion';
    const priority = document.getElementById('tech-add-priority')?.value || 'media';
    const stopId = document.getElementById('tech-add-stop')?.value || '';
    const customTarget = document.getElementById('tech-add-target')?.value.trim() || '';

    if (!work && !client) {
        return notify('Escribe el nombre del cliente o el trabajo solicitado.', 'warn');
    }

    const parsedLoc = parseOptionalLocation(locVal);
    if (!parsedLoc.valid) {
        return notify('La ubicación o coordenadas no son válidas.', 'warn');
    }

    const plan = getSelectedGeneralPlan();
    const planStops = typeof getPlanMapStops === 'function' ? getPlanMapStops() : getPlanStopsForView('general');
    let stop = null;

    if (stopId && stopId !== '__custom__') {
        stop = planStops.find(s => s.id === stopId) || (plan?.stops || []).find(s => s.id === stopId);
    }

    let node = null;
    let eq = null;

    if (!stop && customTarget) {
        const cleanTarget = normalizeName(customTarget);
        eq = (state.equipment || []).find(e => !e.deletedAt && normalizeName(e.name || e.ip) === cleanTarget);
        if (!eq) {
            node = (state.nodes || []).find(n => !n.deletedAt && (normalizeName(n.name) === cleanTarget || normalizeName(n.town) === cleanTarget));
        }
        if (plan) {
            const now = new Date().toISOString();
            const newStop = {
                id: gid('stop'),
                name: eq ? eq.name : (node ? getNodeLabel(node) : customTarget),
                equipmentId: eq ? eq.id : '',
                nodeId: node ? node.id : '',
                equipmentName: eq ? eq.name : '',
                nodeName: node ? getNodeLabel(node) : '',
                town: node?.town || eq?.town || customTarget,
                lat: parsedLoc.lat || safeFloat(eq?.lat ?? node?.lat) || 0,
                lng: parsedLoc.lng || safeFloat(eq?.lng ?? node?.lng) || 0,
                region: node?.zone || eq?.region || '',
                scheduledDate: selectedCalendarDate || localDateKey(),
                detailIds: [],
                details: [],
                createdAt: now
            };
            if (!Array.isArray(plan.stops)) plan.stops = [];
            plan.stops.push(newStop);
            stop = newStop;
        }
    }

    const id = gid('w');
    const actor = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    const now = new Date().toISOString();
    const folio = typeof getNextWorkOrderFolio === 'function'
        ? getNextWorkOrderFolio(type)
        : (typeof getDetailFolio === 'function' ? getDetailFolio({ id, category: type, visitType: type }) : `DET-${String(id).slice(-6)}`);

    let finalLat = parsedLoc.lat || (stop ? safeFloat(stop.lat) : '') || '';
    let finalLng = parsedLoc.lng || (stop ? safeFloat(stop.lng) : '') || '';
    let finalLoc = parsedLoc.location || (stop && stop.lat && stop.lng ? `${Number(stop.lat).toFixed(6)}, ${Number(stop.lng).toFixed(6)}` : '');

    const newOrder = {
        id,
        folio,
        title: work || `Trabajo para ${client || 'cliente'}`,
        desc: notes,
        description: notes,
        clientName: client,
        clientPhone: phone,
        phone,
        telefono: phone,
        equipmentId: eq?.id || stop?.equipmentId || '',
        equipmentName: eq?.name || stop?.equipmentName || '',
        nodeId: node?.id || stop?.nodeId || '',
        nodeName: node ? getNodeLabel(node) : (stop?.nodeName || ''),
        nodeCode: node?.nodeCode || stop?.nodeCode || '',
        town: node?.town || eq?.town || stop?.town || stop?.name || '',
        region: eq?.region || node?.zone || stop?.region || '',
        visitType: type,
        category: type,
        priority,
        technicianId: selectedTechId || actor.id || '',
        technicianName: actor.name || actor.username || 'Técnico',
        detailLocation: finalLoc,
        lat: finalLat,
        lng: finalLng,
        status: 'pendiente',
        detailKind: 'physical',
        createdAt: now,
        createdById: actor.id || '',
        createdByName: actor.name || actor.username || 'Técnico',
        createdByRole: actor.role || 'tecnico',
        updatedAt: now
    };

    if (!Array.isArray(state.workOrders)) state.workOrders = [];
    state.workOrders.push(newOrder);
    setCreatedAudit(newOrder, 'creó detalle desde móvil');

    if (stop) {
        if (!Array.isArray(stop.detailIds)) stop.detailIds = [];
        if (!stop.detailIds.includes(newOrder.id)) stop.detailIds.push(newOrder.id);
        if (!Array.isArray(stop.details)) stop.details = [];
        if (!stop.details.some(d => d.id === newOrder.id)) stop.details.push(newOrder);
        newOrder.stopId = stop.id;
        expandedTechRouteStopIds.add(stop.id);
    }

    let saved = false;
    try {
        if (typeof saveRecord === 'function') {
            saved = await saveRecord('workOrders', newOrder);
        } else if (typeof saveDB === 'function') {
            saved = await saveDB();
        }
    } catch (saveErr) {
        console.warn('save error:', saveErr);
    }
    if (!saved && typeof saveDB === 'function') {
        try { await saveDB(); } catch (_) {}
    }

    closeTechnicianAddModal();
    notify(`Detalle guardado: ${folio}`, 'ok');
    renderPlan();
    renderPlanDays();
    if (isTechnicianPlanView()) {
        setTimeout(renderTechnicianDayMap, 60);
    }
}
function openTechnicianAddMenu() {
    let modal = document.getElementById('tech-add-menu-mo');
    const menuOptionsHtml = `
        <button type="button" onclick="CM('tech-add-menu-mo');openTechnicianInstallationForm('installation')"><svg class="tech-btn-svg" viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><strong>Nueva instalación normal</strong><small>Instalación de servicio o antena para un cliente.</small></button>
        <button type="button" onclick="CM('tech-add-menu-mo');openTechnicianInstallationForm('modem')"><svg class="tech-btn-svg" viewBox="0 0 24 24"><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 13V7M12 13V5M17 13V7"/><circle cx="7" cy="16.5" r="1"/><circle cx="11" cy="16.5" r="1"/></svg><strong>Nueva instalación de módem</strong><small>Instalación de módem residencial con foto de serie.</small></button>
        <button type="button" onclick="CM('tech-add-menu-mo');openTechnicianInstallationForm('detail')"><svg class="tech-btn-svg" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg><strong>Trabajo extra</strong><small>Servicio o arreglo hecho en un pueblo de tu ruta.</small></button>
    `;
    if (!modal) {
        document.body.insertAdjacentHTML('beforeend', `<div class="mo" id="tech-add-menu-mo"><div class="md tech-add-menu-card"><div class="tech-installation-head"><div><div class="mt2">¿Qué deseas agregar?</div><small>Elige una opción:</small></div><button class="btn bsm bgh" onclick="CM('tech-add-menu-mo')">Cerrar</button></div><div class="tech-add-menu-options">${menuOptionsHtml}</div></div></div>`);
        modal = document.getElementById('tech-add-menu-mo');
    } else {
        const optsWrap = modal.querySelector('.tech-add-menu-options');
        if (optsWrap) optsWrap.innerHTML = menuOptionsHtml;
    }
    setTechnicianNavActive(2);
    OM('tech-add-menu-mo');
}

function openTechnicianInstallationForm(mode = 'installation') {
    technicianNewEntryMode = mode === 'detail' ? 'detail' : (mode === 'modem' ? 'modem' : 'installation');
    let modal = document.getElementById('tech-installation-mo');
    if (!modal) {
        document.body.insertAdjacentHTML('beforeend', `<div class="mo" id="tech-installation-mo"><div class="md tech-installation-modal"><div class="tech-installation-head"><div><div class="mt2">Nueva instalación</div><small id="tech-installation-day-label">Anota los datos del cliente y sube fotos.</small></div><button class="btn bsm bgh" type="button" onclick="CM('tech-installation-mo')">Cerrar</button></div><div class="row2"><div class="fi"><label>Nombre del cliente</label><input id="tech-install-client" placeholder="Nombre completo"></div><div class="fi"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><label style="margin:0;">Teléfono</label><button type="button" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;height:24px;min-height:24px;cursor:pointer;" onclick="setTechnicianInstallNoPhone()">No tiene número</button></div><input id="tech-install-phone" type="tel" inputmode="tel" placeholder="10 dígitos (o 'No tiene número')"></div></div><div class="fi"><label>Ubicación (coordenadas)</label><input id="tech-install-location" placeholder="Calle, colonia o enlace de Maps"></div><div class="fi"><label>Pueblo</label><input id="tech-install-town" list="tech-install-town-options" placeholder="Selecciona una sugerencia o escribe el pueblo"><datalist id="tech-install-town-options"></datalist><small id="tech-install-town-help">Pueblos de tu ruta de hoy o escribe otro.</small></div><div class="fi"><label>Equipo o notas <span class="optional-label">Opcional</span></label><textarea id="tech-install-detail" rows="3" placeholder="Antena, router, número de contrato o referencias (opcional)..."></textarea></div><div class="tech-evidence-box"><strong>Fotos del trabajo</strong><small>Toma fotos o elígelas de tu celular (máx. 6).</small><div class="tech-evidence-actions"><label class="btn bc">Tomar foto<input type="file" accept="image/*" capture="environment" onchange="addTechnicianInstallationPhotos(this.files);this.value=''" hidden></label><label class="btn bgh">De galería<input type="file" accept="image/*" multiple onchange="addTechnicianInstallationPhotos(this.files);this.value=''" hidden></label></div><div id="tech-install-evidence-preview" class="tech-install-evidence-preview"></div></div><button class="btn bc bfu" type="button" onclick="saveTechnicianInstallation()">Guardar nueva instalación</button></div></div>`);
        modal = document.getElementById('tech-installation-mo');
    }
    const installationPhone = document.getElementById('tech-install-phone');
    const installationPhoneLabel = installationPhone?.closest('.fi')?.querySelector('label');
    if (installationPhoneLabel) installationPhoneLabel.innerHTML = 'Teléfono <span class="optional-label">Opcional</span>';
    if (installationPhone) installationPhone.placeholder = '10 dígitos (o "No tiene número")';
    technicianInstallationPhotos = [];
    technicianModemSerialPhoto = '';
    technicianModemContractPhotos = [];
    technicianModemContractDetected = null;
    technicianContractOcrPromise = null;
    technicianInstallationSelectedNodeId = '';
    configureTechnicianInstallationFields();
    configureTechnicianEntryMode();
    ['tech-install-client','tech-install-phone','tech-install-location','tech-install-town','tech-install-detail','tech-install-serial','tech-install-ip'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    const ocrStatus = document.getElementById('tech-install-serial-ocr-status');
    if (ocrStatus) { ocrStatus.textContent = ''; ocrStatus.style.display = 'none'; }
    const contractOcrStatus = document.getElementById('tech-install-contract-ocr-status');
    if (contractOcrStatus) { contractOcrStatus.textContent = ''; contractOcrStatus.style.display = 'none'; }
    renderTechnicianModemSerialPhoto();
    renderTechnicianModemContractPhotos();
    renderTechnicianInstallationPhotos();
    renderTechnicianInstallationTownOptions();
    const dayLabel = document.getElementById('tech-installation-day-label');
    if (dayLabel) dayLabel.textContent = technicianNewEntryMode === 'detail'
        ? `Ruta del ${formatCalendarDate(selectedCalendarDate || localDateKey())}. Elige el pueblo de hoy.`
        : (technicianNewEntryMode === 'modem'
            ? 'Se guardará únicamente en Instalados y podrás enviarla por foto/WhatsApp.'
            : 'Se guardará en Completados y generará tu comprobante para WhatsApp.');
    setTechnicianNavActive(2);
    OM('tech-installation-mo');
}

function configureTechnicianEntryMode() {
    const isDetail = technicianNewEntryMode === 'detail';
    const isModem = technicianNewEntryMode === 'modem';
    const modal = document.getElementById('tech-installation-mo');
    const title = modal?.querySelector('.mt2');
    if (title) title.textContent = isDetail ? 'Trabajo extra' : (isModem ? 'Nueva instalación de módem' : 'Nueva instalación normal');
    const submit = modal?.querySelector('button.bfu');
    if (submit) submit.textContent = isDetail ? 'Guardar trabajo' : (isModem ? 'Registrar en Instalados' : 'Guardar nueva instalación');
    const descriptionLabel = document.getElementById('tech-install-detail')?.closest('.fi')?.querySelector('label');
    if (descriptionLabel) descriptionLabel.innerHTML = isDetail ? '¿Qué trabajo hiciste?' : (isModem ? 'Notas del módem <span class="optional-label">Opcional</span>' : 'Equipo o notas <span class="optional-label">Opcional</span>');
    const evTitle = document.getElementById('tech-install-evidence-preview')?.closest('.tech-evidence-box')?.querySelector('strong');
    if (evTitle) evTitle.innerHTML = isModem ? 'Fotos de instalación <b style="color:#dc2626">* (mín. 2)</b>' : 'Fotos del trabajo';
    const clientField = document.getElementById('tech-install-client')?.closest('.row2');
    let stopBox = document.getElementById('tech-entry-stop-box');
    if (!stopBox && clientField) {
        clientField.insertAdjacentHTML('beforebegin', '<div class="fi" id="tech-entry-stop-box"><label>Pueblo o parada donde se hizo</label><select id="tech-entry-stop"></select></div>');
        stopBox = document.getElementById('tech-entry-stop-box');
    }
    if (stopBox) stopBox.style.display = isDetail ? 'block' : 'none';

    const detailBox = document.getElementById('tech-install-detail')?.closest('.fi');
    const canPlaceModemIp = typeof userHasRole === 'function' && userHasRole('administrador', 'admin', 'soporte');
    let modemBox = document.getElementById('tech-install-modem-box');
    if (!modemBox && detailBox) {
        detailBox.insertAdjacentHTML('beforebegin', `<div id="tech-install-modem-box" style="margin-bottom:8px;">
            <div class="fi" id="tech-install-ip-wrap" style="${canPlaceModemIp ? '' : 'display:none;'}"><label>IP <span class="optional-label">Opcional · Solo Admin/Soporte</span></label><input id="tech-install-ip" placeholder="Ej. 192.168.1.20 (no repetir IP)"></div>
            <div class="fi">
                <div class="tech-evidence-box" id="tech-install-serial-evidence-box" style="margin:2px 0 8px;">
                    <strong>Foto de la parte de atrás del módem (serie) <b style="color:#dc2626">* (1 imagen)</b></strong>
                    <small>Sube 1 foto clara de la parte trasera donde se vea el código de barras y el texto S/N. Si cargas otra imagen, reemplazará a la actual.</small>
                    <div class="tech-evidence-actions">
                        <label class="btn bc"><span id="tech-install-serial-cam-label">Tomar foto serie</span><input type="file" accept="image/*" capture="environment" onchange="handleTechnicianModemSerialPhoto(this.files);this.value=''" hidden></label>
                        <label class="btn bgh"><span id="tech-install-serial-gal-label">De galería</span><input type="file" accept="image/*" onchange="handleTechnicianModemSerialPhoto(this.files);this.value=''" hidden></label>
                    </div>
                    <div id="tech-install-serial-photo-preview" class="tech-install-evidence-preview" style="grid-template-columns:minmax(0,140px);"></div>
                    <div id="tech-install-serial-ocr-status" style="display:none;margin-top:8px;font-size:11.5px;font-weight:700;padding:6px 10px;border-radius:8px;background:#eff6ff;color:#1d4ed8;"></div>
                </div>
                <label>Número de serie detectado (editable) <span class="optional-label">Auto de imagen</span></label>
                <input id="tech-install-serial" placeholder="Se extrae de la foto o puedes corregirlo aquí...">
            </div>
        </div>`);
        modemBox = document.getElementById('tech-install-modem-box');
    }
    const installEvidenceBox = document.getElementById('tech-install-evidence-preview')?.closest('.tech-evidence-box');
    let contractBox = document.getElementById('tech-install-contract-evidence-box');
    if (!contractBox && installEvidenceBox) {
        installEvidenceBox.insertAdjacentHTML('afterend', `<div class="tech-evidence-box" id="tech-install-contract-evidence-box" style="margin:0 0 12px;display:none;">
            <strong>Foto del contrato <b style="color:#dc2626">* (1 imagen)</b></strong>
            <small>Sube 1 foto clara del contrato firmado (si cargas otra imagen, reemplazará a la actual). La app detectará los datos para que Soporte/Admin los confirme.</small>
            <div id="tech-install-billing-cycle-note" style="margin:6px 0 8px;font-size:11.5px;font-weight:700;padding:6px 10px;border-radius:8px;background:#f0fdf4;color:#166534;border:1px solid #bbf7d0;"></div>
            <div class="tech-evidence-actions">
                <label class="btn bc"><span id="tech-install-contract-cam-label">Tomar foto contrato</span><input type="file" accept="image/*" capture="environment" onchange="handleTechnicianModemContractPhotos(this.files);this.value=''" hidden></label>
                <label class="btn bgh"><span id="tech-install-contract-gal-label">De galería</span><input type="file" accept="image/*" onchange="handleTechnicianModemContractPhotos(this.files);this.value=''" hidden></label>
            </div>
            <div id="tech-install-contract-photo-preview" class="tech-install-evidence-preview" style="grid-template-columns:minmax(0,140px);"></div>
            <div id="tech-install-contract-ocr-status" style="display:none;margin-top:8px;font-size:11.5px;font-weight:700;padding:6px 10px;border-radius:8px;background:#eff6ff;color:#1d4ed8;"></div>
        </div>`);
        contractBox = document.getElementById('tech-install-contract-evidence-box');
    }
    if (contractBox) contractBox.style.display = isModem ? '' : 'none';
    const cycleNote = document.getElementById('tech-install-billing-cycle-note');
    if (cycleNote && isModem && typeof computeResidentialBillingSchedule === 'function') {
        const schedule = computeResidentialBillingSchedule(localDateKey());
        cycleNote.textContent = `📅 Corte automático de hoy: ${schedule.summaryLabel}`;
    }
    const ipWrap = document.getElementById('tech-install-ip-wrap');
    if (ipWrap) ipWrap.style.display = canPlaceModemIp ? '' : 'none';
    if (modemBox) modemBox.style.display = isModem ? '' : 'none';
    const select = document.getElementById('tech-entry-stop');
    if (select && isDetail) {
        const stops = getPlanStopsForView('general');
        select.innerHTML = '<option value="">Selecciona una parada</option>' + stops.map(stop => {
            const equipment = stop.equipmentId ? (state.equipment || []).find(item => item.id === stop.equipmentId && !item.deletedAt) : null;
            const node = stop.nodeId ? (state.nodes || []).find(item => item.id === stop.nodeId && !item.deletedAt) : null;
            return `<option value="${escapeAttr(stop.id)}">${escapeHtml(getTechnicianStopName(stop, equipment, node))}</option>`;
        }).join('');
    }
}

function configureTechnicianInstallationFields() {
    const location = document.getElementById('tech-install-location');
    const locationBox = location?.closest('.fi');
    const locationLabel = locationBox?.querySelector('label');
    if (locationLabel) locationLabel.textContent = 'Ubicación (coordenadas)';
    if (location) location.placeholder = 'Ej. 17.529973, -99.496335';
    if (locationBox && !document.getElementById('tech-install-use-location')) {
        location.insertAdjacentElement('afterend', Object.assign(document.createElement('button'), { id:'tech-install-use-location', type:'button', className:'btn bgh tech-install-location-button', textContent:'Mi ubicación actual' }));
        document.getElementById('tech-install-use-location').onclick = useCurrentInstallationCoordinates;
    }
    const town = document.getElementById('tech-install-town');
    if (town) {
        town.removeAttribute('list');
        town.setAttribute('autocomplete', 'off');
        town.oninput = () => {
            technicianInstallationSelectedNodeId = '';
            renderTechnicianTownSuggestions();
        };
        town.onfocus = renderTechnicianTownSuggestions;
        const box = town.closest('.fi');
        if (box && !document.getElementById('tech-install-town-suggestions')) box.insertAdjacentHTML('beforeend', '<div id="tech-install-town-suggestions" class="tech-install-town-suggestions"></div>');
    }
}

function useCurrentInstallationCoordinates() {
    if (!navigator.geolocation) return notify('Este celular no permite obtener la ubicación por GPS.', 'warn');
    const button = document.getElementById('tech-install-use-location');
    if (button) { button.disabled = true; button.textContent = 'Obteniendo ubicación...'; }
    navigator.geolocation.getCurrentPosition(position => {
        const field = document.getElementById('tech-install-location');
        if (field) field.value = `${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`;
        if (button) { button.disabled = false; button.textContent = 'Ubicación agregada'; }
        notify('Ubicación GPS agregada.', 'ok');
    }, () => {
        if (button) { button.disabled = false; button.textContent = 'Usar mi ubicación'; }
        notify('No se pudo obtener GPS en este momento.', 'warn');
    }, { enableHighAccuracy: false, timeout: 7000, maximumAge: 60000 });
}

function getTechnicianRouteTowns() {
    const values = new Set();
    getPlanStopsForView('general').forEach(stop => {
        const node = stop.nodeId ? (state.nodes || []).find(item => item.id === stop.nodeId && !item.deletedAt) : null;
        [stop.town, stop.nodeName, node?.town, node?.name].filter(Boolean).forEach(value => {
            const clean = String(value).replace(/^\s*R\s*\d+\s*[·:._-]*\s*/i, '').trim();
            if (clean) values.add(clean);
        });
    });
    return [...values].sort((a,b) => a.localeCompare(b, 'es'));
}

function getTechnicianTownSuggestionOptions() {
    const nodes = (state.nodes || []).filter(node => !node.deletedAt);
    const options = [];
    getTechnicianRouteTowns().forEach(town => {
        const matches = nodes.filter(node => normalizeName(node.town || node.name || '') === normalizeName(town));
        if (matches.length) {
            matches.forEach(node => options.push({
                town: String(node.town || town).trim(),
                nodeId: node.id || '',
                label: getNodeLabel(node) || String(node.town || town).trim()
            }));
        } else {
            options.push({town,nodeId:'',label:town});
        }
    });
    return [...new Map(options.map(option => [`${option.nodeId}|${normalizeName(option.town)}`,option])).values()]
        .sort((left,right) => left.label.localeCompare(right.label,'es'));
}

function renderTechnicianTownSuggestions() {
    const field = document.getElementById('tech-install-town');
    const menu = document.getElementById('tech-install-town-suggestions');
    if (!field || !menu) return;
    const query = normalizeName(field.value || '');
    const matches = getTechnicianTownSuggestionOptions().filter(option => !query || normalizeName(`${option.label} ${option.town}`).includes(query)).slice(0, 8);
    menu.innerHTML = matches.map(option => `<button type="button" data-town="${encodeURIComponent(option.town)}" data-node-id="${escapeAttr(option.nodeId)}" onclick="selectTechnicianTown(decodeURIComponent(this.dataset.town),this.dataset.nodeId)">${escapeHtml(option.label)}</button>`).join('');
    menu.classList.toggle('open', matches.length > 0);
}

function selectTechnicianTown(value,nodeId = '') {
    const field = document.getElementById('tech-install-town');
    if (field) field.value = value;
    technicianInstallationSelectedNodeId = nodeId || '';
    document.getElementById('tech-install-town-suggestions')?.classList.remove('open');
}

function renderTechnicianInstallationTownOptions() {
    const date = selectedCalendarDate || localDateKey();
    const values = new Set(getTechnicianRouteTowns());
    getPlanStopsForView('general').filter(stop => stop.scheduledDate === date).forEach(stop => {
        [stop.name, stop.town, stop.nodeName, stop.nodeCode].filter(Boolean).forEach(value => values.add(String(value).trim()));
        const node = stop.nodeId ? (state.nodes || []).find(item => item.id === stop.nodeId && !item.deletedAt) : null;
        [node?.name, node?.town, node?.nodeCode].filter(Boolean).forEach(value => values.add(String(value).trim()));
        getStopDetails(stop).forEach(detail => {
            [detail.town, detail.nodeName, detail.nodeCode].filter(Boolean).forEach(value => values.add(String(value).trim()));
        });
    });
    const list = document.getElementById('tech-install-town-options');
    if (list) list.innerHTML = [...values].sort((a,b) => a.localeCompare(b,'es')).map(value => `<option value="${escapeAttr(value)}"></option>`).join('');
    const help = document.getElementById('tech-install-town-help');
    if (help) help.textContent = values.size ? `${values.size} pueblo${values.size === 1 ? '' : 's'} sugerido${values.size === 1 ? '' : 's'} para este día. También puedes escribir otro.` : 'Este día no tiene pueblos sugeridos; escribe la localidad manualmente.';
}

async function addTechnicianInstallationPhotos(fileList) {
    const files = Array.from(fileList || []).filter(file => /^image\//i.test(file.type));
    const available = Math.max(0, 6 - technicianInstallationPhotos.length);
    if (!available) return notify('Puedes agregar máximo 6 fotografías.', 'err');
    for (const file of files.slice(0, available)) {
        try { technicianInstallationPhotos.push(await compressTechnicianPhoto(file)); }
        catch (error) { notify(`No se pudo leer ${file.name || 'una foto'}.`, 'err'); }
    }
    if (files.length > available) notify('Sólo se agregaron las primeras 6 fotografías.', 'err');
    renderTechnicianInstallationPhotos();
}

async function compressTechnicianPhoto(file) {
    if (!file) return '';
    try {
        if (typeof optimizeImageForUpload === 'function') {
            const opt = await optimizeImageForUpload(file, { maxSide: 1200, targetBytes: 300 * 1024 });
            if (opt) return opt;
        }
    } catch (e) {
        console.warn('optimizeImageForUpload error:', e);
    }
    return new Promise(resolve => {
        try {
            const reader = new FileReader();
            reader.onerror = () => resolve('');
            reader.onload = () => {
                const dataUrl = reader.result;
                const image = new Image();
                image.onerror = () => resolve(typeof dataUrl === 'string' ? dataUrl : '');
                image.onload = () => {
                    try {
                        const max = 1200;
                        const scale = Math.min(1, max / Math.max(image.width || 1, image.height || 1));
                        const canvas = document.createElement('canvas');
                        canvas.width = Math.max(1, Math.round(image.width * scale));
                        canvas.height = Math.max(1, Math.round(image.height * scale));
                        const ctx = canvas.getContext('2d');
                        if (ctx) {
                            ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
                            resolve(canvas.toDataURL('image/jpeg', 0.72));
                            return;
                        }
                    } catch (canvasErr) {
                        console.warn('Canvas draw error:', canvasErr);
                    }
                    resolve(typeof dataUrl === 'string' ? dataUrl : '');
                };
                image.src = dataUrl;
            };
            reader.readAsDataURL(file);
        } catch (readErr) {
            console.warn('FileReader error:', readErr);
            resolve('');
        }
    });
}

function renderTechnicianInstallationPhotos() {
    const box = document.getElementById('tech-install-evidence-preview');
    if (!box) return;
    box.innerHTML = technicianInstallationPhotos.length
        ? technicianInstallationPhotos.map((photo, index) => `<div><img src="${photo}" alt="Evidencia ${index + 1}"><button type="button" onclick="removeTechnicianInstallationPhoto(${index})" aria-label="Eliminar foto">×</button></div>`).join('')
        : '<span>Sin fotografías agregadas.</span>';
}

async function removeTechnicianInstallationPhoto(index) {
    const ok = (typeof askConfirmation === 'function')
        ? await askConfirmation({
            title: 'Quitar foto',
            message: '¿Deseas quitar esta foto de evidencia?',
            confirmText: 'Quitar foto',
            cancelText: 'Cancelar',
            tone: 'danger'
        })
        : true;
    if (!ok) return;
    technicianInstallationPhotos.splice(index, 1);
    renderTechnicianInstallationPhotos();
}

function renderTechnicianModemSerialPhoto() {
    const box = document.getElementById('tech-install-serial-photo-preview');
    const camLabel = document.getElementById('tech-install-serial-cam-label');
    const galLabel = document.getElementById('tech-install-serial-gal-label');
    if (camLabel) camLabel.textContent = technicianModemSerialPhoto ? 'Reemplazar con cámara' : 'Tomar foto serie';
    if (galLabel) galLabel.textContent = technicianModemSerialPhoto ? 'Reemplazar de galería' : 'De galería';
    if (!box) return;
    box.innerHTML = technicianModemSerialPhoto
        ? `<div><img src="${technicianModemSerialPhoto}" alt="Número de serie del módem"><button type="button" onclick="removeTechnicianModemSerialPhoto()" aria-label="Quitar foto de serie">×</button></div>`
        : '<span>Sin foto de número de serie.</span>';
}

function removeTechnicianModemSerialPhoto() {
    technicianModemSerialPhoto = '';
    const ocrStatus = document.getElementById('tech-install-serial-ocr-status');
    if (ocrStatus) { ocrStatus.textContent = ''; ocrStatus.style.display = 'none'; }
    renderTechnicianModemSerialPhoto();
}

function renderTechnicianModemContractPhotos() {
    const box = document.getElementById('tech-install-contract-photo-preview');
    const camLabel = document.getElementById('tech-install-contract-cam-label');
    const galLabel = document.getElementById('tech-install-contract-gal-label');
    const hasPhoto = technicianModemContractPhotos.length > 0;
    if (camLabel) camLabel.textContent = hasPhoto ? 'Reemplazar con cámara' : 'Tomar foto contrato';
    if (galLabel) galLabel.textContent = hasPhoto ? 'Reemplazar de galería' : 'De galería';
    if (!box) return;
    box.innerHTML = hasPhoto
        ? `<div><img src="${technicianModemContractPhotos[0]}" alt="Contrato firmado"><button type="button" onclick="removeTechnicianModemContractPhoto(0)" aria-label="Quitar foto de contrato">×</button></div>`
        : '<span>Sin foto de contrato agregada.</span>';
}

async function removeTechnicianModemContractPhoto(index) {
    const ok = (typeof askConfirmation === 'function')
        ? await askConfirmation({
            title: 'Quitar foto del contrato',
            message: '¿Deseas quitar esta foto del contrato?',
            confirmText: 'Quitar foto',
            cancelText: 'Cancelar',
            tone: 'danger'
        })
        : true;
    if (!ok) return;
    technicianModemContractPhotos = [];
    technicianModemContractDetected = null;
    technicianContractOcrPromise = null;
    const contractOcrStatus = document.getElementById('tech-install-contract-ocr-status');
    if (contractOcrStatus) { contractOcrStatus.textContent = ''; contractOcrStatus.style.display = 'none'; }
    renderTechnicianModemContractPhotos();
}

async function handleTechnicianModemContractPhotos(fileList) {
    const file = Array.from(fileList || []).find(f => /^image\//i.test(f.type));
    if (!file) return;
    try {
        const compressed = await compressTechnicianPhoto(file);
        if (!compressed) return;
        technicianModemContractPhotos = [compressed];
        technicianModemContractDetected = null;
        renderTechnicianModemContractPhotos();
    } catch (err) {
        notify('La foto del contrato no pudo procesarse.', 'warn');
        return;
    }
    if (typeof extractContractDataFromImage === 'function') {
        const statusEl = document.getElementById('tech-install-contract-ocr-status');
        if (statusEl) {
            statusEl.style.display = 'block';
            statusEl.style.background = '#eff6ff';
            statusEl.style.color = '#1d4ed8';
            statusEl.textContent = 'Analizando foto del contrato para prellenar datos a Soporte/Admin...';
        }
        const ocrRun = (async () => {
            try {
                const res = await extractContractDataFromImage(file);
                const fields = res?.fields && typeof res.fields === 'object' ? res.fields : {};
                if (Object.keys(fields).length) {
                    technicianModemContractDetected = {
                        ...fields,
                        rawText: String(res.rawText || '').slice(0, 900)
                    };
                    const serialInput = document.getElementById('tech-install-serial');
                    if (fields.serialNumber && serialInput && !serialInput.value.trim()) {
                        serialInput.value = fields.serialNumber;
                    }
                    if (statusEl) {
                        statusEl.style.background = '#ecfdf5';
                        statusEl.style.color = '#047857';
                        statusEl.textContent = res.summaryParts?.length
                            ? `Detectado del contrato: ${res.summaryParts.join(' · ')}`
                            : 'Contrato leído. Soporte/Admin revisará los campos.';
                    }
                } else if (statusEl) {
                    statusEl.style.background = res?.offline ? '#fffbeb' : '#f8fafc';
                    statusEl.style.color = res?.offline ? '#b45309' : '#475569';
                    statusEl.textContent = res?.offline
                        ? 'Sin conexión: foto guardada. El lector OCR del contrato requiere red; Soporte/Admin podrá leerla al sincronizar.'
                        : 'Foto guardada. Soporte/Admin podrá revisar o leer el contrato al completar.';
                }
            } catch (_) {
                if (statusEl) {
                    statusEl.style.background = '#f8fafc';
                    statusEl.style.color = '#475569';
                    statusEl.textContent = 'Foto guardada. Corte automático calculado para Soporte/Admin.';
                }
            }
        })();
        technicianContractOcrPromise = ocrRun;
    }
}

async function handleTechnicianModemSerialPhoto(fileList) {
    const file = Array.from(fileList || []).find(f => /^image\//i.test(f.type));
    if (!file) return;
    const statusEl = document.getElementById('tech-install-serial-ocr-status');
    if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.style.background = '#eff6ff';
        statusEl.style.color = '#1d4ed8';
        statusEl.textContent = 'Procesando imagen y leyendo número de serie...';
    }
    try {
        const compressed = await compressTechnicianPhoto(file);
        if (compressed) {
            technicianModemSerialPhoto = compressed;
            renderTechnicianModemSerialPhoto();
        }
        if (typeof extractModemSerialFromImage === 'function') {
            const res = await extractModemSerialFromImage(file);
            const serialInput = document.getElementById('tech-install-serial');
            if (res?.serial) {
                if (serialInput && !serialInput.value.trim()) serialInput.value = res.serial;
                else if (serialInput) serialInput.value = res.serial;
                if (statusEl) {
                    statusEl.style.background = '#ecfdf5';
                    statusEl.style.color = '#047857';
                    statusEl.textContent = `Serie detectada (${res.source === 'barcode' ? 'código de barras' : 'texto de imagen'}): ${res.serial}`;
                }
            } else if (statusEl) {
                statusEl.style.background = '#fffbeb';
                statusEl.style.color = '#b45309';
                statusEl.textContent = res?.offline
                    ? 'Sin conexión: foto guardada. Escribe la serie manualmente; el lector OCR de imagen requiere red.'
                    : 'Foto guardada. No se pudo leer automáticamente; puedes escribir o editar la serie si gustas.';
            }
        }
    } catch (err) {
        if (statusEl) {
            statusEl.style.background = '#fff1f2';
            statusEl.style.color = '#be123c';
            statusEl.textContent = 'No se pudo procesar la lectura automática, pero la imagen se conservó si cargó.';
        }
    }
}

async function saveTechnicianInstallation() {
    const isDetail = technicianNewEntryMode === 'detail';
    const isModem = technicianNewEntryMode === 'modem';
    const isNormalInstall = !isDetail && !isModem;
    const stopId = document.getElementById('tech-entry-stop')?.value || '';
    const selectedStop = isDetail ? getPlanStopsForView('general').find(stop => stop.id === stopId) : null;
    const clientName = document.getElementById('tech-install-client')?.value.trim() || '';
    const phone = document.getElementById('tech-install-phone')?.value.trim() || '';
    let detailLocation = document.getElementById('tech-install-location')?.value.trim() || '';
    const enteredTown = document.getElementById('tech-install-town')?.value.trim() || '';
    const description = document.getElementById('tech-install-detail')?.value.trim() || '';
    const selectedNode = selectedStop?.nodeId ? (state.nodes || []).find(item => item.id === selectedStop.nodeId && !item.deletedAt) : null;
    const town = enteredTown || selectedNode?.town || selectedStop?.town || selectedStop?.name || '';
    if (isDetail && !selectedStop) return notify('Elige el pueblo donde hiciste el trabajo.', 'err');
    if (isDetail && !description) return notify('Escribe qué trabajo hiciste.', 'err');
    const phoneCheck = validateTechnicianRequiredPhone(phone, 'tech-install-phone');
    if (!phoneCheck.valid) return;
    const finalInstallPhone = phoneCheck.value;

    if (!detailLocation && selectedStop && selectedStop.lat && selectedStop.lng) {
        detailLocation = `${Number(selectedStop.lat).toFixed(6)}, ${Number(selectedStop.lng).toFixed(6)}`;
    }
    const parsedLocation = typeof parseOptionalLocation === 'function' ? parseOptionalLocation(detailLocation) : {};

    if (isModem) {
        if (!clientName || !town) {
            notify('Completa nombre y pueblo.', 'warn');
            return;
        }
        if (!technicianModemSerialPhoto) {
            notify('Adjunta la foto trasera del módem (número de serie).', 'warn');
            return;
        }
        if (technicianInstallationPhotos.length < 2) {
            notify('Adjunta al menos 2 fotos de la instalación.', 'warn');
            return;
        }
        if (technicianModemContractPhotos.length !== 1) {
            notify('Adjunta 1 foto del contrato.', 'warn');
            return;
        }
        const preSerial = (document.getElementById('tech-install-serial')?.value.trim() || '').toUpperCase();
        const canPlaceModemIpPre = typeof userHasRole === 'function' && userHasRole('administrador', 'admin', 'soporte');
        const preIp = canPlaceModemIpPre ? (document.getElementById('tech-install-ip')?.value.trim() || '') : '';
        if (typeof findDuplicateResidentialModemOrIp === 'function') {
            const dup = findDuplicateResidentialModemOrIp({ ip: preIp, serialNumber: preSerial });
            if (dup) {
                notify(dup.message, 'err');
                return;
            }
        }
    } else if (!clientName || !town || !technicianInstallationPhotos.length) {
        notify('Completa nombre, pueblo y agrega al menos una foto.', 'warn');
        return;
    }
    const confirmTitle = isDetail ? '¿Guardar detalle terminado?' : (isModem ? '¿Registrar instalación de módem?' : '¿Registrar nueva instalación normal?');
    const confirmMessage = isDetail
        ? `¿Confirmas registrar y terminar este trabajo en ${town}?`
        : (isModem
            ? `¿Confirmas registrar este módem para ${clientName} en ${town}? Irá directo a Instalados.`
            : `¿Confirmas registrar esta nueva instalación normal para ${clientName} en ${town}?`);
    const confirmed = (typeof askConfirmation === 'function')
        ? await askConfirmation({
            title: confirmTitle,
            message: confirmMessage,
            confirmText: isDetail ? 'Guardar y terminar' : 'Registrar instalación',
            cancelText: 'Revisar',
            tone: 'ok'
        })
        : true;
    if (!confirmed) return;

    if (isModem && technicianContractOcrPromise) {
        await Promise.race([technicianContractOcrPromise, new Promise(resolve => setTimeout(resolve, 1500))]).catch(() => {});
    }
    const installDayKey = localDateKey();
    const billingSchedule = isModem && typeof computeResidentialBillingSchedule === 'function'
        ? computeResidentialBillingSchedule(installDayKey)
        : { cycle: '', cutoff: '', paymentDay: '', cutoffDay: '' };
    const detectedContract = isModem && technicianModemContractDetected && typeof technicianModemContractDetected === 'object'
        ? { ...technicianModemContractDetected }
        : {};
    const technicianId = getLoggedTechnicianId();
    const createdAt = new Date().toISOString();
    const actor = getCurrentUser();
    const techName = actor?.name || actor?.username || 'Técnico';
    const matchingTownNodes = (state.nodes || []).filter(node => !node.deletedAt && normalizeName(node.town || node.name || '') === normalizeName(town));
    const installationNode = isDetail ? null : ((state.nodes || []).find(node => node.id === technicianInstallationSelectedNodeId && !node.deletedAt) || (matchingTownNodes.length === 1 ? matchingTownNodes[0] : null));
    const normalStopMatch = isNormalInstall
        ? getPlanStopsForView('general').find(stop =>
            (installationNode?.id && stop.nodeId === installationNode.id)
            || normalizeName(stop.town || stop.nodeName || stop.name || '') === normalizeName(town)
        )
        : null;
    const targetStop = isDetail ? selectedStop : normalStopMatch;
    const selectedZoneId = installationNode?.zone || '';
    const canPlaceModemIp = typeof userHasRole === 'function' && userHasRole('administrador', 'admin', 'soporte');
    const modemSerial = isModem ? ((document.getElementById('tech-install-serial')?.value.trim() || detectedContract.serialNumber || '').toUpperCase()) : '';
    const modemIp = (isModem && canPlaceModemIp) ? (document.getElementById('tech-install-ip')?.value.trim() || '') : '';
    const zoneLabel = typeof getZoneLabel === 'function' ? getZoneLabel(selectedZoneId) : selectedZoneId;
    const combinedEvidence = isModem
        ? [...new Set([technicianModemSerialPhoto, ...technicianModemContractPhotos, ...technicianInstallationPhotos].filter(Boolean))]
        : technicianInstallationPhotos.slice();
    const order = {
        id: gid('wo'),
        clientName,
        detailLocation,
        town,
        region: selectedZoneId || '',
        detailKind: isModem ? 'residential' : 'physical',
        title: isDetail ? description : (isModem ? 'Nueva instalación de módem' : 'Nueva instalación'),
        category: isDetail ? 'otro' : (isModem ? 'instalacion_residencial' : 'instalacion'),
        description: `${finalInstallPhone ? `Teléfono: ${finalInstallPhone}` : ''}${modemSerial ? `\nSerie módem: ${modemSerial}` : ''}${finalInstallPhone && description ? '\n' : ''}${description}`,
        clientPhone: finalInstallPhone,
        visitType: isDetail ? 'detalle' : (isModem ? 'presencial' : 'instalacion'),
        priority: 'media',
        status: 'completada',
        completedAt: createdAt,
        equipmentId: targetStop?.equipmentId || '',
        nodeId: isDetail ? (selectedStop?.nodeId || '') : (installationNode?.id || targetStop?.nodeId || ''),
        nodeCode: isDetail ? (selectedNode?.nodeCode || '') : (installationNode?.nodeCode || installationNode?.code || ''),
        equipmentName: (targetStop?.equipmentId && !isModem) ? ((state.equipment || []).find(item => item.id === targetStop.equipmentId)?.name || targetStop.name || '') : '',
        nodeName: isDetail && selectedStop?.nodeId ? (selectedNode?.town || selectedStop.name || '') : (installationNode?.town || installationNode?.name || ''),
        technicianId,
        lat: parsedLocation.lat || (targetStop?.lat || ''),
        lng: parsedLocation.lng || (targetStop?.lng || ''),
        requestedDate: selectedCalendarDate || localDateKey(),
        createdAt,
        createdById: actor?.id || '',
        createdByName: techName,
        createdByRole: actor?.role || 'tecnico',
        technicianReport: {
            result: 'terminado',
            solution: description || (isModem ? 'Instalación de módem completada' : 'Nueva instalación completada'),
            observations: description,
            phone: finalInstallPhone,
            location: detailLocation || 'Sin ubicación registrada',
            town,
            completedBy: actor?.id || '',
            completedByName: techName,
            completedAt: createdAt,
            evidencePhotos: combinedEvidence,
            ...(isModem ? {
                residentialInstallation: {
                    number: '',
                    zoneId: selectedZoneId,
                    zone: zoneLabel || '',
                    town,
                    customerName: clientName,
                    phone: finalInstallPhone,
                    location: detailLocation || 'Sin ubicación registrada',
                    technician: techName,
                    installationDate: installDayKey,
                    billingCycle: billingSchedule.cycle || '',
                    cutoff: detectedContract.cutoff || billingSchedule.cutoff || '',
                    paymentDay: billingSchedule.paymentDay || '',
                    cutoffDay: billingSchedule.cutoffDay || '',
                    serviceType: detectedContract.serviceType || '',
                    equipmentCount: detectedContract.equipmentCount != null && detectedContract.equipmentCount !== '' ? detectedContract.equipmentCount : '',
                    installationCost: detectedContract.installationCost != null && detectedContract.installationCost !== '' ? detectedContract.installationCost : '',
                    paymentMethod: detectedContract.paymentMethod || '',
                    serialNumber: modemSerial,
                    serialPhoto: technicianModemSerialPhoto,
                    modemPhoto: technicianModemSerialPhoto,
                    contractPhoto: technicianModemContractPhotos[0] || '',
                    contractPhotos: technicianModemContractPhotos.slice(),
                    contractDetected: Object.keys(detectedContract).length ? detectedContract : null,
                    needsAdminReview: true,
                    ip: modemIp,
                    observations: description,
                    installationPhotos: technicianInstallationPhotos.slice()
                }
            } : {})
        }
    };
    order.folio = getDetailFolio(order);
    if (order.technicianReport.residentialInstallation) {
        order.technicianReport.residentialInstallation.number = order.folio;
    }
    setCreatedAudit(order, isDetail ? 'agregó detalle completado en parada' : (isModem ? 'registró e instaló módem en Instalados' : 'registró nueva instalación normal'));
    if (!Array.isArray(state.workOrders)) state.workOrders = [];
    state.workOrders.push(order);
    if (!isModem && targetStop && !(targetStop.detailIds || []).includes(order.id)) {
        targetStop.detailIds = [...(targetStop.detailIds || []), order.id];
    }
    let saved = false;
    try {
        saved = (!isModem && targetStop) ? await saveDB() : (isDetail ? await saveDB() : await saveRecord('workOrders', order));
    } catch (saveErr) {
        console.warn('save error:', saveErr);
    }
    if (saved === false) {
        return;
    }
    CM('tech-installation-mo');
    technicianInstallationPhotos = [];
    technicianModemSerialPhoto = '';
    technicianModemContractPhotos = [];
    technicianModemContractDetected = null;
    technicianContractOcrPromise = null;
    window._currentTechnicianCompletionDetail = order;
    window._lastReportedDetail = order;
    if (!isModem) {
        renderPlan();
        const isTech = isTechnicianPlanView() || (typeof userHasRole === 'function' && userHasRole('tecnico'));
        const towerAntenna = (isTech && isDetail && typeof findAntennaForDetail === 'function') ? findAntennaForDetail(order, selectedStop) : null;
        let promptedTowerModal = false;
        if (towerAntenna) {
            const hasMat = typeof hasTowerMaterial === 'function' ? hasTowerMaterial(towerAntenna) : false;
            const promptedRecently = typeof wasTowerMaterialPromptedRecently === 'function' && wasTowerMaterialPromptedRecently(towerAntenna.id);
            if (!hasMat) {
                if (typeof openTowerMaterialModal === 'function') {
                    openTowerMaterialModal(towerAntenna.id, {
                        completionDetail: order,
                        fromCompletion: true,
                        mandatory: true,
                        detailTitle: order.title || order.clientName || 'Trabajo en torre'
                    });
                    promptedTowerModal = true;
                }
            } else if (!promptedRecently) {
                if (typeof openTowerMaterialModal === 'function') {
                    openTowerMaterialModal(towerAntenna.id, {
                        completionDetail: order,
                        fromCompletion: true,
                        mandatory: false,
                        canContinue: true,
                        detailTitle: order.title || order.clientName || 'Trabajo en torre'
                    });
                    promptedTowerModal = true;
                }
            }
        }
        if (!promptedTowerModal) {
            openTechnicianCompletionSummary(order);
        }
    } else {
        try { renderPlan(); } catch (_) {}
        openTechnicianInstallationSummary(order);
    }
}

function openTechnicianInstallationSummary(orderOrId) {
    let order = typeof orderOrId === 'string'
        ? (state.workOrders || []).find(w => w.id === orderOrId)
        : orderOrId;
    if (!order) order = window._currentTechnicianCompletionDetail || window._lastReportedDetail;
    if (!order) return;
    window._currentTechnicianCompletionDetail = order;
    window._lastReportedDetail = order;
    if (typeof prepareTechnicianSummaryFile === 'function') {
        setTimeout(() => { prepareTechnicianSummaryFile(order).catch(() => {}); }, 0);
    }
    const report = order.technicianReport || {};
    const res = report.residentialInstallation || {};
    const photos = getAdminTechReportPhotos(report);
    let modal = document.getElementById('tech-installation-summary-mo');
    if (!modal) {
        document.body.insertAdjacentHTML('beforeend', '<div class="mo tech-completion-summary-mo" id="tech-installation-summary-mo"><div class="tech-completion-summary-card" id="tech-installation-summary-card"></div></div>');
        modal = document.getElementById('tech-installation-summary-mo');
    }
    const card = document.getElementById('tech-installation-summary-card');
    card.innerHTML = `<div class="tech-summary-report-head"><span class="tech-summary-report-check">✓</span><div><small>REGISTRADA EN INSTALADOS</small><h2>Instalación de módem completada</h2></div></div>
        <div class="tech-install-summary-folio"><small>Folio de orden</small><strong>${escapeHtml(getDetailFolio(order))}</strong></div>
        <div class="tech-summary-report-grid"><div><small>Técnico</small><strong>${escapeHtml(report.completedByName || 'Técnico')}</strong></div><div><small>Fecha y hora</small><strong>${escapeHtml(new Date(order.completedAt || order.createdAt).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short'}))}</strong></div><div><small>Cliente</small><strong>${escapeHtml(order.clientName || 'Sin nombre')}</strong></div><div><small>Teléfono</small><strong>${escapeHtml(order.clientPhone || 'Sin teléfono')}</strong></div><div><small>Pueblo</small><strong>${escapeHtml(order.town || 'Sin pueblo')}</strong></div><div><small>Ubicación</small><strong>${escapeHtml(order.detailLocation || 'Sin ubicación')}</strong></div>${res.serialNumber ? `<div><small>Serie módem</small><strong>${escapeHtml(res.serialNumber)}</strong></div>` : ''}${res.ip ? `<div><small>IP</small><strong>${escapeHtml(res.ip)}</strong></div>` : ''}</div>
        <div class="tech-summary-report-detail"><small>Equipo o notas</small><strong>${escapeHtml(report.solution || 'Sin observaciones adicionales')}</strong></div>
        ${photos.length ? `<div class="tech-summary-report-photos">${photos.slice(0,4).map((photo,index) => `<img src="${escapeAttr(photo)}" alt="Evidencia ${index + 1}">`).join('')}</div>` : ''}
        <div class="tech-summary-report-footer"><span>Listo, registrado únicamente en la tabla de Instalados.</span><div><button type="button" class="btn bgh" onclick="copyTechnicianOrderNumber('${escapeAttr(order.id)}')">Copiar folio</button><button type="button" class="btn tech-whatsapp-share" onclick="shareTechnicianCompletion('${escapeAttr(order.id)}')">Enviar por WhatsApp (Foto)</button><button type="button" class="btn bgh" onclick="CM('tech-installation-summary-mo')">Cerrar</button></div></div>`;
    OM('tech-installation-summary-mo');
}

function escapeHtml(value) {
    const clean = typeof repairDisplayText === 'function' ? repairDisplayText(value) : String(value ?? '');
    return clean.replace(/[&<>"']/g, ch => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[ch]));
}

function escapeAttr(value) {
    return escapeHtml(value).replace(/`/g, '&#96;');
}

function renderDetailLocation(value) {
    const loc = getLocationDisplay(value || '');
    if (loc.url || loc.hasLocation) {
        return `<div class="tech-detail-location-badge has-gps"><svg class="tech-gps-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/><circle cx="12" cy="10" r="3"/></svg><strong>Con ubicación GPS:</strong> <a class="order-location-link" href="${escapeAttr(loc.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Abrir Maps</a><span class="order-location-muted">${escapeHtml(loc.label)}</span></div>`;
    }
    return `<div class="tech-detail-location-badge no-gps"><svg class="tech-gps-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/><circle cx="12" cy="10" r="3"/><line x1="2" y1="2" x2="22" y2="22"/></svg><span class="order-location-muted no-location">${escapeHtml(loc.label || 'Sin ubicación registrada')}</span></div>`;
}

function openEditStopModal(techId, day, stopId) {
    const stop = getPlanStopsRef(techId, day).find(s => s.id === stopId && !s.deletedAt);
    if (!stop) return;

    const currentPlan = techId === SHARED_PLAN_ID ? getSelectedGeneralPlan() : null;
    editingStopContext = {
        originalTechId: techId,
        originalDay: day,
        originalPlanId: currentPlan?.id || '',
        stopId
    };
    document.getElementById('edit-stop-sub').textContent = currentPlan
        ? `${currentPlan.name} · ${dayLabel(day)}`
        : `${getSelectedTechLabel(techId)} · ${dayLabel(day)}`;
    document.getElementById('edit-stop-name').value = stop.name || '';
    document.getElementById('edit-stop-notes').value = stop.notes || '';
    const editMaterial = document.getElementById('edit-stop-material');
    if (editMaterial) editMaterial.value = stop.materialPlanned || '';
    document.getElementById('edit-stop-day').value = day;
    document.getElementById('new-detail-title').value = '';
    const newClient = document.getElementById('new-detail-client');
    if (newClient) newClient.value = '';
    const newPhone = document.getElementById('new-detail-phone');
    if (newPhone) newPhone.value = '';
    const newMat = document.getElementById('new-detail-material');
    if (newMat) newMat.value = '';

    const techSelect = document.getElementById('edit-stop-tech');
    if (techSelect) {
        if (techId === SHARED_PLAN_ID && currentPlan) {
            const plans = getGeneralPlans().filter(p => !p.deletedAt);
            techSelect.innerHTML = plans.map(p => {
                const crew = getGeneralPlanAssignedTechs(p).map(t => t.nombre || t.usuario).filter(Boolean).join(', ');
                return `<option value="gp:${escapeAttr(p.id)}">${escapeHtml(p.name || 'Plan general')}${crew ? ` (${escapeHtml(crew)})` : ''}</option>`;
            }).join('');
            techSelect.value = `gp:${currentPlan.id}`;
        } else {
            const techOptions = [`<option value="${SHARED_PLAN_ID}">Plan general compartido</option>`]
                .concat((state.technicians || []).filter(t => !t.deletedAt).map(t => `<option value="${t.id}">${escapeHtml(t.nombre)}</option>`));
            techSelect.innerHTML = techOptions.join('');
            techSelect.value = techId;
        }
    }

    renderEditableDetails(stop);
    OM('plan-edit-mo');
}

function getSelectedTechLabel(techId) {
    if (techId === SHARED_PLAN_ID) return 'Plan general compartido';
    return (state.technicians || []).find(t => t.id === techId && !t.deletedAt)?.nombre || 'Tecnico';
}

function renderEditableDetails(stop) {
    const box = document.getElementById('edit-stop-details');
    const details = getStopDetails(stop);
    if (!details.length) {
        box.innerHTML = '<div class="plan-empty">Esta parada no tiene detalles ligados. Puedes agregar uno nuevo abajo.</div>';
        return;
    }

    box.innerHTML = details.map(detail => `
        <div class="linked-detail" data-detail-id="${detail.id}">
            <div class="linked-detail-head">
                <span class="linked-detail-priority" style="color:${pc(detail.priority)}">${pl(detail.priority)}</span>
                <div class="linked-detail-actions">
                    <span class="badge ${detail.status === 'completada' ? 'bg2' : 'bty'}">${detail.status === 'completada' ? 'Hecho' : 'Pendiente'}</span>
                    ${detail.status === 'completada' ? '' : `<button class="btn bsm bg2" onclick="toggleLinkedDetailStatus('${detail.id}')">Hecho</button>`}
                    <button class="btn bsm br" onclick="removeLinkedDetail('${detail.id}')">Eliminar detalle</button>
                </div>
            </div>
            ${renderAdminTechReport(detail)}
            <div class="linked-detail-grid">
                <div class="linked-detail-field">
                    <label>Cliente</label>
                    <input class="edit-detail-client" value="${escapeHtml(detail.clientName || '')}" placeholder="Nombre del cliente">
                </div>
                <div class="linked-detail-field">
                    <label>Titulo</label>
                    <textarea rows="3" class="edit-detail-title">${escapeHtml(detail.title || '')}</textarea>
                </div>
                <div class="linked-detail-field">
                    <label>Descripcion</label>
                    <textarea rows="3" class="edit-detail-desc">${escapeHtml(detail.desc || '')}</textarea>
                </div>
                <div class="linked-detail-field">
                    <label>Ubicacion del detalle (opcional)</label>
                    <input class="edit-detail-location mono" value="${escapeHtml(detail.detailLocation || '')}" placeholder="18.09563, -99.19604">
                </div>
            </div>
        </div>
    `).join('');
}

function removeLinkedDetail(detailId) {
    const stop = getEditingStop();
    if (!stop) return;
    stop.detailIds = (stop.detailIds || []).filter(id => id !== detailId);
    const detail = (state.workOrders || []).find(w => w.id === detailId && !w.deletedAt);
    if (detail) {
        detail.deletedAt = new Date().toISOString();
        detail.status = 'eliminada';
    }
    syncStopCompletion(stop);
    renderEditableDetails(stop);
}

function toggleLinkedDetailStatus(detailId) {
    const detail = (state.workOrders || []).find(w => w.id === detailId && !w.deletedAt);
    if (!detail) return;
    detail.status = detail.status === 'completada' ? 'pendiente' : 'completada';
    detail.completedAt = detail.status === 'completada' ? new Date().toISOString() : '';
    setUpdatedAudit(detail, detail.status === 'completada' ? 'marcó detalle hecho' : 'restableció detalle');
    const stop = getEditingStop();
    if (!stop) return;
    syncStopCompletion(stop);
    stop.updatedAt = new Date().toISOString();
    renderEditableDetails(stop);
}

async function togglePlanDetailStatus(detailId) {
    const detail = (state.workOrders || []).find(w => w.id === detailId && !w.deletedAt);
    if (!detail) return;
    if (detail.status !== 'completada' && userHasRole('administrador', 'admin', 'soporte', 'atencion_clientes')) {
        openAdminDetailCompletion(detail, async completion => {
            if (completion.withInformation) {
                detail.clientName = completion.clientName;
                detail.clientPhone = completion.clientPhone;
                detail.detailLocation = completion.detailLocation;
                detail.technicianReport = completion.technicianReport;
            }
            detail.status = 'completada';
            detail.completedAt = new Date().toISOString();
            setUpdatedAudit(detail, completion.withInformation ? 'completó detalle del plan con información' : 'marcó listo detalle del plan');
            getPlanMapStops().forEach(stop => {
                if ((stop.detailIds || []).includes(detailId) || (stop.equipmentId && stop.equipmentId === detail.equipmentId)) {
                    syncStopCompletion(stop);
                    stop.updatedAt = new Date().toISOString();
                }
            });
            const saved = await saveDB();
            if (!saved) {
                notify('No se pudo guardar en la nube. Intenta de nuevo.', 'err');
                return false;
            }
            renderPlan();
            notify(completion.withInformation ? 'Información guardada y detalle completado' : 'Detalle marcado como hecho');
            const towerAnt = typeof findAntennaForDetail === 'function' ? findAntennaForDetail(detail) : null;
            if (towerAnt) {
                notify('Detalle completado. Recuerda verificar o registrar el material de la torre.', 'ok', 6000);
            }
            return true;
        });
        return;
    }
    detail.status = detail.status === 'completada' ? 'pendiente' : 'completada';
    detail.completedAt = detail.status === 'completada' ? new Date().toISOString() : '';
    setUpdatedAudit(detail, detail.status === 'completada' ? 'marcó detalle hecho' : 'restableció detalle');
    getPlanMapStops().forEach(stop => {
        if ((stop.detailIds || []).includes(detailId) || (stop.equipmentId && stop.equipmentId === detail.equipmentId)) {
            syncStopCompletion(stop);
            stop.updatedAt = new Date().toISOString();
        }
    });
    const saved = await saveDB();
    if (!saved) {
        notify('No se pudo guardar en la nube. Intenta de nuevo.', 'err');
        return;
    }
    renderPlan();
    notify(detail.status === 'completada' ? 'Detalle marcado como hecho' : 'Detalle restablecido');
    if (detail.status === 'completada') {
        const towerAnt = typeof findAntennaForDetail === 'function' ? findAntennaForDetail(detail) : null;
        if (towerAnt) {
            notify('Detalle completado. Recuerda verificar o registrar el material de la torre.', 'ok', 6000);
        }
    }
}

async function deletePlanDetailFromStop(stopId, day, detailId) {
    const detail = (state.workOrders || []).find(w => w.id === detailId && !w.deletedAt);
    if (!detail) return;
    const confirmed = await askConfirmation({ title:'Eliminar detalle', message:'Este detalle se quitará de la parada.', confirmText:'Eliminar', cancelText:'Cancelar', tone:'danger' });
    if (!confirmed) return;
    detail.deletedAt = new Date().toISOString();
    detail.status = 'eliminada';
    const stop = getPlanStopsRef(selectedTechId, day).find(item => item.id === stopId && !item.deletedAt);
    if (stop) {
        stop.detailIds = (stop.detailIds || []).filter(id => id !== detailId);
        syncStopCompletion(stop);
    }
    await saveDB();
    renderPlan();
    notify('Detalle eliminado');
}

function syncStopCompletion(stop) {
    if (!stop) return;
    const progress = getStopProgress(stop);
    stop.siteStatus = progress.complete ? 'hecho' : (stop.startedAt ? 'en_proceso' : 'pendiente');
    if (!progress.complete) {
        delete stop.adminReleasedAt;
        delete stop.adminReleasedBy;
    }
}

async function toggleStopCompletion(techId, day, stopId) {
    const stop = getPlanStopsRef(techId, day).find(item => item.id === stopId && !item.deletedAt);
    if (!stop) return;

    const markDone = !getStopProgress(stop).complete;
    stop.siteStatus = markDone ? 'hecho' : 'pendiente';
    stop.updatedAt = new Date().toISOString();
    if (!markDone) {
        delete stop.adminReleasedAt;
        delete stop.adminReleasedBy;
    }
    getStopDetails(stop).forEach(detail => {
        detail.status = markDone ? 'completada' : 'pendiente';
        detail.completedAt = markDone ? new Date().toISOString() : '';
        setUpdatedAudit(detail, markDone ? 'marcó detalle hecho' : 'restableció detalle');
    });
    const saved = await saveDB();
    if (!saved) {
        notify('No se pudo guardar en la nube. Intenta de nuevo.', 'err');
        return;
    }
    renderPlan();
    notify(markDone ? 'Sitio marcado como hecho' : 'Sitio marcado como pendiente');
}

async function releaseStopFromAdmin(techId, day, stopId) {
    const stop = getPlanStopsRef(techId, day).find(item => item.id === stopId && !item.deletedAt);
    if (!stop) return;
    const progress = getStopProgress(stop);
    if (!progress.complete) {
        notify('Primero marca listos todos los detalles', 'err');
        return;
    }
    stop.adminReleasedAt = new Date().toISOString();
    stop.adminReleasedBy = 'admin';
    stop.siteStatus = 'hecho';
    stop.updatedAt = new Date().toISOString();
    setDeletedAudit(stop, 'dio salida y retiro parada del plan');
    expandedResolvedStops.delete(stop.id);
    const saved = await saveDB();
    if (!saved) {
        notify('No se pudo guardar en la nube. Intenta de nuevo.', 'err');
        return;
    }
    renderPlan();
    notify('Salida dada. La parada salio del plan y su historial quedo guardado.');
}

function getEditingStop() {
    if (!editingStopContext) return null;
    return getPlanStopsRef(editingStopContext.originalTechId, editingStopContext.originalDay)
        .find(s => s.id === editingStopContext.stopId && !s.deletedAt) || null;
}

async function saveStopEdits() {
    const stop = getEditingStop();
    if (!stop || !editingStopContext) return;
    const locationInputs = Array.from(document.querySelectorAll('#edit-stop-details .edit-detail-location'));
    const invalidLocation = locationInputs.find(input => {
        const raw = input.value.trim();
        return raw && !parseOptionalLocation(raw).valid;
    });
    const newLocationInput = document.getElementById('new-detail-location');
    const newLocationInvalid = newLocationInput?.value.trim() && !parseOptionalLocation(newLocationInput.value).valid;
    if (invalidLocation || newLocationInvalid) {
        const input = invalidLocation || newLocationInput;
        input?.focus();
        notify('Ubicacion invalida. Usa: 17.273400 -98.788000', 'err');
        return;
    }

    stop.name = document.getElementById('edit-stop-name').value.trim() || stop.name;
    stop.notes = document.getElementById('edit-stop-notes').value.trim();
    stop.materialPlanned = document.getElementById('edit-stop-material')?.value.trim() || '';
    stop.updatedAt = new Date().toISOString();

    document.querySelectorAll('#edit-stop-details .linked-detail').forEach(node => {
        const detailId = node.getAttribute('data-detail-id');
        const detail = (state.workOrders || []).find(w => w.id === detailId && !w.deletedAt);
        if (!detail) return;
        detail.clientName = node.querySelector('.edit-detail-client')?.value.trim() || '';
        detail.title = node.querySelector('.edit-detail-title').value.trim() || detail.title;
        detail.desc = node.querySelector('.edit-detail-desc').value.trim();
        const detailLocation = parseOptionalLocation(node.querySelector('.edit-detail-location')?.value);
        detail.detailLocation = detailLocation.location;
        detail.lat = detailLocation.lat;
        detail.lng = detailLocation.lng;
    });

    const newTitle = document.getElementById('new-detail-title').value.trim();
    if (newTitle) {
        const detailLocation = parseOptionalLocation(document.getElementById('new-detail-location')?.value);
        const detailId = createWorkOrderForStop({
            title: newTitle,
            clientName: document.getElementById('new-detail-client')?.value.trim() || '',
            clientPhone: document.getElementById('new-detail-phone')?.value.trim() || '',
            equipmentId: stop.equipmentId || '',
            nodeId: stop.nodeId || '',
            region: getStopRegion(stop),
            visitType: document.getElementById('new-detail-type').value,
            priority: document.getElementById('new-detail-priority').value,
            materialPlanned: document.getElementById('new-detail-material')?.value.trim() || stop.materialPlanned || '',
            locationName: stop.type === 'manual' ? stop.name : '',
            ...detailLocation
        });
        stop.detailIds = [...(stop.detailIds || []), detailId];
    }

    syncStopCompletion(stop);

    const rawTarget = document.getElementById('edit-stop-tech')?.value || editingStopContext.originalTechId;
    const targetDay = document.getElementById('edit-stop-day').value;
    setCreatedAudit(stop, 'agregó parada al plan');

    if (String(rawTarget).startsWith('gp:')) {
        const targetPlanId = String(rawTarget).slice(3);
        const sourcePlanId = editingStopContext.originalPlanId || getSelectedGeneralPlan()?.id || '';
        if (targetPlanId && targetPlanId !== sourcePlanId) {
            const plans = getGeneralPlans();
            const sourcePlan = plans.find(p => String(p.id) === String(sourcePlanId));
            const targetPlan = plans.find(p => String(p.id) === String(targetPlanId) && !p.deletedAt);
            if (sourcePlan && targetPlan && Array.isArray(sourcePlan.stops) && Array.isArray(targetPlan.stops)) {
                sourcePlan.stops = sourcePlan.stops.filter(s => String(s.id) !== String(stop.id));
                targetPlan.stops.push(stop);
                const nowIso = new Date().toISOString();
                sourcePlan.updatedAt = nowIso;
                targetPlan.updatedAt = nowIso;
                selectedGeneralPlanId = targetPlan.id;
                editingStopContext.originalPlanId = targetPlan.id;
            }
        }
    } else {
        const targetTechId = rawTarget;
        ensureTechPlan(targetTechId);
        if (targetTechId !== editingStopContext.originalTechId || targetDay !== editingStopContext.originalDay) {
            const movedStop = { ...stop };
            delete movedStop.deletedAt;
            stop.deletedAt = new Date().toISOString();

            if (targetTechId === SHARED_PLAN_ID && targetDay === 'general') {
                getPlanStopsRef(SHARED_PLAN_ID, 'general').push(movedStop);
            } else {
                getPlanStopsRef(targetTechId, targetDay).push(movedStop);
            }
            editingStopContext.originalTechId = targetTechId;
            editingStopContext.originalDay = targetDay;
            selectedTechId = targetTechId;
            selectedDay = targetDay;
            document.getElementById('plan-tech').value = targetTechId;
            document.getElementById('plan-day').value = targetDay;
        }
    }

    if (typeof savePlanificarOfflineSnapshot === 'function') savePlanificarOfflineSnapshot();
    const saved = await saveDB();
    if (saved === false) {
        notify('No se pudo guardar los cambios en la nube.', 'err');
        return;
    }
    if (typeof savePlanificarOfflineSnapshot === 'function') savePlanificarOfflineSnapshot();
    renderPlan();
    CM('plan-edit-mo');
    editingStopContext = null;
    notify('Parada actualizada');
}

function getPlanTechRouteLink() {
    return new URL('planificar.html', location.href).href;
}

function openPlanTechQR() {
    currentPlanTechRouteLink = getPlanTechRouteLink();
    if (!currentPlanTechRouteLink) {
        notify('El QR solo se genera desde tu dominio publicado, no desde archivo local', 'err');
        return;
    }
    const tech = getSelectedTech();
    const assigned = selectedTechId === SHARED_PLAN_ID ? getGeneralPlanAssignedTech() : null;
    const label = selectedTechId === SHARED_PLAN_ID
        ? (assigned ? `Plan general asignado a ${assigned.nombre}` : 'Plan general compartido')
        : (tech?.nombre || 'Tecnico');
    const sub = document.getElementById('plan-tech-qr-sub');
    const input = document.getElementById('plan-tech-route-link');
    const img = document.getElementById('plan-tech-qr-img');
    if (sub) sub.textContent = label;
    if (input) input.value = currentPlanTechRouteLink;
    if (img) img.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(currentPlanTechRouteLink)}`;
    OM('plan-tech-qr-mo');
}

function openPlanTechRouteLink() {
    if (currentPlanTechRouteLink) window.open(currentPlanTechRouteLink, '_blank');
}

function copyPlanTechRouteLink() {
    const input = document.getElementById('plan-tech-route-link');
    if (!input) return;
    input.select();
    document.execCommand('copy');
    notify('Link copiado');
}

if (typeof window !== 'undefined') {
    window.scrollWeekBoard = scrollWeekBoard;
    window.setupWeekBoardWheelScroll = setupWeekBoardWheelScroll;
    window.togglePlanNativeFullscreen = togglePlanNativeFullscreen;
    window.openRegisterStopAsNodeModal = openRegisterStopAsNodeModal;
    window.saveNewNodeFromStop = saveNewNodeFromStop;
    window.deleteStop = deleteStop;
    window.buildTechnicianWhatsAppMessage = buildTechnicianWhatsAppMessage;
    window.shareTechnicianCompletion = shareTechnicianCompletion;
    window.copyTechnicianOrderNumber = copyTechnicianOrderNumber;
    window.openTechnicianCompletionSummary = openTechnicianCompletionSummary;
    window.openTechnicianInstallationSummary = openTechnicianInstallationSummary;
    window.findTechnicianCompletionDetail = findTechnicianCompletionDetail;
}

function renderDetailLocation(value) {
    const loc = typeof getLocationDisplay === 'function' ? getLocationDisplay(value || '') : (typeof getDetailLocationInfo === 'function' ? getDetailLocationInfo(value || '') : { url: '', hasLocation: false, label: value || '' });
    if (loc.url || loc.hasLocation) {
        return `<div class="tech-detail-location-badge has-gps"><svg class="tech-gps-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/><circle cx="12" cy="10" r="3"/></svg><strong>Con ubicación GPS:</strong> <a class="order-location-link" href="${escapeAttr(loc.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Abrir Maps</a><span class="order-location-muted">${escapeHtml(loc.label)}</span></div>`;
    }
    return `<div class="tech-detail-location-badge no-gps"><svg class="tech-gps-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/><circle cx="12" cy="10" r="3"/><line x1="2" y1="2" x2="22" y2="22"/></svg><span class="order-location-muted no-location">${escapeHtml(loc.label || 'Sin ubicación registrada')}</span></div>`;
}

function refreshTechnicianDayMap() {
    if (technicianDayMap) {
        technicianDayMap.remove();
        technicianDayMap = null;
    }
    renderTechnicianDayMap();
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

function renderTechLocationsSheet() {
    const sheet = document.getElementById('tech-locations-sheet');
    if (!sheet) return;
    const date = selectedCalendarDate || (typeof localDateKey === 'function' ? localDateKey() : new Date().toISOString().slice(0, 10));
    const stops = getPlanMapStops().filter(s => !s.deletedAt && (s.scheduledDate === date || (!s.scheduledDate && date === localDateKey())));
    if (!stops.length) {
        sheet.innerHTML = '<p style="color:#64748b;font-size:12px;margin:0;">No hay paradas programadas para hoy.</p>';
        return;
    }
    sheet.innerHTML = `<div style="font-size:12px;font-weight:700;color:#0f172a;margin-bottom:8px;">Paradas de la ruta (${stops.length})</div>` +
        stops.map((s, idx) => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid #e2e8f0;font-size:12px;">
                <span><b>${idx + 1}.</b> ${escapeHtml(s.name || 'Parada')}</span>
                <span style="color:#64748b;font-size:11px;">${(s.detailIds || []).length} detalles</span>
            </div>
        `).join('');
}

if (typeof window !== 'undefined') {
    window.scrollWeekBoard = scrollWeekBoard;
    window.setupWeekBoardWheelScroll = setupWeekBoardWheelScroll;
    window.togglePlanNativeFullscreen = togglePlanNativeFullscreen;
    window.openRegisterStopAsNodeModal = openRegisterStopAsNodeModal;
    window.saveNewNodeFromStop = saveNewNodeFromStop;
    window.deleteStop = deleteStop;
    window.buildTechnicianWhatsAppMessage = buildTechnicianWhatsAppMessage;
    window.shareTechnicianCompletion = shareTechnicianCompletion;
    window.copyTechnicianOrderNumber = copyTechnicianOrderNumber;
    window.openTechnicianCompletionSummary = openTechnicianCompletionSummary;
    window.openTechnicianInstallationSummary = openTechnicianInstallationSummary;
    window.findTechnicianCompletionDetail = findTechnicianCompletionDetail;
    window.prepareTechnicianSummaryFile = prepareTechnicianSummaryFile;
    window.getTechnicianSummaryCacheKey = getTechnicianSummaryCacheKey;
    window.getTechnicianSummaryMode = getTechnicianSummaryMode;
    window.setTechnicianAddNoPhone = setTechnicianAddNoPhone;
    window.useCurrentTechnicianCoordinatesForAdd = useCurrentTechnicianCoordinatesForAdd;
    window.useCurrentTechnicianCoordinatesForEditor = useCurrentTechnicianCoordinatesForEditor;
    window.openTechnicianAddModal = openTechnicianAddModal;
    window.openTechnicianAddDetailModal = openTechnicianAddDetailModal;
    window.closeTechnicianAddModal = closeTechnicianAddModal;
    window.saveTechnicianAddDetail = saveTechnicianAddDetail;
    window.refreshTechnicianDayMap = refreshTechnicianDayMap;
    window.toggleTechLocationsSheet = toggleTechLocationsSheet;
    window.renderTechLocationsSheet = renderTechLocationsSheet;
    window.printDesktopDayRoute = printDesktopDayRoute;
    window.copyDesktopDayRouteWhatsApp = copyDesktopDayRouteWhatsApp;
}
