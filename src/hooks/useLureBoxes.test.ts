import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  useLureBoxes,
  loadBoxesFromStorage,
  loadActiveBoxIdFromStorage,
  saveBoxesToStorage,
  __resetLureBoxesForTesting,
  BOXES_STORAGE_KEY,
  ACTIVE_BOX_STORAGE_KEY,
} from './useLureBoxes';
import { DEFAULT_BOX_ID, DEFAULT_BOX_NAME } from '@/lib/box';

function createMockStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    getItem(key: string): string | null {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      store.set(key, String(value));
    },
    removeItem(key: string): void {
      store.delete(key);
    },
    clear(): void {
      store.clear();
    },
    key(index: number): string | null {
      return Array.from(store.keys())[index] ?? null;
    },
  };
}

describe('useLureBoxes - storage helpers', () => {
  it('ストレージが空のとき、DEFAULT_BOX を返す', () => {
    const storage = createMockStorage();
    const boxes = loadBoxesFromStorage(storage);
    assert.equal(boxes.length, 1);
    assert.equal(boxes[0].id, DEFAULT_BOX_ID);
    assert.equal(boxes[0].name, DEFAULT_BOX_NAME);
    assert.deepEqual(boxes[0].slugs, []);
  });

  it('不正な JSON や非配列データが保存されている場合、安全に既定ボックスにフォールバックする', () => {
    const storage = createMockStorage();
    storage.setItem(BOXES_STORAGE_KEY, '{ invalid json');
    const boxesInvalid = loadBoxesFromStorage(storage);
    assert.equal(boxesInvalid.length, 1);
    assert.equal(boxesInvalid[0].id, DEFAULT_BOX_ID);

    storage.setItem(BOXES_STORAGE_KEY, JSON.stringify({ not: 'an array' }));
    const boxesObject = loadBoxesFromStorage(storage);
    assert.equal(boxesObject.length, 1);
    assert.equal(boxesObject[0].id, DEFAULT_BOX_ID);
  });

  it('保存されたボックス一覧を正しくパース・正規化する', () => {
    const storage = createMockStorage();
    const saved = [
      {
        id: 'box-1',
        name: '一軍ボックス',
        slugs: ['forest-miu'],
        items: [{ slug: 'forest-miu', variationName: '2.2g', color: 'オレキン' }],
        tag: 'stocking-rush',
      },
    ];
    storage.setItem(BOXES_STORAGE_KEY, JSON.stringify(saved));
    const boxes = loadBoxesFromStorage(storage);
    assert.equal(boxes.length, 1);
    assert.equal(boxes[0].id, 'box-1');
    assert.equal(boxes[0].name, '一軍ボックス');
    assert.deepEqual(boxes[0].slugs, ['forest-miu']);
    assert.equal(boxes[0].tag, 'stocking-rush');
    assert.equal(boxes[0].items?.[0].variationName, '2.2g');
  });

  it('loadActiveBoxIdFromStorage は存在するIDを返し、存在しない場合は先頭ボックスにフォールバックする', () => {
    const storage = createMockStorage();
    const boxes = [
      { id: 'b1', name: 'Box 1', slugs: [], createdAt: '', updatedAt: '' },
      { id: 'b2', name: 'Box 2', slugs: [], createdAt: '', updatedAt: '' },
    ];

    storage.setItem(ACTIVE_BOX_STORAGE_KEY, 'b2');
    assert.equal(loadActiveBoxIdFromStorage(boxes, storage), 'b2');

    storage.setItem(ACTIVE_BOX_STORAGE_KEY, 'non-existent');
    assert.equal(loadActiveBoxIdFromStorage(boxes, storage), 'b1');

    storage.removeItem(ACTIVE_BOX_STORAGE_KEY);
    assert.equal(loadActiveBoxIdFromStorage(boxes, storage), 'b1');
  });

  it('saveBoxesToStorage は localStorage に正しくシリアライズして書き出す', () => {
    const storage = createMockStorage();
    const boxes = [
      { id: 'b1', name: 'Box 1', slugs: ['forest-pal'], createdAt: '', updatedAt: '' },
    ];
    saveBoxesToStorage(boxes, 'b1', storage);

    const savedRaw = storage.getItem(BOXES_STORAGE_KEY);
    assert.ok(savedRaw);
    const parsed = JSON.parse(savedRaw);
    assert.equal(parsed[0].name, 'Box 1');
    assert.deepEqual(parsed[0].slugs, ['forest-pal']);
    assert.equal(storage.getItem(ACTIVE_BOX_STORAGE_KEY), 'b1');
  });
});

