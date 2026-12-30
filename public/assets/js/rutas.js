    const WIFIMEX_ROUTE_REGEX = /wifi[\s_-]*mex/i;
    const WIFIMEX_ROUTE_FALLBACK = { lat: 17.5288335, lng: -99.4977258, name: 'WiFi-Mex' };

    function getWiFiMexRouteOrigin() {
      if (typeof findWiFiMexOrigin === 'function') {
        const found = findWiFiMexOrigin();
        if (found && Number.isFinite(Number(found.lat)) && Number.isFinite(Number(found.lng))) {
          return { lat: Number(found.lat), lng: Number(found.lng), name: found.name || 'WiFi-Mex' };
        }
      }
      const eqList = Array.isArray(state?.equipment) ? state.equipment : [];
      const wmEq = eqList.find(e => e && !e.deletedAt && (e.id === 'eqmr9qmpr81rc' || WIFIMEX_ROUTE_REGEX.test(String(e.name || ''))));
      if (wmEq && Number.isFinite(Number(wmEq.lat)) && Number.isFinite(Number(wmEq.lng))) {
        return { lat: Number(wmEq.lat), lng: Number(wmEq.lng), name: wmEq.name || 'WiFi-Mex' };
      }
      const nodeList = Array.isArray(state?.nodes) ? state.nodes : [];
      const wmNode = nodeList.find(n => n && !n.deletedAt && WIFIMEX_ROUTE_REGEX.test(String(n.town || n.name || '')));
      if (wmNode && Number.isFinite(Number(wmNode.lat)) && Number.isFinite(Number(wmNode.lng))) {
        return { lat: Number(wmNode.lat), lng: Number(wmNode.lng), name: wmNode.town || wmNode.name || 'WiFi-Mex' };
      }
      return { ...WIFIMEX_ROUTE_FALLBACK };
    }

    function ensureRouteCoordsStartAtWiFiMex(coords) {
      const list = Array.isArray(coords) ? coords.slice() : [];
      const origin = getWiFiMexRouteOrigin();
      if (!list.length) return [origin];
      const firstName = String(list[0]?.name || '').trim();
      if (WIFIMEX_ROUTE_REGEX.test(firstName)) {
        list[0] = { ...list[0], name: list[0].name || origin.name, lat: Number.isFinite(Number(list[0].lat)) ? Number(list[0].lat) : origin.lat, lng: Number.isFinite(Number(list[0].lng)) ? Number(list[0].lng) : origin.lng };
        return list;
      }
      if (/palmar/i.test(firstName)) {
        list[0] = origin;
        return list;
      }
      list.unshift(origin);
      return list;
    }

    let routeCurrentPage=1;
    const routePageSize=20;
    let routeLoadSequence=0;
    function routeRemoteParams(){return {windowed:'1',offset:(routeCurrentPage-1)*routePageSize,limit:routePageSize,q:document.getElementById('rrs')?.value.trim()||''};}
    const previousRouteDataPartParams=window.netopsGetDataPartParams;
    window.netopsGetDataPartParams=part=>part==='routes'?routeRemoteParams():previousRouteDataPartParams?.(part);
    async function loadRoutePage(){const sequence=++routeLoadSequence;try{const params=routeRemoteParams();const data=await fetchDataPage('routes',params);if(sequence!==routeLoadSequence)return;const total=Number(data.total)||0;if(total>0&&Number(params.offset)>=total){routeCurrentPage=Math.max(1,Math.ceil(total/routePageSize));return loadRoutePage();}state.routes=Array.isArray(data.routes)?data.routes:[];if(typeof _previousStateSaved!=='undefined'&&_previousStateSaved)_previousStateSaved.routes=cloneData(state.routes);window.netopsPageMeta=window.netopsPageMeta||{};window.netopsPageMeta.routes={total,offset:Number(params.offset)||0,limit:routePageSize};renderRutas();}catch(error){notify(describeSyncError(error),'err');}}
    function resetRoutePagination(){routeCurrentPage=1;void loadRoutePage();}
    function changeRoutePage(page){const next=Number(page);if(!Number.isFinite(next)||next<1)return;routeCurrentPage=next;void loadRoutePage();}

    async function initRutasPage() {
      if (!checkAuth()) return;
      
      initCommon();
      await loadDB({ showOverlay: false, preferCache: true });
      applyRoutesPermissions();
      renderRutas();
      renderRutaSelect();   // Si usas selector en mapa
    }

    function canEditRoutes() {
      return userHasRole('administrador', 'admin');
    }

    function applyRoutesPermissions() {
      const readOnly = !canEditRoutes();
      document.body.classList.toggle('routes-readonly', readOnly);
      document.querySelectorAll('[data-routes-edit]').forEach(el => {
        el.style.display = readOnly ? 'none' : '';
      });
      const hint = document.getElementById('routes-mode-hint');
      if (hint) hint.textContent = readOnly
        ? 'Vista de consulta: puedes ver las rutas, pero no editarlas ni agregar nuevas.'
        : 'Tus rutas se guardan de forma local en tu navegador y se sincronizan con la nube.';
    }

    function renderRutas() {
      const search = document.getElementById('rrs').value.toLowerCase().trim();
      let list = state.routes || [];

      if (search) {
        list = list.filter(r => 
          r.n.toLowerCase().includes(search) ||
          (r.coords && r.coords.some(c => c.name && c.name.toLowerCase().includes(search)))
        );
      }

      const meta=window.netopsPageMeta?.routes||{};
      const total=Number.isFinite(Number(meta.total))?Number(meta.total):list.length;
      document.getElementById('rr-count').textContent = `${total} Rutas Guardadas`;

      const html = list.map(r => {
        const displayCoords = ensureRouteCoordsStartAtWiFiMex(r.coords);
        const pueblos = displayCoords.length 
          ? displayCoords.map(c => c.name || 'Punto').join(', ') 
          : 'Sin puntos';

        return `
          <div class="card">
            <div class="ch">
              <div class="ci" style="background:var(--accent-soft,rgba(9,132,227,0.1));color:var(--accent,#0b6ef3)"><svg class="ui-svg-icon" viewBox="0 0 24 24"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7"/></svg></div>
              <div style="flex:1;min-width:0;">
                <div class="ct2" style="font-size:14px">${escapeHtml(r.n)}</div>
              </div>
            </div>
            <div class="cs" style="margin-top:6px; line-height:1.45">${escapeHtml(pueblos)}</div>
            <div style="display:flex; gap:6px; margin-top:12px">
              <button class="btn bsm bc" onclick="irARuta('${escapeHtml(r.id)}')"><svg class="ui-svg-icon" viewBox="0 0 24 24"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/></svg> Ver en Mapa</button>
              <button class="btn bsm br" onclick="delRuta('${escapeHtml(r.id)}')"><svg class="ui-svg-icon" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg> Eliminar</button>
            </div>
          </div>`;
      }).join('');

      document.getElementById('rr-grid').innerHTML = html || (typeof renderEmptyState === 'function'
        ? renderEmptyState({ title: 'No hay rutas guardadas todavía', message: 'Sube un archivo CSV o crea una ruta manual para usarla en campo.', actionLabel: '+ Crear ruta manual', actionOnclick: 'abrirModalRuta()' })
        : `<div class="netops-empty-state"><strong>No hay rutas guardadas todavía</strong><p>Sube un CSV o crea una ruta manual.</p></div>`);
      const totalPages=Math.max(1,Math.ceil(total/routePageSize));
      const offset=Number(meta.offset)||0;
      document.getElementById('rr-grid').insertAdjacentHTML('beforeend',`<footer class="inventory-pagination"><button onclick="changeRoutePage(${routeCurrentPage-1})" ${routeCurrentPage===1?'disabled':''}>&lsaquo;</button><span>${total?offset+1:0}-${Math.min(offset+list.length,total)} de ${total}</span><button onclick="changeRoutePage(${routeCurrentPage+1})" ${routeCurrentPage>=totalPages?'disabled':''}>&rsaquo;</button></footer>`);
    }

    // Crear ruta desde texto manual
    async function guardarRutaTexto() {
      if (!canEditRoutes()) {
        notify('Solo el administrador puede crear rutas.', 'err');
        return;
      }
      const nombre = document.getElementById('nr-nombre').value.trim();
      const texto = document.getElementById('nr-csv').value.trim();

      if (!nombre) {
        notify("Ingresa un nombre para la ruta", "err");
        return;
      }
      if (!texto) {
        notify("Ingresa los puntos de la ruta", "err");
        return;
      }

      const lines = texto.split('\n').map(l => l.trim()).filter(Boolean);
      let coords = [];

      lines.forEach(line => {
        const parts = line.split(',').map(p => p.trim());
        if (parts.length >= 3) {
          const lat = parseFloat(parts[parts.length-2]);
          const lng = parseFloat(parts[parts.length-1]);
          const name = parts.slice(0, parts.length-2).join(', ') || `Punto ${coords.length + 1}`;
          
          if (!isNaN(lat) && !isNaN(lng)) {
            coords.push({ lat, lng, name });
          }
        }
      });

      if (coords.length < 1) {
        notify("Se necesita al menos 1 punto válido además de WiFi-Mex", "err");
        return;
      }

      coords = ensureRouteCoordsStartAtWiFiMex(coords);

      const newRoute={
        id: gid('r'),
        n: nombre,
        coords: coords
      };state.routes.push(newRoute);

      await saveRecord('routes',newRoute);
      await loadRoutePage();
      CM('add-ruta-mo');
      notify(`Ruta "${nombre}" creada con ${coords.length} puntos ✓`);
    }

    function abrirModalRuta() {
      if (!canEditRoutes()) {
        notify('Solo el administrador puede crear rutas.', 'err');
        return;
      }
      document.getElementById('nr-nombre').value = '';
      document.getElementById('nr-csv').value = '';
      OM('add-ruta-mo');
    }

    // Renombrar en lote
    function abrirRenameRutas() {
      if (!canEditRoutes()) {
        notify('Solo el administrador puede renombrar rutas.', 'err');
        return;
      }
      document.getElementById('bulk-names').value = '';
      OM('rename-mo');
    }

    async function bulkRenameRoutes() {
      if (!canEditRoutes()) {
        notify('Solo el administrador puede renombrar rutas.', 'err');
        return;
      }
      const text = document.getElementById('bulk-names').value.trim();
      if (!text) {
        notify("Pega los nombres primero", "err");
        return;
      }

      const names = text.split('\n').map(l => l.trim()).filter(Boolean);

      // Ordenar rutas numéricamente
      state.routes.sort((a, b) => {
        const numA = parseInt(a.n.replace(/\D/g, '')) || 0;
        const numB = parseInt(b.n.replace(/\D/g, '')) || 0;
        return numA - numB;
      });

      let renamed = 0;
      state.routes.forEach((r, i) => {
        if (names[i]) {
          r.n = names[i];
          renamed++;
        }
      });

      for(const route of state.routes)await saveRecord('routes',route);
      await loadRoutePage();
      CM('rename-mo');
      notify(`${renamed} rutas renombradas correctamente ✓`);
    }

    async function delRuta(id) {
      if (!canEditRoutes()) {
        notify('Solo el administrador puede eliminar rutas.', 'err');
        return;
      }
      const confirmed = await askConfirmation({ title:'Eliminar ruta', message:'La ruta dejará de estar disponible.', confirmText:'Eliminar', cancelText:'Cancelar', tone:'danger' });
      if (!confirmed) return;
      await deleteCloudRecord('routes',id);
      await loadRoutePage();
      notify("Ruta eliminada");
    }

    function irARuta(id) {
      if (!id) return;
      try { localStorage.setItem('selectedRouteId', String(id)); } catch (_) {}
      window.location.href = `mapa.html?routeId=${encodeURIComponent(String(id))}`;
    }

    function renderRutaSelect(selectedId = '') {
      const routes = (Array.isArray(state?.routes) ? state.routes : []).filter(r => r && !r.deletedAt);
      const escape = typeof escapeHtml === 'function' ? escapeHtml : (v => String(v ?? ''));
      return '<option value="">Sin ruta seleccionada</option>' + routes
        .map(r => `<option value="${escape(r.id)}" ${String(r.id) === String(selectedId) ? 'selected' : ''}>${escape(r.n || r.name || r.id)} (${Array.isArray(r.coords) ? r.coords.length : 0} pts)</option>`)
        .join('');
    }
