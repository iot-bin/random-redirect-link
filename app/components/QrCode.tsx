'use client';

import { useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { DownloadIcon } from './Icons';
import { useLocale } from '@/lib/i18n/LocaleProvider';

/** A scannable QR code for a short URL, with an SVG download. */
export function QrCode({
  value,
  fileName,
  size = 132,
}: {
  value: string;
  fileName: string;
  size?: number;
}) {
  const { t } = useLocale();
  const svgRef = useRef<SVGSVGElement>(null);

  function download() {
    const svg = svgRef.current;
    if (!svg) return;
    const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${fileName.replace(/[^\w.-]+/g, '-') || 'short-link'}-qrcode.svg`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="qr">
      <div className="qr-code">
        <QRCodeSVG
          ref={svgRef}
          value={value}
          size={size}
          bgColor="#ffffff"
          fgColor="#17171a"
          level="M"
          title={t('create.qrTitle')}
        />
      </div>
      <div className="qr-text">
        <strong>{t('create.qrTitle')}</strong>
        <p>{t('create.qrDescription')}</p>
        <button className="button button-secondary button-sm" type="button" onClick={download}>
          <DownloadIcon />
          {t('create.downloadQr')}
        </button>
      </div>
    </div>
  );
}
