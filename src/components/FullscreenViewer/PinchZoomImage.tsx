import React, { useEffect, useRef } from 'react';

interface PinchZoomImageProps {
    src: string;
    alt?: string;
    locked: boolean;
    crossOrigin?: "anonymous" | "use-credentials";
}

interface Point {
    x: number;
    y: number;
}

const MIN_SCALE = 1;
const MAX_SCALE = 5;

function distanceOf(a: Point, b: Point) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

function middleOf(a: Point, b: Point) {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function applyTransform(img: HTMLImageElement, scale: number, x: number, y: number) {
    img.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
}

// 手機全螢幕看圖 雙指縮放 放大後單指拖曳
// locked 時忽略所有手勢 畫面停在目前位置
const PinchZoomImage: React.FC<PinchZoomImageProps> = ({ src, alt = '', locked, crossOrigin }) => {
    const wrapRef = useRef<HTMLDivElement>(null);
    const imgRef = useRef<HTMLImageElement>(null);
    const lockedRef = useRef(locked);

    useEffect(() => {
        lockedRef.current = locked;
    }, [locked]);

    useEffect(() => {
        const wrap = wrapRef.current;
        const img = imgRef.current;
        if (!wrap || !img) return;

        const pointers = new Map<number, Point>();
        let scale = 1;
        let x = 0;
        let y = 0;
        // 手勢開始當下的狀態
        let startScale = 1;
        let startX = 0;
        let startY = 0;
        let startDistance = 0;
        let startMiddle: Point = { x: 0, y: 0 };
        let startPoint: Point = { x: 0, y: 0 };

        const beginGesture = () => {
            const list = Array.from(pointers.values());
            startScale = scale;
            startX = x;
            startY = y;
            if (list.length >= 2) {
                startDistance = distanceOf(list[0], list[1]);
                startMiddle = middleOf(list[0], list[1]);
            } else if (list.length === 1) {
                startPoint = list[0];
            }
        };

        const handleDown = (e: PointerEvent) => {
            if (lockedRef.current) return;
            wrap.setPointerCapture(e.pointerId);
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            beginGesture();
        };

        const handleMove = (e: PointerEvent) => {
            if (lockedRef.current) return;
            if (!pointers.has(e.pointerId)) return;
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const list = Array.from(pointers.values());

            if (list.length >= 2) {
                const nowDistance = distanceOf(list[0], list[1]);
                const nowMiddle = middleOf(list[0], list[1]);
                let nextScale = startScale * nowDistance / startDistance;
                if (nextScale < MIN_SCALE) nextScale = MIN_SCALE;
                if (nextScale > MAX_SCALE) nextScale = MAX_SCALE;

                // 讓起始雙指中心底下那一點 縮放後仍跟著雙指中心
                const rect = wrap.getBoundingClientRect();
                const centerX = rect.left + rect.width / 2;
                const centerY = rect.top + rect.height / 2;
                const localX = (startMiddle.x - centerX - startX) / startScale;
                const localY = (startMiddle.y - centerY - startY) / startScale;
                scale = nextScale;
                x = nowMiddle.x - centerX - localX * scale;
                y = nowMiddle.y - centerY - localY * scale;
            } else if (list.length === 1 && scale > 1) {
                x = startX + list[0].x - startPoint.x;
                y = startY + list[0].y - startPoint.y;
            }
            applyTransform(img, scale, x, y);
        };

        const handleUp = (e: PointerEvent) => {
            if (!pointers.has(e.pointerId)) return;
            pointers.delete(e.pointerId);
            // 縮回原尺寸時位置歸零
            if (scale <= 1) {
                scale = 1;
                x = 0;
                y = 0;
                applyTransform(img, scale, x, y);
            }
            beginGesture();
        };

        wrap.addEventListener('pointerdown', handleDown);
        wrap.addEventListener('pointermove', handleMove);
        wrap.addEventListener('pointerup', handleUp);
        wrap.addEventListener('pointercancel', handleUp);

        return () => {
            wrap.removeEventListener('pointerdown', handleDown);
            wrap.removeEventListener('pointermove', handleMove);
            wrap.removeEventListener('pointerup', handleUp);
            wrap.removeEventListener('pointercancel', handleUp);
        };
    }, [src]);

    return (
        <div ref={wrapRef} className="fs-pinch" onContextMenu={(e) => e.preventDefault()}>
            <img ref={imgRef} src={src} alt={alt} crossOrigin={crossOrigin} draggable={false} />
        </div>
    );
};

export { PinchZoomImage };
