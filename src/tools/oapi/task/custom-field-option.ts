/**
 * Copyright (c) 2026 ByteDance Ltd. and/or its affiliates
 * SPDX-License-Identifier: MIT
 *
 * feishu_task_custom_field_option tool -- Manage options for enum-type custom fields.
 *
 * Actions: create, patch
 *
 * Uses the Feishu Task v2 API:
 *   - create: POST  /open-apis/task/v2/custom_fields/:custom_field_guid/options
 *   - patch:  PATCH /open-apis/task/v2/custom_fields/:custom_field_guid/options/:option_guid
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

import type { OpenClawPluginApi } from 'openclaw/plugin-sdk';
import { Type } from '@sinclair/typebox';
import {
  json,
  createToolContext,
  assertLarkOk,
  handleInvokeErrorWithAutoAuth,
  registerTool,
} from '../helpers';

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

const FeishuTaskCustomFieldOptionSchema = Type.Union([
  // CREATE
  Type.Object({
    action: Type.Literal('create'),
    custom_field_guid: Type.String({ description: '自定义字段 GUID（必须是枚举类型的字段）' }),
    name: Type.String({ description: '选项名称' }),
    color: Type.Optional(Type.Number({ description: '颜色索引（0-54）' })),
    insert_before: Type.Optional(Type.String({ description: '插入到此选项之前的 GUID（排序）' }),),
  }),

  // PATCH
  Type.Object({
    action: Type.Literal('patch'),
    custom_field_guid: Type.String({ description: '自定义字段 GUID' }),
    option_guid: Type.String({ description: '选项 GUID' }),
    name: Type.Optional(Type.String({ description: '新选项名称' })),
    color: Type.Optional(Type.Number({ description: '新颜色索引（0-54）' })),
    insert_before: Type.Optional(Type.String({ description: '插入到此选项之前的 GUID（调整排序）' })),
    is_hidden: Type.Optional(Type.Boolean({ description: '是否隐藏此选项' })),
  }),
]);

// ---------------------------------------------------------------------------
// Params type
// ---------------------------------------------------------------------------

type FeishuTaskCustomFieldOptionParams =
  | {
      action: 'create';
      custom_field_guid: string;
      name: string;
      color?: number;
      insert_before?: string;
    }
  | {
      action: 'patch';
      custom_field_guid: string;
      option_guid: string;
      name?: string;
      color?: number;
      insert_before?: string;
      is_hidden?: boolean;
    };

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

export function registerFeishuTaskCustomFieldOptionTool(api: OpenClawPluginApi) {
  if (!api.config) return;
  const cfg = api.config;

  const { toolClient, log } = createToolContext(api, 'feishu_task_custom_field_option');

  registerTool(
    api,
    {
      name: 'feishu_task_custom_field_option',
      label: 'Feishu Task Custom Field Options',
      description:
        '【以用户身份】飞书任务自定义字段选项管理工具（仅适用于枚举类型字段）。Actions: create（创建选项）, patch（更新选项名称/颜色/排序/隐藏状态）。',
      parameters: FeishuTaskCustomFieldOptionSchema,
      async execute(_toolCallId: string, params: unknown) {
        const p = params as FeishuTaskCustomFieldOptionParams;

        try {
          const client = toolClient();

          switch (p.action) {
            // -----------------------------------------------------------------
            // CREATE
            // -----------------------------------------------------------------
            case 'create': {
              log.info(`create: custom_field_guid=${p.custom_field_guid}, name=${p.name}`);

              const data: any = { name: p.name };
              if (p.color !== undefined) data.color = p.color;
              if (p.insert_before) data.insert_before = p.insert_before;

              const res: any = await client.invoke(
                'feishu_task_custom_field_option.create',
                (sdk, opts) =>
                  (sdk.task.v2.customFieldOption as any).create(
                    {
                      path: { custom_field_guid: p.custom_field_guid },
                      data,
                    },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              log.info(`create: created option ${res.data?.option?.guid}`);

              return json({ option: res.data?.option });
            }

            // -----------------------------------------------------------------
            // PATCH
            // -----------------------------------------------------------------
            case 'patch': {
              log.info(`patch: custom_field_guid=${p.custom_field_guid}, option_guid=${p.option_guid}`);

              const optionData: any = {};
              const updateFields: string[] = [];

              if (p.name !== undefined) { optionData.name = p.name; updateFields.push('name'); }
              if (p.color !== undefined) { optionData.color = p.color; updateFields.push('color'); }
              if (p.insert_before !== undefined) { optionData.insert_before = p.insert_before; updateFields.push('insert_before'); }
              if (p.is_hidden !== undefined) { optionData.is_hidden = p.is_hidden; updateFields.push('is_hidden'); }

              if (updateFields.length === 0) {
                return json({ error: 'No fields to update' });
              }

              const res: any = await client.invoke(
                'feishu_task_custom_field_option.patch',
                (sdk, opts) =>
                  (sdk.task.v2.customFieldOption as any).patch(
                    {
                      path: {
                        custom_field_guid: p.custom_field_guid,
                        option_guid: p.option_guid,
                      },
                      data: {
                        option: optionData,
                        update_fields: updateFields,
                      },
                    },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              log.info(`patch: updated option ${p.option_guid}`);

              return json({ option: res.data?.option });
            }
          }
        } catch (err) {
          return await handleInvokeErrorWithAutoAuth(err, cfg);
        }
      },
    },
    { name: 'feishu_task_custom_field_option' },
  );
}
