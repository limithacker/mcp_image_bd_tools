import axios, { AxiosInstance } from 'axios';
import { BaiduImageResponse, BaiduImage, SearchImagesParams, ImageResult } from './types.js';
import { buildSearchUrl, buildHeaders, normalizePage, normalizePerPage } from './utils.js';

/**
 * 百度图片搜索 API 封装
 */
export class BaiduImageSearch {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      timeout: 15000,
      responseType: 'json',
      decompress: true, // 自动解压 brotli/gzip/deflate
    });
  }

  /**
   * 搜索图片
   */
  async search(params: SearchImagesParams): Promise<{
    images: ImageResult[];
    totalNum: number;
    hasMore: boolean;
    error?: string;
  }> {
    const { keyword } = params;
    const page = normalizePage(params.page ?? 1);
    const perPage = normalizePerPage(params.perPage ?? 30);

    if (!keyword || keyword.trim().length === 0) {
      return { images: [], totalNum: 0, hasMore: false, error: '关键字不能为空' };
    }

    const { url } = buildSearchUrl(keyword, page, perPage);
    const headers = buildHeaders(keyword);

    try {
      const response = await this.client.get<BaiduImageResponse>(url, { headers });

      const body = response.data;

      if (body.errno !== 0) {
        return {
          images: [],
          totalNum: 0,
          hasMore: false,
          error: body.message || `API 返回错误码: ${body.errno}`,
        };
      }

      if (!body.data || !Array.isArray(body.data.images)) {
        return { images: [], totalNum: 0, hasMore: false };
      }

      const rawImages: BaiduImage[] = body.data.images;
      const totalNum = body.data.totalNum ?? 0;
      const hasMore = body.data.hasMore === 1;

      const baseIndex = (page - 1) * perPage;

      const images: ImageResult[] = rawImages.map((img, i) => ({
        index: baseIndex + i + 1,
        thumbUrl: img.thumburl || '',
        originalUrl: img.objurl || '',
        sourceUrl: img.fromUrl || '',
        title: img.titleShow || '',
        width: img.width || 0,
        height: img.height || 0,
        format: img.imageFormat || '',
        isGif: img.isGif === 1,
        isCopyright: img.isCopyright === 1,
        detailUrl: img.jumpUrl || '',
        downloaded: false,
      }));

      return { images, totalNum, hasMore };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      return {
        images: [],
        totalNum: 0,
        hasMore: false,
        error: `搜索请求失败: ${errorMessage}`,
      };
    }
  }
}

/**
 * 默认导出的单例
 */
export const baiduImageSearch = new BaiduImageSearch();
