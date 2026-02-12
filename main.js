import * as THREE from 'three';
import { PointerLockControls } from 'https://unpkg.com/three@0.160.0/examples/jsm/controls/PointerLockControls.js';

// --- 1. GLOBAL DEĞİŞKENLER (Siyah Ekranı Önlemek İçin En Başta) ---
const inventory = { dirt: 0, stone: 0, log: 0, leaves: 0, iron: 0 };
const inventorySlots = new Array(27).fill(null);
const craftSlots = new Array(4).fill(null);
let craftResult = null;
let selectedBlock = 'dirt';





// Menü Durumları
let inventoryOpen = false;
let craftingOpen = false;

// Sürükle-Bırak Değişkenleri
let draggedItem = null;
let draggedFromIndex = null;
let dragSource = null; // 'inventory' veya 'craft'

// Crafting Tarifleri
// main.js içinde bu kısmı güncelle
const recipes = [
  {
    // Odun -> Kalas (Tek bir odun yeterli)
    input: [
      'log', null, 
      null, null
    ],
    output: { type: 'plank', count: 4 }
  },
  {
    // 4 Kalas -> Çalışma Masası (2x2 tam dolu)
    input: [
      'plank', 'plank',
      'plank', 'plank'
    ],
    output: { type: 'crafting_table', count: 1 }
  },
  // Buraya başka tarifler ekleyebilirsin, toplam 4 eleman olmalı
];


// Dosya İsimleri Eşleştirmesi (UI İçin)
const textureMap = {
    dirt: 'dirt1.jpg',
    stone: 'cobblestone1.jpg',
    log: 'log_side.png',
    iron: 'iron_ore.jpg',
    leaves: 'leaves2.png',
    grass: 'grass_top3.png', // Envanterde çimen bloğu için
    plank: 'plank.jpg',
    crafting_table: 'crafting_table.jpg',
    stick: 'stick.png'


};

// --- 2. SAHNE VE AYARLAR ---
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x87CEEB);
document.body.appendChild(renderer.domElement);
scene.fog = new THREE.FogExp2(0x87CEEB, 0.05);

// Işıklar
const ambientLight = new THREE.AmbientLight(0xffffff, 2.6);
scene.add(ambientLight);
const sunLight = new THREE.DirectionalLight(0xffffff, 0.8);
sunLight.position.set(10, 20, 10);
scene.add(sunLight);

// Sürükleme İkonu (HTML)
const dragIcon = document.createElement('div');
dragIcon.style.cssText = "position:fixed; pointer-events:none; z-index:1000; display:none; width:50px; height:50px;";
document.body.appendChild(dragIcon);

// --- 3. DOKU VE MATERYALLER ---
const loader = new THREE.TextureLoader();
const loadTex = (p) => {
    const t = loader.load(p);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
};

const mats = {
    dirt: new THREE.MeshLambertMaterial({ map: loadTex('dirt1.jpg') }),
    stone: new THREE.MeshLambertMaterial({ map: loadTex('stone.png') }),
    iron: new THREE.MeshLambertMaterial({ map: loadTex('iron_ore.jpg') }),
    grass: [
        loadTex('grass_side3.png'), loadTex('grass_side3.png'),
        loadTex('grass_top3.png'),  loadTex('grass_top3.png'), // Üst
        loadTex('grass_side3.png'), loadTex('grass_side3.png')
    ].map(tex => new THREE.MeshLambertMaterial({ map: tex })),
    log: [
        loadTex('log_side.png'), loadTex('log_side.png'),
        loadTex('log_top2.png'), loadTex('log_top2.png'), // Üst
        loadTex('log_side.png'), loadTex('log_side.png')
    ].map(tex => new THREE.MeshLambertMaterial({ map: tex })),
    leaves: new THREE.MeshLambertMaterial({ map: loadTex('leaves2.png'), transparent: true, alphaTest: 0.5 })
};

