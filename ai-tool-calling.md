# AI 工具调用实现原理

> 以「查询价格大于 $100 的商品并导出 XLSX」为例，讲解 NocoBase AI 工具调用机制。

---

## 目录

1. [整体架构](#1-整体架构)
2. [LLM 如何调用工具](#2-llm-如何调用工具)
3. [工具的写法](#3-工具的写法)
4. [完整示例：查询并导出](#4-完整示例查询并导出)
5. [执行流程全链路](#5-执行流程全链路)

---

## 1. 整体架构

```
┌─────────────────────────────────────────────────────────┐
│                    用户 (User)                            │
│  "查询价格大于100的商品并导出"                              │
└──────────────────────┬──────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────┐
│                  AI 对话界面 (Chat UI)                    │
│                 @nocobase/plugin-ai                      │
└──────────────────────┬──────────────────────────────────┘
                       │ 发送消息 + 可用工具列表
                       ▼
┌─────────────────────────────────────────────────────────┐
│              LLM (大语言模型, 如 GPT-4 / DeepSeek)        │
│                                                          │
│  1. 看到用户问题："查询价格大于100的商品并导出"              │
│  2. 看到工具列表：[queryProducts, exportProducts]         │
│  3. 推理：要分两步走——先查数据，再导出                     │
│  4. 输出 tool_call：                                      │
│     → { tool: "queryProducts", args: {priceMin: 100} }   │
└──────────────────────┬──────────────────────────────────┘
                       │ LLM 返回 tool_call
                       ▼
┌─────────────────────────────────────────────────────────┐
│              ToolManager (工具调度器)                     │
│              @nocobase/plugin-ai                          │
│                                                          │
│  1. 解析 tool_call，找到注册的工具 queryProducts           │
│  2. 校验参数是否符合 schema                                │
│  3. 执行 invoke(ctx, {priceMin: 100})                    │
│  4. 把结果送回给 LLM                                      │
└──────────────────────┬──────────────────────────────────┘
                       │ invoke 执行结果
                       ▼
┌─────────────────────────────────────────────────────────┐
│               LLM 再次推理                                │
│                                                          │
│  看到结果：返回了 35 条商品数据                              │
│  推理：数据够了，现在调用 exportProducts 导出              │
│  输出 tool_call：                                         │
│     → { tool: "exportProducts", args: {priceMin: 100} }  │
└──────────────────────┬──────────────────────────────────┘
                       │ 再次交给 ToolManager
                       ▼
┌─────────────────────────────────────────────────────────┐
│              ToolManager 执行 exportProducts              │
│                                                          │
│  生成 XLSX 文件 → 返回下载 URL                             │
└──────────────────────┬──────────────────────────────────┘
                       │ 导出结果
                       ▼
┌─────────────────────────────────────────────────────────┐
│    LLM 组织最终回复                                      │
│    "已查到 35 个价格大于 $100 的商品，                       │
│     已为您生成 Excel 文件，点击链接下载"                    │
└─────────────────────────────────────────────────────────┘
```

### 核心角色

| 角色 | 组件 | 职责 |
|---|---|---|
| **LLM** | GPT-4 / DeepSeek 等 | 理解自然语言，自主决定调哪个工具、传什么参数 |
| **ToolManager** | `@nocobase/plugin-ai` 内置 | 注册工具、校验参数、调度执行 |
| **Tool (工具)** | 开发者编写 | 定义 `schema` + `invoke`，实际干活 |

---

## 2. LLM 如何调用工具

### 2.1 工具对 LLM 来说是什么

LLM 本身不能直接操作数据库、生成文件。工具是 LLM 的"手脚"——LLM 通过 **Function Calling**（函数调用）机制来使用它们。

LLM 看到的不是一个 JavaScript 函数，而是一个 **JSON Schema 描述**：

```json
{
  "name": "queryProducts",
  "description": "按价格等条件查询 Amazon 商品",
  "parameters": {
    "type": "object",
    "properties": {
      "priceMin": {
        "type": "number",
        "description": "最低价格过滤"
      },
      "keyword": {
        "type": "string",
        "description": "商品标题或 ASIN 搜索关键词"
      }
    }
  }
}
```

LLM 的训练数据使其**天生理解 JSON Schema**。当它看到用户的自然语言请求时，会进行以下推理：

```
用户说："查询价格大于100的商品"

LLM 思考：
  1. 用户想查商品 → 工具 queryProducts 符合
  2. "价格大于100" → 参数 priceMin = 100
  3. 我需要输出一个 tool_call：{ name: "queryProducts", arguments: '{"priceMin":100}' }
```

### 2.2 Function Calling 的标准流程

```
Step 1: 发送请求给 LLM
──────────────────────────────────────────────────
POST https://api.openai.com/v1/chat/completions
{
  "model": "gpt-4",
  "messages": [
    {"role": "user", "content": "查询价格大于100的商品并导出"}
  ],
  "tools": [  ← 可用工具列表
    {
      "type": "function",
      "function": {
        "name": "queryProducts",
        "description": "按价格等条件查询 Amazon 商品",
        "parameters": { ... }
      }
    },
    {
      "type": "function",
      "function": {
        "name": "exportProducts",
        "description": "将商品数据导出为 Excel 文件",
        "parameters": { ... }
      }
    }
  ]
}

Step 2: LLM 返回 tool_call
──────────────────────────────────────────────────
{
  "choices": [{
    "finish_reason": "tool_calls",
    "message": {
      "content": null,
      "role": "assistant",
      "tool_calls": [
        {
          "id": "call_xxx",
          "type": "function",
          "function": {
            "name": "queryProducts",
            "arguments": "{\"priceMin\":100}"
          }
        }
      ]
    }
  }]
}

finish_reason = "tool_calls"  ← 关键标志：LLM 决定调工具，不是直接回复

Step 3: 系统执行工具
──────────────────────────────────────────────────
queryProducts.invoke(ctx, { priceMin: 100 })
→ 返回 { status: "success", content: "[{asin: '...', title: '...', price: 150}, ...]" }

Step 4: 把执行结果回传给 LLM
──────────────────────────────────────────────────
{
  "messages": [
    {"role": "user", "content": "查询价格大于100的商品并导出"},
    {"role": "assistant", "content": null, "tool_calls": [...]},  ← 上轮 LLM 输出
    {
      "role": "tool",
      "tool_call_id": "call_xxx",
      "content": "[{asin: '...', title: '...', price: 150}]"
    }
  ],
  "tools": [...]  ← 仍带上可用工具，LLM 可能继续调用
}

Step 5: LLM 再次推理，可能继续调工具或最终回复
──────────────────────────────────────────────────
LLM 看到查询结果后：
  "数据拿到了，现在调用 exportProducts 来生成 Excel"
→ 再次输出 tool_call：{ name: "exportProducts", arguments: '{"priceMin":100}' }

或者 LLM 觉得信息够了，直接回复：
  "已查到 35 个价格大于 $100 的商品"
→ finish_reason: "stop"

实际上 LLM 会在一次完整流程后决定是否还需要调工具。
这个循环会一直持续，直到 LLM 输出 finish_reason="stop" 或达到最大轮次限制。
```

### 2.3 LLM 如何"知道"选哪个工具

LLM 的决策基于两个信息：

| 信息 | 来源 | 作用 |
|---|---|---|
| **工具名称 + description** | 开发者编写 | LLM 理解"这个工具是干什么的" |
| **参数 schema + describe** | 开发者编写 | LLM 理解"需要什么参数，每个参数意义" |

LLM 的推理过程（示意）：

```
可用工具：
1. queryProducts — "按价格等条件查询商品" → 适合"查询价格>100"
2. exportProducts — "导出为 Excel" → 适合"导出"
3. sendEmail — "发送邮件" → 不相关

用户说：查询价格大于100的商品并导出

LLM 推理：
  ① "查询" → queryProducts 匹配
  ② "导出" → exportProducts 匹配
  ③ "价格大于100" → priceMin = 100
  ④ 顺序：先查才能导出 → 先调 queryProducts，再调 exportProducts
  ⑤ 当前步：输出 queryProducts 的 tool_call
```

### 2.4 多步调用（Chain of Tool Calls）

一次请求可能触发**多个工具连续调用**，LLM 会逐步推理：

```
Round 1: 用户 → LLM
         LLM → tool_call(queryProducts, {priceMin: 100})

Round 2: ToolManager → 执行 queryProducts → 返回结果给 LLM
         LLM → tool_call(exportProducts, {priceMin: 100, format: "xlsx"})

Round 3: ToolManager → 执行 exportProducts → 返回下载 URL 给 LLM
         LLM → 最终回复用户
```

这就是"查询价格大于100的商品并导出"在 LLM 视角下的完整流程。

---

## 3. 工具的写法

### 3.1 工具定义三要素

每个工具必需三个部分：

| 要素 | 含义 | 谁在用 |
|---|---|---|
| `name` + `description` | **告诉 LLM 工具能干什么** | LLM 决定是否调用 |
| `schema` (Zod) | **定义参数结构** | LLM 生成参数 JSON；ToolManager 校验 |
| `invoke` | **实际执行代码** | ToolManager 调用，干活 |

### 3.2 注册工具

在 ERP 插件的 `load()` 方法中注册：

```typescript
// packages/plugins/@erp/plugin-cross-border-erp/src/server/plugin.ts

import { z } from 'zod';

async load() {
  // ... 现有代码 ...

  // 获取 AI 插件的 ToolManager
  const aiPlugin = this.app.pm.get('@nocobase/plugin-ai') as any;
  if (!aiPlugin) {
    // AI 插件未启用，跳过工具注册
    return;
  }
  const tm = aiPlugin.ai.toolsManager;

  // (1) 先注册工具组
  tm.registerToolGroup({
    groupName: 'erp',
    title: 'ERP 工具',
    description: 'Amazon 商品管理相关工具',
  });

  // (2) 再注册具体工具
  tm.registerTools({
    groupName: 'erp',  // ← 前面注册的组名
    tool: {
      name: 'queryProducts',
      title: '查询商品',
      description: '按价格范围、品牌、关键词等条件查询 Amazon 商品列表',
      schema: z.object({ ... }),  // ← 参数定义
      invoke: async (ctx, args) => { ... },  // ← 执行逻辑
    },
  });
}
```

### 3.3 schema 参数的详细写法

`schema` 使用 Zod 库定义，每个字段都需要加 `.describe()` 来给 LLM 提示：

```typescript
schema: z.object({
  // 必填参数（不加 .optional() 就是必填）
  queryType: z.enum(['products', 'variants'])
    .describe('查询类型，商品或变体'),

  // 可选参数（加 .optional()）
  priceMin: z.number()
    .optional()
    .describe('最低价格过滤，例如 100 表示大于 $100'),

  priceMax: z.number()
    .optional()
    .describe('最高价格过滤，例如 500 表示小于 $500'),

  brand: z.string()
    .optional()
    .describe('品牌名称，支持模糊匹配'),

  keyword: z.string()
    .optional()
    .describe('搜索关键词，匹配商品标题和 ASIN'),

  limit: z.number()
    .optional()
    .default(50)
    .describe('返回记录数上限，最多 100'),
})
```

**为什么 `.describe()` 如此重要？**

LLM 看到上面的 schema 会转成：

```json
{
  "type": "object",
  "properties": {
    "priceMin": {
      "type": "number",
      "description": "最低价格过滤，例如 100 表示大于 $100"
    },
    "keyword": {
      "type": "string",
      "description": "搜索关键词，匹配商品标题和 ASIN"
    }
  }
}
```

`.describe()` 里的文字直接影响 LLM 是否能正确理解参数含义。

### 3.4 invoke 的写法

`invoke` 是实际干活的地方，接收两个参数：

| 参数 | 类型 | 说明 |
|---|---|---|
| `ctx` | Koa Context | 可访问 `ctx.db`、`ctx.state.currentUser` 等 |
| `args` | object | LLM 根据 schema 生成的参数，已经过 Zod 校验 |

返回值必须是固定的格式：

```typescript
// 成功
{ status: 'success', content: '...' }

// 失败
{ status: 'error', content: '错误信息' }
```

`content` 必须是字符串（LLM 只接受字符串），所以复杂数据要 `JSON.stringify`。

```typescript
invoke: async (ctx, args) => {
  try {
    const repo = ctx.db.getRepository('amazon_products');
    const filter: any = {};

    if (args.priceMin) {
      filter.standard_price = { $gte: args.priceMin };
    }
    if (args.priceMax) {
      filter.standard_price = { ...filter.standard_price, $lte: args.priceMax };
    }

    const rows = await repo.find({
      filter,
      limit: Math.min(args.limit || 50, 100),
      sort: '-standard_price',
    });

    // 把数据精简一下再返回，避免超出 LLM 上下文限制
    const summary = rows.map(r => ({
      asin: r.asin,
      title: r.title?.slice(0, 60),
      price: r.standard_price,
      brand: r.brand,
    }));

    return {
      status: 'success',
      content: JSON.stringify({
        total: rows.length,
        records: summary,
      }),
    };
  } catch (err) {
    return {
      status: 'error',
      content: `查询失败: ${err.message}`,
    };
  }
};
```

### 3.5 完整工具注册示例

```typescript
import { z } from 'zod';

// ======== 工具 1: queryProducts ========
tm.registerTools({
  groupName: 'erp',
  tool: {
    name: 'queryProducts',
    title: '查询商品',
    description: '按条件查询 Amazon 商品，支持价格、品牌、关键词等过滤',
    schema: z.object({
      priceMin: z.number().optional().describe('最低价格'),
      priceMax: z.number().optional().describe('最高价格'),
      brand: z.string().optional().describe('品牌名称'),
      keyword: z.string().optional().describe('搜索关键词，匹配标题和ASIN'),
      limit: z.number().optional().default(50).describe('最多返回条数'),
    }),
    invoke: async (ctx, args) => {
      const repo = ctx.db.getRepository('amazon_products');
      const filter: any = {};
      if (args.priceMin) filter.standard_price = { $gte: args.priceMin };
      if (args.priceMax) filter.standard_price = { ...filter.standard_price, $lte: args.priceMax };
      if (args.brand) filter.brand = { $includes: args.brand };
      if (args.keyword) {
        filter.$or = [
          { title: { $includes: args.keyword } },
          { asin: { $includes: args.keyword } },
        ];
      }
      const rows = await repo.find({ filter, limit: Math.min(args.limit || 50, 100) });
      const records = rows.map(r => ({
        asin: r.asin, title: r.title, price: r.standard_price,
        brand: r.brand, stock: r.quantity,
      }));
      return { status: 'success', content: JSON.stringify({ total: rows.length, records }) };
    },
  },
});

// ======== 工具 2: exportProducts ========
tm.registerTools({
  groupName: 'erp',
  tool: {
    name: 'exportProducts',
    title: '导出商品 Excel',
    description: '将符合条件的商品导出为 XLSX 文件',
    schema: z.object({
      priceMin: z.number().optional().describe('最低价格'),
      priceMax: z.number().optional().describe('最高价格'),
      brand: z.string().optional().describe('品牌名称'),
    }),
    invoke: async (ctx, args) => {
      // (1) 查询数据（同 queryProducts）
      const repo = ctx.db.getRepository('amazon_products');
      const filter: any = {};
      if (args.priceMin) filter.standard_price = { $gte: args.priceMin };
      if (args.priceMax) filter.standard_price = { ...filter.standard_price, $lte: args.priceMax };
      const rows = await repo.find({ filter, limit: 10000 });

      // (2) 生成 XLSX 文件
      const XLSX = require('xlsx');
      const wb = XLSX.utils.book_new();
      const data = rows.map(r => ({
        ASIN: r.asin, 标题: r.title, 价格: r.standard_price,
        品牌: r.brand, 库存: r.quantity, 状态: r.status,
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      XLSX.utils.book_append_sheet(wb, ws, '商品');
      const filename = `products_export_${Date.now()}.xlsx`;
      const filepath = path.resolve(__dirname, '../../storage/uploads', filename);
      XLSX.writeFile(wb, filepath);

      // (3) 返回下载 URL
      const downloadUrl = `/api/erp-cross-border-erp/download/${filename}`;
      return { status: 'success', content: `导出完成，共 ${rows.length} 条记录。下载地址: ${downloadUrl}` };
    },
  },
});
```

---

## 4. 完整示例：查询并导出

### 场景

用户说：**"查询价格大于100的商品并导出"**

### 执行过程

```
┌──────────────────────────────────────────────────────────────────┐
│ Round 1                                                          │
│                                                                  │
│ LLM 收到：用户说"查询价格大于100的商品并导出"                      │
│          可用工具：[queryProducts, exportProducts]                │
│                                                                  │
│ LLM 推理："查询"→queryProducts，参数priceMin=100                  │
│                                                                  │
│ LLM 输出 tool_call:                                              │
│   { name: "queryProducts", arguments: '{"priceMin":100}' }       │
│   finish_reason: "tool_calls"                                    │
├──────────────────────────────────────────────────────────────────┤
│ ToolManager 执行 queryProducts({ priceMin: 100 })                 │
│                                                                  │
│  → 查 SELECT * FROM amazon_products WHERE standard_price >= 100   │
│  → 返回 35 条记录                                                │
├──────────────────────────────────────────────────────────────────┤
│ Round 2                                                          │
│                                                                  │
│ LLM 收到：queryProducts 返回了 35 条商品记录                       │
│                                                                  │
│ LLM 推理："数据拿到了，用户还要导出，现在调用 exportProducts"      │
│                                                                  │
│ LLM 输出 tool_call:                                              │
│   { name: "exportProducts", arguments: '{"priceMin":100}' }      │
│   finish_reason: "tool_calls"                                    │
├──────────────────────────────────────────────────────────────────┤
│ ToolManager 执行 exportProducts({ priceMin: 100 })                │
│                                                                  │
│  → 查数据库 → 生成 XLSX → 返回下载 URL                            │
├──────────────────────────────────────────────────────────────────┤
│ Round 3                                                          │
│                                                                  │
│ LLM 收到：exportProducts 返回了下载链接                            │
│                                                                  │
│ LLM 推理："全部完成了，现在回复用户"                               │
│                                                                  │
│ LLM 输出最终回复：                                                │
│   "已查到 35 个价格大于 $100 的商品，Excel 文件已生成，             │
│    点击下载：[链接]"                                              │
│   finish_reason: "stop"  ← 停止                                  │
└──────────────────────────────────────────────────────────────────┘
```

### 用户最终看到的

```
AI: 已查到 35 个价格大于 $100 的商品，以下是部分结果：

    ASIN         | 标题                    | 价格   | 品牌
    B0XXXXXXXXX  | Product A               | $159   | BrandX
    B0XXXXXXXXX  | Product B               | $200   | BrandY
    ...(共 35 条)

    Excel 文件已生成，点击下载：📎 products_export_1712345678.xlsx
```

---

## 5. 执行流程全链路

### 时序图

```
用户                AI Chat UI           NocoBase Server         LLM API              ToolManager           Database
 │                    │                       │                    │                    │                    │
 │  输入："查询>100"  │                       │                    │                    │                    │
 │──────────────────►│                       │                    │                    │                    │
 │                    │  POST /api/ai/chat    │                    │                    │                    │
 │                    │──────────────────────►│                    │                    │                    │
 │                    │                       │  tools + messages  │                    │                    │
 │                    │                       │───────────────────►│                    │                    │
 │                    │                       │                    │  tool_call返回      │                    │
 │                    │                       │◄───────────────────│                    │                    │
 │                    │                       │                    │                    │                    │
 │                    │                       │ 解析 tool_call     │                    │                    │
 │                    │                       │──────────────────────────────────────►│                    │
 │                    │                       │                    │                    │                    │
 │                    │                       │                    │         invoke(queryProducts)          │
 │                    │                       │                    │                    │──────────────────►│
 │                    │                       │                    │                    │◄──────────────────│
 │                    │                       │                    │                    │  返回 35 条记录    │
 │                    │                       │                    │                    │                    │
 │                    │                       │  工具结果          │                    │                    │
 │                    │                       │───────────────────►│                    │                    │
 │                    │                       │                    │  又一轮 tool_call  │                    │
 │                    │                       │◄───────────────────│                    │                    │
 │                    │                       │                    │                    │                    │
 │                    │                       │ 解析 tool_call     │                    │                    │
 │                    │                       │──────────────────────────────────────►│                    │
 │                    │                       │                    │                    │                    │
 │                    │                       │                    │         invoke(exportProducts)         │
 │                    │                       │                    │                    │──────────────────►│
 │                    │                       │                    │                    │◄──────────────────│
 │                    │                       │                    │                    │  返回下载链接      │
 │                    │                       │                    │                    │                    │
 │                    │                       │  工具结果          │                    │                    │
 │                    │                       │───────────────────►│                    │                    │
 │                    │                       │                    │  最终回复          │                    │
 │                    │                       │◄───────────────────│                    │                    │
 │                    │                       │                    │                    │                    │
 │                    │◄──────────────────────│                    │                    │                    │
 │                    │                       │                    │                    │                    │
 │◄───────────────────│                       │                    │                    │                    │
 │  看到 AI 回答 + 下载链接                    │                    │                    │                    │
```

### 关键总结

| 问题 | 答案 |
|---|---|
| LLM 怎么知道用哪个工具？ | 根据工具的 `name` + `description` 文本匹配用户意图 |
| LLM 怎么知道传什么参数？ | 根据 schema 的 `type` + `description` 从用户话中提取 |
| 为什么能连续调用多个工具？ | LLM 每次返回 `finish_reason: "tool_calls"`，系统执行后把结果喂回，LLM 再决定下一步 |
| 工具返回值去哪里了？ | 回传给 LLM，LLM 用它组织最终的自然语言回答，不直接显示给用户 |
| invoke 里能做什么？ | 任何 Node.js 能做的事：查 DB、生成文件、调外部 API、发邮件…… |
| 权限怎么控制？ | invoke 可获取 `ctx.state.currentUser` 做判断，或调用现有的权限服务 |
