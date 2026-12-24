"use client";
import { useCallback } from "react";

export default function Photo({ blob, alt, className = "" }: { blob: Blob; alt: string; className?: string }) {
  const ref = useCallback((el: HTMLImageElement | null) => {
    if (!el) return;
    const url = URL.createObjectURL(blob);
    el.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} loading="lazy" decoding="async" alt={alt} className={`object-cover ${className}`} />;
}
