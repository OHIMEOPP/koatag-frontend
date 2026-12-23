import React, { useEffect, useRef, useState } from 'react';
import Konva from 'konva';
import { Stage, Layer, Transformer } from 'react-konva';
import { BoardImage } from './BoardImage';
import { BoardItem, BoardView, originFor, screenToBoard } from './types';

type Props = {
  view: BoardView;
  items: BoardItem[];
  selectedId: string | null;
  // 整塊黑板鎖定，圖片不能拖、縮放、旋轉
  locked: boolean;
  onViewChange: (view: BoardView) => void;
  onSelect: (id: string | null) => void;
  onItemChange: (item: BoardItem) => void;
  onSizeChange: (size: { width: number; height: number }) => void;
  onDrop: (data: DataTransfer, point: { x: number; y: number }) => void;
  onContextMenu: (id: string, clientX: number, clientY: number) => void;
  // 滑鼠在黑板上的座標，離開黑板時是 null，貼上時用
  onPointerMove: (point: { x: number; y: number } | null) => void;
};

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 5;
const ZOOM_STEP = 1.1;
// Ctrl+Space 拖曳縮放：往右拖 100px 約放大 2.2 倍
const ZOOM_DRAG_SPEED = 0.008;
// Shift+Space 拖曳旋轉：游標繞按下點轉幾度黑板就轉幾度，靠近 90 度倍數 4 度內吸過去
// 游標離按下點不到這個距離時角度不準，先不轉
const ROTATE_DEAD_ZONE = 10;
const ROTATE_SNAP = 4;
// 旋轉模式下兩次按下間隔與距離在這之內算點兩下，點兩下轉正
const DOUBLE_CLICK_MS = 350;
const DOUBLE_CLICK_PX = 6;
const GRID = 40;
// 旋轉用的環形箭頭游標，熱點在中心
const ROTATE_CURSOR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">'
  + '<g fill="none" stroke-linecap="round" stroke-linejoin="round">'
  + '<path d="M19 12a7 7 0 1 1-2.05-4.95" stroke="#000" stroke-width="4"/>'
  + '<path d="M17.5 3.5v4h-4" stroke="#000" stroke-width="4"/>'
  + '<path d="M19 12a7 7 0 1 1-2.05-4.95" stroke="#fff" stroke-width="2"/>'
  + '<path d="M17.5 3.5v4h-4" stroke="#fff" stroke-width="2"/>'
  + '</g></svg>';
const ROTATE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(ROTATE_CURSOR_SVG)}") 12 12, ew-resize`;

// 角度收在 -180 到 180，靠近 90 度倍數就吸過去
function normalizeRotation(deg: number): number {
  let r = deg % 360;
  if (r > 180) {
    r -= 360;
  }
  if (r <= -180) {
    r += 360;
  }
  const snapped = Math.round(r / 90) * 90;
  if (Math.abs(r - snapped) < ROTATE_SNAP) {
    r = snapped === -180 ? 180 : snapped;
  }
  return r;
}

