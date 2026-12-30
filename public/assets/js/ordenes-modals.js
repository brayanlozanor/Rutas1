// ==================== MODALES, REPORTES, CHAT, RESIDENCIALES Y ESTADÍSTICAS ====================
let orderChatAttachedPhoto = '';
let selectedOrderRowId = '';

function selectOrderRow(orderId, event) {
  if (!orderId) return;
  selectedOrderRowId = String(orderId);
  const rows = document.querySelectorAll('#orders-table .order-table tbody tr[data-order-id]');
  rows.forEach(tr => {
    tr.classList.toggle('order-row-selected', tr.getAttribute('data-order-id') === selectedOrderRowId);
  });
}

function canRoleDeclareUnresolvable(order) {
  if (!order || order.detailKind !== 'network') return false;
  if (userHasRole('administrador', 'admin')) return true;
  const isSentToAttention = isNetworkSupportToAttention(order);
  // Solo quien recibe el reporte puede enviarlo como no realizable
  return isSentToAttention ? userHasRole('atencion_clientes') : userHasRole('soporte');
}

function canRoleConfirmUnresolvable(order) {
  if (!order || order.detailKind !== 'network') return false;
  if (userHasRole('administrador', 'admin')) return true;
  const isSentToAttention = isNetworkSupportToAttention(order);
  // Quien envió el reporte debe confirmar que no se puede realizar
  return isSentToAttention ? userHasRole('soporte') : userHasRole('atencion_clientes');
}

function isUserInCase(order, user) {
  if (!order || !user) return false;
  if (typeof userHasRole === 'function' && userHasRole('administrador', 'admin')) return true;

  const uid = String(user.id || '').trim().toLowerCase();
  const uname = String(user.username || '').trim().toLowerCase();
  const name = String(user.name || '').trim().toLowerCase();

  if (isOrderCreatorOrAssigner(order, user)) return true;
  if (isOrderAssignedToUser(order, user)) return true;

  const reviewId = String(order.reviewOpenedById || '').trim().toLowerCase();
  const reviewName = String(order.reviewOpenedByName || '').trim().toLowerCase();
  if (reviewId && (reviewId === uid || reviewId === uname)) return true;
  if (reviewName && (reviewName === name || reviewName === uname)) return true;

  const followUps = Array.isArray(order.followUps) ? order.followUps : [];
  const participated = followUps.some(f => {
    const fId = String(f.byId || f.byUserId || '').trim().toLowerCase();
    const fName = String(f.byName || '').trim().toLowerCase();
    return (fId && (fId === uid || fId === uname)) || (fName && (fName === name || fName === uname));
  });
  if (participated) return true;

  return false;
}

function getOrderClosureStatus(order) {
  const followUps = Array.isArray(order?.followUps) ? order.followUps : [];
  let lastResetIdx = -1;
  for (let i = followUps.length - 1; i >= 0; i--) {
    const act = String(followUps[i]?.action || '').toLowerCase();
    if (act === 'reopened' || act === 'reabierto' || act === 'devuelto_soporte') {
      lastResetIdx = i;
      break;
    }
  }
  const relevantFollowUps = lastResetIdx >= 0 ? followUps.slice(lastResetIdx + 1) : followUps;
  const isSentToAttention = isNetworkSupportToAttention(order);

  const supportConfirmed = relevantFollowUps.find(f =>
    f.action === 'closure_proposed_soporte' ||
    f.action === 'closure_confirmed_soporte' ||
    (!isSentToAttention && f.action === 'resuelto_soporte')
  );

  const attentionConfirmed = relevantFollowUps.find(f =>
    f.action === 'closure_proposed_atencion' ||
    f.action === 'closure_confirmed_atencion' ||
    f.action === 'confirmed_atencion' ||
    (isSentToAttention && f.action === 'resuelto_soporte')
  );

  return {
    supportConfirmed: !!supportConfirmed,
    supportBy: supportConfirmed?.byName || '',
    supportAt: supportConfirmed?.at || '',
    attentionConfirmed: !!attentionConfirmed,
    attentionBy: attentionConfirmed?.byName || '',
    attentionAt: attentionConfirmed?.at || '',
    bothConfirmed: (!!supportConfirmed && !!attentionConfirmed) || order?.status === 'completada'
  };
}

function getOrderPendingUserAction(order) {
  if (!order || (typeof getOrderDetailKind === 'function' ? getOrderDetailKind(order) : order.detailKind) !== 'network' || order.status === 'completada') {
    return { requiresMyAction: false, waitingOther: false, badge: '', kind: '' };
  }
  const isSoporte = userHasRole('soporte');
  const isAtencion = userHasRole('atencion_clientes');
  const isAdmin = userHasRole('administrador', 'admin');
  const isSentToAttention = isNetworkSupportToAttention(order);

  if (order.status === 'no_realizado') {
    if (canRoleConfirmUnresolvable(order)) {
      return { requiresMyAction: true, waitingOther: false, badge: 'Confirmar no realizable', kind: 'unresolvable' };
    }
    return {
      requiresMyAction: false,
      waitingOther: true,
      badge: isSentToAttention ? 'Espera a Soporte' : 'Espera a Atención',
      kind: 'unresolvable'
    };
  }

  const closureStatus = getOrderClosureStatus(order);
  const closurePending = order.status === 'resuelto_soporte' || (isSentToAttention ? closureStatus.attentionConfirmed : closureStatus.supportConfirmed);
  if (closurePending) {
    const myTurn = isSentToAttention ? (isSoporte || isAdmin) : (isAtencion || isAdmin);
    if (myTurn) {
      return { requiresMyAction: true, waitingOther: false, badge: 'Confirmar cierre', kind: 'closure' };
    }
    return {
      requiresMyAction: false,
      waitingOther: true,
      badge: isSentToAttention ? 'Espera a Soporte' : 'Espera a Atención',
      kind: 'closure'
    };
  }

  const physStatus = getPhysicalDerivationStatus(order);
  if (physStatus.pending) {
    const myTurn = physStatus.proposedBy === 'soporte' ? (isAtencion || isAdmin) : (isSoporte || isAdmin);
    if (myTurn) {
      return { requiresMyAction: true, waitingOther: false, badge: 'Confirmar a Físicos', kind: 'physical' };
    }
    return {
      requiresMyAction: false,
      waitingOther: true,
      badge: 'Propuesto a Físicos',
      kind: 'physical'
    };
  }

  return { requiresMyAction: false, waitingOther: false, badge: '', kind: '' };
}

function getOrderChatStatusBadgeHtml(order) {
  const isCompleted = order.status === 'completada';
  const closureStatus = getOrderClosureStatus(order);
  const physStatus = getPhysicalDerivationStatus(order);
  const sentPhysicalInfo = getOrderSentToPhysicalInfo(order);
  const sentPhysicalBadge = sentPhysicalInfo.sent ? renderSentToPhysicalBadge(order, { showTarget: true }) : '';
  const isSentToAttention = isNetworkSupportToAttention(order);

  if (isCompleted) {
    if (isConfirmedUnresolvableOrder(order)) {
      return `${sentPhysicalBadge}<span class="closure-badge unresolvable">No realizable (cerrado)</span>`;
    }
    return `${sentPhysicalBadge}<span class="closure-badge completed">${sentPhysicalInfo.sent ? 'Caso concluido' : 'Caso concluido por ambas partes'}</span>`;
  }
  if (order.status === 'no_realizado') {
    return `${sentPhysicalBadge}<span class="closure-badge waiting" style="background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;">No realizable · Espera a ${isSentToAttention ? 'Soporte' : 'Atención'}</span>`;
  }
  if (physStatus.pending) {
    const targetHint = physStatus.targetType === 'torre' ? ' (Torre)' : (physStatus.targetType === 'pueblo' ? ' (Pueblo)' : '');
    return `${sentPhysicalBadge}<span class="closure-badge waiting" style="background:#f5f3ff;color:#6d28d9;border:1px solid #ddd6fe;">Pase a Físicos${targetHint} propuesto · Espera acuerdo</span>`;
  }
  if (isSentToAttention) {
    if (closureStatus.attentionConfirmed || order.status === 'resuelto_soporte') {
      return `${sentPhysicalBadge}<span class="closure-badge waiting">Atención envió a concluir · Espera a Soporte</span>`;
    }
    return `${sentPhysicalBadge}<span class="closure-badge" style="background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd;">En proceso por Atención a clientes</span>`;
  }
  if (closureStatus.supportConfirmed || order.status === 'resuelto_soporte') {
    return `${sentPhysicalBadge}<span class="closure-badge waiting">Soporte propuso cierre · Espera a Atención</span>`;
  }
  return `${sentPhysicalBadge}<span class="closure-badge" style="background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd;">Conversación activa</span>`;
}

function renderOrderChatComposerInnerHtml(order) {
  const currentUser = getCurrentUser();
  const isInCase = isUserInCase(order, currentUser);
  const isCompleted = order.status === 'completada';
  const isSentToAttention = isNetworkSupportToAttention(order);

  if (isCompleted) {
    // REGLA: Mientras el detalle esté concluido no se puede seguir conversando hasta que se vuelva a abrir
    return `
      <div class="order-chat-closed-banner" style="display:flex;align-items:center;justify-content:center;gap:8px;padding:12px 16px;background:#f8fafc;border-radius:10px;color:#64748b;font-size:12px;font-weight:600;border:1px dashed #cbd5e1;text-align:center;">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        <span>${isConfirmedUnresolvableOrder(order) ? 'Caso cerrado como no realizable. La conversación está cerrada y no se pueden enviar más mensajes hasta que se reabra.' : 'Detalle concluido. La conversación está cerrada y no se pueden enviar más mensajes mientras el detalle esté cerrado. Debe reabrirse para continuar.'}</span>
      </div>
    `;
  }
  if (!isInCase) {
    const canRetake = typeof canUserRetakeNetworkOrder === 'function'
      ? canUserRetakeNetworkOrder(order, currentUser)
      : (!isCompleted && order.status !== 'no_realizado' && (isSentToAttention ? userHasRole('atencion_clientes') : userHasRole('soporte')));
    return `
      <div class="order-chat-restricted-banner">
        <span>Solo los involucrados en este caso pueden enviar mensajes.</span>
        ${canRetake ? `
          <button type="button" class="btn net-btn-retake" onclick="takeOverAndJoinChat('${order.id}')" style="min-height:30px;padding:3px 10px;font-size:11px;">
            Retomar caso para participar
          </button>
        ` : ''}
      </div>
    `;
  }
  return `
    <div class="order-chat-composer">
      <input type="file" id="order-chat-file" accept="image/*" style="display:none;" onchange="handleOrderChatFileSelect(event)">
      <button type="button" class="order-chat-attach-btn" onclick="document.getElementById('order-chat-file').click()" title="Adjuntar imagen o pegar con Ctrl+V">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
      </button>
      <input type="text" id="order-chat-input" class="order-chat-input" placeholder="Escribe un mensaje o pega una captura con Ctrl+V..." onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();sendOrderChatMessage('${order.id}');}">
      <button type="button" class="order-chat-send-btn" onclick="sendOrderChatMessage('${order.id}')">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
        Enviar
      </button>
    </div>
    <div id="order-chat-photo-preview" style="display:none;margin-top:8px;align-items:center;gap:8px;"></div>
  `;
}

function renderOrderChat(order, options = {}) {
  const statusBadgeHtml = getOrderChatStatusBadgeHtml(order);
  const messagesHtml = renderOrderChatMessagesHtml(order);
  const includeComposer = options.includeComposer !== false;
  const composerHtml = includeComposer ? renderOrderChatComposerInnerHtml(order) : '';

  return `
    <section class="order-chat-section">
      <div class="order-chat-head">
        <div class="order-chat-head-left">
          <span class="order-chat-icon">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          </span>
          <div>
            <strong style="font-size:13.5px;color:#0f172a;">Conversación y Seguimiento del Caso</strong>
            <p style="margin:0;font-size:11px;color:#64748b;">Mensajes directos entre los involucrados en esta orden</p>
          </div>
        </div>
        <div class="order-chat-status-pill">
          ${statusBadgeHtml}
        </div>
      </div>
      <div id="order-chat-messages" class="order-chat-messages">
        ${messagesHtml}
      </div>
      ${includeComposer ? `<div class="order-chat-composer-wrap">${composerHtml}</div>` : ''}
    </section>
  `;
}

function renderOrderChatMessagesHtml(order) {
  const currentUser = getCurrentUser();
  const uId = String(currentUser.id || '').toLowerCase();
  const uName = normalizeName(currentUser.name || currentUser.username || '');
  const followUps = Array.isArray(order.followUps) ? order.followUps : [];

  if (!followUps.length) {
    return `<div style="text-align:center;padding:24px 12px;color:#94a3b8;font-size:12px;">No hay mensajes registrados aún en este caso. Escribe el primer mensaje a continuación.</div>`;
  }

  const items = [];
  for (let idx = 0; idx < followUps.length; idx++) {
    const step = followUps[idx];
    const action = String(step.action || '').toLowerCase();
    const label = String(step.label || '').toLowerCase();
    const normLabel = label.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    // REGLA INSTITUCIONAL: Excluir estrictamente el "visto" y "atención no realizada" (solo notificación) del chat
    if (
      action === 'viewed' ||
      action === 'review_opened' ||
      action === 'review_deferred' ||
      action === 'review_exit_unconfirmed' ||
      action === 'atencion_no_realizada' ||
      normLabel.includes('visto') ||
      normLabel.includes('abierta para revision') ||
      label.includes('atención no realizada') ||
      normLabel.includes('atencion no realizada') ||
      normLabel.includes('no se atendera') ||
      normLabel.includes('salio sin confirmar') ||
      normLabel.includes('pospuso la revision')
    ) {
      continue;
    }

    // Evitar duplicar tarjetas si resuelto_soporte viene seguido inmediatamente por closure_proposed_* con la misma nota
    if (action === 'resuelto_soporte') {
      const nextStep = followUps[idx + 1];
      const nextAct = String(nextStep?.action || '').toLowerCase();
      if ((nextAct === 'closure_proposed_soporte' || nextAct === 'closure_proposed_atencion') && String(nextStep?.note || '').trim() === String(step.note || '').trim()) {
        continue;
      }
    }

    // Omitir espejos automáticos heredados cuando ya existe la tarjeta ancha de acción en el flujo
    if (action === 'chat_message' && (step.isAutoActionMirror || /^(\[Enviado a concluir|\[Conclusión registrada|\[Resolución técnica registrada|✓ \[Caso concluido formalmente\]|\[Observación de devolución)/.test(String(step.note || '').trim()))) {
      const prevAct = String(followUps[idx - 1]?.action || '').toLowerCase();
      if (prevAct && prevAct !== 'chat_message') {
        continue;
      }
    }

    const atStr = step.at ? new Date(step.at).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

    if (action === 'chat_message') {
      const isMine = (step.byId && String(step.byId).toLowerCase() === uId) ||
        (step.byUserId && String(step.byUserId).toLowerCase() === uId) ||
        (step.byName && normalizeName(step.byName) === uName);
      const role = step.byRole || (step.label ? step.label : 'Usuario');
      const authorChip = renderUserColorChip(step.byName || 'Usuario', step.byId || step.byUserId);
      const photos = Array.isArray(step.photos) ? step.photos : (step.photo ? [step.photo] : []);

      items.push(`
        <div class="chat-bubble ${isMine ? 'mine' : 'theirs'}">
          <div class="chat-bubble-author">
            ${authorChip}
            <span class="chat-bubble-role-badge">${orderEscape(role)}</span>
          </div>
          ${step.note ? `<div class="chat-bubble-text">${orderEscape(step.note)}</div>` : ''}
          ${photos.length ? `
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
              ${photos.map((ph) => `
                <img src="${orderEscape(ph)}" class="chat-bubble-photo-thumb" onclick="openEvidenceGallery(['${orderEscape(ph)}'], 0)" alt="Evidencia adjunta" title="Clic para ampliar imagen">
              `).join('')}
            </div>
          ` : ''}
          <div class="chat-bubble-time">${orderEscape(atStr)}</div>
        </div>
      `);
    } else if (action === 'reabierto' || action === 'reopened') {
      items.push(`
        <div class="chat-system-divider">
          <span class="chat-divider-pill">Caso reabierto por ${orderEscape(step.byName || 'Usuario')} (${orderEscape(atStr)}) · Historial previo conservado</span>
        </div>
      `);
    } else {
      // Cuadros de acción anchos con paleta de colores distintiva por cada tipo de acción
      let systemClass = 'system-created';
      let icon = '📌';
      if (action === 'resuelto_soporte' || action.startsWith('closure_proposed') || label.includes('resuelto') || label.includes('solución') || label.includes('conclusión enviada')) {
        systemClass = 'system-resolved';
        icon = '🛠️';
      } else if (action === 'devuelto_soporte' || label.includes('devuelto') || label.includes('retorno')) {
        systemClass = 'system-returned';
        icon = '↩️';
      } else if (action === 'completada' || action === 'concluido' || action.startsWith('closure_confirmed') || label.includes('concluid') || label.includes('cierre confirmado')) {
        systemClass = 'system-completed';
        icon = '✓';
      } else if (action === 'retomado' || label.includes('retomado') || label.includes('reasign')) {
        systemClass = 'system-retaken';
        icon = '🔄';
      } else if (action === 'en_atencion' || action === 'atencion_iniciada' || label.includes('atención iniciada') || label.includes('atención técnica iniciada')) {
        systemClass = 'system-attending';
        icon = '⚡';
      } else if (action === 'no_realizado' || action === 'physical_rejected' || label.includes('no realizable') || label.includes('no realizada') || label.includes('descartado')) {
        systemClass = 'system-failed';
        icon = '🚫';
      } else if (action === 'physical' || action.startsWith('physical_proposed') || label.includes('físico')) {
        systemClass = 'system-physical';
        icon = '📋';
      } else if (action === 'created' || label.includes('creado') || label.includes('registrad')) {
        systemClass = 'system-created';
        icon = '🆕';
      }

      const systemTitle = step.label || (action === 'resuelto_soporte' ? 'Resolución técnica' : (action === 'devuelto_soporte' ? 'Observaciones de retorno' : (action === 'retomado' ? 'Caso reasignado' : action)));
      const stepPhotos = Array.isArray(step.photos) ? step.photos : (Array.isArray(step.evidencePhotos) ? step.evidencePhotos : (step.photo ? [step.photo] : []));
      items.push(`
        <div class="chat-bubble system ${systemClass}">
          <div class="chat-system-card-head">
            <span class="chat-system-title"><strong>${orderEscape(systemTitle)}</strong>${step.byName ? ` <span class="chat-system-author">por <strong>${orderEscape(step.byName)}</strong></span>` : ''}</span>
            ${atStr ? `<small class="chat-system-time">${orderEscape(atStr)}</small>` : ''}
          </div>
          ${step.note ? `<div class="chat-system-note">${orderEscape(step.note)}</div>` : ''}
          ${stepPhotos.length ? `
            <div class="chat-system-photos">
              ${stepPhotos.map(ph => `
                <img src="${orderEscape(ph)}" class="chat-bubble-photo-thumb" onclick="openEvidenceGallery(['${orderEscape(ph)}'], 0)" alt="Evidencia" title="Clic para ampliar evidencia">
              `).join('')}
            </div>
          ` : ''}
        </div>
      `);
    }
  }

  if (!items.length) {
    return `<div style="text-align:center;padding:24px 12px;color:#94a3b8;font-size:12px;">Inicia la conversación escribiendo a continuación.</div>`;
  }

  return items.join('');
}

function openEditResidentialIpModal(orderId) {
  if (typeof userHasRole !== 'function' || !userHasRole('administrador', 'admin', 'soporte')) {
    notify('Solo Soporte o Administrador pueden editar IP o serie.', 'warn');
    return;
  }
  const order = (state.workOrders || []).find(w => w && w.id === orderId && !w.deletedAt);
  if (!order) return;
  const currentIp = order.technicianReport?.residentialInstallation?.ip || '';
  const currentSerial = order.technicianReport?.residentialInstallation?.serialNumber || '';
  let modal = document.getElementById('res-edit-ip-mo');
  if (!modal) {
    document.body.insertAdjacentHTML('beforeend', `
      <div class="mo" id="res-edit-ip-mo">
        <div class="md" style="max-width:460px;">
          <div class="modal-head">
            <div>
              <h2>Editar IP y Serie</h2>
              <p id="res-edit-ip-sub" style="margin:2px 0 0;font-size:12px;color:#64748b;">Corrige el número de serie o asigna la IP del módem.</p>
            </div>
            <button type="button" class="btn bgh" onclick="CM('res-edit-ip-mo')">Cerrar</button>
          </div>
          <form onsubmit="event.preventDefault();saveEditedResidentialIp();">
            <input type="hidden" id="res-edit-ip-order-id">
            <div class="fi">
              <label for="res-edit-serial-input">Serie del módem <span class="optional-label">Única</span></label>
              <input id="res-edit-serial-input" class="mono" placeholder="Número de serie del módem" style="text-transform:uppercase;">
            </div>
            <div class="fi">
              <label for="res-edit-ip-input">Dirección IP <span class="optional-label">Opcional</span></label>
              <input id="res-edit-ip-input" class="mono" placeholder="Ej. 192.168.10.25 (dejar vacío si aún no tiene)">
            </div>
            <div class="card-actions" style="justify-content:flex-end;gap:8px;margin-top:12px;">
              <button type="button" class="btn bgh" onclick="CM('res-edit-ip-mo')">Cancelar</button>
              <button type="submit" id="res-edit-ip-save-btn" class="btn bc">Guardar cambios</button>
            </div>
          </form>
        </div>
      </div>
    `);
    modal = document.getElementById('res-edit-ip-mo');
  }
  const idInput = document.getElementById('res-edit-ip-order-id');
  const ipInput = document.getElementById('res-edit-ip-input');
  const serialInput = document.getElementById('res-edit-serial-input');
  const sub = document.getElementById('res-edit-ip-sub');
  if (idInput) idInput.value = order.id;
  if (ipInput) ipInput.value = currentIp;
  if (serialInput) serialInput.value = currentSerial;
  if (sub) sub.textContent = `${order.clientName || 'Cliente'} · ${getOrderPlace(order)} (${getOrderFolio(order)})`;
  OM('res-edit-ip-mo');
  setTimeout(() => (serialInput || ipInput)?.focus(), 60);
}

async function saveEditedResidentialIp() {
  if (typeof userHasRole !== 'function' || !userHasRole('administrador', 'admin', 'soporte')) {
    notify('Acción permitida solo para Soporte o Administrador.', 'warn');
    return;
  }
  const orderId = document.getElementById('res-edit-ip-order-id')?.value || '';
  const nextIp = document.getElementById('res-edit-ip-input')?.value.trim() || '';
  const nextSerial = (document.getElementById('res-edit-serial-input')?.value.trim() || '').toUpperCase();
  const order = (state.workOrders || []).find(w => w && w.id === orderId && !w.deletedAt);
  if (!order) return;
  if (!resAdminContractPhotos.length) {
    notify('Adjunta 1 foto del contrato para confirmar la instalación.', 'warn');
    return;
  }
  if (typeof findDuplicateResidentialModemOrIp === 'function') {
    const dup = findDuplicateResidentialModemOrIp({ orderId: order.id, ip: nextIp, serialNumber: nextSerial });
    if (dup) {
      notify(dup.message, 'err');
      const targetEl = document.getElementById(dup.field === 'serialNumber' ? 'res-edit-serial-input' : 'res-edit-ip-input');
      targetEl?.focus();
      return;
    }
  }
  const btn = document.getElementById('res-edit-ip-save-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Guardando...'; }
  try {
    const auditStart = Array.isArray(state.auditLog) ? state.auditLog.length : 0;
    if (!order.technicianReport || typeof order.technicianReport !== 'object') order.technicianReport = {};
    if (!order.technicianReport.residentialInstallation || typeof order.technicianReport.residentialInstallation !== 'object') {
      order.technicianReport.residentialInstallation = {
        number: getOrderFolio(order),
        zoneId: order.region || '',
        town: order.town || '',
        customerName: order.clientName || ''
      };
    }
    order.technicianReport.residentialInstallation.ip = nextIp;
    order.technicianReport.residentialInstallation.serialNumber = nextSerial;
    order.updatedAt = new Date().toISOString();
    setUpdatedAudit(order, `actualizó datos de módem (IP: ${nextIp || 'sin asignar'}, Serie: ${nextSerial || 'sin serie'})`);
    const saved = await saveRecordWithAudit('workOrders', order, auditStart);
    if (!saved) {
      notify('No se pudo guardar en la nube. Intenta de nuevo.', 'err');
      return;
    }
    CM('res-edit-ip-mo');
    renderWOs();
    if (typeof currentOrderReportId !== 'undefined' && currentOrderReportId === order.id && document.getElementById('order-tech-report-mo')?.classList.contains('open')) {
      openOrderTechnicianReport(order.id);
    }
    notify('IP y serie actualizadas correctamente.', 'ok');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Guardar cambios'; }
  }
}

function isResidentialMissingAdminData(order) {
  if (!order || order.detailKind !== 'residential' || order.category !== 'instalacion_residencial') return false;
  const res = order.technicianReport?.residentialInstallation;
  if (!res || typeof res !== 'object') return true;
  if (res.needsAdminReview) return true;
  const hasCost = res.installationCost != null && String(res.installationCost).trim() !== '';
  const hasEquip = res.equipmentCount != null && String(res.equipmentCount).trim() !== '';
  return !res.serviceType || !res.cutoff || !hasCost || !hasEquip || !res.zoneId;
}

let resAdminContractPhotos = [];
let resAdminSerialPhotos = [];
let resAdminInstallPhotos = [];

function resAdminTechnicianOptions(selected = '') {
  const users = (typeof state !== 'undefined' && Array.isArray(state.users) ? state.users : []).filter(u => {
    if (u.deletedAt || u.active === false) return false;
    const r = typeof normalizeRole === 'function' ? normalizeRole(u.role) : String(u.role || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    return r === 'tecnico' || r === 'tecnica';
  });
  const techs = (typeof state !== 'undefined' && Array.isArray(state.technicians) ? state.technicians : []).filter(t => !t.deletedAt && t.estado !== 'inactivo');
  const names = [...users.map(u => u.name || u.username), ...techs.map(t => t.nombre || t.name)].filter(Boolean);
  if (selected && !names.some(n => String(n) === String(selected))) names.push(String(selected));
  return [...new Set(names)];
}

function setResAdminNoPhone() {
  const input = document.getElementById('res-admin-phone');
  if (input) {
    input.value = 'No tiene número';
    input.focus();
  }
}

function useCurrentResAdminCoordinates() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    notify('Este dispositivo no permite obtener la ubicación por GPS.', 'warn');
    return;
  }
  const btn = document.getElementById('res-admin-use-gps-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Obteniendo GPS...'; }
  navigator.geolocation.getCurrentPosition(pos => {
    const field = document.getElementById('res-admin-location');
    if (field) field.value = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;
    if (btn) { btn.disabled = false; btn.textContent = 'Ubicación agregada'; }
  }, () => {
    if (btn) { btn.disabled = false; btn.textContent = 'Mi ubicación actual'; }
    notify('No se pudo obtener GPS en este momento.', 'warn');
  }, { enableHighAccuracy: false, timeout: 7000, maximumAge: 60000 });
}

function onResAdminTownChange() {
  const townEl = document.getElementById('res-admin-town');
  const zoneEl = document.getElementById('res-admin-zone');
  const typed = String(townEl?.value || '').trim();
  if (!typed || typeof state === 'undefined' || !Array.isArray(state.nodes)) return;
  const norm = v => (typeof normalizeName === 'function' ? normalizeName(v || '') : String(v || '').trim().toLowerCase());
  const match = state.nodes.find(n => !n.deletedAt && (norm(n.town || n.name) === norm(typed) || norm(`${n.nodeCode || ''} · ${n.town || n.name}`) === norm(typed)));
  if (match) {
    if (match.town && townEl) townEl.value = match.town;
    if (match.zone && zoneEl && !zoneEl.value) zoneEl.value = match.zone;
  }
}

function renderResAdminSerialPreview() {
  const wrap = document.getElementById('res-admin-serial-preview');
  const btnLabel = document.getElementById('res-admin-serial-btn-label');
  const hasPhoto = resAdminSerialPhotos.length > 0;
  if (btnLabel) btnLabel.textContent = hasPhoto ? '📷 Reemplazar foto módem (serie)' : '📷 Foto trasera del módem';
  if (!wrap) return;
  if (!hasPhoto) {
    wrap.innerHTML = '<span style="font-size:11.5px;color:#94a3b8;">Sin foto de serie adjunta.</span>';
    return;
  }
  wrap.innerHTML = `
    <div style="position:relative;width:74px;height:74px;border-radius:10px;overflow:hidden;border:1px solid #cbd5e1;background:#fff;">
      <img src="${orderEscape(resAdminSerialPhotos[0])}" alt="Serie del módem" style="width:100%;height:100%;object-fit:cover;display:block;cursor:zoom-in;" onclick="typeof openEvidenceGalleryEncoded === 'function' && openEvidenceGalleryEncoded('${encodeURIComponent(JSON.stringify([resAdminSerialPhotos[0]]))}', 0)">
      <button type="button" onclick="removeResAdminSerialPhoto()" aria-label="Quitar foto de serie" style="position:absolute;top:3px;right:3px;width:20px;height:20px;border-radius:50%;border:0;background:rgba(15,23,42,0.78);color:#fff;font-size:12px;line-height:1;cursor:pointer;">×</button>
    </div>
  `;
}

async function addResAdminSerialPhoto(fileList) {
  const file = Array.from(fileList || []).find(f => /^image\//i.test(f.type));
  if (!file) return;
  try {
    const dataUrl = typeof compressWOEvidenceImage === 'function'
      ? await compressWOEvidenceImage(file)
      : await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result || ''));
          r.onerror = reject;
          r.readAsDataURL(file);
        });
    if (dataUrl) resAdminSerialPhotos = [dataUrl];
    if (typeof extractModemSerialFromImage === 'function') {
      const st = document.getElementById('res-admin-serial-ocr-status');
      if (st) { st.style.display = 'block'; st.style.background = '#eff6ff'; st.style.color = '#1d4ed8'; st.textContent = 'Leyendo número de serie...'; }
      const ocr = await extractModemSerialFromImage(file).catch(() => ({ serial: '' }));
      const serialEl = document.getElementById('res-admin-serial');
      if (ocr?.serial) {
        if (serialEl && !serialEl.value.trim()) serialEl.value = ocr.serial;
        if (st) { st.style.background = '#ecfdf5'; st.style.color = '#047857'; st.textContent = `Serie detectada: ${ocr.serial}`; }
      } else if (st) {
        st.style.background = '#fffbeb'; st.style.color = '#b45309'; st.textContent = 'Foto cargada. Verifica o escribe la serie manualmente.';
      }
    }
  } catch (_) {
    notify('No se pudo cargar la foto del módem.', 'warn');
  }
  renderResAdminSerialPreview();
}

function removeResAdminSerialPhoto() {
  resAdminSerialPhotos = [];
  renderResAdminSerialPreview();
}

function renderResAdminInstallPreview() {
  const wrap = document.getElementById('res-admin-install-preview');
  if (!wrap) return;
  if (!resAdminInstallPhotos.length) {
    wrap.innerHTML = '<span style="font-size:11.5px;color:#94a3b8;">Sin fotos de instalación adjuntas.</span>';
    return;
  }
  wrap.innerHTML = resAdminInstallPhotos.map((photo, idx) => `
    <div style="position:relative;width:74px;height:74px;border-radius:10px;overflow:hidden;border:1px solid #cbd5e1;background:#fff;">
      <img src="${orderEscape(photo)}" alt="Instalación ${idx + 1}" style="width:100%;height:100%;object-fit:cover;display:block;cursor:zoom-in;" onclick="typeof openEvidenceGalleryEncoded === 'function' && openEvidenceGalleryEncoded('${encodeURIComponent(JSON.stringify(resAdminInstallPhotos))}', ${idx})">
      <button type="button" onclick="removeResAdminInstallPhoto(${idx})" aria-label="Quitar foto" style="position:absolute;top:3px;right:3px;width:20px;height:20px;border-radius:50%;border:0;background:rgba(15,23,42,0.78);color:#fff;font-size:12px;line-height:1;cursor:pointer;">×</button>
    </div>
  `).join('');
}

async function addResAdminInstallPhotos(fileList) {
  const files = Array.from(fileList || []).filter(f => /^image\//i.test(f.type));
  if (!files.length) return;
  try {
    for (const file of files) {
      const dataUrl = typeof compressWOEvidenceImage === 'function'
        ? await compressWOEvidenceImage(file)
        : await new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result || ''));
            r.onerror = reject;
            r.readAsDataURL(file);
          });
      if (dataUrl) resAdminInstallPhotos.push(dataUrl);
    }
  } catch (_) {
    notify('No se pudieron cargar algunas fotos de instalación.', 'warn');
  }
  renderResAdminInstallPreview();
}

function removeResAdminInstallPhoto(index) {
  resAdminInstallPhotos.splice(index, 1);
  renderResAdminInstallPreview();
}

function renderResAdminContractPreview() {
  const wrap = document.getElementById('res-admin-contract-preview');
  const btnLabel = document.getElementById('res-admin-contract-btn-label');
  const hasPhoto = resAdminContractPhotos.length > 0;
  if (btnLabel) btnLabel.textContent = hasPhoto ? '📷 Reemplazar foto de contrato' : '📷 Adjuntar foto de contrato';
  const readBtn = document.getElementById('res-admin-read-contract-btn');
  const viewBtn = document.getElementById('res-admin-view-contract-btn');
  if (readBtn) readBtn.hidden = !hasPhoto;
  if (viewBtn) viewBtn.hidden = !hasPhoto;
  if (!wrap) return;
  if (!hasPhoto) {
    wrap.innerHTML = '<span style="font-size:11.5px;color:#94a3b8;">Sin foto de contrato adjunta.</span>';
    return;
  }
  wrap.innerHTML = `
    <div style="position:relative;width:74px;height:74px;border-radius:10px;overflow:hidden;border:1px solid #cbd5e1;background:#fff;">
      <img src="${orderEscape(resAdminContractPhotos[0])}" alt="Contrato firmado" style="width:100%;height:100%;object-fit:cover;display:block;cursor:zoom-in;" onclick="typeof openEvidenceGalleryEncoded === 'function' && openEvidenceGalleryEncoded('${encodeURIComponent(JSON.stringify([resAdminContractPhotos[0]]))}', 0)">
      <button type="button" onclick="removeResAdminContractPhoto(0)" aria-label="Quitar foto de contrato" style="position:absolute;top:3px;right:3px;width:20px;height:20px;border-radius:50%;border:0;background:rgba(15,23,42,0.78);color:#fff;font-size:12px;line-height:1;cursor:pointer;">×</button>
    </div>
  `;
}

async function addResAdminContractPhotos(fileList) {
  const file = Array.from(fileList || []).find(f => /^image\//i.test(f.type));
  if (!file) return;
  try {
    let dataUrl = '';
    if (typeof compressWOEvidenceImage === 'function') {
      dataUrl = await compressWOEvidenceImage(file);
    } else {
      dataUrl = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ''));
        r.onerror = reject;
        r.readAsDataURL(file);
      });
    }
    if (dataUrl) resAdminContractPhotos = [dataUrl];
  } catch (_) {
    notify('No se pudo cargar la imagen del contrato.', 'warn');
  }
  renderResAdminContractPreview();
}

function removeResAdminContractPhoto() {
  resAdminContractPhotos = [];
  renderResAdminContractPreview();
}

function openOrderContractPhotos(orderId) {
  const order = (state.workOrders || []).find(w => w && w.id === orderId && !w.deletedAt);
  if (!order) return;
  const res = order.technicianReport?.residentialInstallation || {};
  const contractList = [...new Set([
    ...(Array.isArray(res.contractPhotos) ? res.contractPhotos : []),
    ...(res.contractPhoto ? [res.contractPhoto] : [])
  ].filter(Boolean))];
  if (!contractList.length) {
    notify('Esta instalación aún no tiene foto del contrato adjunta.', 'warn');
    return;
  }
  const allPhotos = typeof getOrderReportPhotos === 'function' ? getOrderReportPhotos(order) : contractList;
  const idx = allPhotos.indexOf(contractList[0]);
  if (idx >= 0 && typeof openOrderReportEvidence === 'function') {
    openOrderReportEvidence(order.id, idx);
    return;
  }
  if (typeof openEvidenceGalleryEncoded === 'function') {
    openEvidenceGalleryEncoded(encodeURIComponent(JSON.stringify(contractList)), 0);
  }
}

async function detectResidentialAdminContractFields(options = {}) {
  const { silent = false } = options || {};
  if (!resAdminContractPhotos.length) {
    if (!silent) notify('Adjunta primero una foto del contrato para leerla.', 'warn');
    return;
  }
  if (typeof extractContractDataFromImage !== 'function') return;
  const statusEl = document.getElementById('res-admin-contract-ocr-status');
  const readBtn = document.getElementById('res-admin-read-contract-btn');
  if (readBtn) { readBtn.disabled = true; readBtn.textContent = 'Leyendo contrato...'; }
  if (statusEl) {
    statusEl.style.display = 'block';
    statusEl.style.background = '#eff6ff';
    statusEl.style.color = '#1d4ed8';
    statusEl.textContent = 'Analizando imagen del contrato para sugerir campos...';
  }
  try {
    const res = await extractContractDataFromImage(resAdminContractPhotos[0]);
    const fields = res?.fields && typeof res.fields === 'object' ? res.fields : {};
    const eqInput = document.getElementById('res-admin-equipmentCount');
    const costInput = document.getElementById('res-admin-installationCost');
    const paySelect = document.getElementById('res-admin-paymentMethod');
    const typeSelect = document.getElementById('res-admin-serviceType');
    const cutoffSelect = document.getElementById('res-admin-cutoff');
    const serialInput = document.getElementById('res-admin-serial');
    if (fields.equipmentCount != null && eqInput && !eqInput.value.trim()) eqInput.value = String(fields.equipmentCount);
    if (fields.installationCost != null && costInput && !costInput.value.trim()) costInput.value = String(fields.installationCost);
    if (fields.paymentMethod && paySelect && !paySelect.value) paySelect.value = fields.paymentMethod;
    if (fields.serviceType && typeSelect && !typeSelect.value) typeSelect.value = fields.serviceType;
    if (fields.cutoff && cutoffSelect && !cutoffSelect.value) cutoffSelect.value = fields.cutoff;
    if (fields.serialNumber && serialInput && !serialInput.value.trim()) serialInput.value = fields.serialNumber;
    if (statusEl) {
      if (res?.summaryParts?.length) {
        statusEl.style.background = '#ecfdf5';
        statusEl.style.color = '#047857';
        statusEl.textContent = `Detectado del contrato: ${res.summaryParts.join(' · ')}`;
      } else {
        statusEl.style.background = '#fffbeb';
        statusEl.style.color = '#92400e';
        statusEl.textContent = 'No se pudo leer texto claro del contrato; verifica los datos manualmente.';
      }
    }
  } finally {
    if (readBtn) { readBtn.disabled = false; readBtn.textContent = '🔍 Leer contrato'; }
  }
}

