import { Image, type ImageProps } from 'antd';
import type React from 'react';
import { useEffect, useState } from 'react';
import { useFileUrl } from '../lib/fileStore';

export type StoredImageProps = {
  src: string | null | undefined;
  alt: string;
  width?: number | string;
  height?: number | string;
  className?: string;
  style?: React.CSSProperties;
  preview?: boolean | ImageProps['preview'];
};

/**
 * `/dummy/...`와 `upload://{FILEID}`를 모두 표시하는 이미지 컴포넌트 (기획서 4.6절)
 * - 값이 없거나 불러오지 못하면 회색 자리 '이미지 없음'
 * - preview를 주면 antd Image 미리보기로 크게 보기 지원 (MEM-03-P01 등)
 */
export function StoredImage({
  src,
  alt,
  width,
  height,
  className,
  style,
  preview = false,
}: StoredImageProps) {
  const resolvedUrl = useFileUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedUrl]);

  const sizeStyle: React.CSSProperties = {
    width: width ?? undefined,
    height: height ?? undefined,
    ...style,
  };

  if (!resolvedUrl || failed) {
    const placeholderStyle: React.CSSProperties = {
      width: width ?? 96,
      height: height ?? 64,
      ...style,
    };
    return (
      <div
        className={`stored-image-empty${className ? ` ${className}` : ''}`}
        style={placeholderStyle}
        role="img"
        aria-label={`${alt} (이미지 없음)`}
      >
        이미지 없음
      </div>
    );
  }

  if (preview) {
    return (
      <Image
        src={resolvedUrl}
        alt={alt}
        width={width}
        height={height}
        className={`stored-image${className ? ` ${className}` : ''}`}
        style={style}
        preview={preview}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      className={`stored-image${className ? ` ${className}` : ''}`}
      style={sizeStyle}
      onError={() => setFailed(true)}
    />
  );
}