// --- 4. DÜNYA ÜRETİMİ ---
const geo = new THREE.BoxGeometry(1, 1, 1);
let objects = [];
const chunks = {};
const chunkSize = 16;

function createChunk(cx, cz) {
    const key = `${cx},${cz}`;
    if (chunks[key]) return;
    const chunkObjects = [];

    for (let x = 0; x < chunkSize; x++) {
        for (let z = 0; z < chunkSize; z++) {
            const worldX = cx * chunkSize + x;
            const worldZ = cz * chunkSize + z;
            let yH = Math.floor(Math.sin(worldX * 0.2) * 2 + Math.cos(worldZ * 0.2) * 2);

            for (let y = yH - 5; y <= yH; y++) {
                let blockMat = (y === yH) ? mats.grass : mats.stone;
                let type = (y === yH) ? 'dirt' : 'stone';
                if (y < yH - 2 && Math.random() < 0.05) { blockMat = mats.iron; type = 'iron'; }

                const b = new THREE.Mesh(geo, blockMat);
                b.position.set(worldX, y, worldZ);
                b.userData.type = type;
                scene.add(b);
                chunkObjects.push(b);
                objects.push(b);
            }

            // Ağaçlar
            if (Math.random() < 0.015 && yH >= 0) {
                const treeH = 4 + Math.floor(Math.random() * 2);
                // Gövde
                for (let h = 1; h <= treeH; h++) {
                    const l = new THREE.Mesh(geo, mats.log);
                    l.position.set(worldX, yH + h, worldZ);
                    l.userData.type = 'log';
                    scene.add(l);
                    objects.push(l);
                }
                // Yapraklar
                for (let ly = -1; ly <= 2; ly++) {
                    for (let lx = -2; lx <= 2; lx++) {
                        for (let lz = -2; lz <= 2; lz++) {
                            if (Math.abs(lx) === 2 && Math.abs(lz) === 2) continue;
                            if (ly === 2 && (Math.abs(lx) > 1 || Math.abs(lz) > 1)) continue;
                            const leaf = new THREE.Mesh(geo, mats.leaves);
                            leaf.position.set(worldX + lx, yH + treeH + ly, worldZ + lz);
                            leaf.userData.type = 'leaves';
                            scene.add(leaf);
                            objects.push(leaf);
                        }
                    }
                }
            }
        }
    }
    chunks[key] = chunkObjects;
}

// --- 5. UI YÖNETİMİ ---
function updateUI() {
    // Hotbar Güncelleme
    ['dirt', 'stone', 'log', 'iron'].forEach(id => {
        const el = document.getElementById(`cnt-${id}`);
        if (el) {
            el.innerText = inventory[id];
            el.parentElement.style.opacity = (inventory[id] > 0 || id === 'dirt') ? "1" : "0.3";
        }
    });
}

function drawItemInSlot(el, item) {
    el.innerHTML = '';
    if (item) {
        const img = document.createElement('img');
        img.src = textureMap[item.type] || 'dirt1.jpg'; // Varsayılan resim
        img.style.width = "100%";
        img.style.imageRendering = "pixelated";
        el.appendChild(img);
        
        const count = document.createElement('div');
        count.className = 'count-label';
        count.style.position = 'absolute';
        count.style.bottom = '2px';
        count.style.right = '5px';
        count.style.color = 'white';
        count.style.fontWeight = 'bold';
        count.innerText = item.count;
        el.appendChild(count);
    }
}

function updateInventoryUI() {
    // Envanter Slotları
    document.querySelectorAll('.inv-grid .inv-slot').forEach(slotEl => {
        const id = slotEl.dataset.slot;
        drawItemInSlot(slotEl, inventorySlots[id]);
    });
    // Craft Slotları
    document.querySelectorAll('.craft-input').forEach(slotEl => {
        const id = slotEl.dataset.craft;
        drawItemInSlot(slotEl, craftSlots[id]);
    });
}

