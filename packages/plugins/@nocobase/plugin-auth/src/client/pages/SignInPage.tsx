/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import { css } from '@emotion/css';
import { Link } from 'react-router-dom';
import { Space, Tabs } from 'antd';
import React, { createElement, useContext } from 'react';
import { useCurrentDocumentTitle, usePlugin, useViewport } from '@nocobase/client';
import AuthPlugin, { AuthOptions } from '..';
import { Authenticator, AuthenticatorsContext } from '../authenticator';
import { useAuthTranslation } from '../locale';
import { Schema } from '@formily/react';

export const useSignInForms = (): {
  [authType: string]: AuthOptions['components']['SignInForm'];
} => {
  const plugin = usePlugin(AuthPlugin);
  const authTypes = plugin.authTypes.getEntities();
  const signInForms = {};
  for (const [authType, options] of authTypes) {
    if (options.components?.SignInForm) {
      signInForms[authType] = options.components.SignInForm;
    }
  }
  return signInForms;
};

export const useSignInButtons = (authenticators = []) => {
  const plugin = usePlugin(AuthPlugin);
  const authTypes = plugin.authTypes.getEntities();
  const customs = {};
  for (const [authType, options] of authTypes) {
    if (options.components?.SignInButton) {
      customs[authType] = options.components.SignInButton;
    }
  }

  const types = Object.keys(customs);
  return authenticators
    .filter((authenticator) => types.includes(authenticator.authType))
    .map((authenticator, index) => React.createElement(customs[authenticator.authType], { key: index, authenticator }));
};

export const SignInPage = () => {
  const { t } = useAuthTranslation();
  useCurrentDocumentTitle('Signin');
  useViewport();
  const signInForms = useSignInForms();
  const authenticators = useContext(AuthenticatorsContext);
  const signInButtons = useSignInButtons(authenticators);

  if (!authenticators.length) {
    return <div style={{ color: '#ccc' }}>{t('No authentication methods available.')}</div>;
  }

  const tabs = authenticators
    .map((authenticator) => {
      const C = signInForms[authenticator.authType];
      if (!C) {
        return;
      }
      const defaultTabTitle = `${t('Sign-in')} (${Schema.compile(
        authenticator.authTypeTitle || authenticator.authType,
        { t },
      )})`;
      return {
        component: createElement<{
          authenticator: Authenticator;
        }>(C, { authenticator }),
        tabTitle: authenticator.title || defaultTabTitle,
        ...authenticator,
      };
    })
    .filter((i) => i);

  return (
    <Space
      direction="vertical"
      className={css`
        display: flex;
        .ant-btn-primary {
          height: 42px;
          font-size: 15px;
          border-radius: 8px;
          background: linear-gradient(135deg, #333, #555);
          border: none;
          color: #fff;
          font-weight: 500;
          letter-spacing: 0.5px;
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
        .ant-input,
        .ant-input-password {
          border-radius: 6px;
          padding: 7px 12px;
          border-color: #e0e0e0;
          transition: all 0.2s;
          &:hover {
            border-color: #888;
          }
          &:focus {
            border-color: #555;
            box-shadow: 0 0 0 3px rgba(0, 0, 0, 0.08);
          }
        }
        .ant-input-password .ant-input {
          border-radius: 0;
          &:focus {
            box-shadow: none;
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
        .ant-tabs-nav {
          margin-bottom: 22px;
        }
        .ant-tabs-nav::before {
          border-bottom-color: #f0f0f0;
        }
        .ant-tabs-tab {
          font-size: 14px;
        }
        .ant-tabs-tab-active {
          font-weight: 600;
        }
        .ant-tabs-ink-bar {
          background: #333;
        }
        a {
          color: #555;
          font-size: 13px;
          &:hover {
            color: #111;
          }
        }
      `}
    >
      {tabs.length > 1 ? (
        <Tabs items={tabs.map((tab) => ({ label: tab.tabTitle, key: tab.name, children: tab.component }))} />
      ) : tabs.length ? (
        <div>{tabs[0].component}</div>
      ) : (
        <></>
      )}
      <Space
        direction="vertical"
        className={css`
          display: flex;
        `}
      >
        {signInButtons}
      </Space>
      <div style={{ textAlign: 'center', marginTop: 4 }}>
        <Link to="/erp-forgot-password">忘记密码?</Link>
      </div>
      <div style={{ marginTop: 18, borderTop: '1px solid #f0f0f0', paddingTop: 18, textAlign: 'center' }}>
        <span style={{ fontSize: 12, color: '#999' }}>还没有账号? </span>
        <Link to={`/signup?name=${authenticators[0]?.name || 'basic'}`} style={{ fontWeight: 500 }}>
          立即注册
        </Link>
      </div>
    </Space>
  );
};
