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
  name: 'suppliers',
  dataCategory: 'business',
  title: '{{t("Suppliers")}}',
  titleField: 'name',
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
      uiSchema: { type: 'number', title: '{{t("ID")}}', 'x-component': 'InputNumber', 'x-read-pretty': true },
      interface: 'integer',
    },
    {
      interface: 'sequence',
      type: 'string',
      name: 'code',
      unique: true,
      patterns: [
        {
          type: 'string',
          options: { value: 'SUP-' },
        },
        {
          type: 'integer',
          options: { digits: 4, start: 1, cycle: 'no' },
        },
      ],
      uiSchema: {
        type: 'string',
        title: '{{t("Supplier Code")}}',
        'x-component': 'Input',
        'x-read-pretty': true,
      },
    },
    {
      interface: 'input',
      type: 'string',
      name: 'name',
      uiSchema: {
        type: 'string',
        title: '{{t("Supplier Name")}}',
        'x-component': 'Input',
        required: true,
      },
    },
    {
      interface: 'input',
      type: 'string',
      name: 'contact_person',
      uiSchema: {
        type: 'string',
        title: '{{t("Contact Person")}}',
        'x-component': 'Input',
      },
    },
    {
      interface: 'phone',
      type: 'string',
      name: 'contact_phone',
      uiSchema: {
        type: 'string',
        title: '{{t("Contact Phone")}}',
        'x-component': 'Input',
      },
    },
    {
      interface: 'email',
      type: 'string',
      name: 'contact_email',
      uiSchema: {
        type: 'string',
        title: '{{t("Contact Email")}}',
        'x-component': 'Input',
        'x-validator': 'email',
      },
    },
    {
      interface: 'textarea',
      type: 'text',
      name: 'address',
      uiSchema: {
        type: 'string',
        title: '{{t("Address")}}',
        'x-component': 'Input.TextArea',
      },
    },
    {
      interface: 'input',
      type: 'string',
      name: 'payment_terms',
      uiSchema: {
        type: 'string',
        title: '{{t("Payment Terms")}}',
        'x-component': 'Input',
      },
    },
    {
      interface: 'select',
      type: 'string',
      name: 'currency',
      uiSchema: {
        type: 'string',
        title: '{{t("Settlement Currency")}}',
        'x-component': 'Select',
        enum: [
          { value: 'USD', label: 'USD' },
          { value: 'EUR', label: 'EUR' },
          { value: 'GBP', label: 'GBP' },
          { value: 'CNY', label: 'CNY' },
          { value: 'JPY', label: 'JPY' },
        ],
      },
    },
    {
      interface: 'radioGroup',
      type: 'string',
      name: 'status',
      uiSchema: {
        type: 'string',
        title: '{{t("Status")}}',
        'x-component': 'Radio.Group',
        enum: [
          { value: 'active', label: '{{t("Active")}}', color: 'green' },
          { value: 'suspended', label: '{{t("Suspended")}}', color: 'orange' },
          { value: 'blacklisted', label: '{{t("Blacklisted")}}', color: 'red' },
        ],
        default: 'active',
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
