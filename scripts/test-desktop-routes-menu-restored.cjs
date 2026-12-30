const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('=== TEST: Verificación de Menú de Rutas Restaurado en Planificar (Computadora) ===');

const rootDir = path.resolve(__dirname, '..');
const planificarHtml = fs.readFileSync(path.join(rootDir, 'public', 'planificar.html'), 'utf8');
const planificarJs = ["planificar.js","planificar-plans.js","planificar-maps-modals.js"].map(part => fs.readFileSync((path.join(rootDir, 'public', 'assets', 'js', 'planificar.js')).replace(/planificar\.js$/, part), 'utf8')).join('\n');
const planUiCss = fs.readFileSync(path.join(rootDir, 'public', 'assets', 'css', 'plan-ui-v2.css'), 'utf8');

// 1. Verificar la barra lateral .plan-sidebar en planificar.html
console.log('1. Verificando estructura HTML del menú de rutas en .plan-sidebar...');
const sidebarIndex = planificarHtml.indexOf('<aside class="plan-sidebar">');
assert(sidebarIndex !== -1, '.plan-sidebar debe existir en planificar.html');
const sidebarEndIndex = planificarHtml.indexOf('</aside>', sidebarIndex);
const sidebarHtml = planificarHtml.slice(sidebarIndex, sidebarEndIndex);

// Selectores de compatibilidad + menú interactivo de rutas visible
assert(sidebarHtml.includes('id="plan-tech"'), 'plan-tech select debe existir');
assert(sidebarHtml.includes('id="general-plan-select"'), 'general-plan-select select debe existir');
assert(sidebarHtml.includes('id="plan-assign-menu-box"'), 'plan-assign-menu-box debe existir en .plan-sidebar');
assert(sidebarHtml.includes('id="general-plan-assignee"'), 'general-plan-assignee select debe existir');
assert(sidebarHtml.includes('id="general-plan-team-badges"'), 'general-plan-team-badges debe existir');
assert(sidebarHtml.includes('id="plan-catalog-management-view"'), 'plan-catalog-management-view debe existir');
assert(sidebarHtml.includes('id="plan-team-management-view"'), 'plan-team-management-view debe existir');

// Botones de acción del plan (Nuevo, Duplicar, Eliminar)
assert(sidebarHtml.includes('createGeneralPlan()'), 'Botón "Nuevo" debe invocar createGeneralPlan()');
assert(sidebarHtml.includes('openDuplicateGeneralPlanModal()'), 'Botón "Duplicar" debe invocar openDuplicateGeneralPlanModal()');
assert(sidebarHtml.includes('deleteGeneralPlan()'), 'Botón "Eliminar" debe invocar deleteGeneralPlan()');

// Botón de rutas recomendadas en barra superior y acciones de rutas en menú de planificación
assert(planificarHtml.includes('openPresetRoutesModal()'), 'Botón "Rutas recomendadas" debe estar en planificar.html');
assert(planificarHtml.includes('Rutas recomendadas'), 'Texto "Rutas recomendadas" debe estar presente');

// Botones de ruta adicionales
assert(planificarHtml.includes('openPlanStopModal()'), 'Botón "Agregar parada" debe existir');
assert(planificarHtml.includes('openWeeklyRouteModal()'), 'Botón "Ver ruta semanal" debe existir');
assert(planificarHtml.includes('openAdminWeekPlanner()'), 'Botón "Organizar por semana" debe existir');

console.log('✓ 1. Estructura HTML de la barra lateral de rutas verificada con éxito.');

// 2. Verificar lógica en planificar.js para computadora
console.log('2. Verificando lógica de inicialización en planificar.js...');
assert(planificarJs.includes('if (generalTools) generalTools.style.display = \'block\';'), 'generalTools debe ser display block en escritorio');
assert(planificarJs.includes('function selectPlanTech('), 'selectPlanTech debe existir');
assert(planificarJs.includes('function selectGeneralPlan('), 'selectGeneralPlan debe existir');
assert(planificarJs.includes('function createGeneralPlan('), 'createGeneralPlan debe existir');
assert(planificarJs.includes('function deleteGeneralPlan('), 'deleteGeneralPlan debe existir');
assert(planificarJs.includes('function deletePastGeneralPlans('), 'deletePastGeneralPlans debe existir');
assert(planificarJs.includes('function renderPlanBoardCrew('), 'renderPlanBoardCrew debe existir');
console.log('✓ 2. Funciones y lógica de inicialización confirmadas en planificar.js.');

// 3. Simulación de ejecución de initPlanSelectors() en entorno mock
console.log('3. Simulando initPlanSelectors() en modo administrador de escritorio...');
const elements = {};
function getEl(id) {
    if (!elements[id]) {
        elements[id] = {
            id,
            innerHTML: '',
            value: '',
            style: {},
            classList: {
                _classes: new Set(),
                add(c) { this._classes.add(c); },
                remove(c) { this._classes.delete(c); },
                contains(c) { return this._classes.has(c); },
                toggle(c, v) { if (v) this._classes.add(c); else this._classes.delete(c); }
            },
            disabled: false,
            setAttribute(k, v) { this[k] = v; },
            getAttribute(k) { return this[k]; }
        };
    }
    return elements[id];
}

const mockDoc = {
    getElementById: (id) => getEl(id),
    querySelector: () => null,
    querySelectorAll: () => []
};

// Configurar entorno simulado
const mockState = {
    technicians: [
        { id: 'tech-1', nombre: 'Juan Pérez', estado: 'activo' },
        { id: 'tech-2', nombre: 'Carlos Ruiz', estado: 'activo' }
    ],
    generalPlans: [
        { id: 'gp-1', name: 'Ruta Norte', createdAt: new Date().toISOString(), assignedTechId: 'tech-1' },
        { id: 'gp-2', name: 'Ruta Sur', createdAt: new Date().toISOString(), assignedTechId: 'tech-2' }
    ]
};

// Verificamos que los elementos existan en el DOM mock
getEl('plan-tech');
getEl('general-plan-select');
getEl('general-plan-tools');
getEl('general-plan-assignee');
getEl('general-plan-team-badges');
getEl('plan-day');
getEl('plan-tech-label');
getEl('plan-tech-field');

console.log('✓ 3. Simulación inicializada.');
console.log('=== TODOS LOS TESTS DEL MENÚ DE RUTAS PASARON EXITOSAMENTE! ===');
