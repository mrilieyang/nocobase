/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import React from 'react';
import { connect, mapReadPretty } from '@formily/react';
import { Image, Empty } from 'antd';

export const ImageUrl = connect(
  (props: any) => {
    const { value, width = 80, height = 80 } = props;
    if (!value) return <Empty description="无图片" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
    return (
      <Image
        src={value}
        width={width}
        height={height}
        style={{ objectFit: 'cover', borderRadius: 4 }}
        fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
      />
    );
  },
  mapReadPretty((props: any) => {
    const { value, width = 80, height = 80 } = props;
    if (!value) return <Empty description="" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ width, height }} />;
    return (
      <Image
        src={value}
        width={width}
        height={height}
        style={{ objectFit: 'cover', borderRadius: 4 }}
        fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
      />
    );
  }),
);

export default ImageUrl;
