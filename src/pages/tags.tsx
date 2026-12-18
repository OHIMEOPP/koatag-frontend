import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Data, TagData, TagEditor, Btn, Icon } from 'components';
import { getImageForFront } from 'services/pageInfo/front_page.service';
import { deleteTag } from 'services/tag.service';
import { $message, _dynamictagtype } from 'utils';

interface TagSection {
    id: string;
    group: string;
    label: string;
    items: TagData[];
}

const GROUP_TABS = [
    { id: 'all', label: '全部' },
    { id: 'character_tag', label: '人物' },
    { id: 'group_tag', label: '團體' },
    { id: 'artist_tag', label: '作者' },
    { id: 'another_tag', label: '其他' },
];

// 依人物團體作者分區 其他再按自訂分類拆開
function buildSections(tags: Data | undefined): TagSection[] {
    const sections: TagSection[] = [];
    if (!tags) {
        return sections;
    }
    sections.push({ id: 'character_tag', group: 'character_tag', label: '人物', items: tags.mainTags ?? [] });
    sections.push({ id: 'group_tag', group: 'group_tag', label: '團體', items: tags.secondaryTags ?? [] });
    sections.push({ id: 'artist_tag', group: 'artist_tag', label: '作者', items: tags.artistTags ?? [] });
    const types = tags.tagsType ?? [];
    const groupTags = tags.tagsGroup ?? [];
    for (let i = 0; i < types.length; i++) {
        const typeItems: TagData[] = [];
        for (let j = 0; j < groupTags.length; j++) {
            if (groupTags[j].type === types[i]) {
                typeItems.push(groupTags[j]);
            }
        }
        sections.push({ id: 'type:' + types[i], group: 'another_tag', label: '其他 · ' + types[i], items: typeItems });
    }
    sections.push({ id: 'uncategorized', group: 'another_tag', label: '其他 · 未分類', items: tags.UncategorizedTags ?? [] });
    return sections;
}

// 各分組標籤數 給分頁標籤上的數字用
function countByGroup(sections: TagSection[]): Record<string, number> {
    const count: Record<string, number> = { all: 0, character_tag: 0, group_tag: 0, artist_tag: 0, another_tag: 0 };
    for (let i = 0; i < sections.length; i++) {
        count[sections[i].group] += sections[i].items.length;
        count.all += sections[i].items.length;
    }
    return count;
}

// 依目前分組和關鍵字篩選 搜尋時沒命中的分區整個拿掉
function filterSections(sections: TagSection[], group: string, word: string): TagSection[] {
    const result: TagSection[] = [];
    for (let i = 0; i < sections.length; i++) {
        const section = sections[i];
        if (group !== 'all' && section.group !== group) {
            continue;
        }
        if (word === '') {
            result.push(section);
            continue;
        }
        const items: TagData[] = [];
        for (let j = 0; j < section.items.length; j++) {
            if (section.items[j].tag_name.toLowerCase().includes(word)) {
                items.push(section.items[j]);
            }
        }
        if (items.length > 0) {
            result.push({ ...section, items: items });
        }
    }
    return result;
}