// Menü Açma/Kapama (TEK TANIM)
function toggleMenu(menuType) {
    const invEl = document.getElementById('inventory-screen');
    const craftEl = document.getElementById('crafting-screen');

    if (menuType === 'inventory') {
        inventoryOpen = !inventoryOpen;
        if (inventoryOpen) craftingOpen = false; // Diğerini kapat
    } else if (menuType === 'crafting') {
        craftingOpen = !craftingOpen;
        if (craftingOpen) inventoryOpen = false; // Diğerini kapat
    }

    // UI Görünürlüğü
    invEl.style.display = inventoryOpen ? 'block' : 'none';
    craftEl.style.display = craftingOpen ? 'block' : 'none';

    // Mouse Kilidi
    if (inventoryOpen || craftingOpen) {
        controls.unlock();
        updateInventoryUI();
    } else {
        controls.lock();
    }
}

// --- 6. CRAFTING MANTIĞI ---
function checkCrafting() {
    // 1. Mevcut crafting slotlarındaki eşyaların listesini al
    const currentInput = craftSlots.map(slot => slot ? slot.type : null);

    // 2. Tarifleri kontrol et
    const recipe = recipes.find(r => {
        return JSON.stringify(r.input) === JSON.stringify(currentInput);
    });

    const resultSlot = document.getElementById('craft-result');
    
    if (recipe) {
        // Eşleşme bulundu! Sonuç slotunu güncelle
        craftResult = { ...recipe.output };
        resultSlot.innerHTML = `<img src="${craftResult.type}.jpg">`; // Veya .png
        resultSlot.dataset.count = craftResult.count;
    } else {
        // Eşleşme yoksa temizle
        craftResult = null;
        resultSlot.innerHTML = '';
    }
}

// main.js içinde blok eklediğin fonksiyonu şu mantıkla güncelle:

function shouldRenderFace(x, y, z, faceSide) {
    // faceSide: 'top', 'bottom', 'left', 'right', 'front', 'back'
    let neighborPos = { x, y, z };
    
    if (faceSide === 'top') neighborPos.y += 1;
    if (faceSide === 'bottom') neighborPos.y -= 1;
    if (faceSide === 'left') neighborPos.x -= 1;
    if (faceSide === 'right') neighborPos.x += 1;
    if (faceSide === 'front') neighborPos.z += 1;
    if (faceSide === 'back') neighborPos.z -= 1;

    // Eğer komşu pozisyonda bir blok varsa, bu yüzü ÇİZME (false döndür)
    const neighborKey = `${neighborPos.x},${neighborPos.y},${neighborPos.z}`;
    if (worldData[neighborKey]) {
        return false; 
    }
    return true; // Komşu yoksa çiz
}

function onBlockBreak(x, y, z) {
    // 1. Bloğu dünyadan sil
    removeBlockFromWorld(x, y, z);

    // 2. Komşuları güncelle (En önemli kısım burası!)
    const neighbors = [
        {x: x+1, y, z}, {x: x-1, y, z},
        {x, y: y+1, z}, {x, y: y-1, z},
        {x, y, z: z+1}, {x, y, z: z-1}
    ];

    neighbors.forEach(n => {
        if (isBlockAt(n.x, n.y, n.z)) {
            // Komşu bloğu yeniden hesapla ve görünür yap
            updateBlockVisibility(n.x, n.y, n.z);
        }
    });
}


// Craft Sonucu Alma
const craftResEl = document.getElementById('craft-result');
if (craftResEl) {
    craftResEl.addEventListener('mousedown', () => {
        if (craftResult) {
            addToInventory(craftResult.type, craftResult.count);
            // Malzemeleri Harca
            for (let i = 0; i < 4; i++) {
                if (craftSlots[i]) {
                    craftSlots[i].count--;
                    if (craftSlots[i].count <= 0) craftSlots[i] = null;
                }
            }
            checkCrafting();
            updateInventoryUI();
            updateUI();
        }
    });
}

