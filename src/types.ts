// ===== 百度图片搜索 API 响应类型 =====

/** 百度图片搜索 API 中的单张图片 */
export interface BaiduImage {
  thumburl: string;
  objurl: string;
  fromUrl: string;
  width: number;
  height: number;
  titleShow: string;
  imageFormat: string;
  simid: string;
  cs: string;
  os: string;
  dblevel: number;
  dbname: string;
  isGif: number;
  isCopyright: number;
  isCommodity: number;
  isImageSet: number;
  imgSetCount: number;
  clickUrl: string;
  jumpUrl: string;
  shituToken: string;
  imageJumpInfo?: {
    token: string;
    from: string;
    width: number;
    height: number;
  };
  aiEditData?: {
    text: string;
    type: string;
  };
  replaceUrl?: Array<{ fromUrl: string; objurl: string }>;
  strategyAssessment?: string;
}

/** 百度图片搜索 API 完整响应 */
export interface BaiduImageResponse {
  errno: number;
  message: string;
  data: {
    word: string;
    totalNum: number;
    totalNumText: string;
    hasMore: number;
    gsm: string;
    images: BaiduImage[];
    applid: string;
    sids: string;
    lid: string;
    [key: string]: unknown;
  };
}

// ===== MCP 工具输入参数类型 =====

/** search_images 工具参数 */
export interface SearchImagesParams {
  keyword: string;
  page?: number;
  perPage?: number;
  downloadPath?: string;
  downloadFilename?: string;
  format?: ImageFormat;
  urlType?: UrlType;
}

/** 支持的图片输出格式 */
export type ImageFormat = 'jpeg' | 'png' | 'webp';

/** 图片 URL 来源类型 */
export type UrlType = 'thumb' | 'original';

// ===== 输出结果类型 =====

/** 单张图片搜索结果 */
export interface ImageResult {
  index: number;
  thumbUrl: string;
  originalUrl: string;
  sourceUrl: string;
  title: string;
  width: number;
  height: number;
  format: string;
  isGif: boolean;
  isCopyright: boolean;
  detailUrl: string;
  downloaded: boolean;
  localPath?: string;
  convertedFrom?: string;
}

/** search_images 工具输出 */
export interface SearchImagesResult {
  keyword: string;
  totalNum: number;
  hasMore: boolean;
  page: number;
  images: ImageResult[];
  error?: string;
}

// ===== 百度 API 请求参数类型 =====

/** 构建给百度 API 的查询参数 */
export interface BaiduApiParams {
  tn: string;
  word: string;
  ie: string;
  fp: string;
  fr: string;
  ala: string;
  pn: number;
  rn: number;
  gsm: string;
  newReq: string;
  nojc: string;
}
