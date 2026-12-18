import React, { useEffect, useRef, useState } from 'react';
import Konva from 'konva';
import { Stage, Layer, Transformer } from 'react-konva';
import { BoardImage } from './BoardImage';
import { BoardItem, BoardView } from './types';

type Props = {
  view: BoardView;
  items: BoardItem[];
  selectedId: string | null;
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
const GRID = 40;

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
export const BoardCanvas: React.FC<Props> = ({ view, items, selectedId, onViewChange, onSelect, onItemChange, onSizeChange, onDrop, onContextMenu, onPointerMove }) => {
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
  // 縮放拖曳開始時的游標位置、該點的黑板座標和當時的縮放
  const zoomDragRef = useRef<{
    startX: number;
    pointer: { x: number; y: number };
    boardPoint: { x: number; y: number };
    startZoom: number;
  } | null>(null);

  // Ctrl+Space 一起按住時，拖曳是縮放
  const zoomMode = spaceHeld && ctrlHeld;

  // 按住空白鍵時拖哪裡都是移動黑板
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      setCtrlHeld(e.ctrlKey);
      if (e.code !== 'Space' || isTypingTarget(e.target)) {
        return;
      }
      e.preventDefault();
      setSpaceHeld(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      setCtrlHeld(e.ctrlKey);
      if (e.code !== 'Space') {
        return;
      }
      setSpaceHeld(false);
    };
    const onBlur = () => {
      setSpaceHeld(false);
      setCtrlHeld(false);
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
      onViewChange({
        x: drag.pointer.x - drag.boardPoint.x * zoom,
        y: drag.pointer.y - drag.boardPoint.y * zoom,
        zoom: zoom,
      });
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
    if (selectedId) {
      node = stage.findOne('#' + selectedId);
    }
    if (node) {
      transformer.nodes([node]);
    } else {
      transformer.nodes([]);
    }
  }, [selectedId, items]);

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
    const pointX = (pointer.x - view.x) / view.zoom;
    const pointY = (pointer.y - view.y) / view.zoom;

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

    onViewChange({
      x: pointer.x - pointX * zoom,
      y: pointer.y - pointY * zoom,
      zoom: zoom,
    });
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
    onViewChange({ x: stage.x(), y: stage.y(), zoom: view.zoom });
  };

  // 記住游標在不在圖上，決定游標樣式
  const onStageMouseMove = (e: Konva.KonvaEventObject<MouseEvent>) => {
    setOverImage(e.target !== e.target.getStage());
  };

  // 按住 Ctrl+Space 時按下去開始縮放；平常點空白處取消選取，按住空白鍵平移時不算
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
        boardPoint: {
          x: (pointer.x - view.x) / view.zoom,
          y: (pointer.y - view.y) / view.zoom,
        },
        startZoom: view.zoom,
      };
      setZoomDragging(true);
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
    onPointerMove({
      x: (e.clientX - rect.left - view.x) / view.zoom,
      y: (e.clientY - rect.top - view.y) / view.zoom,
    });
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
    const x = (e.clientX - rect.left - view.x) / view.zoom;
    const y = (e.clientY - rect.top - view.y) / view.zoom;
    onDrop(e.dataTransfer, { x: x, y: y });
  };

  // 疊放順序照 z 由小到大畫
  const sorted = [...items].sort((a, b) => a.z - b.z);

  // 背景點點跟著平移縮放
  const gridSize = GRID * view.zoom;
  const areaStyle: React.CSSProperties = {
    backgroundSize: `${gridSize}px ${gridSize}px`,
    backgroundPosition: `${view.x}px ${view.y}px`,
  };
  // 空白處箭頭、圖上四向箭頭，拖黑板時是手，縮放時是放大鏡
  if (zoomMode || zoomDragging) {
    areaStyle.cursor = 'zoom-in';
  } else if (panning) {
    areaStyle.cursor = 'grabbing';
  } else if (spaceHeld) {
    areaStyle.cursor = 'grab';
  } else if (overImage) {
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
      {size.width > 0 && (
        <Stage
          ref={stageRef}
          width={size.width}
          height={size.height}
          x={view.x}
          y={view.y}
          scaleX={view.zoom}
          scaleY={view.zoom}
          draggable={!zoomMode && !zoomDragging}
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
              <BoardImage key={item.id} item={item} onSelect={onSelect} onChange={onItemChange} />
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