function addToInventory(type, count) {
    inventory[type] = (inventory[type] || 0) + count;
    // Slota Yerleştir
    let slot = inventorySlots.find(s => s && s.type === type && s.count + count <= 64);
    if (slot) {
        slot.count += count;
    } else {
        const empty = inventorySlots.indexOf(null);
        if (empty !== -1) inventorySlots[empty] = { type, count };
    }
}

// --- 7. INPUT VE ETKİLEŞİM ---
const controls = new PointerLockControls(camera, document.body);
document.addEventListener('click', () => { 
    if (!inventoryOpen && !craftingOpen && !controls.isLocked) controls.lock(); 
});

// Sürükle Bırak (Drag & Drop)
window.addEventListener('mousemove', (e) => {
    if (draggedItem) {
        dragIcon.style.left = (e.clientX - 25) + 'px';
        dragIcon.style.top = (e.clientY - 25) + 'px';
    }
});

document.addEventListener('mousedown', (e) => {
    // UI Açıksa Sürükleme Yap
    if (inventoryOpen || craftingOpen) {
        const slot = e.target.closest('.inv-slot');
        if (!slot) return;

        const slotIdx = slot.dataset.slot;
        const craftIdx = slot.dataset.craft;

        // Envanterden Al
        if (slotIdx !== undefined && inventorySlots[slotIdx]) {
            dragSource = 'inventory';
            draggedFromIndex = slotIdx;
            draggedItem = inventorySlots[slotIdx];
            inventorySlots[slotIdx] = null;
        } 
        // Craftingden Al
        else if (craftIdx !== undefined && craftSlots[craftIdx]) {
            dragSource = 'craft';
            draggedFromIndex = craftIdx;
            draggedItem = craftSlots[craftIdx];
            craftSlots[craftIdx] = null;
        }

        if (draggedItem) {
            dragIcon.innerHTML = `<img src="${textureMap[draggedItem.type] || 'dirt1.jpg'}" style="width:100%;">`;
            dragIcon.style.display = 'block';
            updateInventoryUI();
            checkCrafting();
        }
        return; // Oyun dünyasına tıklamayı engelle
    }

document.addEventListener('mousedown', (e) => {
    const resultSlot = e.target.closest('#craft-result');
    
    if (resultSlot && craftResult) {
        // 1. Sonucu envantere ekle
        addToInventory(craftResult.type, craftResult.count);
        
        // 2. Malzemeleri 1'er azalt (Grid'den eksiltme)
        for (let i = 0; i < craftSlots.length; i++) {
            if (craftSlots[i]) {
                craftSlots[i].count--;
                if (craftSlots[i].count <= 0) {
                    craftSlots[i] = null;
                }
            }
        }
        
        // 3. UI ve Crafting Durumunu Güncelle
        renderCraftingGrid();
        checkCrafting(); 
        updateUI();
    }
});

    // UI Kapalıysa Oyun Dünyası Etkileşimi
    if (controls.isLocked) {
        raycaster.setFromCamera(pointer, camera);
        const intersects = raycaster.intersectObjects(objects);

        if (intersects.length > 0 && intersects[0].distance <= reachDistance) {
            if (e.button === 0) { // Sol: Kırma
                breakTarget = intersects[0].object;
                isBreaking = true;
                const bui = document.getElementById('break-ui');
                if (bui) bui.style.display = 'block';
            } else if (e.button === 2) { // Sağ: Koyma
                placeBlock(intersects[0]);
            }
        }
    }
});

