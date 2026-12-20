"use client";

import { useState } from "react";
import Image from "next/image";
import { useStoreBrand } from '@/src/components/StoreBrand';

interface BrandLogoProps {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
}

export default function BrandLogo({ src, alt, sizes, className }: BrandLogoProps) {
  const { logo } = useStoreBrand();
  const normalizedSrc = !src || src === '/logo.png' ? logo : src;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolvedSrc = failedSrc === normalizedSrc ? logo : normalizedSrc;

  return (
    <Image
      src={resolvedSrc}
      alt={alt}
      fill
      sizes={sizes}
      className={className}
      onError={() => {
        if (resolvedSrc !== logo) setFailedSrc(normalizedSrc);
      }}
    />
  );
}
