/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import { defineCollection } from '@nocobase/database';

export default defineCollection({
  origin: '@erp/plugin-cross-border-erp',
  dumpRules: {
    group: 'erp',
  },
  name: 'product_categories',
  dataCategory: 'business',
  title: '{{t("Product Categories")}}',
  titleField: 'name',
  tree: 'adjacency-list',
  sortable: 'sort',
  logging: true,
  fields: [
    {
      name: 'id',
      type: 'bigInt',
      autoIncrement: true,
      primaryKey: true,
      allowNull: false,
      uiSchema: { type: 'number', title: '{{t("ID")}}', 'x-component': 'InputNumber', 'x-read-pretty': true },
      interface: 'integer',
    },
    {
      interface: 'input',
      type: 'string',
      name: 'name',
      uiSchema: {
        type: 'string',
        title: '{{t("Category Name")}}',
        'x-component': 'Input',
        required: true,
      },
    },
    {
      interface: 'm2o',
      type: 'belongsTo',
      name: 'parent',
      target: 'product_categories',
      foreignKey: 'parent_id',
      treeParent: true,
      uiSchema: {
        type: 'string',
        title: '{{t("Parent Category")}}',
        'x-component': 'Select',
      },
    },
    {
      interface: 'o2m',
      type: 'hasMany',
      name: 'children',
      target: 'product_categories',
      foreignKey: 'parent_id',
      treeChildren: true,
      uiSchema: {
        type: 'array',
        title: '{{t("Children")}}',
        'x-component': 'RecordPicker',
      },
    },
    {
      interface: 'sort',
      type: 'sort',
      name: 'sort',
      uiSchema: {
        type: 'number',
        title: '{{t("Sort")}}',
        'x-component': 'InputNumber',
      },
    },
    {
      interface: 'createdAt',
      type: 'date',
      name: 'created_at',
      field: 'created_at',
      uiSchema: {
        type: 'datetime',
        title: '{{t("Created At")}}',
        'x-component': 'DatePicker',
        'x-read-pretty': true,
      },
    },
    {
      interface: 'updatedAt',
      type: 'date',
      name: 'updated_at',
      field: 'updated_at',
      uiSchema: {
        type: 'datetime',
        title: '{{t("Updated At")}}',
        'x-component': 'DatePicker',
        'x-read-pretty': true,
      },
    },
  ],
});
