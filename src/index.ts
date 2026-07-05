#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

import { baiduImageSearch } from './baidu-image.js';
import { imageDownloader } from './downloader.js';
import { SearchImagesParams, ImageFormat, UrlType, SearchImagesResult } from './types.js';
import { isSharpSupported } from './utils.js';

// ===== Tool Schema 定义 =====

const SEARCH_IMAGES_TOOL = {
  name: 'search_images',
  description: `搜索百度图片，支持搜索、下载和格式转换一体化。

功能说明：
1. 仅搜索模式：不指定 downloadPath，只返回图片信息（URL、尺寸、标题等）
2. 搜索+下载模式：指定 downloadPath，自动下载图片到本地目录
3. 格式转换：指定 format 参数，自动将图片转换为目标格式（仅下载模式有效）

使用示例：
- 搜索图片：{ "keyword": "维多利亚港" }
- 搜索第2页：{ "keyword": "长城", "page": 2 }
- 下载缩略图：{ "keyword": "故宫", "downloadPath": "./downloads" }
- 下载原图并转JPEG：{ "keyword": "黄山", "downloadPath": "./downloads", "format": "jpeg", "urlType": "original" }`,
  inputSchema: {
    type: 'object',
    properties: {
      keyword: {
        type: 'string',
        description: '搜索关键字（必填）',
      },
      page: {
        type: 'number',
        description: '页码，从 1 开始，默认 1',
        default: 1,
      },
      perPage: {
        type: 'number',
        description: '每页数量，默认 30，最大 60',
        default: 30,
      },
      downloadPath: {
        type: 'string',
        description: '可选，指定下载目录。设置后会将图片下载到该目录，否则只返回图片 URL 列表。例如：./downloads 或 /absolute/path',
      },
      format: {
        type: 'string',
        enum: ['jpeg', 'png', 'webp'],
        description: '可选，指定输出图片格式。当下载的图片格式与指定格式不一致时自动转换。仅在设置 downloadPath 时有效',
      },
      urlType: {
        type: 'string',
        enum: ['thumb', 'original'],
        description: '选择下载使用的图片源。thumb=缩略图（默认，百度 CDN，稳定快速），original=原图（来源站点，可能有防盗链）。默认 thumb',
        default: 'thumb',
      },
      downloadFilename: {
        type: 'string',
        description: '可选，自定义下载文件名（不含扩展名，扩展名由 format 或图片原始格式决定）。多张图时自动追加索引后缀，例如指定 mypic 则保存为 mypic_1.jpg、mypic_2.jpg。仅在设置 downloadPath 时有效',
      },
    },
    required: ['keyword'],
  },
};

// ===== MCP Server =====

const server = new Server(
  {
    name: 'image-baidu',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// ===== 工具列表处理器 =====

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [SEARCH_IMAGES_TOOL],
}));

// ===== 工具调用处理器 =====

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name !== 'search_images') {
    return {
      content: [{ type: 'text', text: `未知工具: ${name}` }],
      isError: true,
    };
  }

  try {
    const result = await handleSearchImages(args ?? {});
    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      isError: !!result.error,
    };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return {
      content: [{ type: 'text', text: `执行失败: ${errorMessage}` }],
      isError: true,
    };
  }
});

// ===== 核心处理逻辑 =====

async function handleSearchImages(rawArgs: Record<string, unknown>): Promise<SearchImagesResult> {
  // 解析参数
  const keyword = String(rawArgs.keyword ?? '').trim();
  const page = Number(rawArgs.page) || 1;
  const perPage = Math.min(Math.max(Number(rawArgs.perPage) || 30, 1), 60);
  const downloadPath = rawArgs.downloadPath ? String(rawArgs.downloadPath) : undefined;
  const format = (rawArgs.format as ImageFormat) || undefined;
  const urlType = (rawArgs.urlType as UrlType) || 'thumb';
  const downloadFilename = rawArgs.downloadFilename ? String(rawArgs.downloadFilename).trim() : undefined;

  // 参数校验
  if (!keyword) {
    return {
      keyword: '',
      totalNum: 0,
      hasMore: false,
      page: 0,
      images: [],
      error: '关键字不能为空',
    };
  }

  if (format && !isSharpSupported(format)) {
    return {
      keyword,
      totalNum: 0,
      hasMore: false,
      page,
      images: [],
      error: `不支持的输出格式: ${format}，仅支持 jpeg、png、webp`,
    };
  }

  // 步骤 1：搜索图片
  const searchParams: SearchImagesParams = {
    keyword,
    page,
    perPage,
  };

  const searchResult = await baiduImageSearch.search(searchParams);

  if (searchResult.error) {
    return {
      keyword,
      totalNum: searchResult.totalNum,
      hasMore: searchResult.hasMore,
      page,
      images: searchResult.images,
      error: searchResult.error,
    };
  }

  // 步骤 2：如果不需要下载，直接返回结果
  if (!downloadPath) {
    return {
      keyword,
      totalNum: searchResult.totalNum,
      hasMore: searchResult.hasMore,
      page,
      images: searchResult.images,
    };
  }

  // 步骤 3：下载图片
  const downloadResults = await imageDownloader.downloadBatch(
    searchResult.images,
    downloadPath,
    keyword,
    urlType,
    format,
    3, // 并发数 3
    downloadFilename
  );

  // 合并下载结果
  const downloadMap = new Map(downloadResults.map(r => [r.index, r]));

  const imagesWithDownload = searchResult.images.map(img => {
    const dl = downloadMap.get(img.index);
    if (dl && dl.success) {
      return {
        ...img,
        downloaded: true,
        localPath: dl.localPath,
        convertedFrom: dl.convertedFrom,
      };
    }
    return img;
  });

  // 统计失败的下载
  const failedDownloads = downloadResults.filter(r => !r.success);
  let warning: string | undefined;
  if (failedDownloads.length > 0) {
    warning = `有 ${failedDownloads.length} 张图片下载失败（如：${failedDownloads.slice(0, 3).map(f => `#${f.index}: ${f.error}`).join('; ')}）`;
  }

  return {
    keyword,
    totalNum: searchResult.totalNum,
    hasMore: searchResult.hasMore,
    page,
    images: imagesWithDownload,
    error: warning,
  };
}

// ===== 启动 =====

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('百度图片搜索 MCP Server 已启动');
}

main().catch((err) => {
  console.error('启动失败:', err);
  process.exit(1);
});