describe('useLureBoxes hook - operations', () => {
  let mockStorage: Storage;
  const eventListeners = new Map<string, Set<(ev: unknown) => void>>();

  beforeEach(() => {
    mockStorage = createMockStorage();
    eventListeners.clear();

    globalThis.window = {
      localStorage: mockStorage,
      addEventListener: (name: string, fn: (ev: unknown) => void) => {
        if (!eventListeners.has(name)) eventListeners.set(name, new Set());
        eventListeners.get(name)!.add(fn);
      },
      removeEventListener: (name: string, fn: (ev: unknown) => void) => {
        eventListeners.get(name)?.delete(fn);
      },
      dispatchEvent: (ev: { type: string }) => {
        eventListeners.get(ev.type)?.forEach((fn) => fn(ev));
        return true;
      },
    } as unknown as Window & typeof globalThis;

    (globalThis as unknown as { Event: typeof Event }).Event = class MockEvent {
      type: string;
      constructor(type: string) {
        this.type = type;
      }
    } as unknown as typeof Event;

    __resetLureBoxesForTesting();
  });

  afterEach(() => {
    __resetLureBoxesForTesting();
  });

  function renderHook(): ReturnType<typeof useLureBoxes> {
    let result!: ReturnType<typeof useLureBoxes>;
    function TestComponent() {
      result = useLureBoxes();
      return null;
    }
    renderToStaticMarkup(React.createElement(TestComponent));
    return result;
  }

  it('初期状態では DEFAULT_BOX がアクティブで、ルアー数は0件である', () => {
    const hook = renderHook();
    assert.equal(hook.boxes.length, 1);
    assert.equal(hook.activeBox.id, DEFAULT_BOX_ID);
    assert.equal(hook.activeBox.name, DEFAULT_BOX_NAME);
    assert.equal(hook.activeBoxCount, 0);
  });

  it('addLureToBox でルアーおよびバリエーション・カラーを追加できる', () => {
    const hook = renderHook();
    hook.addLureToBox('forest-miu', undefined, {
      variationName: '2.2g',
      color: 'オレキン (オレンジゴールド)',
    });

    const updatedHook = renderHook();
    assert.equal(updatedHook.activeBoxCount, 1);
    assert.ok(updatedHook.isLureInBox('forest-miu'));
    assert.equal(updatedHook.activeBox.items?.[0].slug, 'forest-miu');
    assert.equal(updatedHook.activeBox.items?.[0].variationName, '2.2g');
    assert.equal(updatedHook.activeBox.items?.[0].color, 'オレキン (オレンジゴールド)');

    // localStorage にも反映されていること
    const stored = JSON.parse(mockStorage.getItem(BOXES_STORAGE_KEY)!);
    assert.equal(stored[0].slugs[0], 'forest-miu');
  });

  it('同じルアーを再度追加したとき、slugを重複させずにバリエーション・カラーを更新する', () => {
    const hook = renderHook();
    hook.addLureToBox('forest-miu', undefined, { variationName: '1.5g', color: 'カラシ' });
    renderHook();

    // 更新
    hook.addLureToBox('forest-miu', undefined, { color: 'オレキン' });
    const updatedHook = renderHook();
    assert.equal(updatedHook.activeBoxCount, 1);
    assert.deepEqual(updatedHook.activeBox.slugs, ['forest-miu']);
    assert.equal(updatedHook.activeBox.items?.[0].variationName, '1.5g');
    assert.equal(updatedHook.activeBox.items?.[0].color, 'オレキン');
  });

  it('removeLureFromBox でルアーを削除できる', () => {
    const hook = renderHook();
    hook.addLureToBox('forest-miu');
    hook.addLureToBox('valkein-hi-burst');
    const step1 = renderHook();
    assert.equal(step1.activeBoxCount, 2);

    hook.removeLureFromBox('forest-miu');
    const step2 = renderHook();
    assert.equal(step2.activeBoxCount, 1);
    assert.ok(!step2.isLureInBox('forest-miu'));
    assert.ok(step2.isLureInBox('valkein-hi-burst'));
  });

  it('toggleLureInBox で登録と削除がトグル切り替えできる', () => {
    const hook = renderHook();
    const added = hook.toggleLureInBox('forest-pal');
    assert.equal(added, true);

    const step1 = renderHook();
    assert.ok(step1.isLureInBox('forest-pal'));

    const removed = hook.toggleLureInBox('forest-pal');
    assert.equal(removed, false);

    const step2 = renderHook();
    assert.ok(!step2.isLureInBox('forest-pal'));
  });

  it('ボックス分け: createBox で新規ボックスを作成し、アクティブボックスを切り替えられる', () => {
    const hook = renderHook();
    const newBox = hook.createBox('放流特化ボックス', 'stocking-rush');
    assert.equal(newBox.name, '放流特化ボックス');
    assert.equal(newBox.tag, 'stocking-rush');

    const updated = renderHook();
    assert.equal(updated.boxes.length, 2);
    assert.equal(updated.activeBoxId, newBox.id);
    assert.equal(updated.activeBox.name, '放流特化ボックス');
  });

  it('ボックス分け: 特定の targetBoxId を指定してルアーを追加できる', () => {
    const hook = renderHook();
    const secondBox = hook.createBox('サブボックス');
    renderHook();

    // デフォルトボックス（ID: default）に直接追加
    hook.addLureToBox('forest-chaser', DEFAULT_BOX_ID);
    const updated = renderHook();

    const defaultBox = updated.boxes.find((b) => b.id === DEFAULT_BOX_ID)!;
    const subBox = updated.boxes.find((b) => b.id === secondBox.id)!;

    assert.ok(defaultBox.slugs.includes('forest-chaser'));
    assert.ok(!subBox.slugs.includes('forest-chaser'));
  });

  it('ボックス分け: setBoxTag でシチュエーションタグを設定できる', () => {
    const hook = renderHook();
    hook.setBoxTag('tough-condition');

    const updated = renderHook();
    assert.equal(updated.activeBox.tag, 'tough-condition');
  });

  it('ボックス分け: deleteBox で指定ボックスを削除し、アクティブIDが安全に遷移する', () => {
    const hook = renderHook();
    const box2 = hook.createBox('ボックス2');
    const box3 = hook.createBox('ボックス3');
    const step1 = renderHook();
    assert.equal(step1.boxes.length, 3);
    assert.equal(step1.activeBoxId, box3.id);

    // アクティブな box3 を削除 -> 残りのボックス（box1）に遷移
    hook.deleteBox(box3.id);
    const step2 = renderHook();
    assert.equal(step2.boxes.length, 2);
    assert.ok(!step2.boxes.some((b) => b.id === box3.id));
    assert.ok(step2.boxes.some((b) => b.id === step2.activeBoxId));

    // 非アクティブな box2 を削除 -> アクティブIDは維持される
    hook.setActiveBoxId(DEFAULT_BOX_ID);
    renderHook();
    hook.deleteBox(box2.id);
    const step3 = renderHook();
    assert.equal(step3.boxes.length, 1);
    assert.equal(step3.activeBoxId, DEFAULT_BOX_ID);

    // 最後の1つを削除した場合、DEFAULT_BOX にリセットされる
    hook.deleteBox(DEFAULT_BOX_ID);
    const step4 = renderHook();
    assert.equal(step4.boxes.length, 1);
    assert.equal(step4.activeBoxId, DEFAULT_BOX_ID);
  });

  it('importSharedBox で共有ボックスをインポートし、アクティブボックスとして追加できる', () => {
    const hook = renderHook();
    const imported = hook.importSharedBox({
      name: '名人おすすめセット',
      slugs: ['forest-miu', 'valkein-scheila'],
      items: [
        { slug: 'forest-miu', variationName: '2.2g', color: 'オレキン' },
        { slug: 'valkein-scheila', variationName: '1.2g' },
      ],
      tag: 'stocking-rush',
    });

    const updated = renderHook();
    assert.equal(updated.boxes.length, 2);
    assert.equal(updated.activeBoxId, imported.id);
    assert.equal(updated.activeBox.name, '名人おすすめセット');
    assert.deepEqual(updated.activeBox.slugs, ['forest-miu', 'valkein-scheila']);
    assert.equal(updated.activeBox.tag, 'stocking-rush');
    assert.equal(updated.activeBox.items?.length, 2);
  });
});
