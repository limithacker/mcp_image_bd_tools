import { createHash } from 'node:crypto';
import { ImageFormat } from './types.js';

/**
 * URL 编码关键字
 */
export function encodeKeyword(keyword: string): string {
  return encodeURIComponent(keyword);
}

/**
 * 计算分页参数 gsm（pn 的十六进制值）
 */
export function calcGsm(pn: number): string {
  return pn.toString(16);
}

/**
 * 构建百度图片搜索 API URL
 */
export function buildSearchUrl(
  keyword: string,
  page: number,
  perPage: number
): { url: string; params: Record<string, string> } {
  const pn = (page - 1) * perPage;
  const gsm = calcGsm(pn);

  const params: Record<string, string> = {
    tn: 'resultjson_com',
    word: encodeKeyword(keyword),
    ie: 'utf-8',
    fp: 'result',
    fr: '',
    ala: '0',
    pn: String(pn),
    rn: String(perPage),
    gsm,
    newReq: '1',
    nojc: '0',
  };

  const queryString = Object.entries(params)
    .map(([k, v]) => `${k}=${v}`)
    .join('&');

  const url = `https://image.baidu.com/search/acjson?${queryString}`;

  return { url, params };
}

/**
 * 构建 Referer URL
 */
export function buildRefererUrl(keyword: string): string {
  return `https://image.baidu.com/search/index?word=${encodeKeyword(keyword)}`;
}

/**
 * 从 Content-Type 或 Buffer 魔数检测图片格式
 * 返回 ImageFormat | 原始格式字符串
 */
export function detectImageFormat(contentType: string | undefined, buffer: Buffer): string {
  // 优先从 Content-Type 判断
  if (contentType) {
    const ct = contentType.toLowerCase();
    if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpeg';
    if (ct.includes('png')) return 'png';
    if (ct.includes('webp')) return 'webp';
    if (ct.includes('gif')) return 'gif';
    if (ct.includes('bmp')) return 'bmp';
    if (ct.includes('svg')) return 'svg';
    if (ct.includes('avif')) return 'avif';
    if (ct.includes('tiff') || ct.includes('tif')) return 'tiff';
  }

  // 兜底：使用魔数（magic bytes）检测
  if (buffer.length < 4) return 'unknown';

  const hex = buffer.subarray(0, 8).toString('hex').toUpperCase();

  if (hex.startsWith('FFD8FF')) return 'jpeg';
  if (hex.startsWith('89504E47')) return 'png';
  if (hex.startsWith('52494646') && hex.includes('57454250')) return 'webp'; // RIFF....WEBP
  if (hex.startsWith('474946')) return 'gif';
  if (hex.startsWith('424D')) return 'bmp';
  if (hex.startsWith('3C737667') || hex.startsWith('3C3F786D6C')) return 'svg';
  if (hex.startsWith('66747970') || hex.startsWith('0000001C66747970')) return 'avif';

  return 'unknown';
}

/**
 * 检测图片格式是否可以被 sharp 支持
 */
export function isSharpSupported(format: string): format is ImageFormat {
  return ['jpeg', 'png', 'webp'].includes(format);
}

/**
 * 根据格式获取文件扩展名
 */
export function getExtension(format: string): string {
  switch (format) {
    case 'jpeg': return 'jpg';
    case 'png': return 'png';
    case 'webp': return 'webp';
    case 'gif': return 'gif';
    case 'bmp': return 'bmp';
    case 'svg': return 'svg';
    case 'avif': return 'avif';
    default: return 'bin';
  }
}

/**
 * 生成随机 User-Agent（从多个真实浏览器 UA 中随机选择）
 */
export function getRandomUserAgent(): string {
  const uas = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0',
  ];
  return uas[Math.floor(Math.random() * uas.length)];
}

/**
 * 生成请求头
 */
export function buildHeaders(keyword: string): Record<string, string> {
  return {
    'User-Agent': getRandomUserAgent(),
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
    'Referer': buildRefererUrl(keyword),
    'Accept-Encoding': 'gzip, deflate, br',
    'Connection': 'keep-alive',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin',
  };
}

/**
 * 生成安全的文件名（移除不合法字符）
 */
export function sanitizeFileName(name: string): string {
  return name
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, '_')
    .substring(0, 120);
}

/**
 * 生成唯一文件名，避免冲突
 */
export function generateUniqueFileName(prefix: string, ext: string): string {
  const hash = createHash('md5').update(prefix + Date.now().toString()).digest('hex').substring(0, 8);
  return `${sanitizeFileName(prefix)}_${hash}.${ext}`;
}

/**
 * 延迟函数，用于控制请求频率
 */
export function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * 确保 perPage 在合法范围内
 */
export function normalizePerPage(perPage: number): number {
  return Math.max(1, Math.min(60, Math.floor(perPage)));
}

/**
 * 确保 page 至少为 1
 */
export function normalizePage(page: number): number {
  return Math.max(1, Math.floor(page));
}