// 焦點在輸入框時空白鍵是打字用的
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable) {
    return true;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

// 黑板畫布，拖空白處平移，滾輪以游標為中心縮放
export const BoardCanvas: React.FC<Props> = ({ view, items, selectedId, locked, onViewChange, onSelect, onItemChange, onSizeChange, onDrop, onContextMenu, onPointerMove }) => {
  const areaRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const transformerRef = useRef<Konva.Transformer>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [dragOver, setDragOver] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [panning, setPanning] = useState(false);
  const [overImage, setOverImage] = useState(false);
  const [ctrlHeld, setCtrlHeld] = useState(false);
  const [zoomDragging, setZoomDragging] = useState(false);
  const [shiftHeld, setShiftHeld] = useState(false);
  const [rotateDragging, setRotateDragging] = useState(false);
  // 旋轉拖曳：按下時的螢幕座標、當時的角度與縮放、按下的位置和該點的黑板座標
  // baseAngle 是游標第一次離開不轉區時相對按下點的角度，還沒離開是 null
  const rotateDragRef = useRef<{
    startClientX: number;
    startClientY: number;
    baseAngle: number | null;
    startRotation: number;
    zoom: number;
    center: { x: number; y: number };
    boardCenter: { x: number; y: number };
  } | null>(null);
  // 縮放拖曳開始時的游標位置、該點的黑板座標和當時的縮放
  const zoomDragRef = useRef<{
    startX: number;
    pointer: { x: number; y: number };
    boardPoint: { x: number; y: number };
    startZoom: number;
  } | null>(null);
  // 旋轉模式上一次按下的時間與位置，判斷點兩下用
  const lastRotateDownRef = useRef<{ time: number; x: number; y: number } | null>(null);

  // Ctrl+Space 一起按住時，拖曳是縮放
  const zoomMode = spaceHeld && ctrlHeld;
  // Shift+Space 一起按住時，拖曳是旋轉整塊黑板
  const rotateMode = spaceHeld && shiftHeld && !ctrlHeld;

  // 按住空白鍵時拖哪裡都是移動黑板
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      setCtrlHeld(e.ctrlKey);
      setShiftHeld(e.shiftKey);
      if (e.code !== 'Space' || isTypingTarget(e.target)) {
        return;
      }
      e.preventDefault();
      setSpaceHeld(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      setCtrlHeld(e.ctrlKey);
      setShiftHeld(e.shiftKey);
      if (e.code !== 'Space') {
        return;
      }
      setSpaceHeld(false);
    };
    const onBlur = () => {
      setSpaceHeld(false);
      setCtrlHeld(false);
      setShiftHeld(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // 縮放拖曳中：左右移動決定縮放，按下的那一點留在原處，放開結束
  // 用 pointer 事件，滑鼠和電繪板的筆都收得到
  useEffect(() => {
    if (!zoomDragging) {
      return;
    }
    const onMove = (e: PointerEvent) => {
      const drag = zoomDragRef.current;
      if (!drag) {
        return;
      }
      let zoom = drag.startZoom * Math.exp((e.clientX - drag.startX) * ZOOM_DRAG_SPEED);
      if (zoom < MIN_ZOOM) {
        zoom = MIN_ZOOM;
      }
      if (zoom > MAX_ZOOM) {
        zoom = MAX_ZOOM;
      }
      const origin = originFor(drag.pointer, drag.boardPoint, zoom, view.rotation);
      onViewChange({ x: origin.x, y: origin.y, zoom: zoom, rotation: view.rotation });
    };
    const onUp = () => {
      zoomDragRef.current = null;
      setZoomDragging(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomDragging]);

  // 旋轉拖曳中：游標繞按下點轉的角度就是黑板轉的角度，繞按下的那一點轉，放開結束
  useEffect(() => {
    if (!rotateDragging) {
      return;
    }
    const onMove = (e: PointerEvent) => {
      const drag = rotateDragRef.current;
      if (!drag) {
        return;
      }
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      if (Math.sqrt(dx * dx + dy * dy) < ROTATE_DEAD_ZONE) {
        return;
      }
      const angle = Math.atan2(dy, dx) * 180 / Math.PI;
      if (drag.baseAngle === null) {
        drag.baseAngle = angle;
        return;
      }
      const rotation = normalizeRotation(drag.startRotation + angle - drag.baseAngle);
      const origin = originFor(drag.center, drag.boardCenter, drag.zoom, rotation);
      onViewChange({ x: origin.x, y: origin.y, zoom: drag.zoom, rotation: rotation });
    };
    const onUp = () => {
      rotateDragRef.current = null;
      setRotateDragging(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rotateDragging]);

  // 畫布跟著外框大小走
  useEffect(() => {
    const area = areaRef.current;
    if (!area) {
      return;
    }
    const observer = new ResizeObserver(() => {
      const next = { width: area.clientWidth, height: area.clientHeight };
      setSize(next);
      onSizeChange(next);
    });
    observer.observe(area);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 選取框套到選中的圖
  useEffect(() => {
    const transformer = transformerRef.current;
    const stage = stageRef.current;
    if (!transformer || !stage) {
      return;
    }
    let node = null;
    if (selectedId && !locked) {
      node = stage.findOne('#' + selectedId);
    }
    if (node) {
      transformer.nodes([node]);
    } else {
      transformer.nodes([]);
    }
  }, [selectedId, items, locked]);

  const onWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = e.target.getStage();
    if (!stage) {
      return;
    }
    const pointer = stage.getPointerPosition();
    if (!pointer) {
      return;
    }

    // 游標底下那一點在黑板上的座標，縮放後要留在游標底下
    const point = screenToBoard(view, pointer.x, pointer.y);

    let zoom = view.zoom / ZOOM_STEP;
    if (e.evt.deltaY < 0) {
      zoom = view.zoom * ZOOM_STEP;
    }
    if (zoom < MIN_ZOOM) {
      zoom = MIN_ZOOM;
    }
    if (zoom > MAX_ZOOM) {
      zoom = MAX_ZOOM;
    }

    const origin = originFor(pointer, point, zoom, view.rotation);
    onViewChange({ x: origin.x, y: origin.y, zoom: zoom, rotation: view.rotation });
  };

  // 拖整塊黑板時游標換成抓住
  const onDragStart = (e: Konva.KonvaEventObject<DragEvent>) => {
    if (e.target === e.target.getStage()) {
      setPanning(true);
    }
  };

  const onDragEnd = (e: Konva.KonvaEventObject<DragEvent>) => {
    if (e.target === e.target.getStage()) {
      setPanning(false);
    }
  };

  // 只處理拖整塊黑板，拖圖片的事件不算
  const onDragMove = (e: Konva.KonvaEventObject<DragEvent>) => {
    const stage = e.target.getStage();
    if (e.target !== stage || !stage) {
      return;
    }
    onViewChange({ x: stage.x(), y: stage.y(), zoom: view.zoom, rotation: view.rotation });
  };

  // 記住游標在不在圖上，決定游標樣式
  const onStageMouseMove = (e: Konva.KonvaEventObject<MouseEvent>) => {
    setOverImage(e.target !== e.target.getStage());
  };

  // 按住 Ctrl+Space 時按下去開始縮放，Shift+Space 開始旋轉
  // 平常點空白處取消選取，按住空白鍵平移時不算
  // 用 pointer 事件，滑鼠和電繪板的筆都收得到
  const onPointerDown = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (zoomMode) {
      const stage = e.target.getStage();
      const pointer = stage ? stage.getPointerPosition() : null;
      if (!pointer) {
        return;
      }
      zoomDragRef.current = {
        startX: e.evt.clientX,
        pointer: pointer,
        boardPoint: screenToBoard(view, pointer.x, pointer.y),
        startZoom: view.zoom,
      };
      setZoomDragging(true);
      return;
    }
    if (rotateMode) {
      const stage = e.target.getStage();
      const center = stage ? stage.getPointerPosition() : null;
      if (!center) {
        return;
      }
      // 點兩下轉正，點的那一點留在原處
      const now = Date.now();
      const last = lastRotateDownRef.current;
      if (last && now - last.time < DOUBLE_CLICK_MS
        && Math.abs(center.x - last.x) < DOUBLE_CLICK_PX && Math.abs(center.y - last.y) < DOUBLE_CLICK_PX) {
        lastRotateDownRef.current = null;
        const origin = originFor(center, screenToBoard(view, center.x, center.y), view.zoom, 0);
        onViewChange({ x: origin.x, y: origin.y, zoom: view.zoom, rotation: 0 });
        return;
      }
      lastRotateDownRef.current = { time: now, x: center.x, y: center.y };
      rotateDragRef.current = {
        startClientX: e.evt.clientX,
        startClientY: e.evt.clientY,
        baseAngle: null,
        startRotation: view.rotation,
        zoom: view.zoom,
        center: center,
        boardCenter: screenToBoard(view, center.x, center.y),
      };
      setRotateDragging(true);
      return;
    }
    if (spaceHeld) {
      return;
    }
    if (e.target === e.target.getStage()) {
      onSelect(null);
    }
  };

  // 黑板上一律不出 WebView 原本的右鍵選單，點在圖上才開自己的
  const onStageContextMenu = (e: Konva.KonvaEventObject<PointerEvent>) => {
    e.evt.preventDefault();
    const stage = e.target.getStage();
    // 遺失佔位框點到的是裡面的框或文字，往上找有 id 的那層
    let node: Konva.Node | null = e.target;
    while (node && node !== stage) {
      if (node.id()) {
        onContextMenu(node.id(), e.evt.clientX, e.evt.clientY);
        return;
      }
      node = node.getParent();
    }
  };

  // 拖東西進來時要擋掉預設行為才收得到 drop
  const onAreaDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setDragOver(true);
  };

  const onAreaDragLeave = () => {
    setDragOver(false);
  };

  // 換算成黑板座標回報給頁面
  const onAreaMouseMove = (e: React.MouseEvent) => {
    const area = areaRef.current;
    if (!area) {
      return;
    }
    const rect = area.getBoundingClientRect();
    onPointerMove(screenToBoard(view, e.clientX - rect.left, e.clientY - rect.top));
  };

  // 放開的位置換算成黑板座標
  const onAreaDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const area = areaRef.current;
    if (!area) {
      return;
    }
    const rect = area.getBoundingClientRect();
    onDrop(e.dataTransfer, screenToBoard(view, e.clientX - rect.left, e.clientY - rect.top));
  };

  // 疊放順序照 z 由小到大畫
  const sorted = [...items].sort((a, b) => a.z - b.z);

  // 背景點點那層是邊長為畫面對角線的正方形，繞畫面中心轉
  // 點點位置換算到那層自己的座標，才會跟黑板對齊
  const gridSize = GRID * view.zoom;
  const gridSide = Math.ceil(Math.sqrt(size.width * size.width + size.height * size.height));
  const gridRad = view.rotation * Math.PI / 180;
  const gridDx = view.x - size.width / 2;
  const gridDy = view.y - size.height / 2;
  const gridStyle: React.CSSProperties = {
    width: gridSide,
    height: gridSide,
    left: size.width / 2 - gridSide / 2,
    top: size.height / 2 - gridSide / 2,
    transform: `rotate(${view.rotation}deg)`,
    backgroundSize: `${gridSize}px ${gridSize}px`,
    backgroundPosition: `${gridDx * Math.cos(gridRad) + gridDy * Math.sin(gridRad) + gridSide / 2}px `
      + `${-gridDx * Math.sin(gridRad) + gridDy * Math.cos(gridRad) + gridSide / 2}px`,
  };
  const areaStyle: React.CSSProperties = {};
  // 空白處箭頭、圖上四向箭頭，拖黑板時是手，縮放時是放大鏡，旋轉時是環形箭頭
  // 鎖定時圖上不顯示四向箭頭
  if (zoomMode || zoomDragging) {
    areaStyle.cursor = 'zoom-in';
  } else if (rotateMode || rotateDragging) {
    areaStyle.cursor = ROTATE_CURSOR;
  } else if (panning) {
    areaStyle.cursor = 'grabbing';
  } else if (spaceHeld) {
    areaStyle.cursor = 'grab';
  } else if (overImage && !locked) {
    areaStyle.cursor = 'move';
  } else {
    areaStyle.cursor = 'default';
  }

  return (
    <div
      className={`board-area ${dragOver ? 'drag-over' : ''}`}
      ref={areaRef}
      style={areaStyle}
      onDragOver={onAreaDragOver}
      onDragLeave={onAreaDragLeave}
      onDrop={onAreaDrop}
      onMouseMove={onAreaMouseMove}
      onMouseLeave={() => {
        onPointerMove(null);
        setOverImage(false);
      }}
    >
      <div className="board-grid" style={gridStyle} />
      {size.width > 0 && (
        <Stage
          ref={stageRef}
          width={size.width}
          height={size.height}
          x={view.x}
          y={view.y}
          scaleX={view.zoom}
          scaleY={view.zoom}
          rotation={view.rotation}
          draggable={!zoomMode && !zoomDragging && !rotateMode && !rotateDragging}
          onWheel={onWheel}
          onDragStart={onDragStart}
          onDragMove={onDragMove}
          onDragEnd={onDragEnd}
          onPointerDown={onPointerDown}
          onMouseMove={onStageMouseMove}
          onContextMenu={onStageContextMenu}
        >
          <Layer listening={!spaceHeld}>
            {sorted.map((item) => (
              <BoardImage key={item.id} item={item} locked={locked} onSelect={onSelect} onChange={onItemChange} />
            ))}
            <Transformer
              ref={transformerRef}
              keepRatio
              enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']}
              rotationSnaps={[0, 90, 180, 270]}
              borderStroke="#e8b96a"
              anchorStroke="#e8b96a"
              anchorFill="#11141b"
              anchorSize={10}
              ignoreStroke
              boundBoxFunc={(oldBox, newBox) => {
                // 縮太小就不給縮
                if (Math.abs(newBox.width) < 20 || Math.abs(newBox.height) < 20) {
                  return oldBox;
                }
                return newBox;
              }}
            />
          </Layer>
        </Stage>
      )}
    </div>
  );
};