document.addEventListener('mouseup', (e) => {
    // Sürükleme Bırakma İşlemi
    if (draggedItem) {
        const slot = e.target.closest('.inv-slot');
        if (slot) {
            const slotIdx = slot.dataset.slot;
            const craftIdx = slot.dataset.craft;

            if (slotIdx !== undefined) { // Envantere Bırak
                if (inventorySlots[slotIdx]) { // Swap
                    let temp = inventorySlots[slotIdx];
                    inventorySlots[slotIdx] = draggedItem;
                    if (dragSource === 'inventory') inventorySlots[draggedFromIndex] = temp;
                    else craftSlots[draggedFromIndex] = temp;
                } else {
                    inventorySlots[slotIdx] = draggedItem;
                }
            } else if (craftIdx !== undefined) { // Crafting'e Bırak
                if (craftSlots[craftIdx]) { // Swap
                    let temp = craftSlots[craftIdx];
                    craftSlots[craftIdx] = draggedItem;
                    if (dragSource === 'inventory') inventorySlots[draggedFromIndex] = temp;
                    else craftSlots[draggedFromIndex] = temp;
                } else {
                    craftSlots[craftIdx] = draggedItem;
                }
            }
        } else {
            // Boşa bırakıldı, geri iade et
            if (dragSource === 'inventory') inventorySlots[draggedFromIndex] = draggedItem;
            else craftSlots[draggedFromIndex] = draggedItem;
        }

        draggedItem = null;
        dragIcon.style.display = 'none';
        checkCrafting();
        updateInventoryUI();
        return;
    }

    // Blok Kırmayı Durdur
    isBreaking = false;
    breakTarget = null;
    breakProgress = 0;
    const bui = document.getElementById('break-ui');
    if (bui) bui.style.display = 'none';
});

// Klavye Kontrolleri
let move = { f: false, b: false, l: false, r: false };
let velocity = new THREE.Vector3();
let canJump = false;

document.addEventListener('keydown', (e) => {
    if (e.code === 'KeyW') move.f = true;
    if (e.code === 'KeyS') move.b = true;
    if (e.code === 'KeyA') move.l = true;
    if (e.code === 'KeyD') move.r = true;
    if (e.code === 'Space' && canJump) { velocity.y = 10; canJump = false; }
    
    if (e.code === 'KeyE') toggleMenu('inventory');
    if (e.code === 'KeyC') toggleMenu('crafting');

    // Hotbar Seçimi
    const slotMap = {'Digit1':'dirt', 'Digit2':'stone', 'Digit3':'log', 'Digit4':'iron'};
    if (slotMap[e.code]) {
        selectedBlock = slotMap[e.code];
        document.querySelectorAll('.slot').forEach(s => s.classList.remove('selected'));
        const el = document.getElementById('slot' + e.code.replace('Digit', ''));
        if (el) el.classList.add('selected');
    }
});

document.addEventListener('keyup', (e) => {
    if (e.code === 'KeyW') move.f = false;
    if (e.code === 'KeyS') move.b = false;
    if (e.code === 'KeyA') move.l = false;
    if (e.code === 'KeyD') move.r = false;
});

// --- 8. OYUN MANTIĞI (Fizik ve Render) ---
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(0, 0);
let isBreaking = false;
let breakTarget = null;
let breakProgress = 0;
const reachDistance = 5;

function placeBlock(intersect) {
    if (inventory[selectedBlock] > 0 || selectedBlock === 'dirt') {
        const newPos = intersect.object.position.clone().add(intersect.face.normal);
        if (newPos.distanceTo(camera.position) < 1) return;

        const b = new THREE.Mesh(geo, mats[selectedBlock]);
        b.position.copy(newPos);
        b.userData.type = selectedBlock;
        scene.add(b);
        objects.push(b);

        if (selectedBlock !== 'dirt') {
            inventory[selectedBlock]--;
            // Envanterden Düş
            for(let i=0; i<inventorySlots.length; i++) {
                if(inventorySlots[i] && inventorySlots[i].type === selectedBlock) {
                    inventorySlots[i].count--;
                    if(inventorySlots[i].count <= 0) inventorySlots[i] = null;
                    break;
                }
            }
        }
        updateUI();
        updateInventoryUI();
    }
}

