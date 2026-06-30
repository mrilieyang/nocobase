const http = require('http');
const token =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjEsInRlbXAiOnRydWUsImlhdCI6MTc4MTU5MDYwNSwic2lnbkluVGltZSI6MTc4MTU5MDYwNTE0OCwiZXhwIjoxNzgxNjc3MDA1LCJqdGkiOiI3MWMyMWM2MC1kNWYxLTQ2ZDQtOWZhYy0zMTYyNmI4MzU2ZTUifQ.N1ULdBdvJLo6QYWC9LmrlNu7exc6cI5U7BKVVyQiR7U';

function api(m, p, b) {
  return new Promise((res, rej) => {
    const s = b ? JSON.stringify(b) : null;
    const o = {
      hostname: 'localhost',
      port: 13000,
      path: p,
      method: m,
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json; charset=utf-8',
        'X-Authenticator': 'basic',
      },
    };
    const r = http.request(o, (rs) => {
      let d = '';
      rs.on('data', (c) => (d += c));
      rs.on('end', () => {
        try {
          res(JSON.parse(d));
        } catch (e) {
          res(d);
        }
      });
    });
    r.on('error', rej);
    if (s) r.write(s);
    r.end();
  });
}

function uid() {
  return Math.random().toString(36).substring(2, 10);
}

async function main() {
  // Create ERP group
  const g = await api('POST', '/api/desktopRoutes:create', {
    title: '跨境电商 ERP',
    type: 'group',
    icon: 'ShoppingOutlined',
    sort: 100,
    hideInMenu: false,
  });
  const gid = g.data.id;
  console.log('Group:', gid);

  const pageUid = uid();
  const tabUid = uid();
  const tabName = uid();
  const blockUid = uid();
  const tableUid = uid();
  const actionsUid = uid();
  const addBtnUid = uid();

  // Page schema
  const pageSchema = {
    type: 'void',
    'x-uid': pageUid,
    'x-component': 'Page',
    properties: {
      [tabName]: {
        type: 'void',
        'x-uid': tabUid,
        'x-component': 'Grid',
        'x-initializer': 'page:addBlock',
        properties: {},
        'x-async': true,
      },
    },
  };
  await api('POST', '/api/uiSchemas:insert', pageSchema);
  console.log('Page:', pageUid, 'Tab:', tabUid);

  // Table block
  const tableBlock = {
    type: 'void',
    'x-uid': blockUid,
    'x-decorator': 'TableBlockProvider',
    'x-decorator-props': {
      collection: 'taobao_products',
      action: 'list',
      params: { pageSize: 20 },
      showIndex: true,
      dataSource: 'main',
    },
    'x-component': 'CardItem',
    properties: {
      actions: {
        type: 'void',
        'x-uid': actionsUid,
        'x-component': 'ActionBar',
        'x-component-props': { style: { marginBottom: 16 } },
        properties: {
          addBtn: {
            type: 'void',
            'x-uid': addBtnUid,
            title: '添加商品',
            'x-component': 'Action',
            'x-component-props': { type: 'primary', icon: 'PlusOutlined', useAction: '{{ useCreateAction }}' },
          },
        },
      },
      table: {
        type: 'array',
        'x-uid': tableUid,
        'x-component': 'TableV2',
        'x-initializer': 'table:configureColumns',
        'x-component-props': { rowKey: 'auto_id' },
        'x-use-component-props': 'useTableBlockProps',
        properties: {},
      },
    },
  };

  await api('POST', '/api/uiSchemas:insertAdjacent/' + tabUid + '?position=afterEnd&wrap=void', tableBlock);
  console.log('Block:', blockUid, 'Table:', tableUid);

  // Create route
  const route = {
    type: 'page',
    title: '商品管理',
    icon: 'TagOutlined',
    parentId: gid,
    schemaUid: pageUid,
    menuSchemaUid: pageUid,
    enableTabs: false,
    children: [{ type: 'tabs', schemaUid: tabUid, tabSchemaName: tabName, hidden: true }],
  };
  await api('POST', '/api/desktopRoutes:create', route);
  console.log('Route created');

  // Now manually add an image column for media_urls to the table
  // We'll use insertAdjacent to add it as a child of the table
  const imgColUid = uid();
  const imgColumn = {
    type: 'void',
    'x-uid': imgColUid,
    'x-component': 'TableV2.Column',
    'x-decorator': 'TableV2.Column.Decorator',
    'x-component-props': {
      title: '商品图片',
      dataIndex: 'media_urls',
      render: '(value) => value ? <img src={value} style={{width:80,height:80,objectFit:"cover"}} /> : null',
    },
  };

  await api('POST', '/api/uiSchemas:insertAdjacent/' + tableUid + '?position=afterEnd&wrap=void', imgColumn);
  console.log('Image column:', imgColUid);

  console.log('\n=== UIDs ===');
  console.log('pageUid:', pageUid);
  console.log('tabUid:', tabUid);
  console.log('imgColUid:', imgColUid);
  console.log('\nDone! URL will be /admin/' + pageUid);
}

main().catch((err) => console.error('Error:', err.message));
