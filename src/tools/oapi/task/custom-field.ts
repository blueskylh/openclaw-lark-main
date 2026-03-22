/**
 * Copyright (c) 2026 ByteDance Ltd. and/or its affiliates
 * SPDX-License-Identifier: MIT
 *
 * feishu_task_custom_field tool -- Manage Feishu task custom fields.
 *
 * Actions: create, get, patch, list, add, remove
 *
 * Uses the Feishu Task v2 API:
 *   - create: POST   /open-apis/task/v2/custom_fields
 *   - get:    GET    /open-apis/task/v2/custom_fields/:custom_field_guid
 *   - patch:  PATCH  /open-apis/task/v2/custom_fields/:custom_field_guid
 *   - list:   GET    /open-apis/task/v2/custom_fields
 *   - add:    POST   /open-apis/task/v2/custom_fields/:custom_field_guid/add
 *   - remove: POST   /open-apis/task/v2/custom_fields/:custom_field_guid/remove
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
  StringEnum,
} from '../helpers';
import type { PaginatedData } from '../sdk-types';

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

/** 自定义字段的数字字段配置 */
const NumberSettingSchema = Type.Object({
  format: Type.Optional(
    StringEnum(['normal', 'percentage', 'cny', 'usd', 'custom'], {
      description: '数字格式（normal=普通, percentage=百分比, cny=人民币, usd=美元, custom=自定义）',
    }),
  ),
  custom_symbol: Type.Optional(Type.String({ description: '自定义单位符号（format=custom 时使用）' })),
  custom_symbol_position: Type.Optional(
    StringEnum(['left', 'right'], { description: '自定义单位位置（left=左, right=右）' }),
  ),
  separator: Type.Optional(
    StringEnum(['none', 'thousand'], { description: '千分位分隔符（none=无, thousand=有）' }),
  ),
  decimal_count: Type.Optional(Type.Number({ description: '小数位数（0-6）' })),
});

/** 枚举字段选项配置 */
const EnumOptionSchema = Type.Object({
  guid: Type.Optional(Type.String({ description: '选项 GUID（编辑已有选项时需要）' })),
  name: Type.String({ description: '选项名称' }),
  color: Type.Optional(Type.Number({ description: '颜色索引（0-54）' })),
  is_deleted: Type.Optional(Type.Boolean({ description: '是否删除此选项' })),
});

const FeishuTaskCustomFieldSchema = Type.Union([
  // CREATE
  Type.Object({
    action: Type.Literal('create'),
    resource_type: StringEnum(['tasklist'], { description: '资源类型（固定为 "tasklist"）' }),
    resource_id: Type.String({ description: '所属清单 GUID' }),
    name: Type.String({ description: '字段名称' }),
    type: StringEnum(['text', 'number', 'datetime', 'member', 'enum'], {
      description: '字段类型（text=文本, number=数字, datetime=日期, member=人员, enum=枚举/单选）',
    }),
    number_setting: Type.Optional(NumberSettingSchema),
    enum_setting: Type.Optional(
      Type.Object({
        options: Type.Optional(Type.Array(EnumOptionSchema)),
        is_multiple: Type.Optional(Type.Boolean({ description: '是否允许多选（枚举类型）' })),
      }),
    ),
    datetime_setting: Type.Optional(
      Type.Object({
        format: Type.Optional(Type.String({ description: '日期格式，例如 "yyyy/MM/dd"' })),
      }),
    ),
    member_setting: Type.Optional(
      Type.Object({
        is_multiple: Type.Optional(Type.Boolean({ description: '是否允许多人（人员类型）' })),
      }),
    ),
  }),

  // GET
  Type.Object({
    action: Type.Literal('get'),
    custom_field_guid: Type.String({ description: '自定义字段 GUID' }),
  }),

  // PATCH
  Type.Object({
    action: Type.Literal('patch'),
    custom_field_guid: Type.String({ description: '自定义字段 GUID' }),
    name: Type.Optional(Type.String({ description: '字段名称' })),
    number_setting: Type.Optional(NumberSettingSchema),
    enum_setting: Type.Optional(
      Type.Object({
        options: Type.Optional(Type.Array(EnumOptionSchema)),
        is_multiple: Type.Optional(Type.Boolean()),
      }),
    ),
    datetime_setting: Type.Optional(
      Type.Object({ format: Type.Optional(Type.String()) }),
    ),
    member_setting: Type.Optional(
      Type.Object({ is_multiple: Type.Optional(Type.Boolean()) }),
    ),
  }),

  // LIST
  Type.Object({
    action: Type.Literal('list'),
    resource_type: StringEnum(['tasklist'], { description: '资源类型（固定为 "tasklist"）' }),
    resource_id: Type.String({ description: '所属清单 GUID' }),
    page_size: Type.Optional(Type.Number({ description: '每页数量，默认 50，最大 50' })),
    page_token: Type.Optional(Type.String({ description: '分页标记' })),
  }),

  // ADD（将字段关联到清单）
  Type.Object({
    action: Type.Literal('add'),
    custom_field_guid: Type.String({ description: '自定义字段 GUID' }),
    resource_type: StringEnum(['tasklist'], { description: '资源类型（固定为 "tasklist"）' }),
    resource_id: Type.String({ description: '目标清单 GUID' }),
  }),

  // REMOVE（从清单取消关联字段）
  Type.Object({
    action: Type.Literal('remove'),
    custom_field_guid: Type.String({ description: '自定义字段 GUID' }),
    resource_type: StringEnum(['tasklist'], { description: '资源类型（固定为 "tasklist"）' }),
    resource_id: Type.String({ description: '目标清单 GUID' }),
  }),
]);