function openEditResidentialAdminModal(orderId) {
  if (typeof userHasRole !== 'function' || !userHasRole('administrador', 'admin', 'soporte')) {
    notify('Solo Soporte o Administrador pueden completar estos datos.', 'warn');
    return;
  }
  const order = (state.workOrders || []).find(w => w && w.id === orderId && !w.deletedAt);
  if (!order) return;
  const res = order.technicianReport?.residentialInstallation || {};
  let modal = document.getElementById('res-edit-admin-mo');
  if (!modal || modal.dataset.openInputsV5 !== '1') {
    if (modal) modal.remove();
    document.body.insertAdjacentHTML('beforeend', `
      <div class="mo" id="res-edit-admin-mo" data-open-inputs-v5="1">
        <div class="md" style="max-width:760px;max-height:90dvh;overflow-y:auto;">
          <div class="modal-head">
            <div>
              <h2>Completar datos de instalación</h2>
              <p id="res-admin-sub" style="margin:2px 0 0;font-size:12px;color:#64748b;">Revisa, edita o completa todos los datos de la instalación y sus evidencias.</p>
            </div>
            <button type="button" class="btn bgh" onclick="CM('res-edit-admin-mo')">Cerrar</button>
          </div>
          <div id="res-admin-auto-info" style="margin:8px 0 12px;padding:10px 12px;border-radius:10px;background:#f8fafc;border:1px solid #cbd5e1;font-size:12px;display:flex;flex-direction:column;gap:6px;">
            <div id="res-admin-billing-note" style="font-weight:700;color:#047857;"></div>
            <div id="res-admin-contract-ocr-status" style="display:none;padding:6px 8px;border-radius:8px;font-weight:700;font-size:11.5px;"></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <button type="button" id="res-admin-read-contract-btn" class="btn bsm bgh" onclick="detectResidentialAdminContractFields()">🔍 Leer contrato</button>
              <button type="button" id="res-admin-view-contract-btn" class="btn bsm bgh" onclick="openOrderContractPhotos(document.getElementById('res-admin-order-id').value)">📄 Ver contrato</button>
            </div>
          </div>
          <form onsubmit="event.preventDefault();saveEditedResidentialAdminData();">
            <input type="hidden" id="res-admin-order-id">
            <div class="row2">
              <div class="fi"><label for="res-admin-number">No.</label><input id="res-admin-number" class="input" readonly></div>
              <div class="fi"><label for="res-admin-zone">Zona</label><select id="res-admin-zone" class="input"></select></div>
            </div>
            <div class="row2">
              <div class="fi">
                <label for="res-admin-town">Pueblo</label>
                <input id="res-admin-town" class="input" list="res-admin-town-options" autocomplete="off" placeholder="Escribe o elige la comunidad" onchange="onResAdminTownChange()">
                <datalist id="res-admin-town-options"></datalist>
              </div>
              <div class="fi"><label for="res-admin-customerName">Cliente</label><input id="res-admin-customerName" class="input" placeholder="Nombre del cliente"></div>
            </div>
            <div class="row2">
              <div class="fi"><label for="res-admin-ip">IP <span class="optional-label">Opcional · Única</span></label><input id="res-admin-ip" class="input mono" placeholder="Ej. 192.168.10.25"></div>
              <div class="fi"><label for="res-admin-serial">Serie del módem <span class="optional-label">Auto / Editable</span></label><input id="res-admin-serial" class="input mono" placeholder="Número de serie del módem" style="text-transform:uppercase;"></div>
            </div>
            <div class="row2">
              <div class="fi"><label for="res-admin-serviceType">Tipo</label><select id="res-admin-serviceType" class="input"><option value="">Selecciona</option><option value="PAGO">PAGO</option><option value="CONTRATO">CONTRATO</option></select></div>
              <div class="fi"><label for="res-admin-cutoff">Corte (automático por fecha)</label><select id="res-admin-cutoff" class="input"><option value="">Selecciona</option><option value="1 AL 5">1 AL 5 (Segundo corte · Corte día 7)</option><option value="15 AL 20">15 AL 20 (Primer corte · Corte día 22)</option><option value="N/A">N/A</option></select></div>
            </div>
            <div class="row2">
              <div class="fi">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><label for="res-admin-phone" style="margin:0;">Teléfono</label><button type="button" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;min-height:24px;" onclick="setResAdminNoPhone()">No tiene número</button></div>
                <input id="res-admin-phone" type="tel" inputmode="tel" class="input" placeholder="10 dígitos (o 'No tiene número')">
              </div>
              <div class="fi">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><label for="res-admin-location" style="margin:0;">Ubicación</label><button type="button" id="res-admin-use-gps-btn" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;min-height:24px;" onclick="useCurrentResAdminCoordinates()">Mi ubicación actual</button></div>
                <input id="res-admin-location" class="input" placeholder="Coordenadas, enlace de Maps o dirección">
              </div>
            </div>
            <div class="row2">
              <div class="fi"><label for="res-admin-password">Contraseña</label><input id="res-admin-password" class="input" placeholder="Contraseña del módem / Wi-Fi"></div>
              <div class="fi"><label for="res-admin-technician">Técnico que instaló</label><select id="res-admin-technician" class="input"></select></div>
            </div>
            <div class="row2">
              <div class="fi"><label for="res-admin-installationDate">Fecha de instalación</label><input id="res-admin-installationDate" type="date" class="input"></div>
              <div class="fi">
                <label for="res-admin-equipmentCount">No. Equipos</label>
                <input id="res-admin-equipmentCount" type="number" min="1" step="1" class="input" placeholder="Ej. 2 (Normal) o 4 (Mesh y Switch)">
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:5px;">
                  <button type="button" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;min-height:24px;" onclick="document.getElementById('res-admin-equipmentCount').value='2'">2 equipos (Normal)</button>
                  <button type="button" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;min-height:24px;" onclick="document.getElementById('res-admin-equipmentCount').value='4'">4 equipos (Mesh + Switch)</button>
                </div>
              </div>
            </div>
            <div class="row2">
              <div class="fi">
                <label for="res-admin-installationCost">Costo instalación</label>
                <input id="res-admin-installationCost" type="text" class="input" placeholder="Ej. 1500, 2500 o N/A">
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:5px;">
                  <button type="button" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;min-height:24px;" onclick="document.getElementById('res-admin-installationCost').value='1500'">$1,500 Préstamo</button>
                  <button type="button" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;min-height:24px;" onclick="document.getElementById('res-admin-installationCost').value='2500'">$2,500 Propiedad</button>
                  <button type="button" class="btn bsm bgh" style="font-size:11px;padding:2px 8px;min-height:24px;" onclick="document.getElementById('res-admin-installationCost').value='N/A'">N/A</button>
                </div>
              </div>
              <div class="fi"><label for="res-admin-paymentMethod">Forma de pago</label><select id="res-admin-paymentMethod" class="input"><option value="">Selecciona</option><option value="efectivo">Efectivo</option><option value="transferencia">Transferencia</option></select></div>
            </div>
            <div class="row2" style="margin-top:6px;">
              <div class="fi">
                <label for="res-admin-serial-input">Foto trasera del módem (serial)</label>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                  <label class="btn bsm bgh" style="cursor:pointer;margin:0;">
                    <span id="res-admin-serial-btn-label">📷 Foto trasera del módem</span>
                    <input id="res-admin-serial-input" type="file" accept="image/*" hidden onchange="addResAdminSerialPhoto(this.files);this.value=''">
                  </label>
                </div>
                <div id="res-admin-serial-preview" style="display:flex;flex-wrap:wrap;gap:8px;"></div>
                <div id="res-admin-serial-ocr-status" style="display:none;margin-top:6px;font-size:11.5px;font-weight:700;padding:5px 8px;border-radius:7px;"></div>
              </div>
              <div class="fi">
                <label for="res-admin-contract-input">Foto del contrato <b style="color:#dc2626">* (1 imagen)</b></label>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                  <label class="btn bsm bc" style="cursor:pointer;margin:0;color:#fff;">
                    <span id="res-admin-contract-btn-label">📷 Adjuntar foto de contrato</span>
                    <input id="res-admin-contract-input" type="file" accept="image/*" hidden onchange="addResAdminContractPhotos(this.files);this.value=''">
                  </label>
                </div>
                <div id="res-admin-contract-preview" style="display:flex;flex-wrap:wrap;gap:8px;"></div>
              </div>
            </div>
            <div class="fi" style="margin-top:6px;">
              <label for="res-admin-install-input">Fotos de la instalación <span class="optional-label">(mín. 2 recomendadas)</span></label>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                <label class="btn bsm bgh" style="cursor:pointer;margin:0;">
                  <span>📷 Agregar fotos de instalación</span>
                  <input id="res-admin-install-input" type="file" accept="image/*" multiple hidden onchange="addResAdminInstallPhotos(this.files);this.value=''">
                </label>
              </div>
              <div id="res-admin-install-preview" style="display:flex;flex-wrap:wrap;gap:8px;"></div>
            </div>
            <div class="fi" style="margin-top:6px;">
              <label for="res-admin-notes">Observaciones</label>
              <textarea id="res-admin-notes" class="input" rows="2" placeholder="Comentarios u observaciones adicionales..."></textarea>
            </div>
            <div class="card-actions" style="justify-content:flex-end;gap:8px;margin-top:12px;">
              <button type="button" class="btn bgh" onclick="CM('res-edit-admin-mo')">Cancelar</button>
              <button type="submit" id="res-admin-save-btn" class="btn bc">Guardar y confirmar</button>
            </div>
          </form>
        </div>
      </div>
    `);
    modal = document.getElementById('res-edit-admin-mo');
    const dateInput = document.getElementById('res-admin-installationDate');
    const cutoffInput = document.getElementById('res-admin-cutoff');
    const bNote = document.getElementById('res-admin-billing-note');
    if (dateInput) {
      dateInput.addEventListener('change', () => {
        if (typeof computeResidentialBillingSchedule !== 'function') return;
        const sch = computeResidentialBillingSchedule(dateInput.value);
        if (cutoffInput && cutoffInput.value !== 'N/A') cutoffInput.value = sch.cutoff;
        if (bNote) bNote.textContent = `📅 ${sch.summaryLabel}`;
      });
    }
  }
  const zoneSel = document.getElementById('res-admin-zone');
  if (zoneSel) {
    zoneSel.innerHTML = '<option value="">Selecciona</option>' + (typeof REGS !== 'undefined' ? REGS : []).map(z => `<option value="${orderEscape(z.id)}">${orderEscape(z.n)}</option>`).join('');
    zoneSel.value = res.zoneId || order.region || '';
  }
  const townOpts = document.getElementById('res-admin-town-options');
  if (townOpts && typeof state !== 'undefined' && Array.isArray(state.nodes)) {
    const towns = [...new Set(state.nodes.filter(n => !n.deletedAt).map(n => n.town || n.name).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    townOpts.innerHTML = towns.map(t => `<option value="${orderEscape(t)}"></option>`).join('');
  }
  const currentTechName = res.technician || order.technicianReport?.completedByName || order.assignedUserName || '';
  const techSel = document.getElementById('res-admin-technician');
  if (techSel) {
    const opts = resAdminTechnicianOptions(currentTechName);
    techSel.innerHTML = '<option value="">Selecciona</option>' + opts.map(n => `<option value="${orderEscape(n)}">${orderEscape(n)}</option>`).join('');
    techSel.value = currentTechName;
  }
  const defaultInstallDate = res.installationDate || String(order.completedAt || order.createdAt || '').slice(0, 10) || new Date().toLocaleDateString('en-CA');
  const schedule = typeof computeResidentialBillingSchedule === 'function'
    ? computeResidentialBillingSchedule(defaultInstallDate)
    : null;
  document.getElementById('res-admin-order-id').value = order.id;
  document.getElementById('res-admin-number').value = res.number || getOrderFolio(order);
  document.getElementById('res-admin-sub').textContent = `${order.clientName || 'Cliente'} · ${getOrderPlace(order)} (${getOrderFolio(order)})`;
  document.getElementById('res-admin-town').value = res.town || order.town || getOrderPlace(order) || '';
  document.getElementById('res-admin-customerName').value = res.customerName || order.clientName || '';
  document.getElementById('res-admin-phone').value = res.phone || order.clientPhone || '';
  document.getElementById('res-admin-location').value = res.location || order.detailLocation || '';
  document.getElementById('res-admin-password').value = res.password || '';
  document.getElementById('res-admin-installationDate').value = defaultInstallDate;
  document.getElementById('res-admin-serviceType').value = res.serviceType || '';
  document.getElementById('res-admin-cutoff').value = res.cutoff || schedule?.cutoff || '';
  document.getElementById('res-admin-equipmentCount').value = res.equipmentCount != null && res.equipmentCount !== '' ? String(res.equipmentCount) : '';
  document.getElementById('res-admin-installationCost').value = res.installationCost != null && res.installationCost !== '' ? String(res.installationCost) : '';
  document.getElementById('res-admin-paymentMethod').value = res.paymentMethod || '';
  document.getElementById('res-admin-ip').value = res.ip || '';
  document.getElementById('res-admin-serial').value = res.serialNumber || '';
  document.getElementById('res-admin-notes').value = order.technicianReport?.observations || res.observations || '';
  const billingNoteEl = document.getElementById('res-admin-billing-note');
  if (billingNoteEl) {
    billingNoteEl.textContent = schedule ? `📅 ${schedule.summaryLabel}` : '';
  }
  const existingSerial = res.serialPhoto || res.modemPhoto || '';
  resAdminSerialPhotos = existingSerial ? [existingSerial] : [];
  resAdminInstallPhotos = [...(Array.isArray(res.installationPhotos) ? res.installationPhotos.filter(Boolean) : [])];
  resAdminContractPhotos = [...new Set([
    ...(Array.isArray(res.contractPhotos) ? res.contractPhotos : []),
    ...(res.contractPhoto ? [res.contractPhoto] : [])
  ].filter(Boolean))].slice(0, 1);
  const sOcr = document.getElementById('res-admin-serial-ocr-status');
  if (sOcr) { sOcr.style.display = 'none'; sOcr.textContent = ''; }
  const readBtn = document.getElementById('res-admin-read-contract-btn');
  const viewBtn = document.getElementById('res-admin-view-contract-btn');
  if (readBtn) readBtn.hidden = !resAdminContractPhotos.length;
  if (viewBtn) viewBtn.hidden = !resAdminContractPhotos.length;
  const ocrStatusEl = document.getElementById('res-admin-contract-ocr-status');
  if (ocrStatusEl) {
    const det = res.contractDetected && typeof res.contractDetected === 'object' ? res.contractDetected : null;
    const summaryBits = [];
    if (det) {
      if (det.installationCost != null && det.installationCost !== '') summaryBits.push(`Costo $${Number(det.installationCost).toLocaleString('es-MX')}`);
      if (det.equipmentCount != null && det.equipmentCount !== '') summaryBits.push(`${det.equipmentCount} equipos`);
      if (det.paymentMethod) summaryBits.push(`Pago ${det.paymentMethod === 'efectivo' ? 'Efectivo' : 'Transferencia'}`);
      if (det.serialNumber) summaryBits.push(`Serie ${det.serialNumber}`);
    }
    if (summaryBits.length) {
      ocrStatusEl.style.display = 'block';
      ocrStatusEl.style.background = '#ecfdf5';
      ocrStatusEl.style.color = '#047857';
      ocrStatusEl.textContent = `Prellenado desde contrato: ${summaryBits.join(' · ')}`;
    } else if (resAdminContractPhotos.length) {
      ocrStatusEl.style.display = 'block';
      ocrStatusEl.style.background = '#eff6ff';
      ocrStatusEl.style.color = '#1d4ed8';
      ocrStatusEl.textContent = 'Contrato adjunto listo. Puedes usar "Leer contrato" o completar manualmente.';
    } else {
      ocrStatusEl.style.display = 'none';
      ocrStatusEl.textContent = '';
    }
  }
  renderResAdminSerialPreview();
  renderResAdminInstallPreview();
  renderResAdminContractPreview();
  OM('res-edit-admin-mo');
}

async function saveEditedResidentialAdminData() {
  if (typeof userHasRole !== 'function' || !userHasRole('administrador', 'admin', 'soporte')) return;
  const orderId = document.getElementById('res-admin-order-id')?.value || '';
  const order = (state.workOrders || []).find(w => w && w.id === orderId && !w.deletedAt);
  if (!order) return;
  const zoneId = document.getElementById('res-admin-zone')?.value || '';
  const town = document.getElementById('res-admin-town')?.value.trim() || '';
  const customerName = document.getElementById('res-admin-customerName')?.value.trim() || '';
  const phone = document.getElementById('res-admin-phone')?.value.trim() || '';
  const location = document.getElementById('res-admin-location')?.value.trim() || '';
  const password = document.getElementById('res-admin-password')?.value.trim() || '';
  const technicianName = document.getElementById('res-admin-technician')?.value.trim() || '';
  const installationDate = document.getElementById('res-admin-installationDate')?.value.trim() || '';
  const serviceType = document.getElementById('res-admin-serviceType')?.value || '';
  const cutoff = document.getElementById('res-admin-cutoff')?.value || '';
  const equipmentCountRaw = document.getElementById('res-admin-equipmentCount')?.value.trim() || '';
  const costRaw = document.getElementById('res-admin-installationCost')?.value.trim() || '';
  const paymentMethod = document.getElementById('res-admin-paymentMethod')?.value || '';
  const nextIp = document.getElementById('res-admin-ip')?.value.trim() || '';
  const nextSerial = (document.getElementById('res-admin-serial')?.value.trim() || '').toUpperCase();
  const observations = document.getElementById('res-admin-notes')?.value.trim() || '';

  if (phone) {
    const isNoPhone = /^no tiene n[uú]mero$/i.test(phone);
    const digits = phone.replace(/\D/g, '');
    if (!isNoPhone && (digits.length < 10 || digits.length > 15 || /^0+$/.test(digits))) {
      notify('Escribe un teléfono válido de 10 a 15 dígitos o usa "No tiene número".', 'warn');
      return;
    }
  }
  if (installationDate && (!/^\d{4}-\d{2}-\d{2}$/.test(installationDate) || !Number.isFinite(Date.parse(installationDate)))) {
    notify('Escribe una fecha de instalación válida.', 'warn');
    return;
  }
  if (equipmentCountRaw !== '') {
    const eqNum = Number(equipmentCountRaw);
    if (!Number.isInteger(eqNum) || eqNum < 1) {
      notify('El número de equipos debe ser un entero mayor o igual a 1.', 'warn');
      return;
    }
  }
  let parsedCost = '';
  if (costRaw !== '') {
    if (/^n\/?a$/i.test(costRaw)) {
      parsedCost = 'N/A';
    } else {
      const cleanedCost = costRaw.replace(/[$,\s]/g, '');
      const costNum = Number(cleanedCost);
      if (!Number.isFinite(costNum) || costNum < 0) {
        notify('Escribe un costo numérico válido (ej. 1500) o N/A.', 'warn');
        return;
      }
      parsedCost = costNum;
    }
  }

  if (!resAdminContractPhotos.length) {
    notify('Adjunta 1 foto del contrato para confirmar la instalación.', 'warn');
    return;
  }
  if (typeof findDuplicateResidentialModemOrIp === 'function') {
    const dup = findDuplicateResidentialModemOrIp({ orderId: order.id, ip: nextIp, serialNumber: nextSerial });
    if (dup) {
      notify(dup.message, 'err');
      return;
    }
  }
  const btn = document.getElementById('res-admin-save-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Guardando...'; }
  try {
    const auditStart = Array.isArray(state.auditLog) ? state.auditLog.length : 0;
    if (!order.technicianReport || typeof order.technicianReport !== 'object') order.technicianReport = {};
    const prev = order.technicianReport.residentialInstallation && typeof order.technicianReport.residentialInstallation === 'object'
      ? order.technicianReport.residentialInstallation
      : {};
    const finalInstallDate = installationDate || prev.installationDate || '';
    const finalCutoff = cutoff || prev.cutoff || '';
    const autoSchedule = typeof computeResidentialBillingSchedule === 'function'
      ? computeResidentialBillingSchedule(finalInstallDate || order.completedAt || order.createdAt)
      : null;
    const cycleMeta = finalCutoff === '15 AL 20'
      ? { billingCycle: 'Primer corte', paymentDay: 15, cutoffDay: 22 }
      : (finalCutoff === '1 AL 5'
        ? { billingCycle: 'Segundo corte', paymentDay: 1, cutoffDay: 7 }
        : (finalCutoff === 'N/A'
          ? { billingCycle: '', paymentDay: '', cutoffDay: '' }
          : { billingCycle: autoSchedule?.cycle || prev.billingCycle || '', paymentDay: autoSchedule?.paymentDay || prev.paymentDay || '', cutoffDay: autoSchedule?.cutoffDay || prev.cutoffDay || '' }));
    const reviewer = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    const norm = v => (typeof normalizeName === 'function' ? normalizeName(v || '') : String(v || '').trim().toLowerCase());
    const finalTown = town || prev.town || order.town || '';
    const matchedNode = finalTown && typeof state !== 'undefined' && Array.isArray(state.nodes)
      ? state.nodes.find(n => !n.deletedAt && norm(n.town || n.name) === norm(finalTown))
      : null;
    const parsedCoords = location && typeof parseOptionalLocation === 'function' ? parseOptionalLocation(location) : { lat: '', lng: '' };
    const finalTechName = technicianName || prev.technician || order.technicianReport?.completedByName || '';
    const matchedTech = typeof findResidentialTechnicianRecord === 'function' ? findResidentialTechnicianRecord(finalTechName) : null;
    const finalSerialPhoto = resAdminSerialPhotos[0] || '';
    const finalInstallPhotos = [...resAdminInstallPhotos];
    const combinedEvidence = [...new Set([finalSerialPhoto, ...resAdminContractPhotos, ...finalInstallPhotos].filter(Boolean))];
    order.region = zoneId || order.region || '';
    if (customerName) order.clientName = customerName;
    if (phone) order.clientPhone = phone;
    if (finalTown) order.town = finalTown;
    if (matchedNode) {
      order.nodeId = matchedNode.id;
      order.nodeCode = matchedNode.nodeCode || order.nodeCode || '';
      order.nodeName = typeof getNodeLabel === 'function' ? getNodeLabel(matchedNode) : (matchedNode.town || finalTown);
    }
    if (location) {
      order.detailLocation = location;
      if (parsedCoords.lat && parsedCoords.lng) {
        order.lat = parsedCoords.lat;
        order.lng = parsedCoords.lng;
      }
    }
    if (matchedTech?.techId) order.technicianId = matchedTech.techId;
    if (finalTechName) {
      order.assignedUserName = finalTechName;
      if (matchedTech?.userId) order.assignedUserId = matchedTech.userId;
      order.technicianReport.completedByName = finalTechName;
      if (matchedTech?.userId) order.technicianReport.completedBy = matchedTech.userId;
    }
    if (phone) order.technicianReport.phone = phone;
    if (location) order.technicianReport.location = location;
    order.technicianReport.observations = observations;
    if (combinedEvidence.length) order.technicianReport.evidencePhotos = combinedEvidence;
    order.technicianReport.residentialInstallation = {
      ...prev,
      number: prev.number || getOrderFolio(order),
      zoneId: zoneId || prev.zoneId || '',
      zone: zoneId && typeof getZoneLabel === 'function' ? getZoneLabel(zoneId) : (prev.zone || ''),
      town: finalTown,
      customerName: customerName || prev.customerName || order.clientName || '',
      phone: phone || prev.phone || order.clientPhone || '',
      location: location || prev.location || order.detailLocation || '',
      password: password || prev.password || '',
      technician: finalTechName,
      installationDate: finalInstallDate,
      serviceType: serviceType || prev.serviceType || '',
      cutoff: finalCutoff,
      billingCycle: cycleMeta.billingCycle,
      paymentDay: cycleMeta.paymentDay,
      cutoffDay: cycleMeta.cutoffDay,
      paymentMethod: paymentMethod || prev.paymentMethod || '',
      equipmentCount: equipmentCountRaw ? Number(equipmentCountRaw) : (prev.equipmentCount || ''),
      installationCost: costRaw === '' ? (prev.installationCost ?? '') : parsedCost,
      ip: nextIp,
      serialNumber: nextSerial,
      serialPhoto: finalSerialPhoto,
      modemPhoto: finalSerialPhoto,
      installationPhotos: finalInstallPhotos,
      contractPhotos: [...resAdminContractPhotos],
      contractPhoto: resAdminContractPhotos[0] || '',
      observations,
      needsAdminReview: false,
      adminReviewedAt: new Date().toISOString(),
      adminReviewedBy: reviewer?.name || reviewer?.username || 'Soporte/Admin'
    };
    order.updatedAt = new Date().toISOString();
    setUpdatedAudit(order, 'completó datos administrativos de instalación');
    const saved = await saveRecordWithAudit('workOrders', order, auditStart);
    if (!saved) {
      notify('No se pudieron guardar los datos en la nube.', 'err');
      return;
    }
    CM('res-edit-admin-mo');
    renderWOs();
    if (typeof currentOrderReportId !== 'undefined' && currentOrderReportId === order.id && document.getElementById('order-tech-report-mo')?.classList.contains('open')) {
      openOrderTechnicianReport(order.id);
    }
    notify('Datos de instalación actualizados.', 'ok');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Guardar datos'; }
  }
}

function exportOrdersToCsv() {
  const rows = typeof filteredOrders === 'function' ? filteredOrders() : [];
  if (!rows.length) {
    notify('No hay registros visibles para exportar.', 'warn');
    return;
  }
  const csvEscape = (val) => {
    const str = String(val ?? '').replace(/\r?\n/g, ' ').trim();
    return `"${str.replace(/"/g, '""')}"`;
  };
  let headers = [];
  let mapped = [];
  const kind = activeOrderDetailKind;
  if (kind === 'residential') {
    headers = ['Folio', 'Zona', 'Pueblo', 'Cliente', 'Teléfono', 'Serie Módem', 'IP', 'Tipo', 'Corte', 'Equipos', 'Costo', 'Técnico', 'Estado', 'Fecha'];
    mapped = rows.map(w => {
      const r = w.technicianReport?.residentialInstallation || {};
      const cost = r.installationCost === 'N/A' ? 'N/A' : (r.installationCost != null && r.installationCost !== '' ? `$${r.installationCost}` : '');
      return [
        getOrderFolio(w),
        getZoneLabel(r.zoneId || w.region) || '',
        r.town || getOrderPlace(w),
        r.customerName || w.clientName || '',
        r.phone || w.clientPhone || '',
        r.serialNumber || '',
        r.ip || 'Sin asignar',
        r.serviceType || '',
        r.cutoff || '',
        r.equipmentCount || '',
        cost,
        r.technician || w.technicianReport?.completedByName || '',
        getOrderStatusMeta(w).label,
        r.installationDate || formatOrderDate(w.completedAt || w.createdAt)
      ];
    });
  } else if (kind === 'network') {
    headers = ['Folio', 'Zona', 'Lugar', 'Cliente', 'Teléfono', 'Categoría', 'Detalle', 'Asignado a', 'Resuelto por', 'Prioridad', 'Estado', 'Fecha y hora'];
    mapped = rows.map(w => [
      getOrderFolio(w),
      getZoneLabel(getOrderTarget(w).zone || w.region) || '',
      getOrderPlace(w),
      w.clientName || '',
      w.clientPhone || '',
      orderCategoryLabel(getOrderCategory(w)),
      w.description || w.title || '',
      w.assignedUserName || '',
      w.technicianReport?.completedByName || w.attentionSolvedByName || w.completedByName || '',
      pl(w.priority || 'media'),
      getOrderStatusMeta(w).label,
      `${formatOrderDate(w.createdAt || w.updatedAt)} ${formatOrderTime(w.createdAt || w.updatedAt)}`
    ]);
  } else {
    headers = ['Folio', 'Zona', 'Lugar', 'Antena', 'Pueblo', 'Cliente', 'Categoría', 'Detalle', 'Prioridad', 'Estado', 'Técnico', 'Fecha'];
    mapped = rows.map(w => [
      getOrderFolio(w),
      getZoneLabel(getOrderTarget(w).zone || w.region) || '',
      getOrderPlace(w),
      w.equipmentName || '',
      w.nodeName || w.town || '',
      w.clientName || '',
      orderCategoryLabel(getOrderCategory(w)),
      w.description || w.title || '',
      pl(w.priority || 'media'),
      getOrderStatusMeta(w).label,
      w.technicianReport?.completedByName || '',
      formatOrderDate(w.createdAt || w.updatedAt)
    ]);
  }
  const csvBody = [headers, ...mapped].map(line => line.map(csvEscape).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  const suffix = kind === 'residential' ? `residenciales-${residentialView || 'lista'}` : kind;
  link.href = url;
  link.download = `wifimex-${suffix}-${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  notify(`Exportados ${rows.length} registros a CSV.`, 'ok');
}

function buildOrderDetailSheetData(order) {
  const report = order.technicianReport || {};
  const r = report.residentialInstallation || null;
  const folio = getOrderFolio(order);
  const statusMeta = getOrderStatusMeta(order);
  const zoneLabel = typeof getZoneLabel === 'function'
    ? (getZoneLabel(r?.zoneId || (typeof getOrderTarget === 'function' ? getOrderTarget(order)?.zone : '') || order.region) || 'Sin zona')
    : (order.region || 'Sin zona');
  const place = typeof getOrderPlace === 'function' ? getOrderPlace(order) : (order.town || order.nodeName || 'Sin localidad');
  const catLabel = typeof orderCategoryLabel === 'function' ? orderCategoryLabel(getOrderCategory(order)) : (order.category || 'Detalle');
  const detailText = typeof getWorkOrderRequestedText === 'function' ? getWorkOrderRequestedText(order, catLabel) : (order.description || order.title || '');
  const client = r?.customerName || order.clientName || 'Sin cliente';
  const phone = r?.phone || order.clientPhone || order.phone || report.phone || 'Sin número';
  const completedAt = order.completedAt || report.completedAt || '';
  const formatSheetDateTime = dateVal => {
    if (!dateVal) return '';
    const datePart = formatOrderDate(dateVal);
    if (!datePart || datePart === '-') return '';
    const rawStr = String(dateVal).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawStr)) return datePart;
    const timePart = typeof formatOrderTime === 'function' ? formatOrderTime(dateVal) : '';
    return timePart ? `${datePart} · ${timePart}` : datePart;
  };
  const diagText = report.comment || report.notes || report.solution || report.reason || report.observations || report.unresolvableReason || '';
  const materials = Array.isArray(report.materialItems) ? report.materialItems : [];
  const photos = (typeof getOrderReportPhotos === 'function' ? getOrderReportPhotos(order) : []).slice(0, 6);
  const followUps = (Array.isArray(order.followUps) ? order.followUps : []).filter(item => item && item.action !== 'viewed').slice(-12);

  const rawRows = [
    ['Zona', zoneLabel],
    ['Lugar / Pueblo', place],
    ['Antena', order.equipmentName],
    ['Categoría', catLabel],
    ['Prioridad', typeof pl === 'function' ? pl(order.priority || 'media') : (order.priority || '')],
    ['Cliente', client],
    ['Teléfono', phone],
    ['Detalle / Solicitud', detailText],
    ['Asignado a', order.assignedUserName],
    ['Creado por', order.createdByName || order.createdBy],
    ['Fecha de registro', formatSheetDateTime(order.createdAt || order.updatedAt)],
    ['Fecha de conclusión', completedAt ? formatSheetDateTime(completedAt) : ''],
    ['Diagnóstico / Comentario técnico', diagText]
  ];
  if (r) {
    rawRows.push(
      ['Serie del módem', r.serialNumber],
      ['IP asignada', r.ip],
      ['Contraseña WiFi', r.wifiPassword],
      ['Tipo de pago', r.serviceType],
      ['Costo de instalación', r.installationCost === 'N/A' ? 'N/A' : (r.installationCost != null && r.installationCost !== '' ? `$${r.installationCost}` : '')],
      ['Equipos instalados', r.equipmentCount],
      ['Día de corte', r.cutoff],
      ['Fecha de instalación', r.installationDate],
      ['Técnico que instaló', r.technician || report.completedByName],
      ['Ubicación', r.location || order.detailLocation],
      ['Comentarios', r.comment]
    );
  }
  const rows = rawRows
    .map(([label, value]) => [label, value == null ? '' : String(value).trim()])
    .filter(([, value]) => value !== '');

  return {
    folio,
    statusLabel: statusMeta.label || order.status || 'Pendiente',
    statusKey: String(order.status || '').toLowerCase(),
    isUnresolvable: typeof isConfirmedUnresolvableOrder === 'function'
      ? isConfirmedUnresolvableOrder(order)
      : (order.status === 'no_realizado' || Boolean(order.unresolvable)),
    isCompleted: order.status === 'completada',
    generatedAtText: new Date().toLocaleString('es-MX'),
    rows,
    materials: materials.map(m => `${m.name || m.materialName || 'Material'} — ${m.quantity ?? m.qty ?? 1} ${m.unit || ''}`.trim()),
    followUps: followUps.map(f => ({
      author: String(f.byName || f.by || 'Usuario').trim(),
      at: formatSheetDateTime(f.at || f.ts || ''),
      note: String(f.note || f.label || f.action || '').trim()
    })),
    photos
  };
}

function wrapOrderSheetCanvasLines(ctx, text, maxWidth) {
  const paragraphs = String(text || '').replace(/\r/g, '').split('\n');
  const lines = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      if (lines.length && lines[lines.length - 1] !== '') lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        if (ctx.measureText(word).width <= maxWidth) {
          current = word;
        } else {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : ['--'];
}

async function loadOrderSheetImage(src) {
  if (!src) return null;
  let objectUrl = '';
  try {
    let imgSrc = src;
    if (!/^data:/i.test(src)) {
      const res = await fetch(src, { credentials: 'include', cache: 'no-store' });
      if (res.ok) {
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        imgSrc = objectUrl;
      }
    }
    return await new Promise(resolve => {
      const img = new Image();
      if (/^https?:/i.test(imgSrc)) img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (objectUrl) { try { URL.revokeObjectURL(objectUrl); } catch (_) {} }
        resolve(img);
      };
      img.onerror = () => {
        if (objectUrl) { try { URL.revokeObjectURL(objectUrl); } catch (_) {} }
        resolve(null);
      };
      img.src = imgSrc;
    });
  } catch (_) {
    if (objectUrl) { try { URL.revokeObjectURL(objectUrl); } catch (_) {} }
    return null;
  }
}

async function createOrderDetailSheetImage(order) {
  const sheet = buildOrderDetailSheetData(order);
  const width = 1040;
  const padX = 36;
  const innerW = width - padX * 2;
  const colLabelW = Math.round(innerW * 0.29);
  const colValueW = innerW - colLabelW;
  const cellPadX = 14;
  const cellPadY = 12;
  const lineHeight = 23;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  mctx.font = '600 16px "Inter", Arial, sans-serif';

  const rowLayouts = sheet.rows.map(([label, value]) => {
    mctx.font = '700 15px "Inter", Arial, sans-serif';
    const labelLines = wrapOrderSheetCanvasLines(mctx, label, colLabelW - cellPadX * 2);
    mctx.font = '500 16px "Inter", Arial, sans-serif';
    const valueLines = wrapOrderSheetCanvasLines(mctx, value, colValueW - cellPadX * 2);
    const maxLines = Math.max(labelLines.length, valueLines.length);
    const height = Math.max(46, maxLines * lineHeight + cellPadY * 2);
    return { labelLines, valueLines, height };
  });

  mctx.font = '500 15px "Inter", Arial, sans-serif';
  const matLines = sheet.materials.map(text => wrapOrderSheetCanvasLines(mctx, `• ${text}`, innerW - 18));
  const followUpLines = sheet.followUps.map(f => wrapOrderSheetCanvasLines(mctx, `• ${f.author} (${f.at}): ${f.note}`, innerW - 18));
  const loadedPhotos = sheet.photos.length ? (await Promise.all(sheet.photos.map(loadOrderSheetImage))).filter(Boolean) : [];

  let totalH = 34 + 78 + 20; // top margin + header + gap
  totalH += rowLayouts.reduce((sum, r) => sum + r.height, 0) + 18;
  if (matLines.length) {
    totalH += 34 + matLines.reduce((sum, lines) => sum + lines.length * 22 + 6, 0) + 16;
  }
  if (followUpLines.length) {
    totalH += 34 + followUpLines.reduce((sum, lines) => sum + lines.length * 22 + 6, 0) + 16;
  }
  if (loadedPhotos.length) {
    const gridRows = Math.ceil(loadedPhotos.length / 3);
    totalH += 36 + gridRows * 214 + Math.max(0, gridRows - 1) * 14 + 20;
  }
  totalH += 56; // footer + bottom margin

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.max(480, totalH);
  const ctx = canvas.getContext('2d');

  // Fondo blanco limpio estilo ficha impresa
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Encabezado
  let y = 34;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0284c7';
  ctx.font = '800 28px "Manrope", Arial, sans-serif';
  ctx.fillText('WiFi-MEX · Ficha de Servicio', padX, y);
  ctx.fillStyle = '#475569';
  ctx.font = '500 15px "Inter", Arial, sans-serif';
  ctx.fillText(`Generada el ${sheet.generatedAtText}`, padX, y + 36);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 24px "Manrope", Arial, sans-serif';
  ctx.fillText(sheet.folio, width - padX, y);

  // Píldora de estado
  ctx.font = '700 14px "Inter", Arial, sans-serif';
  const pillW = Math.ceil(ctx.measureText(sheet.statusLabel).width + 26);
  const pillH = 28;
  const pillX = width - padX - pillW;
  const pillY = y + 34;
  ctx.fillStyle = sheet.isUnresolvable ? '#fee2e2' : (sheet.isCompleted ? '#dcfce7' : '#e0f2fe');
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(pillX, pillY, pillW, pillH, 14);
  else ctx.rect(pillX, pillY, pillW, pillH);
  ctx.fill();
  ctx.fillStyle = sheet.isUnresolvable ? '#b91c1c' : (sheet.isCompleted ? '#15803d' : '#0369a1');
  ctx.textAlign = 'center';
  ctx.fillText(sheet.statusLabel, pillX + pillW / 2, pillY + 7);
  ctx.textAlign = 'left';

  y += 74;
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(padX, y, innerW, 3);
  y += 22;

  // Tabla de campos (mismo formato que la ficha)
  rowLayouts.forEach(row => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(padX, y, colLabelW, row.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(padX + colLabelW, y, colValueW, row.height);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.strokeRect(padX + 0.5, y + 0.5, colLabelW, row.height);
    ctx.strokeRect(padX + colLabelW + 0.5, y + 0.5, colValueW - 1, row.height);

    ctx.fillStyle = '#334155';
    ctx.font = '700 15px "Inter", Arial, sans-serif';
    row.labelLines.forEach((line, idx) => {
      ctx.fillText(line, padX + cellPadX, y + cellPadY + idx * lineHeight);
    });

    ctx.fillStyle = '#0f172a';
    ctx.font = '500 16px "Inter", Arial, sans-serif';
    row.valueLines.forEach((line, idx) => {
      ctx.fillText(line, padX + colLabelW + cellPadX, y + cellPadY + idx * lineHeight);
    });

    y += row.height;
  });

  y += 18;
  const drawSectionHeading = title => {
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(padX, y + 2, 4, 20);
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 17px "Manrope", Arial, sans-serif';
    ctx.fillText(title, padX + 12, y + 2);
    y += 32;
  };

  if (matLines.length) {
    drawSectionHeading('Materiales utilizados');
    ctx.fillStyle = '#1e293b';
    ctx.font = '500 15px "Inter", Arial, sans-serif';
    matLines.forEach(lines => {
      lines.forEach(line => { ctx.fillText(line, padX + 12, y); y += 22; });
      y += 6;
    });
    y += 10;
  }

  if (followUpLines.length) {
    drawSectionHeading('Bitácora reciente');
    ctx.fillStyle = '#1e293b';
    ctx.font = '500 15px "Inter", Arial, sans-serif';
    followUpLines.forEach(lines => {
      lines.forEach(line => { ctx.fillText(line, padX + 12, y); y += 22; });
      y += 6;
    });
    y += 10;
  }

  if (loadedPhotos.length) {
    drawSectionHeading(`Evidencias adjuntas (${loadedPhotos.length})`);
    const cols = 3;
    const gap = 14;
    const cellW = Math.floor((innerW - gap * (cols - 1)) / cols);
    const cellH = 214;
    loadedPhotos.forEach((img, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = padX + col * (cellW + gap);
      const cy = y + row * (cellH + gap);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x, cy, cellW, cellH);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, cy + 0.5, cellW - 1, cellH - 1);
      const padImg = 6;
      const maxW = cellW - padImg * 2;
      const maxH = cellH - padImg * 2;
      const scale = Math.min(maxW / img.width, maxH / img.height);
      const dw = Math.max(1, Math.round(img.width * scale));
      const dh = Math.max(1, Math.round(img.height * scale));
      ctx.drawImage(img, x + Math.round((cellW - dw) / 2), cy + Math.round((cellH - dh) / 2), dw, dh);
    });
    const gridRows = Math.ceil(loadedPhotos.length / cols);
    y += gridRows * cellH + Math.max(0, gridRows - 1) * gap + 18;
  }

  // Pie de comprobante
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(padX, y, innerW, 1);
  y += 12;
  ctx.fillStyle = '#64748b';
  ctx.font = '600 14px "Inter", Arial, sans-serif';
  ctx.fillText('WiFi-MEX NetOps · Comprobante operativo', padX, y);
  ctx.textAlign = 'right';
  ctx.fillText(`Folio ${sheet.folio}`, width - padX, y);
  ctx.textAlign = 'left';

  return { canvas, folio: sheet.folio };
}

async function shareOrderDetailWhatsApp(orderId, triggerBtn = null) {
  let order = (state.workOrders || []).find(w => w.id === orderId && !w.deletedAt);
  if (!order && typeof loadNotificationOrder === 'function') {
    order = await loadNotificationOrder(orderId);
  }
  if (!order) {
    notify('No se encontró la orden para compartir.', 'err');
    return;
  }
  const btn = triggerBtn || document.querySelector('.order-whatsapp-share-btn');
  const originalHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Generando imagen...';
  }
  try {
    const { canvas, folio } = await createOrderDetailSheetImage(order);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('No se pudo generar la imagen de la ficha.');
    const safeFolio = String(folio || orderId).replace(/[^a-zA-Z0-9_-]/g, '-');
    const fileName = `ficha-${safeFolio}.png`;
    let file;
    try {
      file = new File([blob], fileName, { type: 'image/png' });
    } catch (_) {
      file = blob;
      file.name = fileName;
    }

    const isMobile = typeof window !== 'undefined' && (
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '') ||
      (window.innerWidth > 0 && window.innerWidth <= 820)
    );

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      let canShareFile = true;
      if (typeof navigator.canShare === 'function') {
        try { canShareFile = navigator.canShare({ files: [file] }); } catch (_) { canShareFile = true; }
      }
      if (canShareFile) {
        try {
          await navigator.share({ files: [file] });
          return;
        } catch (shareErr) {
          if (shareErr?.name === 'AbortError') return;
        }
      }
    }

    let copiedImage = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem !== 'undefined') {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        copiedImage = true;
      } catch (_) {}
    }

    if (isMobile) {
      notify(copiedImage ? 'Imagen de la ficha copiada. Abre WhatsApp para enviarla.' : 'Abre WhatsApp para compartir la imagen.', 'ok');
      setTimeout(() => { try { window.location.href = 'whatsapp://send'; } catch (_) {} }, 350);
      return;
    }

    if (copiedImage) {
      notify('Imagen de la ficha copiada al portapapeles. Pégala en WhatsApp Web con Ctrl+V.', 'ok');
      setTimeout(() => { try { window.open('https://web.whatsapp.com', '_blank'); } catch (_) {} }, 350);
      return;
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      try { document.body.removeChild(link); } catch (_) {}
      try { URL.revokeObjectURL(url); } catch (_) {}
    }, 2000);
    notify('Imagen de la ficha descargada para enviarla por WhatsApp Web.', 'ok');
    setTimeout(() => { try { window.open('https://web.whatsapp.com', '_blank'); } catch (_) {} }, 350);
  } catch (err) {
    if (err?.name !== 'AbortError') notify(err?.message || 'No se pudo compartir la imagen de la ficha.', 'err');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalHtml;
    }
  }
}

function renderOrderFooterActions(order) {
  if (order.detailKind !== 'network') {
    const canEditIpFooter = order.detailKind === 'residential' && order.category === 'instalacion_residencial' && typeof userHasRole === 'function' && userHasRole('administrador', 'admin', 'soporte');
    return `
      <div class="order-report-footer-actions">
        <div class="footer-actions-left">
          ${canEditIpFooter ? `<button type="button" class="btn bc" onclick="openEditResidentialIpModal('${orderEscape(order.id)}')">✎ Editar IP / Serie</button>` : ''}
        </div>
        <div class="footer-actions-right">
          <button type="button" class="btn order-whatsapp-share-btn" onclick="shareOrderDetailWhatsApp('${orderEscape(order.id)}', this)" title="Generar imagen de la ficha y enviar por WhatsApp"><svg class="ui-svg-icon btn-action-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.8a8.5 8.5 0 0 1-12.6 7.4L3 20l.9-4.7a8.5 8.5 0 1 1 16.6-3.5Z"/><path d="M8.3 8.2c.2-.5.5-.5.8-.5h.5c.2 0 .4.1.5.4l.7 1.6c.1.2.1.4-.1.6l-.5.6c-.2.2-.2.4 0 .6.5.8 1.2 1.4 2 1.8.2.1.4.1.6-.1l.7-.8c.2-.2.4-.2.6-.1l1.5.7c.2.1.4.3.4.5 0 .4-.2 1-.6 1.3-.4.4-1.1.7-1.9.5-1-.2-2.2-.8-3.4-1.8-1-.9-1.7-2-1.9-2.9-.2-1 .1-1.8.5-2.4Z"/></svg> Enviar por WhatsApp</button>
          <button type="button" class="btn bgh" onclick="requestCloseOrderReport()">Cerrar</button>
        </div>
      </div>
    `;
  }

  const currentUser = getCurrentUser();
  const isSoporte = userHasRole('soporte');
  const isAtencion = userHasRole('atencion_clientes');
  const isAdmin = userHasRole('administrador', 'admin');
  const isCompleted = order.status === 'completada';
  const isUnresolvablePending = order.status === 'no_realizado';
  const rowReported = isCompleted || isUnresolvablePending;
  const isSentToAttention = isNetworkSupportToAttention(order);

  const isCreator = typeof isOrderCreator === 'function' ? isOrderCreator(order, currentUser) : (
    Boolean(currentUser && (
      (order.createdById && String(order.createdById).trim() === String(currentUser.id).trim()) ||
      (order.createdByUsername && String(order.createdByUsername).toLowerCase().trim() === String(currentUser.username || '').toLowerCase().trim()) ||
      (order.createdByName && String(order.createdByName).toLowerCase().trim() === String(currentUser.name || '').toLowerCase().trim())
    ))
  );

  let canReopen = false;
  if (isCompleted) {
    canReopen = isAdmin || isCreator || (isSentToAttention ? isSoporte : isAtencion);
  }

  const isAssignedToOther = (order.assignedUserId || order.assignedUserName) && !isOrderAssignedToUser(order, currentUser);
  const isCheckingByOther = order.reviewOpenedById && order.reviewOpenedById !== currentUser.id;
  const targetArea = isSentToAttention ? 'atencion_clientes' : 'soporte';
  const belongsToAttention = targetArea === 'atencion_clientes';
  const allowedRoleToRetake = isAdmin || (belongsToAttention
    ? (isAtencion && !isSoporte)
    : (isSoporte && !isAtencion));
  const canRetake = typeof canUserRetakeNetworkOrder === 'function'
    ? canUserRetakeNetworkOrder(order, currentUser)
    : (!rowReported && allowedRoleToRetake && (isAssignedToOther || isCheckingByOther || !order.assignedUserId));

  const closureStatus = getOrderClosureStatus(order);
  const physStatus = getPhysicalDerivationStatus(order);
  const sentPhysicalInfo = getOrderSentToPhysicalInfo(order);
  const canDeclareUnres = canRoleDeclareUnresolvable(order);
  const canConfirmUnres = canRoleConfirmUnresolvable(order);

  let physicalActionHtml = '';
  if (!isCompleted) {
    if (physStatus.pending) {
      const canConfirmPhys = physStatus.proposedBy === 'soporte' ? (isAtencion || isAdmin) : (isSoporte || isAdmin);
      const targetHint = physStatus.targetType === 'torre'
        ? (physStatus.targetName ? ` · Torre: ${physStatus.targetName}` : ' · Torre')
        : (physStatus.targetName ? ` · Pueblo: ${physStatus.targetName}` : ' · Pueblo');
      if (canConfirmPhys) {
        physicalActionHtml = `
          <button type="button" class="btn net-btn-physical net-btn-physical-confirm" onclick="confirmSendNetworkToPhysical('${order.id}')" title="Confirmar acuerdo para enviar a Detalles Físicos (${orderEscape(physStatus.targetType === 'torre' ? 'Torre' : 'Pueblo')})">
            <svg class="btn-action-svg" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg> Aceptar pase a Físicos
          </button>
          <button type="button" class="btn net-btn-unresolvable" onclick="rejectSendNetworkToPhysical('${order.id}')" title="Mantener este caso en Detalles de Red">
            Rechazar pase
          </button>
        `;
      } else {
        physicalActionHtml = `
          <span class="closure-badge waiting" style="background:#f5f3ff;color:#6d28d9;border:1px solid #ddd6fe;">Pase a Físicos propuesto${orderEscape(targetHint)} · Espera acuerdo</span>
        `;
      }
    } else {
      physicalActionHtml = `
        <button type="button" class="btn net-btn-physical" onclick="openInsertPhysicalRecordModal('${order.id}')" title="Proponer o registrar un detalle físico en pueblo o torre vinculado a este caso">
          <svg class="btn-action-svg" viewBox="0 0 24 24"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg> Registrar detalle físico
        </button>
      `;
    }
  }

  let unresolvableActionHtml = '';
  if (!isCompleted && !isUnresolvablePending && canDeclareUnres) {
    unresolvableActionHtml = `
      <button type="button" class="btn net-btn-unresolvable" onclick="openUnresolvableNetworkModal('${order.id}')" title="Notificar como no realizable (la otra parte deberá confirmar)">
        <svg class="btn-action-svg" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg> No realizable
      </button>
    `;
  }

  let closureButtonsHtml = '';
  if (isCompleted) {
    closureButtonsHtml = `
      ${sentPhysicalInfo.sent ? renderSentToPhysicalBadge(order, { showTarget: true }) : ''}
      <span class="closure-badge ${isConfirmedUnresolvableOrder(order) ? 'unresolvable' : 'completed'}">${isConfirmedUnresolvableOrder(order) ? 'No realizable · Cerrado' : 'Concluido por ambas partes'}</span>
      ${canReopen ? `
        <button type="button" class="btn order-reopen-action" style="min-height:34px;padding:0 14px;font-size:12px;font-weight:800;gap:6px;" onclick="reopenCompletedWO('${order.id}')" title="Reabrir detalle para nueva atención">
          ${orderActionIcon('reopen')} Reabrir detalle
        </button>
      ` : ''}
    `;
  } else if (isUnresolvablePending) {
    if (canConfirmUnres) {
      closureButtonsHtml = `
        <button type="button" class="btn net-btn-return" onclick="openReturnNetworkModal('${order.id}')" title="Devolver caso con observaciones para continuar la atención">
          <svg class="btn-action-svg" viewBox="0 0 24 24"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg> Devolver
        </button>
        <button type="button" class="btn net-btn-confirm" style="background:linear-gradient(135deg,#dc2626,#b91c1c);border-color:#b91c1c;" onclick="confirmNetworkUnresolvableConcluded('${order.id}')" title="Confirmar que no se puede realizar y concluir el caso">
          <svg class="btn-action-svg" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg> Confirmar no realizable
        </button>
      `;
    } else {
      closureButtonsHtml = `
        <span class="closure-badge waiting" style="background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;">No realizable enviado · Espera a ${isSentToAttention ? 'Soporte' : 'Atención'}</span>
      `;
    }
  } else {
    // REGLA INSTITUCIONAL:
    // Si el detalle fue asignado a Atención (isSentToAttention):
    //   - Atención manda a concluir.
    //   - Soporte no puede retomar ni enviar a concluir; solo confirma y cierra una vez que Atención lo envió.
    // Si el detalle fue asignado a Soporte (!isSentToAttention):
    //   - Soporte manda a concluir.
    //   - Atención no puede retomar ni enviar a concluir; solo confirma satisfacción y cierra una vez que Soporte lo envió.
    if (isSentToAttention) {
      if (closureStatus.attentionConfirmed || order.status === 'resuelto_soporte') {
        if (isSoporte || isAdmin) {
          closureButtonsHtml = `
            <button type="button" class="btn net-btn-return" onclick="openReturnNetworkModal('${order.id}')" title="Devolver caso a Atención a clientes con observaciones">
              <svg class="btn-action-svg" viewBox="0 0 24 24"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg> Devolver
            </button>
            <button type="button" class="btn net-btn-confirm" onclick="confirmTwoPartyClosure('${order.id}')" title="Confirmar solución y concluir caso formalmente">
              <svg class="btn-action-svg" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg> Confirmar y cerrar
            </button>
          `;
        } else {
          closureButtonsHtml = `
            <span class="closure-badge waiting">Enviado a concluir · Espera a Soporte</span>
          `;
        }
      } else {
        if (isAtencion || isAdmin) {
          closureButtonsHtml = `
            <button type="button" class="btn net-btn-resolve" onclick="proposeTwoPartyClosure('${order.id}')" title="Mandar a concluir este caso a Soporte técnico">
              <svg class="btn-action-svg" viewBox="0 0 24 24"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg> Mandar a concluir
            </button>
          `;
        } else {
          closureButtonsHtml = `
            <span class="closure-badge waiting">En proceso por Atención a clientes</span>
          `;
        }
      }
    } else {
      if (closureStatus.supportConfirmed || order.status === 'resuelto_soporte') {
        if (isAtencion || isAdmin) {
          closureButtonsHtml = `
            <button type="button" class="btn net-btn-return" onclick="openReturnNetworkModal('${order.id}')" title="Devolver reporte a Soporte técnico con observaciones">
              <svg class="btn-action-svg" viewBox="0 0 24 24"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg> Devolver
            </button>
            <button type="button" class="btn net-btn-confirm" onclick="confirmTwoPartyClosure('${order.id}')" title="Confirmar satisfacción del cliente y concluir caso">
              <svg class="btn-action-svg" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg> Confirmar y cerrar
            </button>
          `;
        } else {
          closureButtonsHtml = `
            <span class="closure-badge waiting">Cierre propuesto · Espera a Atención</span>
          `;
        }
      } else {
        if (isSoporte || isAdmin) {
          closureButtonsHtml = `
            <button type="button" class="btn net-btn-resolve" onclick="proposeTwoPartyClosure('${order.id}')" title="Registrar solución técnica y mandar a concluir">
              <svg class="btn-action-svg" viewBox="0 0 24 24"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg> Mandar a concluir
            </button>
          `;
        } else {
          closureButtonsHtml = `
            <span class="closure-badge waiting">En atención por Soporte técnico</span>
          `;
        }
      }
    }
  }

  return `
    <div class="order-report-footer-actions">
      <div class="footer-actions-left">
        ${canRetake ? `
          <button type="button" class="btn net-btn-retake" onclick="takeOverAndJoinChat('${order.id}')" title="Asignarme la atención de este caso">
            <svg class="btn-action-svg" viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg> Retomar caso
          </button>
        ` : ''}
        ${!isCompleted && ((isSentToAttention && (isSoporte || isAdmin)) || (!isSentToAttention && (isAtencion || isAdmin))) ? `
          <button type="button" class="btn net-btn-reassign" onclick="openReassignNetworkOrder('${order.id}')" title="Reasignar responsable del caso">
            ⇄ Reasignar
          </button>
        ` : ''}
        ${physicalActionHtml}
        ${unresolvableActionHtml}
      </div>
      <div class="footer-actions-right">
        ${closureButtonsHtml}
        <button type="button" class="btn order-whatsapp-share-btn" onclick="shareOrderDetailWhatsApp('${orderEscape(order.id)}', this)" title="Generar imagen de la ficha y enviar por WhatsApp"><svg class="ui-svg-icon btn-action-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.8a8.5 8.5 0 0 1-12.6 7.4L3 20l.9-4.7a8.5 8.5 0 1 1 16.6-3.5Z"/><path d="M8.3 8.2c.2-.5.5-.5.8-.5h.5c.2 0 .4.1.5.4l.7 1.6c.1.2.1.4-.1.6l-.5.6c-.2.2-.2.4 0 .6.5.8 1.2 1.4 2 1.8.2.1.4.1.6-.1l.7-.8c.2-.2.4-.2.6-.1l1.5.7c.2.1.4.3.4.5 0 .4-.2 1-.6 1.3-.4.4-1.1.7-1.9.5-1-.2-2.2-.8-3.4-1.8-1-.9-1.7-2-1.9-2.9-.2-1 .1-1.8.5-2.4Z"/></svg> Enviar por WhatsApp</button>
        <button type="button" class="btn bgh net-btn-close-chat" onclick="requestCloseOrderReport()" title="Cerrar ventana">Cerrar</button>
      </div>
    </div>
  `;
}

async function sendOrderChatMessage(orderId) {
  let order = (state.workOrders || []).find(x => x.id === orderId && !x.deletedAt);
  if (!order && typeof findOrFetchWorkOrder === 'function') {
    order = await findOrFetchWorkOrder(orderId);
  }
  if (!order) return notify('No se encontró el detalle.', 'err');

  // REGLA: mientras el detalle esté concluido no se puede seguir conversando hasta que se vuelva a abrir
  if (order.status === 'completada') {
    return notify('El detalle está concluido. Debe reabrirse para continuar la conversación.', 'warn');
  }

  const currentUser = getCurrentUser();
  if (typeof isUserInCase === 'function' && !isUserInCase(order, currentUser)) {
    return notify('Solo los involucrados en este caso pueden enviar mensajes. Puedes presionar "Retomar caso" para participar.', 'warn');
  }

  const input = document.getElementById('order-chat-input');
  const text = (input?.value || '').trim();
  const photo = orderChatAttachedPhoto || '';

  if (!text && !photo) {
    if (input) input.focus();
    return notify('Por favor escribe un mensaje para enviar.', 'warn');
  }

  const userName = currentUser.name || currentUser.username || 'Usuario';
  const userRole = currentUser.role || (userHasRole('soporte') ? 'soporte' : (userHasRole('atencion_clientes') ? 'atencion_clientes' : 'administrador'));
  const now = new Date().toISOString();

  const msgEntry = {
    id: gid('cmsg'),
    action: 'chat_message',
    label: 'Mensaje',
    note: text,
    at: now,
    byId: currentUser.id || '',
    byUserId: currentUser.id || '',
    byName: userName,
    byRole: userRole,
    photos: photo ? [photo] : []
  };

  order.followUps = [...(Array.isArray(order.followUps) ? order.followUps : []), msgEntry].slice(-60);
  order.updatedAt = now;
  order.updatedById = currentUser.id || '';

  if (order.status === 'resuelto_soporte' || order.status === 'devuelto_soporte' || order.status === 'pendiente') {
    order.status = 'en_revision';
  }

  // Solo quien pertenece al área que debe resolver queda como "atendiendo" (nunca la contraparte)
  if (!order.reviewOpenedById && !userHasRole('administrador', 'admin') && (typeof userCanActOnNetworkTarget !== 'function' || userCanActOnNetworkTarget(order, currentUser))) {
    order.reviewOpenedById = currentUser.id || '';
    order.reviewOpenedByName = userName;
    order.reviewOpenedAt = now;
  }

  if (input) input.value = '';
  orderChatAttachedPhoto = '';
  const preview = document.getElementById('order-chat-photo-preview');
  if (preview) {
    preview.style.display = 'none';
    preview.innerHTML = '';
  }

  updateOrderChatLive(order);
  renderWOs();

  setUpdatedAudit(order, 'envió mensaje en detalle de red');
  const auditStart = Array.isArray(state.auditLog) ? state.auditLog.length : 0;
  const ok = await saveRecordWithAudit('workOrders', order, auditStart);

  if (ok) {
    try {
      if (typeof broadcastNetworkOrderChange === 'function') {
        broadcastNetworkOrderChange(order, 'chat_message', {
          messageId: msgEntry.id,
          messageText: text || (photo ? 'Imagen adjunta' : ''),
          hasPhoto: !!photo,
          senderName: userName,
          senderId: currentUser.id || '',
          senderRole: userRole
        });
      }
    } catch (e) {
      console.warn('broadcast error:', e);
    }
  }

  const activeInput = document.getElementById('order-chat-input');
  if (activeInput) activeInput.focus();
}

function setOrderChatAttachedPhoto(dataUrl) {
  if (!dataUrl) return;
  orderChatAttachedPhoto = dataUrl;
  const preview = document.getElementById('order-chat-photo-preview');
  if (preview) {
    preview.style.display = 'flex';
    preview.innerHTML = `
      <div style="position:relative;display:inline-block;">
        <img src="${orderChatAttachedPhoto}" style="max-height:60px;max-width:90px;border-radius:6px;border:1px solid #cbd5e1;object-fit:cover;cursor:zoom-in;" onclick="openEvidenceGallery([orderChatAttachedPhoto], 0)" title="Clic para ampliar">
        <button type="button" onclick="removeOrderChatAttachedPhoto()" style="position:absolute;top:-6px;right:-6px;width:18px;height:18px;background:#ef4444;color:#fff;border:none;border-radius:50%;cursor:pointer;font-size:11px;display:grid;place-items:center;">✕</button>
      </div>
      <span style="font-size:11px;color:#64748b;">Imagen adjunta lista para enviar con el mensaje</span>
    `;
  }
}

async function attachOrderChatImageFile(file, fromPaste = false) {
  if (!file || !file.type || !file.type.startsWith('image/')) {
    return notify('Por favor selecciona un archivo de imagen válido.', 'warn');
  }
  try {
    let dataUrl = '';
    if (typeof compressWOEvidenceImage === 'function') {
      dataUrl = await compressWOEvidenceImage(file);
    }
    if (!dataUrl) {
      dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = ev => resolve(ev.target?.result || '');
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    }
    if (dataUrl) {
      setOrderChatAttachedPhoto(dataUrl);
      if (fromPaste) notify('Imagen pegada lista para enviar en el chat.', 'ok');
      document.getElementById('order-chat-input')?.focus();
    }
  } catch (err) {
    notify('No se pudo adjuntar la imagen.', 'err');
  }
}

function handleOrderChatFileSelect(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;
  void attachOrderChatImageFile(file, false);
  if (event?.target) event.target.value = '';
}

function removeOrderChatAttachedPhoto() {
  orderChatAttachedPhoto = '';
  const fileInput = document.getElementById('order-chat-file');
  if (fileInput) fileInput.value = '';
  const preview = document.getElementById('order-chat-photo-preview');
  if (preview) {
    preview.style.display = 'none';
    preview.innerHTML = '';
  }
}

async function takeOverAndJoinChat(orderId) {
  await takeOverNetworkOrder(orderId);
  openOrderTechnicianReport(orderId);
}

async function proposeTwoPartyClosure(orderId) {
  let order = (state.workOrders || []).find(x => x.id === orderId && !x.deletedAt);
  if (!order && typeof findOrFetchWorkOrder === 'function') {
    order = await findOrFetchWorkOrder(orderId);
  }
  if (!order) return notify('No se encontró el detalle.', 'err');

  const currentUser = getCurrentUser();
  const isSoporte = userHasRole('soporte');
  const isAtencion = userHasRole('atencion_clientes');
  const isAdmin = userHasRole('administrador', 'admin');
  const isSentToAttention = isNetworkSupportToAttention(order);

  if (isSentToAttention) {
    if (!isAtencion && !isAdmin) {
      return notify('Acción restringida: Este detalle está asignado a Atención a clientes. Solo Atención puede mandar a concluir.', 'warn');
    }
    const note = await askReasonPrompt({
      title: 'Mandar a concluir caso',
      message: 'Indica el motivo o confirmación para mandar a concluir este caso a Soporte técnico:',
      placeholder: 'Ej. Cliente contactado, servicio restablecido y validado...',
      confirmText: 'Mandar a concluir',
      cancelText: 'Cancelar',
      initialValue: ''
    });
    if (!note || !note.trim()) return;

    const now = new Date().toISOString();
    order.status = 'resuelto_soporte';
    order.updatedAt = now;
    order.updatedById = currentUser.id || '';
    order.attentionSolvedAt = now;
    order.attentionSolvedById = currentUser.id || '';
    order.attentionSolvedByName = currentUser.name || currentUser.username || 'Atención a clientes';

    appendSharedNetworkFollowUp(
      order,
      'closure_proposed_atencion',
      'Conclusión enviada por Atención a clientes',
      note.trim()
    );

    setUpdatedAudit(order, 'envió a concluir detalle de red');
    updateOrderChatLive(order);
    renderWOs();

    const auditStart = Array.isArray(state.auditLog) ? state.auditLog.length : 0;
    await saveRecordWithAudit('workOrders', order, auditStart);

    try {
      if (typeof broadcastNetworkOrderChange === 'function') {
        broadcastNetworkOrderChange(order, 'resolved');
      }
    } catch (e) { }

    notify('Caso enviado a concluir. En espera de confirmación de Soporte técnico.', 'ok');
    updateOrderChatLive(order);
    renderWOs();
    if (_closingChatAfterResolution) {
      _closingChatAfterResolution = false;
      closeOrderReportModalDirectly();
    }
  } else {
    if (!isSoporte && !isAdmin) {
      return notify('Acción restringida: Este reporte está en manos de Soporte técnico. Solo Soporte puede mandar a concluir.', 'warn');
    }
    openResolveNetworkModal(orderId);
  }
}

async function confirmTwoPartyClosure(orderId) {
  let order = (state.workOrders || []).find(x => x.id === orderId && !x.deletedAt);
  if (!order && typeof findOrFetchWorkOrder === 'function') {
    order = await findOrFetchWorkOrder(orderId);
  }
  if (!order) return notify('No se encontró el detalle.', 'err');

  const currentUser = getCurrentUser();
  const userName = currentUser.name || currentUser.username || 'Usuario';
  const isSoporte = userHasRole('soporte');
  const isAtencion = userHasRole('atencion_clientes');

  const confirmed = await askConfirmation({
    title: '¿Confirmar cierre del caso?',
    message: 'Se confirmará la conformidad del servicio y el detalle quedará oficialmente concluido por ambas partes.',
    confirmText: 'Sí, confirmar y cerrar',
    cancelText: 'Cancelar',
    tone: 'ok'
  });
  if (!confirmed) return;

  const now = new Date().toISOString();
  order.status = 'completada';
  order.completedAt = now;
  order.updatedAt = now;
  order.updatedById = currentUser.id || '';

  const confirmAction = isSoporte ? 'closure_confirmed_soporte' : 'closure_confirmed_atencion';
  const roleLabel = isSoporte ? 'Soporte técnico' : (isAtencion ? 'Atención a clientes' : 'Administración');

  appendSharedNetworkFollowUp(
    order,
    confirmAction,
    `Cierre confirmado por ${roleLabel}`,
    `${userName} confirmó la conformidad del servicio. Caso concluido por ambas partes.`
  );

  setUpdatedAudit(order, 'concluyó detalle de red por mutuo acuerdo');
  updateOrderChatLive(order);
  renderWOs();

  const auditStart = Array.isArray(state.auditLog) ? state.auditLog.length : 0;
  const saved = await saveRecordWithAudit('workOrders', order, auditStart);
  if (!saved) return notify('No se pudo guardar el cierre. Intente nuevamente.', 'err');

  try {
    if (typeof broadcastNetworkOrderChange === 'function') {
      broadcastNetworkOrderChange(order, 'confirmed');
    }
  } catch (e) { }

  notify('Detalle concluido satisfactoriamente por ambas partes.', 'ok');
  updateOrderChatLive(order);
  renderWOs();
  if (_closingChatAfterResolution) {
    _closingChatAfterResolution = false;
    closeOrderReportModalDirectly();
  }
}

function updateOrderChatLive(updatedOrder) {
  if (!updatedOrder) return;
  let targetOrder = updatedOrder;
  const existing = (state.workOrders || []).find(x => x.id === updatedOrder.id);
  if (existing && existing !== updatedOrder) {
    Object.assign(existing, updatedOrder);
    targetOrder = existing;
  }
  const modal = document.getElementById('order-tech-report-mo');
  if (modal && modal.classList.contains('open') && currentOrderReportId === targetOrder.id) {
    const messagesBox = document.getElementById('order-chat-messages');
    if (messagesBox) {
      messagesBox.innerHTML = renderOrderChatMessagesHtml(targetOrder);
      messagesBox.scrollTop = messagesBox.scrollHeight;
    }

    const pill = modal.querySelector('.order-chat-status-pill');
    if (pill) {
      pill.innerHTML = getOrderChatStatusBadgeHtml(targetOrder);
    }

    const composerWrap = modal.querySelector('.order-chat-composer-wrap');
    if (composerWrap) {
      const currentUser = getCurrentUser();
      const shouldHaveActiveInput = targetOrder.status !== 'completada' && isUserInCase(targetOrder, currentUser);
      const hasActiveInput = !!composerWrap.querySelector('#order-chat-input');
      if (!shouldHaveActiveInput || !hasActiveInput) {
        composerWrap.innerHTML = renderOrderChatComposerInnerHtml(targetOrder);
        if (shouldHaveActiveInput && orderChatAttachedPhoto) {
          setOrderChatAttachedPhoto(orderChatAttachedPhoto);
        }
      }
    }

    const footerEl = modal.querySelector('.order-report-footer-actions');
    if (footerEl) {
      footerEl.outerHTML = renderOrderFooterActions(targetOrder);
    }

    const essentialStatusEl = modal.querySelector('.order-report-essential-bar .order-report-status');
    if (essentialStatusEl) {
      const statusMeta = getOrderStatusMeta(targetOrder);
      essentialStatusEl.className = `order-report-status ${targetOrder.status === 'completada' ? 'is-completed' : (targetOrder.status === 'resuelto_soporte' ? 'is-resolving' : (targetOrder.status === 'devuelto_soporte' ? 'is-returned' : (targetOrder.status === 'no_realizado' ? 'is-failed' : 'is-pending')))}`;
      essentialStatusEl.textContent = statusMeta.label;
      const statusWrap = essentialStatusEl.parentElement;
      if (statusWrap) {
        statusWrap.querySelectorAll('.order-sent-physical-badge').forEach(el => el.remove());
        const sentHtml = renderSentToPhysicalBadge(targetOrder, { showTarget: true });
        if (sentHtml) essentialStatusEl.insertAdjacentHTML('afterend', sentHtml);
      }
    }
    const headMetaP = modal.querySelector('.order-report-head-main p');
    if (headMetaP) {
      headMetaP.querySelectorAll('.order-sent-physical-badge').forEach(el => el.remove());
      const headSentHtml = renderSentToPhysicalBadge(targetOrder, { compact: true });
      if (headSentHtml) headMetaP.insertAdjacentHTML('beforeend', headSentHtml);
    }

    const essentialItems = modal.querySelectorAll('.order-report-essential-bar .essential-bar-item');
    if (essentialItems[3]) {
      const assignedDiv = essentialItems[3].querySelector('div');
      if (assignedDiv) {
        assignedDiv.innerHTML = targetOrder.assignedUserName
          ? renderUserColorChip(targetOrder.assignedUserName, targetOrder.assignedUserId)
          : '<span style="color:#64748b;font-weight:600;font-size:12px;">Sin asignar</span>';
      }
    }
  }
}

function formatOrderDate(dateVal) {
  if (!dateVal) return '-';
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal);
    return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch (e) {
    return String(dateVal);
  }
}

function formatOrderTime(dateVal) {
  if (!dateVal) return '';
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return '';
  }
}

function getOrderReopenCount(order) {
  if (!order) return 0;
  let count = Number(order.reopenCount) || 0;
  if (Array.isArray(order.followUps)) {
    const followUpsCount = order.followUps.filter(f => f && (f.action === 'reabierto' || f.action === 'reopened')).length;
    count = Math.max(count, followUpsCount);
  }
  if (count === 0 && (order.isReopened || order.reopenedAt)) {
    count = 1;
  }
  return count;
}

function isOrderReopened(order) {
  return getOrderReopenCount(order) > 0;
}

function _orderChatReadStorageKeys(orderId, actor = getCurrentUser()) {
  const keys = [];
  const cleanId = String(orderId || '').trim();
  if (!cleanId) return keys;
  const ids = [...new Set([actor?.id, actor?.username, 'anon'].filter(Boolean).map(v => String(v).trim()))];
  ids.forEach(id => keys.push(`order_chat_read_${id}_${cleanId}`));
  return keys;
}

function _readOrderChatState(orderId, actor = getCurrentUser()) {
  let readAtMs = 0;
  const seenIds = new Set();
  const cleanOrderId = String(orderId || '').trim();
  const keys = _orderChatReadStorageKeys(orderId, actor);
  const mem = typeof window !== 'undefined' ? (window._netOrderChatReadMem = window._netOrderChatReadMem || new Map()) : null;
  if (mem) {
    for (const k of keys) {
      const m = mem.get(k);
      if (m) {
        if (Number(m.readAtMs) > readAtMs) readAtMs = Number(m.readAtMs);
        if (Array.isArray(m.seenIds)) m.seenIds.forEach(id => seenIds.add(String(id)));
      }
    }
    const mc = mem.get(cleanOrderId);
    if (mc) {
      if (Number(mc.readAtMs) > readAtMs) readAtMs = Number(mc.readAtMs);
      if (Array.isArray(mc.seenIds)) mc.seenIds.forEach(id => seenIds.add(String(id)));
    }
  }
  try {
    const rawCompact = typeof localStorage !== 'undefined' ? localStorage.getItem('order_chat_read_compact_v1') : '';
    if (rawCompact) {
      const compact = JSON.parse(rawCompact);
      const entry = compact && cleanOrderId ? compact[cleanOrderId] : null;
      if (Number(entry?.r) > readAtMs) readAtMs = Number(entry.r);
      if (Array.isArray(entry?.s)) entry.s.forEach(id => seenIds.add(String(id)));
    }
  } catch (e) { }
  for (const key of keys) {
    let raw = '';
    try { raw = typeof localStorage !== 'undefined' ? (localStorage.getItem(key) || '') : ''; } catch (e) { raw = ''; }
    if (!raw) continue;
    if (raw.charCodeAt(0) === 123) {
      try {
        const parsed = JSON.parse(raw);
        if (Number(parsed?.readAtMs) > readAtMs) readAtMs = Number(parsed.readAtMs);
        if (Array.isArray(parsed?.seenIds)) parsed.seenIds.forEach(id => seenIds.add(String(id)));
        continue;
      } catch (e) { }
    }
    const ms = new Date(raw).getTime();
    if (Number.isFinite(ms) && ms > readAtMs) readAtMs = ms;
  }
  return { readAtMs, seenIds };
}

function getOrderUnreadMessagesCount(order, actor = getCurrentUser()) {
  if (!order || order.detailKind !== 'network' || !Array.isArray(order.followUps)) return 0;
  const actorId = String(actor?.id || '').toLowerCase().trim();
  const actorUsername = String(actor?.username || '').toLowerCase().trim();
  const actorName = typeof normalizeName === 'function' ? normalizeName(actor?.name || actor?.username || '') : String(actor?.name || actor?.username || '').toLowerCase().trim();
  const { readAtMs, seenIds } = _readOrderChatState(order.id, actor);
  let serverViewedAtMs = 0;
  for (const f of order.followUps) {
    if (!f || String(f.action || '').trim().toLowerCase() !== 'viewed') continue;
    const fId = String(f.byId || f.byUserId || '').toLowerCase().trim();
    const fUser = String(f.byUsername || '').toLowerCase().trim();
    const fName = typeof normalizeName === 'function' ? normalizeName(f.byName || '') : String(f.byName || '').toLowerCase().trim();
    const matchesActor = (actorId && fId && actorId === fId)
      || (actorUsername && fUser && actorUsername === fUser)
      || (actorName && fName && actorName === fName);
    if (!matchesActor) continue;
    const vMs = f.at ? new Date(f.at).getTime() : 0;
    if (Number.isFinite(vMs) && vMs > serverViewedAtMs) serverViewedAtMs = vMs;
  }
  const effectiveReadAtMs = Math.max(readAtMs || 0, serverViewedAtMs);

  return order.followUps.filter(f => {
    if (!f || f.action !== 'chat_message') return false;
    const msgId = f.id ? String(f.id) : '';
    if (msgId && seenIds.has(msgId)) return false;
    const isMine = (actorId && f.byId && String(f.byId).toLowerCase().trim() === actorId)
      || (actorUsername && f.byUsername && String(f.byUsername).toLowerCase().trim() === actorUsername)
      || (actorName && (typeof normalizeName === 'function' ? normalizeName(f.byName || '') : String(f.byName || '').toLowerCase().trim()) === actorName);
    if (isMine) return false;
    const msgTime = f.at ? new Date(f.at).getTime() : 0;
    return msgTime > effectiveReadAtMs;
  }).length;
}

function markOrderChatAsRead(orderId, actor = getCurrentUser(), orderObj = null) {
  if (!orderId) return;
  const cleanOrderId = String(orderId).trim();
  const order = orderObj || (typeof state !== 'undefined' && Array.isArray(state.workOrders) ? state.workOrders.find(w => w.id === cleanOrderId) : null);
  const prev = _readOrderChatState(cleanOrderId, actor);
  let maxMsgMs = Date.now();
  const seenIds = new Set(prev.seenIds);
  if (order && Array.isArray(order.followUps)) {
    for (const f of order.followUps) {
      if (!f || f.action !== 'chat_message') continue;
      if (f.id) seenIds.add(String(f.id));
      const ms = f.at ? new Date(f.at).getTime() : 0;
      if (Number.isFinite(ms) && ms > maxMsgMs) maxMsgMs = ms;
    }
  }
  const nextReadAtMs = Math.max(prev.readAtMs || 0, maxMsgMs);
  const recentIds = [...seenIds].slice(-120);
  const keys = _orderChatReadStorageKeys(cleanOrderId, actor);
  const mem = typeof window !== 'undefined' ? (window._netOrderChatReadMem = window._netOrderChatReadMem || new Map()) : null;
  if (mem) {
    const entry = { readAtMs: nextReadAtMs, seenIds: recentIds };
    mem.set(cleanOrderId, entry);
    keys.forEach(k => mem.set(k, entry));
  }
  const payload = JSON.stringify({ readAtMs: nextReadAtMs, seenIds: recentIds });
  const compactWrite = () => {
    if (typeof localStorage === 'undefined') return;
    let compact = {};
    try { compact = JSON.parse(localStorage.getItem('order_chat_read_compact_v1') || '{}') || {}; } catch (_) { compact = {}; }
    compact[cleanOrderId] = { r: nextReadAtMs, s: recentIds.slice(-30) };
    const entries = Object.entries(compact);
    if (entries.length > 250) {
      entries.sort((a, b) => (Number(b[1]?.r) || 0) - (Number(a[1]?.r) || 0));
      compact = Object.fromEntries(entries.slice(0, 200));
    }
    const serialized = JSON.stringify(compact);
    try {
      localStorage.setItem('order_chat_read_compact_v1', serialized);
    } catch (e) {
      // Liberar caché GET antigua si localStorage llegó al límite de cuota
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('netops_offcache_v1:') || k.startsWith('order_chat_read_'))) localStorage.removeItem(k);
        }
        localStorage.setItem('order_chat_read_compact_v1', serialized);
      } catch (_) {}
    }
    if (typeof idbSetOfflineCache === 'function') {
      void idbSetOfflineCache('__netops_chat_read_compact_v1', { savedAt: new Date().toISOString(), data: compact });
    }
  };
  compactWrite();
  try {
    if (typeof localStorage !== 'undefined') {
      for (const key of keys) {
        localStorage.setItem(key, payload);
      }
    }
  } catch (e) { }
  try {
    document.querySelectorAll(`tr[data-order-id="${cleanOrderId}"] .net-unread-chat-dot`).forEach(el => el.remove());
  } catch (e) { }
}

function ensureMatchingDetailKind(order) {
  if (!order || !order.detailKind) return;
  const targetKind = ['network','residential'].includes(order.detailKind) ? order.detailKind : 'physical';
  if (targetKind !== activeOrderDetailKind) {
    if (typeof selectOrderDetailKind === 'function') {
      selectOrderDetailKind(targetKind);
    } else {
      activeOrderDetailKind = targetKind;
      if (typeof updateOrderDetailTabs === 'function') updateOrderDetailTabs();
    }
  }
}

function isMirroredModemInResidentialView(order) {
  return typeof activeOrderDetailKind !== 'undefined'
    && activeOrderDetailKind === 'residential'
    && Boolean(order)
    && (typeof isMirroredNetworkModemOrder === 'function'
      ? isMirroredNetworkModemOrder(order)
      : (order.detailKind === 'network' && String(order.category || '').trim().toLowerCase() === 'detalle_modem_red'));
}

async function openModemNetworkChatRedirect(orderId) {
  if (!orderId) return;
  let order = (state.workOrders || []).find(w => String(w.id) === String(orderId) && !w.deletedAt);
  if (!order && typeof loadNotificationOrder === 'function') {
    order = await loadNotificationOrder(orderId);
  }
  if (!order) {
    if (typeof notify === 'function') notify('No se encontró el detalle en Detalles de red.', 'warn');
    return;
  }
  if (typeof activeOrderDetailKind !== 'undefined' && activeOrderDetailKind !== 'network' && typeof selectOrderDetailKind === 'function') {
    selectOrderDetailKind('network', true);
  }
  if (typeof ensureOrderVisibleInTable === 'function') {
    ensureOrderVisibleInTable(order);
  }
  if (typeof openOrderTechnicianReport === 'function') {
    await openOrderTechnicianReport(order.id);
  }
}

function ensureOrderVisibleInTable(order) {
  if (!order) return;
  let filtersChanged = false;

  // 1. Limpiar búsqueda de texto si el filtro oculta este detalle
  const searchEl = document.getElementById('wo-search');
  if (searchEl && searchEl.value.trim()) {
    const q = (typeof normalizeName === 'function' ? normalizeName(searchEl.value.trim()) : searchEl.value.trim().toLowerCase());
    const orderFolio = typeof getOrderFolio === 'function' ? getOrderFolio(order) : (order.folio || '');
    const tokens = [
      order.id,
      orderFolio,
      order.clientName,
      order.title,
      order.description,
      order.desc,
      order.town,
      order.nodeName,
      order.nodeCode
    ].filter(Boolean).map(s => typeof normalizeName === 'function' ? normalizeName(String(s)) : String(s).toLowerCase());
    const matchesSearch = tokens.some(t => t.includes(q));
    if (!matchesSearch) {
      searchEl.value = '';
      filtersChanged = true;
    }
  }

  // 2. Filtro de estado
  if (activeOrderFilters.status && activeOrderFilters.status.size > 0) {
    if (!activeOrderFilters.status.has(order.status)) {
      activeOrderFilters.status.clear();
      filtersChanged = true;
    }
  }

  // 3. Filtro de fecha
  if (activeOrderFilters.date && activeOrderFilters.date.size > 0) {
    activeOrderFilters.date.clear();
    filtersChanged = true;
  }

  // 4. Filtro "Mis detalles"
  if (filterOnlyMyAssignments) {
    const currentActor = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
    const isPendingForMe = typeof isOrderPendingForUser === 'function'
      ? isOrderPendingForUser(order, currentActor)
      : (typeof isOrderAssignedToUser === 'function' && isOrderAssignedToUser(order, currentActor));
    if (!isPendingForMe) {
      filterOnlyMyAssignments = false;
      const myBtn = document.getElementById('wo-filter-my-assignments');
      if (myBtn) myBtn.classList.remove('is-active');
      filtersChanged = true;
    }
  }

  // 5. Filtro de asignado
  if (activeOrderFilters.assignee && activeOrderFilters.assignee.size > 0) {
    const matchesAssignee = [...activeOrderFilters.assignee].some(selId => {
      if (selId === 'unassigned') return !order.assignedUserId && !order.assignedUserName;
      return (order.assignedUserId && String(order.assignedUserId).includes(selId)) ||
        (order.assignedUserName && normalizeName(order.assignedUserName).includes(normalizeName(selId)));
    });
    if (!matchesAssignee) {
      activeOrderFilters.assignee.clear();
      filtersChanged = true;
    }
  }

  // 6. Filtro de zona / pueblo
  if (activeOrderFilters.zone && activeOrderFilters.zone.size > 0) {
    const orderZone = order.zoneId || order.region || (typeof getOrderNode === 'function' ? getOrderNode(order)?.zoneCode : '');
    if (!orderZone || !activeOrderFilters.zone.has(orderZone)) {
      activeOrderFilters.zone.clear();
      filtersChanged = true;
    }
  }

  // 7. Filtro de prioridad
  if (activeOrderFilters.priority && activeOrderFilters.priority.size > 0) {
    if (!activeOrderFilters.priority.has(order.priority)) {
      activeOrderFilters.priority.clear();
      filtersChanged = true;
    }
  }

  // 8. Filtro de categoría
  if (activeOrderFilters.category && activeOrderFilters.category.size > 0) {
    if (!activeOrderFilters.category.has(order.category)) {
      activeOrderFilters.category.clear();
      filtersChanged = true;
    }
  }

  // 9. Filtro de creador
  if (activeOrderFilters.creator && activeOrderFilters.creator.size > 0) {
    const orderCreator = order.createdById || order.createdBy;
    if (!orderCreator || !activeOrderFilters.creator.has(orderCreator)) {
      activeOrderFilters.creator.clear();
      filtersChanged = true;
    }
  }

  // 10. Filtro de tipo de visita
  if (activeOrderFilters.type && activeOrderFilters.type.size > 0) {
    const orderType = order.visitType || order.type;
    if (!orderType || !activeOrderFilters.type.has(orderType)) {
      activeOrderFilters.type.clear();
      filtersChanged = true;
    }
  }

  // Garantizar que la orden esté en state.workOrders y sea visible
  if (!Array.isArray(state.workOrders)) state.workOrders = [];
  state.workOrders = [order, ...state.workOrders.filter(w => w.id !== order.id)];
  _currentlyLoadedNotificationOrder = order;
  orderCurrentPage = 1;

  if (filtersChanged) {
    if (typeof updateOrderFilterButtons === 'function') updateOrderFilterButtons();
    if (typeof renderActiveOrderFilters === 'function') renderActiveOrderFilters();
    if (typeof renderOrderFilterMenus === 'function') renderOrderFilterMenus();
  }
  if (typeof renderWOs === 'function') renderWOs();
  if (typeof renderOrdersTable === 'function') renderOrdersTable();
}

async function loadNotificationOrder(orderId) {
  if (!orderId) return null;
  const cleanId = String(orderId).trim();
  const cleanLower = cleanId.toLowerCase();
  const stripPrefix = s => String(s || '').toLowerCase().replace(/^(red|det|new)-/i, '');
  const cleanStripped = stripPrefix(cleanId);
  const matchesTarget = item => {
    if (!item || item.deletedAt) return false;
    const iId = String(item.id || '').toLowerCase();
    const iFolio = String(item.folio || (typeof getOrderFolio === 'function' ? getOrderFolio(item) : '')).toLowerCase();
    return iId === cleanLower || iFolio === cleanLower ||
      (cleanStripped && stripPrefix(iId) === cleanStripped) ||
      (cleanStripped && stripPrefix(iFolio) === cleanStripped);
  };

  const existing = (state.workOrders || []).find(matchesTarget);
  const needsHydration = existing && ['completada', 'no_realizado', 'resuelto_soporte'].includes(existing.status) && !getOrderReportPhotos(existing).length && !existing.technicianReport?.solution;
  if (existing && !needsHydration) {
    _currentlyLoadedNotificationOrder = existing;
    if (typeof ensureMatchingDetailKind === 'function') ensureMatchingDetailKind(existing);
    if (typeof ensureOrderVisibleInTable === 'function') ensureOrderVisibleInTable(existing);
    return existing;
  }
  try {
    const data = await fetchDataPage('operations', { id: cleanId, limit: 1, offset: 0 });
    let order = (data.workOrders || []).find(matchesTarget) || (data.workOrders || [])[0];
    if ((!order || order.deletedAt) && cleanStripped && cleanStripped !== cleanLower) {
      try {
        const fallbackData = await fetchDataPage('operations', { id: cleanStripped, limit: 1, offset: 0 });
        order = (fallbackData.workOrders || []).find(matchesTarget) || (fallbackData.workOrders || [])[0];
      } catch (e) { }
    }
    if (!order || order.deletedAt) {
      notify('Este detalle ya no está disponible. Puedes revisar los demás en la lista.', 'warn');
      return null;
    }
    _currentlyLoadedNotificationOrder = order;
    state.workOrders = [order, ...(state.workOrders || []).filter(item => item.id !== order.id)];
    if (typeof ensureMatchingDetailKind === 'function') ensureMatchingDetailKind(order);
    if (typeof ensureOrderVisibleInTable === 'function') ensureOrderVisibleInTable(order);
    return order;
  } catch (error) {
    notify(typeof describeSyncError === 'function' ? describeSyncError(error) : 'No se pudo cargar el detalle. Intenta de nuevo.', 'err');
    return null;
  }
}

function toggleOrderFullDetails(button) {
  const accordion = button?.closest('.order-full-details-accordion');
  const content = accordion?.querySelector('.order-full-details-content');
  if (!accordion || !content) return;
  const expanded = button.getAttribute('aria-expanded') !== 'true';
  button.setAttribute('aria-expanded', String(expanded));
  accordion.classList.toggle('is-open', expanded);
  content.hidden = !expanded;
  const hint = button.querySelector('.summary-toggle-hint');
  if (hint) hint.textContent = expanded ? 'Ocultar detalles ▲' : 'Mostrar / Ocultar ▾';
  if (expanded) {
    content.style.display = 'block';
    requestAnimationFrame(() => accordion.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  } else {
    content.style.removeProperty('display');
  }
}

async function openOrderTechnicianReport(orderId) {
  let order = await loadNotificationOrder(orderId);
  if (!order) return;
  const currentActor = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
  if (typeof markOrderChatAsRead === 'function') {
    markOrderChatAsRead(order.id, currentActor, order);
  }
  if (typeof markNotificationReadByOrderId === 'function') {
    markNotificationReadByOrderId(orderId);
  }
  await markWOViewedOnOpen(order);
  order = (state.workOrders || []).find(item => item.id === orderId && !item.deletedAt) || order;
  if (typeof markOrderChatAsRead === 'function') {
    markOrderChatAsRead(order.id, currentActor, order);
  }
  currentOrderReportId = order.id;
  selectedOrderRowId = String(order.id);
  selectOrderRow(order.id);
  const rowEl = document.querySelector(`tr[data-order-id="${order.id}"]`);
  if (rowEl) {
    rowEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  const report = order.technicianReport || {};
  const completed = order.status === 'completada' || !!report.completedAt;
  const reportStatus = getOrderStatusMeta(order).label;
  const detailDate = completed ? (report.completedAt || order.completedAt || order.updatedAt) : (order.createdAt || order.updatedAt);
  const photos = getOrderReportPhotos(order);
  const legacyPhone = String(order.description || '').match(/Tel[eé]fono:\s*([^\n]+)/i)?.[1]?.trim() || '';
  const phone = order.clientPhone || order.phone || report.phone || legacyPhone || 'Sin número registrado';
  const capturedLocation = report.location || order.detailLocation || 'Sin ubicación registrada';
  const parsedCapturedLoc = typeof parseOptionalLocation === 'function' ? parseOptionalLocation(capturedLocation) : null;
  const capturedLocationHtml = parsedCapturedLoc?.url
    ? `<a class="order-location-link" href="${orderEscape(parsedCapturedLoc.url)}" target="_blank" rel="noopener" style="font-weight:800;color:#0284c7;text-decoration:underline;">Abrir Google Maps · ${orderEscape(parsedCapturedLoc.label || capturedLocation)}</a>`
    : orderEscape(capturedLocation);
  const requestedDetail = getWorkOrderRequestedText(order, orderCategoryLabel(getOrderCategory(order)));
  const materialItems = Array.isArray(report.materialItems) ? report.materialItems : [];
  const viewedSummary = order.detailKind === 'network' ? orderViewedSummary(order) : '';
  const visibleFollowUps = (Array.isArray(order.followUps) ? order.followUps : [])
    .filter(item => order.detailKind === 'network' || item.action !== 'viewed');
  let modal = document.getElementById('order-tech-report-mo');
  if (!modal) {
    document.body.insertAdjacentHTML('beforeend', '<div class="mo order-tech-report-mo" id="order-tech-report-mo"><div class="md order-tech-report-card" id="order-tech-report-card"></div></div>');
    modal = document.getElementById('order-tech-report-mo');
    modal.addEventListener('click', event => { if (event.target === modal) requestCloseOrderReport(); });
    modal.addEventListener('netops:before-modal-close', event => {
      if (!pendingOrderReviewDecisionId || currentOrderReportId !== pendingOrderReviewDecisionId) return;
      event.preventDefault();
      requestCloseOrderReport();
    });
  }
  const card = document.getElementById('order-tech-report-card');
  card.classList.toggle('is-completed-report', completed);

  let bodyContent = '';
  const sentPhysicalInfo = order.detailKind === 'network' ? getOrderSentToPhysicalInfo(order) : { sent: false };
  const residentialReport = report.residentialInstallation || null;
  const residentialContractList = residentialReport ? [...new Set([
    ...(Array.isArray(residentialReport.contractPhotos) ? residentialReport.contractPhotos : []),
    ...(residentialReport.contractPhoto ? [residentialReport.contractPhoto] : [])
  ].filter(Boolean))] : [];
  const residentialEvidenceLabels = residentialReport ? [
    ['Contraseña del servicio', residentialReport.passwordPhoto],
    ...residentialContractList.map((photo, index) => [residentialContractList.length > 1 ? `Contrato ${index + 1}` : 'Contrato firmado', photo]),
    [residentialReport.paymentMethod === 'efectivo' ? 'Recibo de efectivo' : 'Comprobante de transferencia', residentialReport.paymentProofPhoto],
    ['Módem y número de serie', residentialReport.serialPhoto || residentialReport.modemPhoto],
    ...(Array.isArray(residentialReport.installationPhotos) ? residentialReport.installationPhotos.map((photo, index) => [`Instalación ${index + 1}`, photo]) : [])
  ].filter(([, photo]) => !!photo) : [];
  if (order.detailKind === 'network') {
    // REGLA DE DETALLES DE RED:
    // El chat va al frente de inmediato con el seguimiento adjunto como eventos resaltados.
    // Los metadatos completos y las fotos van ocultos bajo "Ver todos los detalles y fotos".
    bodyContent = `
      <div class="order-chat-scroll-body">
      <div class="order-report-essential-bar">
        <div class="essential-bar-item">
          <small>CLIENTE</small>
          <strong>${orderEscape(order.clientName || 'Sin cliente')}</strong>
          ${order.clientPhone ? `<span class="essential-phone">${orderEscape(order.clientPhone)}</span>` : ''}
        </div>
        <div class="essential-bar-item">
          <small>LUGAR</small>
          <strong>${orderEscape(getOrderPlace(order))}</strong>
        </div>
        <div class="essential-bar-item">
          <small>ESTADO</small>
          <span class="order-report-status ${order.status === 'completada' ? (isConfirmedUnresolvableOrder(order) ? 'is-unresolvable' : 'is-completed') : (order.status === 'resuelto_soporte' ? 'is-resolving' : (order.status === 'devuelto_soporte' ? 'is-returned' : (order.status === 'no_realizado' ? 'is-failed' : 'is-pending')))}">${orderEscape(reportStatus)}</span>
          ${sentPhysicalInfo.sent ? renderSentToPhysicalBadge(order, { showTarget: true }) : ''}
        </div>
        <div class="essential-bar-item">
          <small>ASIGNADO A</small>
          <div>${order.assignedUserName ? renderUserColorChip(order.assignedUserName, order.assignedUserId) : '<span style="color:#64748b;font-weight:600;font-size:12px;">Sin asignar</span>'}</div>
        </div>
        <div class="essential-bar-item wide">
          <small>DETALLE SOLICITADO</small>
          <div class="essential-request-text"><span class="order-category-badge" style="margin-right:6px;">${orderEscape(orderCategoryLabel(getOrderCategory(order)))}</span>${(typeof isInformationalNonDetailCategory === 'function' ? isInformationalNonDetailCategory(getOrderCategory(order)) : getOrderCategory(order) === 'antena_inalambrica_proposito') ? '<span style="display:inline-flex;align-items:center;font-size:10px;font-weight:700;padding:2px 7px;border-radius:10px;background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;margin-right:6px;">No cuenta como detalle</span>' : ''}${orderEscape(requestedDetail)}</div>
        </div>
      </div>

      <section class="order-full-details-accordion">
        <button type="button" class="order-full-details-summary" aria-expanded="false" aria-controls="order-full-details-content" onclick="toggleOrderFullDetails(this)">
          <span class="summary-toggle-title">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
            <strong>Ver todos los detalles técnicos y fotos</strong> (${photos.length === 0 ? 'sin fotos' : (photos.length === 1 ? '1 foto' : `${photos.length} fotos`)})
          </span>
          <span class="summary-toggle-hint">Mostrar / Ocultar ▾</span>
        </button>
        <div class="order-full-details-content" id="order-full-details-content" hidden>
          <div class="order-report-summary">
            ${orderReportField('user', 'Nombre del cliente', order.clientName || 'Sin nombre')}
            ${orderReportField('phone', 'Número telefónico', phone)}
            ${orderReportField('pin', 'Lugar', getOrderPlace(order))}
            ${orderReportField('target', 'Ubicación capturada', capturedLocationHtml, { raw: true })}
            ${orderReportField('check', 'Estado', `<span class="order-report-status ${order.status === 'completada' ? 'is-completed' : (order.status === 'resuelto_soporte' ? 'is-resolving' : (order.status === 'devuelto_soporte' ? 'is-returned' : (order.status === 'no_realizado' ? 'is-failed' : 'is-pending')))}">${orderEscape(reportStatus)}</span>`, { raw: true, className: 'status-field' })}
            ${orderReportField('user', 'Capturado por', renderUserColorChip(order.createdByName || order.createdByUsername || 'Sin registro', order.createdById), { raw: true })}
            ${orderReportField('user', 'Asignado a', order.assignedUserName ? renderUserColorChip(order.assignedUserName, order.assignedUserId) : '<span style="color:#64748b;font-weight:600;font-size:12px;">Sin asignar</span>', { raw: true })}
            ${orderReportField('check', 'Resuelto por', (() => {
      const resolverName = report.completedByName || order.completedByName || (visibleFollowUps.find(f => f.action === 'resuelto_soporte' || f.action === 'solved')?.user) || '';
      const resolverId = report.completedBy || report.completedById || '';
      if (resolverName) {
        const chip = renderUserColorChip(resolverName, resolverId);
        if (order.status === 'completada') {
          return '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' + chip + ' <span style="font-size:11px;color:#059669;font-weight:700;">Aceptado y concluido por Atención</span></div>';
        }
        if (order.status === 'resuelto_soporte') {
          return '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' + chip + ' <span style="font-size:11px;color:#d97706;font-weight:700;">En revisión de Atención</span></div>';
        }
        return chip;
      }
      if (order.status === 'no_realizado') {
        return '<span style="color:#dc2626;font-weight:600;font-size:12px;font-style:italic;">No realizable (Sin resolver)</span>';
      }
      return '<span style="color:#64748b;font-weight:600;font-size:12px;font-style:italic;">Pendiente de resolución</span>';
    })(), { raw: true })}
            ${orderReportField('calendar', 'Fecha de creación', order.createdAt ? new Date(order.createdAt).toLocaleString('es-MX') : 'Sin fecha')}
            ${order.updatedAt && order.updatedAt !== order.createdAt ? orderReportField('clock', 'Última edición', `${new Date(order.updatedAt).toLocaleString('es-MX')}${order.updatedByName ? ` por ${renderUserColorChip(order.updatedByName, order.updatedById)}` : ''}`, { raw: true }) : ''}
            ${completed ? orderReportField('calendar', 'Fecha y hora del reporte', detailDate ? new Date(detailDate).toLocaleString('es-MX') : 'Sin fecha') : ''}
            ${orderReportField('work', 'Tipo de trabajo', getOrderDisplayType(order))}
            ${orderReportField('flag', 'Prioridad', pl(order.priority || 'media'))}
            ${orderReportField('tag', 'Categoría', orderCategoryLabel(getOrderCategory(order)))}
            ${sentPhysicalInfo.sent ? orderReportField('work', 'Enviado a físicos', `${renderSentToPhysicalBadge(order, { showTarget: true })}${sentPhysicalInfo.physicalOrderFolio ? ` <span style="font-size:11px;color:#475569;font-weight:700;margin-left:4px;">(${orderEscape(sentPhysicalInfo.physicalOrderFolio)})</span>` : ''}`, { raw: true }) : ''}
      ${order.equipmentId ? orderReportField('work', 'Torre / Antena', `<button type="button" class="btn bsm bg2" onclick="openTowerMaterialModal('${order.equipmentId}')" style="display:inline-flex;align-items:center;gap:6px;font-size:12px;padding:3px 10px;margin-top:2px;">🗼 Ver material de torre</button>`, { raw: true }) : ''}
          </div>
          <section class="order-report-block order-report-request"><span class="order-report-field-icon">${orderReportIcon('clipboard')}</span><div><small>Detalle solicitado</small><p>${orderEscape(requestedDetail)}</p></div></section>
          ${report.solution ? `<section class="order-report-block"><small>Trabajo realizado</small><p>${orderEscape(report.solution)}</p></section>` : ''}
          ${report.observations ? `<section class="order-report-block"><small>Observaciones</small><p>${orderEscape(report.observations)}</p></section>` : ''}
          ${report.reason ? `<section class="order-report-block warning"><small>Motivo</small><p>${orderEscape(report.reason)}</p></section>` : ''}
          ${report.materialUsed ? `<section class="order-report-block"><small>Material utilizado</small><p>${orderEscape(report.materialUsed)}</p></section>` : ''}
          ${materialItems.length ? `<section class="order-report-block"><small>Materiales registrados</small><div class="order-report-materials">${materialItems.map(item => `<span><strong>${orderEscape(item.name || item.nombre || 'Material')}</strong> · ${orderEscape(item.quantity ?? item.cantidad ?? '')} ${orderEscape(item.unit || item.unidad || '')}</span>`).join('')}</div></section>` : ''}
          <div class="order-report-evidence-strip" style="margin-top:12px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;padding:12px;">
            <div style="font-size:12px;font-weight:700;color:#334155;margin-bottom:8px;display:flex;align-items:center;gap:6px;">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
              Evidencias fotográficas (${photos.length})
            </div>
            ${photos.length ? `
              <div class="evidence-strip-grid">
                ${photos.map((photo, index) => `
                  <button type="button" class="evidence-strip-thumb" onclick="openOrderReportEvidence('${orderEscape(order.id)}', ${index})" title="Ver evidencia ${index + 1}">
                    <img src="${orderEscape(photo)}" alt="Evidencia ${index + 1}">
                    <span class="evidence-strip-num">${index + 1}</span>
                  </button>
                `).join('')}
              </div>
            ` : `
              <div class="evidence-strip-empty" style="padding:8px;text-align:center;color:#94a3b8;font-size:11.5px;">Sin evidencias fotográficas adjuntas.</div>
            `}
          </div>
        </div>
      </section>

      ${renderOrderChat(order, { includeComposer: false })}
      </div>
      <div class="order-chat-fixed-bottom">
        <div class="order-chat-composer-wrap">
          ${renderOrderChatComposerInnerHtml(order)}
        </div>
        ${renderOrderFooterActions(order)}
      </div>
    `;
  } else {
    // Vista para detalles físicos de infraestructura (antenas y nodos) y residenciales
    const isResView = order.detailKind === 'residential';
    const isResCompletedSummary = isResView && !!residentialReport;
    const normPerson = value => String(value || '').trim().toLowerCase();
    const samePersonCreatorAndTech = Boolean(
      completed && report.completedByName &&
      normPerson(order.createdByName || order.createdByUsername || '') === normPerson(report.completedByName)
    );
    const createdDayKey = order.createdAt && !Number.isNaN(new Date(order.createdAt).getTime())
      ? new Date(order.createdAt).toLocaleDateString('es-MX') : '';
    const solvedDayKey = completed && report.completedAt && !Number.isNaN(new Date(report.completedAt).getTime())
      ? new Date(report.completedAt).toLocaleDateString('es-MX') : '';
    const sameInstallDay = Boolean(createdDayKey && solvedDayKey && createdDayKey === solvedDayKey);
    const cleanResNotes = isResCompletedSummary ? getResidentialAdditionalNotes(order, residentialReport) : requestedDetail;
    const rawSolution = String(report.solution || '').trim();
    const showSolutionBlock = Boolean(
      rawSolution
      && !(residentialReport && /^(?:Instalaci[oó]n\s+de\s+m[oó]dem\s+completada|Nueva\s+instalaci[oó]n(?:\s+completada)?)$/i.test(rawSolution))
      && (!isResCompletedSummary || !cleanResNotes || normPerson(rawSolution) !== normPerson(cleanResNotes))
    );
    const rawObservations = String(report.observations || '').trim();
    const showObservationsBlock = Boolean(
      rawObservations
      && (!isResCompletedSummary || (!cleanResNotes && !showSolutionBlock)
        ? !(isResCompletedSummary && normPerson(rawObservations) === normPerson(rawSolution))
        : (normPerson(rawObservations) !== normPerson(cleanResNotes) && normPerson(rawObservations) !== normPerson(rawSolution)))
    );
    const resTechName = String(residentialReport?.technician || '').trim();
    const showSeparateAssignedTech = Boolean(
      resTechName && normPerson(resTechName) !== normPerson(report.completedByName || order.createdByName || '')
    );
    const resInstallDateRaw = String(residentialReport?.installationDate || '').trim();
    let resInstallDateLabel = '';
    if (resInstallDateRaw) {
      const parsedResDate = new Date(`${resInstallDateRaw}T12:00:00`);
      const resDayKey = !Number.isNaN(parsedResDate.getTime()) ? parsedResDate.toLocaleDateString('es-MX') : resInstallDateRaw;
      if (resDayKey !== solvedDayKey && resDayKey !== createdDayKey) {
        resInstallDateLabel = resInstallDateRaw;
      }
    }
    const bannerStyle = completed
      ? 'background:#f0fdf4;border:1px solid #bbf7d0;border-left:4px solid #10b981;color:#14532d;'
      : (order.status === 'no_realizado'
        ? 'background:#fef2f2;border:1px solid #fecaca;border-left:4px solid #ef4444;color:#7f1d1d;'
        : 'background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #6366f1;color:#334155;');
    const bannerText = isResView
      ? (completed ? '<strong>Instalación residencial completada:</strong> Datos del cliente, equipo instalado y evidencias fotográficas adjuntas.' : '<strong>Registro residencial:</strong> Información del servicio para atención e instalación.')
      : (completed ? '<strong>Detalle físico resuelto:</strong> Trabajo realizado, material utilizado y fotos de evidencia.' : (order.status === 'no_realizado' ? '<strong>Detalle físico no realizado:</strong> Motivo reportado y evidencias registradas.' : '<strong>Detalle físico en campo:</strong> Registro en antena o comunidad para atención en ruta.'));
    bodyContent = `
      <div class="physical-record-banner" style="${bannerStyle}padding:12px 14px;border-radius:10px;margin-bottom:14px;font-size:12.5px;display:flex;align-items:center;gap:10px;">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0;"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>
        <div>${bannerText}</div>
      </div>
      <div class="order-report-summary">
        ${order.equipmentName ? orderReportField('work', 'Antena vinculada', `${orderEscape(order.equipmentName)} ${order.equipmentId ? `<button type="button" class="btn bsm bg2" onclick="openTowerMaterialModal('${order.equipmentId}')" style="display:inline-flex;align-items:center;gap:6px;font-size:11px;padding:2px 8px;margin-left:6px;">🗼 Material de torre</button>` : ''}`, { raw: true }) : ''}
        ${!isResCompletedSummary ? orderReportField('pin', 'Comunidad', getOrderPlace(order)) : ''}
        ${orderReportField('target', 'Ubicación capturada', capturedLocationHtml, { raw: true })}
        ${orderReportField('check', 'Estado', `<span class="order-report-status ${order.status === 'completada' ? 'is-completed' : 'is-pending'}">${order.status === 'completada' ? 'Completado' : 'Registro activo'}</span>`, { raw: true, className: 'status-field' })}
        ${samePersonCreatorAndTech && isResCompletedSummary
          ? orderReportField('user', 'Técnico responsable', renderUserColorChip(report.completedByName, report.completedBy || order.createdById), { raw: true })
          : `${orderReportField('user', 'Registrado por', renderUserColorChip(order.createdByName || order.createdByUsername || 'Sin registro', order.createdById), { raw: true })}${completed && report.completedByName ? orderReportField('user', 'Técnico que solucionó', report.completedByName) : ''}`}
        ${sameInstallDay && isResCompletedSummary
          ? orderReportField('calendar', 'Fecha de instalación', new Date(report.completedAt || order.createdAt).toLocaleString('es-MX'))
          : `${orderReportField('calendar', 'Fecha de registro', order.createdAt ? new Date(order.createdAt).toLocaleString('es-MX') : 'Sin fecha')}${completed && report.completedAt ? orderReportField('calendar', 'Fecha de solución', new Date(report.completedAt).toLocaleString('es-MX')) : ''}`}
        ${order.updatedAt && order.updatedAt !== order.createdAt ? orderReportField('clock', 'Última edición', `${new Date(order.updatedAt).toLocaleString('es-MX')}${order.updatedByName ? ` por ${renderUserColorChip(order.updatedByName, order.updatedById)}` : ''}`, { raw: true }) : ''}
        ${!isResCompletedSummary ? orderReportField('work', 'Tipo de trabajo', getOrderDisplayType(order)) : ''}
        ${orderReportField('flag', 'Prioridad', pl(order.priority || 'media'))}
        ${orderReportField('tag', 'Categoría', orderCategoryLabel(getOrderCategory(order)))}
        ${order.originNetworkFolio ? orderReportField('tag', 'Origen de red', `<a href="/ordenes.html?detailKind=network&orderId=${encodeURIComponent(order.originNetworkOrderId || order.originNetworkFolio)}" onclick="event.preventDefault();openOrderTechnicianReport('${orderEscape(order.originNetworkOrderId || order.originNetworkFolio)}')" style="color:#2563eb;font-weight:700;text-decoration:underline;">Folio ${orderEscape(order.originNetworkFolio)}</a>`, { raw: true }) : ''}
      </div>
      ${(!isResCompletedSummary || cleanResNotes) ? `<section class="order-report-block order-report-request"><span class="order-report-field-icon">${orderReportIcon('clipboard')}</span><div><small>${isResCompletedSummary ? 'Notas de instalación' : 'Detalle solicitado'}</small><p>${orderEscape(isResCompletedSummary ? cleanResNotes : requestedDetail)}</p></div></section>` : ''}
      ${residentialReport ? `<section class="res-installation-summary-card"><div class="res-installation-head"><div class="res-installation-title-wrap"><small>Instalación residencial</small><strong>Datos del módem e instalación</strong></div>${(residentialReport.contractPhoto || (Array.isArray(residentialReport.contractPhotos) && residentialReport.contractPhotos.length)) ? `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><button type="button" class="res-edit-btn" onclick="openOrderContractPhotos('${orderEscape(order.id)}')" style="border-color:#a7f3d0;color:#047857;background:#ecfdf5;">📄 Ver contrato</button></div>` : ''}</div><div class="res-installation-grid">${[
        ['Cliente', residentialReport.customerName || order.clientName],
        ['Teléfono', residentialReport.phone || phone],
        ['Zona', residentialReport.zone],
        ['IP asignada', residentialReport.ip || 'Sin asignar'],
        ['Serie del módem', residentialReport.serialNumber || 'Sin serie'],
        ['Tipo', residentialReport.serviceType],
        ['Corte', residentialReport.cutoff ? `${residentialReport.cutoff}${residentialReport.cutoff === '15 AL 20' ? ' (Corte día 22)' : (residentialReport.cutoff === '1 AL 5' ? ' (Corte día 7)' : '')}` : ''],
        ['Contraseña', residentialReport.password],
        ['No. equipos', residentialReport.equipmentCount],
        ['Costo', residentialReport.installationCost == null || residentialReport.installationCost === '' ? '' : (/^n\/?a$/i.test(String(residentialReport.installationCost)) ? 'N/A' : (Number.isFinite(Number(residentialReport.installationCost)) ? '$' + Number(residentialReport.installationCost).toFixed(2) : String(residentialReport.installationCost)))],
        ['Pago', residentialReport.paymentMethod ? (residentialReport.paymentMethod === 'efectivo' ? 'Efectivo' : 'Transferencia') : ''],
        ...(showSeparateAssignedTech ? [['Técnico asignado', resTechName]] : []),
        ...(resInstallDateLabel ? [['Fecha programada', resInstallDateLabel]] : [])
      ].filter(([, value]) => value !== '' && value != null).map(([label, value]) => {
        const isMono = label === 'IP asignada' || label === 'Serie del módem';
        const isMissing = value === 'Sin asignar' || value === 'Sin serie';
        return `<div class="res-installation-item"><small>${orderEscape(label)}</small><strong class="${isMono ? 'mono' : ''} ${isMissing ? 'is-muted' : ''}">${orderEscape(value)}</strong></div>`;
      }).join('')}</div>${residentialEvidenceLabels.length ? `<div class="res-installation-photos-wrap"><small class="res-installation-photos-label">Evidencia del módem e instalación (${residentialEvidenceLabels.length})</small><div class="evidence-strip-grid">${residentialEvidenceLabels.map(([label, photo]) => { const photoIndex = photos.indexOf(photo); return `<button type="button" class="evidence-strip-thumb" onclick="openOrderReportEvidence('${orderEscape(order.id)}', ${photoIndex})" title="${orderEscape(label)}"><img src="${orderEscape(photo)}" alt="${orderEscape(label)}"><span class="evidence-strip-num">${orderEscape(label)}</span></button>`; }).join('')}</div></div>` : ''}</section>` : ''}
      ${showSolutionBlock ? `<section class="order-report-block"><small>Trabajo realizado</small><p>${orderEscape(rawSolution)}</p></section>` : ''}
      ${showObservationsBlock ? `<section class="order-report-block"><small>Observaciones</small><p>${orderEscape(rawObservations)}</p></section>` : ''}
      ${report.reason ? `<section class="order-report-block warning"><small>Motivo</small><p>${orderEscape(report.reason)}</p></section>` : ''}
      ${report.materialUsed ? `<section class="order-report-block"><small>Material utilizado</small><p>${orderEscape(report.materialUsed)}</p></section>` : ''}
      ${renderOrderFollowUpTimeline(visibleFollowUps)}
      ${materialItems.length ? `<section class="order-report-block"><small>Materiales registrados</small><div class="order-report-materials">${materialItems.map(item => `<span><strong>${orderEscape(item.name || item.nombre || 'Material')}</strong> · ${orderEscape(item.quantity ?? item.cantidad ?? '')} ${orderEscape(item.unit || item.unidad || '')}</span>`).join('')}</div></section>` : ''}
      ${(() => {
        const resPhotoSet = new Set(residentialEvidenceLabels.map(([, p]) => p));
        const extraPhotos = photos.filter(p => !resPhotoSet.has(p));
        if (residentialReport && !extraPhotos.length) return '';
        const list = residentialReport ? extraPhotos : photos;
        return `<div class="order-report-evidence-strip" style="margin-top:12px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;padding:12px;">
        <div style="font-size:12px;font-weight:700;color:#334155;margin-bottom:8px;display:flex;align-items:center;gap:6px;">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
          Evidencias fotográficas (${list.length})
        </div>
        ${list.length ? `
          <div class="evidence-strip-grid">
            ${list.map((photo) => {
              const photoIndex = photos.indexOf(photo);
              return `
              <button type="button" class="evidence-strip-thumb" onclick="openOrderReportEvidence('${orderEscape(order.id)}', ${photoIndex})" title="Ver evidencia ${photoIndex + 1}">
                <img src="${orderEscape(photo)}" alt="Evidencia ${photoIndex + 1}">
                <span class="evidence-strip-num">${photoIndex + 1}</span>
              </button>`;
            }).join('')}
          </div>
        ` : `
          <div class="evidence-strip-empty" style="padding:8px;text-align:center;color:#94a3b8;font-size:11.5px;">Sin evidencias fotográficas adjuntas.</div>
        `}
      </div>`;
      })()}
    `;
  }

  const reopenCount = typeof getOrderReopenCount === 'function' ? getOrderReopenCount(order) : ((order.isReopened || order.reopenedAt) ? 1 : 0);
  const reopenLabel = reopenCount > 1 ? `Reabierto (${reopenCount} veces)` : 'Reabierto (1 vez)';
  const reopenTitle = reopenCount > 1 ? `Detalle reabierto ${reopenCount} veces` : 'Detalle reabierto 1 vez';
  const modalHeaderTitle = (order.detailKind === 'physical')
    ? (completed ? 'Registro físico concluido' : 'Registro de detalle físico')
    : (completed ? 'Reporte del técnico' : 'Detalle de la orden');
  const headerIcon = orderReportIcon(order.detailKind === 'physical' ? 'work' : 'clipboard');

  if (card && card.classList) {
    card.classList.toggle('is-network-chat-card', order.detailKind === 'network');
    card.classList.remove('is-residential-report-card');
    card.classList.toggle('is-record-report-card', order.detailKind !== 'network');
    const isDesktopViewport = window.innerWidth > 900;
    const reportWidth = isDesktopViewport
      ? (order.detailKind === 'network' ? 'calc(100vw - 24px)' : 'min(1260px, calc(100vw - 32px))')
      : (order.detailKind === 'network' ? 'calc(100vw - 8px)' : 'calc(100vw - 12px)');
    const reportHeight = isDesktopViewport
      ? (order.detailKind === 'network' ? 'calc(100dvh - 24px)' : 'calc(100dvh - 28px)')
      : (order.detailKind === 'network' ? 'calc(100dvh - 8px)' : 'calc(100dvh - 12px)');
    card.style.setProperty('width', reportWidth, 'important');
    card.style.setProperty('max-width', reportWidth, 'important');
    card.style.setProperty('height', reportHeight, 'important');
    card.style.setProperty('max-height', reportHeight, 'important');
  }
  const reportHeaderHtml = `<div class="modal-head order-report-head"><div class="order-report-head-main"><span class="order-report-title-icon">${headerIcon}</span><div><h2>${modalHeaderTitle}</h2><p>${orderReportIcon('pin')}<span>${orderEscape(getOrderPlace(order))}</span><em>${orderEscape(getOrderFolio(order))}</em>${order.detailKind === 'network' && reopenCount > 0 ? `<span class="order-reopened-badge" style="margin-left:6px;" title="${reopenTitle}"><svg class="order-reopened-icon" viewBox="0 0 24 24"><path d="M1 4v6h6M23 20v-6h-6"/><path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"/></svg> ${reopenLabel}</span>` : ''}${sentPhysicalInfo.sent ? renderSentToPhysicalBadge(order, { compact: true }) : ''}</p></div></div><button type="button" class="order-report-close" aria-label="Cerrar" onclick="requestCloseOrderReport()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>`;
  card.innerHTML = order.detailKind === 'network'
    ? `${reportHeaderHtml}${bodyContent}`
    : `${reportHeaderHtml}<div class="order-report-scroll-body">${bodyContent}</div>${renderOrderFooterActions(order)}`;
  OM('order-tech-report-mo');

  if (order.detailKind === 'network') {
    requestAnimationFrame(() => {
      setTimeout(() => {
        card.scrollTop = 0;
        const messagesBox = document.getElementById('order-chat-messages');
        if (messagesBox) {
          messagesBox.scrollTop = messagesBox.scrollHeight;
        }
        const chatInput = document.getElementById('order-chat-input');
        if (chatInput && order.status !== 'completada') {
          chatInput.focus();
        }
      }, 50);
    });
  }
}

function getOrderReportLabeledPhotos(order) {
  const urls = typeof getOrderReportPhotos === 'function' ? getOrderReportPhotos(order) : [];
  const res = order?.technicianReport?.residentialInstallation || null;
  if (!res) return urls.map((src, i) => ({ src, label: `Evidencia ${i + 1}` }));
  const labelMap = new Map();
  if (res.passwordPhoto) labelMap.set(res.passwordPhoto, 'Contraseña del servicio');
  if (res.contractPhoto) labelMap.set(res.contractPhoto, 'Contrato firmado');
  (Array.isArray(res.contractPhotos) ? res.contractPhotos : []).forEach((p, idx) => labelMap.set(p, idx > 0 ? `Contrato firmado ${idx + 1}` : 'Contrato firmado'));
  if (res.paymentProofPhoto) labelMap.set(res.paymentProofPhoto, res.paymentMethod === 'efectivo' ? 'Recibo de efectivo' : 'Comprobante de transferencia');
  if (res.serialPhoto || res.modemPhoto) labelMap.set(res.serialPhoto || res.modemPhoto, 'Módem y número de serie');
  (Array.isArray(res.installationPhotos) ? res.installationPhotos : []).forEach((p, idx) => labelMap.set(p, `Instalación ${idx + 1}`));
  return urls.map((src, i) => ({ src, label: labelMap.get(src) || `Evidencia ${i + 1}` }));
}

function openOrderReportEvidence(orderId, index) {
  const order = (state.workOrders || []).find(item => item.id === orderId && !item.deletedAt);
  if (order) openEvidenceGallery(getOrderReportLabeledPhotos(order), index);
}

// Conserva la posición de scroll (ventana y contenedores internos) en cada re-render,
// para que las recargas automáticas no regresen al usuario hasta arriba.
function captureOrderScrollState() {
  const root = document.getElementById('orders-table');
  const snap = { winX: window.scrollX, winY: window.scrollY, inner: [], ancestors: [] };
  const se = document.scrollingElement;
  if (se) snap.docTop = se.scrollTop;
  if (root) {
    let el = root.parentElement;
    while (el && el !== document.body && el !== document.documentElement) {
      if (el.scrollTop > 0 || el.scrollLeft > 0) snap.ancestors.push([el, el.scrollTop, el.scrollLeft]);
      el = el.parentElement;
    }
    root.querySelectorAll('*').forEach((node, idx) => {
      if (node.scrollTop > 0 || node.scrollLeft > 0) {
        snap.inner.push({ idx, cls: node.className, id: node.id, top: node.scrollTop, left: node.scrollLeft });
      }
    });
  }
  return snap;
}

function restoreOrderScrollState(snap) {
  if (!snap) return;
  const apply = () => {
    const root = document.getElementById('orders-table');
    snap.ancestors.forEach(([el, top, left]) => { if (el.isConnected) { el.scrollTop = top; el.scrollLeft = left; } });
    if (root && snap.inner.length) {
      const nodes = root.querySelectorAll('*');
      snap.inner.forEach(item => {
        let target = item.id ? document.getElementById(item.id) : null;
        if (!target || !root.contains(target)) {
          const byIdx = nodes[item.idx];
          target = byIdx && byIdx.className === item.cls ? byIdx : null;
          if (!target && typeof item.cls === 'string' && item.cls.trim()) {
            try { target = root.querySelector('.' + item.cls.trim().split(/\s+/).map(c => CSS.escape(c)).join('.')); } catch (e) { target = null; }
          }
        }
        if (target) { target.scrollTop = item.top; target.scrollLeft = item.left; }
      });
    }
    if (document.scrollingElement && snap.docTop != null) document.scrollingElement.scrollTop = snap.docTop;
    if (window.scrollY !== snap.winY || window.scrollX !== snap.winX) window.scrollTo(snap.winX, snap.winY);
  };
  apply();
  requestAnimationFrame(apply);
}

// Evita mostrar a alguien de la otra área como "atendiendo" (datos previos inconsistentes)
function isReviewerInTargetArea(order) {
  if (!order || order.detailKind !== 'network') return true;
  const area = typeof resolveUserAreaRole === 'function' ? resolveUserAreaRole(order.reviewOpenedById, order.reviewOpenedByName, order.reviewOpenedByRole) : '';
  if (!area) return true;
  const target = typeof getNetworkOrderTargetArea === 'function' ? getNetworkOrderTargetArea(order) : area;
  return area === target;
}

function renderWOs() {
  const scrollSnap = window._orderForceScrollTop ? null : (window._orderPendingScrollSnap || captureOrderScrollState());
  window._orderForceScrollTop = false;
  window._orderPendingScrollSnap = null;
  const wrap = document.getElementById('orders-table');
  const prevHeight = wrap ? wrap.offsetHeight : 0;
  if (wrap && scrollSnap && prevHeight > 0) wrap.style.minHeight = `${prevHeight}px`;
  try {
    return renderWOsImpl();
  } finally {
    restoreOrderScrollState(scrollSnap);
    if (wrap) requestAnimationFrame(() => { wrap.style.minHeight = ''; });
  }
}

function renderOrderSortableHeader(col, baseClass, label, activeSort, titleHint = '') {
  const dir = typeof getOrderColumnSortState === 'function' ? getOrderColumnSortState(col, activeSort) : 'none';
  const isActive = dir !== 'none';
  const ariaSort = dir === 'asc' ? 'ascending' : (dir === 'desc' ? 'descending' : 'none');
  const arrow = dir === 'asc' ? '↑' : (dir === 'desc' ? '↓' : '↕');
  const tooltip = titleHint || `Ordenar por ${label}`;
  return `<th class="${baseClass} order-th-sortable${isActive ? ' is-sort-active' : ''}" data-sort-col="${col}" role="button" tabindex="0" aria-sort="${ariaSort}" title="${orderEscape(tooltip)}" onclick="toggleOrderColumnSort('${col}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleOrderColumnSort('${col}');}">${orderEscape(label)}<span class="order-th-sort-ind" aria-hidden="true">${arrow}</span></th>`;
}

function renderOrdersTableHead(activeSort) {
  const isNetwork = activeOrderDetailKind === 'network';
  const isPhysical = activeOrderDetailKind === 'physical';
  const placeLabel = isPhysical ? 'Ubicación / Fechas' : 'Lugar';
  const placeCol = isPhysical ? 'date' : 'place';
  const placeHint = isPhysical ? 'Ordenar por fecha (más recientes / más antiguas)' : 'Ordenar por lugar / pueblo (A-Z / Z-A)';
  const baseDateOrTypeCell = activeOrderDetailKind === 'network' ? '<th class="order-th-datetime">Fecha y hora</th>' : '<th>Tipo</th>';
  const sortableDateCell = isNetwork
    ? renderOrderSortableHeader('date', 'order-th-datetime', 'Fecha y hora', activeSort, 'Ordenar por fecha y hora (más recientes / más antiguas)')
    : baseDateOrTypeCell;
  return `
    <thead>
      <tr>
        <th class="th-col-folio">Folio</th>
        ${renderOrderSortableHeader('zone', 'th-col-zone', 'Zona', activeSort, 'Ordenar por zona (A-Z / Z-A)')}
        ${renderOrderSortableHeader(placeCol, 'th-col-place', placeLabel, activeSort, placeHint)}
        ${renderOrderSortableHeader('client', 'th-col-client', 'Cliente', activeSort, 'Ordenar por cliente (A-Z / Z-A)')}
        <th class="th-col-detail">Detalle</th>
        ${sortableDateCell}
        ${renderOrderSortableHeader('priority', 'th-col-priority', 'Prioridad', activeSort, 'Ordenar por prioridad (mayor a menor / menor a mayor)')}
        ${renderOrderSortableHeader('status', 'th-col-state', 'Estado', activeSort, 'Ordenar por estado')}
        <th class="th-col-action">Acción</th>
      </tr>
    </thead>
  `;
}

function renderWOsImpl() {
  renderOrderStats();
  const wrap = document.getElementById('orders-table');
  if (!wrap) return;

  const activeSort = document.getElementById('wo-sort')?.value || 'priority';
  const allRows = filteredOrders();
  if (!allRows.length) {
    orderCurrentPage = 1;
    wrap.innerHTML = `
      <div class="table-wrap clean">
        <table class="table order-table">
          ${renderOrdersTableHead(activeSort)}
          <tbody>
            <tr>
              <td colspan="9" style="text-align:center;padding:36px 16px;">
                <div class="empty-state">No hay detalles con esos filtros.</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      ${renderOrderPagination(0, 0, 0, 1)}`;
    return;
  }

  const pageMeta = window.netopsPageMeta?.operations || {};
  const effectivePageSize = orderRowsPerPage === 'all' ? Math.max(1, allRows.length, Number(pageMeta.total) || 1) : orderRowsPerPage;
  const isServerWindowed = orderRowsPerPage !== 'all' && !filterOnlyMyAssignments && Number.isFinite(Number(pageMeta.total)) && Number(pageMeta.total) > 0 && allRows.length <= effectivePageSize;
  const totalRows = isServerWindowed ? Number(pageMeta.total) : allRows.length;
  const totalPages = orderRowsPerPage === 'all' ? 1 : Math.max(1, Math.ceil(totalRows / effectivePageSize));
  orderCurrentPage = Math.min(Math.max(orderCurrentPage, 1), totalPages);

  let rangeStart = 0;
  let rangeEnd = 0;
  let rows = [];

  if (isServerWindowed) {
    rangeStart = Number.isFinite(Number(pageMeta.offset)) ? Number(pageMeta.offset) : (orderCurrentPage - 1) * effectivePageSize;
    rangeEnd = Math.min(rangeStart + allRows.length, totalRows);
    rows = allRows;
  } else {
    rangeStart = (orderCurrentPage - 1) * effectivePageSize;
    rangeEnd = Math.min(rangeStart + effectivePageSize, totalRows);
    rows = allRows.slice(rangeStart, rangeEnd);
  }

  const networkGroupCounts = activeOrderDetailKind === 'network'
    ? rows.reduce((acc, w) => {
      const g = getNetworkOrderTurnGroup(w).group;
      acc[g] = (acc[g] || 0) + 1;
      return acc;
    }, { my_action: 0, other_area: 0, done: 0 })
    : null;
  const showTurnDividers = Boolean(activeOrderDetailKind === 'network' && rows.length > 0 && networkGroupCounts);
  let lastRenderedTurnGroup = '';

  wrap.innerHTML = `
    <div class="table-wrap clean">
      <table class="table order-table">
        ${renderOrdersTableHead(activeSort)}
        <tbody>
          ${rows.map(w => {
    let dividerRowHtml = '';
    if (showTurnDividers) {
      const turnMeta = getNetworkOrderTurnGroup(w);
      if (turnMeta.group !== lastRenderedTurnGroup) {
        lastRenderedTurnGroup = turnMeta.group;
        const count = networkGroupCounts[turnMeta.group] || 0;
        const icon = turnMeta.group === 'my_action' ? '⚡' : (turnMeta.group === 'other_area' ? '↔' : '✓');
        const subText = turnMeta.group === 'my_action'
          ? 'Requieren respuesta o acción de tu parte'
          : (turnMeta.group === 'other_area' ? 'En atención o espera de confirmación de otra área' : 'Casos finalizados');
        dividerRowHtml = `
          <tr class="order-turn-divider-row is-${turnMeta.group}" data-turn-group="${turnMeta.group}">
            <td colspan="9">
              <div class="order-turn-divider-inner">
                <span class="order-turn-divider-pill is-${turnMeta.group}">
                  <span class="order-turn-divider-icon" aria-hidden="true">${icon}</span>
                  <strong>${orderEscape(turnMeta.label)}</strong>
                  <span class="order-turn-divider-count">${count}</span>
                </span>
                <span class="order-turn-divider-sub">${orderEscape(subText)}</span>
                <span class="order-turn-divider-line" aria-hidden="true"></span>
              </div>
            </td>
          </tr>
        `;
      }
    }
    const target = getOrderTarget(w);
    const rowReported = w.status === 'completada' || w.status === 'no_realizado';
    const rowStatus = getOrderStatusMeta(w);
    const isSoporte = userHasRole('soporte');
    const isAtencion = userHasRole('atencion_clientes');
    const isAdmin = userHasRole('administrador', 'admin');
    const currentActor = getCurrentUser();
    const isReopened = typeof isOrderReopened === 'function' ? isOrderReopened(w) : false;
    const reopenCount = typeof getOrderReopenCount === 'function' ? getOrderReopenCount(w) : (isReopened ? 1 : 0);
    const reopenLabel = reopenCount > 1 ? `Reabierto (${reopenCount} veces)` : 'Reabierto (1 vez)';
    const reopenTitle = reopenCount > 1 ? `Detalle reabierto ${reopenCount} veces` : 'Detalle reabierto 1 vez';
    const unreadChatCount = typeof getOrderUnreadMessagesCount === 'function' ? getOrderUnreadMessagesCount(w, currentActor) : 0;

    const isSentToAttention = isNetworkSupportToAttention(w);
    const isCreator = typeof isOrderCreator === 'function' ? isOrderCreator(w, currentActor) : (
      Boolean(currentActor && (
        (w.createdById && String(w.createdById).trim() === String(currentActor.id).trim()) ||
        (w.createdByUsername && String(w.createdByUsername).toLowerCase().trim() === String(currentActor.username || '').toLowerCase().trim()) ||
        (w.createdByName && String(w.createdByName).toLowerCase().trim() === String(currentActor.name || '').toLowerCase().trim())
      ))
    );
    let canReopen = false;
    if (rowReported) {
      if (isAdmin || isCreator) {
        canReopen = true;
      } else if (w.detailKind === 'network') {
        if (isSentToAttention) {
          // Requerimiento enviado por Soporte a Atención: solo Soporte puede reabrirlo
          canReopen = isSoporte;
        } else {
          // Reporte de red enviado por Atención a Soporte: solo Atención puede reabrirlo
          canReopen = isAtencion;
        }
      } else {
        canReopen = isSoporte || (isAtencion && isCreatedByAttention(w));
      }
    }

    const isMirroredModemInRes = isMirroredModemInResidentialView(w);
    const isNetworkRow = w.detailKind === 'network' && !isMirroredModemInRes;
    const pendingAction = getOrderPendingUserAction(w);
    const rowIsDoneVisual = (isNetworkRow || isMirroredModemInRes) ? (w.status === 'completada') : rowReported;
    let networkQuickActions = '';
    if (isNetworkRow) {
      const isAssignedToOther = (w.assignedUserId || w.assignedUserName) && !isOrderAssignedToUser(w, currentActor);
      const isCheckingByOther = w.reviewOpenedById && w.reviewOpenedById !== currentActor.id;
      const targetArea = isSentToAttention ? 'atencion_clientes' : 'soporte';
      const belongsToAttention = targetArea === 'atencion_clientes';
      const allowedRoleToRetake = isAdmin || (belongsToAttention
        ? (isAtencion && !isSoporte)
        : (isSoporte && !isAtencion));
      const canRetake = typeof canUserRetakeNetworkOrder === 'function'
        ? canUserRetakeNetworkOrder(w, currentActor)
        : (!rowReported && allowedRoleToRetake && (isAssignedToOther || isCheckingByOther || !w.assignedUserId));

      const retakeDisabledReason = rowReported
        ? 'El detalle ya fue concluido'
        : (!allowedRoleToRetake
          ? (belongsToAttention ? 'Asignado a Atención a clientes' : 'Asignado a Soporte técnico')
          : 'Ya estás a cargo de este caso');

      networkQuickActions = `
                <button type="button" class="btn net-btn-open" onclick="event.stopPropagation();selectOrderRow('${w.id}');openOrderTechnicianReport('${w.id}')" title="Abrir detalle y conversación" aria-label="Abrir detalle y conversación">
                  <svg class="btn-action-svg" viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                  ${unreadChatCount > 0 ? `<span class="net-unread-chat-dot" title="${unreadChatCount} nuevo(s) mensaje(s)">${unreadChatCount}</span>` : ''}
                </button>
                ${canRetake ? `
                  <button type="button" class="btn net-btn-retake" onclick="event.stopPropagation();selectOrderRow('${w.id}');takeOverNetworkOrder('${w.id}')" title="Asignarme la atención de este caso">
                    <svg class="btn-action-svg" viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg> Retomar
                  </button>
                ` : `
                  <button type="button" class="btn net-btn-retake net-btn-retake-disabled" disabled title="${orderEscape(retakeDisabledReason)}" aria-label="${orderEscape(retakeDisabledReason)}">
                    <svg class="btn-action-svg" viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg> Retomar
                  </button>
                `}
              `;
    }

    const rowUnresolvable = typeof isConfirmedUnresolvableOrder === 'function' && isConfirmedUnresolvableOrder(w);
    const sentPhysicalBadgeHtml = isNetworkRow ? renderSentToPhysicalBadge(w, { compact: true }) : '';
    const trClasses = [
      rowUnresolvable ? 'is-unresolvable' : (rowIsDoneVisual ? 'order-row-done' : (w.detailKind === 'physical' ? 'order-row-open' : '')),
      selectedOrderRowId === String(w.id) ? 'order-row-selected' : '',
      isMirroredModemInRes ? 'is-mirrored-modem-red' : '',
      isNetworkRow && pendingAction.requiresMyAction ? 'order-row-action-required' : '',
      isNetworkRow && pendingAction.waitingOther ? 'order-row-waiting-counterparty' : ''
    ].filter(Boolean).join(' ');

    return `${dividerRowHtml}
              <tr data-order-id="${orderEscape(w.id)}" onclick="selectOrderRow('${w.id}', event)" class="${trClasses}">
                <td data-label="Folio">
                  <div class="order-folio-cell">
                    <strong class="order-folio">${orderEscape(getOrderFolio(w))}</strong>
                    ${isNetworkRow && reopenCount > 0 ? `<span class="order-reopened-badge" title="${reopenTitle}"><svg class="order-reopened-icon" viewBox="0 0 24 24"><path d="M1 4v6h6M23 20v-6h-6"/><path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"/></svg> ${reopenLabel}</span>` : ''}
                  </div>
                </td>
                <td data-label="Zona">${orderEscape(getZoneLabel(target.zone || w.region) || '--')}</td>
                <td data-label="Lugar"><strong class="order-place-main">${orderEscape(getOrderPlace(w))}</strong>${activeOrderDetailKind === 'physical' ? renderPhysicalOrderDates(w) : ''}</td>
                <td data-label="Cliente" class="order-td-client"><strong class="order-client-main" title="${orderEscape(w.clientName || '--')}">${orderEscape(w.clientName || '--')}</strong>${w.clientPhone ? `<div class="order-client-phone">${orderEscape(w.clientPhone)}</div>` : ''}</td>
                <td data-label="Detalle">
                  <span class="order-category-badge">${orderEscape(orderCategoryLabel(getOrderCategory(w)))}</span>${isMirroredModemInRes ? '<span class="order-mirrored-net-badge" title="Sincronizado en vivo desde Detalles de red (solo lectura aquí)">Desde Red</span>' : ''}${(typeof isInformationalNonDetailCategory === 'function' ? isInformationalNonDetailCategory(getOrderCategory(w)) : getOrderCategory(w) === 'antena_inalambrica_proposito') ? '<span class="order-info-only-tag" title="Registro informativo: no cuenta en métricas ni prioridad">No cuenta</span>' : ''}
                  ${(() => {
                    const hasResInfo = w.detailKind === 'residential' && w.technicianReport?.residentialInstallation;
                    const detailLine = hasResInfo ? getResidentialAdditionalNotes(w, w.technicianReport.residentialInstallation) : w.description;
                    if (detailLine) return `<div class="order-detail-text">${orderEscape(detailLine)}</div>`;
                    if (!hasResInfo && w.title && w.title !== orderCategoryLabel(getOrderCategory(w))) {
                      return `<div class="order-detail-text">${orderEscape(w.title)}</div>`;
                    }
                    return '';
                  })()}
                  ${w.detailKind === 'physical' ? `
                    <div class="order-infrastructure-tags" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">
                      ${w.equipmentName ? `<span class="order-equip-tag" style="display:inline-flex;align-items:center;gap:4px;font-size:9.5px;font-weight:700;padding:2px 7px;border-radius:999px;background:#ede9fe;color:#6d28d9;border:1px solid #ddd6fe;"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M4.93 19.07 19.07 4.93"/></svg> Antena: ${orderEscape(w.equipmentName)}</span>` : ''}
                      ${w.nodeName ? `<span class="order-node-tag" style="display:inline-flex;align-items:center;gap:4px;font-size:9.5px;font-weight:700;padding:2px 7px;border-radius:999px;background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd;"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg> Pueblo: ${orderEscape(w.nodeName)}</span>` : ''}
                      ${w.originNetworkFolio ? `<span class="order-origin-tag" style="display:inline-flex;align-items:center;gap:3px;font-size:9.5px;font-weight:700;padding:2px 7px;border-radius:999px;background:#fef3c7;color:#92400e;border:1px solid #fde68a;">Red: ${orderEscape(w.originNetworkFolio)}</span>` : ''}
                      ${w.updatedByName && w.updatedAt && w.updatedAt !== w.createdAt ? `<span class="order-editor-tag" style="display:inline-flex;align-items:center;gap:4px;font-size:9.5px;font-weight:700;padding:2px 7px;border-radius:999px;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;" title="Última edición por ${orderEscape(w.updatedByName)} el ${new Date(w.updatedAt).toLocaleString('es-MX')}">Editado: ${renderUserColorChip(w.updatedByName, w.updatedById)}</span>` : ''}
                    </div>
                  ` : (w.detailKind === 'residential' ? (() => {
                    const resInfo = w.technicianReport?.residentialInstallation || {};
                    const canEditIp = typeof userHasRole === 'function' && userHasRole('administrador', 'admin', 'soporte');
                    const missingAdmin = isResidentialMissingAdminData(w);
                    return `<div class="order-infrastructure-tags" style="display:flex;flex-wrap:wrap;gap:5px;margin-top:5px;align-items:center;">
                      ${resInfo.serialNumber ? `<span style="display:inline-flex;align-items:center;gap:4px;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;">Serie: ${orderEscape(resInfo.serialNumber)}</span>` : ''}
                      ${(resInfo.serialPhoto || resInfo.modemPhoto) ? `<span style="display:inline-flex;align-items:center;gap:3px;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:#ede9fe;color:#6d28d9;border:1px solid #ddd6fe;">📷 Serie</span>` : ''}
                      <span style="display:inline-flex;align-items:center;gap:4px;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd;">IP: ${orderEscape(resInfo.ip || 'Sin asignar')}</span>
                      ${w.category === 'instalacion_residencial' && canEditIp ? `<button type="button" class="order-inline-chip-btn" onclick="event.stopPropagation();openEditResidentialIpModal('${orderEscape(w.id)}')" title="Editar IP y número de serie">✎ IP / Serie</button>` : ''}
                      ${w.category === 'instalacion_residencial' && (resInfo.contractPhoto || (Array.isArray(resInfo.contractPhotos) && resInfo.contractPhotos.length)) ? `<button type="button" class="order-inline-chip-btn" onclick="event.stopPropagation();openOrderContractPhotos('${orderEscape(w.id)}')" title="Ver foto del contrato">📄 Ver contrato</button>` : ''}
                      ${missingAdmin && canEditIp ? `<button type="button" class="order-inline-chip-btn is-admin-fill" onclick="event.stopPropagation();openEditResidentialAdminModal('${orderEscape(w.id)}')" title="Completar zona, tipo, corte, costo e IP">✎ Completar</button>` : ''}
                    </div>`;
                  })() : `
                    <div class="order-assignment-tags">
                      ${w.assignedUserName ? (w.assignedUserName.split(',').map(s => s.trim()).filter(Boolean).map(name => renderUserColorChip(name, w.assignedUserId)).join('')) : ''}
                      ${(() => { const resolver = w.technicianReport?.completedByName || w.attentionSolvedByName || w.completedByName || ''; return resolver && ['resuelto_soporte', 'completada', 'no_realizado'].includes(w.status) ? `<span class="order-resolved-by-badge" title="Resuelto por ${orderEscape(resolver)}">✔ ${renderUserColorChip(resolver, w.technicianReport?.completedById || w.completedById || '')}</span>` : ''; })()}
                      ${isNetworkRow && !rowReported && ((isSentToAttention && (isSoporte || isAdmin)) || (!isSentToAttention && (isAtencion || isAdmin))) ? `<button type="button" class="order-inline-chip-btn net-btn-reassign" onclick="event.stopPropagation();openReassignNetworkOrder('${w.id}')" title="Reasignar responsable del caso">⇄ Reasignar</button>` : ''}
                      ${w.reviewOpenedByName && !['completada', 'no_realizado'].includes(w.status) && !((w.assignedUserName || '').includes(w.reviewOpenedByName)) && isReviewerInTargetArea(w) ? `
                        <span class="order-checking-badge" title="Atendiendo actualmente: ${orderEscape(w.reviewOpenedByName)}" style="display:inline-flex;align-items:center;flex-wrap:nowrap;white-space:nowrap;word-break:keep-all;overflow-wrap:normal;gap:4px;font-size:10.5px;font-weight:700;padding:2px 8px;border-radius:12px;background:#fef3c7;color:#92400e;border:1px solid #fde68a;max-width:100%;box-sizing:border-box;">
                          <svg style="width:11px;height:11px;fill:none;stroke:currentColor;stroke-width:2;flex-shrink:0;" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                          <span class="order-checking-label" style="white-space:nowrap;flex-shrink:0;">${w.reviewOpenedById === (currentActor.id || '') ? 'En atención' : 'Atendiendo:'}</span>
                          ${renderUserColorChip(w.reviewOpenedByName, w.reviewOpenedById)}
                        </span>
                      ` : ''}
                    </div>
                  `)}
                </td>
                ${activeOrderDetailKind === 'network' ? `
                  <td data-label="Fecha y hora" class="order-datetime-cell">
                    <div class="order-datetime-val">
                      <span class="order-datetime-date">${formatOrderDate(w.createdAt || w.updatedAt)}</span>
                      <span class="order-datetime-time">${formatOrderTime(w.createdAt || w.updatedAt)}</span>
                    </div>
                  </td>
                ` : `
                  <td data-label="Tipo">${orderEscape(getOrderDisplayType(w))}</td>
                `}
                <td data-label="Prioridad"><span class="priority-badge priority-${orderEscape(w.priority || 'media')}"><span class="priority-dot"></span>${orderEscape(pl(w.priority || 'media'))}</span></td>
                <td data-label="Estado">
                  <div class="order-state-cell">
                    <span class="order-status-badge ${rowStatus.className}">${orderEscape(rowStatus.label)}</span>
                    ${sentPhysicalBadgeHtml}
                    ${isNetworkRow && pendingAction.requiresMyAction ? `<button type="button" class="order-action-needed-pill is-${pendingAction.kind || 'action'}-pill" onclick="event.stopPropagation();selectOrderRow('${w.id}');openOrderTechnicianReport('${w.id}')" title="Se requiere tu confirmación en este detalle">${orderEscape(pendingAction.badge)}</button>` : ((isNetworkRow && pendingAction.waitingOther) || (isMirroredModemInRes && pendingAction.badge) ? `<span class="order-waiting-other-pill is-${pendingAction.kind || 'waiting'}-pill">${orderEscape(pendingAction.badge)}</span>` : '')}
                  </div>
                </td>
                <td data-label="Acción">
                  <div class="order-actions">
                    ${isMirroredModemInRes ? `
                      <button type="button" class="btn order-modem-chat-redirect-btn" onclick="event.stopPropagation();openModemNetworkChatRedirect('${orderEscape(w.id)}')" title="Ir al chat de este detalle en Detalles de red" aria-label="Ir al chat en Detalles de red">
                        <svg class="btn-action-svg" viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                        <span>Ir al chat (Red)</span>
                        ${unreadChatCount > 0 ? `<span class="net-unread-chat-dot" title="${unreadChatCount} nuevo(s) mensaje(s)">${unreadChatCount}</span>` : ''}
                      </button>
                    ` : (isNetworkRow ? `
                      ${networkQuickActions}
                      ${rowReported ? (canReopen ? `
                        <button class="btn order-reopen-action" title="Reabrir detalle para nueva atención" aria-label="Reabrir detalle para nueva atención" onclick="event.stopPropagation();reopenCompletedWO('${w.id}')">${orderActionIcon('reopen')}</button>
                      ` : `
                        <button class="btn order-reopen-action order-reopen-disabled" disabled style="opacity:0.35;cursor:not-allowed;" title="No tienes permiso para reabrir este detalle" aria-label="No tienes permiso para reabrir este detalle">${orderActionIcon('reopen')}</button>
                      `) : (canEditOrder(w) ? `
                        <button class="btn order-edit-action" title="Editar información del detalle" aria-label="Editar información del detalle" onclick="openWO('${w.id}')">${orderActionIcon('edit')}</button>
                      ` : `
                        <button class="btn order-edit-action order-edit-disabled" disabled style="opacity:0.35;cursor:not-allowed;" title="Solo quien creó el detalle puede editarlo" aria-label="Solo quien creó el detalle puede editarlo">${orderActionIcon('edit')}</button>
                      `)}
                      <button class="btn order-delete-action" title="${userHasRole('administrador', 'admin') ? 'Eliminar detalle definitivamente' : 'Solicitar eliminación del detalle'}" aria-label="${userHasRole('administrador', 'admin') ? 'Eliminar detalle definitivamente' : 'Solicitar eliminación del detalle'}" onclick="deleteWO('${w.id}')">${orderActionIcon('delete')}</button>
                    ` : `
                      <button class="btn order-view-report" title="${rowReported ? 'Ver resolución y fotos' : 'Ver registro físico'}" aria-label="${rowReported ? 'Ver resolución y fotos' : 'Ver registro físico'}" onclick="openOrderTechnicianReport('${w.id}')">${orderActionIcon('view')}${(() => { const pCount = getOrderReportPhotos(w).length; if (w.detailKind === 'physical') return `<span>Ver${pCount > 0 ? ` (${pCount})` : ''}</span>`; return pCount > 0 ? `<span style="margin-left:3px;font-size:11px;font-weight:800;">(${pCount})</span>` : (rowReported ? '<span style="margin-left:3px;font-size:11px;font-weight:700;">Ver</span>' : ''); })()}</button>
                      ${canEditOrder(w) ? `
                        <button class="btn order-edit-action" title="Editar información del registro físico" aria-label="Editar información del registro físico" onclick="openWO('${w.id}')">${orderActionIcon('edit')}</button>
                      ` : `
                        <button class="btn order-edit-action order-edit-disabled" disabled style="opacity:0.35;cursor:not-allowed;" title="Solo quien creó el detalle puede editarlo" aria-label="Solo quien creó el detalle puede editarlo">${orderActionIcon('edit')}</button>
                      `}
                      ${rowReported ? (canReopen ? `
                        <button class="btn order-reopen-action" title="Reabrir detalle para nueva atención" aria-label="Reabrir detalle para nueva atención" onclick="event.stopPropagation();reopenCompletedWO('${w.id}')">${orderActionIcon('reopen')}</button>
                      ` : `
                        <button class="btn order-reopen-action order-reopen-disabled" disabled style="opacity:0.35;cursor:not-allowed;" title="No tienes permiso para reabrir este detalle" aria-label="No tienes permiso para reabrir este detalle">${orderActionIcon('reopen')}</button>
                      `) : `
                        ${w.detailKind !== 'residential' || w.category !== 'instalacion_residencial' || canCompleteResidentialInstallation(w) ? `<button class="btn order-complete-action" style="border-color:#a7f3d0!important;background:#ecfdf5!important;color:#059669!important;" title="${w.detailKind === 'residential' ? 'Completar instalación residencial' : 'Completar registro físico'}" aria-label="${w.detailKind === 'residential' ? 'Completar instalación residencial' : 'Completar registro físico'}" onclick="event.stopPropagation();markWODone('${w.id}')">${orderActionIcon('complete')}${w.detailKind === 'residential' ? ' Completar' : ''}</button>` : ''}
                      `}
                      <button class="btn order-delete-action" title="${userHasRole('administrador', 'admin') ? 'Eliminar registro definitivamente' : 'Solicitar eliminación del detalle'}" aria-label="${userHasRole('administrador', 'admin') ? 'Eliminar registro definitivamente' : 'Solicitar eliminación del detalle'}" onclick="deleteWO('${w.id}')">${orderActionIcon('delete')}</button>
                    `)}
                  </div>
                </td>
              </tr>`;
  }).join('')}
        </tbody>
      </table>
    </div>
    ${renderOrderPagination(totalRows, rangeStart, rangeEnd, totalPages)}`;
}

function renderOrderPagination(totalRows, rangeStart, rangeEnd, totalPages) {
  return `<div class="inventory-pagination order-table-footer">
    <div class="inventory-page-nav order-pagination-nav">
      <button type="button" class="inventory-page-button order-page-button" aria-label="Primera página" title="Primera página" onclick="changeOrderPage(1)" ${orderCurrentPage <= 1 ? 'disabled' : ''}>«</button>
      <button type="button" class="inventory-page-button order-page-button" aria-label="Página anterior" title="Página anterior" onclick="changeOrderPage(${orderCurrentPage - 1})" ${orderCurrentPage <= 1 ? 'disabled' : ''}>‹</button>
      <span class="inventory-page-indicator order-page-indicator">Página ${orderCurrentPage} de ${totalPages}</span>
      <button type="button" class="inventory-page-button order-page-button" aria-label="Página siguiente" title="Página siguiente" onclick="changeOrderPage(${orderCurrentPage + 1})" ${orderCurrentPage >= totalPages ? 'disabled' : ''}>›</button>
      <button type="button" class="inventory-page-button order-page-button" aria-label="Última página" title="Última página" onclick="changeOrderPage(${totalPages})" ${orderCurrentPage >= totalPages ? 'disabled' : ''}>»</button>
      <span class="order-page-total-label">(${totalRows ? rangeStart + 1 : 0}-${rangeEnd} de ${totalRows} detalles)</span>
    </div>
    <label class="inventory-page-size order-page-size"><span>Filas por página:</span><select onchange="changeOrderPageSize(this.value)"><option value="5" ${orderRowsPerPage === 5 ? 'selected' : ''}>5</option><option value="10" ${orderRowsPerPage === 10 ? 'selected' : ''}>10</option><option value="15" ${orderRowsPerPage === 15 ? 'selected' : ''}>15</option><option value="25" ${orderRowsPerPage === 25 ? 'selected' : ''}>25</option><option value="50" ${orderRowsPerPage === 50 ? 'selected' : ''}>50</option><option value="100" ${orderRowsPerPage === 100 ? 'selected' : ''}>100</option><option value="all" ${orderRowsPerPage === 'all' ? 'selected' : ''}>Todos</option></select></label>
  </div>`;
}

/* ==========================================================================
   CONTROLADORES DE MODALES Y ACCIONES PARA DETALLES DE RED
   (Resolver detalle de Soporte y Devolver / Conforme de Atención a clientes)
   ========================================================================== */

let netresEvidencePhotos = [];

function renderNetresEvidencePhotos() {
  const container = document.getElementById('netres-evidence-preview');
  if (!container) return;
  if (!netresEvidencePhotos.length) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML = netresEvidencePhotos.map((photo, index) => `
    <div class="netres-evidence-item">
      <img src="${orderEscape(photo)}" alt="Evidencia ${index + 1}" style="cursor:zoom-in" onclick="openEvidenceGallery(netresEvidencePhotos, ${index})" title="Clic para ampliar y explorar evidencia">
      <button type="button" aria-label="Eliminar" onclick="removeNetresEvidencePhoto(${index})">&times;</button>
    </div>
  `).join('');
}

function removeNetresEvidencePhoto(index) {
  netresEvidencePhotos.splice(index, 1);
  renderNetresEvidencePhotos();
}

async function handleNetresEvidenceFile(event) {
  const file = event.target?.files?.[0];
  if (!file) return;
  try {
    const dataUrl = await compressWOEvidenceImage(file);
    if (dataUrl) {
      netresEvidencePhotos.push(dataUrl);
      renderNetresEvidencePhotos();
    }
  } catch (err) {
    notify('No se pudo procesar la imagen seleccionada.', 'err');
  } finally {
    event.target.value = '';
  }
}

function openResolveNetworkModal(id) {
  const order = (state.workOrders || []).find(x => x.id === id && !x.deletedAt);
  if (!order) return notify('No se encontró el detalle de red.', 'err');
  if (typeof userCanActOnNetworkTarget === 'function' && !userCanActOnNetworkTarget(order)) {
    return notify(isNetworkSupportToAttention(order)
      ? 'Acción restringida: Este detalle corresponde a Atención a clientes.'
      : 'Acción restringida: Este detalle corresponde a Soporte técnico.', 'warn');
  }
  if (typeof markNotificationReadByOrderId === 'function') {
    markNotificationReadByOrderId(id);
  }

  const currentUser = getCurrentUser();
  const userName = currentUser.name || currentUser.username || 'Soporte';

  // Si nadie lo está checando todavía y el usuario es Soporte, marcar inicio de revisión
  if (!order.reviewOpenedById && (typeof userCanActOnNetworkTarget === 'function' ? userCanActOnNetworkTarget(order, currentUser) : true)) {
    order.reviewOpenedById = currentUser.id || '';
    order.reviewOpenedByName = userName;
    order.reviewOpenedByUsername = currentUser.username || '';
    order.reviewOpenedAt = new Date().toISOString();
    if (order.status === 'pendiente') {
      order.status = 'en_revision';
    }
    saveRecord('workOrders', order).catch(() => { });
    if (typeof broadcastNetworkOrderChange === 'function') {
      broadcastNetworkOrderChange(order, 'checking');
    }
    setTimeout(() => { if (typeof renderWOs === 'function') renderWOs(); }, 60);
  }

  document.getElementById('netres-order-id').value = order.id;
  document.getElementById('netres-solution').value = '';
  netresEvidencePhotos = [];
  renderNetresEvidencePhotos();

  const isSentToAttention = isNetworkSupportToAttention(order);
  const modalTitle = document.getElementById('netres-modal-title');
  const modalSub = document.getElementById('netres-modal-subtitle');
  if (modalTitle) {
    modalTitle.textContent = isSentToAttention ? 'Responder requerimiento a Soporte' : 'Resolver detalle de red';
  }
  if (modalSub) {
    modalSub.textContent = isSentToAttention
      ? 'Registra la respuesta o confirmación para Soporte técnico.'
      : 'Registra la solución técnica implementada y notifica a Atención a clientes.';
  }

  const summary = document.getElementById('netres-order-summary');
  const returnFollowUp = (Array.isArray(order.followUps) ? order.followUps : [])
    .slice()
    .reverse()
    .find(f => f.action === 'devuelto_soporte');

  if (summary) {
    const canRetakeHere = typeof canUserRetakeNetworkOrder === 'function' ? canUserRetakeNetworkOrder(order, currentUser) : false;
    const isCheckingByOther = canRetakeHere && order.reviewOpenedByName && order.reviewOpenedById !== currentUser.id;
    const isAssignedToOther = canRetakeHere && (order.assignedUserId || order.assignedUserName) && !isOrderAssignedToUser(order, currentUser);

    summary.innerHTML = `
      ${isCheckingByOther ? `
        <div class="netres-checking-alert" style="background:#fffbeb;border:1px solid #fde68a;color:#92400e;padding:10px 14px;border-radius:10px;margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <strong>${orderEscape(order.reviewOpenedByName)} se encuentra atendiendo este detalle</strong>
            <div style="font-size:12px;color:#b45309;">${orderEscape(orderReviewOpenedSummary(order) || 'Iniciado recientemente')}</div>
          </div>
          <button type="button" class="btn" style="background:#f59e0b;color:#fff;font-size:12px;font-weight:800;padding:6px 12px;border-radius:8px;border:none;cursor:pointer;" onclick="takeOverNetworkOrder('${order.id}')">Asignarme y continuar atención</button>
        </div>
      ` : (isAssignedToOther ? `
        <div class="netres-reassign-banner" style="background:#f0f9ff;border:1px solid #bae6fd;color:#0369a1;padding:8px 12px;border-radius:8px;margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <span>Este reporte estaba asignado a <strong>${orderEscape(order.assignedUserName || 'otro compañero')}</strong>. Puedes resolverlo directamente o asumir la asignación.</span>
          <button type="button" class="btn" style="background:#0284c7;color:#fff;font-size:11px;font-weight:700;padding:4px 10px;border-radius:6px;border:none;cursor:pointer;" onclick="takeOverNetworkOrder('${order.id}')">Tomar asignación del reporte</button>
        </div>
      ` : '')}
      <div class="netres-summary-row">
        <span><strong>Folio:</strong> ${orderEscape(getOrderFolio(order))}</span>
        <span><strong>Cliente:</strong> ${orderEscape(order.clientName || 'Sin nombre')}</span>
      </div>
      <div class="netres-summary-row">
        <span><strong>Asignado a:</strong> ${orderEscape(order.assignedUserName || (isSentToAttention ? 'Todo el equipo de Atención' : 'Todo el equipo de Soporte'))}</span>
        <span><strong>Reportado por:</strong> ${orderEscape(order.createdByName || order.createdByUsername || (isSentToAttention ? 'Soporte técnico' : 'Atención a clientes'))}</span>
      </div>
      ${order.clientPhone || order.phone ? `
      <div class="netres-summary-row">
        <span><strong>Teléfono:</strong> ${orderEscape(order.clientPhone || order.phone)}</span>
      </div>` : ''}
      <div class="netres-summary-detail">
        <strong>Detalle reportado:</strong> ${orderEscape(order.description || order.title || orderCategoryLabel(getOrderCategory(order)))}
      </div>
      ${order.status === 'devuelto_soporte' ? `
        <div class="netres-alert-returned" style="background:#fee2e2;border:1px solid #fca5a5;color:#991b1b;padding:12px 14px;border-radius:9px;margin-top:12px;">
          <div style="font-size:12px;font-weight:800;display:flex;align-items:center;gap:6px;">Motivo de devolución (${isSentToAttention ? 'Aclaración solicitada' : 'Cliente no conforme'}):</div>
          <div style="margin-top:5px;font-size:13px;font-weight:600;line-height:1.45;color:#7f1d1d;">${orderEscape(order.returnReason || returnFollowUp?.note || 'Se solicitó aclaración o revisión.')}</div>
          ${order.returnByName ? `<div style="font-size:11px;color:#991b1b;margin-top:4px;opacity:0.9;">Devuelto por: <strong>${orderEscape(order.returnByName)}</strong></div>` : ''}
        </div>
      ` : ''}
    `;
  }

  // Escuchar pegado de capturas con Ctrl + V dentro del modal
  const modal = document.getElementById('network-resolve-mo');
  if (modal && !modal.dataset.pasteBound) {
    modal.dataset.pasteBound = '1';
    modal.addEventListener('paste', async (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            const dataUrl = await compressWOEvidenceImage(blob);
            if (dataUrl) {
              netresEvidencePhotos.push(dataUrl);
              renderNetresEvidencePhotos();
              notify('Captura adjuntada correctamente.', 'ok');
            }
          }
        }
      }
    });
  }

  const unresModalBtn = document.querySelector('#network-resolve-mo .btn-modal-unresolvable');
  if (unresModalBtn) {
    unresModalBtn.style.display = canRoleDeclareUnresolvable(order) ? '' : 'none';
  }

  OM('network-resolve-mo');
  setTimeout(() => document.getElementById('netres-solution')?.focus(), 100);
}

async function submitNetworkResolution() {
  const id = document.getElementById('netres-order-id')?.value;
  const solution = document.getElementById('netres-solution')?.value.trim();
  if (!id) return;
  if (!solution) {
    notify('Por favor describa con claridad la solución o intervención técnica aplicada.', 'err');
    document.getElementById('netres-solution')?.focus();
    return;
  }

  const order = (state.workOrders || []).find(x => x.id === id && !x.deletedAt);
  if (!order) return notify('No se encontró el detalle de red solicitado.', 'err');

  const isSentToAttention = isNetworkSupportToAttention(order);
  const isSoporte = userHasRole('soporte');
  const isAtencion = userHasRole('atencion_clientes');

  if (isSentToAttention && isSoporte && !userHasRole('administrador', 'admin')) {
    return notify('Acción restringida: Los detalles asignados a Atención a clientes deben ser atendidos y concluidos por Atención.', 'warn');
  }
  if (!isSentToAttention && isAtencion && !userHasRole('administrador', 'admin')) {
    return notify('Acción restringida: Los detalles asignados a Soporte técnico deben ser resueltos por Soporte.', 'warn');
  }

  const folio = getOrderFolio(order);
  const confirmed = await askConfirmation({
    title: isSentToAttention ? '¿Confirmar envío de respuesta?' : '¿Confirmar resolución técnica?',
    message: isSentToAttention
      ? `Se remitirá formalmente la respuesta a Soporte técnico para su verificación. ¿Desea proceder?`
      : `Se registrará la solución técnica del reporte. El estado cambiará a "Resuelto" para su validación. ¿Desea proceder?`,
    confirmText: isSentToAttention ? 'Confirmar y enviar respuesta' : 'Confirmar y registrar solución',
    cancelText: 'Continuar editando',
    tone: 'ok'
  });
  if (!confirmed) return;

  const currentUser = getCurrentUser();
  const userName = currentUser.name || currentUser.username || (isSentToAttention ? 'Atención a clientes' : 'Soporte técnico');
  const now = new Date().toISOString();

  order.status = 'resuelto_soporte';
  order.updatedAt = now;
  order.updatedById = currentUser.id || '';
  if (!order.assignedUserId) {
    order.assignedUserId = currentUser.id || '';
    order.assignedUserName = userName || '';
  }

  const prevReport = order.technicianReport && typeof order.technicianReport === 'object' ? order.technicianReport : {};
  order.technicianReport = {
    ...prevReport,
    solution,
    result: 'resuelto',
    completedByName: userName,
    completedBy: currentUser.id || '',
    completedAt: now,
    evidencePhotos: netresEvidencePhotos.slice(),
    evidencePhoto: netresEvidencePhotos[0] || prevReport.evidencePhoto || ''
  };

  const actionTag = isSentToAttention ? 'Atendido por Atención a clientes' : 'Resuelto por Soporte técnico';
  appendSharedNetworkFollowUp(order, 'resuelto_soporte', actionTag, solution, netresEvidencePhotos);
  if (isSentToAttention) {
    appendSharedNetworkFollowUp(order, 'closure_proposed_atencion', 'Conclusión enviada por Atención a clientes', solution, netresEvidencePhotos);
  } else {
    appendSharedNetworkFollowUp(order, 'closure_proposed_soporte', 'Resolución confirmada por Soporte', solution, netresEvidencePhotos);
  }
  setUpdatedAudit(order, isSentToAttention ? 'respondió requerimiento a Soporte' : 'resolvió reporte de red');

  let saved = false;
  try {
    if (typeof postWorkOrderReportToCloud === 'function') {
      const res = await postWorkOrderReportToCloud(order);
      saved = res?.ok === true;
    }
  } catch (err) {
    console.warn('Error en postWorkOrderReportToCloud, intentando saveRecord', err);
  }

  if (!saved) {
    saved = await saveRecord('workOrders', order);
  }

  if (!saved) {
    notify('No fue posible guardar la resolución técnica. Por favor intente nuevamente.', 'err');
    return;
  }

  CM('network-resolve-mo');
  updateOrderChatLive(order);
  try {
    if (typeof broadcastNetworkOrderChange === 'function') {
      broadcastNetworkOrderChange(order, 'resolved');
    }
  } catch (e) {
    console.warn('broadcastNetworkOrderChange error:', e);
  }
  notify('Detalle resuelto.', 'ok');
  await loadOrderPage();
  updateOrderChatLive(order);
  if (_closingChatAfterResolution) {
    _closingChatAfterResolution = false;
    closeOrderReportModalDirectly();
  }
}

async function startAttendingNetworkOrder(id) {
  const order = (state.workOrders || []).find(x => x.id === id && !x.deletedAt);
  if (!order) return notify('No se encontró el detalle de red.', 'err');
  if (typeof userCanActOnNetworkTarget === 'function' && !userCanActOnNetworkTarget(order)) {
    return notify(isNetworkSupportToAttention(order)
      ? 'Acción restringida: Este detalle corresponde a Atención a clientes.'
      : 'Acción restringida: Este detalle corresponde a Soporte técnico.', 'warn');
  }
  if (typeof markNotificationReadByOrderId === 'function') {
    markNotificationReadByOrderId(id);
  }

  const isSentToAttention = isNetworkSupportToAttention(order);
  const folio = getOrderFolio(order);
  const confirmed = await askConfirmation({
    title: 'Iniciar atención',
    message: '¿Iniciar la atención de este detalle?',
    confirmText: 'Sí, atender',
    cancelText: 'Cancelar',
    tone: 'ok'
  });
  if (!confirmed) return;

  const currentUser = getCurrentUser();
  const userName = currentUser.name || currentUser.username || (isSentToAttention ? 'Atención a clientes' : 'Soporte técnico');
  const now = new Date().toISOString();

  order.status = 'en_revision';
  order.reviewOpenedAt = now;
  order.reviewOpenedById = currentUser.id || '';
  order.reviewOpenedByName = userName;
  order.reviewOpenedByUsername = currentUser.username || '';
  if (!order.assignedUserId) {
    order.assignedUserId = currentUser.id || '';
    order.assignedUserName = userName;
  }
  order.updatedAt = now;
  order.updatedById = currentUser.id || '';

  const followUpLabel = isSentToAttention ? 'Atención iniciada por Atención a clientes' : 'Atención técnica iniciada por Soporte';
  appendSharedNetworkFollowUp(order, 'en_atencion', followUpLabel, `${userName} inició la atención formal de este detalle.`);
  setUpdatedAudit(order, isSentToAttention ? 'inició atención de requerimiento' : 'inició atención técnica de reporte de red');

  renderWOs();

  const ok = await saveRecord('workOrders', order);
  if (!ok) {
    renderWOs();
    return notify('No fue posible iniciar la atención. Por favor intente nuevamente.', 'err');
  }

  try {
    if (typeof broadcastNetworkOrderChange === 'function') {
      broadcastNetworkOrderChange(order, 'attending');
    }
  } catch (e) {
    console.warn('broadcastNetworkOrderChange error:', e);
  }

  updateOrderChatLive(order);
  notify('Detalle en atención.', 'ok');
  renderWOs();
}

async function takeOverNetworkOrder(id) {
  const currentUser = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
  const uRole = (typeof normalizeRole === 'function' ? normalizeRole(currentUser?.role) : String(currentUser?.role || '')).trim().toLowerCase();
  const isAdmin = uRole === 'administrador' || uRole === 'admin';
  const isSoporte = uRole === 'soporte';
  const isAtencion = uRole === 'atencion_clientes' || uRole === 'atencion';

  const order = (state.workOrders || []).find(x => x.id === id && !x.deletedAt);
  if (!order) return notify('No se encontró el detalle de red.', 'err');

  const isSentToAttention = isNetworkSupportToAttention(order);
  const targetArea = isSentToAttention ? 'atencion_clientes' : 'soporte';

  if (!isAdmin) {
    if (targetArea === 'atencion_clientes' && (!isAtencion || isSoporte)) {
      return notify('Acción restringida: Este caso fue asignado a Atención a clientes y no puede ser retomado por Soporte técnico.', 'warn');
    }
    if (targetArea === 'soporte' && (!isSoporte || isAtencion)) {
      return notify('Acción restringida: Este caso fue asignado a Soporte técnico y no puede ser retomado por Atención a clientes.', 'warn');
    }
    if (typeof canUserRetakeNetworkOrder === 'function' && !canUserRetakeNetworkOrder(order, currentUser)) {
      return notify('Acción restringida: No es posible retomar este caso con tu rol actual.', 'warn');
    }
  }

  const currentAttendant = order.reviewOpenedByName || order.assignedUserName || 'otro integrante del equipo';
  const folio = getOrderFolio(order);
  const confirmed = await askConfirmation({
    title: 'Reasignar atención',
    message: `Actualmente lo atiende ${currentAttendant}. ¿Deseas atenderlo tú?`,
    confirmText: 'Sí, atender',
    cancelText: 'Cancelar',
    tone: 'warning'
  });
  if (!confirmed) return;

  const userName = currentUser.name || currentUser.username || 'Soporte técnico';
  const now = new Date().toISOString();
  const prevAssigneeId = order.assignedUserId || order.reviewOpenedById || '';
  const prevAssignee = order.assignedUserName || 'Sin asignación previa';
  const prevAssigneeName = order.assignedUserName || order.reviewOpenedByName || '';

  order.assignedUserId = currentUser.id || '';
  order.assignedUserName = userName;
  order.reviewOpenedById = currentUser.id || '';
  order.reviewOpenedByName = userName;
  order.reviewOpenedByUsername = currentUser.username || '';
  order.reviewOpenedAt = now;
  order.updatedAt = now;
  order.updatedById = currentUser.id || '';
  if (order.status === 'pendiente') {
    order.status = 'en_revision';
  }

  appendSharedNetworkFollowUp(order, 'retomado', 'Atención reasignada', `${userName} asumió la titularidad técnica del reporte (asignación previa: ${prevAssignee}).`);
  setUpdatedAudit(order, 'retomó atención de reporte de red');

  renderWOs();

  const ok = await saveRecord('workOrders', order);
  if (!ok) {
    renderWOs();
    return notify('No fue posible reasignar la atención. Por favor intente de nuevo.', 'err');
  }

  try {
    if (typeof broadcastNetworkOrderChange === 'function') {
      broadcastNetworkOrderChange(order, 'retaken', { prevAssigneeId, prevAssigneeName });
    }
  } catch (e) {
    console.warn('broadcastNetworkOrderChange error:', e);
  }

  updateOrderChatLive(order);
  notify('Detalle a tu cargo.', 'ok');

  if (document.getElementById('network-resolve-mo')?.classList.contains('open') && document.getElementById('netres-order-id')?.value === id) {
    openResolveNetworkModal(id);
  }
  renderWOs();
}

// Permite reasignar un detalle al equipo correspondiente (incluyendo Administradores).
function openReassignNetworkOrder(id) {
  const order = (state.workOrders || []).find(x => x.id === id && !x.deletedAt);
  if (!order) return notify('No se encontró el detalle de red.', 'err');
  const isSentToAttention = isNetworkSupportToAttention(order);
  const canReassign = isSentToAttention
    ? (userHasRole('soporte') || userHasRole('administrador', 'admin'))
    : (userHasRole('atencion_clientes') || userHasRole('administrador', 'admin'));
  if (!canReassign) {
    return notify('No tienes permiso para reasignar este detalle.', 'warn');
  }
  if (['completada', 'no_realizado'].includes(order.status)) return notify('El detalle ya fue concluido.', 'warn');
  const users = isSentToAttention ? getAvailableAttentionUsers() : getAvailableSupportUsers();
  const areaTitle = isSentToAttention ? 'Atención / Admin' : 'Soporte / Admin';
  if (!users.length) return notify(`No hay usuarios de ${areaTitle} disponibles.`, 'warn');
  document.getElementById('net-reassign-overlay')?.remove();
  const overlay = document.createElement('div');
  overlay.id = 'net-reassign-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.5);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px;';
  overlay.innerHTML = `
    <div style="background:#fff;border-radius:16px;max-width:430px;width:100%;padding:20px;box-shadow:0 24px 60px rgba(15,23,42,.26);font-family:inherit;border:1px solid #e2e8f0;">
      <h3 style="margin:0 0 4px;font-size:16px;color:#0f172a;">Reasignar detalle ${orderEscape(getOrderFolio(order))}</h3>
      <p style="margin:0 0 12px;font-size:12.5px;color:#475569;line-height:1.45;">${orderEscape(order.clientName || 'Sin cliente')} · ${orderEscape(getOrderPlace(order))}<br>Asignado actualmente: <strong>${orderEscape(order.assignedUserName || `Todo el equipo (${areaTitle})`)}</strong></p>
      <label style="display:block;font-size:11px;font-weight:800;color:#475569;text-transform:uppercase;margin-bottom:6px;">Nuevo responsable (${areaTitle})</label>
      <select id="net-reassign-user" style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #cbd5e1;font-size:13px;margin-bottom:16px;background:#f8fafc;">
        ${users.map(u => {
          const isAdm = ['administrador', 'admin'].includes(typeof normalizeRole === 'function' ? normalizeRole(u.role) : String(u.role || '').toLowerCase());
          return `<option value="${orderEscape(u.id)}" ${isOrderAssignedToUser(order, u) ? 'selected' : ''}>${orderEscape(u.name || u.username)}${isAdm ? ' (Admin)' : ''}</option>`;
        }).join('')}
      </select>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn bgh" onclick="document.getElementById('net-reassign-overlay').remove()">Cancelar</button>
        <button type="button" class="btn bp" onclick="saveReassignNetworkOrder('${orderEscape(order.id)}')">Reasignar</button>
      </div>
    </div>`;
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
}

async function saveReassignNetworkOrder(id) {
  const order = (state.workOrders || []).find(x => x.id === id && !x.deletedAt);
  const select = document.getElementById('net-reassign-user');
  if (!order || !select) return;
  const isSentToAttention = isNetworkSupportToAttention(order);
  const pool = isSentToAttention ? getAvailableAttentionUsers() : getAvailableSupportUsers();
  const user = pool.find(u => String(u.id) === String(select.value));
  if (!user) return notify('Selecciona un responsable válido.', 'err');
  document.getElementById('net-reassign-overlay')?.remove();
  const actor = getCurrentUser();
  const actorName = actor.name || actor.username || (isSentToAttention ? 'Soporte técnico' : 'Atención a clientes');
  const prevName = order.assignedUserName || 'Sin asignación previa';
  const newName = user.name || user.username || 'Responsable';
  const now = new Date().toISOString();
  order.assignedUserId = user.id || '';
  order.assignedUserName = newName;
  order.assignedUserRole = isSentToAttention ? 'atencion_clientes' : 'soporte';
  if (!order.targetRole) order.targetRole = isSentToAttention ? 'atencion_clientes' : 'soporte';
  // Quien atendía deja de figurar; el nuevo responsable lo tomará al abrirlo
  order.reviewOpenedById = '';
  order.reviewOpenedByName = '';
  order.reviewOpenedByUsername = '';
  order.reviewOpenedAt = '';
  if (order.status === 'en_revision') order.status = 'pendiente';
  order.updatedAt = now;
  order.updatedById = actor.id || '';
  appendSharedNetworkFollowUp(order, 'reasignado', 'Detalle reasignado', `${actorName} reasignó el detalle de ${prevName} a ${newName}.`);
  setUpdatedAudit(order, `reasignó detalle de red a ${newName}`);
  const auditStart = Array.isArray(state.auditLog) ? state.auditLog.length : 0;
  const ok = await saveRecordWithAudit('workOrders', order, auditStart);
  if (!ok) return notify('No fue posible reasignar el detalle.', 'err');
  try { broadcastNetworkOrderChange?.(order, 'reassigned', { prevAssigneeName: prevName }); } catch (e) { }
  notify(`Detalle reasignado a ${newName}.`, 'ok');
  renderWOs();
  if (typeof currentOrderReportId !== 'undefined' && currentOrderReportId === order.id && document.getElementById('order-tech-report-mo')?.classList.contains('open')) {
    openOrderTechnicianReport(order.id);
  }
}

function openReturnNetworkModal(id) {
  const order = (state.workOrders || []).find(x => x.id === id && !x.deletedAt);
  if (!order) return notify('No se encontró el detalle solicitado.', 'err');
  if (typeof markNotificationReadByOrderId === 'function') {
    markNotificationReadByOrderId(id);
  }

  document.getElementById('netret-order-id').value = order.id;
  document.getElementById('netret-reason').value = '';
  netretEvidencePhotos = [];
  renderNetretEvidencePreview();

  const isSentToAttention = isNetworkSupportToAttention(order);
  const titleEl = document.querySelector('#network-return-mo .modal-head h2');
  const subEl = document.querySelector('#network-return-mo .modal-head p');
  const labelEl = document.querySelector('#network-return-mo .fi label');
  const submitBtn = document.querySelector('#network-return-mo .btn-warning-return');

  if (titleEl) titleEl.textContent = isSentToAttention ? 'Devolver requerimiento a Atención a clientes' : 'Devolver reporte a Soporte técnico';
  if (subEl) subEl.textContent = isSentToAttention
    ? 'Especifique con claridad las observaciones técnicas para que Atención a clientes aclare o precise el requerimiento.'
    : 'Especifique las observaciones manifestadas por el cliente o la persistencia de la falla para reabrir la atención técnica.';
  if (labelEl) labelEl.innerHTML = (isSentToAttention ? 'Observaciones técnicas / Aclaración solicitada' : 'Motivo de devolución / Observaciones del cliente') + ' <span class="required-indicator">*</span>';
  if (submitBtn) submitBtn.textContent = isSentToAttention ? 'Confirmar devolución a Atención' : 'Confirmar devolución a Soporte';

  const summary = document.getElementById('netret-order-summary');
  const solutionText = order.technicianReport?.solution || '';
  if (summary) {
    summary.innerHTML = `
      <div class="netres-summary-row">
        <span><strong>Folio:</strong> ${orderEscape(getOrderFolio(order))}</span>
        <span><strong>Cliente:</strong> ${orderEscape(order.clientName || 'Sin nombre')}</span>
      </div>
      <div class="netres-summary-row">
        <span><strong>Asignado a:</strong> ${orderEscape(order.assignedUserName || (isSentToAttention ? 'Todo el equipo de Atención a clientes' : 'Todo el equipo de Soporte técnico'))}</span>
      </div>
      ${solutionText ? `
        <div class="netres-summary-detail">
          <strong>${isSentToAttention ? 'Respuesta provista por Atención' : 'Solución técnica previa de Soporte'}:</strong> ${orderEscape(solutionText)}
        </div>
      ` : ''}
    `;
  }

  OM('network-return-mo');
  setTimeout(() => document.getElementById('netret-reason')?.focus(), 100);
}

async function submitNetworkReturn() {
  const id = document.getElementById('netret-order-id')?.value;
  const reason = document.getElementById('netret-reason')?.value.trim();
  if (!id) return;
  if (!reason) {
    notify('Por favor ingrese el motivo de la devolución y las observaciones pertinentes.', 'err');
    document.getElementById('netret-reason')?.focus();
    return;
  }

  const order = (state.workOrders || []).find(x => x.id === id && !x.deletedAt);
  if (!order) return notify('No se encontró el detalle solicitado.', 'err');

  const isSentToAttention = isNetworkSupportToAttention(order);
  const folio = getOrderFolio(order);
  const confirmed = await askConfirmation({
    title: '¿Devolver detalle?',
    message: 'El detalle se devolverá para revisión con las observaciones indicadas.',
    confirmText: 'Sí, devolver',
    cancelText: 'Cancelar',
    tone: 'warning'
  });
  if (!confirmed) return;

  const currentUser = getCurrentUser();
  const userName = currentUser.name || currentUser.username || (isSentToAttention ? 'Soporte técnico' : 'Atención a clientes');
  const now = new Date().toISOString();

  order.status = 'devuelto_soporte';
  order.updatedAt = now;
  order.updatedById = currentUser.id || '';
  order.returnReason = reason;
  order.returnByName = userName;
  order.returnAt = now;
  order.reviewOpenedById = '';
  order.reviewOpenedByName = '';
  order.reviewOpenedByUsername = '';
  order.reviewOpenedAt = '';

  const returnLabel = isSentToAttention ? 'Devuelto a Atención a clientes (Aclaración solicitada)' : 'Devuelto a Soporte técnico (Cliente no conforme)';
  appendSharedNetworkFollowUp(order, 'devuelto_soporte', returnLabel, reason, netretEvidencePhotos);
  if (Array.isArray(netretEvidencePhotos) && netretEvidencePhotos.length) {
    order.evidencePhotos = [...(Array.isArray(order.evidencePhotos) ? order.evidencePhotos : []), ...netretEvidencePhotos];
  }
  setUpdatedAudit(order, isSentToAttention ? 'devolvió requerimiento a Atención a clientes' : 'devolvió reporte a Soporte técnico tras consulta con cliente');

  const saved = await saveRecord('workOrders', order);
  if (!saved) {
    notify('No se pudo procesar la devolución. Por favor intente nuevamente.', 'err');
    return;
  }

  CM('network-return-mo');
  updateOrderChatLive(order);
  try {
    if (typeof broadcastNetworkOrderChange === 'function') {
      broadcastNetworkOrderChange(order, 'returned');
    }
  } catch (e) {
    console.warn('broadcastNetworkOrderChange error:', e);
  }
  notify('Detalle devuelto.', 'warn');
  await loadOrderPage();
  updateOrderChatLive(order);
  if (_closingChatAfterResolution) {
    _closingChatAfterResolution = false;
    closeOrderReportModalDirectly();
  }
}

async function confirmNetworkClientSatisfied(id) {
  const order = (state.workOrders || []).find(x => x.id === id && !x.deletedAt);
  if (!order) return notify('No se encontró el detalle solicitado.', 'err');

  const isSentToAttention = isNetworkSupportToAttention(order);
  const client = order.clientName || 'el cliente titular';
  const folio = getOrderFolio(order);
  const confirmed = await askConfirmation({
    title: '¿Concluir detalle?',
    message: '¿Confirma que el detalle ha sido solventado satisfactoriamente?',
    confirmText: 'Sí, concluir',
    cancelText: 'Cancelar',
    tone: 'ok'
  });

  if (!confirmed) return;

  const currentUser = getCurrentUser();
  const userName = currentUser.name || currentUser.username || (isSentToAttention ? 'Soporte técnico' : 'Atención a clientes');
  const now = new Date().toISOString();

  order.status = 'completada';
  order.completedAt = now;
  order.updatedAt = now;
  order.updatedById = currentUser.id || '';

  const confirmLabel = isSentToAttention ? 'Concluido a conformidad de Soporte técnico' : 'Finalizado a conformidad del cliente';
  const confirmNote = isSentToAttention
    ? `${userName} validó la respuesta de Atención a clientes y dio por concluido el requerimiento a entera conformidad.`
    : `${userName} consultó con el cliente, quien confirmó la total solución de la incidencia de red. Cerrado satisfactoriamente.`;
  appendSharedNetworkFollowUp(order, 'completada', confirmLabel, confirmNote);
  setUpdatedAudit(order, isSentToAttention ? 'concluyó requerimiento a conformidad' : 'finalizó reporte de red conforme con cliente');

  const saved = await saveRecord('workOrders', order);
  if (!saved) {
    notify('No fue posible concluir la orden. Por favor intente nuevamente.', 'err');
    return;
  }

  try {
    if (typeof broadcastNetworkOrderChange === 'function') {
      broadcastNetworkOrderChange(order, 'confirmed');
    }
  } catch (e) {
    console.warn('broadcastNetworkOrderChange error:', e);
  }
  updateOrderChatLive(order);
  notify('Detalle concluido.', 'ok');
  await loadOrderPage();
  updateOrderChatLive(order);
}

// Los enlaces de notificación se abren después de terminar initOrdenesPage.


/* ==========================================================================
   EVIDENCIAS EN DEVOLUCIÓN DE REPORTE (#network-return-mo)
   ========================================================================== */
let netretEvidencePhotos = [];

function handleNetretEvidenceFiles(event) {
  const files = Array.from(event.target.files || []);
  if (!files.length) return;
  readNetretFiles(files);
  event.target.value = '';
}

function readNetretFiles(files) {
  files.forEach(file => {
    if (!file.type.startsWith('image/')) return;
    compressWOEvidenceImage(file).then(dataUrl => {
      if (dataUrl && !netretEvidencePhotos.includes(dataUrl)) {
        netretEvidencePhotos.push(dataUrl);
        renderNetretEvidencePreview();
      }
    }).catch(() => notify('No se pudo procesar la imagen.', 'err'));
  });
}

function renderNetretEvidencePreview() {
  const container = document.getElementById('netret-evidence-preview');
  if (!container) return;
  container.innerHTML = netretEvidencePhotos.map((photo, idx) => `
    <div class="netres-evidence-thumb">
      <img src="${orderEscape(photo)}" alt="Evidencia ${idx + 1}" onclick="openEvidenceGallery(netretEvidencePhotos, ${idx})">
      <button type="button" class="netres-thumb-remove" onclick="removeNetretEvidencePhoto(${idx})" title="Eliminar foto">✕</button>
    </div>
  `).join('');
}

function removeNetretEvidencePhoto(idx) {
  netretEvidencePhotos.splice(idx, 1);
  renderNetretEvidencePreview();
}

/* ==========================================================================
   NOTIFICACIÓN DE REPORTE NO REALIZABLE (#network-unresolvable-mo)
   ========================================================================== */
let netunresEvidencePhotos = [];

function openUnresolvableNetworkModal(id) {
  const order = (state.workOrders || []).find(x => x.id === id && !x.deletedAt);
  if (!order) return notify('No se encontró el detalle solicitado.', 'err');
  const isSentToAttention = isNetworkSupportToAttention(order);
  if (!canRoleDeclareUnresolvable(order)) {
    return notify(
      isSentToAttention
        ? 'Acción restringida: Solo Atención a clientes (quien recibe el reporte) puede notificarlo como no realizable.'
        : 'Acción restringida: Solo Soporte técnico (quien recibe el reporte) puede notificarlo como no realizable.',
      'warn'
    );
  }
  if (typeof markNotificationReadByOrderId === 'function') {
    markNotificationReadByOrderId(id);
  }

  document.getElementById('netunres-order-id').value = order.id;
  document.getElementById('netunres-reason').value = '';
  netunresEvidencePhotos = [];
  renderNetunresEvidencePreview();

  const subTitle = document.querySelector('#network-unresolvable-mo .modal-modern-subtitle');
  if (subTitle) {
    subTitle.textContent = isSentToAttention
      ? 'Indique el motivo por el cual no es posible realizar este requerimiento. Soporte técnico deberá confirmarlo para cerrar.'
      : 'Indique la justificación técnica por la cual no es posible resolver este reporte. Atención a clientes deberá confirmarlo para cerrar.';
  }

  const summary = document.getElementById('netunres-order-summary');
  if (summary) {
    summary.innerHTML = `
      <div class="netres-summary-row">
        <span><strong>Folio:</strong> ${orderEscape(getOrderFolio(order))}</span>
        <span><strong>Cliente:</strong> ${orderEscape(order.clientName || 'Sin nombre')}</span>
      </div>
      <div class="netres-summary-row">
        <span><strong>Pueblo:</strong> ${orderEscape(order.town || order.nodeName || 'Red')}</span>
        <span><strong>Asignado:</strong> ${orderEscape(order.assignedUserName || (isSentToAttention ? 'Equipo de Atención' : 'Equipo de Soporte'))}</span>
      </div>
      <div class="netres-summary-detail">
        <strong>Detalle reportado:</strong> ${orderEscape(order.description || order.title || 'Incidencia técnica')}
      </div>
    `;
  }

  OM('network-unresolvable-mo');
  setTimeout(() => document.getElementById('netunres-reason')?.focus(), 100);
}

function openUnresolvableNetworkModalFromResolve() {
  const currentId = document.getElementById('netres-order-id')?.value;
  if (!currentId) return;
  CM('network-resolve-mo');
  openUnresolvableNetworkModal(currentId);
}

function handleNetunresEvidenceFiles(event) {
  const files = Array.from(event.target.files || []);
  if (!files.length) return;
  readNetunresFiles(files);
  event.target.value = '';
}

function readNetunresFiles(files) {
  files.forEach(file => {
    if (!file.type.startsWith('image/')) return;
    compressWOEvidenceImage(file).then(dataUrl => {
      if (dataUrl && !netunresEvidencePhotos.includes(dataUrl)) {
        netunresEvidencePhotos.push(dataUrl);
        renderNetunresEvidencePreview();
      }
    }).catch(() => notify('No se pudo procesar la imagen.', 'err'));
  });
}

function renderNetunresEvidencePreview() {
  const container = document.getElementById('netunres-evidence-preview');
  if (!container) return;
  container.innerHTML = netunresEvidencePhotos.map((photo, idx) => `
    <div class="netres-evidence-thumb">
      <img src="${orderEscape(photo)}" alt="Evidencia ${idx + 1}" onclick="openEvidenceGallery(netunresEvidencePhotos, ${idx})">
      <button type="button" class="netres-thumb-remove" onclick="removeNetunresEvidencePhoto(${idx})" title="Eliminar foto">✕</button>
    </div>
  `).join('');
}

function removeNetunresEvidencePhoto(idx) {
  netunresEvidencePhotos.splice(idx, 1);
  renderNetunresEvidencePreview();
}

async function submitNetworkUnresolvable() {
  const id = document.getElementById('netunres-order-id')?.value;
  const reason = document.getElementById('netunres-reason')?.value.trim();
  if (!id) return;
  if (!reason) {
    notify('Por favor ingrese la justificación por la cual no es posible realizar el reporte.', 'err');
    document.getElementById('netunres-reason')?.focus();
    return;
  }

  const order = (state.workOrders || []).find(x => x.id === id && !x.deletedAt);
  if (!order) return notify('No se encontró el detalle solicitado.', 'err');
  const isSentToAttention = isNetworkSupportToAttention(order);
  if (!canRoleDeclareUnresolvable(order)) {
    return notify(
      isSentToAttention
        ? 'Acción restringida: Solo Atención a clientes puede enviar este reporte como no realizable.'
        : 'Acción restringida: Solo Soporte técnico puede enviar este reporte como no realizable.',
      'warn'
    );
  }

  const counterpartyName = isSentToAttention ? 'Soporte técnico' : 'Atención a clientes';
  const confirmed = await askConfirmation({
    title: '¿Declarar reporte no realizable?',
    message: `El reporte pasará a "No realizado" y se notificará a ${counterpartyName} para que confirme que no se puede realizar. ¿Desea continuar?`,
    confirmText: 'Sí, notificar no realizable',
    cancelText: 'Cancelar',
    tone: 'danger'
  });
  if (!confirmed) return;

  const currentUser = getCurrentUser();
  const declarerRoleLabel = isSentToAttention ? 'Atención a clientes' : 'Soporte técnico';
  const userName = currentUser.name || currentUser.username || declarerRoleLabel;
  const now = new Date().toISOString();

  order.status = 'no_realizado';
  order.updatedAt = now;
  order.updatedById = currentUser.id || '';
  order.unresolvableReason = reason;
  order.unresolvableByName = userName;
  order.unresolvableAt = now;
  order.technicianReport = {
    ...(order.technicianReport || {}),
    result: 'no_realizado',
    reason: reason,
    evidencePhotos: [...(order.technicianReport?.evidencePhotos || []), ...netunresEvidencePhotos]
  };

  appendSharedNetworkFollowUp(order, 'no_realizado', `Notificado como no realizable por ${declarerRoleLabel}`, reason, netunresEvidencePhotos);
  setUpdatedAudit(order, 'declaró reporte no realizable en espera de confirmación');

  const saved = await saveRecord('workOrders', order);
  if (!saved) {
    notify('No se pudo guardar la notificación. Intente nuevamente.', 'err');
    return;
  }

  CM('network-unresolvable-mo');
  updateOrderChatLive(order);
  try {
    if (typeof broadcastNetworkOrderChange === 'function') {
      broadcastNetworkOrderChange(order, 'unresolvable');
    }
  } catch (e) {
    console.warn('broadcastNetworkOrderChange error:', e);
  }
  notify(`Notificado como no realizable. En espera de confirmación de ${counterpartyName}.`, 'ok');
  await loadOrderPage();
  updateOrderChatLive(order);
}

async function confirmNetworkUnresolvableConcluded(id) {
  const order = (state.workOrders || []).find(x => x.id === id && !x.deletedAt);
  if (!order) return notify('No se encontró el detalle solicitado.', 'err');

  const isSentToAttention = isNetworkSupportToAttention(order);
  if (!canRoleConfirmUnresolvable(order)) {
    return notify(
      isSentToAttention
        ? 'Acción restringida: Soporte técnico debe confirmar que el reporte no se puede realizar.'
        : 'Acción restringida: Atención a clientes debe confirmar que el reporte no se puede realizar.',
      'warn'
    );
  }

  const confirmed = await askConfirmation({
    title: '¿Concluir trámite de reporte?',
    message: '¿Confirma que no es posible realizar este detalle para dar por concluido el caso por ambas partes?',
    confirmText: 'Sí, confirmar y concluir',
    cancelText: 'Cancelar',
    tone: 'ok'
  });
  if (!confirmed) return;

  const currentUser = getCurrentUser();
  const confirmRoleLabel = isSentToAttention ? 'Soporte técnico' : 'Atención a clientes';
  const userName = currentUser.name || currentUser.username || confirmRoleLabel;
  const now = new Date().toISOString();

  order.status = 'completada';
  order.completedAt = now;
  order.completedByName = userName;
  order.updatedAt = now;
  order.updatedById = currentUser.id || '';

  appendSharedNetworkFollowUp(
    order,
    'completada',
    `No realizable confirmado por ${confirmRoleLabel}`,
    `${confirmRoleLabel} (${userName}) confirmó que el caso no se puede realizar y dio por concluido formalmente el detalle.`
  );
  setUpdatedAudit(order, 'confirmó reporte no realizable y concluyó trámite');

  updateOrderChatLive(order);
  renderWOs();

  const saved = await saveRecord('workOrders', order);
  if (!saved) {
    notify('No se pudo concluir el reporte. Intente nuevamente.', 'err');
    return;
  }

  try {
    if (typeof broadcastNetworkOrderChange === 'function') {
      broadcastNetworkOrderChange(order, 'confirmed');
    }
  } catch (e) {
    console.warn('broadcastNetworkOrderChange error:', e);
  }
  notify('Confirmado como no realizable y concluido.', 'ok');
  await loadOrderPage();
  updateOrderChatLive(order);
}

// Escucha global de pegado (Ctrl + V) para evidencias en modales y en el chat del caso
document.addEventListener('paste', (e) => {
  const returnMo = document.getElementById('network-return-mo');
  if (returnMo && returnMo.classList.contains('open')) {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItems = items.filter(x => x.type.startsWith('image/'));
    if (imgItems.length) {
      e.preventDefault();
      readNetretFiles(imgItems.map(x => x.getAsFile()).filter(Boolean));
    }
    return;
  }
  const unresMo = document.getElementById('network-unresolvable-mo');
  if (unresMo && unresMo.classList.contains('open')) {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItems = items.filter(x => x.type.startsWith('image/'));
    if (imgItems.length) {
      e.preventDefault();
      readNetunresFiles(imgItems.map(x => x.getAsFile()).filter(Boolean));
    }
    return;
  }
  const resolveMo = document.getElementById('network-resolve-mo');
  if (resolveMo && resolveMo.classList.contains('open')) {
    return;
  }
  const confirmMo = document.getElementById('action-confirm-mo');
  const promptMo = document.getElementById('action-prompt-mo');
  if (confirmMo?.classList.contains('open') || promptMo?.classList.contains('open')) {
    return;
  }
  const chatReportMo = document.getElementById('order-tech-report-mo');
  if (chatReportMo && chatReportMo.classList.contains('open')) {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find(x => x.type && x.type.startsWith('image/'));
    if (imgItem) {
      const chatInput = document.getElementById('order-chat-input');
      if (!chatInput) {
        notify('Debes ser participante activo en un caso abierto para adjuntar imágenes en el chat.', 'warn');
        return;
      }
      const file = imgItem.getAsFile();
      if (file) {
        e.preventDefault();
        void attachOrderChatImageFile(file, true);
      }
    }
  }
});

function openNetworkColorsGuideModal() {
  if (typeof OM === 'function') {
    OM('network-colors-guide-mo');
  } else {
    document.getElementById('network-colors-guide-mo')?.classList.add('open');
  }
}

function openNetworkWorkflowGuideModal() {
  if (typeof OM === 'function') {
    OM('network-workflow-guide-mo');
  } else {
    document.getElementById('network-workflow-guide-mo')?.classList.add('open');
  }
}

let adminStatsFilterPeriod = 'all';
let adminStatsFilterArea = 'all';
let adminStatsSearchUser = '';
let adminStatsLoadingRemote = false;

function formatAdminStatsDuration(msList) {
  if (!Array.isArray(msList) || !msList.length) return 'Sin datos';
  const valid = msList.filter(ms => Number.isFinite(ms) && ms > 0);
  if (!valid.length) return 'Inmediato';
  const avgMs = valid.reduce((a, b) => a + b, 0) / valid.length;
  const totalMins = Math.max(1, Math.round(avgMs / 60000));
  if (totalMins < 60) return `${totalMins} min`;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours < 24) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

function normalizeAdminStatsKey(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

function buildAdminStatsDonutSvg(segments, total) {
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  if (!total || total <= 0) {
    return `
      <svg viewBox="0 0 160 160" class="admin-stats-donut-svg">
        <circle cx="80" cy="80" r="${radius}" fill="none" stroke="#e2e8f0" stroke-width="20"></circle>
        <text x="80" y="76" text-anchor="middle" class="admin-stats-donut-num">0</text>
        <text x="80" y="96" text-anchor="middle" class="admin-stats-donut-sub">Casos</text>
      </svg>
    `;
  }
  let offset = 0;
  const circles = segments.filter(s => s.count > 0).map(s => {
    const ratio = s.count / total;
    const dash = ratio * circumference;
    const gap = Math.max(0, circumference - dash);
    const currentOffset = offset;
    offset += dash;
    return `<circle cx="80" cy="80" r="${radius}" fill="none" stroke="${s.color}" stroke-width="20" stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}" stroke-dashoffset="${(-currentOffset).toFixed(2)}" transform="rotate(-90 80 80)"><title>${orderEscape(s.label)}: ${s.count} (${Math.round(ratio * 100)}%)</title></circle>`;
  }).join('');

  return `
    <svg viewBox="0 0 160 160" class="admin-stats-donut-svg">
      <circle cx="80" cy="80" r="${radius}" fill="none" stroke="#f1f5f9" stroke-width="20"></circle>
      ${circles}
      <text x="80" y="76" text-anchor="middle" class="admin-stats-donut-num">${total}</text>
      <text x="80" y="96" text-anchor="middle" class="admin-stats-donut-sub">Casos totales</text>
    </svg>
  `;
}

