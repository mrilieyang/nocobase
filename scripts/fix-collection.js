// Fix the collection to use real table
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
  // Delete old collection
  console.log('Deleting old collection...');
  try {
    await api('POST', '/api/collections:destroy?filterByTk=taobao_products');
  } catch (e) {}
  console.log('Old collection deleted');

  // Create new collection backed by real table
  console.log('Creating new collection...');
  const collection = {
    name: 'taobao_products',
    title: '淘宝商品',
    tableName: 'taobao_products_data',
    createdBy: false,
    updatedBy: false,
    logging: true,
    fields: [
      {
        name: 'auto_id',
        type: 'bigInt',
        autoIncrement: true,
        primaryKey: true,
        allowNull: false,
        interface: 'integer',
        uiSchema: { type: 'number', title: '序号', 'x-component': 'InputNumber', 'x-read-pretty': true },
      },
      {
        name: 'id',
        type: 'string',
        interface: 'input',
        uiSchema: { type: 'string', title: '淘宝ID', 'x-component': 'Input', 'x-read-pretty': true },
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
    console.log('Create error:', e.message);
  }

  // Verify
  const col = await api('GET', '/api/collections:get?filterByTk=taobao_products&appends[]=fields');
  console.log('\nCollection:', col.data?.name, 'tableName:', col.data?.tableName, 'view:', col.data?.view);

  // Quick test: query data
  try {
    const list = await api('POST', '/api/taobao_products:list', { pageSize: 3 });
    console.log('\nData test:', list.data?.length, 'rows returned');
    if (list.data?.[0]) {
      console.log('First row:', JSON.stringify(list.data[0]).substring(0, 200));
    }
  } catch (e) {
    console.log('\nQuery error:', e.message);
  }

  console.log('\nDone!');
}

main().catch((err) => console.error('Error:', err.message));
