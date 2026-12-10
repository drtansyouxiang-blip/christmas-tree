/**
 * 入口：按顺序搭好场景，先跑起渲染循环，再去后台加载手势模型。
 */
import { CONFIG, STATE, applyQuality } from './config.js';
import { initScene, composer, controls, camera, mainGroup, clock } from './scene.js';
import { createTree, createDust, updateStar } from './tree.js';
import { createSnow, updateSnow } from './snow.js';
import { initPhotos, loadInitialPhotos, keepPhotosInFront } from './photos.js';
import { updateParticles } from './particle.js';
import { initGestures } from './gestures.js';
import { initUI, hideLoader, setStatus } from './ui.js';
import { initDemo, isDemoMode, updateDemo } from './demo.js';
import { particleSystem } from './particle.js';

function boot() {
    const tier = applyQuality();
    console.info(
        `[tree] 画质档位：${tier}（装饰物 ${CONFIG.particles.count} / 金尘 ${CONFIG.particles.dustCount} / 雪花 ${CONFIG.particles.snowCount}）` +
        ' · 可用 ?quality=high|medium|low 强制指定'
    );

    // 要在 initUI 之前确定，否则首次引导会盖在演示画面上
    initDemo(pickRandomPhoto);

    initScene();
    createTree();
    createDust();
    createSnow();
    initPhotos();
    initUI();

    // 关键：先让画面动起来再做别的。
    // 旧版本要 await 完 MediaPipe 才调 animate()，模型下载失败就是一片永久黑屏。
    animate();
    hideLoader();

    loadInitialPhotos();

    if (isDemoMode()) return;

    setStatus('正在加载手势模型…');
    initGestures().then((ok) => {
        if (ok) return;
        console.info('[tree] 手势不可用，可用鼠标拖拽旋转、滚轮缩放，T / S 切换形态');
    });
}

/** 随机挑一张照片作为 FOCUS 目标。 */
function pickRandomPhoto() {
    const photos = particleSystem.filter((p) => p.type === 'PHOTO');
    return photos.length ? photos[Math.floor(Math.random() * photos.length)].mesh : null;
}

function animate() {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.1); // 切回标签页时 dt 会很大，钳一下防止粒子瞬移

    updateDemo(dt, pickRandomPhoto);
    updateRotation(dt);

    // 必须在 updateParticles 之前刷新：FOCUS 模式要把世界坐标换算回 mainGroup
    // 的局部坐标，而 matrixWorld 默认要等到 render() 才更新 —— 那样用的就是上一帧
    // 的朝向，被选中的照片在树旋转时会跟着飘而不是钉在镜头前。
    mainGroup.updateMatrixWorld(true);
    keepPhotosInFront();

    updateParticles(dt, STATE.mode, STATE.focusTarget);
    updateSnow(dt);
    updateStar();

    controls.update();
    composer.render();
}

/** 把角度收到离 0 最近的那一圈，避免转了很多圈之后要倒转回去。 */
function nearestTurn(angle) {
    const turn = Math.PI * 2;
    return angle - Math.round(angle / turn) * turn;
}

/**
 * 聚成树时不再持续自转。
 * 自转会把镜头带到相框背面，再聚合时就只剩背面。
 * 树形且用户没有在拖的时候，把树和镜头都收回正面。
 */
function updateRotation(dt) {
    if (STATE.mode === 'SCATTER' && STATE.hand.detected) {
        const targetY = STATE.hand.x * Math.PI * 0.9;
        const targetX = STATE.hand.y * Math.PI * 0.25;
        STATE.rotation.y += (targetY - STATE.rotation.y) * 3.0 * dt;
        STATE.rotation.x += (targetX - STATE.rotation.x) * 3.0 * dt;
    } else if (STATE.mode === 'TREE' && !STATE.userControllingCamera) {
        const k = 1 - Math.exp(-5.5 * dt);
        STATE.rotation.y = nearestTurn(STATE.rotation.y);
        STATE.rotation.y += (0 - STATE.rotation.y) * k;
        STATE.rotation.x += (0 - STATE.rotation.x) * k;
        easeCameraToFront(k);
    } else if (STATE.mode !== 'TREE' && !STATE.userControllingCamera) {
        STATE.rotation.y += 0.08 * dt;
    }

    mainGroup.rotation.y = STATE.rotation.y;
    mainGroup.rotation.x = STATE.rotation.x;
}

function easeCameraToFront(k) {
    if (!camera || !controls) return;
    const target = controls.target;
    const dx = camera.position.x - target.x;
    const dy = camera.position.y - target.y;
    const dz = camera.position.z - target.z;
    const radius = Math.hypot(dx, dy, dz) || CONFIG.camera.z;
    // 绕着树转回正面，不要从背面直线穿过树心
    let theta = nearestTurn(Math.atan2(dx, dz));
    theta += (0 - theta) * k;
    const horiz = Math.hypot(dx, dz);
    const phi = Math.atan2(horiz, dy);
    const defaultPhi = Math.PI / 2;
    const nextPhi = phi + (defaultPhi - phi) * k;
    camera.position.set(
        target.x + radius * Math.sin(nextPhi) * Math.sin(theta),
        target.y + radius * Math.cos(nextPhi),
        target.z + radius * Math.sin(nextPhi) * Math.cos(theta)
    );
    controls.update();
}

boot();
