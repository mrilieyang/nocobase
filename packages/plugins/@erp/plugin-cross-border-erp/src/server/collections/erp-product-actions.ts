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
  name: 'erp_product_actions',
  title: '{{t("Product Action Permissions")}}',
  createdBy: true,
  updatedBy: true,
  logging: true,
  fields: [
    {
      name: 'id',
      type: 'bigInt',
      autoIncrement: true,
      primaryKey: true,
      allowNull: false,
    },
    {
      interface: 'integer',
      type: 'integer',
      name: 'userId',
      title: '{{t("User ID")}}',
      uiSchema: {
        type: 'number',
        title: '{{t("User ID")}}',
        'x-component': 'InputNumber',
      },
    },
    {
      interface: 'input',
      type: 'string',
      name: 'username',
      title: '{{t("Username")}}',
      uiSchema: {
        type: 'string',
        title: '{{t("Username")}}',
        'x-component': 'Input',
      },
    },
    {
      interface: 'boolean',
      type: 'boolean',
      name: 'canEdit',
      title: '{{t("Can Edit")}}',
      defaultValue: false,
      uiSchema: {
        type: 'boolean',
        title: '{{t("Can Edit")}}',
        'x-component': 'Checkbox',
      },
    },
    {
      interface: 'boolean',
      type: 'boolean',
      name: 'canDelete',
      title: '{{t("Can Delete")}}',
      defaultValue: false,
      uiSchema: {
        type: 'boolean',
        title: '{{t("Can Delete")}}',
        'x-component': 'Checkbox',
      },
    },
    {
      interface: 'boolean',
      type: 'boolean',
      name: 'canImport',
      title: '{{t("Can Import JSONL")}}',
      defaultValue: false,
      uiSchema: {
        type: 'boolean',
        title: '{{t("Can Import JSONL")}}',
        'x-component': 'Checkbox',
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
