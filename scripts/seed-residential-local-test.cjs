// Solo crea datos ficticios en el emulador local de Wrangler.
const fs = require('node:fs');
const origin = 'http://127.0.0.1:8787';

async function main() {
  const api = `${origin}/cdn-cgi/local/explorer/api`;
  const inventory = await (await fetch(`${api}/d1/database`)).json();
  if (!inventory.success) throw new Error('No está disponible el explorador local.');
  const db = inventory.result.find(item => item.name === 'DB');
  if (!db) throw new Error('Falta el binding local DB.');
  const execute = async batch => {
    const response = await fetch(`${api}/d1/database/${encodeURIComponent(db.uuid)}/raw`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ batch })
    });
    const result = await response.json();
    if (!response.ok || !result.success || result.result?.some(item => item.success === false)) throw new Error(JSON.stringify(result.errors || result));
  };
  const schema = fs.readFileSync('schema-relational-v3.sql', 'utf8');
  await execute(schema.split(';').map(sql => sql.trim()).filter(Boolean).map(sql => ({ sql })));
  await execute([
    { sql: "INSERT OR IGNORE INTO roles(code,name) VALUES ('administrador','Administrador'),('tecnico','Técnico')" },
    ...[['admin', 'administrador'], ['tecnico', 'tecnico']].map(([name, role]) => ({
      sql: "INSERT OR IGNORE INTO users(id,name,username,password_legacy,role_id,legacy_role,active) VALUES (?,?,?,?,(SELECT id FROM roles WHERE code=?),?,1)",
      params: [`res-test-${name}`, `${name} de pruebas`, `${name}.residencial`, 'Residenciales2026!', role, role]
    })),
    ...[
      ['new-admin', 'instalacion_residencial', 'pendiente', 'Cliente de prueba A'],
      ['new-tech', 'instalacion_residencial', 'pendiente', 'Cliente de prueba B'],
      ['new-demo', 'instalacion_residencial', 'pendiente', 'Cliente para probar el registro'],
      ['installed', 'instalacion_residencial', 'completada', 'Cliente instalado de prueba'],
      ['detail', 'detalle_modem_residencial', 'pendiente', 'Cliente con falla de prueba']
    ].map(([id, category, status, client]) => ({
      sql: "INSERT OR IGNORE INTO work_orders(id,title,category,detail_kind,status,client_name,client_phone,detail_location,town_legacy,priority,created_at) VALUES (?,?,?,'residential',?,?,'5551234567','Dirección ficticia de pruebas','Comunidad de prueba','media',?)",
      params: [`res-test-${id}`, category === 'instalacion_residencial' ? 'Instalación residencial de prueba' : 'Revisar módem de prueba', category, status, client, new Date().toISOString()]
    }))
  ]);
  console.log('Pruebas locales listas: http://127.0.0.1:8787/ordenes.html?detailKind=residential');
  console.log('Usuarios: admin.residencial / tecnico.residencial. Contraseña local: Residenciales2026!');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
