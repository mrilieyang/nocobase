/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import { css } from '@emotion/css';
import { ISchema, useForm } from '@formily/react';
import { SchemaComponent, useAPIClient } from '@nocobase/client';
import { useAuthTranslation } from '../locale';
import React from 'react';
import { message } from 'antd';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuthenticator } from '../authenticator';

const formItemCss = css`
  .ant-btn-primary {
    height: 40px;
    font-size: 14px;
    border-radius: 6px;
    background: linear-gradient(135deg, #333, #555);
    border: none;
    color: #fff;
    font-weight: 500;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
    &:hover {
      background: linear-gradient(135deg, #222, #444) !important;
      color: #fff !important;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25) !important;
    }
    &:active {
      background: linear-gradient(135deg, #111, #333) !important;
    }
  }
  .ant-input {
    border-radius: 6px;
    padding: 6px 11px;
    border-color: #e0e0e0;
    &:hover {
      border-color: #888;
    }
    &:focus {
      border-color: #555;
      box-shadow: 0 0 0 3px rgba(0, 0, 0, 0.08);
    }
  }
  .ant-form-item {
    margin-bottom: 18px;
  }
  .ant-form-item-label label {
    font-size: 13px;
    font-weight: 500;
    color: #333;
  }
  a {
    color: #555;
    font-size: 13px;
    &:hover {
      color: #111;
    }
  }
`;

const getForgotPasswordForm = (): ISchema => ({
  type: 'object',
  name: 'forgotPasswordForm',
  'x-component': 'FormV2',
  'x-component-props': {
    className: formItemCss,
  },
  properties: {
    email: {
      type: 'string',
      'x-component': 'Input',
      title: '{{t("Reset password")}}',
      required: true,
      'x-validator': `{{(value) => {
        if (!value) {
          return '';
        }
        if (!/^[\\w-]+(\\.[\\w-]+)*@[\\w-]+(\\.[\\w-]+)+$/.test(value)) {
          return t("Please enter a valid email");
        }
      }}}`,
      'x-decorator': 'FormItem',
      'x-component-props': { placeholder: '{{t("Please enter your email")}}', style: {} },
    },
    actions: {
      type: 'void',
      'x-component': 'div',
      properties: {
        submit: {
          title: '{{t("Send reset email")}}',
          type: 'void',
          'x-component': 'Action',
          'x-component-props': {
            htmlType: 'submit',
            block: true,
            type: 'primary',
            useAction: () => {
              const form = useForm();
              const api = useAPIClient();
              const { t } = useAuthTranslation();
              const [loading, setLoading] = React.useState(false);
              return {
                async run() {
                  await form.submit();
                  setLoading(true);
                  try {
                    await api.auth.lostPassword(form.values);
                  } finally {
                    setLoading(false);
                  }
                  message.success(t('Reset email sent successfully'));
                  form.reset();
                },
                loading,
              };
            },
          },
        },
      },
    },
    signUp: {
      type: 'void',
      'x-component': 'Link',
      'x-component-props': {
        to: '/signin',
      },
      'x-content': '{{t("Back to login")}}',
    },
  },
});

export const ForgotPasswordPage = () => {
  const { t } = useAuthTranslation();
  const [searchParams] = useSearchParams();
  const name = searchParams.get('name');
  const authenticator = useAuthenticator(name);

  if (!authenticator?.options?.enableResetPassword) {
    return <Navigate to="/not-found" replace={true} />;
  }

  return <SchemaComponent schema={getForgotPasswordForm()} scope={{ t }} />;
};
