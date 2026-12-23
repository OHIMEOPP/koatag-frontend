import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Magnifier } from '../Magnifier/Magnifier';
import { PinchZoomImage } from './PinchZoomImage';
import { Icon } from '../Icon';

interface FullscreenViewerProps {
    src: string;
    alt?: string;
    open: boolean;
    onClose: () => void;
    // 跨 origin（如 Drive signed URL）需 "anonymous"，配 backend CORS spec §17.7c
    crossOrigin?: "anonymous" | "use-credentials";
    // 手機上改用雙指縮放取代放大鏡
    pinchZoom?: boolean;
}

const MIRROR_SIZES = [150, 200, 300, 400, 600] as const;

function isTouchDevice() {
    return window.matchMedia('(pointer: coarse)').matches;
}

// CSS overlay 全螢幕看圖 — 走 React Portal 避免父層 transform/overflow 截斷
// 內嵌 Magnifier 保留 hover loupe + click 鎖定 + 滾輪縮放體驗
// ESC 關閉, 點黑底空白處關閉 (圖本體 stopPropagation), open 期間 body overflow lock
const FullscreenViewer: React.FC<FullscreenViewerProps> = ({ src, alt, open, onClose, crossOrigin, pinchZoom = false }) => {
    const [mirrorSize, setMirrorSize] = useState<typeof MIRROR_SIZES[number]>(200);
    const [locked, setLocked] = useState(false);

    useEffect(() => {
        if (!open) {
            setLocked(false);
            return;
        }
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKey);
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = prevOverflow;
        };
    }, [open, onClose]);

    if (!open) return null;

    const pinchMode = pinchZoom && isTouchDevice();

    let toolButton;
    if (pinchMode) {
        toolButton = (
            <button
                type="button"
                className={`fs-icon-btn ${locked ? 'is-active' : ''}`}
                onClick={() => setLocked(!locked)}
                aria-label={locked ? '解除鎖定' : '鎖定縮放'}
                title={locked ? '解除鎖定' : '鎖定縮放'}
            >
                <Icon.lock size={16} />
            </button>
        );
    } else {
        toolButton = (
            <button
                type="button"
                className="fs-icon-btn"
                onClick={() => {
                    const idx = MIRROR_SIZES.indexOf(mirrorSize);
                    setMirrorSize(MIRROR_SIZES[(idx + 1) % MIRROR_SIZES.length]);
                }}
                aria-label={`放大鏡大小 ${mirrorSize}px`}
                title={`放大鏡 ${mirrorSize}px (點擊切換)`}
            >
                <Icon.search size={16} />
                <span className="fs-icon-label">{mirrorSize}</span>
            </button>
        );
    }

    let stageContent;
    if (pinchMode) {
        stageContent = <PinchZoomImage src={src} alt={alt} locked={locked} crossOrigin={crossOrigin} />;
    } else {
        stageContent = (
            <Magnifier
                src={src}
                alt={alt}
                mirrorSize={mirrorSize}
                crossOrigin={crossOrigin}
                imgStyle={{
                    maxWidth: '95vw',
                    maxHeight: '95vh',
                    display: 'block',
                }}
            />
        );
    }

    return createPortal(
        <div className="fs-viewer" onClick={onClose} onContextMenu={(e) => e.preventDefault()} role="dialog" aria-modal="true">
            <div className="fs-toolbar" onClick={(e) => e.stopPropagation()}>
                {toolButton}
                <button
                    type="button"
                    className="fs-icon-btn"
                    onClick={onClose}
                    aria-label="關閉"
                    title="關閉 (Esc)"
                >
                    <Icon.x size={18} />
                </button>
            </div>
            <div className="fs-stage" onClick={(e) => e.stopPropagation()}>
                {stageContent}
            </div>
        </div>,
        document.body,
    );
};

export { FullscreenViewer };
