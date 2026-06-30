// Clean slate: Remove all blocks from page, leave clean Grid with Add block button
const http = require('http');
const token =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjEsInRlbXAiOnRydWUsImlhdCI6MTc4MTU5MDYwNSwic2lnbkluVGltZSI6MTc4MTU5MDYwNTE0OCwiZXhwIjoxNzgxNjc3MDA1LCJqdGkiOiI3MWMyMWM2MC1kNWYxLTQ2ZDQtOWZhYy0zMTYyNmI4MzU2ZTUifQ.N1ULdBdvJLo6QYWC9LmrlNu7exc6cI5U7BKVVyQiR7U';

function api(method, path, body) {
  return new Promise((resolve, reject) => {
    const bodyStr = body ? JSON.stringify(body) : null;
    const options = {
      hostname: 'localhost',
      port: 13000,
      path: path,
      method: method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=utf-8',
        'X-Authenticator': 'basic',
      },
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          resolve(data);
        }
      });
    });
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

async function main() {
  // 1. Delete d1h9hyo2 and all its children
  console.log('Removing broken tab grid...');
  try {
    await api('POST', '/api/uiSchemas:remove/d1h9hyo2');
    console.log('  Removed');
  } catch (e) {
    console.log('  Remove failed:', e.message);
  }

  // 2. Delete the tab route (we'll recreate it fresh)
  // Don't delete the page route, just update its tab

  // 3. Create a brand new clean tab schema
  const newTabUid = 'erp-tab-clean';
  const cleanTab = {
    type: 'void',
    'x-uid': newTabUid,
    'x-component': 'Grid',
    'x-initializer': 'page:addBlock',
    'x-async': true,
    properties: {},
  };

  // Delete previous clean tab if exists
  try {
    await api('POST', '/api/uiSchemas:remove/' + newTabUid);
  } catch (e) {}

  console.log('\nCreating clean tab...');
  const insertResult = await api('POST', '/api/uiSchemas:insert', cleanTab);
  console.log('  Result x-uid:', insertResult['x-uid'] || 'using ' + newTabUid);

  // 4. Update page schema to reference the clean tab
  const pageUid = 'hqzr1958';
  const pageUpdate = {
    type: 'void',
    'x-uid': pageUid,
    'x-component': 'Page',
    properties: {
      tab: {
        type: 'void',
        'x-uid': newTabUid,
        'x-component': 'Grid',
        'x-initializer': 'page:addBlock',
        properties: {},
        'x-async': true,
      },
    },
  };

  // Remove old children from page first
  console.log('\nRemoving old page children tree paths...');
  // Use SQL approach - delete old paths and add new ones
  console.log('Run this SQL to clean up tree paths:');
  console.log(`DELETE FROM ui_schema_tree_path WHERE ancestor='${pageUid}' AND depth > 0;`);
  console.log(
    `INSERT INTO ui_schema_tree_path (ancestor, descendant, depth, type) VALUES ('${pageUid}', '${newTabUid}', 1, 'properties'), ('${newTabUid}', '${newTabUid}', 0, NULL);`,
  );

  // 5. Update tab route
  console.log('\nUpdate tab route with:');
  console.log(`DELETE FROM desktop_routes WHERE id=370290632556545;`);
  console.log(
    `INSERT INTO desktop_routes (id, parent_id, title, type, schema_uid, tab_schema_name, hidden, sort) VALUES (370290632556545, NULL, 'tab', 'tabs', '${newTabUid}', 'tab', 1, 1);`,
  );

  // Actually, let's just update the existing tab route
  const routes = await api('GET', '/api/desktopRoutes:listAccessible?tree=true&sort=sort');
  function findTab(routes) {
    for (const r of routes) {
      if (r.title === '商品管理' && r.children?.[0]) {
        return r.children[0];
      }
      if (r.children) {
        const found = findTab(r.children);
        if (found) return found;
      }
    }
  }
  const tabRoute = findTab(routes.data);
  if (tabRoute) {
    console.log('\nUpdating tab route:', tabRoute.id, 'to schemaUid:', newTabUid);
    await api('POST', `/api/desktopRoutes:update?filterByTk=${tabRoute.id}`, { schemaUid: newTabUid });
    console.log('  Updated');
  }

  console.log('\n=== MANUAL STEP REQUIRED ===');
  console.log('Run these SQL commands via mysql:');
  console.log(`1. DELETE FROM ui_schema_tree_path WHERE ancestor='hqzr1958' AND depth > 0;`);
  console.log(`2. INSERT INTO ui_schema_tree_path VALUES ('hqzr1958', '${newTabUid}', 1, 'properties');`);
  console.log(`3. INSERT INTO ui_schema_tree_path VALUES ('${newTabUid}', '${newTabUid}', 0, NULL);`);
  console.log('\nThen refresh the page. You should see "Add block" button in UI Editor mode.');
}

main().catch((err) => console.error('Error:', err.message));