function buildAdminStatsTimelineSvg(dailyBuckets) {
  if (!Array.isArray(dailyBuckets) || !dailyBuckets.length) {
    return `<div style="padding:28px;text-align:center;color:#64748b;font-size:12.5px;">No hay suficientes registros fechados para graficar la curva temporal.</div>`;
  }
  const width = 620;
  const height = 195;
  const padLeft = 34;
  const padRight = 16;
  const padTop = 20;
  const padBottom = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const maxVal = Math.max(4, ...dailyBuckets.map(d => Math.max(d.created, d.resolved)));

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map(step => {
    const y = Math.round(padTop + plotH * (1 - step));
    const val = Math.round(maxVal * step);
    return `
      <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="${step === 0 ? 'none' : '3 3'}" stroke-width="1" />
      <text x="${padLeft - 6}" y="${y + 4}" text-anchor="end" fill="#64748b" font-size="10" font-weight="600">${val}</text>
    `;
  }).join('');

  const slotW = plotW / dailyBuckets.length;
  const barW = Math.max(6, Math.min(18, Math.floor(slotW * 0.34)));

  const bars = dailyBuckets.map((bucket, idx) => {
    const centerX = padLeft + idx * slotW + slotW / 2;
    const hCreated = Math.round((bucket.created / maxVal) * plotH);
    const hResolved = Math.round((bucket.resolved / maxVal) * plotH);
    const yCreated = padTop + plotH - hCreated;
    const yResolved = padTop + plotH - hResolved;
    return `
      <g class="admin-stats-chart-col">
        <rect x="${(centerX - barW - 1).toFixed(1)}" y="${yCreated}" width="${barW}" height="${Math.max(2, hCreated)}" rx="3" fill="#0284c7">
          <title>${bucket.label} · Capturados: ${bucket.created}</title>
        </rect>
        <rect x="${(centerX + 1).toFixed(1)}" y="${yResolved}" width="${barW}" height="${Math.max(2, hResolved)}" rx="3" fill="#059669">
          <title>${bucket.label} · Resueltos/Concluidos: ${bucket.resolved}</title>
        </rect>
        ${bucket.created > 0 ? `<text x="${(centerX - barW / 2 - 1).toFixed(1)}" y="${Math.max(11, yCreated - 4)}" text-anchor="middle" fill="#0369a1" font-size="9.5" font-weight="700">${bucket.created}</text>` : ''}
        ${bucket.resolved > 0 ? `<text x="${(centerX + barW / 2 + 1).toFixed(1)}" y="${Math.max(11, yResolved - 4)}" text-anchor="middle" fill="#047857" font-size="9.5" font-weight="700">${bucket.resolved}</text>` : ''}
        <text x="${centerX.toFixed(1)}" y="${height - 14}" text-anchor="middle" fill="#475569" font-size="10" font-weight="600">${orderEscape(bucket.shortLabel)}</text>
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 ${width} ${height}" class="admin-stats-timeline-svg">
      ${gridLines}
      ${bars}
    </svg>
  `;
}

function setAdminStatsFilter(filterType, value) {
  if (filterType === 'period') adminStatsFilterPeriod = value || 'all';
  if (filterType === 'area') adminStatsFilterArea = value || 'all';
  if (filterType === 'search') adminStatsSearchUser = String(value || '');
  renderAdminNetworkStatsContent();
}

async function refreshAdminNetworkStatsDataset({ silent = false } = {}) {
  if (adminStatsLoadingRemote || typeof fetchDataPage !== 'function') return;
  adminStatsLoadingRemote = true;
  if (!silent) renderAdminNetworkStatsContent();
  try {
    const res = await fetchDataPage('operations', {
      windowed: '1',
      detailKind: 'network',
      adminStats: '1',
      limit: 2000,
      offset: 0
    });
    if (res && Array.isArray(res.workOrders)) {
      window.netopsAdminStatsOrders = res.workOrders;
      window.netopsAdminStatsFetched = true;
    }
    if (Array.isArray(res?.supportUsers)) {
      window.netopsSupportUsers = res.supportUsers;
    }
    if (Array.isArray(res?.attentionUsers)) {
      window.netopsAttentionUsers = res.attentionUsers;
    }
  } catch (e) {
    console.warn('No se pudo cargar el universo extendido de estadísticas:', e);
  } finally {
    adminStatsLoadingRemote = false;
    if (document.getElementById('admin-network-stats-mo')?.classList.contains('open')) {
      renderAdminNetworkStatsContent();
    }
  }
}

function openAdminNetworkStatsModal() {
  renderAdminNetworkStatsContent();
  if (typeof OM === 'function') {
    OM('admin-network-stats-mo');
  }
  if (!window.netopsAdminStatsFetched && typeof fetchDataPage === 'function') {
    void refreshAdminNetworkStatsDataset({ silent: true });
  }
}

function renderAdminNetworkStatsContent() {
  const content = document.getElementById('admin-network-stats-content');
  if (!content) return;

  // 1. Unificar órdenes de red disponibles (remotas completas + estado local)
  const mergedOrdersMap = new Map();
  (window.netopsAdminStatsOrders || []).forEach(w => {
    if (w && w.id && !w.deletedAt && w.detailKind === 'network') mergedOrdersMap.set(w.id, w);
  });
  (state.workOrders || []).forEach(w => {
    if (w && w.id && !w.deletedAt && w.detailKind === 'network') mergedOrdersMap.set(w.id, w);
  });
  const rawNetworkOrders = Array.from(mergedOrdersMap.values());

  // 2. Filtrado por periodo seleccionado
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const currentMonthPrefix = todayStr.slice(0, 7);
  const allNetwork = rawNetworkOrders.filter(w => {
    if (adminStatsFilterPeriod === 'all') return true;
    const rawDate = w.createdAt || w.updatedAt || '';
    if (!rawDate) return false;
    const dStr = String(rawDate).slice(0, 10);
    if (adminStatsFilterPeriod === 'today') return dStr === todayStr;
    if (adminStatsFilterPeriod === 'this_month') return dStr.startsWith(currentMonthPrefix);
    const parsed = new Date(rawDate);
    if (Number.isNaN(parsed.getTime())) return false;
    const diffDays = (now.getTime() - parsed.getTime()) / (1000 * 60 * 60 * 24);
    if (adminStatsFilterPeriod === 'last7') return diffDays <= 7;
    if (adminStatsFilterPeriod === 'last30') return diffDays <= 30;
    return true;
  });

  // 3. Métricas globales de alto nivel
  const total = allNetwork.length;
  const completed = allNetwork.filter(w => w.status === 'completada').length;
  const awaitingConfirmation = allNetwork.filter(w => w.status === 'resuelto_soporte').length;
  const inReviewActive = allNetwork.filter(w => w.status === 'en_atencion' || w.status === 'en_revision').length;
  const inAttention = inReviewActive + awaitingConfirmation;
  const returnedActive = allNetwork.filter(w => w.status === 'devuelto_soporte').length;
  const pendingStrict = allNetwork.filter(w => !w.status || w.status === 'pendiente').length;
  const pending = pendingStrict + returnedActive;
  const unresolvable = allNetwork.filter(w => w.status === 'no_realizado').length;
  const solvedOrCompleted = completed + awaitingConfirmation;
  const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
  const resolutionRate = total > 0 ? Math.round((solvedOrCompleted / total) * 100) : 0;

  // Contabilizar casos con devolución o reapertura histórica
  let totalReturnedOrReopened = 0;
  let totalFirstContactResolved = 0;
  let totalChatSteps = 0;
  const globalResolutionTimesMs = [];
  const globalFirstResponseTimesMs = [];

  allNetwork.forEach(w => {
    const fups = Array.isArray(w.followUps) ? w.followUps : [];
    totalChatSteps += fups.length;
    const hadReturn = w.status === 'devuelto_soporte' || Boolean(w.returnAt) || (typeof isOrderReopened === 'function' && isOrderReopened(w)) ||
      fups.some(f => ['devuelto_soporte', 'reabierto', 'reopened', 'resent'].includes(String(f.action || '').toLowerCase()));
    if (hadReturn) totalReturnedOrReopened++;
    if ((w.status === 'completada' || w.status === 'resuelto_soporte') && !hadReturn) {
      totalFirstContactResolved++;
    }
    const createdMs = w.createdAt ? new Date(w.createdAt).getTime() : NaN;
    if (Number.isFinite(createdMs)) {
      const repCompletedAt = w.technicianReport?.completedAt || w.completedAt;
      const resolvedMs = repCompletedAt ? new Date(repCompletedAt).getTime() : NaN;
      if (Number.isFinite(resolvedMs) && resolvedMs >= createdMs) {
        globalResolutionTimesMs.push(resolvedMs - createdMs);
      }
      const firstStepAt = w.reviewOpenedAt || fups[0]?.at || '';
      const firstRespMs = firstStepAt ? new Date(firstStepAt).getTime() : NaN;
      if (Number.isFinite(firstRespMs) && firstRespMs >= createdMs) {
        globalFirstResponseTimesMs.push(firstRespMs - createdMs);
      }
    }
  });

  const fcrRate = solvedOrCompleted > 0 ? Math.round((totalFirstContactResolved / solvedOrCompleted) * 100) : 100;
  const reworkRate = total > 0 ? Math.round((totalReturnedOrReopened / total) * 100) : 0;
  const avgResolutionLabel = formatAdminStatsDuration(globalResolutionTimesMs);
  const avgFirstResponseLabel = formatAdminStatsDuration(globalFirstResponseTimesMs);

  // 4. Directorio de personal autorizado (Admin, Soporte, Atención)
  const allowedRoleSet = new Set(['administrador', 'admin', 'soporte', 'atencion_clientes', 'atencion']);
  const normalizeAreaCode = rawRole => {
    const r = typeof normalizeRole === 'function' ? normalizeRole(rawRole) : String(rawRole || '').trim().toLowerCase();
    if (r === 'administrador' || r === 'admin') return 'administrador';
    if (r === 'atencion_clientes' || r === 'atencion' || r.includes('atencion')) return 'atencion_clientes';
    if (r === 'soporte' || r.includes('soporte')) return 'soporte';
    return '';
  };
  const getAreaDisplayName = code => {
    if (code === 'administrador') return 'Administración';
    if (code === 'atencion_clientes') return 'Atención a Clientes';
    return 'Soporte Técnico';
  };

  const catalogById = new Map();
  const catalogByName = new Map();
  const forbiddenNames = new Set();
  const forbiddenIds = new Set();

  (state.users || []).forEach(u => {
    if (!u || u.deletedAt) return;
    const normR = typeof normalizeRole === 'function' ? normalizeRole(u.role) : String(u.role || '').toLowerCase();
    if (!allowedRoleSet.has(normR)) {
      if (u.id) forbiddenIds.add(String(u.id).trim().toLowerCase());
      if (u.name) forbiddenNames.add(normalizeAdminStatsKey(u.name));
      if (u.username) forbiddenNames.add(normalizeAdminStatsKey(u.username));
      return;
    }
    const areaCode = normalizeAreaCode(u.role) || 'soporte';
    const entry = {
      id: String(u.id || '').trim(),
      name: (u.name || u.username || 'Usuario').trim(),
      username: (u.username || '').trim(),
      color: u.color || '',
      areaCode,
      role: getAreaDisplayName(areaCode)
    };
    if (entry.id) catalogById.set(entry.id.toLowerCase(), entry);
    if (entry.name) catalogByName.set(normalizeAdminStatsKey(entry.name), entry);
    if (entry.username) catalogByName.set(normalizeAdminStatsKey(entry.username), entry);
  });

  [...(window.netopsSupportUsers || []), ...(typeof getAvailableSupportUsers === 'function' ? getAvailableSupportUsers() : [])].forEach(u => {
    if (!u) return;
    const areaCode = normalizeAreaCode(u.role) || 'soporte';
    const entry = {
      id: String(u.id || '').trim(),
      name: (u.name || u.username || 'Soporte').trim(),
      username: (u.username || '').trim(),
      color: u.color || '',
      areaCode,
      role: getAreaDisplayName(areaCode)
    };
    if (entry.id && !catalogById.has(entry.id.toLowerCase())) catalogById.set(entry.id.toLowerCase(), entry);
    if (entry.name && !catalogByName.has(normalizeAdminStatsKey(entry.name))) catalogByName.set(normalizeAdminStatsKey(entry.name), entry);
  });

  [...(window.netopsAttentionUsers || []), ...(typeof getAvailableAttentionUsers === 'function' ? getAvailableAttentionUsers() : [])].forEach(u => {
    if (!u) return;
    const entry = {
      id: String(u.id || '').trim(),
      name: (u.name || u.username || 'Atención').trim(),
      username: (u.username || '').trim(),
      color: u.color || '',
      areaCode: 'atencion_clientes',
      role: getAreaDisplayName('atencion_clientes')
    };
    if (entry.id && !catalogById.has(entry.id.toLowerCase())) catalogById.set(entry.id.toLowerCase(), entry);
    if (entry.name && !catalogByName.has(normalizeAdminStatsKey(entry.name))) catalogByName.set(normalizeAdminStatsKey(entry.name), entry);
  });

  const resolversMap = {};
  const ensureUserRecord = (rawId, rawName, fallbackRoleHint = 'Soporte Técnico') => {
    const idClean = String(rawId || '').trim();
    const nameClean = String(rawName || '').trim();
    if (!idClean && !nameClean) return null;
    if (idClean && forbiddenIds.has(idClean.toLowerCase())) return null;
    if (nameClean && forbiddenNames.has(normalizeAdminStatsKey(nameClean))) return null;

    const catEntry = (idClean && catalogById.get(idClean.toLowerCase())) ||
      (nameClean && catalogByName.get(normalizeAdminStatsKey(nameClean))) || null;

    const canonicalName = catEntry?.name || nameClean || idClean;
    const mapKey = normalizeAdminStatsKey(canonicalName);
    if (!mapKey || forbiddenNames.has(mapKey)) return null;

    let areaCode = catEntry?.areaCode || normalizeAreaCode(fallbackRoleHint) || 'soporte';
    let roleLabel = catEntry?.role || getAreaDisplayName(areaCode);

    if (!resolversMap[mapKey]) {
      resolversMap[mapKey] = {
        key: mapKey,
        id: catEntry?.id || idClean || '',
        name: canonicalName,
        username: catEntry?.username || '',
        color: catEntry?.color || '',
        areaCode,
        role: roleLabel,
        created: 0,
        assigned: 0,
        solved: 0,
        confirmed: 0,
        inProgress: 0,
        pending: 0,
        returned: 0,
        retaken: 0,
        chatMessages: 0,
        resolutionTimesMs: [],
        firstResponseTimesMs: [],
        categories: {},
        zones: {},
        lastActivityAt: ''
      };
    }
    return resolversMap[mapKey];
  };

  // Pre-poblar con todos los miembros del catálogo para ver también quiénes tienen 0 actividad
  catalogByName.forEach(entry => {
    ensureUserRecord(entry.id, entry.name, entry.areaCode);
  });

  // 5. Métricas por Área Operativa (Soporte Técnico, Atención a Clientes, Administración)
  const createAreaBucket = (code, title, subtitle, color, accentBg) => ({
    code,
    title,
    subtitle,
    color,
    accentBg,
    created: 0,
    assigned: 0,
    solved: 0,
    completed: 0,
    awaitingConfirmation: 0,
    inAttention: 0,
    pending: 0,
    returned: 0,
    firstContactSolved: 0,
    chatMessages: 0,
    resolutionTimesMs: [],
    responseTimesMs: []
  });

  const areaStats = {
    soporte: createAreaBucket('soporte', 'Soporte Técnico', 'Atención de fallas, enlaces y solución en campo o sistema', '#0284c7', '#f0f9ff'),
    atencion_clientes: createAreaBucket('atencion_clientes', 'Atención a Clientes', 'Recepción de reportes, llamadas y confirmación con el cliente', '#7c3aed', '#f5f3ff'),
    administrador: createAreaBucket('administrador', 'Administración', 'Coordinación general, asignaciones y revisión de casos', '#0f172a', '#f8fafc')
  };

  // Flujo bidireccional entre áreas
  const flowStats = {
    atencionToSoporte: { total: 0, completed: 0, awaiting: 0, inProgress: 0, pending: 0, returned: 0 },
    soporteToAtencion: { total: 0, completed: 0, awaiting: 0, inProgress: 0, pending: 0, returned: 0 }
  };

  // Prioridades, Categorías, Zonas, Pueblos y Serie Temporal
  const priorityStats = {
    muy_alta: { label: 'Muy alta', color: '#dc2626', total: 0, solved: 0, pending: 0 },
    alta: { label: 'Alta', color: '#ea580c', total: 0, solved: 0, pending: 0 },
    media: { label: 'Media', color: '#0284c7', total: 0, solved: 0, pending: 0 },
    baja: { label: 'Baja', color: '#64748b', total: 0, solved: 0, pending: 0 }
  };
  const categoriesMap = {};
  const categoriesDetailMap = {};
  const zonesMap = {};
  const zonesDetailMap = {};
  const townsDetailMap = {};
  const dailyTimelineMap = new Map();

  const registerUserTouch = (userRec, catLabel, zoneLabel, isoDate) => {
    if (!userRec) return;
    if (catLabel) userRec.categories[catLabel] = (userRec.categories[catLabel] || 0) + 1;
    if (zoneLabel) userRec.zones[zoneLabel] = (userRec.zones[zoneLabel] || 0) + 1;
    if (isoDate && (!userRec.lastActivityAt || isoDate > userRec.lastActivityAt)) {
      userRec.lastActivityAt = isoDate;
    }
  };

  allNetwork.forEach(w => {
    const catLabel = orderCategoryLabel(getOrderCategory(w)) || 'General';
    const zoneLabel = w.region || w.zone || 'General';
    const townLabel = (typeof getOrderPlace === 'function' ? getOrderPlace(w) : (w.town || w.nodeName || '')).trim() || 'Sin localidad';
    const prioKey = ['muy_alta', 'alta', 'media', 'baja'].includes(w.priority) ? w.priority : 'media';
    const isSolvedState = w.status === 'completada' || w.status === 'resuelto_soporte';
    const isCompletedState = w.status === 'completada';
    const isSentToAttention = typeof isNetworkSupportToAttention === 'function' ? isNetworkSupportToAttention(w) : (w.targetRole === 'atencion_clientes' || w.originRole === 'soporte');
    const targetAreaCode = isSentToAttention ? 'atencion_clientes' : 'soporte';
    const originAreaCode = isSentToAttention ? 'soporte' : 'atencion_clientes';

    const fups = Array.isArray(w.followUps) ? w.followUps : [];
    const hadReturn = w.status === 'devuelto_soporte' || Boolean(w.returnAt) || (typeof isOrderReopened === 'function' && isOrderReopened(w)) ||
      fups.some(f => ['devuelto_soporte', 'reabierto', 'reopened', 'resent'].includes(String(f.action || '').toLowerCase()));

    // Flujo inter-áreas
    const flowBucket = isSentToAttention ? flowStats.soporteToAtencion : flowStats.atencionToSoporte;
    flowBucket.total++;
    if (isCompletedState) flowBucket.completed++;
    else if (w.status === 'resuelto_soporte') flowBucket.awaiting++;
    else if (w.status === 'en_atencion' || w.status === 'en_revision') flowBucket.inProgress++;
    else flowBucket.pending++;
    if (hadReturn) flowBucket.returned++;

    // Prioridad
    priorityStats[prioKey].total++;
    if (isSolvedState) priorityStats[prioKey].solved++;
    else priorityStats[prioKey].pending++;

    // Categorías
    categoriesMap[catLabel] = (categoriesMap[catLabel] || 0) + 1;
    if (!categoriesDetailMap[catLabel]) categoriesDetailMap[catLabel] = { total: 0, solved: 0, pending: 0, returned: 0 };
    categoriesDetailMap[catLabel].total++;
    if (isSolvedState) categoriesDetailMap[catLabel].solved++;
    else categoriesDetailMap[catLabel].pending++;
    if (hadReturn) categoriesDetailMap[catLabel].returned++;

    // Zonas
    zonesMap[zoneLabel] = (zonesMap[zoneLabel] || 0) + 1;
    if (!zonesDetailMap[zoneLabel]) zonesDetailMap[zoneLabel] = { total: 0, solved: 0, pending: 0 };
    zonesDetailMap[zoneLabel].total++;
    if (isSolvedState) zonesDetailMap[zoneLabel].solved++;
    else zonesDetailMap[zoneLabel].pending++;

    // Pueblos / Localidades
    if (!townsDetailMap[townLabel]) townsDetailMap[townLabel] = { total: 0, solved: 0, pending: 0, zone: zoneLabel };
    townsDetailMap[townLabel].total++;
    if (isSolvedState) townsDetailMap[townLabel].solved++;
    else townsDetailMap[townLabel].pending++;

    // Serie temporal diaria
    const createdDay = w.createdAt ? String(w.createdAt).slice(0, 10) : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(createdDay)) {
      if (!dailyTimelineMap.has(createdDay)) dailyTimelineMap.set(createdDay, { date: createdDay, created: 0, resolved: 0 });
      dailyTimelineMap.get(createdDay).created++;
    }
    const resolvedIso = w.technicianReport?.completedAt || w.completedAt || '';
    const resolvedDay = resolvedIso ? String(resolvedIso).slice(0, 10) : '';
    if (isSolvedState && /^\d{4}-\d{2}-\d{2}$/.test(resolvedDay)) {
      if (!dailyTimelineMap.has(resolvedDay)) dailyTimelineMap.set(resolvedDay, { date: resolvedDay, created: 0, resolved: 0 });
      dailyTimelineMap.get(resolvedDay).resolved++;
    }

    // Tiempos de la orden
    const createdMs = w.createdAt ? new Date(w.createdAt).getTime() : NaN;
    const resolvedMs = resolvedIso ? new Date(resolvedIso).getTime() : NaN;
    const durationMs = (Number.isFinite(createdMs) && Number.isFinite(resolvedMs) && resolvedMs >= createdMs) ? (resolvedMs - createdMs) : null;
    const firstTouchIso = w.reviewOpenedAt || fups[0]?.at || '';
    const firstTouchMs = firstTouchIso ? new Date(firstTouchIso).getTime() : NaN;
    const responseMs = (Number.isFinite(createdMs) && Number.isFinite(firstTouchMs) && firstTouchMs >= createdMs) ? (firstTouchMs - createdMs) : null;

    // Creador
    const creatorUser = ensureUserRecord(w.createdById || w.createdBy, w.createdByName || w.createdByUsername, originAreaCode);
    const creatorArea = creatorUser?.areaCode || originAreaCode;
    if (areaStats[creatorArea]) areaStats[creatorArea].created++;
    if (creatorUser) {
      creatorUser.created++;
      registerUserTouch(creatorUser, catLabel, zoneLabel, w.createdAt);
    }

    // Área destino (Asignación de área)
    if (areaStats[targetAreaCode]) {
      areaStats[targetAreaCode].assigned++;
      if (isCompletedState) areaStats[targetAreaCode].completed++;
      if (w.status === 'resuelto_soporte') areaStats[targetAreaCode].awaitingConfirmation++;
      if (isSolvedState) {
        areaStats[targetAreaCode].solved++;
        if (!hadReturn) areaStats[targetAreaCode].firstContactSolved++;
      }
      if (w.status === 'en_atencion' || w.status === 'en_revision') areaStats[targetAreaCode].inAttention++;
      if (!w.status || w.status === 'pendiente' || w.status === 'devuelto_soporte') areaStats[targetAreaCode].pending++;
      if (hadReturn) areaStats[targetAreaCode].returned++;
      if (durationMs !== null) areaStats[targetAreaCode].resolutionTimesMs.push(durationMs);
      if (responseMs !== null) areaStats[targetAreaCode].responseTimesMs.push(responseMs);
    }

    // Usuario asignado
    if (w.assignedUserId || w.assignedUserName) {
      const assignedIds = String(w.assignedUserId || '').split(',').map(s => s.trim()).filter(Boolean);
      const assignedNames = String(w.assignedUserName || '').split(',').map(s => s.trim()).filter(Boolean);
      const countAssignees = Math.max(assignedIds.length, assignedNames.length);
      for (let i = 0; i < countAssignees; i++) {
        const assigneeUser = ensureUserRecord(assignedIds[i] || '', assignedNames[i] || assignedIds[i] || '', targetAreaCode);
        if (assigneeUser) {
          assigneeUser.assigned++;
          if (!w.status || w.status === 'pendiente' || w.status === 'devuelto_soporte') {
            assigneeUser.pending++;
          }
          registerUserTouch(assigneeUser, catLabel, zoneLabel, w.updatedAt || w.createdAt);
        }
      }
    }

    // Usuario que resolvió
    const rep = w.technicianReport || {};
    const repName = rep.completedByName || w.completedByName;
    const repId = rep.completedBy || rep.completedById || '';
    const repRole = rep.completedByRole || (targetAreaCode === 'atencion_clientes' ? 'Atención a clientes' : 'Soporte');
    const solveFollowUp = fups.find(f => ['solved', 'concluded', 'resuelto_soporte', 'closure_proposed_soporte', 'closure_proposed_atencion'].includes(String(f.action || '').toLowerCase()));
    const finalResolverName = repName || solveFollowUp?.byName;
    const finalResolverId = repId || solveFollowUp?.byId;
    const finalResolverRole = repRole || solveFollowUp?.byRole || (w.originRole === 'soporte' ? 'Atención a clientes' : 'Soporte');

    if (finalResolverName && isSolvedState) {
      const resolverUser = ensureUserRecord(finalResolverId, finalResolverName, finalResolverRole);
      if (resolverUser) {
        resolverUser.solved++;
        if (durationMs !== null) resolverUser.resolutionTimesMs.push(durationMs);
        registerUserTouch(resolverUser, catLabel, zoneLabel, resolvedIso || w.updatedAt);
      }
    }

    // Usuario en atención activa
    if (w.status === 'en_atencion' || w.status === 'en_revision' || (w.reviewOpenedById && w.status !== 'completada')) {
      const holderName = w.reviewOpenedByName || w.assignedUserName;
      const holderId = w.reviewOpenedById || w.assignedUserId;
      if (holderName) {
        const firstHolderName = String(holderName).split(',')[0].trim();
        const firstHolderId = String(holderId || '').split(',')[0].trim();
        const holderUser = ensureUserRecord(firstHolderId, firstHolderName, targetAreaCode);
        if (holderUser) {
          holderUser.inProgress++;
          if (responseMs !== null) holderUser.firstResponseTimesMs.push(responseMs);
          registerUserTouch(holderUser, catLabel, zoneLabel, w.reviewOpenedAt || w.updatedAt);
        }
      }
    }

    // Análisis de bitácora / followUps por usuario y área
    fups.forEach(step => {
      const stepUser = ensureUserRecord(step.byId || step.byUserId, step.byName || step.byUsername, targetAreaCode);
      if (!stepUser) return;
      const act = String(step.action || '').toLowerCase();
      stepUser.chatMessages++;
      if (areaStats[stepUser.areaCode]) areaStats[stepUser.areaCode].chatMessages++;
      if (act === 'completada' || act === 'confirmed') {
        stepUser.confirmed++;
        if (stepUser.areaCode === 'administrador') areaStats.administrador.completed++;
      } else if (act === 'devuelto_soporte' || act === 'returned') {
        stepUser.returned++;
      } else if (act === 'retomado' || act === 'reasignado') {
        stepUser.retaken++;
        if (stepUser.areaCode === 'administrador') areaStats.administrador.assigned++;
      }
      if (step.at && (!stepUser.lastActivityAt || step.at > stepUser.lastActivityAt)) {
        stepUser.lastActivityAt = step.at;
      }
    });
  });

  // 6. Ordenar y filtrar lista de personal
  const allUsersList = Object.values(resolversMap);
  const searchNorm = normalizeAdminStatsKey(adminStatsSearchUser);
  const resolversList = allUsersList
    .filter(u => {
      if (adminStatsFilterArea !== 'all' && u.areaCode !== adminStatsFilterArea) return false;
      if (searchNorm && !normalizeAdminStatsKey(u.name).includes(searchNorm) && !normalizeAdminStatsKey(u.role).includes(searchNorm)) return false;
      return true;
    })
    .sort((a, b) => {
      const aIsAdmin = a.areaCode === 'administrador';
      const bIsAdmin = b.areaCode === 'administrador';
      if (aIsAdmin !== bIsAdmin) return aIsAdmin ? 1 : -1;
      if (b.solved !== a.solved) return b.solved - a.solved;
      if (b.inProgress !== a.inProgress) return b.inProgress - a.inProgress;
      if (b.assigned !== a.assigned) return b.assigned - a.assigned;
      if (b.created !== a.created) return b.created - a.created;
      return a.name.localeCompare(b.name, 'es');
    });

  // Contar integrantes por área
  const areaMembersCount = { soporte: 0, atencion_clientes: 0, administrador: 0 };
  const areaActiveMembersCount = { soporte: 0, atencion_clientes: 0, administrador: 0 };
  allUsersList.forEach(u => {
    if (areaMembersCount[u.areaCode] !== undefined) {
      areaMembersCount[u.areaCode]++;
      if (u.solved > 0 || u.created > 0 || u.assigned > 0 || u.inProgress > 0 || u.chatMessages > 0) {
        areaActiveMembersCount[u.areaCode]++;
      }
    }
  });

  const categoriesList = Object.entries(categoriesMap).sort((a, b) => b[1] - a[1]);
  const zonesList = Object.entries(zonesMap).sort((a, b) => b[1] - a[1]);
  const townsList = Object.entries(townsDetailMap).sort((a, b) => b[1].total - a[1].total).slice(0, 8);

  // Construir buckets de los últimos 10 días con actividad para la gráfica temporal
  const sortedTimelineDays = Array.from(dailyTimelineMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-10)
    .map(item => {
      const parts = item.date.split('-');
      const shortLabel = parts.length === 3 ? `${parts[2]}/${parts[1]}` : item.date;
      return { ...item, label: item.date, shortLabel };
    });

  // Segmentos para la Gráfica de Dona de Estados
  const statusSegments = [
    { key: 'completada', label: 'Concluidos definitivos', count: completed, color: '#059669' },
    { key: 'resuelto_soporte', label: 'Resueltos (Por confirmar)', count: awaitingConfirmation, color: '#10b981' },
    { key: 'en_revision', label: 'En atención activa', count: inReviewActive, color: '#d97706' },
    { key: 'pendiente', label: 'Pendientes sin abrir', count: pendingStrict, color: '#dc2626' },
    { key: 'devuelto_soporte', label: 'Devueltos / En retrabajo', count: returnedActive, color: '#e11d48' },
    { key: 'no_realizado', label: 'No realizados', count: unresolvable, color: '#64748b' }
  ];

  // Máximo para barras comparativas entre áreas
  const maxAreaMetric = Math.max(1, ...Object.values(areaStats).flatMap(a => [a.created, a.assigned, a.solved, a.inAttention + a.pending]));

  content.innerHTML = `
    <!-- Barra de Controles Ejecutivos -->
    <div class="admin-stats-toolbar">
      <div class="admin-stats-toolbar-group">
        <span class="admin-stats-toolbar-label">Periodo:</span>
        <div class="admin-stats-pill-group">
          ${[
      ['all', 'Todo el historial'],
      ['today', 'Hoy'],
      ['last7', 'Últimos 7 días'],
      ['last30', 'Últimos 30 días'],
      ['this_month', 'Este mes']
    ].map(([val, lbl]) => `
            <button type="button" class="admin-stats-filter-pill ${adminStatsFilterPeriod === val ? 'is-active' : ''}" onclick="setAdminStatsFilter('period','${val}')">${lbl}</button>
          `).join('')}
        </div>
      </div>
      <div class="admin-stats-toolbar-group">
        <span class="admin-stats-toolbar-label">Área:</span>
        <div class="admin-stats-pill-group">
          ${[
      ['all', 'Soporte y Atención (Todas)'],
      ['soporte', 'Soporte Técnico'],
      ['atencion_clientes', 'Atención a Clientes'],
      ['administrador', 'Supervisión Admin']
    ].map(([val, lbl]) => `
            <button type="button" class="admin-stats-filter-pill ${adminStatsFilterArea === val ? 'is-active' : ''}" onclick="setAdminStatsFilter('area','${val}')">${lbl}</button>
          `).join('')}
        </div>
      </div>
      <div class="admin-stats-toolbar-actions">
        <button type="button" class="btn bsm bgh" onclick="refreshAdminNetworkStatsDataset()" ${adminStatsLoadingRemote ? 'disabled' : ''}>
          ${adminStatsLoadingRemote ? '⏳ Sincronizando...' : '↻ Actualizar universo'}
        </button>
      </div>
    </div>

    <!-- 8 KPIs Principales -->
    <div class="admin-stats-kpi-grid admin-stats-kpi-grid-8">
      <div class="admin-stats-kpi-card total">
        <small>Total reportes</small>
        <strong>${total}</strong>
        <span>${flowStats.atencionToSoporte.total} de atención · ${flowStats.soporteToAtencion.total} de soporte</span>
      </div>
      <div class="admin-stats-kpi-card success">
        <small>Resueltos y cerrados</small>
        <strong>${completed}</strong>
        <span>${rate}% cerrados (${solvedOrCompleted} con solución: ${resolutionRate}%)</span>
      </div>
      <div class="admin-stats-kpi-card warning">
        <small>En revisión</small>
        <strong>${inAttention}</strong>
        <span>${inReviewActive} en proceso · ${awaitingConfirmation} por confirmar</span>
      </div>
      <div class="admin-stats-kpi-card pending">
        <small>Pendientes</small>
        <strong>${pending}</strong>
        <span>${pendingStrict} nuevos · ${returnedActive} reabiertos</span>
      </div>
      <div class="admin-stats-kpi-card info">
        <small>Solución directa</small>
        <strong>${fcrRate}%</strong>
        <span>${totalFirstContactResolved} casos sin reabrir</span>
      </div>
      <div class="admin-stats-kpi-card danger-soft">
        <small>Casos devueltos</small>
        <strong>${totalReturnedOrReopened}</strong>
        <span>${reworkRate}% requirieron nueva revisión</span>
      </div>
      <div class="admin-stats-kpi-card purple">
        <small>Tiempo de solución</small>
        <strong>${avgResolutionLabel}</strong>
        <span>Promedio desde el reporte</span>
      </div>
      <div class="admin-stats-kpi-card slate">
        <small>Primer contacto</small>
        <strong>${avgFirstResponseLabel}</strong>
        <span>${totalChatSteps} notas en seguimiento</span>
      </div>
    </div>

    <!-- SECCIÓN 1: DESEMPEÑO EXTENSO POR ÁREA OPERATIVA -->
    <div class="admin-stats-section">
      <div class="admin-stats-section-head">
        <div class="admin-stats-section-title">
          <span>🏢</span> Desempeño y Productividad por Área Operativa
        </div>
        <span class="admin-stats-section-badge">Soporte y Atención</span>
      </div>
      <div class="admin-stats-areas-grid">
        ${[areaStats.soporte, areaStats.atencion_clientes]
      .filter(a => adminStatsFilterArea === 'all' || a.code === adminStatsFilterArea)
      .map(area => {
        const membersTotal = areaMembersCount[area.code] || 0;
        const membersActive = areaActiveMembersCount[area.code] || 0;
        const effRate = area.assigned > 0 ? Math.round((area.solved / area.assigned) * 100) : (area.solved > 0 ? 100 : 0);
        const closeRate = area.assigned > 0 ? Math.round((area.completed / area.assigned) * 100) : 0;
        const fcrAreaRate = area.solved > 0 ? Math.round((area.firstContactSolved / area.solved) * 100) : 100;
        const avgResTime = formatAdminStatsDuration(area.resolutionTimesMs);
        const avgRespTime = formatAdminStatsDuration(area.responseTimesMs);
        return `
              <div class="admin-stats-area-card" style="border-top: 4px solid ${area.color};">
                <div class="admin-stats-area-head" style="background:${area.accentBg};">
                  <div>
                    <h4>${orderEscape(area.title)}</h4>
                    <p>${orderEscape(area.subtitle)}</p>
                  </div>
                  <span class="admin-stats-area-members-badge" style="color:${area.color};">
                    👥 ${membersActive}/${membersTotal} activos
                  </span>
                </div>
                <div class="admin-stats-area-metrics-grid">
                  <div class="admin-stats-area-metric">
                    <small>Registrados</small>
                    <strong>${area.created}</strong>
                  </div>
                  <div class="admin-stats-area-metric">
                    <small>Asignados</small>
                    <strong>${area.assigned}</strong>
                  </div>
                  <div class="admin-stats-area-metric is-emerald">
                    <small>Solucionados</small>
                    <strong>${area.solved}</strong>
                  </div>
                  <div class="admin-stats-area-metric is-blue">
                    <small>Cerrados</small>
                    <strong>${area.completed}</strong>
                  </div>
                  <div class="admin-stats-area-metric is-amber">
                    <small>En revisión</small>
                    <strong>${area.inAttention} / ${area.awaitingConfirmation}</strong>
                  </div>
                  <div class="admin-stats-area-metric is-red">
                    <small>Pendientes</small>
                    <strong>${area.pending} (${area.returned} dev.)</strong>
                  </div>
                </div>
                <div class="admin-stats-area-bars">
                  <div class="admin-stats-area-bar-item">
                    <div class="admin-stats-area-bar-label">
                      <span>Efectividad del área</span>
                      <strong>${effRate}%</strong>
                    </div>
                    <div class="admin-stats-bar-track"><div class="admin-stats-bar-fill" style="width:${Math.min(100, effRate)}%;background:${area.color};"></div></div>
                  </div>
                  <div class="admin-stats-area-bar-item">
                    <div class="admin-stats-area-bar-label">
                      <span>Solución directa</span>
                      <strong>${fcrAreaRate}% (${closeRate}% cerrados)</strong>
                    </div>
                    <div class="admin-stats-bar-track"><div class="admin-stats-bar-fill" style="width:${Math.min(100, fcrAreaRate)}%;background:#059669;"></div></div>
                  </div>
                </div>
                <div class="admin-stats-area-footer">
                  <span>⏱️ Tiempo promedio: <strong>${avgResTime}</strong></span>
                  <span>⚡ Respuesta inicial: <strong>${avgRespTime}</strong></span>
                  <span>💬 Mensajes: <strong>${area.chatMessages}</strong></span>
                </div>
              </div>
            `;
      }).join('')}
        ${(adminStatsFilterArea === 'all' || adminStatsFilterArea === 'administrador') ? `
          <div class="admin-stats-admin-unified-bar">
            <div class="admin-stats-admin-unified-bar-info">
              <span style="font-size:20px;">🛡️</span>
              <div>
                <strong>Supervisión de Administración</strong>
                <span>Coordinación general, asignaciones y revisión de casos</span>
              </div>
            </div>
            <div class="admin-stats-admin-unified-bar-kpis">
              <span>Registrados por Admin: <strong>${areaStats.administrador.created}</strong></span>
              <span>•</span>
              <span>Reasignaciones: <strong>${areaStats.administrador.assigned}</strong></span>
              <span>•</span>
              <span>Casos aprobados: <strong>${areaStats.administrador.completed}</strong></span>
              <span>•</span>
              <span>Supervisores: <strong>${areaActiveMembersCount.administrador}/${areaMembersCount.administrador}</strong></span>
            </div>
          </div>
        ` : ''}
      </div>
    </div>

    <!-- SECCIÓN 2: GRÁFICAS VISUALES DE INTELIGENCIA OPERATIVA -->
    <div class="admin-stats-grid-2">
      <!-- Gráfica 1: Dona de Estado Operativo -->
      <div class="admin-stats-section">
        <div class="admin-stats-section-head">
          <div class="admin-stats-section-title"><span>🍩</span> Gráfica de Distribución por Estado</div>
          <span class="admin-stats-section-badge">${total} casos</span>
        </div>
        <div class="admin-stats-donut-layout">
          <div class="admin-stats-donut-wrap">
            ${buildAdminStatsDonutSvg(statusSegments, total)}
          </div>
          <div class="admin-stats-donut-legend">
            ${statusSegments.map(seg => {
        const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
        return `
                <div class="admin-stats-legend-item">
                  <span class="admin-stats-legend-dot" style="background:${seg.color};"></span>
                  <span class="admin-stats-legend-name">${orderEscape(seg.label)}</span>
                  <strong class="admin-stats-legend-val">${seg.count} <small>(${pct}%)</small></strong>
                </div>
              `;
      }).join('')}
          </div>
        </div>
      </div>

      <!-- Gráfica 2: Comparativa Multidimensional entre Áreas -->
      <div class="admin-stats-section">
        <div class="admin-stats-section-head">
          <div class="admin-stats-section-title"><span>📊</span> Comparativa de Volumen y Resolución por Área</div>
          <span class="admin-stats-section-badge">Soporte vs Atención</span>
        </div>
        <div class="admin-stats-comparative-chart">
          <div class="admin-stats-comp-legend">
            <span><i style="background:#0284c7;"></i> Capturados</span>
            <span><i style="background:#6366f1;"></i> Asignados</span>
            <span><i style="background:#059669;"></i> Resueltos</span>
            <span><i style="background:#d97706;"></i> Activos/Pend.</span>
          </div>
          ${[areaStats.soporte, areaStats.atencion_clientes]
      .filter(a => adminStatsFilterArea === 'all' || a.code === adminStatsFilterArea)
      .map(area => {
        const wCreated = Math.round((area.created / maxAreaMetric) * 100);
        const wAssigned = Math.round((area.assigned / maxAreaMetric) * 100);
        const wSolved = Math.round((area.solved / maxAreaMetric) * 100);
        const activeLoad = area.inAttention + area.pending;
        const wActive = Math.round((activeLoad / maxAreaMetric) * 100);
        return `
              <div class="admin-stats-comp-group">
                <div class="admin-stats-comp-header">
                  <strong>${orderEscape(area.title)}</strong>
                  <span>${area.solved} resueltos de ${area.assigned} asignados · ${area.created} capturados</span>
                </div>
                <div class="admin-stats-comp-bars">
                  <div class="admin-stats-comp-bar-row">
                    <small>Capturados</small>
                    <div class="admin-stats-comp-track"><div style="width:${wCreated}%;background:#0284c7;"></div></div>
                    <b>${area.created}</b>
                  </div>
                  <div class="admin-stats-comp-bar-row">
                    <small>Asignados</small>
                    <div class="admin-stats-comp-track"><div style="width:${wAssigned}%;background:#6366f1;"></div></div>
                    <b>${area.assigned}</b>
                  </div>
                  <div class="admin-stats-comp-bar-row">
                    <small>Resueltos</small>
                    <div class="admin-stats-comp-track"><div style="width:${wSolved}%;background:#059669;"></div></div>
                    <b>${area.solved}</b>
                  </div>
                  <div class="admin-stats-comp-bar-row">
                    <small>En cola/atención</small>
                    <div class="admin-stats-comp-track"><div style="width:${wActive}%;background:#d97706;"></div></div>
                    <b>${activeLoad}</b>
                  </div>
                </div>
              </div>
            `;
      }).join('')}
          <div class="admin-stats-comp-admin-footer">
            <span>🛡️ <b>Administración (Supervisión Unificada):</b> ${areaStats.administrador.created} casos creados · ${areaStats.administrador.assigned} reasignaciones · ${areaStats.administrador.completed} cierres</span>
            <span style="font-weight:700;color:#0f172a;">${areaActiveMembersCount.administrador} supervisor(es)</span>
          </div>
        </div>
      </div>
    </div>

    <!-- SECCIÓN 2B: CURVA TEMPORAL Y FLUJO INTER-ÁREAS / PRIORIDADES -->
    <div class="admin-stats-grid-2">
      <!-- Gráfica 3: Evolución Diaria de Ingreso vs Resolución -->
      <div class="admin-stats-section">
        <div class="admin-stats-section-head">
          <div class="admin-stats-section-title"><span>📈</span> Ritmo Diario: Casos Capturados vs Resueltos</div>
          <div class="admin-stats-comp-legend">
            <span><i style="background:#0284c7;"></i> Capturados</span>
            <span><i style="background:#059669;"></i> Resueltos</span>
          </div>
        </div>
        <div class="admin-stats-timeline-wrap">
          ${buildAdminStatsTimelineSvg(sortedTimelineDays)}
        </div>
      </div>

      <!-- Gráfica 4: Flujo Inter-Áreas y Desempeño por Prioridad -->
      <div class="admin-stats-section">
        <div class="admin-stats-section-head">
          <div class="admin-stats-section-title"><span>🔄</span> Flujo Inter-Áreas y Cumplimiento por Prioridad</div>
          <span class="admin-stats-section-badge">Atención ↔ Soporte</span>
        </div>
        <div class="admin-stats-flow-boxes">
          <div class="admin-stats-flow-card">
            <div class="admin-stats-flow-title">
              <strong>Atención a Clientes ➔ Soporte Técnico</strong>
              <span>${flowStats.atencionToSoporte.total} reportes</span>
            </div>
            <div class="admin-stats-flow-pills">
              <span class="is-ok">✓ ${flowStats.atencionToSoporte.completed} concluidos</span>
              <span class="is-rev">👁 ${flowStats.atencionToSoporte.awaiting} por confirmar</span>
              <span class="is-att">⚡ ${flowStats.atencionToSoporte.inProgress} en atención</span>
              <span class="is-pend">⏳ ${flowStats.atencionToSoporte.pending} pendientes</span>
              <span class="is-ret">↩ ${flowStats.atencionToSoporte.returned} devueltos</span>
            </div>
          </div>
          <div class="admin-stats-flow-card">
            <div class="admin-stats-flow-title">
              <strong>Soporte Técnico ➔ Atención a Clientes</strong>
              <span>${flowStats.soporteToAtencion.total} requerimientos</span>
            </div>
            <div class="admin-stats-flow-pills">
              <span class="is-ok">✓ ${flowStats.soporteToAtencion.completed} concluidos</span>
              <span class="is-rev">👁 ${flowStats.soporteToAtencion.awaiting} por confirmar</span>
              <span class="is-att">⚡ ${flowStats.soporteToAtencion.inProgress} en atención</span>
              <span class="is-pend">⏳ ${flowStats.soporteToAtencion.pending} pendientes</span>
              <span class="is-ret">↩ ${flowStats.soporteToAtencion.returned} devueltos</span>
            </div>
          </div>
        </div>
        <div class="admin-stats-priority-breakdown">
          <div class="admin-stats-subhead">Efectividad según Nivel de Prioridad</div>
          ${Object.values(priorityStats).map(p => {
        const pRate = p.total > 0 ? Math.round((p.solved / p.total) * 100) : 0;
        return `
              <div class="admin-stats-prio-row">
                <span class="admin-stats-prio-label"><i style="background:${p.color};"></i> ${p.label}</span>
                <div class="admin-stats-bar-track"><div class="admin-stats-bar-fill" style="width:${pRate}%;background:${p.color};"></div></div>
                <strong class="admin-stats-prio-val">${p.solved}/${p.total} (${pRate}%)</strong>
              </div>
            `;
      }).join('')}
        </div>
      </div>
    </div>

    <!-- SECCIÓN 3: RENDIMIENTO DE RESOLUCIÓN Y GESTIÓN POR USUARIO (TABLA EXTENSA) -->
    <div class="admin-stats-section">
      <div class="admin-stats-section-head">
        <div class="admin-stats-section-title">
          <span>👨‍💻</span> Rendimiento de resolución por usuario
        </div>
        <div class="admin-stats-user-search-wrap">
          <input type="search" class="admin-stats-user-search" placeholder="Buscar personal o área..." value="${orderEscape(adminStatsSearchUser)}" oninput="setAdminStatsFilter('search', this.value)">
        </div>
      </div>
      <div class="admin-stats-table-wrap">
        <table class="admin-stats-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Personal</th>
              <th>Área</th>
              <th style="text-align:center;">Registrados</th>
              <th style="text-align:center;">Asignados</th>
              <th style="text-align:center;">Solucionados</th>
              <th style="text-align:center;">Cerrados</th>
              <th style="text-align:center;">En revisión</th>
              <th style="text-align:center;">Pendientes</th>
              <th style="text-align:center;">Reabiertos</th>
              <th style="text-align:center;">Mensajes</th>
              <th style="text-align:center;">Tiempo Prom.</th>
              <th style="text-align:right;">Efectividad / Total</th>
            </tr>
          </thead>
          <tbody>
            ${resolversList.length ? resolversList.map((r, idx) => {
        const isAdmin = r.areaCode === 'administrador';
        const pctTotal = solvedOrCompleted > 0 ? Math.round((r.solved / solvedOrCompleted) * 100) : (completed > 0 ? Math.round((r.solved / completed) * 100) : 0);
        const workloadBase = Math.max(r.assigned, r.solved + r.inProgress + r.pending);
        const effIndividual = workloadBase > 0 ? Math.round((r.solved / workloadBase) * 100) : (r.solved > 0 ? 100 : 0);
        const avgUserTime = formatAdminStatsDuration(r.resolutionTimesMs);
        const roleBadgeClass = isAdmin ? 'is-admin' : (r.areaCode === 'atencion_clientes' ? 'is-atencion' : 'is-soporte');
        return `
                <tr class="${isAdmin ? 'is-admin-row' : ''}">
                  <td style="font-weight:700;color:#64748b;">${idx + 1}</td>
                  <td>
                    <div style="display:flex;align-items:center;gap:7px;">
                      ${typeof renderUserColorChip === 'function' ? renderUserColorChip(r.name, r.id) : `<strong>${orderEscape(r.name)}</strong>`}
                    </div>
                  </td>
                  <td><span class="admin-stats-role-pill ${roleBadgeClass}">${isAdmin ? 'Supervisión' : orderEscape(r.role)}</span></td>
                  <td style="text-align:center;font-weight:700;color:#0284c7;">${r.created}</td>
                  <td style="text-align:center;font-weight:700;color:#4f46e5;">${r.assigned}</td>
                  <td style="text-align:center;font-weight:800;color:${isAdmin ? '#0f172a' : '#047857'};">${isAdmin ? (r.solved || '—') : r.solved}</td>
                  <td style="text-align:center;font-weight:700;color:#0d9488;">${r.confirmed}</td>
                  <td style="text-align:center;font-weight:700;color:#d97706;">${r.inProgress}</td>
                  <td style="text-align:center;font-weight:700;color:#dc2626;">${r.pending}</td>
                  <td style="text-align:center;font-size:11.5px;color:#475569;">${r.returned}</td>
                  <td style="text-align:center;font-weight:700;color:#334155;">${r.chatMessages}</td>
                  <td style="text-align:center;font-size:11.5px;font-weight:600;color:#0f172a;">${isAdmin ? 'Supervisión' : avgUserTime}</td>
                  <td style="text-align:right;min-width:155px;">
                    ${isAdmin ? `
                      <div style="font-size:11px;color:#0f172a;font-weight:800;text-align:right;">Supervisión</div>
                      <div class="admin-stats-bar-track"><div class="admin-stats-bar-fill" style="width:100%;background:#0f172a;"></div></div>
                    ` : `
                      <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:3px;">
                        <span style="color:#047857;font-weight:700;">Efec: ${effIndividual}%</span>
                        <span style="font-weight:800;color:#0f172a;">Global: ${pctTotal}%</span>
                      </div>
                      <div class="admin-stats-bar-track"><div class="admin-stats-bar-fill" style="width:${Math.max(pctTotal, effIndividual > 0 ? 6 : 0)}%;"></div></div>
                    `}
                  </td>
                </tr>
              `;
      }).join('') : `<tr><td colspan="13" style="text-align:center;color:#64748b;padding:18px;">Sin registros para los filtros seleccionados.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>

    <!-- SECCIÓN 4: RADIOGRAFÍA INDIVIDUAL POR INTEGRANTE (FICHAS DE DESEMPEÑO) -->
    <div class="admin-stats-section">
      <div class="admin-stats-section-head">
        <div class="admin-stats-section-title">
          <span>🪪</span> Radiografía Individual de Desempeño por Integrante
        </div>
        <span class="admin-stats-section-badge">${resolversList.length} integrantes</span>
      </div>
      <div class="admin-stats-profiles-grid">
        ${resolversList.length ? resolversList.map(r => {
        const isAdmin = r.areaCode === 'administrador';
        const lastActLabel = r.lastActivityAt ? new Date(r.lastActivityAt).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : 'Sin actividad reciente';

        if (isAdmin) {
          return `
              <div class="admin-stats-profile-card is-admin-profile" style="border-top: 3px solid #0f172a; background: #f8fafc;">
                <div class="admin-stats-profile-top">
                  <div>
                    <div class="admin-stats-profile-name">${typeof renderUserColorChip === 'function' ? renderUserColorChip(r.name, r.id) : `<strong>${orderEscape(r.name)}</strong>`}</div>
                    <span class="admin-stats-profile-role" style="color:#0f172a;font-weight:700;">Supervisión General</span>
                  </div>
                  <span class="admin-stats-load-badge is-ok" style="background:#0f172a;color:#fff;">Supervisión</span>
                </div>
                <div class="admin-stats-profile-kpis" style="grid-template-columns: repeat(3, 1fr);">
                  <div><small>Registrados</small><strong>${r.created}</strong></div>
                  <div><small>Reasignaciones</small><strong>${r.assigned + r.retaken}</strong></div>
                  <div><small>Cerrados</small><strong style="color:#0f172a;">${r.confirmed}</strong></div>
                </div>
                <div style="font-size:11.5px;color:#475569;margin-top:6px;line-height:1.45;">
                  Coordinación de reportes: <b>${r.chatMessages}</b> notas en seguimiento y enlace entre Soporte y Atención.
                </div>
                <div class="admin-stats-profile-foot" style="margin-top:8px;">
                  Última actividad: <strong>${orderEscape(lastActLabel)}</strong>
                </div>
              </div>
            `;
        }

        const workloadBase = Math.max(1, r.solved + r.inProgress + r.pending);
        const wSolved = Math.round((r.solved / workloadBase) * 100);
        const wInProg = Math.round((r.inProgress / workloadBase) * 100);
        const wPend = Math.max(0, 100 - wSolved - wInProg);
        const effInd = (r.assigned > 0 || r.solved > 0) ? Math.round((r.solved / Math.max(r.assigned, r.solved + r.inProgress + r.pending)) * 100) : 0;
        const topCats = Object.entries(r.categories).sort((a, b) => b[1] - a[1]).slice(0, 3);
        const topZones = Object.entries(r.zones).sort((a, b) => b[1] - a[1]).slice(0, 3);
        const avgRes = formatAdminStatsDuration(r.resolutionTimesMs);
        const avgResp = formatAdminStatsDuration(r.firstResponseTimesMs);
        const loadStatus = (r.inProgress + r.pending) >= 5 ? ['Carga Alta', 'is-high'] : ((r.inProgress + r.pending) >= 1 ? ['En atención', 'is-medium'] : (r.solved > 0 || r.created > 0 ? ['Al día', 'is-ok'] : ['Sin pendientes', 'is-idle']));

        return `
            <div class="admin-stats-profile-card">
              <div class="admin-stats-profile-top">
                <div>
                  <div class="admin-stats-profile-name">${typeof renderUserColorChip === 'function' ? renderUserColorChip(r.name, r.id) : `<strong>${orderEscape(r.name)}</strong>`}</div>
                  <span class="admin-stats-profile-role">${orderEscape(r.role)}</span>
                </div>
                <span class="admin-stats-load-badge ${loadStatus[1]}">${loadStatus[0]}</span>
              </div>

              <div class="admin-stats-profile-kpis">
                <div><small>Registrados</small><strong>${r.created}</strong></div>
                <div><small>Asignados</small><strong>${r.assigned}</strong></div>
                <div><small>Solucionados</small><strong style="color:#047857;">${r.solved}</strong></div>
                <div><small>Cerrados</small><strong style="color:#0284c7;">${r.confirmed}</strong></div>
                <div><small>En revisión</small><strong style="color:#d97706;">${r.inProgress}</strong></div>
                <div><small>Pendientes</small><strong style="color:#dc2626;">${r.pending}</strong></div>
              </div>

              <div class="admin-stats-profile-stack-wrap">
                <div class="admin-stats-profile-stack-head">
                  <span>Efectividad: <strong>${effInd}%</strong></span>
                  <span>Notas: <strong>${r.chatMessages}</strong></span>
                </div>
                <div class="admin-stats-stacked-bar">
                  <div style="width:${wSolved}%;background:#059669;" title="Solucionados: ${r.solved}"></div>
                  <div style="width:${wInProg}%;background:#d97706;" title="En revisión: ${r.inProgress}"></div>
                  <div style="width:${wPend}%;background:#ef4444;" title="Pendientes: ${r.pending}"></div>
                </div>
              </div>

              <div class="admin-stats-profile-meta">
                <div><span>⏱️ Tiempo solución:</span> <strong>${avgRes}</strong></div>
                <div><span>⚡ Primer contacto:</span> <strong>${avgResp}</strong></div>
              </div>

              <div class="admin-stats-profile-tags">
                <small>Categorías frecuentes:</small>
                <div class="admin-stats-tag-row">
                  ${topCats.length ? topCats.map(([c, cnt]) => `<span class="admin-stats-mini-tag">${orderEscape(c)} <b>(${cnt})</b></span>`).join('') : '<span class="admin-stats-mini-empty">Sin categorías</span>'}
                </div>
              </div>

              <div class="admin-stats-profile-tags">
                <small>Zonas principales:</small>
                <div class="admin-stats-tag-row">
                  ${topZones.length ? topZones.map(([z, cnt]) => `<span class="admin-stats-mini-tag is-zone">${orderEscape(z)} <b>(${cnt})</b></span>`).join('') : '<span class="admin-stats-mini-empty">Sin zonas</span>'}
                </div>
              </div>

              <div class="admin-stats-profile-foot">
                Última actividad: <strong>${orderEscape(lastActLabel)}</strong>
              </div>
            </div>
          `;
      }).join('') : `<div style="grid-column:1/-1;text-align:center;color:#64748b;padding:20px;">Sin integrantes para este filtro.</div>`}
      </div>
    </div>

    <!-- SECCIÓN 5: DESGLOSE POR CATEGORÍA, ZONA / REGIÓN Y LOCALIDADES CRÍTICAS -->
    <div class="admin-stats-grid-3">
      <div class="admin-stats-section">
        <div class="admin-stats-section-title"><span>📊</span> Distribución por categoría</div>
        <div class="admin-stats-cat-list">
          ${categoriesList.length ? categoriesList.map(([cat, count]) => {
        const catPct = total > 0 ? Math.round((count / total) * 100) : 0;
        const det = categoriesDetailMap[cat] || { solved: 0, pending: 0, returned: 0 };
        const effCat = count > 0 ? Math.round((det.solved / count) * 100) : 0;
        return `
              <div class="admin-stats-cat-row">
                <div class="admin-stats-cat-header">
                  <span>${orderEscape(cat)}</span>
                  <strong>${count} (${catPct}%)</strong>
                </div>
                <div class="admin-stats-cat-sub">
                  <span>✓ ${det.solved} resueltos (${effCat}%)</span>
                  <span>⏳ ${det.pending} activos</span>
                </div>
                <div class="admin-stats-bar-track"><div class="admin-stats-bar-fill" style="width:${catPct}%;"></div></div>
              </div>
            `;
      }).join('') : '<div style="color:#64748b;font-size:12px;">Sin datos de categorías.</div>'}
        </div>
      </div>

      <div class="admin-stats-section">
        <div class="admin-stats-section-title"><span>📍</span> Distribución por zona / región</div>
        <div class="admin-stats-cat-list">
          ${zonesList.length ? zonesList.map(([zone, count]) => {
        const zonePct = total > 0 ? Math.round((count / total) * 100) : 0;
        const det = zonesDetailMap[zone] || { solved: 0, pending: 0 };
        const effZone = count > 0 ? Math.round((det.solved / count) * 100) : 0;
        return `
              <div class="admin-stats-cat-row">
                <div class="admin-stats-cat-header">
                  <span>${orderEscape(zone)}</span>
                  <strong>${count} (${zonePct}%)</strong>
                </div>
                <div class="admin-stats-cat-sub">
                  <span>✓ ${det.solved} resueltos (${effZone}%)</span>
                  <span>⏳ ${det.pending} activos</span>
                </div>
                <div class="admin-stats-bar-track"><div class="admin-stats-bar-fill zone" style="width:${zonePct}%;"></div></div>
              </div>
            `;
      }).join('') : '<div style="color:#64748b;font-size:12px;">Sin datos de zonas.</div>'}
        </div>
      </div>

      <div class="admin-stats-section">
        <div class="admin-stats-section-title"><span>🏘️</span> Localidades con Mayor Incidencia</div>
        <div class="admin-stats-cat-list">
          ${townsList.length ? townsList.map(([town, info]) => {
        const townPct = total > 0 ? Math.round((info.total / total) * 100) : 0;
        const effTown = info.total > 0 ? Math.round((info.solved / info.total) * 100) : 0;
        return `
              <div class="admin-stats-cat-row">
                <div class="admin-stats-cat-header">
                  <span>${orderEscape(town)} <small style="color:#64748b;">(${orderEscape(info.zone)})</small></span>
                  <strong>${info.total} (${townPct}%)</strong>
                </div>
                <div class="admin-stats-cat-sub">
                  <span>✓ ${info.solved} resueltos (${effTown}%)</span>
                  <span>⏳ ${info.pending} pendientes</span>
                </div>
                <div class="admin-stats-bar-track"><div class="admin-stats-bar-fill" style="width:${townPct}%;background:#7c3aed;"></div></div>
              </div>
            `;
      }).join('') : '<div style="color:#64748b;font-size:12px;">Sin datos de localidades.</div>'}
        </div>
      </div>
    </div>
  `;
}

if (typeof window !== 'undefined') {
  window.openOrderTechnicianReport = openOrderTechnicianReport;
  window.loadNotificationOrder = loadNotificationOrder;
  window.ensureOrderVisibleInTable = ensureOrderVisibleInTable;
  window.ensureMatchingDetailKind = ensureMatchingDetailKind;
  window.isMirroredModemInResidentialView = isMirroredModemInResidentialView;
  window.openModemNetworkChatRedirect = openModemNetworkChatRedirect;
  window.selectOrderRow = selectOrderRow;
  window.requestCloseOrderReport = requestCloseOrderReport;
  window.closeOrderReportModalDirectly = closeOrderReportModalDirectly;
  window.promptCloseOrderChatDecision = promptCloseOrderChatDecision;
  window.dismissCloseOrderChatDecision = dismissCloseOrderChatDecision;
  window.confirmJustCloseOrderReport = confirmJustCloseOrderReport;
  window.executeChatCloseAction = executeChatCloseAction;
  window.getOrderCurrentUserClosureAction = getOrderCurrentUserClosureAction;
  window.openAdminNetworkStatsModal = openAdminNetworkStatsModal;
  window.renderAdminNetworkStatsContent = renderAdminNetworkStatsContent;
  window.setAdminStatsFilter = setAdminStatsFilter;
  window.refreshAdminNetworkStatsDataset = refreshAdminNetworkStatsDataset;
  window.openEditResidentialAdminModal = openEditResidentialAdminModal;
  window.saveEditedResidentialAdminData = saveEditedResidentialAdminData;
  window.exportOrdersToCsv = exportOrdersToCsv;
  window.createOrderDetailSheetImage = createOrderDetailSheetImage;
  window.shareOrderDetailWhatsApp = shareOrderDetailWhatsApp;
  window.isResidentialMissingAdminData = isResidentialMissingAdminData;
}
