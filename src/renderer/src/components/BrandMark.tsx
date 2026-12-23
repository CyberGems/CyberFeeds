import React from 'react'
import { BRAND_ICON_PATHS, BRAND_ICON_VIEWBOX } from '@shared/brand-palettes'

interface BrandIconProps {
  size?: number
  className?: string
  style?: React.CSSProperties
}

export const BrandIcon: React.FC<BrandIconProps> = ({ size = 18, className, style }) => (
  <svg
    viewBox={BRAND_ICON_VIEWBOX}
    width={size}
    height={size}
    fillRule="evenodd"
    clipRule="evenodd"
    aria-hidden="true"
    className={className}
    style={style}
  >
    <path d={BRAND_ICON_PATHS.base} fill="var(--brand-base)" />
    <path d={BRAND_ICON_PATHS.waveOuter} fill="var(--brand-icon-bright)" />
    <path d={BRAND_ICON_PATHS.waveInner} fill="var(--brand-icon-bright)" />
    <path d={BRAND_ICON_PATHS.dot} fill="var(--brand-icon-mid)" />
  </svg>
)

interface BrandWordmarkProps {
  className?: string
}

export const BrandWordmark: React.FC<BrandWordmarkProps> = ({ className }) => (
  <span className={className ? `brand-wordmark ${className}` : 'brand-wordmark'}>
    <span className="brand-wordmark__prefix">Cyber</span>
    <span className="brand-wordmark__suffix">Feeds</span>
  </span>
)
