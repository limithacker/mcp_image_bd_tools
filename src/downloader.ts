import { promises as fs } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import axios from 'axios';
import sharp from 'sharp';
import { ImageResult, ImageFormat, UrlType } from './types.js';
import { detectImageFormat, isSharpSupported, getExtension, generateUniqueFileName, delay, buildHeaders } from './utils.js';

/** 下载配置 */
interface DownloadConfig {
  /** 图片 URL */
  url: string;
  /** 输出目录 */
  outputDir: string;
  /** 索引号 */
  index: number;
  /** 搜索关键字，用于文件名 */
  keyword: string;
  /** 目标格式（可选） */
  format?: ImageFormat;
  /** 图片标题 */
  title?: string;
  /** 自定义文件名（不含扩展名），多张图时自动追加索引 */
  filename?: string;
}

/** 下载结果 */
interface DownloadResult {
  index: number;
  success: boolean;
  localPath?: string;
  originalFormat?: string;
  convertedFrom?: string;
  format?: string;
  error?: string;
}

/**
 * 图片下载器
 */
export class ImageDownloader {
  private client = axios.create({
    timeout: 30000,
    responseType: 'arraybuffer',
    maxContentLength: 50 * 1024 * 1024, // 50MB
  });

  /**
   * 下载单张图片
   */
  /** 图片总数（用于多图时文件名加索引） */
  private imagesCount: number = 1;

  async downloadImage(config: DownloadConfig): Promise<DownloadResult> {
    const { url, outputDir, index, keyword, format: targetFormat, title } = config;

    try {
      // 发起下载请求
      const headers = buildHeaders(keyword);
      // 图片下载不需要 Referer 指向搜索页，去掉多余的 header
      delete headers.Referer;
      headers.Referer = 'https://image.baidu.com/';

      const response = await this.client.get(url, { headers });

      const buffer = Buffer.from(response.data);
      const contentType = response.headers['content-type'] as string | undefined;

      // 检测实际格式
      const actualFormat = detectImageFormat(contentType, buffer);
      const actualExt = getExtension(actualFormat);

      // 如果实际格式无法识别，尝试从 URL 扩展名推断
      const finalFormat = (actualFormat === 'unknown' && url.includes('.'))
        ? (extname(url).replace('.', '').split('?')[0] || 'jpg')
        : actualFormat;

      const finalExt = getExtension(finalFormat);

      // 确定输出格式
      const outputFormat = targetFormat
        ? (isSharpSupported(targetFormat) ? targetFormat : finalFormat)
        : (isSharpSupported(finalFormat) ? finalFormat : finalFormat);

      const outputExt = getExtension(outputFormat);

      // 生成文件名
      let namePrefix: string;
      if (config.filename) {
        // 自定义文件名：单张图直用，多张图追加索引
        namePrefix = this.imagesCount > 1 ? `${config.filename}_${index}` : config.filename;
      } else {
        namePrefix = title ? `${index}_${title}` : `${index}`;
      }
      const fileName = generateUniqueFileName(namePrefix, outputExt);
      const filePath = join(outputDir, fileName);

      // 是否需要格式转换
      const needsConversion = targetFormat !== undefined && finalFormat !== targetFormat
        && isSharpSupported(finalFormat) && isSharpSupported(targetFormat);

      if (needsConversion && targetFormat) {
        // 使用 sharp 转换格式
        const convertedBuffer = await sharp(buffer)
          .toFormat(targetFormat, getFormatOptions(targetFormat))
          .toBuffer();

        await fs.writeFile(filePath, convertedBuffer);

        return {
          index,
          success: true,
          localPath: filePath,
          originalFormat: finalFormat,
          convertedFrom: `${finalFormat}→${targetFormat}`,
          format: targetFormat,
        };
      } else {
        // 直接保存
        await fs.writeFile(filePath, buffer);

        return {
          index,
          success: true,
          localPath: filePath,
          originalFormat: finalFormat,
          format: outputFormat,
        };
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      return {
        index,
        success: false,
        error: errorMessage,
      };
    }
  }

  /**
   * 批量下载图片
   */
  async downloadBatch(
    images: ImageResult[],
    outputDir: string,
    keyword: string,
    urlType: UrlType,
    targetFormat?: ImageFormat,
    concurrency: number = 3,
    filename?: string
  ): Promise<DownloadResult[]> {
    // 确保输出目录存在
    await fs.mkdir(outputDir, { recursive: true });

    // 记录图片总数，供 downloadImage 决定是否在文件名加索引
    this.imagesCount = images.length;

    const results: DownloadResult[] = [];
    const queue = [...images];

    // 使用并发池控制并发数
    const running: Promise<void>[] = [];

    const processImage = async (img: ImageResult): Promise<void> => {
      const url = urlType === 'original' ? img.originalUrl : img.thumbUrl;

      if (!url) {
        results.push({ index: img.index, success: false, error: '图片 URL 为空' });
        return;
      }

      // 两次请求之间添加延迟，避免触发反爬
      await delay(300 + Math.random() * 400);

      const result = await this.downloadImage({
        url,
        outputDir,
        index: img.index,
        keyword,
        format: targetFormat,
        title: img.title,
        filename,
      });

      results.push(result);
    };

    while (queue.length > 0) {
      while (running.length < concurrency && queue.length > 0) {
        const img = queue.shift()!;
        const task = processImage(img).finally(() => {
          const idx = running.indexOf(task);
          if (idx >= 0) running.splice(idx, 1);
        });
        running.push(task);
      }
      if (running.length > 0) {
        await Promise.race(running);
      }
    }

    // 等待所有任务完成
    await Promise.all(running);

    return results;
  }
}

/**
 * 获取 sharp 格式选项
 */
function getFormatOptions(format: ImageFormat): sharp.JpegOptions | sharp.PngOptions | sharp.WebpOptions {
  switch (format) {
    case 'jpeg':
      return { quality: 85, mozjpeg: true };
    case 'png':
      return { compressionLevel: 6, palette: true };
    case 'webp':
      return { quality: 85 };
  }
}

/** 默认导出单例 */
export const imageDownloader = new ImageDownloader();
