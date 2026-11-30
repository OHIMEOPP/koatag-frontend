import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import React, { Suspense, lazy, useEffect } from 'react';
import { Tooltip } from 'react-tooltip';
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { isDesktop } from 'utils/desktop';

import LayOut from './LayOut';
import { Image_area, Image_page, Upload_area, Front_page, History, Tags, Bookmarks, Board, Feedback, AdminUsers, NotFound } from 'pages'

import './style/style.scss'
import './style/message/message.scss'
import './style/main.scss';
import './style/v3/index.scss';


import { AppShell, MetaHead, PATH_LABELS } from 'components';
import { UpdateChecker } from 'components/UpdateChecker';
import { RequireKeys } from 'components/drive';
import { getFilePath } from 'utils';
import { fetchIcon } from 'services/image.service';
import { isAdmin } from 'services/auth.service';

// Drive 走 lazy load — feature 較大且不是每個 user 必進入
const DrivePage = lazy(() => import('pages/drive/DrivePage'));
// R4 #3 — change-password 頁（自願改 + id=1,2 首登強制 gate 共用）
const ChangePasswordPage = lazy(() => import('pages/settings/ChangePasswordPage'));

const defaultBg = `/backgroundImg.jpg`;

const Main = () => {
    const navigate = useNavigate();
    const location = useLocation();

    // 分頁標題跟著目前頁面 沒對照到的只顯示 KOATAG
    let pageTitle = 'KOATAG';
    if (PATH_LABELS[location.pathname]) {
        pageTitle = PATH_LABELS[location.pathname] + ' - KOATAG';
    }

    // 桌面版主視窗收到 koatag:// 匯入時切到黑板頁，黑板載好會自己去拿圖
    // APP 被連結叫起來時通知比這裡早到，所以開頭也查一次有沒有排隊的
    useEffect(() => {
        if (!isDesktop()) {
            return;
        }
        invoke<number>('count_board_imports', { label: 'main' }).then((count) => {
            if (count > 0) {
                navigate('/main/board');
            }
        });
        const unlisten = getCurrentWebviewWindow().listen('board-import', () => {
            navigate('/main/board');
        });
        return () => {
            unlisten.then((off) => off());
        };
    }, [navigate]);

    useEffect(() => {
        // 登入後不 reload，掛載時才讀 user_id
        const user_id: string = localStorage.getItem('user_id') || '0';
        const backGoundImage = localStorage.getItem('backGoundImage');
        if (backGoundImage) {
            document.body.style.backgroundImage = `url(${getFilePath(user_id, backGoundImage)})`;
            return;
        };

        fetchIcon('check_img_type', 'backGoundImage')
            .then(response => {
                const imgPath = response?.result?.img_path;
                if (!imgPath) {
                    document.body.style.backgroundImage = `url(${defaultBg})`;
                    return;
                }
                const BGImage = new Image();
                BGImage.src = getFilePath(user_id, imgPath);
                BGImage.onload = () => {
                    localStorage.setItem('backGoundImage', imgPath)
                    document.body.style.backgroundImage = `url(${getFilePath(user_id, imgPath)})`;
                }
                BGImage.onerror = () => {
                    document.body.style.backgroundImage = `url(${defaultBg})`;
                }
            })

    }, []);

    return (
        <>
            <MetaHead
                title={pageTitle}
                description="這是一個標籤圖片網站"
                favicon="/favicon.ico"
            />
            <AppShell>
                <LayOut>
                    <Routes>
                        <Route path="front_page"  element={<Front_page />} />
                        <Route path="upload_area" element={<Upload_area />} />
                        <Route path="image_area"  element={<Image_area />} />
                        <Route path="image_page"  element={<Image_page />} />
                        <Route path="history"     element={<History />} />
                        <Route path="tags"        element={<Tags />} />
                        <Route path="bookmarks"   element={<Bookmarks />} />
                        <Route path="board"       element={<Board />} />
                        <Route path="feedback"    element={<Feedback />} />
                        <Route path="drive/*"     element={
                          <Suspense fallback={<div className="drive-loading">載入中…</div>}>
                            {/* R2 #4 cutover — force-re-login gate at the Drive
                                boundary: refresh washes in-memory E2EE keys, so
                                guard every encrypted write/decrypt with a re-login. */}
                            <RequireKeys>
                              <DrivePage />
                            </RequireKeys>
                          </Suspense>
                        } />
                        <Route path="settings/password" element={
                          <Suspense fallback={<div className="drive-loading">載入中…</div>}>
                            <ChangePasswordPage />
                          </Suspense>
                        } />
                        {/* 不是 admin 跟網址不存在一樣顯示找不到頁面 */}
                        <Route path="admin/users" element={isAdmin() ? <AdminUsers /> : <NotFound />} />
                        <Route path=""            element={<Navigate to="front_page" replace />} />
                        <Route path="*"           element={<NotFound />} />
                    </Routes>
                </LayOut>
            </AppShell>
            <Tooltip style={{ zIndex: 999 }} id="tooltip" />
            <UpdateChecker />
        </>
    );
}
export default Main;
