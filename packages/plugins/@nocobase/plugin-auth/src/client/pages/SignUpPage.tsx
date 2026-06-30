/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import { css } from '@emotion/css';
import { useCurrentDocumentTitle, usePlugin, useViewport } from '@nocobase/client';
import React, { useContext, createContext, FunctionComponent, createElement } from 'react';
import { Navigate, useSearchParams, Link } from 'react-router-dom';
import AuthPlugin, { AuthOptions } from '..';
import { useAuthenticator } from '../authenticator';

export const SignupPageContext = createContext<{
  [authType: string]: {
    component: FunctionComponent<{
      name: string;
    }>;
  };
}>({});
SignupPageContext.displayName = 'SignupPageContext';

export const SignupPageProvider: React.FC<{
  authType: string;
  component: FunctionComponent<{
    name: string;
  }>;
}> = (props) => {
  const components = useContext(SignupPageContext);
  components[props.authType] = {
    component: props.component,
  };
  return <SignupPageContext.Provider value={components}>{props.children}</SignupPageContext.Provider>;
};

export const useSignUpForms = (): {
  [authType: string]: AuthOptions['components']['SignUpForm'];
} => {
  const plugin = usePlugin(AuthPlugin);
  const authTypes = plugin.authTypes.getEntities();
  const signUpForms = {};
  for (const [authType, options] of authTypes) {
    if (options.components?.SignUpForm) {
      signUpForms[authType] = options.components.SignUpForm;
    }
  }
  return signUpForms;
};

export const SignUpPage = () => {
  useViewport();
  useCurrentDocumentTitle('Signup');
  const signUpForms = useSignUpForms();
  const [searchParams] = useSearchParams();
  const name = searchParams.get('name');
  const authenticator = useAuthenticator(name);
  const { authType } = authenticator || {};
  if (!signUpForms[authType]) {
    return <Navigate to="/not-found" replace={true} />;
  }
  return (
    <div
      className={css`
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
        a {
          color: #555;
          font-size: 13px;
          &:hover {
            color: #111;
          }
        }
      `}
    >
      {createElement(signUpForms[authType], { authenticatorName: name })}
      <div style={{ textAlign: 'center', marginTop: 18, borderTop: '1px solid #f0f0f0', paddingTop: 18 }}>
        <span style={{ fontSize: 12, color: '#999' }}>已有账号? </span>
        <Link to="/signin" style={{ fontWeight: 500 }}>
          返回登录
        </Link>
      </div>
    </div>
  );
};
