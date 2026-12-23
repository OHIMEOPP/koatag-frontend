const SHEET_ID = 'print-sheet';
const PAGE_STYLE_ID = 'print-page-size';
const PRINTING_CLASS = 'printing-image';

function removeSheet() {
  const old = document.getElementById(SHEET_ID);
  if (old) old.remove();
  const oldStyle = document.getElementById(PAGE_STYLE_ID);
  if (oldStyle) oldStyle.remove();
  document.documentElement.classList.remove(PRINTING_CLASS);
}

// 頁面比例跟圖片一樣 並在 A4 裡等比放到最大 橫圖用橫向 直圖用直向
// 存 PDF 沒有白邊 接印表機會填滿紙張 100% 縮放也不會被裁
function setPageSize(width: number, height: number) {
  const longSide = 297;
  const shortSide = 210;
  let pageWidth;
  let pageHeight;
  if (width >= height) {
    pageWidth = longSide;
    pageHeight = longSide * height / width;
    if (pageHeight > shortSide) {
      pageHeight = shortSide;
      pageWidth = shortSide * width / height;
    }
  } else {
    pageHeight = longSide;
    pageWidth = longSide * width / height;
    if (pageWidth > shortSide) {
      pageWidth = shortSide;
      pageHeight = shortSide * height / width;
    }
  }
  pageWidth = Math.round(pageWidth * 10) / 10;
  pageHeight = Math.round(pageHeight * 10) / 10;
  const style = document.createElement('style');
  style.id = PAGE_STYLE_ID;
  style.textContent = `@page { size: ${pageWidth}mm ${pageHeight}mm; margin: 0; }`;
  document.head.appendChild(style);
}

// 只印一張圖 頁面其他內容在列印時隱藏 樣式見 _print.scss
// 用目前頁面印而不是 iframe 因為 iPhone Safari 對 iframe 列印會印到整頁
export const printImage = (src: string, alt = ''): void => {
  removeSheet();

  const sheet = document.createElement('div');
  sheet.id = SHEET_ID;
  const img = document.createElement('img');
  img.alt = alt;
  sheet.appendChild(img);
  document.body.appendChild(sheet);
  document.documentElement.classList.add(PRINTING_CLASS);

  const cleanup = () => {
    window.removeEventListener('afterprint', cleanup);
    removeSheet();
  };
  window.addEventListener('afterprint', cleanup);

  // 圖載入完才叫列印 不然預覽會是空白
  img.onload = () => {
    setPageSize(img.naturalWidth, img.naturalHeight);
    window.print();
  };
  img.onerror = cleanup;
  img.src = src;
};