function handleBlockBreakingLogic(delta) {
    if (!isBreaking || !breakTarget) return;

    raycaster.setFromCamera(pointer, camera);
    const intersects = raycaster.intersectObjects(objects);

    if (intersects.length === 0 || intersects[0].object !== breakTarget || intersects[0].distance > reachDistance) {
        isBreaking = false;
        document.getElementById('break-ui').style.display = 'none';
        return;
    }

    breakProgress += delta * 2.5;
    const bar = document.getElementById('break-bar');
    if (bar) bar.style.width = Math.min(breakProgress * 100, 100) + '%';

    if (breakProgress >= 1) {
        const type = breakTarget.userData.type;
        addToInventory(type, 1);
        
        scene.remove(breakTarget);
        objects.splice(objects.indexOf(breakTarget), 1);
        
        isBreaking = false;
        breakProgress = 0;
        document.getElementById('break-ui').style.display = 'none';
        updateUI();
        updateInventoryUI();
    }
}

function checkCollision() {
    const pBox = new THREE.Box3().setFromCenterAndSize(
        camera.position.clone().sub(new THREE.Vector3(0, 0.75, 0)),
        new THREE.Vector3(0.6, 1.7, 0.6)
    );
    for (let obj of objects) {
        if (obj.userData.type === 'leaves') continue; // Yaprakların içinden geçilebilir
        if (pBox.intersectsBox(new THREE.Box3().setFromObject(obj))) return true;
    }
    return false;
}

let prevTime = performance.now();
function animate() {
    requestAnimationFrame(animate);
    const time = performance.now();
    const delta = (time - prevTime) / 1000;

    if (controls.isLocked) {
        velocity.y -= 30.0 * delta;
        velocity.x -= velocity.x * 10.0 * delta;
        velocity.z -= velocity.z * 10.0 * delta;

        if (move.f) velocity.z += 80.0 * delta;
        if (move.b) velocity.z -= 80.0 * delta;
        if (move.l) velocity.x -= 80.0 * delta;
        if (move.r) velocity.x += 80.0 * delta;

        const oldPos = camera.position.clone();
        controls.moveRight(velocity.x * delta);
        controls.moveForward(velocity.z * delta);
        if (checkCollision()) { camera.position.x = oldPos.x; camera.position.z = oldPos.z; }

        camera.position.y += velocity.y * delta;
        if (checkCollision()) {
            if (velocity.y < 0) canJump = true;
            camera.position.y = oldPos.y;
            velocity.y = 0;
        }
        handleBlockBreakingLogic(delta);
    }

    const cx = Math.floor(camera.position.x / chunkSize);
    const cz = Math.floor(camera.position.z / chunkSize);
    for(let i = -1; i <= 1; i++) {
        for(let j = -1; j <= 1; j++) createChunk(cx + i, cz + j);
    }

    prevTime = time;
    renderer.render(scene, camera);
}

// Başlangıç
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

camera.position.set(8, 10, 8);
updateUI();
animate();
// Bu kodu animate() fonksiyonunun hemen üstüne ekleyebilirsin
document.addEventListener('mousedown', (e) => {
    const resultSlot = e.target.closest('#craft-result');
    
    if (resultSlot && craftResult) {
        // 1. Eşyayı envantere ekle
        addToInventory(craftResult.type, craftResult.count);
        
        // 2. Malzemeleri 1'er azalt
        for (let i = 0; i < 4; i++) {
            if (craftSlots[i]) {
                craftSlots[i].count--;
                if (craftSlots[i].count <= 0) craftSlots[i] = null;
            }
        }
        
        // 3. UI'ı tazele
        checkCrafting();
        updateInventoryUI();
        updateUI();
        console.log("Hayırlı olsun");
    }
});