// 標籤管理頁 依人物團體作者其他分區列出
// 點標籤到圖庫篩選 刪除模式下點標籤刪除
const Tags = () => {
    const navigate = useNavigate();
    const [tags, setTags] = useState<Data>();
    const [loading, setLoading] = useState(true);
    const [keyword, setKeyword] = useState('');
    const [activeGroup, setActiveGroup] = useState('all');
    const [deleteMode, setDeleteMode] = useState(false);
    const [showTagEditor, setShowTagEditor] = useState(false);

    const loadTags = () => {
        getImageForFront()
            .then((res) => setTags(res?.result))
            .catch((e) => console.error('getImageForFront failed', e))
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        loadTags();
    }, []);

    const word = keyword.trim().toLowerCase();
    const sections = buildSections(tags);
    const groupCount = countByGroup(sections);
    const visibleSections = filterSections(sections, activeGroup, word);
    const visibleCount = countByGroup(visibleSections).all;

    const handleChipClick = (tag: TagData) => {
        navigate(
            `/main/image_area?page=1&tag=${encodeURIComponent(tag.tag_name)}&group=${encodeURIComponent(tag.tag_group)}`
        );
    };

    const handleDelete = async (tag: TagData) => {
        // eslint-disable-next-line no-restricted-globals
        if (!confirm(`要刪除標籤「${tag.tag_name}」嗎?`)) return;
        const formData = new FormData();
        formData.append('tagName', tag.tag_name);
        formData.append('tagGroup', tag.tag_group);
        const response = await deleteTag(formData, tag.id);
        if (response?.data.status === 1) {
            $message(response.data.message);
            loadTags();
        } else {
            $message(response?.data.message ?? '刪除失敗');
        }
    };

    const handleOpenEditor = () => {
        setShowTagEditor(true);
        document.body.classList.add('no-scroll');
    };
    const handleCloseEditor = () => {
        setShowTagEditor(false);
        document.body.classList.remove('no-scroll');
    };

    return (
        <div className="page tags-page">
            {showTagEditor && (
                <TagEditor
                    onClose={handleCloseEditor}
                    tagtype={tags?.tagsType}
                    UncategorizedTags={tags?.UncategorizedTags}
                    tagTypeClassification={_dynamictagtype(tags?.tagsGroup) ?? {}}
                />
            )}

            <div className="page-head">
                <div>
                    <h1 className="t-h1 page-title">標籤</h1>
                    <p className="page-sub">共 {groupCount.all} 個標籤 · {tags?.images_Amount ?? 0} 張圖</p>
                </div>
                <div className="v-row v-gap-2">
                    <Btn size="sm" icon={<Icon.plus />} onClick={handleOpenEditor}>新增 / 編輯標籤</Btn>
                    <Btn size="sm" variant={deleteMode ? 'danger' : 'ghost'} onClick={() => setDeleteMode(!deleteMode)}>
                        {deleteMode ? '完成' : '刪除標籤'}
                    </Btn>
                </div>
            </div>

            <div className="tags-page-bar">
                <div className="tag-tabs">
                    {GROUP_TABS.map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            className={`tag-tab ${activeGroup === t.id ? 'active' : ''}`}
                            onClick={() => setActiveGroup(t.id)}
                        >
                            {t.label}<span className="num">{groupCount[t.id]}</span>
                        </button>
                    ))}
                </div>
                <input
                    className="input tags-page-search"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="搜尋標籤名稱…"
                />
            </div>

            {deleteMode && (
                <p className="tags-page-hint">點標籤就會刪除；還有圖片在用的標籤不能刪。</p>
            )}

            {loading ? (
                <div className="card tags-section"><span className="tags-page-empty">載入中…</span></div>
            ) : visibleSections.length === 0 ? (
                <div className="card tags-section">
                    <span className="tags-page-empty">{word !== '' ? `找不到「${keyword.trim()}」` : '沒有標籤'}</span>
                </div>
            ) : (
                <>
                    {word !== '' && <p className="tags-page-hint">找到 {visibleCount} 個標籤</p>}
                    {visibleSections.map((section) => (
                        <div key={section.id} className="card tags-section">
                            <div className="tags-section-head">
                                <h3>{section.label}</h3>
                                <span className="chip-count">{section.items.length}</span>
                            </div>
                            {section.items.length === 0 ? (
                                <span className="tags-page-empty">沒有標籤</span>
                            ) : (
                                <div className="tags-section-flow">
                                    {section.items.map((tag, i) => (
                                        <span
                                            key={`${tag.id}-${i}`}
                                            className={`chip ${deleteMode ? 'is-deleting' : ''}`}
                                            onClick={() => (deleteMode ? handleDelete(tag) : handleChipClick(tag))}
                                            title={deleteMode ? '點擊刪除' : '點擊跳到圖庫'}
                                        >
                                            {tag.tag_name}
                                            {deleteMode && <span className="chip-x">×</span>}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                </>
            )}
        </div>
    );
};

export { Tags };
