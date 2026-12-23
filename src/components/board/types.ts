// rotation 是整塊黑板在畫面上轉的角度
export type BoardView = { x: number; y: number; zoom: number; rotation: number };

// x、y 是圖片中心點在黑板上的座標，scale 相對原圖尺寸
export type BoardItem = {
  id: string;
  kind: 'koatag' | 'file' | 'url';
  image_id?: number;
  path?: string;
  url?: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  z: number;
};

// 畫面座標換成黑板座標，黑板是先縮放再旋轉再平移
export function screenToBoard(view: BoardView, screenX: number, screenY: number): { x: number; y: number } {
  const rad = view.rotation * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = (screenX - view.x) / view.zoom;
  const dy = (screenY - view.y) / view.zoom;
  return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
}

// 要讓黑板上某一點落在畫面某個位置時，黑板原點該放在哪
export function originFor(
  screen: { x: number; y: number },
  board: { x: number; y: number },
  zoom: number,
  rotation: number,
): { x: number; y: number } {
  const rad = rotation * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const bx = board.x * zoom;
  const by = board.y * zoom;
  return { x: screen.x - (bx * cos - by * sin), y: screen.y - (bx * sin + by * cos) };
}
