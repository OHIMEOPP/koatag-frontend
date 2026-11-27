import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Icon } from './Icon';
import { QuotaIndicator } from './drive';
import { isAdmin, logout } from 'services/auth.service';
import { isDesktop, downloadDesktopApp } from 'utils/desktop';

interface SidebarProps {
  collapsed: boolean;
}

type IconName = keyof typeof Icon;

export interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  badge?: string;
  // placeholder = nav item exists in design but underlying feature/page isn't built;
  // routes to front_page or no-op so it doesn't 404, never renders as active.
  placeholder?: boolean;
  // 只在桌面版顯示
  desktopOnly?: boolean;
}

// 手機版 MobileNav 也讀這份
export const NAV: Array<{ section: string; items: NavItem[] }> = [
  {
    section: '媒體',
    items: [
      { to: '/main/front_page',  label: '首頁',     icon: 'home' },
      { to: '/main/image_area',  label: '圖庫',     icon: 'gallery', badge: '1,716' },
      { to: '/main/upload_area', label: '上傳',     icon: 'upload' },
      { to: '/main/bookmarks',   label: 'X 書籤',   icon: 'bookmark' },
      { to: '/main/board',       label: '黑板',     icon: 'image',   desktopOnly: true },
      { to: '/main/front_page',  label: '我的最愛',  icon: 'heart',   badge: '184', placeholder: true },
    ],
  },
  {
    section: '雲端硬碟',
    items: [
      { to: '/main/drive',           label: 'Drive',     icon: 'cloud' },
      { to: '/main/drive/shared/in', label: '共享給我',  icon: 'inbox' },
      { to: '/main/drive/shared/out',label: '我的分享',  icon: 'link' },
      { to: '/main/drive/trash',     label: '垃圾桶',    icon: 'trash' },
    ],
  },
  {
    section: '管理',
    items: [
      { to: '/main/front_page', label: '標籤',     icon: 'tag',     placeholder: true },
      { to: '/main/history',    label: '瀏覽紀錄', icon: 'history' },
      { to: '/main/front_page', label: '隱私',     icon: 'shield',  placeholder: true },
    ],
  },
  {
    section: '帳號',
    items: [
      { to: '/main/front_page', label: '個人資料', icon: 'user',     placeholder: true },
      { to: '/main/front_page', label: '設定',     icon: 'settings', placeholder: true },
      { to: '/main/feedback',   label: '回報',     icon: 'feedback' },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({ collapsed }) => {
  const location = useLocation();
  const userRaw = localStorage.getItem('user');
  const user = userRaw ? JSON.parse(userRaw) : null;
  const account: string = user?.account ?? 'guest';
  const initial = account.slice(0, 2).toUpperCase();

  // 頭像網址由首頁 ProfileHero 存進 localStorage 沒有就顯示縮寫
  const icon = localStorage.getItem('icon');
  let avatarStyle: React.CSSProperties | undefined;
  if (icon) {
    avatarStyle = { backgroundImage: `url(${icon})`, backgroundSize: 'cover', backgroundPosition: 'center' };
  }

  // 桌面版先不接雲端硬碟
  const desktop = isDesktop();
  const sections = [];
  for (const sec of NAV) {
    if (desktop && sec.section === '雲端硬碟') {
      continue;
    }
    sections.push(sec);
  }

  const handleLogout = async (e: React.MouseEvent) => {
    e.preventDefault();
    await logout();
  };

  const handleDownload = async (e: React.MouseEvent) => {
    e.preventDefault();
    await downloadDesktopApp();
  };

  return (
    <aside className="side">
      <Link className="side-brand" to="/main/front_page">
        <div className="brand-mark">K</div>
        <div>
          <div className="brand-text">KOATAG</div>
          <div className="brand-text-2">v3 · CINEMATIC</div>
        </div>
      </Link>
      <nav className="side-nav">
        {sections.map((sec) => (
          <div key={sec.section}>
            <div className="side-section">{sec.section}</div>
            {sec.items.map((item) => {
              if (item.desktopOnly && !desktop) {
                return null;
              }
              const I = Icon[item.icon];
              const active = !item.placeholder && location.pathname === item.to;
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className={`nav-item ${active ? 'active' : ''}`}
                >
                  <I className="nav-icon" />
                  <span className="nav-label">{item.label}</span>
                  {item.badge && <span className="nav-badge">{item.badge}</span>}
                </Link>
              );
            })}
            {sec.section === '管理' && isAdmin() && (
              <Link
                to="/main/admin/users"
                className={`nav-item ${location.pathname === '/main/admin/users' ? 'active' : ''}`}
              >
                <Icon.userManage className="nav-icon" />
                <span className="nav-label">帳號管理</span>
              </Link>
            )}
            {sec.section === '帳號' && !desktop && (
              <a href="#" onClick={handleDownload} className="nav-item">
                <Icon.download className="nav-icon" />
                <span className="nav-label">下載桌面版</span>
              </a>
            )}
            {sec.section === '帳號' && (
              <a href="#" onClick={handleLogout} className="nav-item">
                <Icon.logout className="nav-icon" />
                <span className="nav-label">登出</span>
              </a>
            )}
          </div>
        ))}
      </nav>
      <div className="side-foot">
        {!desktop && <QuotaIndicator />}
        <div className="user-card">
          <div className="user-avatar" style={avatarStyle}>{!icon && initial}</div>
          <div className="side-foot-text">
            <div className="user-name">{account}</div>
            <div className="user-meta">Pro · 1,716 張</div>
          </div>
        </div>
      </div>
    </aside>
  );
};
