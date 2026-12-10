/**
 * 把当前成品图发给好友。
 *
 * 浏览器里选的照片只在这台设备上。复制链接不会带上那些照片；
 * 分享出去的图片本身包含此刻挂在树上的照片。
 */
import { renderPosterBlob } from './capture.js';

const PAGE_URL = 'https://drtansyouxiang-blip.github.io/christmas-tree/';
const DEFAULT_NOTE = '链接打开的是这棵树。你在这台手机上刚选的照片，不会跟着链接走。';
const UNSUPPORTED_NOTE = '这台设备不能直接调起分享。长按上面的图片，保存或发给微信好友。';

let sheet = null;
let preview = null;
let note = null;
let previewUrl = '';
let currentFile = null;
let copyTimer = 0;

export function initShare() {
    sheet = document.getElementById('share-sheet');
    preview = document.getElementById('share-preview');
    note = document.getElementById('share-note');

    document.getElementById('share-btn').addEventListener('click', onShareClick);
    document.getElementById('share-send').addEventListener('click', onShareSend);
    document.getElementById('share-copy').addEventListener('click', onShareCopy);
    document.getElementById('share-close').addEventListener('click', closeSheet);
    sheet.addEventListener('click', (e) => {
        if (e.target === sheet) closeSheet();
    });
}

function onShareClick() {
    const file = buildPosterFile();
    if (!file) {
        openSheet(null);
        return;
    }
    // share() 必须在这次点击的同步阶段调用，前面不能有 await
    if (canShareImage(file)) {
        navigator.share({
            files: [file],
            title: '圣诞快乐',
            text: '送你一棵可以玩的圣诞树',
        }).catch((err) => {
            if (err && err.name === 'AbortError') return;
            openSheet(file);
        });
        return;
    }
    // 不能分享图片时不要改成分享纯链接
    openSheet(file);
}

function onShareSend() {
    const file = currentFile;
    if (!file || !canShareImage(file)) {
        if (note) note.textContent = UNSUPPORTED_NOTE;
        return;
    }
    navigator.share({
        files: [file],
        title: '圣诞快乐',
        text: '送你一棵可以玩的圣诞树',
    }).catch((err) => {
        if (err && err.name === 'AbortError') return;
        if (note) note.textContent = UNSUPPORTED_NOTE;
    });
}

function onShareCopy(e) {
    const btn = e.currentTarget;
    const finish = (ok) => {
        btn.textContent = ok ? '已复制' : '复制失败';
        clearTimeout(copyTimer);
        copyTimer = setTimeout(() => {
            btn.textContent = '复制链接';
        }, 1600);
    };

    // execCommand 必须留在这次点击里。剪贴板接口失败后再调用就来不及了，
    // 微信内置浏览器经常走这条后备路径。
    const textareaOk = copyWithTextarea(PAGE_URL);
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(PAGE_URL).then(() => finish(true)).catch(() => finish(textareaOk));
        return;
    }
    finish(textareaOk);
}

function buildPosterFile() {
    try {
        const blob = renderPosterBlob();
        return new File([blob], 'christmas-tree.png', { type: 'image/png' });
    } catch (err) {
        console.error('[tree] 生成分享图失败', err);
        return null;
    }
}

/** canShare 缺失时仍尝试分享；只有明确返回 false 才算不支持图片。 */
function canShareImage(file) {
    if (typeof navigator.share !== 'function') return false;
    if (typeof navigator.canShare !== 'function') return true;
    try {
        return navigator.canShare({ files: [file] }) !== false;
    } catch {
        return false;
    }
}

function openSheet(file) {
    currentFile = file;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
    if (preview) {
        if (file) {
            previewUrl = URL.createObjectURL(file);
            preview.src = previewUrl;
        } else {
            preview.removeAttribute('src');
        }
    }
    if (note) note.textContent = DEFAULT_NOTE;
    if (sheet) sheet.hidden = false;
}

function closeSheet() {
    if (sheet) sheet.hidden = true;
    currentFile = null;
    if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        previewUrl = '';
    }
    if (preview) preview.removeAttribute('src');
}

function copyWithTextarea(text) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '0';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.focus();
    area.select();
    area.setSelectionRange(0, area.value.length);
    let ok = false;
    try {
        ok = document.execCommand('copy');
    } catch {
        ok = false;
    }
    area.remove();
    return ok;
}
