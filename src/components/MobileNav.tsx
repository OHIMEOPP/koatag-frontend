import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Icon } from './Icon';
import { NAV } from './Sidebar';
import { isAdmin, logout } from 'services/auth.service';
import { isDesktop, downloadDesktopApp } from 'utils/desktop';

// 底部固定的三個分頁 其餘放進個人資料的上拉選單
const TABS = [
  { to: '/main/front_page',  label: '首頁', icon: 'home' as const },
  { to: '/main/image_area',  label: '圖庫', icon: 'gallery' as const },
  { to: '/main/upload_area', label: '上傳', icon: 'upload' as const },
];

export const MobileNav: React.FC = () => {
  const location = useLocation();
  const [open, setOpen] = useState(false);

  const userRaw = localStorage.getItem('user');
  const user = userRaw ? JSON.parse(userRaw) : null;
  const account: string = user?.account ?? 'guest';
  const initial = account.slice(0, 2).toUpperCase();
  const desktop = isDesktop();

  // 頭像網址由首頁 ProfileHero 存進 localStorage 沒有就顯示縮寫
  const icon = localStorage.getItem('icon');
  let avatarStyle: React.CSSProperties | undefined;
  if (icon) {
    avatarStyle = { backgroundImage: `url(${icon})`, backgroundSize: 'cover', backgroundPosition: 'center' };
  }

  // 換頁就收起選單
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const tabPaths: string[] = [];
  for (const t of TABS) {
    tabPaths.push(t.to);
  }

  // 選單內容 去掉底部已有的分頁和最上方的個人資料
  const sections = [];
  for (const sec of NAV) {
    if (desktop && sec.section === '雲端硬碟') {
      continue;
    }
    const items = [];
    for (const item of sec.items) {
      if (item.desktopOnly && !desktop) {
        continue;
      }
      if (!item.placeholder && tabPaths.includes(item.to)) {
        continue;
      }
      if (item.label === '個人資料') {
        continue;
      }
      items.push(item);
    }
    sections.push({ section: sec.section, items });
  }

  let profileTo = '/main/front_page';
  for (const sec of NAV) {
    for (const item of sec.items) {
      if (item.label === '個人資料') {
        profileTo = item.to;
      }
    }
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
    <>
      {open && <div className="mnav-backdrop" onClick={() => setOpen(false)} />}

      <div className={`mnav-sheet ${open ? 'open' : ''}`} aria-hidden={!open}>
        <div className="mnav-grip" onClick={() => setOpen(false)} />
        <Link className="mnav-profile" to={profileTo} onClick={() => setOpen(false)}>
          <div className="user-avatar" style={avatarStyle}>{!icon && initial}</div>
          <div className="side-foot-text">
            <div className="user-name">{account}</div>
            <div className="user-meta">個人資料</div>
          </div>
          <Icon.chevronRight className="mnav-profile-arrow" />
        </Link>

        {sections.map((sec) => (
          <div key={sec.section}>
            {sec.items.length > 0 && <div className="side-section">{sec.section}</div>}
            {sec.items.map((item) => {
              const I = Icon[item.icon];
              const active = !item.placeholder && location.pathname === item.to;
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className={`nav-item ${active ? 'active' : ''}`}
                  onClick={() => setOpen(false)}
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
                onClick={() => setOpen(false)}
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
      </div>

      <nav className="mnav">
        {TABS.map((t) => {
          const I = Icon[t.icon];
          const active = !open && location.pathname === t.to;
          return (
            <Link key={t.to} to={t.to} className={`mnav-tab ${active ? 'active' : ''}`}>
              <I className="mnav-icon" />
              {/* <span>{t.label}</span> */}
            </Link>
          );
        })}
        <button
          type="button"
          className={`mnav-tab ${open ? 'active' : ''}`}
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
        >
          <span className="mnav-avatar" style={avatarStyle}>{!icon && initial}</span>
          {/* <span>個人資料</span> */}
        </button>
      </nav>
    </>
  );
};
