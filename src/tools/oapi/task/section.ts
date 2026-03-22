/**
 * Copyright (c) 2026 ByteDance Ltd. and/or its affiliates
 * SPDX-License-Identifier: MIT
 *
 * feishu_task_section tool -- Manage Feishu tasklist sections (custom groups).
 *
 * Actions: create, get, patch, delete, list, tasks
 *
 * Uses the Feishu Task v2 API:
 *   - create: POST   /open-apis/task/v2/sections
 *   - get:    GET    /open-apis/task/v2/sections/:section_guid
 *   - patch:  PATCH  /open-apis/task/v2/sections/:section_guid
 *   - delete: DELETE /open-apis/task/v2/sections/:section_guid
 *   - list:   GET    /open-apis/task/v2/sections
 *   - tasks:  GET    /open-apis/task/v2/sections/:section_guid/tasks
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

const FeishuTaskSectionSchema = Type.Union([
  // CREATE
  Type.Object({
    action: Type.Literal('create'),
    resource_type: StringEnum(['tasklist'], { description: '资源类型（目前固定为 "tasklist"）' }),
    resource_id: Type.String({ description: '所属清单 GUID' }),
    name: Type.Optional(Type.String({ description: '分组名称（不填则使用默认名）' })),
    insert_before_section_guid: Type.Optional(
      Type.String({ description: '插入到此分组之前的 GUID（用于排序）' }),
    ),
  }),

  // GET
  Type.Object({
    action: Type.Literal('get'),
    section_guid: Type.String({ description: '分组 GUID' }),
  }),

  // PATCH
  Type.Object({
    action: Type.Literal('patch'),
    section_guid: Type.String({ description: '分组 GUID' }),
    name: Type.Optional(Type.String({ description: '新分组名称' })),
    insert_before_section_guid: Type.Optional(
      Type.String({ description: '插入到此分组之前的 GUID（调整排序）' }),
    ),
  }),

  // DELETE
  Type.Object({
    action: Type.Literal('delete'),
    section_guid: Type.String({ description: '分组 GUID' }),
  }),

  // LIST
  Type.Object({
    action: Type.Literal('list'),
    resource_type: StringEnum(['tasklist'], { description: '资源类型（目前固定为 "tasklist"）' }),
    resource_id: Type.String({ description: '所属清单 GUID' }),
    page_size: Type.Optional(Type.Number({ description: '每页数量，默认 50，最大 50' })),
    page_token: Type.Optional(Type.String({ description: '分页标记' })),
  }),

  // TASKS
  Type.Object({
    action: Type.Literal('tasks'),
    section_guid: Type.String({ description: '分组 GUID' }),
    page_size: Type.Optional(Type.Number({ description: '每页数量，默认 20，最大 100' })),
    page_token: Type.Optional(Type.String({ description: '分页标记' })),
    completed: Type.Optional(Type.Boolean({ description: '是否只返回已完成任务（默认返回所有）' })),
  }),
]);

// ---------------------------------------------------------------------------
// Params type
// ---------------------------------------------------------------------------

type FeishuTaskSectionParams =
  | {
      action: 'create';
      resource_type: 'tasklist';
      resource_id: string;
      name?: string;
      insert_before_section_guid?: string;
    }
  | {
      action: 'get';
      section_guid: string;
    }
  | {
      action: 'patch';
      section_guid: string;
      name?: string;
      insert_before_section_guid?: string;
    }
  | {
      action: 'delete';
      section_guid: string;
    }
  | {
      action: 'list';
      resource_type: 'tasklist';
      resource_id: string;
      page_size?: number;
      page_token?: string;
    }
  | {
      action: 'tasks';
      section_guid: string;
      page_size?: number;
      page_token?: string;
      completed?: boolean;
    };

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

export function registerFeishuTaskSectionTool(api: OpenClawPluginApi) {
  if (!api.config) return;
  const cfg = api.config;

  const { toolClient, log } = createToolContext(api, 'feishu_task_section');

  registerTool(
    api,
    {
      name: 'feishu_task_section',
      label: 'Feishu Task Sections',
      description:
        '【以用户身份】飞书任务清单分组管理工具。分组用于在清单中对任务进行自定义分类。Actions: create（创建分组）, get（获取分组详情）, patch（更新分组）, delete（删除分组）, list（列出清单内的所有分组）, tasks（列出分组内的任务）。',
      parameters: FeishuTaskSectionSchema,
      async execute(_toolCallId: string, params: unknown) {
        const p = params as FeishuTaskSectionParams;

        try {
          const client = toolClient();

          switch (p.action) {
            // -----------------------------------------------------------------
            // CREATE
            // -----------------------------------------------------------------
            case 'create': {
              log.info(`create: resource_id=${p.resource_id}, name=${p.name ?? '(default)'}`);

              const data: any = {
                resource_type: p.resource_type,
                resource_id: p.resource_id,
              };
              if (p.name) data.name = p.name;
              if (p.insert_before_section_guid) data.insert_before_section_guid = p.insert_before_section_guid;

              const res: any = await client.invoke(
                'feishu_task_section.create',
                (sdk, opts) =>
                  (sdk.task.v2.section as any).create(
                    {
                      data,
                      params: { user_id_type: 'open_id' as any },
                    },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              log.info(`create: created section ${res.data?.section?.guid}`);

              return json({ section: res.data?.section });
            }

            // -----------------------------------------------------------------
            // GET
            // -----------------------------------------------------------------
            case 'get': {
              log.info(`get: section_guid=${p.section_guid}`);

              const res: any = await client.invoke(
                'feishu_task_section.get',
                (sdk, opts) =>
                  (sdk.task.v2.section as any).get(
                    {
                      path: { section_guid: p.section_guid },
                      params: { user_id_type: 'open_id' as any },
                    },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              return json({ section: res.data?.section });
            }

            // -----------------------------------------------------------------
            // PATCH
            // -----------------------------------------------------------------
            case 'patch': {
              log.info(`patch: section_guid=${p.section_guid}`);

              const sectionData: any = {};
              const updateFields: string[] = [];

              if (p.name !== undefined) {
                sectionData.name = p.name;
                updateFields.push('name');
              }
              if (p.insert_before_section_guid !== undefined) {
                sectionData.insert_before_section_guid = p.insert_before_section_guid;
                updateFields.push('insert_before_section_guid');
              }

              if (updateFields.length === 0) {
                return json({ error: 'No fields to update' });
              }

              const res: any = await client.invoke(
                'feishu_task_section.patch',
                (sdk, opts) =>
                  (sdk.task.v2.section as any).patch(
                    {
                      path: { section_guid: p.section_guid },
                      data: {
                        section: sectionData,
                        update_fields: updateFields,
                      },
                      params: { user_id_type: 'open_id' as any },
                    },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              log.info(`patch: updated section ${p.section_guid}`);

              return json({ section: res.data?.section });
            }

            // -----------------------------------------------------------------
            // DELETE
            // -----------------------------------------------------------------
            case 'delete': {
              log.info(`delete: section_guid=${p.section_guid}`);

              const res: any = await client.invoke(
                'feishu_task_section.delete',
                (sdk, opts) =>
                  (sdk.task.v2.section as any).delete(
                    { path: { section_guid: p.section_guid } },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              return json({ success: true, section_guid: p.section_guid });
            }

            // -----------------------------------------------------------------
            // LIST
            // -----------------------------------------------------------------
            case 'list': {
              log.info(`list: resource_id=${p.resource_id}, page_size=${p.page_size ?? 50}`);

              const res: any = await client.invoke(
                'feishu_task_section.list',
                (sdk, opts) =>
                  (sdk.task.v2.section as any).list(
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
              log.info(`list: returned ${data?.items?.length ?? 0} sections`);

              return json({
                sections: data?.items,
                has_more: data?.has_more ?? false,
                page_token: data?.page_token,
              });
            }

            // -----------------------------------------------------------------
            // TASKS
            // -----------------------------------------------------------------
            case 'tasks': {
              log.info(`tasks: section_guid=${p.section_guid}`);

              const res: any = await client.invoke(
                'feishu_task_section.tasks',
                (sdk, opts) =>
                  (sdk.task.v2.section as any).tasks(
                    {
                      path: { section_guid: p.section_guid },
                      params: {
                        page_size: p.page_size,
                        page_token: p.page_token,
                        completed: p.completed,
                        user_id_type: 'open_id' as any,
                      },
                    },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              const data = res.data as PaginatedData | undefined;
              log.info(`tasks: returned ${data?.items?.length ?? 0} tasks`);

              return json({
                tasks: data?.items,
                has_more: data?.has_more ?? false,
                page_token: data?.page_token,
              });
            }
          }
        } catch (err) {
          return await handleInvokeErrorWithAutoAuth(err, cfg);
        }
      },
    },
    { name: 'feishu_task_section' },
  );
}
