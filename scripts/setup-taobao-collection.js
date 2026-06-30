// Create NocoBase collection mapping to taobao_products_view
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
  // Create collection based on the view
  console.log('Creating taobao_products collection...');

  const collection = {
    name: 'taobao_products',
    title: '淘宝商品',
    tableName: 'taobao_products_view',
    autoGenId: false,
    view: true,
    fields: [
      {
        name: 'id',
        type: 'string',
        primaryKey: true,
        interface: 'input',
        uiSchema: { type: 'string', title: '商品ID', 'x-component': 'Input', 'x-read-pretty': true },
      },
      {
        name: 'keyword_title',
        type: 'string',
        interface: 'input',
        uiSchema: { type: 'string', title: '搜索关键词', 'x-component': 'Input' },
      },
      {
        name: 'product_desc',
        type: 'text',
        interface: 'textarea',
        uiSchema: { type: 'string', title: '商品描述', 'x-component': 'Input.TextArea' },
      },
      {
        name: 'media_urls',
        type: 'text',
        interface: 'url',
        uiSchema: { type: 'string', title: '图片链接', 'x-component': 'Input' },
      },
      {
        name: 'price',
        type: 'double',
        interface: 'number',
        uiSchema: { type: 'number', title: '价格', 'x-component': 'InputNumber' },
      },
      {
        name: 'product_url',
        type: 'string',
        interface: 'url',
        uiSchema: { type: 'string', title: '商品链接', 'x-component': 'Input' },
      },
      {
        name: 'shop_name',
        type: 'string',
        interface: 'input',
        uiSchema: { type: 'string', title: '店铺名称', 'x-component': 'Input' },
      },
      {
        name: 'fetch_date',
        type: 'datetime',
        interface: 'datetime',
        uiSchema: { type: 'datetime', title: '采集时间', 'x-component': 'DatePicker', 'x-read-pretty': true },
      },
      {
        name: 'sort_order',
        type: 'integer',
        interface: 'number',
        uiSchema: { type: 'number', title: '排序', 'x-component': 'InputNumber' },
      },
      {
        name: 'similarity_score',
        type: 'double',
        interface: 'number',
        uiSchema: { type: 'number', title: '相似度', 'x-component': 'InputNumber' },
      },
      {
        name: 'created_at',
        type: 'datetime',
        interface: 'datetime',
        uiSchema: { type: 'datetime', title: '创建时间', 'x-component': 'DatePicker', 'x-read-pretty': true },
      },
      {
        name: 'updated_at',
        type: 'datetime',
        interface: 'datetime',
        uiSchema: { type: 'datetime', title: '更新时间', 'x-component': 'DatePicker', 'x-read-pretty': true },
      },
    ],
  };

  try {
    const result = await api('POST', '/api/collections:create', collection);
    if (result.errors) {
      console.log('Error:', JSON.stringify(result.errors));
    } else {
      console.log('Collection created:', result.data?.name);
    }
  } catch (e) {
    console.log('Error:', e.message);
  }

  // Now update the product page schema to use taobao_products
  console.log('\nUpdating product page to use taobao_products...');

  // Get product page tab schema UID
  const routes = await api('GET', '/api/desktopRoutes:listAccessible?tree=true&sort=sort');
  let tabUid;
  function findPage(routes) {
    for (const r of routes) {
      if (r.title === '商品管理' && r.children?.[0]) {
        tabUid = r.children[0].schemaUid;
        return;
      }
      if (r.children) findPage(r.children);
    }
  }
  findPage(routes.data);
  console.log('Tab UID:', tabUid);

  if (tabUid) {
    const tableBlock = {
      type: 'void',
      'x-uid': tabUid,
      'x-component': 'Grid',
      'x-initializer': 'page:addBlock',
      'x-async': true,
      properties: {
        wrapper: {
          type: 'void',
          'x-uid': 'taobao-prod-block',
          'x-decorator': 'TableBlockProvider',
          'x-decorator-props': {
            collection: 'taobao_products',
            action: 'list',
            params: { pageSize: 20 },
          },
          'x-component': 'CardItem',
          properties: {
            table: {
              type: 'void',
              'x-uid': 'taobao-prod-table',
              'x-component': 'TableV2',
              'x-use-component-props': 'useTableBlockProps',
              'x-component-props': { rowKey: 'id' },
              properties: {
                actions: {
                  type: 'void',
                  'x-uid': 'taobao-prod-table-actions',
                  'x-component': 'ActionBar',
                  'x-component-props': { style: { marginBottom: 16 } },
                  properties: {
                    addBtn: {
                      type: 'void',
                      'x-uid': 'taobao-prod-add-btn',
                      title: '添加商品',
                      'x-component': 'Action',
                      'x-component-props': {
                        type: 'primary',
                        icon: 'PlusOutlined',
                        useAction: '{{ useCreateAction }}',
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    };

    const updateResult = await api('POST', `/api/uiSchemas:update?filterByTk=${tabUid}`, tableBlock);
    console.log('Schema updated:', updateResult.data?.['x-uid'] || 'ok');
  }

  console.log('\nDone! Refresh the product page to see taobao_products data.');
}

main().catch((err) => console.error('Error:', err.message));