// ---------------------------------------------------------------------------
// Params type
// ---------------------------------------------------------------------------

type NumberSetting = {
  format?: 'normal' | 'percentage' | 'cny' | 'usd' | 'custom';
  custom_symbol?: string;
  custom_symbol_position?: 'left' | 'right';
  separator?: 'none' | 'thousand';
  decimal_count?: number;
};

type EnumOption = { guid?: string; name: string; color?: number; is_deleted?: boolean };

type FeishuTaskCustomFieldParams =
  | {
      action: 'create';
      resource_type: 'tasklist';
      resource_id: string;
      name: string;
      type: 'text' | 'number' | 'datetime' | 'member' | 'enum';
      number_setting?: NumberSetting;
      enum_setting?: { options?: EnumOption[]; is_multiple?: boolean };
      datetime_setting?: { format?: string };
      member_setting?: { is_multiple?: boolean };
    }
  | {
      action: 'get';
      custom_field_guid: string;
    }
  | {
      action: 'patch';
      custom_field_guid: string;
      name?: string;
      number_setting?: NumberSetting;
      enum_setting?: { options?: EnumOption[]; is_multiple?: boolean };
      datetime_setting?: { format?: string };
      member_setting?: { is_multiple?: boolean };
    }
  | {
      action: 'list';
      resource_type: 'tasklist';
      resource_id: string;
      page_size?: number;
      page_token?: string;
    }
  | {
      action: 'add';
      custom_field_guid: string;
      resource_type: 'tasklist';
      resource_id: string;
    }
  | {
      action: 'remove';
      custom_field_guid: string;
      resource_type: 'tasklist';
      resource_id: string;
    };

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

export function registerFeishuTaskCustomFieldTool(api: OpenClawPluginApi) {
  if (!api.config) return;
  const cfg = api.config;

  const { toolClient, log } = createToolContext(api, 'feishu_task_custom_field');

  registerTool(
    api,
    {
      name: 'feishu_task_custom_field',
      label: 'Feishu Task Custom Fields',
      description:
        '【以用户身份】飞书任务自定义字段管理工具。自定义字段可扩展任务属性（文本/数字/日期/人员/枚举类型）。Actions: create（创建字段）, get（获取字段详情）, patch（更新字段）, list（列出清单的字段）, add（将字段关联到清单）, remove（从清单移除字段）。',
      parameters: FeishuTaskCustomFieldSchema,
      async execute(_toolCallId: string, params: unknown) {
        const p = params as FeishuTaskCustomFieldParams;

        try {
          const client = toolClient();

          switch (p.action) {
            // -----------------------------------------------------------------
            // CREATE
            // -----------------------------------------------------------------
            case 'create': {
              log.info(`create: name=${p.name}, type=${p.type}, resource_id=${p.resource_id}`);

              const data: any = {
                resource_type: p.resource_type,
                resource_id: p.resource_id,
                name: p.name,
                type: p.type,
              };
              if (p.number_setting) data.number_setting = p.number_setting;
              if (p.enum_setting) data.enum_setting = p.enum_setting;
              if (p.datetime_setting) data.datetime_setting = p.datetime_setting;
              if (p.member_setting) data.member_setting = p.member_setting;

              const res: any = await client.invoke(
                'feishu_task_custom_field.create',
                (sdk, opts) =>
                  (sdk.task.v2.customField as any).create(
                    {
                      data,
                      params: { user_id_type: 'open_id' as any },
                    },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              log.info(`create: created custom_field ${res.data?.custom_field?.guid}`);

              return json({ custom_field: res.data?.custom_field });
            }

            // -----------------------------------------------------------------
            // GET
            // -----------------------------------------------------------------
            case 'get': {
              log.info(`get: custom_field_guid=${p.custom_field_guid}`);

              const res: any = await client.invoke(
                'feishu_task_custom_field.get',
                (sdk, opts) =>
                  (sdk.task.v2.customField as any).get(
                    {
                      path: { custom_field_guid: p.custom_field_guid },
                      params: { user_id_type: 'open_id' as any },
                    },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              return json({ custom_field: res.data?.custom_field });
            }

            // -----------------------------------------------------------------
            // PATCH
            // -----------------------------------------------------------------
            case 'patch': {
              log.info(`patch: custom_field_guid=${p.custom_field_guid}`);

              const fieldData: any = {};
              const updateFields: string[] = [];

              if (p.name !== undefined) {
                fieldData.name = p.name;
                updateFields.push('name');
              }
              if (p.number_setting !== undefined) {
                fieldData.number_setting = p.number_setting;
                updateFields.push('number_setting');
              }
              if (p.enum_setting !== undefined) {
                fieldData.enum_setting = p.enum_setting;
                updateFields.push('enum_setting');
              }
              if (p.datetime_setting !== undefined) {
                fieldData.datetime_setting = p.datetime_setting;
                updateFields.push('datetime_setting');
              }
              if (p.member_setting !== undefined) {
                fieldData.member_setting = p.member_setting;
                updateFields.push('member_setting');
              }

              if (updateFields.length === 0) {
                return json({ error: 'No fields to update' });
              }

              const res: any = await client.invoke(
                'feishu_task_custom_field.patch',
                (sdk, opts) =>
                  (sdk.task.v2.customField as any).patch(
                    {
                      path: { custom_field_guid: p.custom_field_guid },
                      data: {
                        custom_field: fieldData,
                        update_fields: updateFields,
                      },
                      params: { user_id_type: 'open_id' as any },
                    },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              log.info(`patch: updated custom_field ${p.custom_field_guid}`);

              return json({ custom_field: res.data?.custom_field });
            }

            // -----------------------------------------------------------------
            // LIST
            // -----------------------------------------------------------------
            case 'list': {
              log.info(`list: resource_id=${p.resource_id}, page_size=${p.page_size ?? 50}`);

              const res: any = await client.invoke(
                'feishu_task_custom_field.list',
                (sdk, opts) =>
                  (sdk.task.v2.customField as any).list(
                    {
                      params: {
                        resource_type: p.resource_type,
                        resource_id: p.resource_id,
                        page_size: p.page_size,
                        page_token: p.page_token,
                        user_id_type: 'open_id' as any,
                      },
                    },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              const data = res.data as PaginatedData | undefined;
              log.info(`list: returned ${data?.items?.length ?? 0} custom fields`);

              return json({
                custom_fields: data?.items,
                has_more: data?.has_more ?? false,
                page_token: data?.page_token,
              });
            }

            // -----------------------------------------------------------------
            // ADD（关联字段到清单）
            // -----------------------------------------------------------------
            case 'add': {
              log.info(`add: custom_field_guid=${p.custom_field_guid}, resource_id=${p.resource_id}`);

              const res: any = await client.invoke(
                'feishu_task_custom_field.add',
                (sdk, opts) =>
                  (sdk.task.v2.customField as any).add(
                    {
                      path: { custom_field_guid: p.custom_field_guid },
                      data: {
                        resource_type: p.resource_type,
                        resource_id: p.resource_id,
                      },
                    },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              log.info(`add: linked custom_field ${p.custom_field_guid} to ${p.resource_id}`);

              return json({ success: true, custom_field: res.data?.custom_field });
            }

            // -----------------------------------------------------------------
            // REMOVE（从清单解除关联字段）
            // -----------------------------------------------------------------
            case 'remove': {
              log.info(`remove: custom_field_guid=${p.custom_field_guid}, resource_id=${p.resource_id}`);

              const res: any = await client.invoke(
                'feishu_task_custom_field.remove',
                (sdk, opts) =>
                  (sdk.task.v2.customField as any).remove(
                    {
                      path: { custom_field_guid: p.custom_field_guid },
                      data: {
                        resource_type: p.resource_type,
                        resource_id: p.resource_id,
                      },
                    },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              log.info(`remove: unlinked custom_field ${p.custom_field_guid} from ${p.resource_id}`);

              return json({ success: true });
            }
          }
        } catch (err) {
          return await handleInvokeErrorWithAutoAuth(err, cfg);
        }
      },
    },
    { name: 'feishu_task_custom_field' },
  );
}
